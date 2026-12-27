# Redis fan-out: two WebSocket gateways

The public Krikbuzz deployment uses Redis Pub/Sub transport between independent Node processes backed by **one persistent PostgreSQL database**. Redis is not the authoritative match store. Every ball is committed to PostgreSQL before a notification is sent.

```mermaid
flowchart LR
    T[Single simulator] --> X[PostgreSQL transaction]
    X --> P[(PostgreSQL)]
    X --> R[(Redis Pub/Sub)]
    R --> A[Primary gateway]
    R --> B[Secondary gateway]
    A --> F[Fans A]
    B --> G[Fans B]
    P --> A
    P --> B
```

- Each instance has its own Redis publisher and subscriber. An event is delivered locally and published once, with an origin ID to suppress its own notification. Chat, leaderboard and innings summaries are also distributed.
- A client can reconnect to either gateway using the same sequence cursor. SQL supplies missed events in order. If Redis drops an ephemeral notification, a periodic PostgreSQL high-water check repairs the ball sequence; during an outage this repair may exceed the healthy-path one-second latency bound. Redis recovery reconnects clients to refresh persisted social data.
- Only the primary should run the match clock. The PostgreSQL row lock remains a second protection against duplicate scheduled balls. Do not expose the secondary API directly: HTTP requests and AI moderation stay on the primary, while Nginx distributes WebSocket connections. This keeps Gemini quota and local auth limits on one process. Multiple API processes would require shared limits (e.g. Redis counters).
- Redis is optional: the single-process deployment remains supported when `REDIS_URL` is absent.

## Reproduce the integration check

Start Redis and **a fresh disposable** native PostgreSQL database. Never set these test URLs to production. The script launches the real application in two separate Node processes and opens 25 WebSocket clients on each gateway. It checks 6 deliveries per client, verifies chat crosses the gateway boundary, then reconnects to the other gateway for SQL replay.

```bash
# From server/ (replace both with disposable local test URLs)
REDIS_TEST_DATABASE_URL=postgresql://localhost/krikbuzz_test \
REDIS_TEST_URL=redis://127.0.0.1:6379 \
node scripts/verify-redis.mjs
```

## Local verification result

December 26, 2026: two independent Node processes (one clock), native PostgreSQL and a real Redis 7.2.10 instance. The load script observed 300/300 ordered deliveries across 50 concurrent clients at sequences 5–10, maximum local latency 358 ms. Chat reached both gateways and a reconnect on the other gateway replayed its missed sequence. The Dec 26 CI run independently passed 300/300 deliveries and cross-gateway chat/replay with 50 clients and a maximum observed local latency of 36 ms. These are local/CI results, not public AWS or 100,000-client capacity claims.

## Public deployment topology

The two systemd services share a local, private Redis connection, PostgreSQL database and channel. The sample configuration illustrates the topology without credentials. Primary service listens privately at 7001 with the simulator on; secondary listens privately at 7002 with `SIMULATOR_ENABLED=false`. Use `HOST=127.0.0.1` on both. Keep the Redis port private and use an authenticated/private Redis connection if remote.

The WebSocket routing pattern (TLS configuration omitted):

```nginx
upstream krikbuzz_websockets {
    least_conn;
    server 127.0.0.1:7001;
    server 127.0.0.1:7002;
}
# inside HTTPS server block:
location /ws {
    proxy_pass http://krikbuzz_websockets;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_read_timeout 60s;
    proxy_set_header X-Forwarded-For $remote_addr;
}
location / {
    proxy_pass http://127.0.0.1:7001;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
}
```

Each service exposes a health endpoint; Nginx proxies public HTTPS and WebSocket upgrades. PostgreSQL holds all durable records. Redis Pub/Sub does not provide durable delivery; Redis Streams or a transactional outbox would improve notification durability at larger scale.

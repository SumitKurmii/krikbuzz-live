# Krikbuzz Live — Architecture

[Live application](https://krikbuzz-13-239-96-140.sslip.io/) · [README](README.md) · [Detailed API and verification notes](docs/ENGINEERING.md) · [Redis integration](docs/REDIS.md)

## System architecture

```mermaid
flowchart LR
  F["React/PWA browser"] -->|"HTTPS API"| N["Nginx TLS"]
  F -->|"WSS /ws"| N
  N -->|"HTTP + WebSocket"| A["Primary Node/Express :7001"]
  N -->|"WebSocket"| B["Secondary Node gateway :7002"]
  T["Single 2.5 s T10 clock"] --> A
  A -->|"Transactional scoring + settlement"| P[("PostgreSQL · persistent EBS")]
  A -->|"Committed events"| R[("Redis Pub/Sub")]
  R --> B
  P -->|"Ordered SQL replay"| A
  P -->|"Ordered SQL replay"| B
  A -->|"Bounded async requests"| G["Gemini"]
  G -->|"Validated selections / moderation"| A
  A -->|"Independent deterministic ODI"| O["ODI polling endpoint"]
  A -->|"Opt-in wickets"| W["Web Push service"]
  W --> F
  F --> L[("Local public scorecard cache")]
```

The deployed primary and secondary run as independent systemd services on AWS EC2. Only the primary generates deliveries and handles public HTTP/AI requests. Nginx terminates HTTPS and distributes WebSockets; Redis notifications extend fan-out across gateways. PostgreSQL is the durable authority.

## Data model

```mermaid
erDiagram
    MATCHES ||--o{ BALLS : contains
    MATCHES ||--o{ PREDICTIONS : receives
    MATCHES ||--o{ CHAT : contains
    USERS ||--o{ SESSIONS : authenticates
    USERS ||--o{ PREDICTIONS : places
    USERS ||--o{ CHAT : sends
    USERS ||--o| WICKET_ALERTS : subscribes
    MATCHES {
        text id PK
        jsonb state
        bigint next_due_ms
    }
    BALLS {
        text match_id PK, FK
        int seq PK
        int game_id
        int innings
        int over_no
        jsonb event
    }
    USERS {
        int id PK
        text email UK
        text password_hash
        text role
    }
    SESSIONS {
        text token_hash PK
        int user_id FK
        timestamptz expires_at
    }
    PREDICTIONS {
        text match_id PK, FK
        int game_id PK
        int innings PK
        int over_no PK
        int user_id PK, FK
        text bucket
        int points
        boolean voided
    }
    CHAT {
        int id PK
        text match_id FK
        int user_id FK
        text body
        timestamptz sent_at
    }
    WICKET_ALERTS {
        int user_id PK, FK
        text endpoint UK
        jsonb keys
        timestamptz expires_at
    }
```

- `matches` holds authoritative state and next scheduled delivery. `balls` uses unique `(match_id, seq)` and an index over game/innings/over for replay and settlement.
- `predictions` enforces one pick per fan/game/innings/over; points are nullable until settlement and restricted to 0/3/10. Incomplete overs are voided.
- `sessions` stores token digests, not plaintext tokens; user passwords are salted scrypt hashes and roles are server enforced.
- `summaries` stores three generated highlights by delivery sequence. `push_identity` stores server-generated push credentials privately in the database, and `wicket_alerts` stores expiring opt-in subscriptions.
- The optional ODI uses a deterministic UTC/seeded simulator instead of the durable T10 delivery table, with separate chat and prediction records. Only `demo` is in the mandatory WebSocket discovery response.

Exact schema: [server/src/schema.sql](server/src/schema.sql).

## Ball lifecycle and ordered recovery

1. The single simulator acquires the match-row lock, rechecks the next due time and determines a legal outcome.
2. Scoring, delivery insert, prediction settlement and match-state update commit together. The next game begins at the normal 2.5 s cadence; the winner celebration is UI-only.
3. Broadcast only after commit, locally and over Redis. Each socket tracks the highest committed sequence and its last sent sequence.
4. A reconnect sends `since=<last contiguous applied sequence>`. The gateway reads ascending SQL pages and extends the target as new balls arrive. The browser rejects duplicates/gaps. Chat, leaderboard and summary messages received during replay queue in a bounded buffer, then flush at catch-up; the browser also refreshes durable social state.
5. Redis outages or slow sockets can require catch-up; the database remains the source of truth.

## AI and safety

The scoring engine, shared scorecard and stored events produce all cricket facts. Gemini chooses bounded phrase plans or fact identifiers, not numerical values. Unqualified top-scorer questions consider both revealed innings; the scorecard and answers share batting statistics. Unsupported external statistics are refused. Commentary is asynchronous and cached, with deterministic fallbacks; scoring never waits for an LLM. AI moderation checks arbitrary chat before commit; explicit safe cheers are available when the model is unavailable, and arbitrary unmoderated messages fail closed.

## API surface

| Method | Endpoint |
| --- | --- |
| GET | /api/health |
| POST | /api/auth/signup |
| POST | /api/auth/login |
| GET | /api/matches |
| GET | /api/matches/:id/balls?since= |
| WS | /ws?matchId=demo&since= |
| POST | /api/matches/:id/predictions |
| GET | /api/matches/:id/leaderboard |
| POST | /api/matches/:id/chat |
| POST | /api/matches/:id/ask |
| POST | /api/matches/:id/simulate (admin only for demo) |

The required protocol is implemented for `demo`. The independent ODI is accessible through its explicit polling endpoint and is not advertised as a mandatory WebSocket match.

## Trade-offs and future scale

| Decision | Benefit and limitation |
| --- | --- |
| Single authoritative clock + SQL transactions | Prevents duplicate/out-of-order scoring and late picks. Scale gateways rather than creating multiple independent simulators. |
| Redis Pub/Sub with SQL replay | Low-latency cross-gateway fan-out; ephemeral Redis notifications are not durable. A transactional outbox or durable stream would strengthen failure recovery at scale. |
| Cached, bounded model requests | Costs and failures cannot stall the match. Some balls and highlights use local deterministic fallbacks; arbitrary chat can be temporarily unavailable when model quota is exhausted. |
| Optional independent ODI polling | Additional match without changing the judged T10 delivery contract. At large scale, share cached snapshots or move the optional stream to a dedicated push channel. |
| Bounded offline public scorecard | Restores the latest saved T10 history and clearly timestamps it; uncached archives and live data still need connectivity. |
| 100,000-fan design | A 1 KB event every 2.5 s to 100,000 fans is about 40 MB/s outbound application payload before overhead. Network egress, socket buffers and reconnect bursts need measured gateway scaling, centralized limits and durable publication. This is an estimate, not a tested capacity claim. |

Verified: [37 automated tests, production build, replay and 50-client Redis integration](https://github.com/SumitKurmii/krikbuzz-live/actions/runs/52090782029). Public latency measurements and their limitations are recorded in [docs/ENGINEERING.md](docs/ENGINEERING.md).

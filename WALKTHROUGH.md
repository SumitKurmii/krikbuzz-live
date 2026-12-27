# Technical walkthrough

[Live application](https://krikbuzz-13-239-96-140.sslip.io/) · [Project overview](README.md) · [Engineering notes](docs/ENGINEERING.md)

## 1. Follow a delivery

A single timer generates a delivery every 2.5 seconds. The simulator locks the match row in PostgreSQL, applies cricket scoring rules, commits the next sequence and any settled predictions in one transaction, then publishes to connected clients. Redis forwards the committed event to the second gateway. The next match starts at the normal delivery cadence; the result celebration is only a UI presentation.

## 2. Recover a disconnected fan

A fan who last applied sequence 410 reconnects with `/ws?matchId=demo&since=410`. The gateway reads 411 onward from PostgreSQL in ascending order. If a new delivery arrives during that query, it extends the replay target before switching to live updates. The client suppresses duplicates and retries from its last contiguous sequence on a gap. This is ordered application-level recovery, not exactly-once network delivery. Social events during replay are queued in a bounded buffer, then sent after the ball replay. Durable chat, leaderboard and summary snapshots are refreshed on reconnect.

## 3. Keep AI grounded

The engine calculates all runs, wickets, player totals and over statistics. The scorecard and Ask share batting calculations; a match-wide top-scorer query checks both innings. Gemini selects only bounded, curated commentary plans or verified fact identifiers. Each delivery renders those plans against its own event state. Questions about external competitions or unsupported statistics are refused; arbitrary model text cannot invent statistics. The AI work is asynchronous and cached, with rate budgets and deterministic fallbacks. Chat moderation is fail-closed when the provider is unavailable, except for explicitly safe predefined phrases.

## 4. Protect fan interactions

Signup creates a fan with a salted password hash; bearer tokens identify persisted sessions. Only the server can authorize admin simulation. Predictions are uniquely keyed per fan/game/innings/over, lock when the first delivery starts the over (including illegal balls), and settle in the delivery transaction. Chat has a per-fan rate limit and moderation before storage and broadcast.

## 5. Scale without inventing capacity

At 100,000 connected fans, a 1 KB event every 2.5 seconds represents about 40 MB/s of payload before protocol overhead. The likely first bottlenecks are gateway bandwidth, socket buffers and reconnect bursts. The deployed two-gateway design distributes clients while a single simulator retains authority. A larger installation needs independently scaled gateways, a durable transactional outbox, shared rate limits, and measured reconnect-storm and capacity tests.

## 6. Reproduce the review

The public deployment runs on AWS EC2 with HTTPS/Nginx, systemd, native PostgreSQL and Redis. Use the [reviewer quick start](README.md#reviewer-quick-start) or the [local and API test instructions](docs/ENGINEERING.md). CI covers the contract, database restart, two gateways and reconnection with disposable services. No production admin credentials or database access are needed to evaluate the public demo.

[Current CI results](https://github.com/SumitKurmii/krikbuzz-live/actions) · [Redis topology and test methodology](docs/REDIS.md)

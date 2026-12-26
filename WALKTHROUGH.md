# Technical walkthrough

[Live application](https://krikbuzz-13-239-96-140.sslip.io/) · [Project overview](README.md) · [Engineering notes](docs/ENGINEERING.md)

## Match centre

| Capability | Implementation |
| --- | --- |
| Live scoreboard | A single clock commits each delivery and broadcasts its sequence through WebSockets. |
| Scorecards and archives | Complete stored game events reconstruct both innings; the live cursor reconciles concurrent updates. |
| Offline recovery | The service worker caches public assets, and reconnects replay missed deliveries in order. |
| Fan predictions | Transactional match locks and database uniqueness prevent late or duplicate picks. |
| AI commentary and Q&A | Gemini selects curated phrases or verified facts. The scoring engine supplies every statistic. |
| Chat and alerts | Authenticated, moderated chat with per-user limits; time-limited opt-in Web Push alerts. |

## Ordered replay example

If a client loses connectivity after applying sequence 410, the server may commit 411–413 while it is offline. The client reconnects with `since=410`. The hub registers the socket, reads committed deliveries in order, and raises the replay target as newer deliveries arrive. Only then can contiguous live events bypass SQL. The client ignores duplicates and reconnects on gaps.

This provides ordered recovery with duplicate suppression, not exactly-once network delivery.

## Design limits

- The service can run one simulator with one or two WebSocket gateways. The optional [Redis transport](docs/REDIS.md) distributes committed events; API traffic remains on the primary for quota and rate-limit consistency.
- Gemini responses have constrained selection and deterministic fallbacks. Unsupported questions are refused, rather than answered from unrelated data.
- The leaderboard is cumulative across simulated games. Unfinished overs are void.
- Web Push requires browser permission, a working service worker and HTTPS. Push delivery is best effort.

## Scaling plan

At 100,000 connected fans, a 1 KB message every 2.5 seconds represents roughly 40 MB/s before protocol overhead. Scale the existing single authoritative clock and optional Redis fan-out further with distributed WebSocket gateways and a transactional outbox. Keep PostgreSQL as the replay source. Benchmark connection counts, pending buffers, latency and reconnect storms. This is a design proposal, not a tested capacity claim.

## Deployment and updates

Production runs on AWS EC2 with persistent PostgreSQL, Nginx, HTTPS and systemd. The `main` branch is the submission branch.

Review changes before updating and preserve the existing environment and database. Never run a second simulator against production data.

```bash
cd ~/krikbuzz-live
git status --short
git fetch origin
git diff --stat HEAD origin/main
git switch main
git pull --ff-only origin main
npm run build
sudo systemctl restart krikbuzz
sudo systemctl is-active krikbuzz
curl --retry 8 --retry-connrefused --retry-delay 2 -fsS https://krikbuzz-13-239-96-140.sslip.io/api/health
```

Verify the advancing score, retained user data and WebSocket recovery. Run automated tests only against disposable test databases. Keep a known-good commit and database backup for rollback.

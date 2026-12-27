# Krikbuzz Live

![Krikbuzz Live project banner](docs/assets/krikbuzz-banner.svg)

A mobile-first cricket match centre with continuously simulated matches, real-time WebSocket scores, grounded AI commentary, predictions, and moderated fan chat.

**India AI Open · Round 2 · Sumit Kurmi**

[Live demo](https://krikbuzz-13-239-96-140.sslip.io/) · [Technical walkthrough](WALKTHROUGH.md) · [Engineering and API reference](docs/ENGINEERING.md) · [Redis topology](docs/REDIS.md) · [CI results](https://github.com/SumitKurmii/krikbuzz-live/actions)

![React](https://img.shields.io/badge/React-19-087ea4?logo=react&logoColor=white) ![Node](https://img.shields.io/badge/Node.js-24-339933?logo=node.js&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Persistence-4169e1?logo=postgresql&logoColor=white) ![AWS](https://img.shields.io/badge/AWS-EC2-232f3e) ![Tests](https://img.shields.io/badge/Tests-34%20passing-238636)

> All scores are simulated, not a real-world live feed or historical ball-by-ball replay. The primary T10 uses India–Australia lineups; the separate ODI uses India–Sri Lanka 2011 final lineups. Earlier archived T10 games retain their original fictional names.

## Reviewer quick start

1. Open the live link. The India–Australia T10 (`demo`) advances every 2.5 seconds, including across match boundaries. No account is required to view scores.
2. Open ball-by-ball, scorecard, match insights and completed games. Switch to the separate ODI to compare both streams.
3. Create a fan account to predict the next over and send chat messages. Observe locks, scoring and the live leaderboard. Try a match-data question such as “Who is the top scorer?”
4. Disconnect and reconnect to see ordered recovery. On a supported browser, opt in to wicket notifications or try voice questions.

## Requirement coverage

| Requirement | Implementation |
| --- | --- |
| M1 — Auth and roles | Salted password hashes, bearer sessions, server-side fan/admin authorization; anonymous/admin-only route checks |
| M2 — Live feed | Persistent ordered deliveries, legal-ball overs, run rate, both innings scorecards |
| M3 — Realtime | WebSocket fan-out, PostgreSQL replay from the last sequence; one authoritative clock |
| M4 — Predictions | Atomic locking and unique picks per over, exact/adjacent bucket scores of 10/3, live leaderboard |
| M5 — Fan chat | Authenticated per-match messages, 5 per 10 seconds, AI moderation, abuse rejected |
| M6 — AI | Outcome-specific Gemini-selected commentary plans rendered against each ball, grounded questions from stored facts, nonblocking deterministic fallbacks |
| M7 — Product quality | Responsive layout, loading/error/offline states, keyboard labels and reduced-motion support |
| G1 | Redis Pub/Sub across two WebSocket gateways |
| G2 | Post-innings summary with three highlights |
| Bonuses | Wicket Web Push, offline scorecard PWA, voice Ask (browser support dependent) |

## Additional product features

- Independent 50-over ODI with separate scorecard, fan features and simulation clock.
- Interactive delivery replay, innings worm and seeded chase-win estimates.
- Complete archived games, Player of the Match and match-end celebration; the result panel does not pause the T10 delivery stream.
- Commentary Studio: five editorial styles, three detail modes, Hindi/Hinglish options.
- Three pinned match questions, 15 suggestions and custom typed or spoken questions.

## Architecture

```mermaid
flowchart LR
    T["2.5s match clock"] --> E["Scoring engine"]
    E --> TX["Atomic transaction"]
    TX --> DB[("PostgreSQL")]
    TX --> W["WebSocket hub"]
    W --> UI["React match centre"]
    W --> R[("Redis Pub/Sub")]
    R --> G["Second gateway"]
    G --> UI
    DB --> P["Ordered replay and archives"]
    P --> UI
    DB --> F["Verified match facts"]
    F --> AI["Gemini fact / phrase selection"]
    AI --> UI
    F --> UI
```

PostgreSQL is authoritative: each delivery and settled prediction commit atomically before broadcast. Redis distributes notifications, not durable state. Reconnects read ordered SQL history. The AI provider never supplies cricket statistics; the engine computes and validates them, with quotas and fallbacks keeping the score stream independent of AI.

## Measured verification

| Check | Result |
| --- | --- |
| Automated tests | **34 tests**, including scoring, authorization, prediction locking, chat, replay, persistence and completion cadence |
| Public WebSocket fan-out (Dec 26) | **3,000/3,000** ordered deliveries to 50 simultaneous clients |
| Public follow-up (Dec 26) | **600/600** deliveries; estimated p95 118 ms, max 132 ms (113 ms clock uncertainty) |
| Recovery | Ordered replay, 3,000-ball return and persisted user data across restart verified |
| Two Redis gateways (CI, Dec 26) | **300/300** ordered deliveries to 50 clients; cross-gateway chat and replay passed |

Performance results are specific sampled runs, not a claim of unlimited capacity. Full methodology and limitations are in the [engineering notes](docs/ENGINEERING.md). Current build/test and gateway checks are available in [GitHub Actions](https://github.com/SumitKurmii/krikbuzz-live/actions).

## Run and evaluate locally

Requires Node.js 24.

```bash
git clone https://github.com/SumitKurmii/krikbuzz-live.git
cd krikbuzz-live
npm run build
npm start
```

Open http://localhost:7001. Local development uses embedded PostgreSQL-compatible storage, so credentials are not required. In a separate terminal run `npm test`. The [API reference and load verification](docs/ENGINEERING.md) describe how to reproduce the contract tests with disposable data.

Production uses AWS EC2 (Ubuntu), Nginx/TLS, systemd, native PostgreSQL on persistent EBS and two Redis-connected WebSocket gateways. Optional configuration is documented in [server/.env.example](server/.env.example); no production credentials are needed for review.

## Design boundaries

The required `demo` stream uses one persisted simulator; the separate `odi-demo` is an independent deterministic simulation and uses HTTP polling for its social features. AI calls use cached outcome plans, factual question classification and strict moderation limits rather than one expensive model request per delivery. At 100,000 fans, a transactional outbox, shared API limits, additional gateways and measured load tests would be needed. Push alerts and speech recognition depend on browser support. [Technical walkthrough](WALKTHROUGH.md)

Real lineup references: [Cricket Australia](https://www.cricket.com.au/news/4397141/australia-v-india-fourth-t20i-gold-coast-stadium-carrara-toss-team-news-playing-xi-glenn-maxwell-mitch-marsh-suryakumar-yadav) and [BCCI](https://www.bcci.tv/news/article/toss-report-ind-v-sl-2011-cwc-final). Scores and player awards are generated solely by the simulators.

Built with AI-assisted implementation, testing and documentation.

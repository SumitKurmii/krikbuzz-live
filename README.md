# Krikbuzz Live

> [!TIP]
> **[▶ Open the live demo](https://krikbuzz-13-239-96-140.sslip.io/)**
>
> Public AWS-hosted match centre. No sign-in required to view live scores.

[![Krikbuzz Live project banner — open the live app](docs/assets/krikbuzz-banner.svg)](https://krikbuzz-13-239-96-140.sslip.io/)

A mobile-first cricket match centre with continuously simulated matches, real-time WebSocket scores, grounded AI commentary, predictions, and moderated fan chat.

**India AI Open · Round 2 · Sumit Kurmi**

[Architecture and data model](ARCHITECTURE.md) · [Technical walkthrough](WALKTHROUGH.md) · [Engineering and API reference](docs/ENGINEERING.md) · [Redis topology](docs/REDIS.md) · [CI results](https://github.com/SumitKurmii/krikbuzz-live/actions)

![React](https://img.shields.io/badge/React-19-087ea4?logo=react&logoColor=white) ![Node](https://img.shields.io/badge/Node.js-24-339933?logo=node.js&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Persistence-4169e1?logo=postgresql&logoColor=white) ![AWS](https://img.shields.io/badge/AWS-EC2-232f3e) ![Tests](https://img.shields.io/badge/Tests-37%20passing-238636)

> All scores are simulated, not a real-world live feed or historical ball-by-ball replay. The primary T10 uses India–Australia lineups; the separate ODI uses India–Sri Lanka 2011 final lineups. Earlier archived T10 games retain their original fictional names.

## Reviewer quick start

1. Open the live link. The India–Australia T10 (`demo`) advances every 2.5 seconds, including across match boundaries. No account is required to view scores.
2. Open ball-by-ball, scorecard, match insights and completed games. Switch to the separate ODI to compare both streams.
3. Create a fan account to predict the next over and send chat messages. Observe locks, scoring and the live leaderboard. Try a match-data question such as “Who is the top scorer?”
4. Disconnect and reconnect to see ordered recovery. On a supported browser, opt in to wicket notifications or try voice questions.

## Implemented features

The following capabilities are implemented in the live application, not proposed future work. The rubric references indicate which evaluation criteria they address.

| Implemented capability | What Krikbuzz delivers | Rubric |
| --- | --- | --- |
| Authentication and authorization | Fan signup/login, salted password hashes, bearer sessions and server-enforced fan/admin roles | M1 |
| Continuous live match | T10 deliveries every 2.5 seconds across match boundaries, persisted sequence numbers, legal-ball overs, runs, wickets and run rate; both innings scorecards | M2 |
| Realtime delivery and recovery | WebSocket fan-out after PostgreSQL commit; ordered reconnect replay from the last applied sequence | M3 |
| Fan predictions and leaderboard | Transactional over locking, unique picks per fan/game/innings/over, 10/3/0 scoring and live leaderboard updates | M4 |
| Moderated fan chat | Authenticated per-match messages, rate limit of 5 per 10 seconds, AI moderation and HTTP 422 abuse rejection | M5 |
| Grounded AI commentary and Ask | Outcome-specific Gemini-selected commentary plans rendered against each delivery; match-wide and innings-specific Q&A from shared scorecard facts, unsupported-question refusal and nonblocking local fallbacks | M6 |
| Responsive match centre | Mobile-first layout, loading/error/offline states, keyboard labels, reduced-motion support and dark mode | M7 |
| Distributed realtime | Redis Pub/Sub across two deployed WebSocket gateways with one authoritative simulator and PostgreSQL replay | G1 |
| Innings recap | Post-innings summary with three grounded highlights | G2 |

### Implemented bonus features

- **Wicket push notifications:** opt-in Web Push alerts on supported browsers.
- **Offline scorecard PWA:** cached public assets, the latest complete T10 game history up to its saved delivery, and ordered recovery on reconnect.
- **Voice Ask:** supported browsers can take spoken match questions as well as typed queries.

### Implemented beyond the official rubric

- **Second independent ODI:** a complete 50-over India–Sri Lanka simulation with separate scorecard, fan features and simulation clock.
- **Interactive delivery replay:** timeline, individual ball controls and autoplay.
- **Match insights:** innings worm chart and seeded chase-win probability estimates.
- **Completed-match archive:** full innings histories, deterministic Player of the Match and visual celebrations without stopping the T10 stream.
- **Commentary Studio:** five original editorial styles, three detail modes and Hindi/Hinglish options.
- **Expanded Ask experience:** three pinned match questions, 15 additional suggestions and custom typed or spoken questions.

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

PostgreSQL is authoritative: each delivery and settled prediction commit atomically before broadcast. Redis distributes notifications, not durable state. Reconnects read ordered SQL history and flush bounded social updates after replay. The AI provider never supplies cricket statistics; the engine computes and validates them, with quotas and fallbacks keeping the score stream independent of AI.

## Measured verification

| Check | Result |
| --- | --- |
| Automated tests | **37/37 passed**, including scoring, authorization, prediction locking, chat, replay, persistence and completion cadence |
| Public WebSocket fan-out (Dec 26) | **3,000/3,000** ordered deliveries to 50 simultaneous clients |
| Public follow-up (Dec 26) | **600/600** deliveries; estimated p95 118 ms, max 132 ms (113 ms clock uncertainty) |
| Recovery | Ordered replay, 3,000-ball return and persisted user data across restart verified |
| Two Redis gateways (CI, Dec 27) | **300/300** ordered deliveries to 50 clients; maximum observed local latency 5 ms; cross-gateway chat and replay passed |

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

## Test logins and evaluation

- The public scoreboards and Ask work without authentication. For predictions, chat and wicket alerts, select **Sign in → Sign up** and create a disposable fan account with a unique email address and a password of at least eight characters. No external email-verification step is required. Sign out and log in with the same account to verify persistence.
- For local evaluation only, example input is name `Reviewer`, email `reviewer@example.invalid`, and a newly chosen test password (not an existing credential). Signup creates the account; this is not a seeded production login.
- No shared production password, admin account, API key or database credential is published. The disposable test suite verifies both fan and admin authorization, including a fan's 403 and an anonymous caller's 401 on the simulation endpoint.

## AI usage log

| Stage | AI-assisted work | Verification |
| --- | --- | --- |
| Development | ChatGPT/Codex assistance with planning, implementation, refactoring, debugging and test drafting | Code reviewed against the brief; isolated scoring, auth, prediction and persistence tests |
| Reliability and presentation | AI-assisted WebSocket/Redis integration, frontend iteration, documentation and independent review | Public 50-client measurements, replay/Redis integration and CI |
| Final review | Independent AI review identified incorrect match-wide leaders, scope handling, balls faced, social replay and offline cache gaps; targeted fixes implemented | P0/P1 regression tests; final [37/37 CI result](https://github.com/SumitKurmii/krikbuzz-live/actions/runs/52090782029) |
| Runtime | Gemini selects valid commentary/fact IDs, ranks innings highlights and moderates chat | Structured validation, numeric facts computed from stored events, bounded requests and deterministic fallbacks |

The runtime sends no API key to the browser. AI-generated work is not a substitute for understanding the implementation; the engineering walkthrough documents the main design decisions and known limitations.

## Design boundaries

The required `demo` stream uses one persisted simulator and is the only match advertised by the WebSocket discovery endpoint `GET /api/matches`. The optional ODI remains independently accessible in the UI through its polling endpoint. AI calls use cached outcome plans, factual question classification and strict moderation limits rather than one expensive model request per delivery. At 100,000 fans, a transactional outbox, shared API limits, additional gateways and measured load tests would be needed. Push alerts and speech recognition depend on browser support. [Technical walkthrough](WALKTHROUGH.md)

Real lineup references: [Cricket Australia](https://www.cricket.com.au/news/4397141/australia-v-india-fourth-t20i-gold-coast-stadium-carrara-toss-team-news-playing-xi-glenn-maxwell-mitch-marsh-suryakumar-yadav) and [BCCI](https://www.bcci.tv/news/article/toss-report-ind-v-sl-2011-cwc-final). Scores and player awards are generated solely by the simulators.

Built with AI-assisted implementation, testing and documentation.

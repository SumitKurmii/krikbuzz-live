# Krikbuzz Live

![Krikbuzz Live project banner](docs/assets/krikbuzz-banner.svg)

**A real-time cricket match centre that brings ball-by-ball scores, AI-powered commentary and interactive fan features into one mobile-first experience.**

India AI Open | Round 2 | Built by [Sumit Kurmi](https://github.com/SumitKurmii)

[**Open the live application**](https://krikbuzz-13-239-96-140.sslip.io/) · [Engineering notes](docs/ENGINEERING.md) · [Redis fan-out](docs/REDIS.md) · [Walkthrough](WALKTHROUGH.md) · [CI checks](https://github.com/SumitKurmii/krikbuzz-live/actions)

![React](https://img.shields.io/badge/React-19-087ea4?logo=react&logoColor=white) ![Node](https://img.shields.io/badge/Node.js-24-339933?logo=node.js&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Persistence-4169e1?logo=postgresql&logoColor=white) ![AWS](https://img.shields.io/badge/AWS-EC2-232f3e) ![Tests](https://img.shields.io/badge/Tests-26%20passing-238636)

> A continuous **simulated** India vs Australia T10 match with fictional squads, not a real-world live cricket feed.

## What you can do

| Feature | Experience |
| --- | --- |
| Live score | Ball-by-ball WebSocket updates every 2.5 seconds |
| Scorecards | Batting, bowling and over details for both innings; browse completed matches |
| Distributed real-time | Optional Redis Pub/Sub across two independent gateways with one durable score stream |
| Commentary Studio | Five original editorial channels, three depth modes, Hindi/Hinglish options and match-aware calls |
| Ask the match | Three pinned questions, 15 additional suggestions, custom typed or voice questions grounded in match data |
| Fan predictions | Predict the next over, earn points and climb the leaderboard |
| Fan chat | Sign-in, moderated messages, reserved AI quota and per-user limits |
| Wicket alerts | Opt-in Web Push for ten minutes on supported browsers |
| Match insights | Interactive delivery replay, cumulative runs comparison and over-by-over seeded chase-win estimates; both current and completed games |
| Experience | Responsive UI, animated loading, dark mode, reduced-motion support and offline recovery |

## Architecture

```mermaid
flowchart LR
    T["2.5s match clock"] --> E["Scoring engine"]
    E --> TX["Atomic transaction"]
    TX --> DB[("PostgreSQL")]
    TX --> W["WebSocket hub"]
    W --> UI["React match centre"]
    DB --> R["Ordered replay and archives"]
    R --> UI
    DB --> F["Verified match facts"]
    F --> AI["Gemini fact / phrase selection"]
    AI --> UI
    F --> UI
```

- **Single source of truth:** PostgreSQL commits each delivery and updates score/predictions atomically. Every delivery has a monotonically increasing sequence.
- **Reconnection:** missed deliveries replay from the last applied sequence; duplicates and gaps are handled without inventing scores.
- **Grounded AI:** Gemini selects curated commentary or verified facts; the application computes the numbers. Local fallbacks and request caps protect the free API quota.
- **Deployment:** AWS EC2 (Ubuntu), Nginx reverse proxy, HTTPS via Let's Encrypt, systemd and PostgreSQL on persistent EBS storage. Optional Redis fan-out was verified locally with two independent Node processes and a shared native PostgreSQL database.

## Measured results

| Check | Result |
| --- | --- |
| Automated tests | **26/26 passed** on the final reliability release |
| Public WebSocket fan-out | **3,000/3,000** messages delivered in order to 50 simultaneous clients |
| Public follow-up | **600/600** messages, estimated p95 118 ms, max 132 ms |
| Recovery | Ordered replay and 3,000-ball return verified; user data preserved across restart |
| Two Redis gateways (local) | **300/300** ordered deliveries to 50 clients split across two processes, maximum observed latency 358 ms; cross-gateway chat and replay passed |

The measurements are from specific test runs on December 26, 2026, not an unlimited capacity claim. Clock uncertainty and reproducible commands are documented in the [engineering notes](docs/ENGINEERING.md).

## Run locally

Requires Node.js 24.

```bash
git clone https://github.com/SumitKurmii/krikbuzz-live.git
cd krikbuzz-live
npm run build
npm start
```

Open **http://localhost:7001**. Local mode uses an embedded PostgreSQL-compatible database, so you can explore without configuring credentials.

```bash
npm test
```

For hosting, configure persistent `DATABASE_URL`, `PORT` and optionally `GEMINI_API_KEY` on the backend. See [server/.env.example](server/.env.example). Never commit your real environment file.

## Project structure

```text
krikbuzz-live/
├── server/
│   ├── src/          # Match engine, storage, WebSockets, auth and AI
│   ├── shared/       # Original commentary library
│   ├── web/          # React application
│   ├── test/         # Scoring, persistence, replay and integration tests
│   └── scripts/      # WebSocket load / recovery verification
├── docs/             # Architecture and engineering detail
└── WALKTHROUGH.md    # Technical walkthrough and deployment guide
```

## Design trade-offs

The application defaults to one simulator and supports an optional second WebSocket gateway with Redis Pub/Sub. A larger deployment needs a durable transactional outbox, centralized API limits and additional load testing. Gemini access and browser notification support vary. Scoring never depends on AI availability.

[Read the full technical details →](docs/ENGINEERING.md)

Built with AI-assisted implementation, testing and documentation.

### Two independent simulation streams
- `demo` is still the required persisted T10 simulator and retains its original API, WebSocket route and fan features. Only newly started games carry the 2025 lineup identifier; archived games preserve their fictional names. Real XI source: [Cricket Australia, 6 November 2025](https://www.cricket.com.au/news/4397141/australia-v-india-fourth-t20i-gold-coast-stadium-carrara-toss-team-news-playing-xi-glenn-maxwell-mitch-marsh-suryakumar-yadav).
- `odi-demo` is an independent 50-over simulation inspired by the [2011 World Cup final playing XIs (BCCI)](https://www.bcci.tv/news/article/toss-report-ind-v-sl-2011-cwc-final). It does not reproduce the real match or assert historical scores. A deterministic seeded game and the server UTC clock produce a common sequence for all clients, including after restarts; completed scores remain visible for three delivery intervals before the next seeded game. Fetch `GET /api/matches/odi-demo/balls` or use `?gameId=...&since=...` for incremental deliveries. Both match cards remain visible and update while either match is selected (ODI polls every 2.5 seconds when selected, 5 seconds otherwise). The ODI tab includes rule-based commentary, match insights, grounded Ask, independent fan chat and practice predictions. Chat moderation and custom questions share the existing bounded AI provider budget; the ODI delivery generator does not invoke Gemini. Fan data stays isolated by match ID. ODI chat and leaderboard update via HTTP polling, not the T10 WebSocket. ODI predictions are practice points in a publicly seeded simulation, not a competitive or betting market.

Completed-match lifecycle: the T10 final delivery commits a 30-second between-game countdown and a deterministic Player of the Match (batting runs + 20 points per wicket) with the score. Restarts, Redis fan-out, delivery sequence and pending predictions remain intact. ODI preserves its original seeded schedule and ~10-second pause; the revealed final delivery carries the same award and timing fields. Both results represent simulated performances, not real awards.

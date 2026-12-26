# Krikbuzz Live

![Krikbuzz Live project banner](docs/assets/krikbuzz-banner.svg)

**A real-time cricket match centre that brings ball-by-ball scores, AI-powered commentary and interactive fan features into one mobile-first experience.**

India AI Open | Round 2 | Built by [Sumit Kurmi](https://github.com/SumitKurmii)

[**Open the live application**](https://krikbuzz-13-239-96-140.sslip.io/) · [Engineering notes](docs/ENGINEERING.md) · [Walkthrough](WALKTHROUGH.md) · [CI checks](https://github.com/SumitKurmii/krikbuzz-live/actions)

![React](https://img.shields.io/badge/React-19-087ea4?logo=react&logoColor=white) ![Node](https://img.shields.io/badge/Node.js-24-339933?logo=node.js&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Persistence-4169e1?logo=postgresql&logoColor=white) ![AWS](https://img.shields.io/badge/AWS-EC2-232f3e) ![Tests](https://img.shields.io/badge/Tests-21%20passing-238636)

> A continuous **simulated** India vs Australia T10 match with fictional squads, not a real-world live cricket feed.

## What you can do

| Feature | Experience |
| --- | --- |
| Live score | Ball-by-ball WebSocket updates every 2.5 seconds |
| Scorecards | Batting, bowling and over details for both innings; browse completed matches |
| Commentary Studio | Five original editorial channels, three depth modes, Hindi/Hinglish options and match-aware calls |
| Ask the match | Three pinned questions, 15 additional suggestions, custom typed or voice questions grounded in match data |
| Fan predictions | Predict the next over, earn points and climb the leaderboard |
| Fan chat | Sign-in, moderated messages and per-user limits |
| Wicket alerts | Opt-in Web Push for ten minutes on supported browsers |
| Match insights | Innings recaps and seeded chase-win estimates |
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
- **Deployment:** AWS EC2 (Ubuntu), Nginx reverse proxy, HTTPS via Let's Encrypt, systemd and PostgreSQL on persistent EBS storage.

## Measured results

| Check | Result |
| --- | --- |
| Automated tests | **21/21 passed** on the feature release |
| Public WebSocket fan-out | **3,000/3,000** messages delivered in order to 50 simultaneous clients |
| Public follow-up | **600/600** messages, estimated p95 118 ms, max 132 ms |
| Recovery | Ordered replay verified after disconnect; user data preserved across restart |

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

This release intentionally uses a single simulator and WebSocket gateway. A multi-instance deployment would require coordinated scheduling and cross-process fan-out (for example, a transactional outbox and Redis). Gemini access and browser notification support vary. The app keeps its core scoring independent of AI availability.

[Read the full technical details →](docs/ENGINEERING.md)

Built with AI-assisted implementation, testing and documentation.

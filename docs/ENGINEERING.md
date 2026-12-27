# Engineering notes

Technical reference for [Krikbuzz Live](../README.md). The public submission runs from `main` on AWS EC2 with persistent PostgreSQL. Both live streams are simulations using real-world lineups; earlier T10 archives retain fictional names. This project is not a live cricket data provider.

[Walkthrough and deployment guide](../WALKTHROUGH.md)

## How a delivery reaches a fan

```mermaid
flowchart TD
    A[Timer or admin] --> B[Lock match row]
    B --> C[Apply delivery and settle predictions]
    C --> D[(Commit score and event)]
    D --> E[WebSocket hub]
    D --> F[Highlights and wicket push]
    E --> G[Connected fans]
    D --> H[Ordered replay]
    H --> I[Returning fans]
    I -->|Caught up| G
```

## Run locally

Use Node 24. From the repository root run

```sh
cd server
npm ci
npm test
npm run build
npm start
```

Open http://localhost:7001 in a browser. Repeat the build after editing server/web. No account or database setup is needed for development. PGlite saves to server/.data and supports one running process. For a hosted server set DATABASE_URL to a persistent PostgreSQL database and PORT to the assigned port. Tables initialize at boot. Keep secrets out of git. Run one replica by default, or configure the optional [Redis fan-out topology](REDIS.md) with shared native PostgreSQL.

In another terminal inside server run

```sh
curl http://localhost:7001/api/health
curl http://localhost:7001/api/matches
node scripts/verify-live.mjs http://localhost:7001 30
```

The last command opens 50 sockets against your own running service, checks 30 live deliveries per client, disconnects and compares replay with HTTP history. It estimates latency using the server clock. The script also accepts the public origin for live verification. Local timing cannot establish public latency.

## Follow one delivery

1. server.js schedules a tick every 2.5 seconds. src/match.js locks the demo row with SELECT FOR UPDATE. A second timer must wait, then check when the next ball is due.
2. src/engine/simulator.js draws a weighted outcome. src/engine/scoring.js computes a new state. Six legal balls make an over. For 1, wide, 4, dot, bowled, no-ball, 2, 1 the result is 10/1, 1.0 overs, 2 extras and seq 8. Run rate uses runs times six divided by legal balls. A no-ball gives a free hit, and this simulator models only bowled wickets. Stable player IDs map to the selected simulated lineup.
3. The transaction stores the event, settles completed picks and updates the scoreboard. A failed transaction rolls everything back. The server publishes only after commit. A new game resets innings scores and increments gameId. The sequence keeps increasing, including at the 2.5-second game boundary; the previous-game UI card and confetti do not delay the server.
4. src/stream.js serializes the live event once and sends it to open clients. Sending still costs one write per client.

## Recover a disconnected fan

GET /api/matches lists the mandatory WebSocket match demo only, with lastSeq and nextPrediction. Render that snapshot, then connect to ws://localhost:7001/ws?matchId=demo&since=42 replacing 42 with the last sequence actually applied. Save each new seq only after applying its ball. Ignore duplicates and reconnect from the last contiguous seq if a gap appears.

If 43 through 45 were missed, the socket reads them in order from SQL. If 46 arrives during that query, the socket raises its target to 46 and reads again before returning to live sends. GET /api/matches/demo/balls?since=42 also returns all later deliveries up to a fixed snapshot. Explicit since=0 fetches the whole stream. Omitting since on WebSocket starts with the latest delivery. Chat, leaderboard and summary events received during replay are buffered per socket and sent after catch-up. The browser refreshes durable social state when reconnecting and after recovery; a slower HTTP response cannot replace a newer leaderboard broadcast. Slow or repeatedly overflowing sockets reconnect rather than silently dropping updates.

## Try in Postman

Send JSON with Content-Type application/json. Paths below use the same host as health.

- POST /api/auth/signup with {"email":"fan@example.org","name":"Fan","password":"local-example-123"}. Use POST /api/auth/login with email and password to sign in again. Copy token into Postman's Bearer Token field. The server stores salted scrypt hashes and only a digest of each seven-day session token.
- POST /api/matches/demo/predictions with {"innings":1,"over":2,"bucket":"6-10"}. Replace innings and over with the latest nextPrediction. Include its optional gameId to reject stale picks from an earlier loop. A null window means wait. Allowed buckets are 0-5, 6-10 and 11+.
- A pick locks on the first delivery, including a wide. The same match lock orders picks and balls. A unique database key prevents duplicates. A completed over awards 10 for exact, 3 for adjacent and 0 otherwise. Unfinished and unplayed overs are void when the innings ends.
- GET /api/matches/demo/leaderboard returns cumulative settled points across demo games. Live sockets also receive leaderboard messages after scoring. Check message type before reading seq.
- POST /api/matches/demo/simulate adds one delivery. Anonymous calls receive 401 and fans receive 403. Only a trusted database operator can promote a verified user. No default admin credentials exist.

## Verification and remaining work

npm test uses isolated embedded databases by default. To exercise native PostgreSQL, use separate fresh disposable databases for TEST_DATABASE_URL (replay) and FAN_DATABASE_URL (fan flows). Never use production for these tests.

At 100,000 fans, measure network throughput, socket buffers and event-loop delay. Split sockets across gateways using the optional [Redis Pub/Sub transport](REDIS.md), one clock and SQL sequence history. At larger scale, add a durable outbox, centralized API limits, gateway metrics and load testing. Plan storage for 34,560 deliveries per day at 2.5 seconds each.

## Chat, questions and commentary

- POST /api/matches/demo/chat with a bearer token and {"text":"Good over!"}. GET the same URL for the latest 50 messages. The server checks moderation before storing anything. It locks the user row for the final count and insert, then publishes after commit. Abuse returns 422, excess messages return 429 and moderation errors with a configured provider return 503. Incoming raw WebSocket messages cannot bypass the API.
- POST /api/matches/demo/ask with {"question":"Who is the top scorer?"} or {"question":"Both innings score?","gameId":12}. Common questions and player/over facts are computed locally. Unqualified top-scorer questions use both revealed innings; explicit innings or team questions retain that scope. Batting statistics reuse the scorecard calculation (a no-ball counts as faced; a wide does not), and external-competition/player-stat questions outside the selected simulation are refused. Gemini selects only verified fact IDs for other relevant match questions; no raw generated claims are inserted into an answer. Snapshot-scoped cache deduplicates repeated questions. A sequence cutoff keeps the statistics consistent. Batting totals exclude extras. Unsupported questions are refused rather than hallucinated.
- For Gemini, set GEMINI_API_KEY in the server environment, optionally overriding GEMINI_MODEL. Never put the key in the React app or commit .env. Model calls send a question, chat text, delivery outcome or a list of computed innings facts. Use synthetic test data. The public deployment configures Gemini on the server; model availability and quota can vary. The process-local rolling caps (GEMINI_MAX_RPM=6 and GEMINI_MAX_RPD=100 by default) cover all provider attempts; 0 disables the corresponding cap. Two requests/minute and thirty/day are reserved for chat moderation by default. Login, signup and Ask are rate-limited; deterministic match questions avoid AI calls. Automatic recaps have a separate 12/day sub-budget (GEMINI_RECAP_MAX_RPD, 0 disables AI recaps). These settings are application safeguards, not Google's actual limits, and restart resets counters. Core scoring/commentary/recaps use deterministic fallbacks. If AI moderation is unavailable, arbitrary chat is rejected. A fixed list of explicitly safe, exact-match cheers is available as a fallback; the keyword filter still applies.
- A call every 2.5 seconds would consume 34,560 requests a day. Commentary Studio asks Gemini to arrange batches of verified phrases per outcome. Inspect commentarySource and studio on each delivery. The model selects the composition, and the engine supplies all names, results and statistics.
- Without a key the local demo uses a keyword filter, deterministic match questions and factual delivery templates. These fallbacks do not verify live Gemini behavior. The automated provider test mocks HTTP. For live testing try friendly chat, an indirect insult, a top scorer question and repeated ball outcomes. Verify HTTP status codes and the source field.
- The offline PWA keeps up to 150 recent live deliveries plus a bounded, contiguous full-history snapshot (up to 512 deliveries) of the most recently viewed live T10 game. A returning visitor can open its batting and bowling scorecards up to the saved cursor, with a saved timestamp. The WebSocket independently replays every missed sequence on reconnect. Fetching uncached or archived games requires connectivity. Only public match data is cached; the service worker caches public assets only. Load online via HTTPS or localhost, wait until full scorecard tables render, then switch offline and reload. Voice questions use browser speech recognition where available and require microphone permission.

AI assisted with implementation, testing and documentation. Core implementation files are src/engine/scoring.js, src/match.js, src/stream.js and web/live.js. Automated tests cover failure cases. See [Redis fan-out](REDIS.md) for the optional two-gateway topology.

## Scorecards, alerts and innings summaries

Open Scorecard for both innings: batting, bowling, partnerships, required rate and the over chart. The browser retrieves the complete selected game history, then reconciles live deliveries by sequence. Sign in and use the bell to opt in to ten minutes of wicket alerts. The browser must support Web Push over HTTPS. One active subscription is stored per fan. The server generates a VAPID key pair on first use and stores it in PostgreSQL. No extra key file is needed. Expired subscriptions are cleared on the next wicket. Alerts are best effort.

After the last ball of an innings, the server ranks precomputed facts asynchronously. Gemini can select three distinct indices. Invalid responses or a missing key select three deterministic highlights. GET /api/matches/demo/summary returns the latest stored recap. Live sockets receive a summary event after persistence.

## Match tools

- The chase estimate simulates 2,000 finishes using the same outcome weights, target, free hit, wickets and legal balls. A fixed seed gives devices the same estimate. A tie counts as an unsuccessful chase. This is an estimate for the simulator only.
- Five commentary channels use original lines and verified match data. The UI resolves stable player IDs against the selected lineup, including in answers and highlights.
- Night mode and language preference persist locally. Boundary and wicket animations respect reduced-motion settings.

## Verification

The public EC2 run on 26 December 2026 IST covered 50 live WebSocket clients and 60 deliveries, sequences 575–634. All 3,000 messages arrived in order. The widest arrival spread was 43 ms and the maximum interval between deliveries was 2,504 ms. The returning socket caught up through sequence 641. The run could not establish absolute sub-second latency because HTTP clock uncertainty was 1,462.5 ms. Arrival spread measures how close the fans were to each other, not the time from production.

A public follow-up sampled up to twelve clock probes before measurement. All 600 messages arrived across 50 sockets for sequences 659–670. Estimated median latency was 114 ms, p95 was 118 ms and maximum was 132 ms with 113 ms clock uncertainty. The upper estimate of 245 ms met the one-second target. Replay caught up through 679.

In a separate local run on the release branch with native PostgreSQL, 50 clients received all 300 expected messages with a maximum estimated delay of 13 ms and 2 ms clock uncertainty. These figures describe the stated samples only.

Tests use disposable databases. The restart test opens the same database three times and verifies accounts, sessions, picks, points, chat and replay. For native PostgreSQL, RESTART_TEST_URL must point at its own empty test database. Push tests exercise payload generation with a fake transport and never contact a real subscriber.

## Commentary Studio

Open **Ball by ball**, select a commentary style and choose Quick, Detailed or Entertainment. Use **Full call** to expand a single delivery. Preferences stay on the device. The app does not impersonate broadcasters or use recordings.

| Channel | Editorial approach |
| --- | --- |
| Stadium Thunder | Lead with the outcome and the player. Bring the chase equation forward at the finish. |
| Desi Darbar | Hindi wordplay, rhyme and everyday comparisons. |
| Cricket Analyst | Required rate, legal balls, extras and the cost of a wicket. |
| Gully Cricket | Hinglish and street-cricket humour. |
| Classic Radio | Names, the delivery and a clear score for a listener following without pictures. |

**How it works.** The library in server/shared/calls.js includes four openings for each of nine outcomes across five channels. server/src/director.js sends only the relevant examples and outcome to Gemini. Each batch is a set of four ordered opener and focus choices per channel. The parser rejects invalid selections. It never inserts raw model text. The first ball and provider failures use a deterministic local selection. Requests run asynchronously once per outcome per process on success. Failed batches wait five minutes before retrying.

The renderer adds a longer reaction, the score, milestones, free hits, the chase equation and result when relevant. The default line and plan are stored with the ball, so switches between modes and offline replay require no AI requests. Older innings without individual totals skip milestone announcements until a fresh innings starts.

**Broadcast references.** The writing draws on the decisive finish in [the ICC recap of the 2011 final](https://www.icc-cricket.com/tournaments/cricketworldcup/news/icc-mens-cricket-world-cup-greatest-moments-the-final-16), [Star Sports’ selection of Hindi one-liners](https://www.youtube.com/watch?v=MnujNNr_CFE) and [the ICC interview about calling the 2019 final](https://www.icc-cricket.com/tournaments/cricketworldcup/news/you-could-commentate-on-sport-your-whole-life-and-never-get-a-moment-like-that-ian-smith-recalls-epic-cwc19-finale). All preloaded calls are original.


### Match centre polish (December 26)

- A branded, accessible animated app shell and network-loading state, with reduced-motion support and retry feedback.
- Both innings scorecards use complete actual game delivery history fetched from GET /api/matches/demo/games/:gameId/balls and reconciled by sequence with the live stream. No partial scorecards are shown as complete.
- GET /api/matches/demo/games lists the live simulated match and up to four completed games; match tabs switch between these real stored histories, without additional simulators. Archived views are read-only for predictions/chat.
- Three pinned AI questions, 15 expandable suggestions, and a typed or spoken question about either innings or the selected game. Most questions need no model call.


## Match insight views

The replay, innings-comparison and win-chance panels share the selected game's existing ordered delivery history. Replay is independent of the live scoreboard, predictions and chat; the slider, manual steps and optional autoplay select an actual committed delivery. Changing the match resets the replay.

The innings worm uses cumulative score and legal overs; illegal deliveries may increase the score without advancing horizontally. The chase chart is available only after the second innings begins. It samples completed overs and the latest recorded delivery (at most eleven points in T10), applying the same 2,000 deterministic finish simulations used by the existing chase estimator. A tie is not a successful chase. The charts are illustrative model estimates, not betting odds or observations from a real cricket feed.

No new model requests, Redis keys or API endpoints are needed. The browser uses the match view's existing single-game history; reconnect still uses bounded latest-ball display and ordered replay with an independent cursor. Test cases check extras, innings separation, over sampling, terminal chase estimates and replay cursor selection.

## Simulation scope and match completion

The required `demo` T10 uses a persisted 2.5-second clock, including across game boundaries. The match-end award is derived from batting runs plus 20 points per wicket; the previous-result presentation can remain visible for 30 seconds without delaying subsequent deliveries. A separate `odi-demo` uses a deterministic seed and public UTC clock, with its independent schedule and HTTP polling through `GET /api/matches/odi-demo/balls`. This optional simulation is not part of the mandatory WebSocket match discovery response. For an explicit ODI incremental cursor, pass the current `gameId` and `since`; if the game changes, the API returns the new game snapshot. The two streams isolate scores, chat and predictions; ODI predictions are practice points, not a competitive market. Both scores are simulations, not historical match data.

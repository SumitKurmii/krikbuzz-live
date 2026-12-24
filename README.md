# Krikbuzz Live

Mobile React match centre for a continuous simulated India vs Australia T10 stream. One HTTP server handles Express and WebSockets.

## Run locally

Use Node 24. From the repository root run

```sh
cd server
npm ci
npm test
npm run build
npm start
```

Open http://localhost:7001 in a browser. Repeat the build after editing server/web. No account or database setup is needed for development. PGlite saves to server/.data and supports one running process. For a hosted server set DATABASE_URL to a persistent PostgreSQL database and PORT to the assigned port. Tables initialize at boot. Keep secrets out of git. Run **one replica** until a cross-process broadcaster exists.

In another terminal inside server run

```sh
curl http://localhost:7001/api/health
curl http://localhost:7001/api/matches
node scripts/verify-live.mjs http://localhost:7001 30
```

The last command opens 50 sockets against your own running service, checks 30 live deliveries per client, disconnects and compares replay with HTTP history. It estimates latency using the server clock. Repeat with your own deployed origin before submission. Local timing cannot establish public latency.

## Follow one delivery

1. server.js schedules a tick every 2.5 seconds. src/match.js locks the demo row with SELECT FOR UPDATE. A second timer must wait, then check when the next ball is due.
2. src/engine/simulator.js draws a weighted outcome. src/engine/scoring.js computes a new state. Six legal balls make an over. For 1, wide, 4, dot, bowled, no-ball, 2, 1 the result is 10/1, 1.0 overs, 2 extras and seq 8. Run rate uses runs times six divided by legal balls. A no-ball gives a free hit, and this simulator models only bowled wickets. Player names are synthetic.
3. The transaction stores the event, settles completed picks and updates the scoreboard. A failed transaction rolls everything back. The server publishes only after commit. A new game resets innings scores and increments gameId. The sequence keeps increasing.
4. src/stream.js serializes the live event once and sends it to open clients. Sending still costs one write per client.

## Recover a disconnected fan

GET /api/matches returns matches[0] with lastSeq and nextPrediction. Render that snapshot, then connect to ws://localhost:7001/ws?matchId=demo&since=42 replacing 42 with the last sequence actually applied. Save each new seq only after applying its ball. Ignore duplicates and reconnect from the last contiguous seq if a gap appears.

If 43 through 45 were missed, the socket reads them in order from SQL. If 46 arrives during that query, the socket raises its target to 46 and reads again before returning to live sends. GET /api/matches/demo/balls?since=42 also returns all later deliveries up to a fixed snapshot. Explicit since=0 fetches the whole stream. Omitting since on WebSocket starts with the latest delivery. Refresh the leaderboard over HTTP after reconnecting.

## Try in Postman

Send JSON with Content-Type application/json. Paths below use the same host as health.

- POST /api/auth/signup with {"email":"fan@example.org","name":"Fan","password":"local-example-123"}. Use POST /api/auth/login with email and password to sign in again. Copy token into Postman's Bearer Token field. The server stores salted scrypt hashes and only a digest of each seven-day session token.
- POST /api/matches/demo/predictions with {"innings":1,"over":2,"bucket":"6-10"}. Replace innings and over with the latest nextPrediction. Include its optional gameId to reject stale picks from an earlier loop. A null window means wait. Allowed buckets are 0-5, 6-10 and 11+.
- A pick locks on the first delivery, including a wide. The same match lock orders picks and balls. A unique database key prevents duplicates. A completed over awards 10 for exact, 3 for adjacent and 0 otherwise. Unfinished and unplayed overs are void when the innings ends.
- GET /api/matches/demo/leaderboard returns cumulative settled points across demo games. Live sockets also receive leaderboard messages after scoring. Check message type before reading seq.
- POST /api/matches/demo/simulate adds one delivery. Anonymous calls receive 401 and fans receive 403. Only a trusted database operator can promote a verified user. No default admin credentials exist.

## Verification and remaining work

npm test uses isolated embedded databases by default. To exercise native PostgreSQL, use separate fresh disposable databases for TEST_DATABASE_URL (replay) and FAN_DATABASE_URL (fan flows). Never use production for these tests.

At 100,000 fans, measure network throughput, socket buffers and event-loop delay. Split sockets across gateways, use a single clock with Redis pub/sub after commit, and recover missed notifications from SQL sequence history. The current single-process hub does not forward events between instances. Plan storage for 34,560 deliveries per day at 2.5 seconds each.

## Chat, questions and commentary

- POST /api/matches/demo/chat with a bearer token and {"text":"Good over!"}. GET the same URL for the latest 50 messages. The server checks moderation before storing anything. It locks the user row for the final count and insert, then publishes after commit. Abuse returns 422, excess messages return 429 and moderation errors with a configured provider return 503. Incoming raw WebSocket messages cannot bypass the API.
- POST /api/matches/demo/ask with {"question":"Who is the top scorer?"}. Gemini chooses a supported topic. Only fixed application code and parameterized SQL produce the answer. A sequence cutoff keeps all statistics at one point in time. Batting totals exclude extras. A model can still misunderstand a question, so test unsupported and ambiguous prompts.
- For Gemini, set GEMINI_API_KEY in the server environment, optionally overriding GEMINI_MODEL. Never put the key in the React app or commit .env. Model calls send only the relevant question, chat text or delivery outcome. Use synthetic test data. Check your project's model access and quotas before public testing.
- A call every 2.5 seconds would consume 34,560 requests a day. The server instead requests reusable lines for each outcome and run combination in the background. The first occurrence and failures use rule-based prose. Later balls combine cached reactions with the actual names and runs. Inspect commentarySource on each ball. This is not a unique model call per ball. Review generated phrases for accuracy before submission.
- Without a key the local demo uses a keyword filter, a narrow question parser and factual delivery templates. These fallbacks do not verify live Gemini behavior. The automated provider test mocks HTTP. For live testing try friendly chat, an indirect insult, a top scorer question and repeated ball outcomes. Verify HTTP status codes and the source field.
- The offline scorecard keeps up to 150 deliveries on the device. The service worker caches public assets only. Load once online via HTTPS or localhost, wait for a score, switch offline and reload. Recent data displays with an offline indicator until the socket catches up. Voice questions use browser speech recognition where available and require microphone permission.

## Release checklist

Use the repository root on Render. Run npm ci --include=dev && npm run build, then npm start. The root scripts install the nested server dependencies and build the client. Use a persistent PostgreSQL database and an always-running Node host with WebSocket upgrades. Verify /api/health and run the 50-client script on the public origin. Test on a real phone, check Gemini availability, and test the simulation overnight before submission.

AI assisted with implementation, testing and documentation. Start the walkthrough with src/engine/scoring.js, then src/match.js, src/stream.js and web/live.js. Inspect the tests before explaining the failure cases. Live model evaluation, Redis and background web push remain pending.

## Match centre demo

The free Render preview uses a loopback-only native PostgreSQL cluster when DATABASE_URL is absent to stay within the memory limit. Local development still defaults to PGlite. The demo can sleep and lose data after a restart. Use a test account. Configure external PostgreSQL and an always-on host before relying on continuous delivery.

Open Scorecard for batting, bowling, the partnership, required rate and the over chart. The browser derives these figures from the recent delivery log. The bell enables foreground wicket notifications while the page is connected and the browser permits them. It does not subscribe to background web push.

After the last ball of an innings, the server ranks precomputed facts asynchronously. Gemini can select three distinct indices. Invalid responses or a missing key select three deterministic highlights. GET /api/matches/demo/summary returns the latest stored recap. Live sockets receive a summary event after persistence.

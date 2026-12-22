# Krikbuzz Live

First working slice of the match centre. One Node HTTP server handles Express, the React production build and raw WebSockets. No separate frontend host is needed.

## Run with Node 24

```sh
npm ci
npm test
npm start
```

The test command first builds the frontend. Visit http://localhost:7001 in two tabs. After editing the frontend use npm run build and refresh. The server reads PORT from the environment and defaults to 7001.

```sh
curl http://localhost:7001/api/health
npx wscat -c ws://localhost:7001/ws
```

Expect exactly `{"status":"ok"}` and an immediate JSON message followed by updates every 2.5 seconds. The example over is 1, Wd, 4, 0, W, Nb, 2, 1. Each extra adds one run without consuming a legal ball. The score finishes at 10/1 from six legal deliveries.

## Deploy

Use render.yaml as a Render Blueprint from the repository. Alternatively create one Node web service with the build and start commands shown in that file. Test /api/health and /ws on the public host using HTTPS and WSS. Open the root URL in a phone browser. Check that the message number advances. The free service can sleep, so verify the clock separately before relying on it.

## Scope

This AI-assisted starter repeats a practice over in memory. Sequence numbers reset on restart. A reconnect gets the latest score only. Persistent match state, replay, authentication, predictions, moderation, chat and AI are future work. The UI shows the payload for debugging.

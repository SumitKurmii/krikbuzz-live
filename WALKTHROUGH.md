# Krikbuzz Live walkthrough

Use this as a rehearsal checklist. Explain each choice in your own words and show only features present on the deployed version.

## A 15-minute rehearsal

| Time | Demo | What to explain |
| --- | --- | --- |
| 0–2 min | Open the site in two windows. Compare the over strip on the next legal ball. | One simulator, one stored event per delivery, one sequence across games. |
| 2–4 min | Open both innings scorecards and switch to a completed match. Show the eight-event test in server/test/engine.test.js. | Sequence counts all eight events. Six legal balls produce 1.0 overs. Eight bat runs plus two extras produce 10/1. |
| 4–6 min | Turn one browser offline for three balls. Restore connectivity. | The service worker keeps the shell. The last local sequence is the replay cursor. Watch the ordered deliveries fill in. |
| 6–8 min | Pick an over, wait for the result and open Leaderboard. | A row lock orders the first delivery against late picks. The composite primary key rejects duplicates. A wide locks the over. |
| 8–10 min | Try a pinned question, an additional suggestion, a player-specific custom question and a request for an unsupported future outcome. | The model can select verified facts; only the database and fixed code provide statistics. Unsupported prompts are refused. |
| 10–12 min | Show test/social.test.js and test/alerts.test.js. | A per-user lock prevents six concurrent sends from bypassing the rate limit. Moderation happens before storage. Push opt-in has a ten-minute expiry. |
| 12–15 min | Show the load report, deployment tradeoffs and a failure you fixed. | Separate latency from arrival spread. Explain the 512 MiB Render startup failure, native PostgreSQL preview and current EC2 host. |

## Follow a missed ball

Suppose the fan applied 410, then lost connectivity. The server commits 411–413. The client reconnects with since=410. The hub registers the socket first and reads the committed sequence. If 414 arrives during the database query, the publisher raises the target. Replay keeps reading ordered pages until sent equals target. Only then can a contiguous live event bypass SQL. The client ignores duplicates and reconnects on gaps. This is ordered recovery with duplicate suppression. Avoid claiming exactly-once network delivery.

## Where mistakes are still possible

- A model can misunderstand a paraphrase. Inspect the exact query selected, the innings and the sequence cutoff. The server never executes model-written SQL. Commentary Studio supplies 180 original opening lines. Gemini chooses the order and focus for each channel. The server checks every choice and the renderer fills numeric facts from the event. Cached plans and local fallbacks keep the feed independent of AI latency.
- The leaderboard is cumulative over the demo stream. Unfinished overs are void. A pick is submitted once, even if the same user clicks from two devices.
- Browser permission, push service support, a working service worker and HTTPS all matter. A mock transport test confirms payload creation, not delivery to a physical device.
- The server runs a single replica. Replay depends on keeping the same database. A new blank database cannot recover history.

## What changes at 100,000 fans

Measure bytes per message, event-loop delay, pending socket buffers, connection counts and database latency. For a 1 KB message every 2.5 seconds, 100,000 clients consume about 40 MB/s before TLS and protocol overhead. Fan-out is still linear after serializing once. Slow sockets need bounded buffers and reconnect replay. Use one clock, multiple gateways, a transactional outbox and Redis to distribute committed sequence notifications. Keep PostgreSQL as the replay source. Load-test gateways and reconnect storms separately. This is a scaling plan, not a tested capacity claim.

## Before updating EC2

The production server is separate from the GitHub branch. Review changes first. Keep the existing environment file and database directory. Never run a second simulator on the production database. Confirm your database backup and note your current commit before switching.

From the existing checkout, with a clean worktree and the same service name as the current installation, run these commands when ready.

```bash
cd ~/krikbuzz-live
git status --short
git rev-parse HEAD
git fetch origin
git diff --stat HEAD origin/submission-ready
```

After reviewing the changes, and only if the branch contains the expected release, run

```bash
git switch submission-ready
git pull --ff-only origin submission-ready
npm ci && npm run build && npm test && sudo systemctl restart krikbuzz
sudo systemctl is-active krikbuzz
curl --retry 8 --retry-connrefused --retry-delay 2 -fsS https://krikbuzz-13-239-96-140.sslip.io/api/health
```

Confirm the score sequence continues, a test account still works, and the new UI is visible. Test alerts on a supported phone. If the release fails, switch back to the recorded commit, rebuild and restart the same service. Do not delete the data directory. Review AWS credits, public IP assignment and storage retention separately.

## Three-line submission draft

Krikbuzz Live streams a simulated India–Australia T10 match every 2.5 seconds with an offline scorecard and ordered WebSocket replay.<br>
Fans predict over totals, earn live leaderboard points and chat with rate limits and moderation.<br>
Gemini helps with commentary, questions and innings highlights while scoring and numerical answers come from stored deliveries.

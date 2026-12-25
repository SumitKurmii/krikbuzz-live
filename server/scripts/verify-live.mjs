// Krikbuzz Live • black-box smoke test for your own deployment, Node 24+, no packages.
// node verify-live.mjs https://your-own-host.example [liveBalls=30]
// GET /api/matches -> {serverTimeMs, matches:[{id:"demo",lastSeq}]}.
// Stamp serverTimeMs just before sending, createdAtMs when producing each ball.
// Both are Unix milliseconds from the same clock. No credentials or writes are used.
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";

const count = Number(process.argv[3] ?? 30);
const base = new URL(process.argv[2] ?? "about:blank");
assert(["http:", "https:"].includes(base.protocol) && !base.username && !base.password,
       "Pass your own http(s) origin. Example: node verify-live.mjs http://localhost:7001");
assert(Number.isInteger(count) && count >= 1 && count <= 300, "Use 1 to 300 balls");
const fans = 50;
const sockets = [];
let fatal;
let closing = false;
let first, last;
const samples = new Map(); // seq -> local receipt times and ball creation timestamp

async function get(path) {
  const res = await fetch(new URL(path, base), {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000)
  });
  assert(res.ok, path + " returned " + res.status);
  return res.json();
}
async function head() {
  const before = Date.now();
  const body = await get("/api/matches");
  const after = Date.now();
  const match = (body.matches ?? body).find(m => m.id === "demo");
  assert(Number.isSafeInteger(match?.lastSeq) && match.lastSeq >= 0,
         "Expose a numeric demo.lastSeq in GET /api/matches for this test");
  // The response timestamp falls between request start and receipt.
  const s = body.serverTimeMs;
  return {seq: match.lastSeq, rtt: after - before,
          offset: Number.isFinite(s) ? s - (before + after) / 2 : null};
}
async function until(done, ms, label) {
  const deadline = Date.now() + ms;
  while (!done()) {
    if (fatal) throw fatal;
    if (Date.now() > deadline) throw new Error("Timed out: " + label);
    await sleep(10);
  }
  if (fatal) throw fatal;
}
function connect(id, since, measure) {
  const url = new URL("/ws?matchId=demo&since=" + since, base);
  url.protocol = base.protocol === "https:" ? "wss:" : "ws:";
  const ws = new WebSocket(url);
  const fan = {ws, id, seq: since, retired: false, open: false};
  sockets.push(fan);
  function fail(reason) {
    if (!closing && !fan.retired) fatal ??= new Error("Fan " + id + ": " + reason);
  }
  ws.onopen = () => { fan.open = true; };
  ws.onerror = e => fail(e.message || "socket error");
  ws.onclose = e => fail("unexpected close " + e.code);
  ws.onmessage = ({data}) => {
    if (fan.retired || closing || fatal) return;
    const now = Date.now();
    try {
      const b = JSON.parse(data);
      if (b.type !== "ball") return;
      if (b.matchId !== undefined) assert.equal(b.matchId, "demo");
      assert(Number.isSafeInteger(b.seq) && b.seq === fan.seq + 1,
        "expected seq " + (fan.seq + 1) + ", received " + b.seq);
      fan.seq = b.seq;
      if (!measure || first === undefined || b.seq < first || b.seq > last) return;
      if (!samples.has(b.seq)) samples.set(b.seq, {times: [], stamp: b.createdAtMs});
      const row = samples.get(b.seq);
      assert.equal(b.createdAtMs, row.stamp, "mismatched creation time across fans");
      row.times.push(now);
    } catch (e) { fail(e.message); }
  };
  return fan;
}
async function run() {
  assert.deepEqual(await get("/api/health"), {status: "ok"});
  const start = await head();
  const group = Array.from({length: fans}, (_, i) => connect(i, start.seq, true));
  await until(() => group.every(f => f.open), 20_000, "opening 50 sockets");
  // Calibrate after the handshake. Exclude connection time and historical replay.
  const probes = [];
  for (let i = 0; i < 12; i++) {
    probes.push(await head());
    if (i>=3 && probes.some(p=>p.rtt<500)) break;
  }
  const clock = probes.reduce((a,b) => a.rtt < b.rtt ? a : b);
  // Start after all probes, including any tick already received during a slow HTTP response.
  first = Math.max(probes.at(-1).seq,...group.map(f=>f.seq)) + 1;
  last = first + count - 1;
  console.log("All 50 open. Checking live seq", first, "through", last);
  await until(() => group.every(f => f.seq >= last), count * 3000 + 8000, "live fan-out");
  assert.equal(samples.size, count);
  const ages = [], spreads = [], gaps = [];
  let previous;
  for (let seq = first; seq <= last; seq++) {
    const row = samples.get(seq);
    assert.equal(row.times.length, fans, "incomplete fan-out at " + seq);
    spreads.push(Math.max(...row.times) - Math.min(...row.times));
    if (!Number.isSafeInteger(row.stamp)) { previous = undefined; continue; }
    if (previous !== undefined) gaps.push(row.stamp - previous);
    previous = row.stamp;
    if (clock.offset !== null)
      for (const t of row.times) ages.push(t + clock.offset - row.stamp);
  }
  // Close one fan and keep the other 49 as a continuously connected reference.
  const [away, ref] = group;
  const checkpoint = away.seq;
  away.retired = true;
  away.ws.close();
  await until(() => away.ws.readyState === WebSocket.CLOSED, 6000, "disconnect");
  const target = Math.max(ref.seq, checkpoint) + 3;
  await until(() => ref.seq >= target, 15_000, "three missed deliveries");
  const {balls} = await get("/api/matches/demo/balls?since=" + checkpoint);
  assert(Array.isArray(balls) && balls.length >= target - checkpoint, "HTTP missed balls");
  balls.forEach((b,i) => assert.equal(b.seq, checkpoint + i + 1, "HTTP order or boundary"));
  const back = connect("returning", checkpoint, false);
  const afterReplay = Math.max(balls.at(-1).seq, ref.seq) + 1;
  await until(() => back.open, 10_000, "reconnect");
  // Require a delivery created after this new connection as well as the HTTP history.
  const liveAgain = Math.max(afterReplay, (await head()).seq + 1);
  await until(() => back.seq >= liveAgain && ref.seq >= liveAgain, 15_000, "replay to live");
  const report = {
    clients: fans, first, last, deliveries: count * fans,
    maxArrivalSpreadMs: Math.max(...spreads),
    disconnectedAfter: checkpoint, httpReplayBalls: balls.length, caughtUpThrough: liveAgain,
    maxProductionGapMs: gaps.length ? Math.max(...gaps) : null
  };
  let result = "INCONCLUSIVE";
  if (ages.length === fans * count) {
    ages.sort((a,b) => a-b);
    const uncertainty = clock.rtt / 2 + 1;
    const max = ages.at(-1);
    Object.assign(report, {
      estimatedP50Ms: ages[Math.ceil(ages.length * .50)-1],
      estimatedP95Ms: ages[Math.ceil(ages.length * .95)-1],
      estimatedMaxMs: max, clockUncertaintyMs: uncertainty
    });
    // Only claim the local run passed when even the conservative estimate is <1s.
    if (ages[0] >= -uncertainty) {
      if (max + uncertainty < 1000) result = "PASS";
      if (max - uncertainty >= 1000) result = "FAIL";
    }
  }
  if (gaps.some(x => x > 3000 || x < 0)) result = "FAIL";
  console.log(JSON.stringify({...report, result}, null, 2));
  if (result === "INCONCLUSIVE")
    console.warn("Check timestamps, shared server clock and probe RTT. Spread alone cannot prove latency.");
  process.exitCode = result === "PASS" ? 0 : result === "FAIL" ? 1 : 2;
}
try { await run(); }
catch (err) { console.error("FAIL:", err.message); process.exitCode = 1; }
finally {
  closing = true;
  for (const f of sockets) if (f.ws.readyState < WebSocket.CLOSING) f.ws.close();
}

import { gemini } from './src/ai.js';
import 'dotenv/config';
import { openDatabase } from './src/database.js';
import { createApp } from './src/app.js';
import { INTERVAL, readMatch, nextBallDue } from './src/match.js';
import { openRedisBus } from './src/redisBus.js';

const db = process.env.RENDER === 'true' && !process.env.DATABASE_URL
    ? await (await import('./src/preview.js')).previewDatabase()
    : await openDatabase(process.env.DATABASE_URL);
// Shared persistent PostgreSQL is required when using independent gateways.
if (process.env.REDIS_URL && !process.env.DATABASE_URL) {
    await db.close();
    throw Error('Redis fan-out requires a shared DATABASE_URL');
}
let bus;
try { bus=await openRedisBus(process.env.REDIS_URL,process.env.REDIS_CHANNEL); }
catch (err) { await db.close(); throw err; }
const { server, tick, wss } = createApp(db, gemini(process.env.GEMINI_API_KEY, process.env.GEMINI_MODEL), undefined, {bus});
const simulatorEnabled = process.env.SIMULATOR_ENABLED !== 'false';
const PORT = Number(process.env.PORT || 7001);
let timer;
let stopping = false;

// One clock per process. Wait for the write before scheduling the next tick.
async function simulate() {
    let delay = 250;
    try {
        const event = await tick();
        const due = event ? event.createdAtMs + INTERVAL : nextBallDue(await readMatch(db));
        delay = Math.max(1, Math.min(INTERVAL, due - Date.now()));
    } catch (err) {
        console.error('Delivery failed, retrying', err.message);
    }
    if (!stopping) timer = setTimeout(simulate, delay);
}

server.listen(PORT, process.env.HOST || '0.0.0.0', () => {
    console.log('Krikbuzz listening on port', server.address().port, 'clock', simulatorEnabled?'on':'off', 'redis',bus?'on':'off');
    if (simulatorEnabled) void simulate();
});

function stop() {
    stopping = true;
    clearTimeout(timer);
    for (const socket of wss.clients) socket.terminate();
    server.close(() => { bus?.close(); void db.close(); });
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);

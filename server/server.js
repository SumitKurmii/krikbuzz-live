import { gemini } from './src/ai.js';
import 'dotenv/config';
import { openDatabase } from './src/database.js';
import { createApp } from './src/app.js';
import { INTERVAL, readMatch } from './src/match.js';

const db = process.env.RENDER === 'true' && !process.env.DATABASE_URL
    ? await (await import('./src/preview.js')).previewDatabase()
    : await openDatabase(process.env.DATABASE_URL);
const { server, tick, wss } = createApp(db, gemini(process.env.GEMINI_API_KEY, process.env.GEMINI_MODEL));
const PORT = Number(process.env.PORT || 7001);
let timer;
let stopping = false;

// One clock per process. Wait for the write before scheduling the next tick.
async function simulate() {
    let delay = 250;
    try {
        const event = await tick();
        const due = event ? event.createdAtMs + INTERVAL : Number((await readMatch(db)).next_due_ms);
        delay = Math.max(1, Math.min(INTERVAL, due - Date.now()));
    } catch (err) {
        console.error('Delivery failed, retrying', err.message);
    }
    if (!stopping) timer = setTimeout(simulate, delay);
}

server.listen(PORT, () => {
    console.log('Krikbuzz listening on port', server.address().port);
    void simulate();
});

function stop() {
    stopping = true;
    clearTimeout(timer);
    for (const socket of wss.clients) socket.terminate();
    server.close(() => db.close());
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);

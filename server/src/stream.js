import WebSocket, { WebSocketServer } from 'ws';
import { once } from 'node:events';
import { readMatch, page } from './match.js';

export function cursor(value) {
    if (value === undefined || value === null) return 0;
    if (typeof value !== 'string' || !/^\d+$/.test(value) || Number(value) > 2147483647) {
        throw new Error('Invalid since');
    }
    return Number(value);
}

// Snapshot the upper bound once. Stream batches instead of holding months
// of history in RAM. The next HTTP request can continue from the last seq.
export async function history(req, res) {
    const db = req.app.locals.db;
    let after;
    try { after = cursor(req.query.since); }
    catch { return res.status(400).json({ error: 'Invalid since' }); }
    const end = (await readMatch(db)).state.seq;
    res.type('json').write('{"balls":[');
    let comma = '';
    while (after < end && !res.destroyed) {
        const events = await page(db, after, end);
        if (!events.length) throw new Error('Missing history');
        const chunk = comma + events.map(event => JSON.stringify(event)).join(',');
        if (!res.write(chunk)) {
            const controller = new AbortController();
            const stop = () => controller.abort();
            res.once('close', stop);
            try { await once(res, 'drain', { signal: controller.signal }); }
            catch (err) { if (res.destroyed) return; throw err; }
            finally { res.off('close', stop); }
        }
        comma = ',';
        after = events.at(-1).seq;
    }
    res.end(']}');
}

export function attachHub(server, db) {
    const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
    // Each socket records the highest committed seq it needs. While a page
    // is loading, new broadcasts move this target forward. SQL is the buffer.
    async function replay(ws) {
        if (ws.busy) return;
        ws.busy = true;
        try {
            while (ws.readyState === WebSocket.OPEN && ws.sent < ws.target) {
                const events = await page(db, ws.sent, ws.target);
                if (!events.length) throw new Error('Missing delivery');
                for (const event of events) {
                    if (ws.readyState !== WebSocket.OPEN) return;
                    if (event.seq !== ws.sent + 1) throw new Error('Sequence gap');
                    if (ws.bufferedAmount > 1024 * 1024) {
                        await new Promise((resolve, reject) => ws.send(JSON.stringify(event),
                            err => err ? reject(err) : resolve()));
                    } else ws.send(JSON.stringify(event));
                    ws.sent = event.seq;
                }
            }
        } catch (err) {
            console.error('Replay error', err.message);
            ws.close(1011, 'Retry from last applied sequence');
        } finally {
            ws.busy = false;
        }
    }
    wss.on('connection', async (ws, req) => {
        ws.on('error', err => console.warn(err.message));
        ws.busy = true;
        ws.target = 0;
        const params = new URL(req.url, 'http://localhost').searchParams;
        if ((params.get('matchId') ?? 'demo') !== 'demo') return ws.close(1008, 'Unknown match');
        try { ws.sent = cursor(params.get('since')); }
        catch { return ws.close(1008, 'Invalid since'); }
        try {
            const { state } = await readMatch(db);
            if (ws.sent > state.seq) return ws.close(1008, 'Cursor ahead of match');
            // Omitted since joins at the latest delivery. Explicit zero replays all.
            if (!params.has('since')) ws.sent = Math.max(0, state.seq - 1);
            ws.target = Math.max(ws.target, state.seq);
            ws.busy = false;
            await replay(ws);
        } catch { ws.close(1011, 'Match unavailable'); }
    });

    function publish(event) {
        const message = JSON.stringify(event);
        for (const ws of wss.clients) {
            if (ws.readyState !== WebSocket.OPEN || ws.sent >= event.seq) continue;
            ws.target = Math.max(ws.target, event.seq);
            if (ws.busy) continue;
            if (ws.sent + 1 !== event.seq) { void replay(ws); continue; }
            if (ws.bufferedAmount > 1024 * 1024) { ws.close(1013, 'Reconnect to replay'); continue; }
            ws.send(message);
            ws.sent = event.seq;
        }
    }
    return { wss, publish };
}

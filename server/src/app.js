import { mountAuth } from './auth.js';
import http from 'node:http';
import express from 'express';
import { attachHub, history } from './stream.js';
import { readMatch, writeBall } from './match.js';

export function createApp(db) {
    const app = express();
    const server = http.createServer(app);
    const { wss, publish } = attachHub(server, db);
    app.locals.db = db;
    app.use(express.json({ limit: '16kb' }));
    app.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
    app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
    app.get('/api/matches', async (_req, res) => {
        const { state } = await readMatch(db);
        res.json({ matches: [{ id: 'demo', lastSeq: state.seq, ...state }], serverTimeMs: Date.now() });
    });
    app.get('/api/matches/demo/balls', history);
    mountAuth(app, tick);
    app.get('/ws', (_req, res) => res.sendStatus(426));
    app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
    app.use((err, _req, res, next) => {
        if (res.headersSent) return next(err);
        console.error(err.message);
        res.status(err.status || 500).json({ error: 'Request failed' });
    });
    async function tick(options) {
        const event = await writeBall(db, options);
        if (event) publish(event); // only after COMMIT
        return event;
    }
    return { server, wss, tick };
}

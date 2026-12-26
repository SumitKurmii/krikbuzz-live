import {mountPredictionResults} from './predictionResults.js';
import {mountOdiPredictions} from './odiPredictions.js';
import {mountOdi,odiSnapshot} from './odi.js';
import { mountAlerts } from './alerts.js';
import { mountSummary } from './summary.js';
import { commentary } from './ai.js';
import { mountSocial } from './social.js';
import { join } from 'node:path';
import { predictionWindow, mountPredictions, leaderboard } from './predictions.js';
import { mountAuth } from './auth.js';
import http from 'node:http';
import express from 'express';
import { attachHub, history, recentGames, gameHistory } from './stream.js';
import { readMatch, writeBall } from './match.js';

export function createApp(db, ai = null, sendPush, { bus = null } = {}) {
    const annotate = commentary(ai);
    const app = express();
    const server = http.createServer(app);
    const { wss, publish, catchUp } = attachHub(server, db);
    app.locals.db = db;
    app.use(express.json({ limit: '16kb' }));
    app.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
    app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
    app.get('/api/matches', async (_req, res) => {
        const { state } = await readMatch(db);
        const now=Date.now(), odi=odiSnapshot(now), latest=odi.balls.at(-1);
        res.json({ matches: [{ id: 'demo', lastSeq: state.seq, nextPrediction: predictionWindow(state), ...state }, {id:odi.id,lastSeq:latest.seq,format:'ODI',simulated:true,...latest.score}], serverTimeMs: now });
    });
    mountOdi(app);
    mountOdiPredictions(app);
    mountPredictionResults(app);
    app.get('/api/matches/demo/balls', history);
    app.get('/api/matches/demo/games',recentGames);
    app.get('/api/matches/demo/games/:gameId/balls',gameHistory);
    mountAuth(app, tick);
    mountPredictions(app, readMatch);
    function broadcastLocal(data) {
        const payload = JSON.stringify(data);
        for (const ws of wss.clients) {
            if (ws.readyState===ws.OPEN && !ws.busy && ws.bufferedAmount<1048576) ws.send(payload);
        }
    }
    function broadcast(data) {
        broadcastLocal(data);
        bus?.publish(data);
    }
    // Never republish a remotely received event. SQL covers missed Redis
    // notifications and long disconnects even on another gateway.
    if (bus) {
        bus.listen(data => data.type === 'ball' ? publish(data) : broadcastLocal(data), () => {
            for (const ws of wss.clients) ws.close(1012, 'Gateway reconnected; resume from last sequence');
        });
        let syncing = false;
        const poll = setInterval(async () => {
            if (syncing || !wss.clients.size) return;
            syncing = true;
            try { await catchUp(); } catch { /* next poll or reconnect retries */ }
            finally { syncing = false; }
        }, 2000);
        poll.unref();
        server.once('close', () => clearInterval(poll));
    }
    mountSocial(app,ai,broadcast);
    const summarize = mountSummary(app,ai,broadcast);
    const notifyWicket = mountAlerts(app,sendPush);
    app.get('/ws', (_req, res) => res.sendStatus(426));
    app.use(express.static(join(import.meta.dirname,'../dist')));
    app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
    app.use((err, _req, res, next) => {
        if (res.headersSent) return next(err);
        console.error(err.message);
        res.status(err.status || 500).json({ error: 'Request failed' });
    });
    async function tick(options) {
        const event = await writeBall(db, {...options,annotate});
        const changed = event?.leaderboardChanged;
        if (changed) delete event.leaderboardChanged;
        if (event) { publish(event); bus?.publish(event); } // only after COMMIT
        if (event?.wicket) void notifyWicket(event).catch(()=>console.warn("Wicket notification unavailable"));
        if (event?.score.inningsEnded) void summarize(event).catch(err=>console.error(err.message));
        if (changed) {
            leaderboard(db).then(rows => broadcast({type:'leaderboard',leaderboard:rows}))
                .catch(err => console.error(err.message));
        }
        return event;
    }
    return { server, wss, tick };
}

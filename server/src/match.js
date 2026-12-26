import { predictionWindow, settle } from './predictions.js';
import { beforeNextBall, delivery } from './engine/scoring.js';
import { generateBall } from './engine/simulator.js';

export const INTERVAL = 2500;

export async function readMatch(db, lock = false) {
    const sql = "SELECT state, next_due_ms FROM matches WHERE id = 'demo'";
    const { rows } = await db.query(sql + (lock ? ' FOR UPDATE' : ''));
    return rows[0];
}

export async function page(db, since, through) {
    const { rows } = await db.query(
        "SELECT event FROM balls WHERE match_id='demo' AND seq > $1 AND seq <= $2 ORDER BY seq LIMIT 256",
        [since, through]);
    return rows.map(row => row.event);
}

// Acquire the same row lock for both timer and admin writes. Recheck the due
// time inside the lock so overlapping ticks cannot both generate a delivery.
export function writeBall(db, { force = false, draw = generateBall, annotate } = {}) {
    return db.transaction(async tx => {
        const { state, next_due_ms } = await readMatch(tx, true);
        const now = Date.now();
        if (!force && Number(next_due_ms) > now) return null;
        const next = beforeNextBall(state);
        if (!state.seq || (state.inningsEnded && state.innings===2)) {next.roster='t10-2025';next.bowlerPoolVersion=2;}
        let ball = draw();
        if (next.freeHit && ball.type === 'WICKET') ball = { type: 'DOT', runs: 0 };
        const event = delivery(next, ball, now);
        annotate?.(event);
        event.nextPrediction = predictionWindow(event.score);
        await tx.query(
            'INSERT INTO balls(match_id,seq,game_id,innings,over_no,event) VALUES ($1,$2,$3,$4,$5,$6)',
            [event.matchId,event.seq,event.gameId,event.innings,event.over,JSON.stringify(event)]);
        const changed = await settle(tx,event);
        await tx.query('UPDATE matches SET state=$1, next_due_ms=$2 WHERE id=$3',
            [JSON.stringify(event.score),now + INTERVAL,event.matchId]);
        if (changed) event.leaderboardChanged = true;
        return event;
    });
}

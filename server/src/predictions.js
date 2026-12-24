import { beforeNextBall, LIMIT } from './engine/scoring.js';
import { requireUser } from './auth.js';

const buckets = ['0-5','6-10','11+'];

export function predictionWindow(state) {
    const s = beforeNextBall(state);
    // Even a wide starts the over. Legal ball count alone cannot tell us this.
    const over = (s.lastOver ?? 0) + 1;
    return over > LIMIT / 6 ? null : { gameId:s.gameId, innings:s.innings, over };
}

export async function settle(tx, event) {
    const {matchId,gameId,innings,over,score} = event;
    const key = [matchId,gameId,innings,over];
    let changed = false;
    if (event.legal && score.legalBalls % 6 === 0) {
        const { rows } = await tx.query(
            `SELECT SUM((event->>'runs')::integer)::integer AS runs FROM balls
             WHERE match_id=$1 AND game_id=$2 AND innings=$3 AND over_no=$4`,key);
        const runs = rows[0].runs;
        const actual = runs <= 5 ? 0 : runs <= 10 ? 1 : 2;
        const updated = await tx.query(
            `UPDATE predictions SET points = CASE WHEN bucket=$5 THEN 10
              WHEN bucket='6-10' OR $5='6-10' THEN 3 ELSE 0 END
             WHERE match_id=$1 AND game_id=$2 AND innings=$3 AND over_no=$4
               AND points IS NULL AND NOT voided RETURNING user_id`,[...key,buckets[actual]]);
        changed = updated.rows.length > 0;
    }
    if (score.inningsEnded) {
        await tx.query(`UPDATE predictions SET voided=true WHERE match_id=$1 AND game_id=$2
            AND innings=$3 AND points IS NULL AND NOT voided`,key.slice(0,3));
    }
    return changed;
}

export async function leaderboard(db) {
    const {rows} = await db.query(`SELECT u.id AS "userId", u.name, SUM(p.points)::integer AS points
        FROM users u JOIN predictions p ON p.user_id=u.id
        WHERE p.match_id='demo' AND p.points IS NOT NULL AND NOT p.voided
        GROUP BY u.id ORDER BY points DESC,u.id`);
    return rows;
}

export function mountPredictions(app, readMatch) {
    const db = app.locals.db;
    app.get('/api/matches/demo/leaderboard',async (_req,res) => {
        res.json({leaderboard:await leaderboard(db)});
    });
    app.post('/api/matches/demo/predictions',requireUser,async (req,res) => {
        const {innings,over,bucket,gameId} = req.body ?? {};
        if (![1,2].includes(innings) || !Number.isInteger(over) || over<1 || over>LIMIT/6 ||
            !buckets.includes(bucket)) return res.status(400).json({error:'Invalid prediction'});
        const result = await db.transaction(async tx => {
            const {state} = await readMatch(tx,true);
            const open = predictionWindow(state);
            if (!open || open.innings !== innings || open.over !== over ||
                (gameId !== undefined && open.gameId !== gameId)) return {error:'Over unavailable'};
            const {rows} = await tx.query(
                `INSERT INTO predictions(match_id,game_id,innings,over_no,user_id,bucket)
                 VALUES ('demo',$1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING user_id`,
                [open.gameId,innings,over,req.user.id,bucket]);
            return rows.length ? {...open,bucket} : {error:'Already predicted'};
        });
        res.status(result.error ? 409 : 200).json(result);
    });
}

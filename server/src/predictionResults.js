import {requireUser} from './auth.js';
import {odiSnapshot} from './odi.js';
import {settleOdi,outcomeFor} from './odiPredictions.js';

export function mountPredictionResults(app){
    const db=app.locals.db;
    app.get('/api/matches/:matchId/predictions/results',requireUser,async(req,res)=>{
        const {matchId}=req.params;
        if(!['demo','odi-demo'].includes(matchId))return res.sendStatus(404);
        const snapshot=matchId==='odi-demo'?odiSnapshot():null;
        if(snapshot)await settleOdi(db,snapshot,req.user.id);
        const {rows}=await db.query(`SELECT p.game_id,p.innings,p.over_no,p.bucket,p.points,p.voided,
            (SELECT SUM((b.event->>'runs')::int)::int FROM balls b WHERE b.match_id=p.match_id AND b.game_id=p.game_id AND b.innings=p.innings AND b.over_no=p.over_no) AS actual_runs
            FROM predictions p WHERE p.match_id=$1 AND p.user_id=$2 AND (p.points IS NOT NULL OR p.voided)
            ORDER BY p.game_id DESC,p.innings DESC,p.over_no DESC LIMIT 20`,[matchId,req.user.id]);
        const results=rows.map(row=>{
            const runs=row.actual_runs;
            const actual=row.voided?null:snapshot?outcomeFor(snapshot,row)?.actual??null:runs===null?null:runs<=5?'0-5':runs<=10?'6-10':'11+';
            return {matchId,gameId:row.game_id,innings:row.innings,over:row.over_no,bucket:row.bucket,actual,points:row.points,voided:row.voided};
        });
        res.json({results});
    });
}

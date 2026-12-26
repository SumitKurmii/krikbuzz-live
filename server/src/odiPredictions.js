import {requireUser} from './auth.js';
import {odiSnapshot,odiGame} from './odi.js';
const buckets=['0-5','6-10','11+'];
export function odiWindow(snapshot){
    const s=snapshot.balls.at(-1)?.score;if(!s||s.result)return null;
    if(s.inningsEnded)return {gameId:s.gameId,innings:2,over:1};
    const over=snapshot.balls.at(-1).over+1;
    return over<=50?{gameId:s.gameId,innings:s.innings,over}:null;
}
export function outcomeFor(snapshot,row){
    if(row.game_id>snapshot.gameId)return null;
    const events=row.game_id===snapshot.gameId?snapshot.balls:odiGame(row.game_id);
    const innings=events.filter(b=>b.innings===row.innings),over=innings.filter(b=>b.over===row.over_no);
    if(over.filter(b=>b.legal).length===6){
        const runs=over.reduce((sum,b)=>sum+b.runs,0),actual=runs<=5?'0-5':runs<=10?'6-10':'11+';
        return {points:actual===row.bucket?10:actual==='6-10'||row.bucket==='6-10'?3:0,voided:false,actual};
    }
    if(innings.at(-1)?.score.inningsEnded||row.game_id<snapshot.gameId)return {points:null,voided:true,actual:null};
    return null;
}
const settlements=new WeakMap();
export async function settleOdi(db,snapshot,userId=null){
    const s=snapshot.balls.at(-1).score;
    const key=[s.gameId,s.innings,Math.floor(s.legalBalls/6),s.inningsEnded].join(':');
    const previous=settlements.get(db);
    if(previous?.key===key){if(await previous.pending)return;if(userId===null&&previous.pending===settlements.get(db)?.pending)settlements.delete(db);}
    const work=db.transaction(async tx=>{
            await tx.query("SELECT id FROM matches WHERE id='odi-demo' FOR UPDATE");
            const {rows}=await tx.query("SELECT game_id,innings,over_no,user_id,bucket FROM predictions WHERE match_id='odi-demo' AND points IS NULL AND NOT voided AND ($1::int IS NULL OR user_id=$1) ORDER BY game_id,innings,over_no LIMIT 500",[userId]);
            for(const row of rows){
                const result=outcomeFor(snapshot,row);if(!result)continue;
                await tx.query("UPDATE predictions SET points=$5,voided=$6 WHERE match_id='odi-demo' AND game_id=$1 AND innings=$2 AND over_no=$3 AND user_id=$4 AND points IS NULL AND NOT voided",[row.game_id,row.innings,row.over_no,row.user_id,result.points,result.voided]);
            }
            return rows.length<500;
        });
    if(userId===null)settlements.set(db,{key,pending:work});
    try{await work;}catch(err){if(settlements.get(db)?.pending===work)settlements.delete(db);throw err;}
}
export function mountOdiPredictions(app){
    const db=app.locals.db;
    app.post('/api/matches/odi-demo/predictions',requireUser,async(req,res)=>{
        const {gameId,innings,over,bucket}=req.body??{};
        if(!Number.isSafeInteger(gameId)||gameId<1||![1,2].includes(innings)||!Number.isInteger(over)||over<1||over>50||!buckets.includes(bucket))
            return res.status(400).json({error:'Invalid prediction'});
        const result=await db.transaction(async tx=>{
            await tx.query("SELECT id FROM matches WHERE id='odi-demo' FOR UPDATE");
            const open=odiWindow(odiSnapshot());
            if(!open||open.gameId!==gameId||open.innings!==innings||open.over!==over)return null;
            const {rows}=await tx.query("INSERT INTO predictions(match_id,game_id,innings,over_no,user_id,bucket) VALUES ('odi-demo',$1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING user_id",[gameId,innings,over,req.user.id,bucket]);
            return rows.length?{...open,bucket}:null;
        });
        res.status(result?200:409).json(result??{error:'Over unavailable or already predicted'});
    });
    app.get('/api/matches/odi-demo/leaderboard',async(_req,res)=>{
        await settleOdi(db,odiSnapshot());
        const {rows}=await db.query('SELECT u.id AS "userId",u.name,SUM(p.points)::integer AS points FROM users u JOIN predictions p ON p.user_id=u.id WHERE p.match_id=\'odi-demo\' AND p.points IS NOT NULL AND NOT p.voided GROUP BY u.id ORDER BY points DESC,u.id');
        res.json({leaderboard:rows});
    });
}

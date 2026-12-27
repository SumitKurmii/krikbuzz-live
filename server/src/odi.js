// Independent, deterministic wall-clock simulation. This is NOT actual 2011 match data.
// Every server derives the same game and deliveries for a UTC timestamp, including
// across process restarts. Bounded one-game cache; no database or Gemini requests.
const EPOCH=Date.UTC(2026,11,26,12), INTERVAL=2500, SLOT=740, LIMIT=300, BREAK=3;
const TEAMS=['Sri Lanka','India'];
import {generateOdiBall} from './engine/simulator.js';
import {playerOfMatch} from './completion.js';
function rng(seed){let n=seed>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;}}
function blank(gameId,innings=1,target=null,seq=0){
    return {matchId:'odi-demo',roster:'odi-2011',ballLimit:LIMIT,gameId,innings,team:TEAMS[innings-1],target,seq,runs:0,wickets:0,legalBalls:0,extras:0,overs:'0.0',runRate:'0.00',striker:1,partner:2,freeHit:false,inningsEnded:false,result:null};
}
let cached;
export function odiGame(gameId){
    if(cached?.gameId===gameId)return cached.events;
    const rand=rng(gameId^0x87b2fa), events=[];
    let s=blank(gameId);
    while(events.length<SLOT-1){
        if(s.inningsEnded){if(s.innings===2)break;s=blank(gameId,2,s.runs+1,s.seq);}
        let {type,runs}=generateOdiBall(rand);
        // Bound extra deliveries, even in pathological random streams.
        if(events.length>=SLOT-140 || (s.freeHit&&type==='WICKET')){type='DOT';runs=0;}
        const legal=!['WIDE','NO_BALL'].includes(type),wicket=type==='WICKET',over=Math.floor(s.legalBalls/6)+1;
        const batter=s.team+' #'+s.striker,bowler=TEAMS[2-s.innings]+' #'+(7+(over-1)%5);
        let {striker,partner}=s;
        const wickets=s.wickets+Number(wicket),total=s.runs+runs,legalBalls=s.legalBalls+Number(legal);
        if(wicket&&wickets<10)striker=wickets+2;
        if(legal&&runs%2)[striker,partner]=[partner,striker];
        if(legal&&legalBalls%6===0)[striker,partner]=[partner,striker];
        const ended=wickets===10||legalBalls===LIMIT||(s.target!==null&&total>=s.target);
        let result=null;
        if(ended&&s.innings===2)result=total>=s.target?'India won by '+(10-wickets)+' wickets':total===s.target-1?'Tie':'Sri Lanka won by '+(s.target-1-total)+' runs';
        s={...s,seq:s.seq+1,runs:total,wickets,legalBalls,extras:s.extras+(legal?0:runs),overs:Math.floor(legalBalls/6)+'.'+legalBalls%6,runRate:legalBalls?(total*6/legalBalls).toFixed(2):'0.00',striker,partner,inningsEnded:ended,result,freeHit:type==='NO_BALL'||(!legal&&s.freeHit)};
        events.push({type:'ball',matchId:s.matchId,gameId,innings:s.innings,seq:s.seq,over,legal,outcome:type,runs,batRuns:legal?runs:0,extras:legal?0:runs,wicket,batter,bowler,score:s});
    }
    cached={gameId,events};return events;
}
// Only retain the latest schedule position; recompute deterministically on
// backward clock changes or restart. The brief completed-score pause is fixed.
let cursor={gameId:1,start:0};
export function odiSnapshot(now=Date.now()){
    const elapsed=Math.max(0,Math.floor((now-EPOCH)/INTERVAL));
    if(elapsed<cursor.start)cursor={gameId:1,start:0};
    let all=odiGame(cursor.gameId);
    while(elapsed>=cursor.start+all.length+BREAK){
        cursor={gameId:cursor.gameId+1,start:cursor.start+all.length+BREAK};
        all=odiGame(cursor.gameId);
    }
    const {gameId,start}=cursor;
    const played=elapsed-start+1;
    const balls=all.slice(0,played);
    // Preserve original seeded schedule and game IDs. Only enrich a revealed result.
    if(balls.at(-1)?.score.result){
        const last=balls.at(-1);
        balls[balls.length-1]={...last,score:{...last.score,
            completedAtMs:EPOCH+(start+all.length-1)*INTERVAL,
            nextGameAtMs:EPOCH+(start+all.length+BREAK)*INTERVAL,
            playerOfMatch:playerOfMatch(balls)}};
    }
    return {id:'odi-demo',simulated:true,format:'ODI',gameId,balls,serverTimeMs:now,intervalMs:INTERVAL,complete:!!balls.at(-1)?.score.result};
}
export function mountOdi(app){
    app.get('/api/matches/odi-demo/balls',(req,res)=>{
        const snapshot=odiSnapshot();
        const last=snapshot.balls.at(-1),s=last.score;
        const over=s.inningsEnded?1:last.over+1;
        snapshot.nextPrediction=s.result||over>50?null:{gameId:s.gameId,innings:s.inningsEnded?2:s.innings,over};
        const since=Number(req.query.since), game=req.query.gameId===undefined?snapshot.gameId:Number(req.query.gameId);
        if(Number.isSafeInteger(since)&&since>=0&&game===snapshot.gameId&&since<=snapshot.balls.at(-1).seq)
            snapshot.balls=snapshot.balls.filter(b=>b.seq>since);
        res.json(snapshot);
    });
}

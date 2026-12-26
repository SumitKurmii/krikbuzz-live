// Derive every row from the same sequence used by the live scoreboard.
export function scorecard(events) {
    const bat = new Map(), bowl = new Map(), overs = new Map();
    let partnership = 0, partnershipBalls = 0;
    // Complete innings start with two openers, including a non-striker
    // who might never face a delivery. Add only actual batting participants.
    const addBatter=name=>{if(!bat.has(name))bat.set(name,{name,runs:0,balls:0,fours:0,sixes:0});};
    if(events.length && events[0].score.legalBalls<=1 && events[0].score.wickets<=1){
        addBatter(events[0].score.team+' #1');
        addBatter(events[0].score.team+' #2');
    }
    for (const e of events) {
        const batter = bat.get(e.batter) ?? {name:e.batter,runs:0,balls:0,fours:0,sixes:0};
        batter.runs += e.batRuns;
        if (e.outcome!=='WIDE') batter.balls++;
        if (e.outcome==='SIX') batter.sixes++;
        if (e.outcome==='FOUR') batter.fours++;
        if (e.wicket) batter.out = true;
        bat.set(e.batter,batter);
        if(!e.score.inningsEnded&&e.score.wickets<10){
            for(const id of [e.score.striker,e.score.partner])addBatter(e.score.team+' #'+id);
        }
        const bowler = bowl.get(e.bowler) ?? {name:e.bowler,runs:0,balls:0,wickets:0};
        bowler.balls += Number(e.legal);
        bowler.runs += e.runs;
        bowler.wickets += Number(e.wicket);
        bowl.set(e.bowler,bowler);
        const over = overs.get(e.over) ?? {over:e.over,runs:0,wickets:0,balls:0};
        over.runs += e.runs;
        over.wickets += Number(e.wicket);
        over.balls += Number(e.legal);
        overs.set(e.over,over);
        partnership = e.wicket ? 0 : partnership+e.runs;
        partnershipBalls = e.wicket ? 0 : partnershipBalls+Number(e.legal);
    }
    const s = events.at(-1)?.score;
    const required = s?.target && !s.inningsEnded ? ((s.target-s.runs)*6/((s.ballLimit??60)-s.legalBalls)).toFixed(2) : null;
    return {bat:[...bat.values()],bowl:[...bowl.values()],overs:[...overs.values()],partnership,partnershipBalls,required};
}

export function highlights(events) {
    const stats=scorecard(events);
    const best=stats.bat.sort((a,b)=>b.runs-a.runs)[0];
    const big=stats.overs.sort((a,b)=>b.runs-a.runs)[0];
    const bowler=stats.bowl.sort((a,b)=>b.wickets-a.wickets||a.runs-b.runs)[0];
    const s=events.at(-1).score;
    return [
        best.name+' scored '+best.runs+' from '+best.balls+' balls.',
        'Over '+big.over+' produced '+big.runs+' runs.',
        bowler.name+' took '+bowler.wickets+' for '+bowler.runs+'.',
        'The innings included '+s.extras+' extras.',
        stats.bat.reduce((n,b)=>n+b.sixes,0)+' sixes and '+stats.bat.reduce((n,b)=>n+b.fours,0)+' fours.',
        s.team+' finished on '+s.runs+'/'+s.wickets+' in '+s.overs+' overs.'
    ];
}


// Reconcile initial HTTP history with live deliveries by their durable IDs.
export function mergeGameBalls(gameId,...logs){
    const bySeq=new Map();
    for(const log of logs) for(const ball of log) if(ball.gameId===gameId)bySeq.set(ball.seq,ball);
    return [...bySeq.values()].sort((a,b)=>a.seq-b.seq);
}

export function inningsScorecards(events){
    return [1,2].map(innings=>{
        const balls=events.filter(ball=>ball.innings===innings);
        const score=balls.at(-1)?.score;
        return {innings,balls,score,card:score?scorecard(balls):null};
    });
}

import {chaseChance} from './chase.js';

export function inningsProgress(balls) {
    return [1,2].map(innings=>{
        const events=balls.filter(b=>b.innings===innings);
        const points=events.length?[{x:0,y:0},...events.map(b=>({x:b.score.legalBalls/6,y:b.score.runs,seq:b.seq}))]:[];
        return {innings,team:events[0]?.score.team,points,score:events.at(-1)?.score};
    });
}

// Sample each completed over and the latest delivery. This keeps computation
// bounded to 11 points per game, with exact scores from committed deliveries.
export function chanceSamples(balls) {
    const chase=balls.filter(b=>b.innings===2&&b.score.target);
    const overEnds=new Map();
    for(const b of chase){
        if(b.legal && b.score.legalBalls%(b.score.ballLimit===300?30:6)===0)overEnds.set(b.score.legalBalls/6,b);
    }
    const last=chase.at(-1);
    const values=[...overEnds.values()];
    if(last&&values.at(-1)?.seq!==last.seq)values.push(last);
    return values;
}

export function estimatedChance(ball) {
    return chaseChance(ball.score);
}

export function deliveryIndex(balls,seq) {
    if(seq===null)return Math.max(0,balls.length-1);
    const i=balls.findIndex(b=>b.seq===seq);
    return i<0?Math.max(0,balls.length-1):i;
}

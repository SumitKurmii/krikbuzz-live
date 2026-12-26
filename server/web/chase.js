import {generateBall,generateOdiBall} from '../src/engine/simulator.js';
import {LIMIT} from '../src/engine/scoring.js';

// Deterministic samples keep the estimate identical on every fan's device.
export function chaseChance(s, trials=2000) {
    if(!s?.target)return null;
    if(s.runs>=s.target)return 100;
    if(s.inningsEnded)return 0;
    let seed=731, wins=0;
    const draw=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    for(let i=0;i<trials;i++){
        let {runs,wickets,legalBalls,freeHit}=s;
        while(runs<s.target && wickets<10 && legalBalls<(s.ballLimit??LIMIT)){
            const b=(s.ballLimit===300?generateOdiBall:generateBall)(draw);
            runs+=b.runs;
            if(b.type==='WIDE')continue;
            if(b.type==='NO_BALL'){freeHit=true;continue}
            if(b.type==='WICKET'&&!freeHit)wickets++;
            freeHit=false;
            legalBalls++;
        }
        wins+=Number(runs>=s.target);
    }
    return Math.round(100*wins/trials);
}

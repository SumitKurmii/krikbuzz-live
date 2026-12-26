import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newMatch,delivery} from '../src/engine/scoring.js';
import {scorecard,highlights} from '../web/stats.js';
import {recap} from '../src/summary.js';

test('scorecard reconciles extras, dismissals, partnerships and required rate',async ()=>{
    let state=newMatch();
    const events=[['RUN',1],['WIDE',1],['FOUR',4],['DOT',0],['WICKET',0],['NO_BALL',1],['RUN',2],['RUN',1]]
        .map(([type,runs])=>{
            const event=delivery(state,{type,runs},100);
            state=event.score;
            return event;
        });
    const card=scorecard(events);
    assert.equal(card.bat.reduce((n,b)=>n+b.runs,0),8);
    assert.equal(card.bat.reduce((n,b)=>n+b.balls,0),7);
    assert.equal(card.bowl[0].runs,10);
    assert.equal(card.bowl[0].balls,6);
    assert.equal(card.bowl[0].wickets,1);
    assert.equal(card.partnership,4);
    assert.equal(card.partnershipBalls,2);
    assert.equal(scorecard([...events,{...events.at(-1),score:{...state,target:100}}]).required,'10.00');
    assert.equal((await recap(events,async ()=>'[999,1,2]')).source,'rules');
    assert.equal((await recap(events,async ()=>'[1,1,2]')).source,'rules');
    const selected=await recap(events,async ()=>'[3,2,0]');
    assert.deepEqual(selected.highlights,[3,2,0].map(i=>highlights(events)[i]));
});

test('no new batter is invented when the last ball of an innings is a wicket',()=>{
    let state=newMatch();
    const events=[];
    for(let i=0;i<60;i++){
        const event=delivery(state,{type:i===59?'WICKET':'DOT',runs:0},100);
        events.push(event);
        state=event.score;
    }
    assert.equal(state.inningsEnded,true);
    assert.deepEqual(scorecard(events).bat.map(b=>b.name),['India #1','India #2']);
});

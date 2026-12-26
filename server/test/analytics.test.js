import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newMatch,delivery} from '../src/engine/scoring.js';
import {inningsProgress,chanceSamples,estimatedChance,deliveryIndex} from '../web/analytics.js';
test('worm includes legal balls and extras and separates two real innings',()=>{
 let state=newMatch();const balls=[];
 const add=(type,runs)=>{const event=delivery(state,{type,runs},100);state=event.score;balls.push(event)};
 add('WIDE',1);add('FOUR',4);for(let i=1;i<60;i++)add('DOT',0);
 add('NO_BALL',1);add('SIX',6);
 const p=inningsProgress(balls);
 assert.deepEqual(p[0].points.slice(0,3).map(({x,y})=>[x,y]),[[0,0],[0,1],[1/6,5]]);
 assert.equal(p[0].score.runs,5);
 assert.equal(p[1].score.runs,7);
 assert.equal(p[1].points[1].x,0);
 assert.equal(chanceSamples(balls).length,1);
 assert.equal(estimatedChance(chanceSamples(balls)[0]),100);
 assert.equal(deliveryIndex(balls,balls[1].seq),1);
 assert.equal(deliveryIndex(balls,null),balls.length-1);
});
test('win points are bounded and only sample real over-end snapshots plus the latest',()=>{
 let state=newMatch();const balls=[];
 const add=(type,runs)=>{const event=delivery(state,{type,runs},100);state=event.score;balls.push(event)};
 for(let i=0;i<60;i++)add('SIX',6);
 for(let i=0;i<60;i++)add('DOT',0);
 const p=chanceSamples(balls);
 assert.equal(p.length,10);
 assert.ok(p.every(b=>b.score.legalBalls%6===0&&balls.includes(b)));
 assert.equal(estimatedChance(p.at(-1)),0);
});

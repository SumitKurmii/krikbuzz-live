import test from 'node:test';
import assert from 'node:assert/strict';
import { newMatch, applyBall, delivery, getOvers, calculateRunRate } from '../src/engine/scoring.js';

const dot = { type: 'DOT', runs: 0 };
const wide = { type: 'WIDE', runs: 1 };
const wicket = { type: 'WICKET', runs: 0 };
const nb = { type: 'NO_BALL', runs: 1 };
const single = { type: 'RUN', runs: 1 };
test('eight deliveries and a frozen starting score', () => {
    const start = Object.freeze(newMatch());
    const s = [single,wide,{type:'FOUR',runs:4},dot,wicket,nb,{type:'RUN',runs:2},single].reduce(applyBall,start);
    assert.deepEqual([s.runs,s.wickets,s.legalBalls,s.extras,s.seq,s.overs,s.runRate],[10,1,6,2,8,'1.0','10.00']);
    assert.equal(getOvers(52),'8.4');
    assert.equal(calculateRunRate(84,52),'9.69');
    assert.equal(applyBall(start,wide).runRate,'0.00');
    assert.equal(delivery(s,wide,0).over,2);
});
test('last-ball single swaps strike twice and illegal delivery never swaps', () => {
    const s = applyBall({...newMatch(),legalBalls:5}, single);
    assert.equal(s.striker,1);
    assert.equal(applyBall(s,wide).striker,1);
    assert.equal(applyBall(s,wicket).striker,3);
    const free = applyBall(applyBall(s,nb),wide);
    assert.throws(()=>applyBall(free,wicket));
    assert.equal(applyBall(free,dot).freeHit,false);
});
test('all out, chase won by wide and new game without seq reset', () => {
    const end = Array(10).fill(wicket).reduce(applyBall,newMatch());
    assert.equal(end.inningsEnded,true);
    const chase = applyBall(end,wide);
    assert.equal(chase.target,1);
    assert.equal(chase.legalBalls,0);
    assert.match(chase.result,/Australia won/);
    assert.deepEqual(applyBall(chase,dot),applyBall(newMatch(2,11),dot));
});
test('full T10 tie and defending win', () => {
    const end = Array(119).fill(dot).reduce(applyBall,newMatch());
    assert.equal(applyBall(end,dot).result,'Tie');
    assert.match(applyBall({...end,target:10},dot).result,/India won by 9 runs/);
});

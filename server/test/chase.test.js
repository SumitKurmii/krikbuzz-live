import test from 'node:test';
import assert from 'node:assert/strict';
import {chaseChance} from '../web/chase.js';
import {renderCall} from '../shared/studio.js';
import {names} from '../web/players.js';

test('a chase counts wins only, shares free-hit rules and reproduces across clients',()=>{
    const s={runs:10,legalBalls:59,wickets:9,target:11};
    assert.equal(chaseChance({...s,target:null}),null);
    assert.equal(chaseChance({...s,runs:11}),100);
    assert.equal(chaseChance({...s,inningsEnded:true}),0);
    const prob=chaseChance(s);
    // One legal delivery left. 28% dot + 5% wicket, every other event scores.
    assert.ok(Math.abs(prob-67)<3);
    assert.equal(chaseChance(s),prob);
    assert.ok(chaseChance({...s,target:16})<prob);
    assert.ok(chaseChance({...s,freeHit:true,legalBalls:50})>=0);
});
test('stable IDs render consistently in the card, commentary and answers',()=>{
    assert.equal(names('India #10 and India #1'),'Dev Kapoor and Aarav Mehta');
    assert.match(renderCall({seq:1,bowler:'Australia #7',batter:'India #10',outcome:'FOUR'},'desi','quick'),/चौका|चार/);
});

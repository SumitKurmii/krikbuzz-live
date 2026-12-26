import test from 'node:test';
import assert from 'node:assert/strict';
import {newMatch,delivery} from '../src/engine/scoring.js';
import {commentary} from '../src/director.js';
import {calls,channels,outcomes} from '../shared/calls.js';
import {renderCall} from '../shared/studio.js';

const six={type:'SIX',runs:6};
const later=()=>new Promise(resolve=>setImmediate(resolve));
const batch=()=>Object.fromEntries(Object.keys(channels).map(mode=>[mode,[[1,0],[2,0],[0,1],[3,2]]]));

test('all 180 opening lines work in quick, detailed and long calls',()=>{
    const draws=[['DOT',0],['RUN',1],['RUN',2],['RUN',3],['FOUR',4],['SIX',6],['WICKET',0],['WIDE',1],['NO_BALL',1]];
    for(const mode of Object.keys(channels)){
        for(const [index,[type,runs]] of draws.entries()){
            const b=delivery(newMatch(),{type,runs},0);
            assert.equal(new Set(calls[mode][outcomes[index]]).size,4);
            for(let i=0;i<4;i++){
                b.studio={[mode]:[i,0]};
                const quick=renderCall(b,mode,'quick');
                const detail=renderCall(b,mode);
                const long=renderCall(b,mode,'show');
                assert.ok(long.startsWith(quick)&&long.length>detail.length&&detail.length>quick.length);
                assert.doesNotMatch(long,/undefined|NaN|Infinity|\b[BP]\b/);
            }
        }
    }
});

test('a cached model plan changes the prose, never the numbers or a prior delivery',async()=>{
    let requests=0;
    const annotate=commentary(async (_,input)=>{
        requests++;
        assert.equal(input.examples.desi.openings.length,4);
        return JSON.stringify(batch());
    });
    const first=delivery(newMatch(),six,0);
    annotate(first);
    const saved=JSON.stringify(first);
    await later();
    const next=delivery(first.score,six,1);
    annotate(next);
    assert.equal(requests,1);
    assert.equal(JSON.stringify(first),saved);
    assert.equal(next.commentarySource,'gemini');
    assert.match(next.commentary,/12 for 0/);
    assert.equal(renderCall(JSON.parse(JSON.stringify(next))),next.commentary);
    const invalid=commentary(async()=>JSON.stringify({...batch(),radio:[[99,0]]}));
    invalid(first);await later();invalid(next);
    assert.equal(next.commentarySource,'rules');
});

test('milestones, chase endings and illegal balls only use the event snapshot',()=>{
    const milestone=delivery({...newMatch(),batterRuns:{1:48},runs:48},six,0);
    assert.match(renderCall(milestone),/reaches 50/);
    const legacy=delivery({...newMatch(),batterRuns:undefined,runs:48},six,0);
    assert.equal(legacy.milestone,undefined);
    const chase={...newMatch(),team:'Australia',innings:2,target:100,runs:93,legalBalls:58};
    const close=delivery(chase,six,0);
    assert.match(renderCall(close),/scores are level.*One ball left/);
    const finish=delivery(close.score,{type:'NO_BALL',runs:1},0);
    assert.match(renderCall(finish),/Australia won/);
    assert.doesNotMatch(renderCall(finish),/free hit|needed|remain/i);
    assert.match(renderCall(finish,'desi','show'),/जीत ली/);
    const tie=delivery(close.score,{type:'DOT',runs:0},0);
    assert.match(renderCall(tie),/match is tied/);
    const loss=delivery({...close.score,runs:98},{type:'DOT',runs:0},0);
    assert.match(renderCall(loss),/India won by 1 run!/);
});

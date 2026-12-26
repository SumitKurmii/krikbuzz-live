import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createApp} from '../src/app.js';
import {openDatabase} from '../src/database.js';
import {playerOfMatch,MATCH_BREAK_MS} from '../src/completion.js';
import {odiGame,odiSnapshot} from '../src/odi.js';

test('award reflects batting and bowlers, ties are reproducible',()=>{
    const bs=[{batter:'India #1',bowler:'Australia #7',batRuns:6,wicket:false},
        {batter:'India #1',bowler:'Australia #7',batRuns:0,wicket:true}];
    assert.deepEqual(playerOfMatch(bs),{player:'Australia #7',runs:0,wickets:1,points:20});
    assert.equal(playerOfMatch([]),null);
});
test('T10 completed delivery persists 30-second pause, restart preserves it and sequences/predictions continue',{timeout:60000},async t=>{
    const dir=await mkdtemp(join(tmpdir(),'krikbuzz-complete-'));
    let db,app;
    const start=async()=>{db=await openDatabase(undefined,dir);app=createApp(db);app.server.listen(0,'127.0.0.1');await once(app.server,'listening');};
    const stop=async()=>{await new Promise(resolve=>app.server.close(resolve));await db.close();};
    await start();t.after(async()=>{await stop();await rm(dir,{recursive:true,force:true})});
    let now=Date.now();
    const wicket=()=>app.tick({force:true,draw:()=>({type:'WICKET',runs:0}),clock:()=>now});
    // 10 all out first innings, target 1. Chase all out for a tie.
    for(let i=0;i<19;i++)await wicket();
    const final=await wicket();
    assert.equal(final.seq,20);assert.equal(final.score.result,'Tie');
    assert.equal(final.score.nextGameAtMs,now+MATCH_BREAK_MS);
    assert.equal(final.score.playerOfMatch.wickets,6);
    assert.equal(final.nextPrediction.gameId,2);
    const request=async path=>(await fetch('http://127.0.0.1:'+app.server.address().port+'/api/matches'+path)).json();
    const saved=(await request('/demo/balls?since=19')).balls[0];
    assert.deepEqual(saved.score,final.score);
    assert.equal(await wicket(),null);
    await stop();await start();
    now+=MATCH_BREAK_MS-1;
    assert.equal(await wicket(),null);
    const {matches:[during]}=await request('');
    assert.equal(during.lastSeq,20);
    assert.equal(during.nextGameAtMs,final.score.nextGameAtMs);
    now++;
    const [a,b]=await Promise.all([app.tick({draw:()=>({type:'DOT',runs:0}),clock:()=>now}),app.tick({draw:()=>({type:'DOT',runs:0}),clock:()=>now})]);
    const next=a??b;
    assert.ok(a===null||b===null);
    assert.equal(next.seq,21);assert.equal(next.gameId,2);assert.equal(next.score.result,null);
    assert.equal(next.score.playerOfMatch,undefined);
});
test('ODI preserves current original schedule and exposes finish data only when revealed',()=>{
    const epoch=Date.UTC(2026,11,26,12),interval=2500,length=odiGame(1).length;
    const oneBefore=odiSnapshot(epoch+(length-2)*interval);
    assert.equal(oneBefore.balls.at(-1).score.playerOfMatch,undefined);
    const complete=odiSnapshot(epoch+(length-1)*interval);
    const score=complete.balls.at(-1).score;
    assert.ok(score.result&&score.playerOfMatch);
    assert.equal(score.nextGameAtMs-score.completedAtMs,10000);
    assert.equal(odiSnapshot(score.nextGameAtMs-1).gameId,1);
    assert.equal(odiSnapshot(score.nextGameAtMs).gameId,2);
});

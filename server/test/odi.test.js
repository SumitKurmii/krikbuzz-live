import {test} from 'node:test';
import assert from 'node:assert/strict';
import {odiGame,odiSnapshot} from '../src/odi.js';
import {names} from '../web/players.js';
import {scorecard} from '../web/stats.js';
import {newMatch,applyBall,beforeNextBall} from '../src/engine/scoring.js';

test('independent ODI server clock, scorekeeping and roster isolation',()=>{
    const t=Date.UTC(2026,11,26,12)+5000;
    const a=odiSnapshot(t),b=odiSnapshot(t+2500);
    assert.equal(a.id,'odi-demo');assert.equal(b.balls.length,a.balls.length+1);
    assert.deepEqual(odiSnapshot(t).balls,a.balls);
    const final=odiGame(1).length;
    assert.equal(odiSnapshot(Date.UTC(2026,11,26,12)+(final+2)*2500).complete,true);
    const next=odiSnapshot(Date.UTC(2026,11,26,12)+(final+3)*2500);
    assert.equal(next.gameId,2);assert.equal(next.balls.length,1);
    for(let g=1;g<=20;g++){
        const events=odiGame(g),last=events.at(-1).score;
        assert.equal(last.innings,2);assert.ok(last.result);assert.ok(events.length<740);
        for(const innings of [1,2]){
            const balls=events.filter(e=>e.innings===innings),end=balls.at(-1).score;
            assert.ok(end.legalBalls<=300);assert.ok(end.wickets<=10);assert.equal(end.ballLimit,300);
            assert.equal(end.runs,balls.reduce((n,b)=>n+b.runs,0));
            assert.equal(end.legalBalls,balls.filter(b=>b.legal).length);
            assert.equal(scorecard(balls).bat.reduce((n,p)=>n+p.runs,0)+end.extras,end.runs);
        }
    }
    assert.equal(names('India #1'),'Aarav Mehta');
    assert.equal(names('India #1','t10-2025'),'Abhishek Sharma');
    assert.equal(names('India #1','odi-2011'),'Virender Sehwag');
    assert.equal(names('Sri Lanka #1','odi-2011'),'Upul Tharanga');
    let state={...newMatch(),roster:'t10-2025'};
    for(let i=0;i<60;i++)state=applyBall(state,{type:'DOT',runs:0});
    assert.equal(beforeNextBall(state).roster,'t10-2025');
});

test('both public match summaries and independent deliveries advance via real HTTP', {timeout:60000}, async t=>{
    const {openDatabase}=await import('../src/database.js');
    const {createApp}=await import('../src/app.js');
    const {once}=await import('node:events');
    const db=await openDatabase(undefined,'memory://');
    const {server,wss,tick}=createApp(db);
    server.listen(0,'127.0.0.1');await once(server,'listening');
    t.after(async()=>{for(const ws of wss.clients)ws.terminate();await new Promise(resolve=>server.close(resolve));await db.close();});
    const base='http://127.0.0.1:'+server.address().port+'/api/matches';
    const now=Date.UTC(2026,11,26,12)+3000;
    t.mock.method(Date,'now',()=>now);
    const get=async path=>(await fetch(base+path)).json();
    await tick({force:true,draw:()=>({type:'DOT',runs:0})});
    const a=await get('');
    assert.deepEqual(a.matches.map(m=>m.id),['demo','odi-demo']);
    const first=await get('/odi-demo/balls');
    assert.equal(first.balls.at(-1).matchId,'odi-demo');
    Date.now.mock.mockImplementation(()=>now+2500);
    await tick({force:true,draw:()=>({type:'RUN',runs:1})});
    const b=await get(''),increment=await get('/odi-demo/balls?gameId='+first.gameId+'&since='+first.balls.at(-1).seq);
    assert.equal(b.matches[0].lastSeq,a.matches[0].lastSeq+1);
    assert.equal(b.matches[1].lastSeq,a.matches[1].lastSeq+1);
    assert.equal(increment.balls.length,1);
    assert.equal((await get('/demo/balls?since=0')).balls.length,2);
    assert.equal((await fetch(base+'/odi-demo/chat',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status,404);
});

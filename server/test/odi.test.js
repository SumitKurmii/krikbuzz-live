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

test('mandatory match discovery is isolated from the independent ODI polling API', {timeout:60000}, async t=>{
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
    assert.deepEqual(a.matches.map(m=>m.id),['demo']);
    const first=await get('/odi-demo/balls');
    assert.equal(first.balls.at(-1).matchId,'odi-demo');
    Date.now.mock.mockImplementation(()=>now+2500);
    await tick({force:true,draw:()=>({type:'RUN',runs:1})});
    const b=await get(''),increment=await get('/odi-demo/balls?gameId='+first.gameId+'&since='+first.balls.at(-1).seq);
    assert.equal(b.matches[0].lastSeq,a.matches[0].lastSeq+1);
    assert.deepEqual(b.matches.map(m=>m.id),['demo']);
    assert.equal(increment.balls.length,1);
    assert.equal(increment.balls[0].seq,first.balls.at(-1).seq+1);
    const activeCursor=await get('/odi-demo/balls?since='+first.balls.at(-1).seq);
    assert.deepEqual(activeCursor.balls,increment.balls);
    assert.equal((await get('/demo/balls?since=0')).balls.length,2);
    const token=(await (await fetch(base.replace('/matches','/auth/signup'),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name:'ODI fan',email:'odi@test.com',password:'test-pass'})})).json()).token;
    const post=(path,body)=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(body)});
    assert.equal((await post('/odi-demo/chat',{text:'Hello'})).status,200);
    assert.equal((await get('/odi-demo/chat')).messages.length,1);
    assert.equal((await get('/demo/chat')).messages.length,0);
    assert.equal((await post('/odi-demo/chat',{text:'arbitrary message'})).status,503);
    assert.match((await (await post('/odi-demo/ask',{question:'Score?'})).json()).answer,/Sri Lanka/);
    assert.match((await (await post('/demo/ask',{question:'Score?'})).json()).answer,/India/);
    const pick=(await get('/odi-demo/balls')).nextPrediction;
    assert.ok(pick);
    assert.equal((await post('/odi-demo/predictions',{...pick,bucket:'0-5'})).status,200);
    assert.equal((await post('/odi-demo/predictions',{...pick,bucket:'0-5'})).status,409);
    assert.equal((await get('/odi-demo/leaderboard')).leaderboard.length,0);
    const finish=odiGame(pick.gameId).find(b=>b.innings===pick.innings&&b.over===pick.over&&b.legal&&b.score.legalBalls%6===0);
    assert.ok(finish);
    Date.now.mock.mockImplementation(()=>Date.UTC(2026,11,26,12)+(finish.seq-1)*2500);
    assert.equal((await get('/odi-demo/leaderboard')).leaderboard.length,1);
    const result=await (await fetch(base+'/odi-demo/predictions/results',{headers:{authorization:'Bearer '+token}})).json();
    assert.equal(result.results.length,1);assert.equal(result.results[0].matchId,'odi-demo');
    assert.equal(result.results[0].over,pick.over);assert.ok(['0-5','6-10','11+'].includes(result.results[0].actual));
    assert.deepEqual((await (await fetch(base+'/demo/predictions/results',{headers:{authorization:'Bearer '+token}})).json()).results,[]);
    assert.equal((await get('/demo/leaderboard')).leaderboard.length,0);
    assert.equal((await post('/odi-demo/predictions',{...pick,bucket:'0-5'})).status,409);
    assert.equal((await fetch(base+'/odi-demo/chat',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status,401);
});

test('ODI analytics and commentary never describe the wrong team or T10 limits',async()=>{
    const {renderCall}=await import('../shared/studio.js');
    const {chanceSamples,estimatedChance}=await import('../web/analytics.js');
    const {outcomeFor}=await import('../src/odiPredictions.js');
    const events=odiGame(2);
    const first=events[0],chase=events.find(b=>b.innings===2);
    for(const mode of ['stadium','desi','analyst','gully','radio']){
        for(const length of ['quick','detailed','show']){
            const text=renderCall(first,mode,length)+renderCall(chase,mode,length);
            assert.doesNotMatch(text,/Australia|ऑस्ट्रेलिया|ten overs|sixty legal/);
        }
    }
    assert.ok(chanceSamples(events).length<=11);
    const chance=estimatedChance(chase);
    assert.ok(chance>=0&&chance<=100);
    assert.equal(estimatedChance(chase),chance);
    const pending={game_id:first.gameId,innings:1,over_no:2,bucket:'0-5'};
    assert.equal(outcomeFor({gameId:first.gameId,balls:[first]},pending),null);
    const done={...first,score:{...first.score,inningsEnded:true}};
    assert.deepEqual(outcomeFor({gameId:first.gameId,balls:[done]},pending),{points:null,voided:true,actual:null});
});

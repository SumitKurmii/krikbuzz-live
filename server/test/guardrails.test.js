import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {openDatabase} from '../src/database.js';
import {createApp} from '../src/app.js';
import {gemini} from '../src/ai.js';

test('30 deliveries plus real HTTP chat keep moderation available; abuse limits and safe fallback', {timeout:90000}, async t=>{
    const env={GEMINI_MAX_RPM:'6',GEMINI_MAX_RPD:'100',GEMINI_MODERATION_RESERVE_RPM:'2',GEMINI_MODERATION_RESERVE_RPD:'30'};
    const previous=Object.fromEntries(Object.keys(env).map(k=>[k,process.env[k]]));
    Object.assign(process.env,env);
    t.after(()=>{for(const [k,v] of Object.entries(previous)){if(v===undefined)delete process.env[k];else process.env[k]=v}});
    t.mock.method(Date,'now',()=>1_000_000);
    const originalFetch=globalThis.fetch;
    const hits=[];
    t.mock.method(globalThis,'fetch',async(url,options)=>{
        if(typeof url!=='string'||!url.startsWith('https://generativelanguage.googleapis.com/'))return originalFetch(url,options);
        const payload=JSON.parse(options.body);
        const data=JSON.parse(payload.contents[0].parts[0].text);
        hits.push(data);
        let text;
        if(data.text)text=data.text==='policy flagged'?'BLOCK':'ALLOW';
        else if(data.outcome)text=JSON.stringify(Object.fromEntries(['stadium','desi','analyst','gully','radio'].map(
            mode=>[mode,[[0,0],[1,0],[2,1],[3,2]]])));
        else text='["score_1"]';
        return Response.json({candidates:[{content:{parts:[{text}]}}]});
    });
    const db=await openDatabase(process.env.SOCIAL_DATABASE_URL,'memory://');
    const {server,wss,tick}=createApp(db,gemini('test-key','test-model'));
    server.listen(0,'127.0.0.1');await once(server,'listening');
    t.after(async()=>{for(const ws of wss.clients)ws.terminate();await new Promise(resolve=>server.close(resolve));await db.close()});
    const base='http://127.0.0.1:'+server.address().port+'/api/';
    let token;
    const post=(path,body,ip='203.0.113.9')=>fetch(base+path,{method:'POST',headers:{
        'Content-Type':'application/json','X-Forwarded-For':ip,...(token?{authorization:'Bearer '+token}:{})
    },body:JSON.stringify(body)});
    token=(await (await post('auth/signup',{name:'Fan',email:'guard@example.org',password:'test-example'})).json()).token;
    assert.ok(token);
    const draws=[['DOT',0],['FOUR',4],['SIX',6],['RUN',1],['WIDE',1],['NO_BALL',1],['RUN',2],['WICKET',0]];
    for(let i=0;i<30;i++){
        const [type,runs]=draws[i%draws.length];
        await tick({force:true,draw:()=>({type,runs})});
    }
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(hits.length,4);
    assert.ok(hits.every(data=>data.outcome));
    // Even repeated anonymous custom queries cannot spend the last two slots.
    const ask='matches/demo/ask', chat='matches/demo/chat';
    for(let i=0;i<3;i++)assert.equal((await post(ask,{question:'Summarize the scoring rate '+i},'203.0.113.70')).status,200);
    assert.equal(hits.length,4);
    assert.match((await (await post(ask,{question:'Score?'})).json()).answer,/India · Innings 1/);
    assert.equal((await post(chat,{text:'That delivery changed the game'})).status,200);
    assert.equal((await post(chat,{text:'policy flagged'})).status,422);
    assert.equal(hits.length,6);
    assert.equal((await post(chat,{text:'I have another arbitrary thought'})).status,503);
    assert.equal((await post(chat,{text:'Hello'})).status,200);
    assert.equal((await post(chat,{text:'you idiot'})).status,422);
    assert.equal(hits.length,6);
    // Varying the client-controlled prefix cannot evade the rightmost IP key.
    for(let i=0;i<8;i++)assert.equal((await post(i%2?'auth/login':'auth/signup',{},'198.51.100.'+i+', 203.0.113.20')).status,400);
    assert.equal((await post('auth/login',{},'198.51.100.99, 203.0.113.20')).status,429);
    assert.equal((await post('auth/login',{},'198.51.100.99, 203.0.113.21')).status,400);
    for(let i=0;i<40;i++)assert.equal((await post(ask,{},'198.51.100.'+i+', 203.0.113.42')).status,400);
    assert.equal((await post(ask,{question:'Score?'},'198.51.100.99, 203.0.113.42')).status,429);
    assert.equal((await post(ask,{question:'Score?'},'198.51.100.99, 203.0.113.43')).status,200);
});

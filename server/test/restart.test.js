import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../src/database.js';
import {createApp} from '../src/app.js';

test('restart retains fan session, messages, pending pick, points and stream position',{timeout:60000},async t=>{
    const dir=await mkdtemp(join(tmpdir(),'krikbuzz-restore-'));
    let app,db,url,token;
    async function start(){
        db=await openDatabase(process.env.RESTART_TEST_URL,dir);
        app=createApp(db);
        app.server.listen(0,'127.0.0.1');
        await once(app.server,'listening');
        url='http://127.0.0.1:'+app.server.address().port+'/api/';
    }
    async function stop(){
        await new Promise(resolve=>app.server.close(resolve));
        await db.close();
    }
    await start();
    t.after(async()=>{await stop();await rm(dir,{recursive:true,force:true})});
    const api=(path,body)=>fetch(url+path,{method:body?'POST':'GET',
        headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:body?JSON.stringify(body):undefined});
    const match='matches/demo/';
    const account={email:'restore@example.org',name:'Fan',password:'test-example'};
    token=(await (await api('auth/signup',account)).json()).token;
    const pick={innings:1,over:1,bucket:'0-5'};
    assert.equal((await api(match+'predictions',pick)).status,200);
    assert.equal((await api(match+'chat',{text:'Hello'})).status,200);
    const dot=()=>app.tick({force:true,draw:()=>({type:'DOT',runs:0})});
    await dot();
    await stop();
    await start();
    assert.equal((await api(match+'predictions',pick)).status,409);
    assert.equal((await (await api(match+'chat')).json()).messages[0].text,'Hello');
    assert.equal((await api(match+'chat',{text:'Good game!'})).status,200);
    for(let i=2;i<=6;i++)assert.equal((await dot()).seq,i);
    await stop();
    await start();
    assert.equal((await (await api(match+'leaderboard')).json()).leaderboard[0].points,10);
    assert.equal((await api('auth/login',account)).status,200);
    assert.deepEqual((await (await api(match+'balls?since=4')).json()).balls.map(b=>b.seq),[5,6]);
});

import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {openDatabase} from '../src/database.js';
import {createApp} from '../src/app.js';

test('roles, simultaneous picks, wide lock, live 10/3/0 settlement and expired sessions',
    {timeout:40000}, async t => {
    const db = await openDatabase(process.env.FAN_DATABASE_URL,'memory://');
    const {server,wss,tick} = createApp(db);
    t.after(async () => {
        for (const client of wss.clients) client.terminate();
        await new Promise(resolve => server.close(resolve));
        await db.close();
    });
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    const url = 'http://127.0.0.1:' + server.address().port;
    const match = 'matches/demo/';
    function post(path,body,token) {
        return fetch(url+'/api/'+path,{method:'POST',headers:{
            'content-type':'application/json',authorization:'Bearer '+(token??'')
        },body:JSON.stringify(body)});
    }
    const users = [];
    for (const name of ['One','Two','Three']) {
        const data = {name,email:name+'@example.org',password:'testing123',role:'admin'};
        const signup = await (await post('auth/signup',data)).json();
        assert.equal(signup.user.role,'fan');
        assert.ok(!signup.user.password_hash);
        users.push(signup);
    }
    const login = {email:'ONE@example.org',password:'testing123'};
    assert.equal((await post('auth/login',{...login,password:'incorrect'})).status,401);
    const {token,user} = await (await post('auth/login',login)).json();
    assert.equal(user.id,users[0].user.id);
    assert.equal((await post(match+'simulate',{},token)).status,403);
    assert.equal((await post(match+'simulate',{})).status,401);
    function pick(i,bucket,over=1) {
        return post(match+'predictions',{innings:1,over,bucket},users[i].token);
    }
    assert.equal((await pick(0,'bad')).status,400);
    const pair = await Promise.all([pick(0,'0-5'),pick(0,'0-5')]);
    assert.deepEqual(pair.map(r=>r.status).sort(),[200,409]);
    assert.equal((await pick(1,'6-10')).status,200);
    assert.equal((await pick(2,'11+')).status,200);
    const ws = new WebSocket(url.replace('http','ws')+'/ws?matchId=demo&since=0');
    const board = new Promise(resolve => ws.onmessage = e => {
        const message = JSON.parse(e.data);
        if (message.type==='leaderboard') resolve(message.leaderboard);
    });
    await once(ws,'open');
    const ball = (type,runs) => tick({force:true,draw:()=>({type,runs})});
    const wide = await ball('WIDE',1);
    assert.equal(wide.nextPrediction.over,2);
    assert.equal((await pick(1,'0-5')).status,409);
    assert.equal((await pick(1,'0-5',2)).status,200);
    for (let i=0;i<6;i++) await ball('DOT',0);
    const rows = await board;
    assert.deepEqual(rows.map(r=>r.points),[10,3,0]);
    const response = await fetch(url+'/api/'+match+'leaderboard');
    assert.deepEqual((await response.json()).leaderboard,rows);
    await db.query("UPDATE users SET role='admin' WHERE id=$1",[user.id]);
    assert.equal((await post(match+'simulate',{},token)).status,200);
    await db.query("UPDATE sessions SET expires_at=now()-interval '1 day'");
    assert.equal((await post(match+'simulate',{},token)).status,401);
});

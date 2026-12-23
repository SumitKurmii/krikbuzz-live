import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { openDatabase } from '../src/database.js';
import { createApp } from '../src/app.js';
import { readMatch, writeBall } from '../src/match.js';

const force = { force: true, draw: () => ({ type: 'RUN', runs: 1 }) };

test('persist, restart, resume, and publish while SQL replay is paused', {timeout:45000}, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'krikbuzz-'));
    // Only point TEST_DATABASE_URL at a fresh, disposable database.
    const open = () => openDatabase(process.env.TEST_DATABASE_URL, dir);
    let db = await open();
    t.after(async () => { await db.close(); await rm(dir, {recursive:true,force:true}); });
    const results = await Promise.all([writeBall(db), writeBall(db)]);
    assert.equal(results.filter(Boolean).length, 1);
    await writeBall(db, force);
    const before = await readMatch(db);
    await db.close();
    db = await open();
    assert.deepEqual((await readMatch(db)).state, before.state);
    assert.equal((await writeBall(db, force)).seq, 3);

    const paused = Promise.withResolvers();
    const resume = Promise.withResolvers();
    let block = false;
    const adapter = {
        transaction: fn => db.transaction(fn),
        async query(sql, args) {
            if (block && sql.startsWith('SELECT event FROM balls')) {
                block = false;
                paused.resolve();
                await resume.promise;
            }
            return db.query(sql, args);
        }
    };
    const {server,wss,tick} = createApp(adapter);
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    t.after(() => { for (const ws of wss.clients) ws.terminate(); server.close(); });
    const host = '127.0.0.1:' + server.address().port;
    const get = path => fetch('http://' + host + '/api/' + path);
    assert.equal(await (await get('health')).text(),'{"status":"ok"}');
    assert.equal((await (await get('matches')).json()).matches[0].lastSeq,3);
    const path = 'matches/demo/balls?since=';
    assert.equal((await get(path+'-1')).status,400);
    assert.equal((await get('matches/other/balls')).status,404);
    assert.deepEqual(await (await get(path+3)).json(),{balls:[]});

    block = true;
    const socket = new WebSocket('ws://' + host + '/ws?matchId=demo&since=1');
    const received = [];
    const done = Promise.withResolvers();
    socket.onmessage = e => {
        received.push(JSON.parse(e.data));
        if (received.length === 3) done.resolve();
    };
    await paused.promise;
    await tick(force);
    resume.resolve();
    await done.promise;
    const live = once(socket,'message');
    await tick(force);
    await live;
    socket.close();
    const history = await (await get(path+1)).json();
    assert.deepEqual(received.map(b=>b.seq),[2,3,4,5]);
    assert.deepEqual(received,history.balls);
    // Force a failure AFTER a new event is inserted. Both writes must roll back.
    const broken = {transaction: fn => db.transaction(tx => fn({
        query(sql,args) {
            if (sql.startsWith('UPDATE matches')) throw new Error('test rollback');
            return tx.query(sql,args);
        }
    }))};
    await assert.rejects(writeBall(broken,force),/test rollback/);
    assert.equal((await readMatch(db)).state.seq,5);
    assert.equal((await tick(force)).seq,6);
});

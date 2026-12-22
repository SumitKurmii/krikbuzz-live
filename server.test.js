import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { applyBall } from './score.js';

test('eight deliveries, six legal balls', () => {
  const start = Object.freeze({runs:0,wickets:0,legal:0});
  const extras = applyBall(start,'Wd');
  assert.equal(extras.legal,0);
  assert.equal(extras.runRate,'—');
  const result = [1,'Wd',4,0,'W','Nb',2,1].reduce(applyBall,start);
  assert.deepEqual(result,{runs:10,wickets:1,legal:6,overs:'1.0',runRate:'10.00'});
});

test('one server handles health, SPA and two live fans', {timeout:10000}, async t => {
  const child = spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0'}});
  t.after(() => child.kill());
  const [line] = await once(child.stdout,'data');
  const host = '127.0.0.1:' + line.toString().trim().split(' ').at(-1);
  const get = path => fetch('http://' + host + path);
  const health = await get('/api/health');
  assert.equal(health.status,200);
  assert.equal(await health.text(),'{"status":"ok"}');
  assert.equal((await get('/api/absent')).status,404);
  assert.equal((await get('/ws')).status,426);
  assert.match(await (await get('/match/demo')).text(), /id="root"/);
  const read = async path => {
    const ws = new WebSocket('ws://' + host + path);
    t.after(() => ws.close());
    const next = async () => JSON.parse((await once(ws,'message'))[0].data);
    const a = await next(), b = await next();
    assert.equal(a.type,'ball');
    assert.equal(b.seq,a.seq+1);
    return b;
  };
  const [a,b] = await Promise.all([read('/ws'),read('/ws?matchId=demo')]);
  assert.deepEqual(a,b);
});

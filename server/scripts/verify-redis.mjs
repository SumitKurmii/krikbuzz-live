// Real two-process integration check. Use ONLY a fresh disposable PostgreSQL
// database and local Redis service; this test starts a simulator and signs up.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import WebSocket from 'ws';

const database=process.env.REDIS_TEST_DATABASE_URL, redis=process.env.REDIS_TEST_URL;
if(!database||!redis) throw Error('Set REDIS_TEST_DATABASE_URL and REDIS_TEST_URL to disposable test services');
const channel='krikbuzz:verification:'+randomUUID();
const children=[], sockets=[];
const wait=(fn,ms=45000)=>new Promise((resolve,reject)=>{
    const start=Date.now();
    const timer=setInterval(()=>{
        try {const value=fn();if(value){clearInterval(timer);resolve(value);}}
        catch(err){clearInterval(timer);reject(err)}
        if(Date.now()-start>ms){clearInterval(timer);reject(Error('Verification timed out'));}
    },25);
});
async function start(clock){
    const child=spawn(process.execPath,[new URL('../server.js',import.meta.url).pathname],{
        env:{...process.env,DATABASE_URL:database,REDIS_URL:redis,REDIS_CHANNEL:channel,
            PORT:'0',HOST:'127.0.0.1',SIMULATOR_ENABLED:String(clock),GEMINI_API_KEY:''},
        stdio:['ignore','pipe','pipe']});
    children.push(child);
    let logs='';
    child.stdout.on('data',b=>logs+=b);
    child.stderr.on('data',b=>logs+=b);
    const port=await wait(()=>{
        if(child.exitCode!==null)throw Error('Gateway exited: '+logs);
        return /Krikbuzz listening on port (\d+)/.exec(logs)?.[1];
    },20000);
    const url='http://127.0.0.1:'+port;
    assert.deepEqual(await(await fetch(url+'/api/health')).json(),{status:'ok'});
    return url;
}
async function connect(url,since){
    const ws=new WebSocket(url.replace('http','ws')+'/ws?matchId=demo&since='+since);
    sockets.push(ws);
    const data=[],messages=[];
    ws.on('message',raw=>{
        const event=JSON.parse(raw.toString());
        if(event.type==='ball')data.push({event,received:Date.now()});else messages.push(event);
    });
    await once(ws,'open');
    return {ws,data,messages};
}
async function json(url,path,body,token){
    const res=await fetch(url+'/api/'+path,{method:body?'POST':'GET',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined});
    assert.ok(res.ok,`${path} failed: ${res.status}`);
    return res.json();
}
try{
    const primary=await start(true),secondary=await start(false);
    const initial=(await json(primary,'matches')).matches[0].lastSeq;
    const clients=await Promise.all(Array.from({length:50},(_,i)=>connect(i<25?primary:secondary,initial)));
    const begin=(await json(primary,'matches')).matches[0].lastSeq;
    const end=begin+6;
    await wait(()=>clients.every(c=>c.data.some(x=>x.event.seq===end)));
    let delivered=0,maxMs=0;
    for(const c of clients){
        const sample=c.data.filter(x=>x.event.seq>begin&&x.event.seq<=end);
        assert.deepEqual(sample.map(x=>x.event.seq),Array.from({length:6},(_,i)=>begin+i+1));
        delivered+=sample.length;
        maxMs=Math.max(maxMs,...sample.map(x=>x.received-x.event.createdAtMs));
    }
    assert.ok(maxMs<1000,`Local post-commit fan-out latency ${maxMs}ms exceeded 1s`);
    // A committed fan chat from the primary must appear on the second gateway.
    const account=await json(primary,'auth/signup',{name:'Verification fan',email:'verify-'+randomUUID()+'@example.org',password:'disposable-test-password'});
    const posted=await json(primary,'matches/demo/chat',{text:'Great shot!'},account.token);
    await wait(()=>clients.every(c=>c.messages.some(m=>m.type==='chat'&&m.message.id===posted.id)),10000);
    clients.at(-1).ws.close();
    // Move a reconnecting client to the opposite instance. SQL is authoritative.
    const reconnect=await connect(primary,end-3);
    await wait(()=>reconnect.data.length>=3,10000);
    assert.deepEqual(reconnect.data.slice(0,3).map(x=>x.event.seq),[end-2,end-1,end]);
    console.log(JSON.stringify({instances:2,simulators:1,clients:50,deliveries:delivered,sequences:[begin+1,end],localMaxLatencyMs:maxMs,chatCrossGateway:true,replayAcrossGateways:true}));
} finally {
    for(const ws of sockets)ws.terminate();
    for(const child of children)child.kill('SIGTERM');
    await Promise.all(children.map(c=>c.exitCode!==null?Promise.resolve():once(c,'exit')));
}

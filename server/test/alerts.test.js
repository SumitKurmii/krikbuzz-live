import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {generateVAPIDKeys,generateRequestDetails} from 'web-push';
import {createApp} from '../src/app.js';
import {openDatabase} from '../src/database.js';
import {validSubscription} from '../src/alerts.js';

test('push subscriptions require login and a permitted provider, then stop on demand', {timeout:40000}, async t=>{
    const db=await openDatabase(undefined,'memory://');
    const delivery=Promise.withResolvers();
    const {server,tick}=createApp(db,null,async (sub,payload,options)=>{
        delivery.resolve({sub,payload,options});
    });
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    t.after(async()=>{await new Promise(resolve=>server.close(resolve));await db.close()});
    const root='http://127.0.0.1:'+server.address().port+'/api/';
    let token;
    const request=(path,body)=>fetch(root+path,{method:body?'POST':'GET',
        headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify(body)});
    const path='matches/demo/alerts';
    assert.equal((await request(path)).status,401);
    token=(await (await request('auth/signup',{email:'fan@example.org',name:'fan',password:'testaccount'})).json()).token;
    const identity=await (await request(path)).json();
    assert.deepEqual(Object.keys(identity),['publicKey']);
    const keys={auth:Buffer.alloc(16,1).toString('base64url'),p256dh:generateVAPIDKeys().publicKey};
    assert.equal(validSubscription({keys,endpoint:'https://example.org/fake'}),false);
    assert.equal((await request(path,{keys,endpoint:'https://example.org/fake'})).status,400);
    const endpoint='https://fcm.googleapis.com/fcm/send/demo';
    assert.equal((await request(path,{keys,endpoint})).status,200);
    await tick({force:true,draw:()=>({type:'WICKET',runs:0})});
    const {payload,sub,options}=await delivery.promise;
    assert.equal(options.vapidDetails.publicKey,identity.publicKey);
    assert.equal(JSON.parse(payload).seq,1);
    assert.ok(generateRequestDetails(sub,payload,options).body.length>0);
    assert.equal((await request(path,{disable:true})).status,200);
    assert.equal((await db.query('SELECT * FROM wicket_alerts')).rows.length,0);
});

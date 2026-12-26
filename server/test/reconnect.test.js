import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {openDatabase} from '../src/database.js';
import {createApp} from '../src/app.js';
import {newMatch,delivery} from '../src/engine/scoring.js';
import {restoreBuffer,snapshotBuffer,applyReplay,caughtUp,WINDOW} from '../web/replayBuffer.js';

test('long-return snapshot displays newest score while real websocket replays every unseen sequence',{timeout:45000},async t=>{
    const db=await openDatabase(undefined,'memory://');
    t.after(()=>db.close());
    let state=newMatch();
    const events=[];
    // Several thousand deliveries of exact simulator history, spanning many games.
    for(let i=0;i<3000;i++){
        const event=delivery(state,{type:'DOT',runs:0},i);
        events.push(event);state=event.score;
    }
    await db.query(`INSERT INTO balls(match_id,seq,game_id,innings,over_no,event)
        SELECT 'demo',x.seq,x."gameId",x.innings,x.over,x.event
        FROM jsonb_to_recordset($1::jsonb) AS x(seq int,"gameId" int,innings int,over int,event jsonb)`,
        [JSON.stringify(events.map(e=>({seq:e.seq,gameId:e.gameId,innings:e.innings,over:e.over,event:e})))]);
    await db.query("UPDATE matches SET state=$1 WHERE id='demo'",[JSON.stringify(state)]);
    const {server,wss,tick}=createApp(db);
    server.listen(0,'127.0.0.1');await once(server,'listening');
    t.after(async()=>{for(const ws of wss.clients)ws.terminate();wss.close();await new Promise(resolve=>server.close(resolve))});
    const host='127.0.0.1:'+server.address().port;
    const base='http://'+host+'/api/matches';
    const buffer=restoreBuffer(null,events.slice(0,12));
    const {matches:[{lastSeq}]}=await (await fetch(base)).json();
    const {balls:recent}=await (await fetch(base+'/demo/balls?since='+Math.max(0,lastSeq-WINDOW))).json();
    snapshotBuffer(buffer,recent);
    assert.equal(buffer.log.at(-1).seq,3000);
    assert.equal(buffer.cursor,12);
    assert.equal(buffer.log.length,WINDOW);
    assert.equal(caughtUp(buffer,lastSeq),false);
    async function receiveUntil(end,start){
        const ws=new WebSocket('ws://'+host+'/ws?matchId=demo&since='+buffer.cursor);
        return new Promise((resolve,reject)=>{
            ws.onerror=()=>reject(new Error('socket errored'));
            let expected=start;
            ws.onmessage=({data})=>{
                try{
                    const ball=JSON.parse(data);
                    if(ball.type!=='ball')return;
                    assert.equal(ball.seq,expected++);
                    const result=applyReplay(buffer,ball);
                    assert.equal(result,ball.seq<=lastSeq?'replayed':'display');
                    assert.equal(buffer.log.length,WINDOW);
                    assert.ok(buffer.log.at(-1).seq>=lastSeq);
                    if(ball.seq===end){ws.close();resolve();}
                }catch(err){ws.close();reject(err)}
            };
        });
    }
    await receiveUntil(500,13);
    assert.equal(buffer.cursor,500);
    const restored=restoreBuffer(JSON.parse(JSON.stringify({balls:buffer.log,cursor:buffer.cursor})));
    assert.equal(restored.cursor,500);
    assert.equal(restored.log.at(-1).seq,3000);
    assert.equal(applyReplay(buffer,events[499]),'duplicate');
    assert.equal(applyReplay(buffer,events[501]),'gap');
    assert.equal(buffer.cursor,500);
    // Publish a new committed ball while resuming: it follows history in order.
    const done=receiveUntil(3001,501);
    await tick({force:true,draw:()=>({type:'DOT',runs:0})});
    await done;
    assert.equal(buffer.cursor,3001);
    assert.equal(buffer.log.at(-1).seq,3001);
    assert.equal(caughtUp(buffer,lastSeq),true);
});

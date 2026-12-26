import {test} from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {openDatabase} from '../src/database.js';
import {createApp} from '../src/app.js';
import {newMatch,delivery} from '../src/engine/scoring.js';
import {mergeGameBalls,inningsScorecards} from '../web/stats.js';

test('game archives expose complete two-innings histories, not just the latest 150 balls',{timeout:45000},async t=>{
    const db=await openDatabase(undefined,'memory://');
    t.after(()=>db.close());
    const events=[];
    let state=newMatch();
    const add=(type,runs)=>{
        const event=delivery(state,{type,runs},100);
        state=event.score;
        events.push(event);
    };
    // A legitimately long game: wide balls do not consume legal balls.
    for(let innings=1;innings<=2;innings++){
        for(let j=0;j<80;j++)add('WIDE',1);
        for(let j=0;j<10;j++)add('WICKET',0);
    }
    for(let game=2;game<=5;game++)for(let i=0;i<20;i++)add('WICKET',0);
    add('RUN',2);
    await db.query(`INSERT INTO balls(match_id,seq,game_id,innings,over_no,event)
        SELECT 'demo',x.seq,x."gameId",x.innings,x.over,to_jsonb(x.event)
        FROM jsonb_to_recordset($1::jsonb) AS x(seq int,"gameId" int,innings int,over int,event jsonb)`,
        [JSON.stringify(events.map(e=>({...e,event:e})))]);
    await db.query("UPDATE matches SET state=$1 WHERE id='demo'",[JSON.stringify(state)]);
    const {server,wss}=createApp(db);
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    t.after(async()=>{wss.close();await new Promise(resolve=>server.close(resolve))});
    const get=path=>fetch('http://127.0.0.1:'+server.address().port+'/api/matches/demo/'+path);
    const {games}=await (await get('games')).json();
    assert.deepEqual(games.map(g=>g.gameId),[6,5,4,3,2]);
    assert.equal(games[0].archived,false);
    assert.ok(games.slice(1).every(g=>g.archived&&g.score.result));
    const first=await (await get('games/1/balls')).json();
    assert.deepEqual(first.balls,events.slice(0,180));
    const card=inningsScorecards(first.balls);
    assert.equal(card.length,2);
    for(const {score,card:detail,balls} of card){
        assert.equal(balls.length,90);
        assert.equal(score.runs,80);
        assert.equal(score.wickets,10);
        assert.equal(detail.bowl.reduce((n,b)=>n+b.runs,0),80);
        assert.equal(detail.bat.reduce((n,b)=>n+b.runs,0)+score.extras,score.runs);
    }
    assert.deepEqual(mergeGameBalls(1,first.balls,events.slice(50,150),events.slice(170)),first.balls);
    const live=await (await get('games/6/balls')).json();
    assert.deepEqual(live.balls,events.slice(-1));
    assert.equal(inningsScorecards(live.balls)[1].card,null);
    assert.equal((await get('games/7/balls')).status,404);
    assert.equal((await get('games/abc/balls')).status,400);
});

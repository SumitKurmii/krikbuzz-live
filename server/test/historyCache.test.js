import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newMatch,delivery} from '../src/engine/scoring.js';
import {scorecard,mergeGameBalls} from '../web/stats.js';
import {historySnapshot,restoreHistory} from '../web/historyCache.js';

test('offline scorecard restores the full saved game and rejects stale or gapped histories',()=>{
    let state=newMatch(7,75),balls=[];
    for(const [type,runs] of [['FOUR',4],['WIDE',1],['NO_BALL',1],['DOT',0],['SIX',6],['RUN',1]]){
        const event=delivery(state,{type,runs},1);state=event.score;balls.push(event);
    }
    const saved=historySnapshot(7,balls,1000);
    assert.ok(saved);assert.equal(saved.savedAt,1000);
    const restored=restoreHistory(JSON.parse(JSON.stringify(saved)),7);
    assert.deepEqual(scorecard(restored.balls),scorecard(balls));
    assert.deepEqual(mergeGameBalls(7,restored.balls,balls.slice(-2)),balls);
    assert.equal(restoreHistory(saved,8),null);
    assert.equal(historySnapshot(7,balls.filter((_,i)=>i!==2)),null);
    assert.equal(historySnapshot(7,balls.slice(3)),null);
    assert.equal(restoreHistory({...saved,balls:[]},7),null);
});

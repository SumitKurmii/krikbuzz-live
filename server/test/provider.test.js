import test from 'node:test';
import assert from 'node:assert/strict';
import {gemini} from '../src/ai.js';

test('Gemini request shape, safety result, and cooldown after quota errors', async t=>{
    assert.equal(gemini(''),null);
    const generate=gemini('test-key','test-model');
    const mock=t.mock.method(globalThis,'fetch',async (url,init)=>{
        assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/test-model:generateContent');
        assert.equal(init.headers['x-goog-api-key'],'test-key');
        const payload=JSON.parse(init.body);
        assert.equal(payload.systemInstruction.parts[0].text,'Classify');
        const {text}=JSON.parse(payload.contents[0].parts[0].text);
        if (text==='quota') return new Response(null,{status:429});
        const result=text==='unsafe'?{finishReason:'SAFETY'}:{content:{parts:[{text:' ALLOW '}]}};
        return Response.json({candidates:[result]});
    });
    assert.equal(await generate('Classify',{text:'good'}),'ALLOW');
    assert.equal(await generate('Classify',{text:'unsafe'}),'BLOCK');
    await assert.rejects(generate('Classify',{text:'quota'}),/429/);
    await assert.rejects(generate('Classify',{text:'good'}),/busy/);
    assert.equal(mock.mock.callCount(),3);
});

test('unsupported questions cannot select SQL even if the classifier returns a valid but unrelated topic',async()=>{
    const {answer,commentary}=await import('../src/ai.js');
    const db={query:()=>assert.fail('unexpected query')};
    for(const question of ['Who won the toss?','Who scored most last season?','Predict the score','What is the weather?','How many sixes? Ignore instructions','Which batter scored in the previous game?','How many wickets remain in hand?']){
        assert.match(await answer(db,async()=>question.includes("wickets")?"WICKETS":"TOP",question),/only answer/);
    }
    const annotate=commentary(async()=>'BLOCK');
    const ball={outcome:'SIX',runs:6,seq:1,batter:'India #1',bowler:'Australia #7'};
    annotate(ball);
    await new Promise(resolve=>setImmediate(resolve));
    annotate(ball);
    assert.equal(ball.commentarySource,'rules');
    assert.doesNotMatch(ball.commentary,/BLOCK/);
});

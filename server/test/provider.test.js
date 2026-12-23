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

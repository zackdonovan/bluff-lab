import test from 'node:test';import assert from 'node:assert/strict';
import {reconstruct} from '../dist/replay.js';import {decisionRequest} from '../dist/decision-request.js';import {analyzeDecision} from '../dist/decision-analysis.mjs';
test('validated replay feeds deterministic model-conditional comparison without altering frames',async()=>{
 const replay=reconstruct({schema:2,game:'dice',seed:123,startingPlayer:0,actions:[{player:0,action:{type:'bid',quantity:1,face:1}}]});
 const original=structuredClone(replay),view=replay.frames[0].view;
 const request=decisionRequest(view,replay.frames[1].event.action,{type:'bid',quantity:1,face:6},'aggressive');
 const a=await analyzeDecision(request),b=await analyzeDecision(request);assert.deepEqual(a,b);assert.deepEqual(replay,original);assert.equal(a.samples,400);assert.equal(a.results.length,3);assert.equal(a.pairedOutcomes.length,400);assert.equal(a.results[0].action.face,1);assert.ok(a.assumptions.some(x=>x.includes('not match win')));
});

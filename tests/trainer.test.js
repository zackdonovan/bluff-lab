import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {simulateMatch,trainLocal,evaluateLocal,validatePolicy} from '../dist/trainer.mjs';
const model=JSON.parse(readFileSync(new URL('../dist/policy.json',import.meta.url)));
test('local simulation deterministic and self-play paired',()=>{assert.deepEqual(simulateMatch({seed:11,model}),simulateMatch({seed:11,model}));let wins=0;for(let focal=0;focal<2;focal++)for(let starter=0;starter<2;starter++)wins+=simulateMatch({seed:22,focal,starter,model,opponent:model}).win;assert.equal(wins,2);});
test('reject invalid models',()=>{assert.throws(()=>validatePolicy({...model,weights:[Infinity]}));assert.throws(()=>validatePolicy({...model,rules:{}}));});
test('training really changes weights, remains reproducible',async()=>{const config={episodes:40,seed:73,initialPolicy:model};const a=await trainLocal(config),b=await trainLocal(config);assert.deepEqual(a.model,b.model);assert.notDeepEqual(a.model.weights,model.weights);assert.equal(a.completed,40);validatePolicy(a.model);});
test('cancel never returns partially trained publishable model',async()=>{const r=await trainLocal({episodes:100,seed:1,initialPolicy:model,shouldCancel:()=>true});assert.equal(r.cancelled,true);assert.equal(r.model,null);});
test('held-out evaluation includes full records and no iid interval claim',async()=>{const r=await evaluateLocal({model,games:8,opponents:['balanced']});assert.equal(r.results[0].records.length,8);assert.equal(r.results[0].seedClusters,2);});
test('evaluation rejects recorded training-seed overlap',async()=>{const r=await trainLocal({episodes:40,seed:500,initialPolicy:model});await assert.rejects(()=>evaluateLocal({model:r.model,seed:500,games:8}),/overlaps/);});
test('reject oversized metadata rather than looping over untrusted imports',()=>{assert.throws(()=>validatePolicy({...model,training:{episodes:1e15,seed:0}}),/metadata/);});
test('cancellation during work discards candidate',async()=>{let stop=false;const result=await trainLocal({episodes:200,seed:55,initialPolicy:model,onProgress:()=>{stop=true;},shouldCancel:()=>stop});assert.equal(result.cancelled,true);assert.equal(result.model,null);});
test('validation seeds are excluded from explicit evaluation',async()=>{const r=await trainLocal({episodes:40,seed:1234,initialPolicy:model});await assert.rejects(()=>evaluateLocal({model:r.model,games:8,seed:r.validation.seed}),/validation/);});
test('boundary/low-count uncertainty is not reported as certainty',async()=>{const r=await evaluateLocal({model,games:8,opponents:['balanced']});assert.equal(r.results[0].approximateCluster95,null);assert.match(r.results[0].intervalNote,/fewer than/);});

test('legacy ensemble and model opponents exclude inherited validation deals',async()=>{
 const ensemble=JSON.parse(readFileSync(new URL('../dist/policy-v2.json',import.meta.url)));
 for(const seed of [1600000100,1600000200,1600000300]){
  await assert.rejects(()=>evaluateLocal({model:ensemble,seed:seed+19,games:4}),/validation/);
  await assert.rejects(()=>evaluateLocal({model,seed,games:4,opponents:[ensemble]}),/validation/);
 }
});
test('warm starts record ancestor validation ranges for subsequent evaluation',async()=>{
 const first=await trainLocal({episodes:40,seed:101,initialPolicy:model});
 const second=await trainLocal({episodes:40,seed:102,initialPolicy:first.model});
 assert.deepEqual(second.model.validationLineage,[{seed:first.validation.seed,gamesPerOpponent:80}]);
 await assert.rejects(()=>evaluateLocal({model:second.model,seed:first.validation.seed,games:4}),/validation/);
});

test('warm-start regression screens use unused deal blocks when seed bands collide', async () => {
 const first=await trainLocal({episodes:40,seed:101,initialPolicy:model});
 const second=await trainLocal({episodes:40,seed:1_000_101,initialPolicy:first.model});
 assert.equal(second.validation.seed,first.validation.seed+20);
 for(const seed of [first.validation.seed,second.validation.seed]){
  await assert.rejects(()=>evaluateLocal({model:second.model,seed,games:4}),/validation/);
 }
});

test('warm starts cannot train on an inherited evaluation deal later in the training sequence',async()=>{
 const ensemble=JSON.parse(readFileSync(new URL('../dist/policy-v2.json',import.meta.url)));
 const seed=(1600000100-Math.imul(23,2654435761))>>>0;
 await assert.rejects(()=>trainLocal({episodes:40,seed,initialPolicy:ensemble}),/inherited validation/);
});

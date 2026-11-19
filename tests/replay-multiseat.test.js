import test from 'node:test';
import assert from 'node:assert/strict';
import {reconstruct,eventLabel} from '../dist/replay.js';
import {createGame,observation,step} from '../dist/coup.js';
import {robustAction} from '../dist/coup-robust.mjs';
import {rng} from '../dist/engine.js';
test('2–6 seat complete Coup replays reconstruct every observation without future information',()=>{
 for(let count=2;count<=6;count++)for(let seed=1;seed<=10;seed++){
  const players=Array.from({length:count},(_,i)=>i?`agent ${i}`:'you'),startingPlayer=seed%count,random=rng(seed+100);
  let state=createGame({players,seed,startingPlayer});const actions=[],expected=[observation(state,0)];
  while(state.phase!=='finished'&&actions.length<2000){const player=state.activePlayer,action=robustAction(observation(state,player),['balanced','aggressive','cautious'][player%3],random);actions.push({player,action});state=step(state,player,action);expected.push(observation(state,0));}
  assert.equal(state.phase,'finished',`seed ${seed}, seats ${count}`);
  const replay=reconstruct({schema:2,game:'coup',players,startingPlayer,seed,actions});assert.equal(replay.finished,true);assert.deepEqual(replay.players,players);
  replay.frames.forEach(({view},i)=>{assert.deepEqual(view,{...expected[i],log:expected[i].log.slice(-20)});for(const p of view.players.slice(1))p.cards.forEach((role,index)=>{if(!p.cardRevealed[index])assert.equal(role,null);});assert.equal(view.deck,undefined);assert.equal(view.rng,undefined);});
 }
});
test('Coup replay validates configuration, targets and turn actor against actual seat count',()=>{
 const base={schema:2,game:'coup',players:['you','b','c'],seed:1,startingPlayer:2,actions:[]};
 assert.equal(reconstruct(base).frames[0].view.activePlayer,2);
 for(const fields of [{players:[]},{players:['you']},{players:Array(7).fill('x')},{players:['you','']},{players:['you','a'.repeat(49)]},{players:['you','line\nbreak']},{players:['you',1]},{startingPlayer:3},{actions:[{player:3,action:{type:'income'}}]},{actions:[{player:2,action:{type:'steal',target:3}}]},{actions:[{player:2,action:{type:'steal',target:2}}]},{actions:[{player:2,action:{type:'steal',target:-1}}]}])assert.throws(()=>reconstruct({...base,...fields}));
 const valid=reconstruct({...base,actions:[{player:2,action:{type:'steal',target:0}}]});assert.equal(valid.eventCount,1);
 assert.throws(()=>reconstruct({...base,game:'dice'}));
});
test('replay labels distinguish multi-seat actors and targets without interpreting names as markup',()=>{
 const names=['you','a','<b>'];assert.equal(eventLabel({player:2,action:{type:'steal',target:1}},names),'<b> steal → a');assert.equal(eventLabel({player:1,action:{type:'coup',target:0}},names),'a coup → you');assert.equal(eventLabel({player:5,action:{type:'income'}}),'seat 6 income');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,observation,step,legalActions} from '../dist/coup.js';
import {robustAction} from '../dist/coup-robust.mjs';
import {rng} from '../dist/engine.js';

test('mixed-persona 2–6 seat tables finish without hidden observations or illegal targets',()=>{
 let games=0,maxSteps=0;
 for(let count=2;count<=6;count++)for(let seed=1;seed<=60;seed++){
  const random=rng(seed*719),styles=['balanced','aggressive','cautious'];
  let state=createGame({players:Array.from({length:count},(_,i)=>`seat ${i+1}`),seed,startingPlayer:seed%count}),steps=0;
  while(state.phase!=='finished'&&steps<2000){
   const p=state.activePlayer,o=observation(state,p);
   for(const other of o.players)if(other.id!==p)other.cards.forEach((card,i)=>assert.equal(card,other.cardRevealed[i]?state.players[other.id].cards[i].role:null));
   const action=robustAction(o,styles[p%3],random);
   assert.ok(legalActions(state,p).some(a=>JSON.stringify(a)===JSON.stringify(action)));
   if(action.target!==undefined){assert.notEqual(action.target,p);assert.ok(o.players[action.target].influence>0);}
   state=step(state,p,action);steps++;
   assert.equal(state.players.reduce((n,p)=>n+p.cards.length,0)+state.deck.length+(state.exchangeCards?.length??0),15+(state.exchangeCards?state.players[state.activePlayer].cards.filter(c=>!c.revealed).length:0));
  }
  assert.equal(state.phase,'finished',`${count} seats seed ${seed} capped`);assert.equal(state.players.filter(p=>p.cards.some(c=>!c.revealed)).length,1);
  maxSteps=Math.max(maxSteps,steps);games++;
 }
 console.log(`mixed table regression: ${games} completed matches; maximum ${maxSteps} transitions`);
});

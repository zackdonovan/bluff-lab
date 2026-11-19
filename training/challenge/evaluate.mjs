import {readFileSync,writeFileSync} from 'node:fs';
import {createGame,observation,step} from '../../dist/coup.js';
import {rng} from '../../dist/engine.js';
import {neuralCoupAction} from '../../dist/coup-policy.mjs';
import {claimInfo} from '../../dist/coup-belief.mjs';
import {learnedAction,challengeWindow,advantage} from './policy.mjs';
import {base,opposing} from './common.mjs';
const plan=JSON.parse(readFileSync('training/challenge/plan.json')),head=JSON.parse(readFileSync('training/challenge/model.json'));
function run(seed,focal,starter,kind,variant){
 let s=createGame({seed,startingPlayer:starter}),n=0;const r=[rng(seed^391733),rng(seed^123391)],events=[];
 while(s.phase!=='finished'&&n++<plan.maximumTransitions){
  const p=s.activePlayer,o=observation(s,p);let a;
  if(p!==focal)a=opposing(o,kind,r[p]);
  else {
   a=variant==='learned'?learnedAction(o,base,head):neuralCoupAction(o,base);
   if(challengeWindow(o)){
    const info=claimInfo(o),truth=s.players[info.claimant].cards.some(c=>!c.revealed&&c.role===info.role);
    events.push({phase:o.phase,truth,challenge:a.type==='challenge',oldChallenge:neuralCoupAction(o,base).type==='challenge',newChallenge:learnedAction(o,base,head).type==='challenge',predictedAdvantage:advantage(o,head)});
   }
  }
  s=step(s,p,a);
 }
 return {seed,focal,starter,finished:s.phase==='finished',win:s.winner===focal,steps:n,events};
}
const rows=[];
for(const kind of plan.testOpponents){
 for(const variant of ['original','learned']){
  const records=[];for(let i=0;i<plan.testSeedsPerOpponent*4;i++)records.push(run(plan.testSeedStart+Math.floor(i/4),i%2,Math.floor(i/2)%2,kind,variant));
  const events=records.flatMap(x=>x.events),calls=events.filter(x=>x.challenge);
  const row={opponent:kind,variant,wins:records.filter(x=>x.finished&&x.win).length,unresolved:records.filter(x=>!x.finished).length,challengeRate:calls.length/events.length,challengePrecision:calls.length?calls.filter(x=>!x.truth).length/calls.length:null,records};
  rows.push(row);console.log(kind,variant,row.wins,row.unresolved,row.challengeRate,row.challengePrecision);
  writeFileSync('training/challenge/test.json',JSON.stringify({plan,rows}));
 }
}

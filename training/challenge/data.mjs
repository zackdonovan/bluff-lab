import {readFileSync,writeFileSync} from 'node:fs';
import {createGame,observation,step} from '../../dist/coup.js';
import {rng} from '../../dist/engine.js';
import {neuralCoupAction} from '../../dist/coup-policy.mjs';
import {claimInfo} from '../../dist/coup-belief.mjs';
import {features,challengeWindow} from './policy.mjs';
import {base,opposing} from './common.mjs';
const plan=JSON.parse(readFileSync('training/challenge/plan.json'));
function rollout(state,focal,type,kind,seed){
 let s=step(state,focal,{type}),n=0;const r=[rng(seed^391733),rng(seed^123391)];
 while(s.phase!=='finished'&&n++<plan.maximumTransitions){const p=s.activePlayer,o=observation(s,p);s=step(s,p,p===focal?neuralCoupAction(o,base):opposing(o,kind,r[p]));}
 return {finished:s.phase==='finished',win:s.winner===focal};
}
for(const split of ['train','validation']){
 const records=[];let censored=0,branchCensored=0;
 for(let i=0;i<plan[split+'Games'];i++){
  const seed=plan[split+'SeedStart']+i,focal=i%2,starter=Math.floor(i/2)%2,kind=plan.trainingOpponents[Math.floor(i/4)%6],r=[rng(seed^19281),rng(seed^29981)];
  let s=createGame({seed,startingPlayer:starter}),n=0;const cases=[];
  while(s.phase!=='finished'&&n++<plan.maximumTransitions){
   const p=s.activePlayer,o=observation(s,p);
   if(p===focal&&challengeWindow(o)){
    const info=claimInfo(o),truth=s.players[info.claimant].cards.some(c=>!c.revealed&&c.role===info.role);
    cases.push({state:s,o,truth,n});
   }
   // Explore both challenge decisions in source trajectories, independent of truth.
   const a=p===focal?(challengeWindow(o)?o.legalActions[Math.floor(r[p]()*o.legalActions.length)]:neuralCoupAction(o,base)):opposing(o,kind,r[p]);
   s=step(s,p,a);
  }
  censored+=s.phase!=='finished';
  // Uniform reservoir over the game's challenge opportunities, not early-window only.
  const pick=rng(seed^7229);for(let j=cases.length-1;j>0;j--){const k=Math.floor(pick()*(j+1));[cases[j],cases[k]]=[cases[k],cases[j]];}
  for(const c of cases.slice(0,plan.maxCasesPerGame)){
   const pairs=[];for(let j=0;j<plan.rolloutsPerAction;j++){const rs=seed^Math.imul(c.n,91813)^Math.imul(j+1,1299721);pairs.push({challenge:rollout(c.state,focal,'challenge',kind,rs),pass:rollout(c.state,focal,'pass',kind,rs)});}
   const valid=pairs.every(p=>p.challenge.finished&&p.pass.finished);branchCensored+=!valid;
   records.push({seed,kind,phase:c.o.phase,truth:c.truth,x:features(c.o),pairs,valid,target:valid?pairs.reduce((s,p)=>s+Number(p.challenge.win)-Number(p.pass.win),0)/pairs.length:null});
  }
  if(i%100===0)console.log(split,i,records.length);
 }
 writeFileSync('training/challenge/'+split+'.json',JSON.stringify({plan,censored,branchCensored,records}));
}

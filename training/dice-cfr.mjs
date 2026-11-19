/** Chance-sampled tabular CFR, one fair die/player, one round, no wilds.
 * Exact best response groups unseen opponent hands before maximizing.
 * Not the full five-dice elimination game.
 */
import {rng} from '../dist/engine.js';
export class MiniDice {
 constructor(faces=6){if(!Number.isInteger(faces)||faces<1||faces>6)throw Error('faces 1–6');this.faces=faces;this.bids=2*faces;this.states=1<<this.bids;this.width=this.bids+1;this.regrets=new Float64Array(faces*this.states*this.width);this.sums=new Float64Array(this.regrets.length);this.iterations=0;}
 last(mask){return mask===0?-1:31-Math.clz32(mask);}
 player(mask){let n=0;for(let x=mask;x;x&=x-1)n++;return n%2;}
 actions(mask){const a=[];for(let x=this.last(mask)+1;x<this.bids;x++)a.push(x);if(mask)a.push(this.bids);return a;}
 index(die,mask){return ((die-1)*this.states+mask)*this.width;}
 strategy(die,mask,average=false){const a=this.actions(mask),base=this.index(die,mask),source=average?this.sums:this.regrets;const values=a.map(x=>Math.max(0,source[base+x])),total=values.reduce((s,v)=>s+v,0);return values.map(v=>total?v/total:1/a.length);}
 payoff(mask,d0,d1){const last=this.last(mask),quantity=Math.floor(last/this.faces)+1,face=last%this.faces+1,truth=(+(d0===face)+ +(d1===face))>=quantity,caller=this.player(mask),winner=truth?1-caller:caller;return winner===0?1:-1;}
 traverse(mask,d0,d1,r0=1,r1=1){const player=this.player(mask),die=player?d1:d0,a=this.actions(mask),strategy=this.strategy(die,mask),base=this.index(die,mask),values=[];let value=0;
  for(let i=0;i<a.length;i++){const action=a[i];const v=action===this.bids?this.payoff(mask,d0,d1):this.traverse(mask|(1<<action),d0,d1,player?r0:r0*strategy[i],player?r1*strategy[i]:r1);values.push(v);value+=strategy[i]*v;}
  for(let i=0;i<a.length;i++){this.regrets[base+a[i]]+=(player?-1:1)*(values[i]-value)*(player?r0:r1);this.sums[base+a[i]]+=(player?r1:r0)*strategy[i];}return value;
 }
 train(iterations=1000,seed=123){const random=rng(seed);for(let i=0;i<iterations;i++){const d0=1+Math.floor(random()*this.faces),d1=1+Math.floor(random()*this.faces);this.traverse(0,d0,d1);}this.iterations+=iterations;return this;}
 // Opponent-die weights are unnormalized reach probabilities. At own information
 // sets choose ONE common action after summing hidden-hand values, never one per die.
 response(player,ownDie,mask,weights,best=true){const turn=this.player(mask),a=this.actions(mask),values=[];
  for(let i=0;i<a.length;i++){const action=a[i];let nextWeights=weights;
   if(turn!==player)nextWeights=weights.map((w,j)=>w*this.strategy(j+1,mask,true)[i]);
   let value;
   if(action===this.bids)value=nextWeights.reduce((s,w,j)=>s+w*(player?-1:1)*this.payoff(mask,player?j+1:ownDie,player?ownDie:j+1),0);
   else value=this.response(player,ownDie,mask|(1<<action),nextWeights,best);
   values.push(value);
  }
  if(turn!==player)return values.reduce((s,v)=>s+v,0);
  if(best)return Math.max(...values);
  const strategy=this.strategy(ownDie,mask,true);return values.reduce((s,v,i)=>s+v*strategy[i],0);
 }
 evaluate(){const br=[0,0],values=[0,0];for(let p=0;p<2;p++)for(let d=1;d<=this.faces;d++){const weights=Array(this.faces).fill(1/this.faces);br[p]+=this.response(p,d,0,weights,true)/this.faces;values[p]+=this.response(p,d,0,weights,false)/this.faces;}return {iterations:this.iterations,policyValues:values,bestResponseValues:br,nashConv:br[0]+br[1],exploitability:(br[0]+br[1])/2};}
}

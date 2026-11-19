/** Fair-unseen-dice round rollouts. This is a scenario model, not optimal advice. */
import {rng,legalActions,observe,applyAction,chooseAction} from './engine.js';
const PERSONAS=['balanced','aggressive','skeptical'];
function canonicalAction(a){if(!a||typeof a!=='object')throw Error('invalid candidate action');if(a.type==='challenge')return {type:'challenge'};if(a.type==='bid'&&Number.isInteger(a.quantity)&&Number.isInteger(a.face))return {type:'bid',quantity:a.quantity,face:a.face};throw Error('invalid candidate action');}
const same=(a,b)=>a.type===b.type&&(a.type==='challenge'||a.quantity===b.quantity&&a.face===b.face);
export function sanitizeObservation(o){
 if(!o||!Array.isArray(o.ownDice)||!Array.isArray(o.counts)||o.counts.length!==2||!o.counts.every(n=>Number.isInteger(n)&&n>=1&&n<=5)||o.ownDice.length!==o.counts[0]||!o.ownDice.every(d=>Number.isInteger(d)&&d>=1&&d<=6))throw Error('invalid own hand or public dice counts');
 let bid=null;if(o.bid!=null){if(!Number.isInteger(o.bid.quantity)||o.bid.quantity<1||o.bid.quantity>o.counts[0]+o.counts[1]||!Number.isInteger(o.bid.face)||o.bid.face<1||o.bid.face>6)throw Error('invalid current bid');bid={quantity:o.bid.quantity,face:o.bid.face,player:1};}
 // Continuation baselines do not use history. Preserve only public bid fields and
 // do not copy original game state, seed, deck, hidden dice, or arbitrary metadata.
 const history=[];if(o.history!==undefined){if(!Array.isArray(o.history)||o.history.length>60)throw Error('invalid public history');for(const h of o.history){if(!Number.isInteger(h.quantity)||h.quantity<1||h.quantity>10||!Number.isInteger(h.face)||h.face<1||h.face>6)throw Error('invalid public history');history.push({quantity:h.quantity,face:h.face});}}
 return {ownDice:[...o.ownDice],counts:[...o.counts],bid,history};
}
function makeState(o,hidden){return {counts:[...o.counts],hands:[[...o.ownDice],[...hidden]],turn:0,bid:o.bid?{...o.bid}:null,history:o.history.map((h,i)=>({...h,type:'bid',player:(o.history.length-i)%2})),round:1,phase:'play',winner:null,reveal:null};}
function round(o,action,hidden,opponent,seed0,seed1){let state=makeState(o,hidden),steps=0;const random=[rng(seed0),rng(seed1)];state=applyAction(state,0,action);while(state.phase==='play'){const p=state.turn;state=applyAction(state,p,chooseAction(observe(state,p),p===0?'balanced':opponent,random[p]));if(++steps>61)throw Error('round failed to terminate');}return {win:state.reveal.loser!==0,steps:steps+1};}
function wilson(wins,n){const p=wins/n,z=1.959963984540054,den=1+z*z/n,c=(p+z*z/(2*n))/den,h=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/den;return [Math.max(0,c-h),Math.min(1,c+h)];}
const yieldNow=()=>new Promise(resolve=>setTimeout(resolve,0));
export async function analyzeDecision({observation,actions,config={},onProgress=()=>{},shouldCancel=()=>false}){
 const o=sanitizeObservation(observation),samples=config.samples??400,seed=config.seed??907321,opponent=config.opponent??'balanced';
 if(!Number.isInteger(samples)||samples<40||samples>10000)throw Error('samples must be 40–10000');if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('analysis seed must be an unsigned 32-bit integer');if(!PERSONAS.includes(opponent))throw Error('unknown opponent model');
 if(!Array.isArray(actions)||actions.length<1||actions.length>6)throw Error('choose one to six candidate actions');const candidates=[];const legal=legalActions({...o,phase:'play'});for(const input of actions){const a=canonicalAction(input);if(!legal.some(b=>same(a,b)))throw Error('candidate action is not legal');if(!candidates.some(b=>same(a,b)))candidates.push(a);}
 const wins=Array(candidates.length).fill(0),differences=Array(candidates.length).fill(0),steps=Array(candidates.length).fill(0);const drawRandom=rng(seed),records=[];
 for(let i=0;i<samples;i++){
  if(shouldCancel())return {cancelled:true,completed:i,results:[]};
  const hidden=Array.from({length:o.counts[1]},()=>1+Math.floor(drawRandom()*6)),seed0=Math.floor(drawRandom()*4294967296),seed1=Math.floor(drawRandom()*4294967296);
  const outcomes=candidates.map(a=>round(o,a,hidden,opponent,seed0,seed1));
  outcomes.forEach((r,j)=>{wins[j]+=+r.win;differences[j]+=+r.win- +outcomes[0].win;steps[j]+=r.steps;});
  // No sampled hidden dice are included in outputs. Paired binary outcomes allow
  // downstream audit/recomputation without suggesting these were the real dice.
  records.push(outcomes.map(r=>+r.win));
  if(i%20===19){onProgress({completed:i+1,total:samples});await yieldNow();}
 }
 const comparisons=Math.max(1,candidates.length-1),radius=Math.sqrt(2*Math.log(2*comparisons/.05)/samples);
 const results=candidates.map((action,i)=>{const delta=differences[i]/samples;return {action,roundWinRate:wins[i]/samples,wins:wins[i],wilson95:wilson(wins[i],samples),pairedDifference:delta,simultaneousDifference95:i===0?[0,0]:[Math.max(-1,delta-radius),Math.min(1,delta+radius)],meanActionsToResolve:steps[i]/samples};});
 return {cancelled:false,samples,seed,opponent,continuation:'balanced',referenceAction:candidates[0],referenceLabel:typeof config.referenceLabel==='string'?config.referenceLabel.slice(0,80):'first candidate',results,pairedOutcomes:records,uncertainty:'per-action Wilson intervals; paired win-rate differences use conservative simultaneous Hoeffding bounds across this fixed candidate set',assumptions:['unseen dice sampled independently and uniformly, conditional only on own hand and public counts','the sampling prior does not condition on strategic information in earlier bids','observer follows analyst policy after first move; opponent follows selected hand-coded persona','utility is winning this round, not match win, long-term value or optimal play','analysis RNG is independent of original game; sampled dice are not the actual revealed hand','intervals address Monte Carlo error under this model, not model mismatch; repeated adaptive queries are not covered']};
}

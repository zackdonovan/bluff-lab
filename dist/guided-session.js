import {rng,legalActions,probability} from './engine.js';
const TOTAL=6;
const specs=[{support:1,needed:1,hidden:5},{support:2,needed:2,hidden:4},{support:0,needed:3,hidden:5}];
const clone=x=>structuredClone(x);
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
function seedOK(seed){return Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff;}
// Separate streams make the experimenter's bid independent of the sampled hidden hand.
function encounter(seed,index){
 const pair=Math.floor(index/2),visit=index%2+1,spec=specs[pair];
 const layout=rng((seed^Math.imul(pair+1,0x9e3779b1))>>>0),baseFace=1+Math.floor(layout()*6),face=1+(baseFace-1+(visit-1)*3)%6;
 const ownDice=Array(spec.support).fill(face);
 while(ownDice.length<5){const offset=1+Math.floor(layout()*5);ownDice.push(1+(face-1+offset)%6);}
 for(let i=ownDice.length-1;i>0;i--){const j=Math.floor(layout()*(i+1));[ownDice[i],ownDice[j]]=[ownDice[j],ownDice[i]];}
 const hiddenRng=rng((seed^Math.imul(index+1,0x85ebca6b)^0x36a9f13d)>>>0),hiddenHand=Array.from({length:spec.hidden},()=>1+Math.floor(hiddenRng()*6));
 const bid={quantity:spec.support+spec.needed,face,player:1};
 const observation={player:0,ownDice,counts:[5,spec.hidden],bid,history:[{type:'bid',...bid}],round:1,phase:'play'};
 return {index,total:TOTAL,pair,visit,observation,legalActions:legalActions(observation),hiddenHand,prior:probability(observation,bid),ownSupport:spec.support,needed:spec.needed,outcome:ownDice.concat(hiddenHand).filter(x=>x===face).length>=bid.quantity};
}
function legalAnswer(answer,view){
 if(!exact(answer,['estimate','action'])||typeof answer.estimate!=='number'||!Number.isFinite(answer.estimate)||answer.estimate<0||answer.estimate>1)throw Error('estimate must be a number from 0 to 1');
 const a=answer.action;if(!exact(a,a?.type==='challenge'?['type']:['type','quantity','face'])||!view.legalActions.some(x=>x.type===a.type&&(a.type==='challenge'||x.quantity===a.quantity&&x.face===a.face)))throw Error('choose a legal bid or challenge');
 return clone(answer);
}
export function createSession(seed){if(!seedOK(seed))throw Error('invalid session seed');return {schema:1,seed,phase:'answer',answers:[]};}
export function validateSession(saved){
 if(!exact(saved,['schema','seed','phase','answers'])||saved.schema!==1||!seedOK(saved.seed)||!['answer','review','complete'].includes(saved.phase)||!Array.isArray(saved.answers)||saved.answers.length>TOTAL)throw Error('invalid guided session');
 const n=saved.answers.length;if((saved.phase==='answer'&&n>=TOTAL)||(saved.phase==='review'&&n===0)||(saved.phase==='complete'&&n!==TOTAL))throw Error('session phase does not match its answers');
 const answers=[];for(let i=0;i<n;i++)answers.push(legalAnswer(saved.answers[i],encounter(saved.seed,i)));
 return {schema:1,seed:saved.seed,phase:saved.phase,answers};
}
function visible(e){const {index,total,pair,visit,observation,legalActions}=e;return clone({index,total,pair,visit,observation,legalActions});}
export function currentView(session){const s=validateSession(session);if(s.phase==='complete')return null;return visible(encounter(s.seed,s.answers.length-(s.phase==='review'?1:0)));}
export function submitAnswer(session,answer){const s=validateSession(session);if(s.phase!=='answer')throw Error('this encounter has already been answered');const validated=legalAnswer(answer,encounter(s.seed,s.answers.length));return {...s,phase:'review',answers:[...s.answers,validated]};}
export function continueSession(session){const s=validateSession(session);if(s.phase!=='review')throw Error('answer and review this encounter before continuing');return {...s,phase:s.answers.length===TOTAL?'complete':'answer'};}
function scored(s,index){const e=encounter(s.seed,index),answer=s.answers[index];return {...visible(e),prior:e.prior,ownSupport:e.ownSupport,needed:e.needed,hiddenHand:[...e.hiddenHand],outcome:e.outcome,answer:clone(answer),estimateError:Math.abs(answer.estimate-e.prior),brier:(answer.estimate-Number(e.outcome))**2};}
export function reviewSession(session){const s=validateSession(session);if(s.phase!=='review')throw Error('review is available only after submitting an answer');return scored(s,s.answers.length-1);}
export function sessionSummary(session){const s=validateSession(session),scores=s.answers.map((_,i)=>scored(s,i));const brief=x=>x?{index:x.index,prior:x.prior,estimate:x.answer.estimate,estimateError:x.estimateError,brier:x.brier,action:clone(x.answer.action)}:null;return {answered:s.answers.length,total:TOTAL,complete:s.phase==='complete',meanEstimateError:scores.length?scores.reduce((a,x)=>a+x.estimateError,0)/scores.length:null,meanBrier:scores.length?scores.reduce((a,x)=>a+x.brier,0)/scores.length:null,pairs:specs.map((_,pair)=>{const first=brief(scores[pair*2]),second=brief(scores[pair*2+1]);return {pair,first,second,errorChange:first&&second?second.estimateError-first.estimateError:null};}),note:'descriptive results from six paired exercises, not evidence of lasting improvement. actions are recorded, not graded as optimal. fair-dice references ignore strategic information in real opponents’ bids.'};}

import {validateCoupPolicy,neuralCoupAction} from './coup-policy.mjs';
import {validateResidual,residualAction} from './selfplay-inference.mjs';
import {validatePolicy} from './trainer.mjs';
import {trainedAction} from './inference.mjs';
export const OPPONENTS=[
 {id:'balanced',game:'dice',name:'the analyst',kind:'heuristic',description:'counts fair-dice odds and challenges unlikely bids.',scope:'two players'},
 {id:'aggressive',game:'dice',name:'the pressure player',kind:'heuristic',description:'hand-coded higher bids and greater uncertainty tolerance.',scope:'two players'},
 {id:'skeptical',game:'dice',name:'the skeptic',kind:'heuristic',description:'hand-coded early challenges.',scope:'two players'},
 {id:'trained',game:'dice',name:'linear challenger',kind:'learned',description:'learned linear action values from simulated matches.',scope:'two players · five dice · no wilds',model:'policy-v2.json',family:'linear',warning:'evaluated against synthetic opponents, not humans.'},
 {id:'selfplay',game:'dice',name:'self-play challenger',kind:'learned',description:'frozen nonlinear residual ensemble trained against a snapshot league.',scope:'two players · five dice · no wilds',model:'selfplay-policy.json',family:'dice-neural',warning:'offline-trained; the browser workshop trains linear candidates, not this network.'},
 {id:'balanced',game:'coup',name:'the diplomat',kind:'heuristic',description:'hand-coded role and resource preferences with a progress safeguard.',scope:'2–6 players'},
 {id:'aggressive',game:'coup',name:'the schemer',kind:'heuristic',description:'hand-coded aggressive claims and challenges.',scope:'2–6 players'},
 {id:'cautious',game:'coup',name:'the skeptic',kind:'heuristic',description:'hand-coded cautious claims and challenges.',scope:'2–6 players'},
 {id:'coup-neural',game:'coup',name:'neural bluffer',kind:'learned',description:'full-match residual neural ensemble trained offline through self-play and scripted opponents.',scope:'heads-up only',model:'coup-neural-policy.json',family:'coup-neural',warning:'opt-in research: more bluffing and almost no ordinary challenges in matched-state audit. weaker against random play; not a stronger default.'}
,
{"id": "dice-trained-pressure", "game": "dice", "name": "trained pressure", "kind": "learned", "description": "learned preference for larger, riskier bids; rarely challenges", "scope": "heads-up only", "model": "dice-trained-pressure.json", "family": "dice-neural", "warning": "style training trades strength for behavior; both styles are weaker than the win-focused self-play challenger."},
{"id": "dice-trained-careful", "game": "dice", "name": "trained careful", "kind": "learned", "description": "learned preference for higher-prior bids; challenges more often", "scope": "heads-up only", "model": "dice-trained-careful.json", "family": "dice-neural", "warning": "style training trades strength for behavior; both styles are weaker than the win-focused self-play challenger."},
{"id": "coup-trained-pressure", "game": "coup", "name": "trained pressure", "kind": "learned", "description": "learned preference for bluffing and attacks; rarely challenges", "scope": "heads-up only", "model": "coup-trained-pressure.json", "family": "coup-neural", "warning": "heads-up only. both styles almost never challenge; pressure is weak against random challengers, careful is weak against pressure."},
{"id": "coup-trained-careful", "game": "coup", "name": "trained careful", "kind": "learned", "description": "learned preference against false role claims; rarely challenges", "scope": "heads-up only", "model": "coup-trained-careful.json", "family": "coup-neural", "warning": "heads-up only. both styles almost never challenge; pressure is weak against random challengers, careful is weak against pressure."}
].map(x=>({...x,url:`${x.game}.html?agent=${encodeURIComponent(x.id)}`}));
export const opponentInfo=(game,id)=>OPPONENTS.find(x=>x.game===game&&x.id===id);
export async function loadOpponentModels(game,fetcher=globalThis.fetch){
 const models=new Map(),errors=new Map();
 await Promise.all(OPPONENTS.filter(x=>x.game===game&&x.model).map(async entry=>{const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),6000);try{const response=await fetcher(`./${entry.model}`,{signal:controller.signal});if(!response.ok)throw Error('model file unavailable');const raw=await response.json();const model=entry.family==='linear'?validatePolicy(raw):entry.family==='dice-neural'?validateResidual(raw):validateCoupPolicy(raw);models.set(entry.id,model);}catch(e){errors.set(entry.id,e.message);}finally{clearTimeout(timeout);}}));
 return {models,errors};
}
export function learnedAction(game,id,observation,models){const entry=opponentInfo(game,id),model=models.get(id);if(!entry?.model||!model)throw Error('trained opponent is unavailable');if(game==='coup'){if(observation.players.length!==2)throw Error('trained Coup opponents support heads-up only');return neuralCoupAction(observation,model);}const action=entry.family==='linear'?trainedAction(observation,model):residualAction(observation,model);return action?{type:'bid',...action}:{type:'challenge'};}

import {advice} from './engine.js';
// Explicit allowlist: never pass replay seeds, reveals, or opponent dice into analysis.
export function decisionObservation(view){
 if(view?.game!=='dice'||view.phase!=='play'||view.turn!==0)throw Error('analysis requires a live human dice decision');
 return {player:0,ownDice:[...view.ownDice],counts:[...view.counts],bid:view.bid?{quantity:view.bid.quantity,face:view.bid.face,player:view.bid.player}:null,history:view.history.map(x=>({type:x.type,quantity:x.quantity,face:x.face,player:x.player})),round:view.round,phase:'play'};
}
export function decisionRequest(view,recorded,alternative,opponent){
 const observation=decisionObservation(view),baseline=advice(observation).move;
 const candidates=[recorded??baseline,alternative,baseline,...(observation.bid?[{type:'challenge'}]:[])];
 const key=a=>a.type==='challenge'?'challenge':`${a.quantity}:${a.face}`;
 const actions=candidates.filter((a,i)=>candidates.findIndex(b=>key(a)===key(b))===i).map(a=>a.type==='challenge'?{type:'challenge'}:{type:'bid',quantity:a.quantity,face:a.face});
 return {type:'analyze',observation,actions,config:{opponent,samples:400,seed:1847301,referenceLabel:recorded?'recorded choice':'analyst reference'}};
}

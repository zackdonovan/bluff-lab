import {chooseAction} from './coup.js';
/** Hand-coded progress safeguard, not learned and not a strength guarantee. */
export function cycleSafeAction(observation,proposed){
 if(observation.phase!=='action')return proposed;
 const income=observation.legalActions.find(a=>a.type==='income');if(!income)return proposed;
 const lastReveal=observation.log.map(e=>e.type).lastIndexOf('reveal');
 const sinceProgress=observation.log.slice(lastReveal+1).filter(e=>e.type==='action'&&e.player===observation.player);
 if(sinceProgress.length>=6){return observation.legalActions.find(a=>a.type==='coup')??income;}
 const recent=observation.log.filter(e=>e.type==='action'&&e.player===observation.player).slice(-3);
 // Three consecutive resource-circulating/blockable actions without a productive
 // action: occasionally add an un-blockable coin rather than repeat the loop.
 if(recent.length===3&&recent.every(e=>['steal','exchange','foreign-aid'].includes(e.action))&&['steal','exchange','foreign-aid'].includes(proposed.type))return income;
 return proposed;
}
export function robustAction(observation,persona='balanced',random=Math.random){return cycleSafeAction(observation,chooseAction(observation,persona,random));}

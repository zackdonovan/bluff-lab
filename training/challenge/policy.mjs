import {beliefFeatures} from '../../dist/coup-belief.mjs';
import {neuralCoupAction} from '../../dist/coup-policy.mjs';
export const challengeWindow=o=>['challenge','block-challenge'].includes(o.phase);
export function features(o){
 const x=beliefFeatures(o);const me=o.players[o.player];
 const z=[...x,Math.min(me.coins,10)/10,+(me.coins>=7),+(me.influence===1)];
 // Interactions permit different stakes for each claimed action and block phase.
 const out=[...z];for(let i=1;i<z.length;i++)for(let j=i;j<z.length;j++)out.push(z[i]*z[j]);return out;
}
export function validateHead(m){if(m?.format!=='coup-challenge-advantage-v1'||m.players!==2||!Array.isArray(m.weights)||m.weights.length!==153||!m.weights.every(Number.isFinite))throw Error('invalid challenge head');return m;}
export function advantage(o,m){validateHead(m);if(o.players.length!==2||!challengeWindow(o))throw Error('heads-up challenge window required');return features(o).reduce((s,x,i)=>s+x*m.weights[i],0);}
export function learnedAction(o,base,head){if(!challengeWindow(o))return neuralCoupAction(o,base);const type=advantage(o,head)>0?'challenge':'pass';const a=o.legalActions.find(a=>a.type===type);if(!a)throw Error('missing legal challenge action');return a;}

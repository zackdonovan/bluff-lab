import{chooseAction}from'../dist/coup.js';import{cardPrior}from'../dist/coup-belief.mjs';
export function opponent(o,style,random){const actions=o.legalActions,me=o.players[o.player],hand=me.cards.filter((_,i)=>!me.cardRevealed[i]);
 if(style==='random')return actions[Math.floor(random()*actions.length)];
 if(style==='honest'){
  if(['challenge','block-challenge'].includes(o.phase))return actions.find(a=>a.type===(cardPrior(o)===0?'challenge':'pass'));
  if(o.phase==='block')return actions.find(a=>a.type==='block'&&hand.includes(a.role))??actions.find(a=>a.type==='pass');
  const roles={tax:'duke',assassinate:'assassin',steal:'captain',exchange:'ambassador'};
  const obs={...o,legalActions:actions.filter(a=>!roles[a.type]||hand.includes(roles[a.type]))};return chooseAction(obs,'balanced',random);
 }
 if(style==='bluffer'){
  if(o.phase==='block')return actions.find(a=>a.type==='block'&&hand.includes(a.role))??actions.find(a=>a.type==='block')??actions[0];
  if(['challenge','block-challenge'].includes(o.phase)){const choice=cardPrior(o)===0||random()<.25?'challenge':'pass';return actions.find(a=>a.type===choice);}
  if(o.phase==='action'&&me.coins<7){const action=actions.find(a=>a.type==='assassinate')??actions.find(a=>a.type==='tax');if(action)return action;}
  return chooseAction(o,'aggressive',random);
 }
 return chooseAction(o,style,random);
}

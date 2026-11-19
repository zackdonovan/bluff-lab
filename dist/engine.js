// Pure, immutable heads-up Liar's Dice. Never pass full state to a policy.
export function rng(seed) { let a=seed>>>0; const next=()=> { a+=0x6D2B79F5; let t=a; t=Math.imul(t^t>>>15,t|1); t^=t+Math.imul(t^t>>>7,t|61); return ((t^t>>>14)>>>0)/4294967296; }; next.state=()=>a>>>0; return next; }
const roll=(n,random)=>Array.from({length:n},()=>1+Math.floor(random()*6));
export function createGame(random, initialDice=5, starter=0) {
  if(!Number.isInteger(initialDice)||initialDice<1||initialDice>5||![0,1].includes(starter)) throw Error('Invalid game configuration');
  return {counts:[initialDice,initialDice],hands:[roll(initialDice,random),roll(initialDice,random)],turn:starter,bid:null,history:[],round:1,phase:'play',winner:null,reveal:null};
}
export function legalActions(obs) {
  if(obs.phase!=='play')return [];
  const out=[]; for(let quantity=1;quantity<=obs.counts[0]+obs.counts[1];quantity++)for(let face=1;face<=6;face++)if(!obs.bid||quantity>obs.bid.quantity||quantity===obs.bid.quantity&&face>obs.bid.face)out.push({type:'bid',quantity,face});
  if(obs.bid)out.push({type:'challenge'}); return out;
}
export function observe(state,player) {
  if(![0,1].includes(player))throw Error('Unknown player');
  return {player,ownDice:[...state.hands[player]],counts:[state.counts[player],state.counts[1-player]],bid:state.bid?{...state.bid}:null,history:state.history.map(x=>({...x})),round:state.round,phase:state.phase==='play'&&state.turn===player?'play':'waiting'};
}
export function applyAction(state,player,action) {
  if(state.phase!=='play'||state.turn!==player)throw Error('Not your turn');
  if(!legalActions(observe(state,player)).some(a=>a.type===action.type&&(a.type==='challenge'||a.quantity===action.quantity&&a.face===action.face)))throw Error('Illegal action');
  if(action.type==='bid')return {...state,bid:{quantity:action.quantity,face:action.face,player},history:[...state.history,{...action,player}],turn:1-player};
  const actual=state.hands.flat().filter(d=>d===state.bid.face).length;
  const truthful=actual>=state.bid.quantity, loser=truthful?player:state.bid.player;
  const counts=[...state.counts];counts[loser]--;
  const winner=counts[loser]===0?1-loser:null;
  return {...state,counts,phase:winner===null?'reveal':'finished',winner,turn:loser,reveal:{actual,truthful,loser,caller:player,bid:{...state.bid},hands:state.hands.map(h=>[...h]),history:state.history.map(x=>({...x}))}};
}
export function nextRound(state,random) {
  if(state.phase!=='reveal')throw Error('Round cannot advance');
  return {...state,hands:state.counts.map(n=>roll(n,random)),bid:null,history:[],round:state.round+1,phase:'play',reveal:null};
}
export function binomialTail(n,k,p=1/6) { if(k<=0)return 1;if(k>n)return 0;let term=(1-p)**n,sum=0;for(let i=0;i<=n;i++){if(i>=k)sum+=term;term*=((n-i)/(i+1))*(p/(1-p));}return Math.min(1,Math.max(0,sum)); }
export function probability(obs,bid) {return binomialTail(obs.counts[1],bid.quantity-obs.ownDice.filter(x=>x===bid.face).length);}
export const personas={balanced:{name:'the analyst',threshold:.5,risk:0,description:'plays the numbers; calls doubtful bids.'},aggressive:{name:'the pressure player',threshold:.3,risk:.18,description:'pushes the bid and tolerates more uncertainty.'},skeptical:{name:'the skeptic',threshold:.7,risk:0,description:'calls early; makes you defend your claims.'}};
export function chooseAction(obs,style='balanced',random=Math.random) {
  const p=personas[style];if(!p)throw Error('Unknown persona');const actions=legalActions(obs);if(!actions.length)throw Error('No legal actions');
  if(obs.bid&&probability(obs,obs.bid)<p.threshold)return {type:'challenge'};
  let bids=actions.filter(x=>x.type==='bid');if(!bids.length)return {type:'challenge'};
  const scored=bids.map(action=>({action,score:probability(obs,action)+p.risk*(action.quantity/(obs.counts[0]+obs.counts[1]))+(style==='aggressive'?random()*.08:0)}));
  scored.sort((a,b)=>b.score-a.score||a.action.quantity-b.action.quantity||a.action.face-b.action.face);return scored[0].action;
}
export function advice(obs) { const move=chooseAction(obs); return {move,current:obs.bid?probability(obs,obs.bid):null,probability:move.type==='bid'?probability(obs,move):null}; }

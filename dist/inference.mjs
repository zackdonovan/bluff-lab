// Must match training/agent.py; policy sees own dice and public counts only.
export function truthPrior(obs, bid) {
  const need = bid.quantity - obs.ownDice.filter(x => x === bid.face).length;
  const n = obs.counts[1];
  if (need <= 0) return 1;
  let sum = 0;
  for (let k = need; k <= n; k++) {
    let choose = 1; for (let j = 1; j <= k; j++) choose *= (n-j+1)/j;
    sum += choose * (1/6)**k * (5/6)**(n-k);
  }
  return sum;
}
export function policyFeatures(obs, action) {
  const call = action == null; const b = call ? obs.bid : action;
  const [own,opp] = obs.counts; const total=own+opp;
  const p=truthPrior(obs,b),advantage=(own-opp)/5;
  const oldrank=obs.bid ? (obs.bid.quantity-1)*6+obs.bid.face : 0;
  const rise=call ? 0 : ((b.quantity-1)*6+b.face-oldrank)/(total*6);
  return [1,+call,p,obs.ownDice.filter(x=>x===b.face).length/own,b.quantity/total,rise,own/5,opp/5,advantage,+call*p,+call*advantage,p*p];
}
export function trainedAction(obs, model) {
  if (model.format !== 'bluff-lab-linear-q-v1' || model.weights.length !== 12) throw new Error('unsupported policy');
  const actions=obs.bid ? [null] : [];
  const last=obs.bid ? (obs.bid.quantity-1)*6+obs.bid.face : 0;
  for(let i=last;i<obs.counts.reduce((a,b)=>a+b,0)*6;i++) actions.push({quantity:Math.floor(i/6)+1,face:i%6+1});
  let best=actions[0],score=-Infinity;
  for(const action of actions){const f=policyFeatures(obs,action);const s=f.reduce((v,x,i)=>v+x*model.weights[i],0);if(s>score){score=s;best=action;}}
  return best;
}

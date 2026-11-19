import{test}from'node:test';import assert from'node:assert/strict';import{MiniDice}from'../training/dice-cfr.mjs';
test('one-face game is solved by opening maximal true bid',()=>{const g=new MiniDice(1).train(200,10),e=g.evaluate();assert.ok(e.policyValues[0]>.99);assert.ok(e.exploitability<.01);assert.ok(Math.abs(e.policyValues[0]+e.policyValues[1])<1e-12);});
test('challenge equality, falsity and correct caller',()=>{const g=new MiniDice(2);assert.equal(g.payoff(1<<3,2,2),1);assert.equal(g.payoff(1<<3,1,2),-1);assert.equal(g.payoff((1<<0)|(1<<3),1,2),1);});
test('strategies normalize on every information set',()=>{const g=new MiniDice(2).train(100,33);for(let m=0;m<g.states;m++)for(let d=1;d<=2;d++){const s=g.strategy(d,m,true);assert.ok(s.every(v=>v>=0));assert.ok(Math.abs(s.reduce((a,b)=>a+b,0)-1)<1e-12);}});
test('exact best response dominates on-policy value; self-play zero sum',()=>{const g=new MiniDice(2).train(300,77),e=g.evaluate();assert.ok(Math.abs(e.policyValues[0]+e.policyValues[1])<1e-10);for(let p=0;p<2;p++)assert.ok(e.bestResponseValues[p]+1e-12>=e.policyValues[p]);assert.ok(e.exploitability>=0);});
test('training is seeded and deterministic',()=>{assert.deepEqual(new MiniDice(2).train(100,55).evaluate(),new MiniDice(2).train(100,55).evaluate());});
test('best response matches independent exhaustive pure-policy oracle (two faces)',()=>{
 const g=new MiniDice(2).train(150,24);
 for(const player of [0,1])for(const ownDie of [1,2]){
  const states=Array.from({length:g.states},(_,i)=>i).filter(m=>g.player(m)===player),choice=new Map();let maximum=-Infinity;
  function payoff(mask,other){const turn=g.player(mask),actions=g.actions(mask);if(turn===player){const a=choice.get(mask);return a===g.bids?(player?-1:1)*g.payoff(mask,player?other:ownDie,player?ownDie:other):payoff(mask|(1<<a),other);}const probs=g.strategy(other,mask,true);return actions.reduce((sum,a,i)=>sum+probs[i]*(a===g.bids?(player?-1:1)*g.payoff(mask,player?other:ownDie,player?ownDie:other):payoff(mask|(1<<a),other)),0);}
  function enumerate(i){if(i===states.length){maximum=Math.max(maximum,(payoff(0,1)+payoff(0,2))/2);return;}const mask=states[i];for(const a of g.actions(mask)){choice.set(mask,a);enumerate(i+1);}}
  enumerate(0);assert.ok(Math.abs(maximum-g.response(player,ownDie,0,[.5,.5],true))<1e-10);
 }
});

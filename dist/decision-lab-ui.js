import {decisionObservation,decisionRequest} from './decision-request.js';
import {legalActions,advice} from './engine.js';
const label=a=>a.type==='challenge'?'challenge':`bid ${a.quantity} × ${a.face}`;
const node=(tag,text,cls)=>{const e=document.createElement(tag);e.textContent=text;if(cls)e.className=cls;return e;};
export function createDecisionLab(root){
 let worker=null,revision=0;
 const cancel=()=>{revision++;worker?.terminate();worker=null;};
 return function update(view,nextAction){
  cancel();root.replaceChildren();
  if(view.game!=='dice'||view.phase!=='play'||view.turn!==0){root.hidden=true;return;}
  root.hidden=false;
  const observation=decisionObservation(view);
  const baseline=advice(observation).move,reference=nextAction??baseline;
  root.append(node('h2','try a different decision'),node('p',`reference: ${label(reference)}${nextAction?' · your recorded move':' · analyst baseline (no recorded move yet)'}`));
  const explanation=node('p','this simulates the rest of this round with freshly sampled fair hidden dice, not the opponent’s actual hand. your later moves follow the analyst heuristic. the opponent follows the style you select. bids are not used to infer hidden dice, so these are model-conditional comparisons, not an optimal-move verdict.','formNote');root.append(explanation);
  const controls=node('div','','decisionControls');
  const alternative=node('select','');alternative.id='decisionAlternative';for(const a of legalActions(observation)){const option=node('option',label(a));option.value=JSON.stringify(a);alternative.append(option);}alternative.value=JSON.stringify(baseline);
  const alternativeLabel=node('label','compare an alternative');alternativeLabel.htmlFor=alternative.id;
  const opponent=node('select','');opponent.id='decisionOpponent';for(const [value,title] of [['balanced','analyst'],['aggressive','pressure player'],['skeptical','skeptic']]){const option=node('option',title);option.value=value;opponent.append(option);}const opponentLabel=node('label','simulated opponent');opponentLabel.htmlFor=opponent.id;
  const run=node('button','compare decisions'),stop=node('button','cancel','quiet');stop.hidden=true;
  const status=node('p','','formNote');status.setAttribute('role','status');const results=node('div','','decisionResults');
  controls.append(alternativeLabel,alternative,opponentLabel,opponent,run,stop);root.append(controls,status,results);
  const reset=()=>{cancel();run.disabled=false;stop.hidden=true;results.replaceChildren();status.textContent='settings changed; run a fresh comparison.';};alternative.onchange=reset;opponent.onchange=reset;
  stop.onclick=()=>{cancel();run.disabled=false;stop.hidden=true;status.textContent='comparison cancelled; no partial ranking shown.';};
  run.onclick=()=>{
   cancel();const ticket=revision;run.disabled=true;stop.hidden=false;results.replaceChildren();status.textContent='sampling fresh hidden hands…';
   try{worker=new Worker('./decision-worker.mjs',{type:'module'});}catch(e){status.textContent=`could not start analysis: ${e.message}`;run.disabled=false;stop.hidden=true;return;}
   const fail=message=>{if(ticket!==revision)return;cancel();status.textContent=message;run.disabled=false;stop.hidden=true;};
   worker.onerror=e=>fail(`analysis failed: ${e.message}`);
   worker.onmessage=({data})=>{
    if(ticket!==revision)return;
    if(data.type==='progress'){status.textContent=`sampling ${data.completed??0} / ${data.total??400} paired hands…`;return;}
    if(data.type==='error'){fail(`analysis failed: ${data.message}`);return;}
    if(data.type!=='complete')return;
    run.disabled=false;stop.hidden=true;worker.terminate();worker=null;
    showResult(data.result,results,status,reference);
    const save=node('button','export this comparison','quiet');save.onclick=()=>{const payload={schema:1,kind:'dice-model-conditional-round-analysis',observation,analysisSeed:1847301,opponent:opponent.value,referenceLabel:nextAction?'recorded choice':'analyst reference',result:data.result};const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));const a=node('a','');a.href=url;a.download='dice-decision-comparison.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};results.append(save);
   };
   worker.postMessage(decisionRequest(view,nextAction,JSON.parse(alternative.value),opponent.value));
  };
 };
}
function showResult(result,root,status,reference){
 status.textContent='comparison complete. the same sampled hands were used for each first move; replay outcomes were not used.';
 root.append(node('p','probability that the opponent loses the next die, under these simulation assumptions. intervals describe sampling error, not uncertainty about whether these assumptions fit the real opponent.','formNote'));
 const pct=n=>`${(n*100).toFixed(1)}%`,pp=n=>`${n>=0?'+':''}${(n*100).toFixed(1)} pp`;
 for(const [i,row] of result.results.entries()){
  const block=node('article','',`decisionResult${i===0?' reference':''}`);block.append(node('h3',`${label(row.action)}${i===0?' · reference':''}`),node('strong',pct(row.roundWinRate)),node('p',`95% Wilson interval: ${pct(row.wilson95[0])} to ${pct(row.wilson95[1])}`));
  if(i!==0){const [lo,hi]=row.simultaneousDifference95;block.append(node('p',`paired difference vs reference: ${pp(row.pairedDifference)}. simultaneous 95% interval: ${pp(lo)} to ${pp(hi)}.`),node('p',lo>0?'higher round-win rate under this model.':hi<0?'lower round-win rate under this model.':'this sample does not clearly separate the moves.'));}
  root.append(block);
 }
 root.append(node('p','a move that wins this round more often may still be worse for winning the full match. rerunning uses the same analysis seed for reproducibility, not new evidence. intervals cover this fixed comparison, not a search across many repeatedly chosen alternatives.','formNote'));
}

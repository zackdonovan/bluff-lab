/** Local simulation learning. No network, wagers, hidden-hand policy input, or neural-network claim. */
import {rng,createGame,observe,applyAction,nextRound,legalActions,chooseAction,probability} from './engine.js';
import {trainedAction,policyFeatures} from './inference.mjs';
export const TRAINING_STYLES=['balanced','pressure','skeptical'];
const localAlgorithm='local damped ridge Monte Carlo policy iteration';
const validationStart=seed=>(1600000000+(seed%1000000))>>>0;
const validationGames=80;
const localDealSeed=(seed,index)=>(seed+Math.imul(index,2654435761))>>>0;
function recordedValidation(model){
 const lineage=[...(model.validationLineage??[]),model.validation].filter(Boolean);
 // Legacy local descendants stored training metadata but dropped validation.
 // Recover the fixed 80-match screen used by this algorithm.
 for(const t of [...(model.trainingLineage??[]),model.training].filter(Boolean)){
  if(t.algorithm===localAlgorithm)lineage.push({seed:validationStart(t.seed),gamesPerOpponent:validationGames});
 }
 const unique=new Map();
 for(const {seed,gamesPerOpponent} of lineage){
  unique.set(seed,Math.max(unique.get(seed)??0,gamesPerOpponent));
 }
 return [...unique].map(([seed,gamesPerOpponent])=>({seed,gamesPerOpponent}));
}
export function validatePolicy(model){
 if(model?.format!=='bluff-lab-linear-q-v1'||!Array.isArray(model.weights)||model.weights.length!==12||!model.weights.every(x=>Number.isFinite(x)&&Math.abs(x)<100))throw Error('invalid linear policy');
 const r=model.rules;
 if(!r||!(r.players===2&&r.initialDice===5&&r.faces===6&&r.onesWild===false&&r.bidOrder==='quantity-then-face'&&r.nextStarter==='loser'))throw Error('policy rules do not match this game');
 if(model.trainingLineage!==undefined&&(!Array.isArray(model.trainingLineage)||model.trainingLineage.length>64))throw Error('invalid training lineage');
 for(const t of [...(model.trainingLineage??[]),model.training].filter(Boolean)){if(!Number.isInteger(t.episodes)||t.episodes<0||t.episodes>20000||!Number.isInteger(t.seed)||t.seed<0||t.seed>0xffffffff)throw Error('invalid training metadata');}
 if(model.validationLineage!==undefined&&(!Array.isArray(model.validationLineage)||model.validationLineage.length>64))throw Error('invalid validation lineage');
 for(const v of [...(model.validationLineage??[]),...(model.validation==null?[]:[model.validation])]){
  if(!v||!Number.isInteger(v.seed)||v.seed<0||v.seed>0xffffffff||!Number.isInteger(v.gamesPerOpponent)||v.gamesPerOpponent<4||v.gamesPerOpponent>2000||v.gamesPerOpponent%4!==0)throw Error('invalid validation metadata');
 }
 return model;
}
const toFeatureAction=a=>a.type==='challenge'?null:{quantity:a.quantity,face:a.face};
function learned(obs,model){const a=trainedAction(obs,model);return a?{type:'bid',...a}:{type:'challenge'};}
export function opponentAction(obs,style,random){
 if(style==='random'){const actions=legalActions(obs);return actions[Math.floor(random()*actions.length)];}
 if(style==='mixed')return chooseAction(obs,['balanced','aggressive','skeptical'][Math.floor(random()*3)],random);
 if(style==='support-bluffer'){
   if(obs.bid&&probability(obs,obs.bid)<.4)return {type:'challenge'};
   const bids=legalActions(obs).filter(a=>a.type==='bid').sort((a,b)=>probability(obs,b)-probability(obs,a)||a.quantity-b.quantity||a.face-b.face);
   if(!bids.length)return {type:'challenge'};
   return bids[Math.floor(random()*Math.min(4,bids.length))];
 }
 return chooseAction(obs,style,random);
}
export function simulateMatch({seed,focal=0,starter=0,model,opponent='balanced',epsilon=0,collect=false}){
 validatePolicy(model);const diceRng=rng(seed),policyRng=[rng(seed^0x538432a1),rng(seed^0x2423a573)];let state=createGame(diceRng,5,starter);const path=[];let calls=0,bids=0,bluffs=0,raiseTotal=0,decisions=0;
 while(state.phase!=='finished'){
   if(state.phase==='reveal'){state=nextRound(state,diceRng);continue;}
   const p=state.turn,obs=observe(state,p);let action;
   if(p===focal){
     if(policyRng[p]()<epsilon){const actions=legalActions(obs);action=actions[Math.floor(policyRng[p]()*actions.length)];}else action=learned(obs,model);
     const f=policyFeatures(obs,toFeatureAction(action));if(collect)path.push(f);decisions++;
     if(action.type==='challenge')calls++;else{bids++;raiseTotal+=f[5];if(f[2]<.5)bluffs++;}
   }else action=typeof opponent==='object'?learned(obs,opponent):opponentAction(obs,opponent,policyRng[p]);
   state=applyAction(state,p,action);if(decisions>1000)throw Error('simulation failed to terminate');
 }
 return {win:state.winner===focal,reward:state.winner===focal?1:-1,path,calls,bids,bluffs,raiseTotal,decisions};
}
function solve(a,b){
 const n=b.length,m=a.map((r,i)=>[...r,b[i]]);
 for(let c=0;c<n;c++){let pivot=c;for(let r=c+1;r<n;r++)if(Math.abs(m[r][c])>Math.abs(m[pivot][c]))pivot=r;[m[c],m[pivot]]=[m[pivot],m[c]];if(Math.abs(m[c][c])<1e-12)throw Error('singular fit');const v=m[c][c];for(let j=c;j<=n;j++)m[c][j]/=v;for(let r=0;r<n;r++)if(r!==c){const z=m[r][c];for(let j=c;j<=n;j++)m[r][j]-=z*m[c][j];}}
 return m.map(r=>r[n]);
}
const yieldNow=()=>new Promise(r=>setTimeout(r,0));
function validateRun(episodes,seed){if(!Number.isInteger(episodes)||episodes<40||episodes>20000||!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('use 40–20000 matches and an unsigned 32-bit seed');}
export async function trainLocal({episodes=1000,seed=42,style='balanced',initialPolicy,onProgress=()=>{},shouldCancel=()=>false}){
 validateRun(episodes,seed);validatePolicy(initialPolicy);if(!TRAINING_STYLES.includes(style))throw Error('unknown objective');
 const inheritedScreens=validationDealSeeds(initialPolicy);
 for(let i=0;i<episodes;i++){
  if(inheritedScreens.has(localDealSeed(seed,i)))throw Error('training seed overlaps inherited validation; choose a different seed');
 }
 let model=structuredClone(initialPolicy),done=0;const history=[],opponents=['random','balanced','aggressive','skeptical','mixed'];
 while(done<episodes){
  const n=Math.min(100,episodes-done),a=Array.from({length:12},(_,i)=>Array.from({length:12},(_,j)=>i===j?500:0)),b=initialPolicy.weights.map(w=>500*w);let wins=0;
  for(let k=0;k<n;k++){
   if(shouldCancel())return {cancelled:true,completed:done+k,model:null,history};
   const i=done+k,result=simulateMatch({seed:localDealSeed(seed,i),focal:i%2,starter:Math.floor(i/2)%2,model,opponent:opponents[Math.floor(i/4)%opponents.length],epsilon:.1+.25*(1-done/episodes),collect:true});wins+=+result.win;
   for(const x of result.path){const bonus=style==='pressure'?.15*x[5]*(1-x[2]):style==='skeptical'?.08*x[1]:0;const y=result.reward+bonus;for(let i=0;i<12;i++){b[i]+=x[i]*y;for(let j=0;j<12;j++)a[i][j]+=x[i]*x[j];}}
   if(k%10===9)await yieldNow();
  }
  const fitted=solve(a,b);model.weights=model.weights.map((w,i)=>.5*w+.5*fitted[i]);done+=n;history.push({completed:done,exploratoryWinRate:wins/n});onProgress({completed:done,total:episodes,history:[...history]});await yieldNow();
 }
 model.validationLineage=recordedValidation(initialPolicy);
 model.trainingLineage=[...(initialPolicy.trainingLineage??[]),initialPolicy.training].filter(Boolean).map(t=>({algorithm:t.algorithm,episodes:t.episodes,seed:t.seed}));
 model.training={algorithm:localAlgorithm,episodes,seed,style,objective:style==='balanced'?'final match result':`final match result plus ${style} action reward shaping`,opponents,history,initialWeights:[...initialPolicy.weights],ridge:500,regularization:'anchor to initial weights'};
 const validationSeed=freshValidationSeed(model,seed);
 const candidateEval=await runEvaluation({model,seed:validationSeed,games:validationGames,opponents:['balanced','aggressive','skeptical'],shouldCancel});
 if(candidateEval.cancelled)return {cancelled:true,completed:done,model:null,history};
 const startingEval=await runEvaluation({model:initialPolicy,seed:validationSeed,games:validationGames,opponents:['balanced','aggressive','skeptical'],shouldCancel});
 if(startingEval.cancelled)return {cancelled:true,completed:done,model:null,history};
 const candidateWinRate=candidateEval.results.reduce((s,r)=>s+r.winRate,0)/3,startingWinRate=startingEval.results.reduce((s,r)=>s+r.winRate,0)/3;
 const validation={seed:validationSeed,gamesPerOpponent:validationGames,candidateWinRate,startingWinRate,passesRegressionScreen:candidateWinRate>=startingWinRate-.03,meaning:'small validation screen only, not a significant improvement claim; candidate does not replace built-in policy',candidate:candidateEval.results,starting:startingEval.results};
 model.validation={seed:validationSeed,gamesPerOpponent:validationGames,candidateWinRate,startingWinRate,passesRegressionScreen:validation.passesRegressionScreen};
 return {cancelled:false,completed:done,model,history,validation};
}
export async function evaluateLocal(options){
 const {model,seed=900000,games=200,opponents=[]}=options;
 validatePolicy(model);
 if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('invalid evaluation seed');
 if(!Number.isInteger(games)||games<4||games>2000||games%4!==0)throw Error('evaluation matches must be a multiple of four, 4–2000');
 excludeUsedSeeds(model,seed,games);
 for(const opponent of opponents){
  if(opponent&&typeof opponent==='object'){validatePolicy(opponent);excludeUsedSeeds(opponent,seed,games);}
 }
 return runEvaluation(options);
}
function validationDealSeeds(model){
 const used=new Set();
 for(const v of recordedValidation(model))for(let i=0;i<v.gamesPerOpponent/4;i++)used.add((v.seed+i)>>>0);
 return used;
}
function usedDealSeeds(model,includeValidation){
 const used=new Set();
 for(const t of [...(model.trainingLineage??[]),model.training].filter(Boolean)){
  if(t.algorithm===localAlgorithm){
   for(let i=0;i<t.episodes;i++)used.add(localDealSeed(t.seed,i));
  }else if(t.algorithm==='damped ridge Monte Carlo policy iteration'){
   for(let e=0;e<12;e++)for(let i=0;i<Math.floor(t.episodes/12)+(e<t.episodes%12);i++)used.add((t.seed+e*100000+i)>>>0);
  }
 }
 if(includeValidation)for(const seed of validationDealSeeds(model))used.add(seed);
 return used;
}

function overlaps(used,seed,games){
 for(let i=0;i<games/4;i++)if(used.has((seed+i)>>>0))return true;
 return false;
}

function excludeUsedSeeds(model,seed,games){
 if(overlaps(usedDealSeeds(model,true),seed,games))throw Error('evaluation seed overlaps recorded training or validation; choose a different seed');
}

function freshValidationSeed(model,seed){
 // Do not infer a screen from the current run until it has actually run.
 const used=usedDealSeeds(model,false);
 for(const screen of model.validationLineage){
  for(let i=0;i<screen.gamesPerOpponent/4;i++)used.add((screen.seed+i)>>>0);
 }
 const start=validationStart(seed);
 for(let offset=0;offset<=1_000_000;offset+=validationGames/4){
  const candidate=start+offset;
  if(!overlaps(used,candidate,validationGames))return candidate;
 }
 throw Error('could not find an unused validation seed block');
}

async function runEvaluation({model,seed=900000,games=200,opponents=['balanced','aggressive','skeptical','support-bluffer'],onProgress=()=>{},shouldCancel=()=>{}}){
 const results=[];let completed=0;
 for(const opponent of opponents){let wins=0,calls=0,bids=0,bluffs=0,raiseTotal=0,decisions=0;const records=[];
  for(let i=0;i<games;i++){
   if(shouldCancel())return {cancelled:true,results};
   const gameSeed=(seed+Math.floor(i/4))>>>0,r=simulateMatch({seed:gameSeed,focal:i%2,starter:Math.floor(i/2)%2,model,opponent});wins+=+r.win;calls+=r.calls;bids+=r.bids;bluffs+=r.bluffs;raiseTotal+=r.raiseTotal;decisions+=r.decisions;records.push({seed:gameSeed,focal:i%2,starter:Math.floor(i/2)%2,win:r.win});completed++;
   if(i%10===9){onProgress({completed,total:games*opponents.length});await yieldNow();}
  }
  // Four games per seed are correlated: report seed-cluster standard error, not iid-game intervals.
  const groups=[];for(let j=0;j<records.length;j+=4)groups.push(records.slice(j,j+4).filter(r=>r.win).length/4);
  const mean=wins/games,variance=groups.length>1?groups.reduce((s,v)=>s+(v-mean)**2,0)/(groups.length-1):0,se=Math.sqrt(variance/groups.length);
  results.push({opponent,games,wins,winRate:mean,seedClusters:groups.length,approximateCluster95:groups.length>=10&&variance>0?[Math.max(0,mean-1.96*se),Math.min(1,mean+1.96*se)]:null,intervalNote:groups.length<10?'fewer than ten independent seeds':variance===0?'no observed seed variation; interval not estimated':'normal approximation over independent seed clusters',challengeRate:calls/decisions,lowPriorBidRate:bluffs/Math.max(1,bids),meanRaiseFraction:raiseTotal/Math.max(1,bids),records});
 }
 return {cancelled:false,seed,results,limitations:'synthetic fixed opponents, small seed-cluster normal intervals, not optimality or human skill; evaluation seeds must differ from training'};
}

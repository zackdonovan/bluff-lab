import {rng,createGame as createDice,applyAction,nextRound,observe,advice} from './engine.js';
import {createGame as createCoup,observation as coupObservation,step as coupStep} from './coup.js';
const exactKeys=(o,allowed)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));
const integer=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
function validAction(game,a,playerCount){
 if(!a||typeof a!=='object'||Array.isArray(a))return false;
 const keys=game==='dice'?{bid:['type','quantity','face'],challenge:['type'],'next-round':['type']}:{income:['type'],'foreign-aid':['type'],tax:['type'],exchange:['type'],steal:['type','target'],assassinate:['type','target'],coup:['type','target'],pass:['type'],challenge:['type'],block:['type','role'],lose:['type','index'],keep:['type','indices']};
 const expected=keys[a.type];if(!Array.isArray(expected)||Object.keys(a).length!==expected.length||!exactKeys(a,expected))return false;
 if(a.type==='bid')return integer(a.quantity,1,10)&&integer(a.face,1,6);
 if('target'in a)return integer(a.target,0,playerCount-1);
 if('role'in a)return ['duke','assassin','captain','ambassador','contessa'].includes(a.role);
 if('index'in a)return integer(a.index,0,1);
 if('indices'in a)return Array.isArray(a.indices)&&a.indices.length>=1&&a.indices.length<=2&&new Set(a.indices).size===a.indices.length&&a.indices.every(i=>integer(i,0,3));
 return true;
}
export function parseReplay(text){if(typeof text!=='string'||text.length>1000000)throw Error('replay exceeds the 1 MB limit');let data;try{data=JSON.parse(text);}catch{throw Error('file is not valid JSON');}return reconstruct(data);}
export function reconstruct(data){
 if(data?.schema!==2||!['dice','coup'].includes(data.game))throw Error('this is not a version 2 game replay. older review-only files cannot reconstruct a match.');
 const players=data.players===undefined?['you','opponent']:data.players;
 if(!Array.isArray(players)||players.length<2||players.length>6||players.some(name=>typeof name!=='string'||!name.trim()||name.length>48||/[\x00-\x1f\x7f]/.test(name))||(data.game==='dice'&&data.players!==undefined))throw Error('invalid replay players');
 if(!integer(data.seed,0,0xffffffff)||!integer(data.startingPlayer,0,players.length-1)||!Array.isArray(data.actions)||data.actions.length>2000)throw Error('invalid replay header or action count');
 const random=rng(data.seed);let state=data.game==='dice'?createDice(random,5,data.startingPlayer):createCoup({players,seed:data.seed,startingPlayer:data.startingPlayer});
 const frames=[];
 const frame=(event,index)=>{const o=data.game==='dice'?observe(state,0):coupObservation(state,0);const view=data.game==='dice'?{game:'dice',round:state.round,phase:state.phase,winner:state.winner,turn:state.turn,ownDice:[...state.hands[0]],opponentDice:state.reveal?[...state.reveal.hands[1]]:null,counts:[...state.counts],bid:state.bid?{...state.bid}:null,history:state.history.map(x=>({...x})),reveal:state.reveal?structuredClone(state.reveal):null,reference:state.phase==='play'&&state.turn===0?advice(o):null}:{...o,log:o.log.slice(-20)};frames.push({index,event:event?structuredClone(event):null,view});};
 frame(null,0);
 for(let i=0;i<data.actions.length;i++){
  const entry=data.actions[i];if(!exactKeys(entry,['player','action'])||!validAction(data.game,entry.action,players.length))throw Error(`invalid event ${i+1}`);
  const a=entry.action;
  if(data.game==='dice'&&a.type==='next-round'){if(entry.player!==null||Object.keys(a).length!==1)throw Error(`invalid round event ${i+1}`);try{state=nextRound(state,random);}catch{throw Error(`illegal round transition at event ${i+1}`);}}
  else{if(!integer(entry.player,0,players.length-1))throw Error(`invalid player at event ${i+1}`);try{state=data.game==='dice'?applyAction(state,entry.player,a):coupStep(state,entry.player,a);}catch{throw Error(`illegal ${data.game} action at event ${i+1}`);}}
  frame(entry,i+1);
 }
 // No hidden final state or seeded RNG is returned. Every frame is the human player's information at that moment.
 return {game:data.game,players:[...players],seed:data.seed,startingPlayer:data.startingPlayer,frames,finished:state.phase==='finished',eventCount:data.actions.length};
}
export function eventLabel(event,names=null){if(!event)return 'match begins';const who=event.player===0?'you':Number.isInteger(event.player)?names?.[event.player]??(event.player===1?'opponent':`seat ${event.player+1}`):'';const a=event.action;if(a.type==='next-round')return 'next round';if(a.type==='bid')return `${who} bid ${a.quantity} × ${a.face}`;if(a.type==='block')return `${who} block as ${a.role}`;if(a.type==='keep')return `${who} choose exchange cards`;if(a.type==='lose')return `${who} reveal influence`;const target=Number.isInteger(a.target)?` → ${a.target===0?'you':names?.[a.target]??`seat ${a.target+1}`}`:'';return `${who} ${a.type.replaceAll('-',' ')}${target}`;}

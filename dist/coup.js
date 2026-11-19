// Base Coup. Private state belongs to the controller; agents receive observation() only.
export const ROLES = ['duke','assassin','captain','ambassador','contessa'];
const claims = {tax:'duke',assassinate:'assassin',steal:'captain',exchange:'ambassador'};
const blocks = {'foreign-aid':['duke'],assassinate:['contessa'],steal:['captain','ambassador']};
const live = p => p.cards.filter(c=>!c.revealed).length;
function random(s) { let x=s.rng; x^=x<<13;x^=x>>>17;x^=x<<5;s.rng=x>>>0;return s.rng/4294967296; }
function shuffle(s) { for(let i=s.deck.length-1;i>0;i--){const j=Math.floor(random(s)*(i+1));[s.deck[i],s.deck[j]]=[s.deck[j],s.deck[i]];} }
function log(s,type,text,details={}) { s.log.push({turn:s.turnNumber,type,text,...details}); }
function others(s,p) { return Array.from({length:s.players.length-1},(_,i)=>(p+i+1)%s.players.length).filter(i=>live(s.players[i])); }
export function createGame({players=['you','agent'],seed=1,startingPlayer=0}={}) {
 if(!Array.isArray(players)||players.length<2||players.length>6)throw Error('Coup requires 2–6 players');
 if(!Number.isInteger(startingPlayer)||startingPlayer<0||startingPlayer>=players.length)throw Error('Invalid starting player');
 const s={game:'coup',rng:(seed>>>0)||1,deck:ROLES.flatMap(r=>[r,r,r]),players:[],turn:startingPlayer,activePlayer:startingPlayer,phase:'action',winner:null,turnNumber:1,pending:null,queue:[],log:[]};shuffle(s);
 s.players=players.map((name,id)=>({id,name:String(name),coins:players.length===2&&id===startingPlayer?1:2,cards:[{role:s.deck.pop(),revealed:false},{role:s.deck.pop(),revealed:false}]}));
 log(s,'start','game started');return s;
}
function combinations(n,k,start=0,prefix=[],out=[]) {if(!k){out.push(prefix);return out;}for(let i=start;i<=n-k;i++)combinations(n,k-1,i+1,[...prefix,i],out);return out;}
export function legalActions(s,p) {
 if(s.phase==='finished'||p!==s.activePlayer||!s.players[p]||!live(s.players[p]))return [];
 if(s.phase==='lose-influence')return s.players[p].cards.flatMap((c,index)=>c.revealed?[]:[{type:'lose',index}]);
 if(s.phase==='exchange')return combinations(s.exchangeCards.length,live(s.players[p])).map(indices=>({type:'keep',indices}));
 if(s.phase==='challenge'||s.phase==='block-challenge')return [{type:'pass'},{type:'challenge'}];
 if(s.phase==='block')return [{type:'pass'},...blocks[s.pending.type].map(role=>({type:'block',role}))];
 const targets=others(s,p),coins=s.players[p].coins;
 const coups=coins>=7?targets.map(target=>({type:'coup',target})):[];
 if(coins>=10)return coups;
 return [{type:'income'},{type:'foreign-aid'},{type:'tax'},{type:'exchange'},...targets.map(target=>({type:'steal',target})),...(coins>=3?targets.map(target=>({type:'assassinate',target})):[]),...coups];
}
export function observation(s,p) {
 if(!s.players[p])throw Error('Invalid observer');
 return {game:'coup',player:p,players:s.players.map(q=>({id:q.id,name:q.name,coins:q.coins,influence:live(q),cards:q.cards.map(c=>q.id===p||c.revealed?c.role:null),revealed:q.cards.filter(c=>c.revealed).map(c=>c.role),cardRevealed:q.cards.map(c=>c.revealed)})),turn:s.turn,phase:s.phase,activePlayer:s.activePlayer,winner:s.winner,turnNumber:s.turnNumber,pending:s.pending?{...s.pending}:null,legalActions:legalActions(s,p),exchangeCards:s.phase==='exchange'&&p===s.activePlayer?[...s.exchangeCards]:[],log:s.log.map(e=>({...e}))};
}
function finishCheck(s){const a=s.players.filter(p=>live(p));if(a.length===1){s.winner=a[0].id;s.phase='finished';s.activePlayer=null;log(s,'win',`${a[0].name} wins`,{player:a[0].id});return true;}return false;}
function endTurn(s){if(finishCheck(s))return;s.turn=others(s,s.turn)[0];s.turnNumber++;s.phase='action';s.activePlayer=s.turn;s.pending=null;s.queue=[];delete s.continuation;delete s.exchangeCards;}
function window(s,phase,queue,next){s.phase=phase;s.queue=queue;s.afterWindow=next;if(!queue.length)return resume(s,next);s.activePlayer=queue[0];}
function loss(s,p,next,reason){if(!live(s.players[p]))return resume(s,next);s.phase='lose-influence';s.activePlayer=p;s.continuation=next;log(s,'loss-pending',`${s.players[p].name} must reveal an influence (${reason})`,{player:p,reason});}
function resume(s,next){
 if(finishCheck(s))return;
 if(next==='end')return endTurn(s);
 if(next==='block'){
 const a=s.pending;if(!blocks[a.type]|| (a.target!==undefined&&!live(s.players[a.target])))return resume(s,'effect');
 return window(s,'block',a.type==='foreign-aid'?others(s,a.actor):[a.target],'effect');
 }
 if(next==='effect'){
 const a=s.pending,p=s.players[a.actor];
 if(a.type==='tax')p.coins+=3;
 if(a.type==='foreign-aid')p.coins+=2;
 if(a.type==='steal'&&live(s.players[a.target])){const amount=Math.min(2,s.players[a.target].coins);s.players[a.target].coins-=amount;p.coins+=amount;}
 if(a.type==='assassinate')return loss(s,a.target,'end','assassination');
 if(a.type==='exchange'){s.exchangeCards=[...p.cards.filter(c=>!c.revealed).map(c=>c.role),s.deck.pop(),s.deck.pop()];s.phase='exchange';s.activePlayer=a.actor;return;}
 log(s,'resolved',`${p.name}'s ${a.type} resolves`,{player:a.actor,action:a.type});return endTurn(s);
 }
 throw Error('Unknown continuation');
}
export function step(state,p,action){
 const key=a=>JSON.stringify(Object.keys(a).sort().map(k=>[k,a[k]]));
 if(!legalActions(state,p).some(a=>key(a)===key(action)))throw Error('Illegal action');
 const s=structuredClone(state),q=s.players[p];
 if(s.phase==='lose-influence'){const card=q.cards[action.index];card.revealed=true;log(s,'reveal',`${q.name} reveals ${card.role}`,{player:p,role:card.role,index:action.index});resume(s,s.continuation);return s;}
 if(s.phase==='exchange'){
 const keep=action.indices.map(i=>s.exchangeCards[i]);s.deck.push(...s.exchangeCards.filter((_,i)=>!action.indices.includes(i)));shuffle(s);let i=0;q.cards=q.cards.map(c=>c.revealed?c:{role:keep[i++],revealed:false});delete s.exchangeCards;log(s,'exchange',`${q.name} exchanges cards`,{player:p});endTurn(s);return s;
 }
 if(s.phase==='action'){
 log(s,'action',`${q.name} chooses ${action.type}${action.target!==undefined?` against ${s.players[action.target].name}`:''}`,{player:p,action:action.type,...(action.target!==undefined?{target:action.target}:{})});
 s.pending={actor:p,...action,...(claims[action.type]?{role:claims[action.type]}:{})};
 if(action.type==='income'){q.coins++;endTurn(s);return s;}
 if(action.type==='coup'){q.coins-=7;loss(s,action.target,'end','coup');return s;}
 if(action.type==='assassinate')q.coins-=3;
 if(claims[action.type])window(s,'challenge',others(s,p),'block');else resume(s,'block');return s;
 }
 if(action.type==='pass'){s.queue.shift();if(s.queue.length)s.activePlayer=s.queue[0];else resume(s,s.afterWindow);return s;}
 if(action.type==='block'){
 s.pending.blocker=p;s.pending.blockRole=action.role;log(s,'block',`${q.name} claims ${action.role} to block`,{player:p,role:action.role});window(s,'block-challenge',others(s,p),'end');return s;
 }
 if(action.type==='challenge'){
 const isBlock=s.phase==='block-challenge',claimant=isBlock?s.pending.blocker:s.pending.actor,role=isBlock?s.pending.blockRole:s.pending.role,owner=s.players[claimant],index=owner.cards.findIndex(c=>!c.revealed&&c.role===role),truth=index!==-1;
 log(s,'challenge',`${q.name} challenges ${owner.name}: ${truth?'claim proved':'bluff caught'}`,{player:p,claimant,role,truth});
 if(truth){s.deck.push(role);shuffle(s);owner.cards[index].role=s.deck.pop();loss(s,p,isBlock?'end':'block','failed challenge');}
 else loss(s,claimant,isBlock?'effect':'end','caught bluff');return s;
 }
 throw Error('Unhandled action');
}
// Hand-coded, observation-only baselines. These are not trained models.
export function chooseAction(o,persona='balanced',rng=Math.random){
 const actions=o.legalActions;if(!actions.length)return null;
 const me=o.players[o.player],hand=me.cards.filter((r,i)=>!me.cardRevealed[i]),aggressive=persona==='aggressive',cautious=persona==='cautious';
 const value=r=>({duke:5,assassin:me.coins>=3?4:2,captain:4,ambassador:2,contessa:3}[r]);
 if(o.phase==='lose-influence')return [...actions].sort((a,b)=>value(me.cards[a.index])-value(me.cards[b.index]))[0];
 if(o.phase==='exchange')return [...actions].sort((a,b)=>b.indices.reduce((v,i)=>v+value(o.exchangeCards[i]),0)-a.indices.reduce((v,i)=>v+value(o.exchangeCards[i]),0))[0];
 if(o.phase==='challenge'||o.phase==='block-challenge'){
 const role=o.phase==='challenge'?o.pending.role:o.pending.blockRole;
 const known=hand.filter(r=>r===role).length+o.players.flatMap(p=>p.revealed).filter(r=>r===role).length;
 const decision=known===3||rng()<(aggressive?.18:cautious?.025:.08)?'challenge':'pass';
 return actions.find(a=>a.type===decision);
 }
 if(o.phase==='block'){const honest=actions.find(a=>a.type==='block'&&hand.includes(a.role));return honest|| (rng()<(aggressive?.45:cautious?.03:.18)?actions[1]:actions[0]);}
 const score=a=>{
 const target=o.players[a.target],pressure=target?target.coins*.12+(2-target.influence)*.7:0;
 switch(a.type){case 'coup':return 8+pressure;case 'assassinate':return (hand.includes('assassin')?7:aggressive?4.8:0)+pressure;case 'tax':return hand.includes('duke')?6:aggressive?4.5:cautious?0:3;case 'steal':return Math.min(2,target.coins)*(hand.includes('captain')?2.8:aggressive?1.9:.5);case 'exchange':return hand.every(r=>['contessa','ambassador'].includes(r))?3:0;case 'foreign-aid':return 2.4;case 'income':return 2;default:return 0;}
 };
 return actions.map(a=>({a,v:score(a)+rng()*(aggressive?2:1)})).sort((a,b)=>b.v-a.v)[0].a;
}

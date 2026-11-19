import {OPPONENTS} from './opponents.js';
import {validatePolicy} from './trainer.mjs';
const catalogue=[...OPPONENTS];
try{const saved=JSON.parse(localStorage.getItem('bluff-lab-local-policy-v1'));if(saved){validatePolicy(saved);catalogue.push({id:'local',game:'dice',name:'your local candidate',kind:'learned',description:'the linear policy you saved in the browser workshop.',scope:'two players · five dice · no wilds',warning:'local to this browser. training may make it weaker; evaluate it before drawing conclusions.'});}}catch{}
const $=id=>document.getElementById(id);
const element=(tag,text,className)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e;};
const games=[{id:'dice',name:'liar’s dice',number:'01'},{id:'coup',name:'coup',number:'02'}];
function render(){
 const filter=$('policyFilter').value,visible=catalogue.filter(o=>filter==='all'||o.kind===filter);$('roster').replaceChildren();
 $('rosterCount').textContent=`${visible.length} opponent${visible.length===1?'':'s'} shown`;
 for(const game of games){
  const entries=visible.filter(o=>o.game===game.id);if(!entries.length)continue;
  const section=element('section',undefined,`rosterGame ${game.id}Roster`),heading=element('div',undefined,'rosterHeading');
  const title=element('h2',game.name);title.id=`${game.id}-roster-title`;section.setAttribute('aria-labelledby',title.id);heading.append(element('span',game.number,'rosterNumber'),title,element('span',`${entries.length} ${entries.length===1?'policy':'policies'}`,'rosterGameCount'));section.append(heading);
  const grid=element('div',undefined,'rosterGrid');
  for(const opponent of entries){
   const card=element('article',undefined,'opponentCard'),kind=opponent.kind==='learned'?'learned policy':'hand-coded policy';
   card.append(element('span',kind,`policyBadge ${opponent.kind==='learned'?'learned':''}`),element('h3',opponent.name),element('p',opponent.description,'opponentDescription'));
   const scope=element('p',undefined,'opponentScope');scope.append(element('strong','scope'),document.createTextNode(opponent.scope));card.append(scope);
   if(opponent.warning){const warning=element('p',undefined,'opponentWarning');warning.append(element('strong','keep in mind'),document.createTextNode(opponent.warning));card.append(warning);}
   const link=element('a',`play against ${opponent.name}`,'opponentLink');
   // Restrict roster destinations to the two local tables, regardless of catalogue metadata.
   link.href=`${game.id==='dice'?'dice':'coup'}.html?agent=${encodeURIComponent(opponent.id)}`;card.append(link);grid.append(card);
  }
  section.append(grid);$('roster').append(section);
 }
 if(!visible.length)$('roster').append(element('p','no opponents match this filter.'));
}
$('policyFilter').addEventListener('change',render);render();

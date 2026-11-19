// Best-effort local persistence with cross-tab conflict detection. Never auto-overwrite a newer tab.
export function createMatchStore(key,{storage,events,onConflict=()=>{},onError=()=>{}}={}){
 if(typeof key!=='string'||!key)throw Error('storage key required');
 if(storage===undefined){try{storage=globalThis.localStorage;}catch{storage=null;}}
 if(events===undefined)events=globalThis.window;
 let last=null,paused=false;
 const error=(message='browser storage is unavailable. this match may not survive refresh; export notes or a replay before leaving.')=>onError(message);
 const listener=e=>{if((e.key===key||e.key===null)&&e.newValue!==last){paused=true;onConflict();}};
 events?.addEventListener('storage',listener);
 return {read(){try{if(!storage){error();return null;}last=storage.getItem(key);if(last===null)return null;if(last.length>2000000){error('the saved match exceeds the supported size. a fresh match will start.');return null;}try{return JSON.parse(last);}catch{error('the saved match could not be read. a fresh match will start; export future matches as a backup.');return null;}}catch{error();return null;}},write(value){if(paused)return false;try{if(!storage)throw Error('unavailable');const raw=JSON.stringify(value);if(raw.length>2000000)throw Error('save too large');storage.setItem(key,raw);last=raw;return true;}catch{error();return false;}},resume(){paused=false;},isPaused(){return paused;},dispose(){events?.removeEventListener('storage',listener);}};
}

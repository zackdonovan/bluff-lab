import {trainLocal,evaluateLocal,validatePolicy} from './trainer.mjs';
let busy=false,cancelled=false;
self.onmessage=async({data})=>{
 if(data?.type==='cancel'){cancelled=true;return;}
 if(busy){self.postMessage({type:'error',message:'a run is already active'});return;}
 if(!['train','evaluate'].includes(data?.type)){self.postMessage({type:'error',message:'unknown worker request'});return;}
 busy=true;cancelled=false;
 try{
  const progress=p=>self.postMessage({type:'progress',phase:data.type,...p});
  const result=data.type==='train'?await trainLocal({...data.config,onProgress:progress,shouldCancel:()=>cancelled}):await evaluateLocal({...data.config,onProgress:progress,shouldCancel:()=>cancelled});
  self.postMessage({type:result.cancelled?'cancelled':'complete',phase:data.type,result});
 }catch(e){self.postMessage({type:'error',message:e.message});}finally{busy=false;}
};

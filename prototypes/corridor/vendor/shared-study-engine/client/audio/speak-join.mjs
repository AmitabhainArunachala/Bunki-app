/** One request per text and voice at a time (voice plan N2-INT, 2026-11-11). A second ask for the same speech input in
 * the same voice while the first is still in flight gets the first one's reply, so the reveal and the ear (or 読む) never
 * pay twice for one sentence. Keyed the way the device clip store keys clips: the voice seed (a card voice key and its
 * bare GUID are one voice) and the speech input key. An ask that cannot be keyed goes straight through. Each caller still
 * decides for itself whether to play the shared reply. */
import {isVoiceKey,voiceSeed} from './speech-text.mjs';

export function flightKey(target,speechInput){
 const inputKey=speechInput?.inputKey;
 if(typeof target!=='string'||!target||typeof inputKey!=='string'||!inputKey)return null;
 let seed=target;
 try{if(isVoiceKey(target))seed=voiceSeed(target);}catch{return null;}
 return seed+'\n'+inputKey;
}

export function joinSpeak(speak){
 if(typeof speak!=='function')throw new TypeError('speak must be a function');
 const flights=new Map();
 const stopped=()=>({ok:false,error:'aborted'});
 function listen(flight,signal){
  if(!signal){flight.unscoped=true;return flight.promise;}
  return new Promise((resolve,reject)=>{
   const retire=()=>{
    if(!flight.listeners.delete(retire))return;
    if(!flight.listeners.size&&!flight.unscoped&&flights.get(flight.key)===flight){
     // Remove before notifying the bridge. A synchronous replacement must never join a dead ask.
     flights.delete(flight.key);
     flight.controller.abort();
    }
    resolve(stopped());
   };
   flight.listeners.add(retire);
   signal.addEventListener('abort',retire,{once:true});
   const release=()=>{
    signal.removeEventListener('abort',retire);
    return flight.listeners.delete(retire);
   };
   flight.promise.then(value=>{if(release())resolve(value);},error=>{if(release())reject(error);});
  });
 }
 return function joined(target,speechInput,options){
  const signal=options?.signal;
  if(signal?.aborted)return Promise.resolve(stopped());
  const key=flightKey(target,speechInput);
  const ask=opts=>opts===undefined?speak(target,speechInput):speak(target,speechInput,opts);
  if(key===null)return ask(options);
  const flying=flights.get(key);
  if(flying)return listen(flying,signal);
  let resolve,reject;
  const promise=new Promise((ok,fail)=>{resolve=ok;reject=fail;});
  const flight={key,promise,unscoped:false,listeners:new Set(),controller:signal?new AbortController():null};
  flights.set(key,flight);
  const first=listen(flight,signal);
  const finish=()=>{if(flights.get(key)===flight)flights.delete(key);};
  try{
   const opts=signal?{...options,signal:flight.controller.signal}:options;
   Promise.resolve(ask(opts)).then(value=>{finish();resolve(value);},error=>{finish();reject(error);});
  }catch(error){finish();reject(error);}
  return first;
 };
}

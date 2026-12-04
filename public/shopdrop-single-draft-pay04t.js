/* PAY-04T: optional, explicit single-payment draft preparation.
 * Existing order/appointment preparation is unchanged. No live payment or redirect. */
import {validPreview,fromClient} from './shopdrop-single-checkout-pay04r.js?v=04r';
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const kinds=new Set(['product','service','dispatch']);
const methods=Object.freeze({visa_debit:'CARD',visa_credit:'CARD',mastercard_debit:'CARD',mastercard_credit:'CARD',instant_eft:'OZOW',CARD:'CARD',EFT:'EFT',OZOW:'OZOW'});
const requestIds=new Map(),active=new Set(),mounted=new WeakSet(),externalListeners=new WeakMap();
const idOk=v=>typeof v==='string'&&UUID.test(v);
const integer=n=>Number.isSafeInteger(n)&&n>=0;
export function methodFor(value){return typeof value==='string'&&Object.hasOwn(methods,value)?methods[value]:null;}
export function validExpected(e){return !!e&&kinds.has(e.kind)&&idOk(e.reference_id)&&[e.payee_minor,e.commission_minor,e.courier_minor,e.total_minor].every(integer)&&e.payee_minor>0&&e.total_minor===e.payee_minor+e.commission_minor+e.courier_minor&&(e.kind==='product'?e.courier_minor>0&&typeof e.quote_reference==='string'&&!!e.quote_reference.trim()&&Date.parse(e.quote_expires_at)>Date.now():e.courier_minor===0);}
export function validDraft(d,e,method){
  if(!validExpected(e)||!['CARD','EFT','OZOW'].includes(method)||!d||d.status!=='local_session_draft_prepared'||d.kind!==e.kind||d.reference_id!==e.reference_id.toLowerCase()||!idOk(d.intent_id)||d.currency!=='ZAR'||d.total_minor!==e.total_minor||d.method!==method||typeof d.replay!=='boolean')return false;
  const expires=Date.parse(d.expires_at);
  return typeof d.expires_at==='string'&&Number.isFinite(expires)&&expires>Date.now()&&(e.kind!=='product'||expires<=Date.parse(e.quote_expires_at))&&d.payment_authorized===false&&d.provider_session_created===false&&d.payment_url===null&&d.payment_available===false&&d.provider_submission_allowed===false&&d.funds_moved===false;
}
// Same reference uses the same request ID on retries in this browser tab.
// Only an opaque UUID is retained; no token, address, amount or banking detail.
export function stableRequestId(kind,ref){
  if(!kinds.has(kind)||!idOk(ref))throw Error('Invalid checkout reference');
  const key='shopdrop-pay04t:'+kind+':'+ref.toLowerCase();
  if(requestIds.has(key))return requestIds.get(key);
  let id=null;
  try{id=sessionStorage.getItem(key);}catch(_){}
  if(!idOk(id)){
    if(typeof globalThis.crypto?.randomUUID==='function')id=globalThis.crypto.randomUUID();
    else if(typeof globalThis.crypto?.getRandomValues==='function'){
      const bytes=globalThis.crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
      const hex=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');id=hex.slice(0,8)+'-'+hex.slice(8,12)+'-'+hex.slice(12,16)+'-'+hex.slice(16,20)+'-'+hex.slice(20);
    }else throw Error('Secure request reference unavailable');
    if(!idOk(id))throw Error('Invalid request reference');
    try{sessionStorage.setItem(key,id);}catch(_){}
  }
  requestIds.set(key,id);return id;
}
export async function draftFromClient(db,body){
  if(typeof db?.functions?.invoke!=='function')throw Error('Draft unavailable');
  const {data,error}=await db.functions.invoke('shopdrop-single-checkout-draft',{body});
  if(error)throw Error('Draft unavailable');return data;
}
export {fromClient as previewFromClient};
// Used only on a customer's explicit draft request. Recheck the displayed amount
// and selected quotation first; send only references and payment method to the backend.
export async function prepareDraft(expected,method,previewRequest,draftRequest,stillCurrent){
  if(!validExpected(expected)||!['CARD','EFT','OZOW'].includes(method)||typeof previewRequest!=='function'||typeof draftRequest!=='function'||!stillCurrent())return {status:'unavailable'};
  const ref=expected.reference_id.toLowerCase(),key=expected.kind+':'+ref;
  if(active.has(key))return {status:'busy'};
  active.add(key);
  try{
    const preview=await previewRequest({kind:expected.kind,reference_id:ref});
    if(!stillCurrent())return {status:'stale'};
    if(!validPreview(preview,expected))return {status:'mismatch'};
    const body={kind:expected.kind,reference_id:ref,request_id:stableRequestId(expected.kind,ref),method};
    const d=await draftRequest(body);
    if(!stillCurrent())return {status:'stale'};
    if(!validDraft(d,expected,method))return {status:'unavailable'};
    return {status:'prepared'};
  }catch(_){return {status:stillCurrent()?'unavailable':'stale'};}
  finally{active.delete(key);}
}
// The extra control is supplemental; it cannot enable or submit the original payment button.
// Products reuse the existing method selector. Services and transport get a local selector.
export function mountDraft(host,expected,previewRequest,draftRequest,stillCurrent,existingSelect=null){
  if(!host?.isConnected||mounted.has(host)||!validExpected(expected)||!stillCurrent())return false;
  const make=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
  const section=make('div');section.className='shopdrop-draft-pay04t';section.style.marginTop='12px';
  const label=make('label','Payment method for draft');
  let select=existingSelect;
  if(expected.kind==='product'&&!select)return false;
  if(!select){
    select=make('select');select.setAttribute('aria-label','Payment method for draft');
    for(const [value,title] of [['','Select payment method'],['visa_debit','Visa debit card'],['visa_credit','Visa credit card'],['mastercard_debit','Mastercard debit card'],['mastercard_credit','Mastercard credit card'],['instant_eft','Instant EFT (secure bank payment)']]){
      const o=make('option',title);o.value=value;select.append(o);
    }
    select.value='';label.append(select);section.append(label);
  }
  const button=make('button','Prepare payment draft (no charge)');button.type='button';
  const note=make('p','Payment provider activation is pending. This is preparation only. No money can be collected.');note.className='muted';note.setAttribute('role','status');note.setAttribute('aria-live','polite');
  section.append(button,note);host.append(section);mounted.add(host);
  let busy=false,prepared=false;
  const current=()=>section.isConnected&&stillCurrent()===true;
  const chosen=()=>methodFor(select.value);
  const controls=()=>{button.disabled=busy||prepared||!current()||!chosen()||select.disabled;};
  // Observe the existing selector only while this mounted section exists.
  // A removed checkout's listener cleans itself up on the next change.
  const onChange=()=>{if(!section.isConnected){select.removeEventListener('change',onChange);return;}controls();};
  if(existingSelect){const previous=externalListeners.get(select);if(previous)select.removeEventListener('change',previous);externalListeners.set(select,onChange);}
  select.addEventListener('change',onChange);
  button.addEventListener('click',async()=>{
    if(busy||prepared||!current()||select.disabled)return;
    const method=chosen();if(!method)return;
    busy=true;controls();note.textContent='Checking and preparing the single-payment draft. No money will be collected.';
    try{
      const result=await prepareDraft(expected,method,previewRequest,draftRequest,()=>current()&&chosen()===method&&!select.disabled);
      if(!current())return;
      if(result.status==='prepared'){prepared=true;note.textContent='Single-payment draft prepared. No money has been collected.';}
      else if(result.status==='mismatch')note.textContent='Checkout details changed. Refresh and review the total. No payment has been made.';
      else if(result.status==='stale')note.textContent='Payment selection changed. Review your checkout before trying again. No money has been collected.';
      else if(result.status==='busy')note.textContent='A draft request is already in progress. No money has been collected.';
      else note.textContent='Draft preparation is not available yet. No payment can be made. Please retry after provider activation.';
    }finally{busy=false;controls();}
  });
  controls();return true;
}

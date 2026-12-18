/* SPECIAL-ADVERT-QUALITY-04: isolated support for service/transport/private sale forms. */
(function(root){
'use strict';
const MAX=10485760;
const units=new Set(['hour','half_day','day','night','week','month','kilometre','trip','load','visit','job','square_metre']);
function minor(raw,max=999999999999){
 const v=String(raw??'').trim().replace(',','.');
 if(!/^\d{1,10}(?:\.\d{1,2})?$/.test(v))return null;
 const [a,b='']=v.split('.'),n=Number(a)*100+Number((b+'00').slice(0,2));
 return Number.isSafeInteger(n)&&n>0&&n<=max?n:null;
}
function amount(raw,max){const n=minor(raw,max);if(n===null)throw Error('Enter a positive rand amount with no more than two decimal places.');return n/100;}
function withPrimaryRate(rates,primary){
 const list=rates.map(r=>({...r}));
 // Legacy service units gig/event/treatment are not part of the booking-rate schema.
 // Preserve those existing advertised prices; never invent a different unit.
 if(!primary||!units.has(primary.pricing_unit))return list;
 const cents=minor(primary.price_zar),minimum=Number(primary.minimum_units);
 if(cents===null||!Number.isFinite(minimum)||minimum<=0||minimum>100000)throw Error('Enter a valid primary price and minimum booking.');
 const existing=list.find(r=>r.pricing_unit===primary.pricing_unit);
 if(existing){if(minor(existing.price_zar)!==cents)throw Error('The main price and additional price for the same unit must match.');existing.minimum_units=minimum;}
 else list.unshift({pricing_unit:primary.pricing_unit,price_zar:cents/100,minimum_units:minimum,booking_duration_minutes:null,max_concurrent_bookings:null});
 return list;
}
function verifyRates(expected,actual){
 if(!Array.isArray(actual)||actual.length!==expected.length)return false;
 const rest=actual.slice();
 for(const e of expected){const i=rest.findIndex(r=>r.pricing_unit===e.pricing_unit&&minor(r.price_zar)!==null&&minor(r.price_zar)===minor(e.price_zar)&&Number(r.minimum_units)===Number(e.minimum_units));if(i<0)return false;rest.splice(i,1);}
 return rest.length===0;
}
function errorStage(error){
 const code=String(error?.statusCode??error?.status??error?.code??'');
 if(['401','403','42501','PGRST301'].includes(code))return 'Account or storage permission could not be confirmed. Check your sign-in and retry; do not create a duplicate advertisement.';
 if(code==='413')return 'The photograph exceeds the storage size limit.';
 if(code==='409'||code==='23505')return 'This photograph or slot may already be saved. Keep the advertisement reference.';
 if(code==='429')return 'The service is busy. Retry after the current request finishes.';
 if(/^5\d\d$/.test(code))return 'The storage service returned a temporary error.';
 return 'Check the connection and retry using the existing advertisement reference.';
}
async function prepare(file,reader=root.ShopDropSharedPhotoReader){
 if(!reader?.readOriginal)throw Error('Photograph reader unavailable. Refresh the page.');
 const p=await reader.readOriginal(file);
 if(!p?.blob||!['image/jpeg','image/png','image/webp'].includes(p.mime)||p.blob.type!==p.mime||p.blob.size<1||p.blob.size>MAX)throw Error('Photograph preparation could not be verified.');
 return p;
}
async function selectFiles(files,available,{reader=root.ShopDropSharedPhotoReader,progress=()=>{},FileCtor=root.File}={}){
 const input=Array.from(files||[]),selected=[],errors=[];
 for(let i=0;i<input.length;i++){
  if(selected.length>=available){errors.push('Maximum six photographs.');break;}
  progress(i+1,input.length);
  try{const p=await prepare(input[i],reader);selected.push(new FileCtor([p.blob],'advert-photo-'+(i+1)+'.'+p.extension,{type:p.mime}));}
  catch(e){errors.push('Photo '+(i+1)+': '+(e?.message||'Could not read this photograph.'));}
 }
 return {selected,errors};
}
const previews=new WeakMap();
function syncPreview(label,lists,locked,onRemove){
 if(!label||!label.ownerDocument)return;
 const doc=label.ownerDocument;
 let state=previews.get(label);
 if(!state){const host=doc.createElement('div');host.setAttribute('aria-label','Selected advertisement photographs');host.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:8px;margin:8px 0';label.after(host);state={host,urls:new Map()};previews.set(label,state);}
 const files=lists.flat();
 for(const [file,url] of state.urls)if(!files.includes(file)){URL.revokeObjectURL(url);state.urls.delete(file);}
 state.host.replaceChildren();state.host.hidden=!files.length;state.host.style.display=files.length?'grid':'none';
 for(const list of lists)for(const file of list){
  let url=state.urls.get(file);if(!url){url=URL.createObjectURL(file);state.urls.set(file,url);}
  const card=doc.createElement('div');card.style.cssText='min-width:0;padding:5px;border:1px solid #bad5c3;border-radius:8px;background:rgba(235,248,235,.9)';
  const img=doc.createElement('img');img.src=url;img.alt='Selected photograph';img.loading='lazy';img.style.cssText='display:block;width:100%;height:90px;object-fit:contain';
  const b=doc.createElement('button');b.type='button';b.textContent='Remove photo';b.disabled=locked();b.style.cssText='display:block;width:100%;margin-top:5px;min-height:36px';
  b.onclick=()=>{if(locked())return;const i=list.indexOf(file);if(i>=0){list.splice(i,1);onRemove();}};
  card.append(img,b);state.host.append(card);
 }
}
function decimalField(input,max=999999999999){
 if(!input||input.dataset.sdExact04)return;
 input.type='text';input.inputMode='decimal';input.dataset.sdExact04='1';input.dataset.shopdropExactRate='1';
 function check(){const raw=input.value.trim();input.setCustomValidity(raw&&minor(raw,max)===null?'Enter a positive amount with at most two decimal places.':'');}
 input.addEventListener('input',check);input.addEventListener('change',()=>{check();const n=minor(input.value,max);if(n!==null)input.value=(n/100).toFixed(2);});check();
}
function mountFields(doc){
 const main=doc.getElementById('sp');if(main){decimalField(main);const unit=doc.getElementById('su');if(unit){const note=doc.createElement('small');note.style.display='block';main.after(note);const refresh=()=>{note.textContent=units.has(unit.value)?'':'This rate is displayed on the advertisement. Add a supported booking rate for customers to select.';};unit.addEventListener('change',refresh);refresh();}}
 const host=doc.getElementById('shopdropExtraServiceRates');if(host){for(const e of host.querySelectorAll('input[aria-label$=" price"]'))decimalField(e);}
 const draft=doc.getElementById('advertForm')?.querySelector('#price');if(draft)decimalField(draft,doc.body.dataset.division==='vehicles'?10000000:100000000000);
}
const api={minor,amount,withPrimaryRate,verifyRates,errorStage,prepare,selectFiles,syncPreview,decimalField};
if(typeof module==='object'&&module.exports)module.exports=api;
else{root.ShopDropSpecialAdvertQuality04=Object.freeze(api);if(root.document){const start=()=>mountFields(root.document);if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',()=>queueMicrotask(start),{once:true});else queueMicrotask(start);}}
})(typeof window==='undefined'?globalThis:window);

/* SERVICE-GALLERY-DISPLAY-04: fill existing service photo slots; never change catalogue layout. */
(function(root){
'use strict';
const BASE='https://dtkdvvxpwonywtsgqmdx.supabase.co';
const KEY='sb_publishable_yHOcyzuuSWDzshhcAF9N8Q_7JiGFq2q';
const BUCKET='shopdrop-service-ad-gallery',PREFIX='/storage/v1/object/sign/'+BUCKET+'/';
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const headers={apikey:KEY,Accept:'application/json'};
function pathFor(row,id){
 if(!UUID.test(id)||row?.service_id!==id||row.storage_bucket!==BUCKET||!Number.isInteger(row.photo_position)||row.photo_position<1||row.photo_position>6)return null;
 const parts=String(row.storage_path||'').split('/');
 if(parts.length!==3||!UUID.test(parts[0])||parts[1]!==id||!/^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.(?:jpg|jpeg|png|webp)$/i.test(parts[2]))return null;
 return parts.map(encodeURIComponent).join('/');
}
function signedURL(value,path){
 if(typeof value!=='string'||!value)throw Error('No signed photograph URL');
 const raw=value.startsWith('/object/')?'/storage/v1'+value:value.startsWith('object/')?'/storage/v1/'+value:value;
 const u=new URL(raw,BASE);
 if(u.origin!==BASE||u.username||u.password||u.pathname!==PREFIX+path||!u.searchParams.get('token'))throw Error('Invalid signed photograph URL');return u.href;
}
async function metadata(ids,fetchImpl=root.fetch.bind(root)){
 if(!ids.length||ids.length>50||ids.some(id=>!UUID.test(id)))throw Error('Invalid service references');
 const q=new URLSearchParams({select:'service_id,photo_position,storage_bucket,storage_path',service_id:'in.('+ids.join(',')+')',order:'photo_position.asc',limit:String(ids.length*6)});
 const r=await fetchImpl(BASE+'/rest/v1/shopdrop_public_service_ad_photos_03?'+q,{headers,credentials:'omit',cache:'no-store'});
 if(!r.ok)throw Error('Service gallery unavailable');const rows=await r.json();if(!Array.isArray(rows)||rows.length>ids.length*6)throw Error('Invalid gallery response');return rows.filter(x=>ids.includes(x.service_id)&&pathFor(x,x.service_id));
}
async function sign(row,id,fetchImpl=root.fetch.bind(root)){
 const path=pathFor(row,id);if(!path)throw Error('Invalid service photograph');
 const r=await fetchImpl(BASE+PREFIX+path,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({expiresIn:3600}),credentials:'omit',cache:'no-store'});
 if(!r.ok)throw Error('Service photograph unavailable');const d=await r.json();return signedURL(d.signedURL??d.signedUrl,path);
}
function mount(doc){
 const seen=new WeakSet();let scheduled=false;
 const pending=new Map(),active=new Map();let count=0;
 const node=(t,c)=>{const el=doc.createElement(t);if(c)el.className=c;return el;};
 const cache=new Map();
 function signCached(row,id){const path=pathFor(row,id);if(!path)return Promise.reject(Error('Invalid path'));const old=cache.get(path);if(old&&Date.now()-old.time<3300000)return old.promise;const promise=sign(row,id).catch(e=>{cache.delete(path);throw e;});cache.set(path,{time:Date.now(),promise});if(cache.size>200)cache.delete(cache.keys().next().value);return promise;}
 function image(url,title,detail){const img=node('img');img.src=url;img.alt=title;img.loading=detail?'eager':'lazy';img.decoding='async';img.referrerPolicy='no-referrer';return img;}
 async function fill(el,id,rows,detail){
  const frame=detail?el.querySelector('.sdDetailPhoto02'):el.querySelector('.sdcompact-photo');if(!frame||frame.querySelector('img')||!rows.length)return;
  if(!detail){const url=await signCached(rows[0],id);if(!el.isConnected||frame.querySelector('img'))return;const img=image(url,el.querySelector('.sdcompact-name')?.textContent||'Service photograph',false);img.onerror=()=>img.remove();frame.append(img);return;}
  const values=await Promise.allSettled(rows.map(r=>signCached(r,id)));if(!el.isConnected||frame.querySelector('img'))return;
  const gallery=node('div','sdDetailGallery02');let i=0;
  for(const result of values){if(result.status!=='fulfilled')continue;const fig=node('figure'),a=node('a');a.href=result.value;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';a.setAttribute('aria-label','Open full service photograph '+(++i));const img=image(result.value,'Service photograph '+i,true);img.onerror=()=>{a.remove();fig.textContent='Photograph unavailable';};a.append(img);fig.append(a);gallery.append(fig);}
  if(gallery.childElementCount)frame.replaceChildren(gallery);
 }
 function pump(){while(count<4&&pending.size){const [el,task]=pending.entries().next().value;pending.delete(el);if(!el.isConnected)continue;count++;fill(el,task.id,task.rows,task.detail).catch(()=>{}).finally(()=>{count--;pump();});}}
 const observer=typeof root.IntersectionObserver==='function'?new root.IntersectionObserver(entries=>{for(const e of entries){if(!e.isIntersecting)continue;observer.unobserve(e.target);const task=active.get(e.target);active.delete(e.target);if(task)pending.set(e.target,task);}pump();},{rootMargin:'160px'}):null;
 async function scan(){
  scheduled=false;
  for(const el of active.keys())if(!el.isConnected){observer?.unobserve(el);active.delete(el);}
  const items=[];for(const el of doc.querySelectorAll('a.sdcompact-tile[data-compact-kind="service"],#results article.result[data-service-id]')){
   const detail=el.matches('article'),id=detail?el.dataset.serviceId:el.dataset.compactId;
   if(seen.has(el)||!UUID.test(id||'')||!el.querySelector(detail?'.sdDetailPhoto02':'.sdcompact-photo'))continue;
   seen.add(el);if(el.querySelector(detail?'.sdDetailPhoto02 img':'.sdcompact-photo img'))continue;items.push({el,id,detail});
  }
  for(let i=0;i<items.length;i+=50){const batch=items.slice(i,i+50);try{const rows=await metadata([...new Set(batch.map(x=>x.id))]);for(const x of batch){const task={...x,rows:rows.filter(r=>r.service_id===x.id).sort((a,b)=>a.photo_position-b.photo_position)};if(!task.rows.length||!x.el.isConnected)continue;if(observer&&!x.detail){active.set(x.el,task);observer.observe(x.el);}else pending.set(x.el,task);}pump();}catch{/* Keep original placeholder; refresh retries. */}}
 }
 function schedule(){if(!scheduled){scheduled=true;queueMicrotask(scan);}}
 new MutationObserver(schedule).observe(doc.body,{childList:true,subtree:true});schedule();
 root.addEventListener('pagehide',()=>{observer?.disconnect();pending.clear();active.clear();},{once:true});
}
if(typeof module==='object'&&module.exports)module.exports={pathFor,signedURL,metadata,sign};else if(root.document){if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',()=>mount(root.document),{once:true});else mount(root.document);}
})(typeof window==='undefined'?globalThis:window);

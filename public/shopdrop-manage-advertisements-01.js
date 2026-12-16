/* ADVERT-REMOVE-01: owner-only management; no direct database writes. */
(function(){
'use strict';
const BASE='https://dtkdvvxpwonywtsgqmdx.supabase.co';
const KEY='sb_publishable_yHOcyzuuSWDzshhcAF9N8Q_7JiGFq2q';
const PAGE=24;
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
const configs=Object.freeze({
 product:{table:'products',owner:'seller_id',fields:'id,seller_id,title,category,subcategory,price,currency,quantity,listing_status,listing_reference,created_at',title:'title',ref:'listing_reference',photoTable:'listing_images',photoId:'product_id',bucket:'listing-images',position:'image_position'},
 service:{table:'services',owner:'provider_id',fields:'id,provider_id,title,category,subcategory,base_town,base_province,price,currency,listing_status,listing_public_number,created_at',title:'title',ref:'listing_public_number',photoTable:'shopdrop_service_ad_photos',photoId:'service_id',bucket:'shopdrop-service-ad-gallery',position:'photo_position'},
 transport:{table:'shopdrop_vehicle_adverts',owner:'provider_id',fields:'id,provider_id,vehicle_title,vehicle_type,dispatch_category,dispatch_subtype,base_town,base_province,listing_status,listing_public_number,created_at',title:'vehicle_title',ref:'listing_public_number',photoTable:'shopdrop_vehicle_ad_photos',photoId:'vehicle_advert_id',bucket:'shopdrop-vehicle-ad-gallery',position:'photo_position'}
});
const removable=new Set(['active','approved','pending','draft','sold']);
const messages=Object.freeze({transaction_in_progress:'This advertisement has an active reservation, sale or booking. Finish or resolve it before removing the advertisement.',listing_locked:'This advertisement is restricted or under review. It cannot be removed here.',advertisement_unavailable:'This advertisement is no longer available to your account. Refresh the list.',sign_in_required:'Sign in again before removing an advertisement.',authentication_unavailable:'Authentication is temporarily unavailable. Please try again.',invalid_request:'The removal request was not valid. Refresh the page.',removal_unconfirmed:'Removal could not be confirmed. Refresh to check its status before trying again.'});
const $=id=>document.getElementById(id);
const kind=$('manageKind01'),refresh=$('manageRefresh01'),status=$('manageStatus01'),list=$('manageList01'),more=$('manageMore01'),signIn=$('manageSignIn01');
if(!kind||!refresh||!status||!list||!more||!signIn)return;
const el=(tag,t)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
const labels={active:'Published',approved:'Published',pending:'Unfinished / pending',draft:'Draft',sold:'Sold',archived:'Removed from public listings',suspended:'Suspended',rejected:'Rejected'};
let clientPromise,watching=false,owner=null,epoch=0,offset=0,busy=false,hasMore=false,ready=false,visibleKind='product';
const rowsById=new Map();
function controls(){kind.disabled=busy||!ready;refresh.disabled=busy;more.disabled=busy||!ready;more.hidden=!hasMore||!ready;for(const r of rowsById.values())r.button.disabled=busy||!ready;}
function wipe(){epoch++;owner=null;offset=0;hasMore=false;ready=false;rowsById.clear();list.replaceChildren();controls();}
function needSignIn(){const e=Error('sign_in_required');e.auth=true;return e;}
function signedOut(text){wipe();signIn.hidden=false;status.textContent=text||'Please sign in, then open Manage My Advertisements from My Account or My Product Advertisements.';}
async function session(){
 if(!clientPromise)clientPromise=import('https://esm.sh/@supabase/supabase-js@2.49.4').then(({createClient})=>createClient(BASE,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}})).catch(e=>{clientPromise=undefined;throw e;});
 const db=await clientPromise;
 if(!watching){watching=true;db.auth.onAuthStateChange((event,s)=>{if(event==='SIGNED_OUT'||(owner&&s?.user?.id!==owner))signedOut('Your sign-in changed. Sign in again or refresh.');});}
 const checked=await (await import('./shopdrop-auth-session-01.js?v=01')).verifiedSession(db);
 if(checked.state==='temporary')throw Object.assign(Error('Authentication temporarily unavailable'),{temporaryAuth:true});
 if(checked.state!=='ok'||!uuid(checked.user?.id)||checked.user.is_anonymous===true)throw needSignIn();
 return {db,uid:checked.user.id,token:checked.token};
}
function ownerQuery(db,uid,k,from){if(!uuid(uid)||!Object.hasOwn(configs,k)||!Number.isSafeInteger(from)||from<0)throw Error('Invalid advertisement request');const c=configs[k];return db.from(c.table).select(c.fields).eq(c.owner,uid).order('created_at',{ascending:false}).order('id',{ascending:true}).range(from,from+PAGE-1);}
function safePath(path){return typeof path==='string'&&path.length>0&&path.length<1000&&!path.startsWith('/')&&!/[\\\x00-\x1f]/.test(path)&&path.split('/').every(p=>p!==''&&p!=='.'&&p!=='..');}
async function photos(db,k,rows,uid){
 const result=new Map(),c=configs[k],ids=rows.filter(r=>r.listing_status!=='archived').map(r=>r.id);
 if(!ids.length)return result;
 try{
  const {data,error}=await db.from(c.photoTable).select(c.photoId+',storage_bucket,storage_path,'+c.position+(k==='product'?',is_primary':'')).in(c.photoId,ids).order(c.position,{ascending:true});
  if(error||!Array.isArray(data))return result;
  const choices=new Map();
  for(const p of data){const id=p[c.photoId];if(!ids.includes(id)||p.storage_bucket!==c.bucket||!safePath(p.storage_path))continue;if(k!=='product'&&!p.storage_path.startsWith(uid+'/'+id+'/'))continue;if(!choices.has(id)||(k==='product'&&p.is_primary===true&&choices.get(id).is_primary!==true))choices.set(id,p);}
  if(k==='product'){for(const [id,p] of choices)result.set(id,BASE+'/storage/v1/object/public/listing-images/'+p.storage_path.split('/').map(encodeURIComponent).join('/'));}
  else{await Promise.all([...choices].map(async([id,p])=>{try{const {data,error}=await db.storage.from(c.bucket).createSignedUrl(p.storage_path,120);if(error||!data?.signedUrl)return;const u=new URL(data.signedUrl);if(u.origin===BASE&&u.pathname.startsWith('/storage/v1/object/sign/'+c.bucket+'/'))result.set(id,u.href);}catch{}}));}
 }catch{}return result;
}
function titleOf(p,k){return String(p[configs[k].title]||'Advertisement');}
function card(p,k,photo){
 const article=el('article'),title=titleOf(p,k),state=el('p','Status: '+(labels[p.listing_status]||String(p.listing_status||'Unavailable'))),message=el('p');message.className='manage-result';message.setAttribute('role','status');
 if(photo){const img=el('img');img.src=photo;img.alt='Photograph of '+title;img.loading='lazy';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>img.remove(),{once:true});article.append(img);}
 article.append(el('h2',title));const ref=p[configs[k].ref];if(ref!==null&&ref!==undefined&&String(ref))article.append(el('p','Advertisement reference: '+String(ref)));
 const detail=[p.category||p.dispatch_category||p.vehicle_type,p.subcategory||p.dispatch_subtype,p.base_town,p.base_province].filter(Boolean).join(' · ');if(detail)article.append(el('p',detail));
 if(k==='product')article.append(el('p','Quantity: '+String(p.quantity??'Unavailable')));
 if(p.price!=null&&p.currency==='ZAR'&&Number.isFinite(Number(p.price)))article.append(el('p','Advertised price: '+new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(Number(p.price))));
 article.append(state,message);
 const button=el('button','Remove Advertisement');button.type='button';button.className='manage-remove';button.disabled=true;button.hidden=!removable.has(p.listing_status);
 if(!button.hidden)button.addEventListener('click',()=>remove(p,k));
 article.append(button);rowsById.set(p.id,{article,state,message,button,p});return article;
}
async function load(append=false){
 if(busy)return;busy=true;
 if(!append){wipe();visibleKind=Object.hasOwn(configs,kind.value)?kind.value:'product';}
 const generation=epoch,k=visibleKind,from=offset;controls();status.textContent='Checking your advertisements…';
 try{
  const {db,uid}=await session();if(generation!==epoch)return;
  if(owner&&owner!==uid){signedOut();return;}owner=uid;signIn.hidden=true;
  const {data,error}=await ownerQuery(db,uid,k,from);if(generation!==epoch)return;
  if(error||!Array.isArray(data)||data.some(p=>!uuid(p.id)||p[configs[k].owner]!==uid))throw Error('Advertisements unavailable');
  const pictures=await photos(db,k,data,uid);if(generation!==epoch||owner!==uid)return;
  for(const p of data)if(!rowsById.has(p.id))list.append(card(p,k,pictures.get(p.id)));
  offset=from+data.length;hasMore=data.length===PAGE;ready=true;status.textContent=offset?rowsById.size+' of your advertisement(s) displayed.':'You have no advertisements in this division.';
 }catch(e){if(generation!==epoch)return;if(e.auth)signedOut();else{wipe();signIn.hidden=true;status.textContent=e.temporaryAuth?'Your sign-in could not be verified temporarily. Refresh to try again.':'Your advertisements are temporarily unavailable. Refresh to try again.';}}
 finally{busy=false;controls();}
}
async function requestRemoval(token,k,id){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),35000);
 try{const response=await fetch(BASE+'/functions/v1/shopdrop-advert-remove-01',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({kind:k,advert_id:id}),cache:'no-store',redirect:'error',signal:ctrl.signal});let data;try{data=await response.json();}catch{return {ok:false,code:response.status===401?'sign_in_required':'removal_unconfirmed'};}
 if(response.ok&&data?.ok===true&&data.listing_status==='archived'&&['removed','already_removed'].includes(data.code))return {ok:true,code:data.code};
 if(response.status===401)return {ok:false,code:'sign_in_required'};
 return {ok:false,code:data?.ok===false&&Object.hasOwn(messages,data.code)?data.code:'removal_unconfirmed'};
 }catch{return {ok:false,code:'removal_unconfirmed'};}finally{clearTimeout(timer);}
}
async function remove(p,k){
 if(busy||!ready||visibleKind!==k||!owner||!uuid(p.id)||!removable.has(p.listing_status))return;
 const row=rowsById.get(p.id);if(!row||row.p!==p||p[configs[k].owner]!==owner)return;
 if(!window.confirm('Remove this advertisement from public listings?\n\n'+titleOf(p,k)+'\n\nExisting records will be retained.'))return;
 busy=true;controls();row.message.textContent='Checking and removing your advertisement…';const generation=epoch,expected=owner;
 try{const {uid,token}=await session();if(generation!==epoch)return;if(uid!==expected){signedOut();return;}
 const result=await requestRemoval(token,k,p.id);if(generation!==epoch||owner!==expected)return;
 if(result.ok){p.listing_status='archived';row.state.textContent='Status: Removed from public listings';row.button.hidden=true;row.article.querySelector('img')?.remove();row.message.textContent='Advertisement removed successfully. Existing records have been retained.';}
 else if(result.code==='sign_in_required'){
  const fresh=await session();if(generation!==epoch||owner!==expected)return;
  if(fresh.uid!==expected){signedOut();return;}
  row.message.textContent='Your sign-in is still valid. Removal could not be confirmed. Refresh to check the advertisement before trying again.';
 }
 else row.message.textContent=messages[result.code]||messages.removal_unconfirmed;
 }catch(e){if(generation===epoch){if(e.auth)signedOut();else row.message.textContent=e.temporaryAuth?'Your sign-in could not be verified temporarily. Refresh to check the advertisement before trying again.':messages.removal_unconfirmed;}}
 finally{busy=false;controls();}
}
const initial=new URLSearchParams(location.search).get('kind');if(initial&&Object.hasOwn(configs,initial))kind.value=initial;
kind.addEventListener('change',()=>load());refresh.addEventListener('click',()=>load());more.addEventListener('click',()=>load(true));window.addEventListener('pagehide',wipe);window.addEventListener('pageshow',e=>{if(e.persisted&&!busy)load();});load();
})();

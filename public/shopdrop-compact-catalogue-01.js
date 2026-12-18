/* SHOPDROP COMPACT-CATALOGUE-01: public, read-only catalogue presentation. */
(function(root){
'use strict';
const BASE='https://dtkdvvxpwonywtsgqmdx.supabase.co';
const KEY='sb_publishable_yHOcyzuuSWDzshhcAF9N8Q_7JiGFq2q'; // Existing publishable key, never service-role.
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const STAMP=/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})$/i;
const PAGE=24;
const headers={apikey:KEY,Accept:'application/json'};
const sources={
 product:{table:'products',select:'id,title,description,price,currency,condition,category,subcategory,location,created_at',filter:{listing_status:'eq.active',quantity:'gt.0',country_code:'eq.ZA'},title:'title',description:'description'},
 service:{table:'services',select:'id,title,description,price,currency,category,subcategory,pricing_unit,base_town,base_province,service_photo_url,created_at',filter:{listing_status:'eq.approved',country_code:'eq.ZA'},title:'title',description:'description'},
 transport:{table:'shopdrop_public_vehicle_adverts',select:'id,vehicle_title,vehicle_description,vehicle_type,base_town,base_province,created_at',filter:{},title:'vehicle_title',description:'vehicle_description'}
};
function validId(id){return typeof id==='string'&&UUID.test(id);}
function safePath(value){return typeof value==='string'&&value.length>0&&value.length<=2048&&!/[\\\x00-\x1f\x7f]/.test(value)&&!value.split('/').some(p=>!p||p==='.'||p==='..')?value.split('/').map(encodeURIComponent).join('/'):null;}
function cursor(row){if(!validId(row?.id)||!STAMP.test(row?.created_at||'')||!Number.isFinite(Date.parse(row.created_at)))throw Error('Invalid public advertisement reference');return {id:row.id,created_at:row.created_at};}
function newest(a,b){return Date.parse(b.created_at)-Date.parse(a.created_at)||String(b.created_at).localeCompare(String(a.created_at))||b.id.localeCompare(a.id)||a.kind.localeCompare(b.kind);}
function pageParams(kind,after,term=''){
 const s=sources[kind];if(!s)throw Error('Unknown catalogue');
 const p=new URLSearchParams({select:s.select,...s.filter,order:'created_at.desc,id.desc',limit:String(PAGE)});
 const q=String(term||'').replace(/[(),.*%"'\\]/g,' ').trim().slice(0,100);
 const t=q?'('+s.title+'.ilike.*'+q+'*,'+s.description+'.ilike.*'+q+'*)':'';
 const next=after?'(created_at.lt.'+cursor(after).created_at+',and(created_at.eq.'+after.created_at+',id.lt.'+after.id+'))':'';
 if(t&&next)p.set('and','(or'+t+',or'+next+')');else if(t||next)p.set('or',t||next);
 return p;
}
async function request(path,body,fetchImpl=root.fetch.bind(root)){
 const options={headers,credentials:'omit',cache:'no-store'};
 if(body!==undefined)Object.assign(options,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const res=await fetchImpl(BASE+path,options);if(!res.ok)throw Error('Public catalogue temporarily unavailable');return res.json();
}
async function rows(path,body,fetchImpl){const data=await request(path,body,fetchImpl);if(!Array.isArray(data))throw Error('Invalid public catalogue response');return data;}
function amount(value,currency='ZAR'){
 if(value===null||value===undefined||value===''||!Number.isFinite(Number(value))||Number(value)<=0)return 'Price not supplied';
 return new Intl.NumberFormat('en-ZA',{style:'currency',currency:/^[A-Z]{3}$/.test(currency||'')?currency:'ZAR'}).format(Number(value));
}
function rateLabel(rates){
 const valid=(Array.isArray(rates)?rates:[]).filter(r=>Number(r.price_zar)>0&&Number.isFinite(Number(r.price_zar))&&typeof r.pricing_unit==='string'&&r.pricing_unit.trim()).sort((a,b)=>Number(a.price_zar)-Number(b.price_zar));
 return valid.length?(valid.length>1?'From ':'')+amount(valid[0].price_zar)+' / '+valid[0].pricing_unit.replaceAll('_',' '):'Price not supplied';
}
function publicPhoto(value){try{const u=new URL(value);return u.origin===BASE&&u.pathname.startsWith('/storage/v1/object/public/')?u.href:null;}catch{return null;}}
function productPhoto(row){const path=safePath(row?.storage_path);return row?.storage_bucket==='listing-images'&&path?BASE+'/storage/v1/object/public/listing-images/'+path:null;}
function signedURL(value){
 if(typeof value!=='string'||!value)throw Error('No signed photograph URL');
 const normalized=value.startsWith('/object/')?'/storage/v1'+value:value.startsWith('object/')?'/storage/v1/'+value:value;
 const u=new URL(normalized,BASE);
 if(u.origin!==BASE||!u.pathname.startsWith('/storage/v1/object/sign/shopdrop-vehicle-ad-gallery/'))throw Error('Untrusted photograph URL');return u.href;
}
async function signTransportPhoto(photo,fetchImpl){const path=safePath(photo?.path??photo?.storage_path);if((photo?.bucket??photo?.storage_bucket)!=='shopdrop-vehicle-ad-gallery'||!path)throw Error('Invalid photograph metadata');const data=await request('/storage/v1/object/sign/shopdrop-vehicle-ad-gallery/'+path,{expiresIn:3600},fetchImpl);return signedURL(data?.signedURL??data?.signedUrl);}
function link(kind,id){if(!validId(id))throw Error('Invalid listing ID');const p=encodeURIComponent(id);return kind==='product'?'./product.html?id='+p+'#shopdropProductPhotos01':kind==='service'?'./services.html?view=advertisement&advert='+p+'#sdServiceAdvertPhoto02':kind==='transport'?'./transport-results.html?advert_id='+p+'#sdTransportAdvertPhotos02':null;}
// Keep the existing public feeds. Group by actual recorded categories and hire arrangement.
const divisionGroups=Object.freeze([
 {id:'new',label:'New Products',kind:'product'},
 {id:'preowned',label:'Second-Hand & Pre-Owned',kind:'product'},
 {id:'handmade',label:'Arts, Crafts & Handmade / Homemade',kind:'product'},
 {id:'other-products',label:'Other Products',kind:'product',optional:true},
 {id:'service',label:'Other Services',kind:'service'},
 {id:'pet-services',label:'Pet Services',kind:'service'},
 {id:'transport',label:'Transport Services',kind:'transport'},
 {id:'equipment',label:'Equipment Hire',kind:'transport'},
 {id:'transport-other',label:'Other Transport / Equipment advertisements',kind:'transport',optional:true},
 {id:'pets',label:'Pets & Livestock',href:'./pets-livestock.html#animalTypes'},
 {id:'vehicle-sales',label:'Vehicle Sales',href:'./affordable-vehicles.html#vehicleTypes'}
]);
function groupFor(kind,row){
 if(kind==='product'){
  if(/handmade|homemade/i.test([row.category,row.subcategory].filter(Boolean).join(' ')))return 'handmade';
  const condition=String(row.condition||'').toLowerCase();
  return condition==='new'?'new':['used','like_new','refurbished','preowned','pre-owned','second-hand'].includes(condition)?'preowned':'other-products';
 }
 if(kind==='service')return /^(pet services|animal services)$/i.test(String(row.category||'').trim())||/\b(pet|pets|animal|animals)\b/i.test(row.subcategory||'')?'pet-services':'service';
 if(kind==='transport'){
  const arrangement=String(row.hire_arrangement||'').toLowerCase();
  return arrangement==='transport'?'transport':arrangement.startsWith('hire_')?'equipment':'transport-other';
 }
 return null;
}
function serviceKind(row){return groupFor('service',row)==='pet-services'?'Pet Services':'Other Services';}
function item(kind,row){
 if(!validId(row.id))return null;
 const location=[row.base_town,row.base_province].filter(Boolean).join(', ')||row.location||'';
 if(kind==='product')return {kind,id:row.id,title:row.title||'Product advertisement',division:'Products',group:groupFor(kind,row),area:row.location||'',price:amount(row.price,row.currency),photo:null};
 if(kind==='service')return {kind,id:row.id,title:row.title||'Service advertisement',division:serviceKind(row),group:groupFor(kind,row),area:location,price:amount(row.price,row.currency)+(Number(row.price)>0?' / '+String(row.pricing_unit||'service').replaceAll('_',' '):''),photo:publicPhoto(row.service_photo_url)};
 return {kind,id:row.id,title:row.vehicle_title||'Transport advertisement',division:'Transport / Equipment',group:groupFor(kind,row),area:location,price:rateLabel(row.rates),transportPhoto:Array.isArray(row.photos)?row.photos[0]:null};
}
function node(tag,cls,text){const el=root.document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
function card(entry){
 if(!entry||!validId(entry.id)||!sources[entry.kind])throw Error('Invalid catalogue item');
 const a=node('a','sdcompact-tile');a.href=link(entry.kind,entry.id);a.dataset.compactKind=entry.kind;a.dataset.compactId=entry.id;a.setAttribute('aria-label','View advertisement: '+entry.title);
 const photo=node('div','sdcompact-photo');const fallback=node('span','sdcompact-placeholder','Photograph unavailable');photo.append(fallback);
 function show(url){if(!url)return;const img=node('img');img.alt=entry.title;img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>img.remove(),{once:true});img.src=url;photo.append(img);}
 if(entry.photo)show(entry.photo);
 else if(entry.transportPhoto){const load=()=>signTransportPhoto(entry.transportPhoto).then(show).catch(()=>{});if(typeof root.IntersectionObserver==='function'){const observer=new root.IntersectionObserver(records=>{if(records.some(x=>x.isIntersecting)){observer.disconnect();load();}},{rootMargin:'160px'});observer.observe(photo);}else load();}
 const info=node('div','sdcompact-info');info.append(node('span','sdcompact-name',entry.title),node('span','sdcompact-meta',[entry.division,entry.area.split(',')[0]].filter(Boolean).join(' · ')),node('strong','sdcompact-price',entry.price));a.append(photo,info);return a;
}
function setupGrid(el){el.classList.add('sdcompact-grid');if(!el.hasAttribute('tabindex'))el.tabIndex=0;el.setAttribute('role','region');el.setAttribute('aria-label','Advertisements — swipe horizontally through two rows');}
async function enrich(batch,fetchImpl){
 const results=batch.map(r=>({...item(r.kind,r),created_at:r.created_at}));
 const products=results.filter(r=>r.kind==='product'),transport=results.filter(r=>r.kind==='transport');
 const tasks=[];
 if(products.length)tasks.push((async()=>{try{const ids=products.map(r=>r.id),p=new URLSearchParams({select:'product_id,storage_bucket,storage_path,is_primary,image_position',product_id:'in.('+ids.join(',')+')',order:'is_primary.desc,image_position.asc',limit:String(ids.length*6)});const images=await rows('/rest/v1/listing_images?'+p,undefined,fetchImpl);for(const r of products){const x=images.find(x=>x.product_id===r.id&&productPhoto(x));if(x)r.photo=productPhoto(x);}}catch{}})());
 if(transport.length)tasks.push((async()=>{try{const ids=transport.map(r=>r.id),p=new URLSearchParams({select:'vehicle_advert_id,photo_position,storage_bucket,storage_path',vehicle_advert_id:'in.('+ids.join(',')+')',order:'photo_position.asc',limit:String(ids.length*6)});const images=await rows('/rest/v1/shopdrop_public_vehicle_ad_photos?'+p,undefined,fetchImpl);for(const r of transport)r.transportPhoto=images.find(x=>x.vehicle_advert_id===r.id&&x.storage_bucket==='shopdrop-vehicle-ad-gallery'&&safePath(x.storage_path))||null;}catch{}})());
 // The public table does not expose transport rates to anon. Use the existing approved-ad RPC.
 if(transport.length)tasks.push((async()=>{for(let i=0;i<transport.length;i+=4)await Promise.all(transport.slice(i,i+4).map(async r=>{
  // Read the exact advertisement to distinguish hire from transport; never use a different listing's photo or price.
  try{
   const found=await rows('/rest/v1/rpc/shopdrop_search_transport_192a',{p_advert_id:r.id,p_limit:1,p_offset:0},fetchImpl);
   const exact=found.find(a=>a.id===r.id);
   if(exact){r.group=groupFor('transport',exact);r.division=r.group==='equipment'?'Equipment Hire':r.group==='transport'?'Transport Services':'Transport / Equipment';r.price=rateLabel(exact.rates);if(Array.isArray(exact.rates)&&exact.rates.length)return;}
  }catch{}
  try{r.price=rateLabel(await rows('/rest/v1/rpc/shopdrop_public_dispatch_rate_options',{p_advert_id:r.id},fetchImpl));}catch{r.price='Rate temporarily unavailable';}
 }));})());
 await Promise.all(tasks);return results;
}
function createLoader({kinds=Object.keys(sources),fetchImpl=root.fetch.bind(root),term='',group='',onBatch=()=>{},onState=()=>{}}={}){
 const stateByKind=kinds.map(kind=>{if(!sources[kind])throw Error('Invalid source');return {kind,cursor:null,buffer:[],done:false};});
 let busy=false,failed=[],total=0;const seen=new Set();
 function state(){return {busy,failed:[...failed],total,done:stateByKind.every(s=>s.done&&!s.buffer.length)};}
 async function load(){
  if(busy||state().done)return state();busy=true;failed=[];onState(state());const errors=new Set();const output=[];
  try{
   while(output.length<PAGE){
    await Promise.all(stateByKind.filter(s=>!s.done&&!s.buffer.length&&!errors.has(s.kind)).map(async s=>{try{
     const data=await rows('/rest/v1/'+sources[s.kind].table+'?'+pageParams(s.kind,s.cursor,term),undefined,fetchImpl);
     if(data.length>PAGE)throw Error('Unexpected page size');data.forEach(cursor);const last=data.at(-1);
     if(last&&s.cursor&&last.id===s.cursor.id&&last.created_at===s.cursor.created_at)throw Error('Catalogue did not advance');
     s.buffer=data.map(r=>({...r,kind:s.kind}));if(last)s.cursor=cursor(last);s.done=data.length<PAGE;
    }catch{errors.add(s.kind);}}));
    const candidates=stateByKind.filter(s=>s.buffer.length).sort((a,b)=>newest(a.buffer[0],b.buffer[0]));
    if(!candidates.length)break;const row=candidates[0].buffer.shift();const id=row.kind+':'+row.id;if(seen.has(id))continue;seen.add(id);output.push(row);
   }
   if(output.length){const entries=(await enrich(output,fetchImpl)).filter(entry=>!group||entry.group===group);total+=entries.length;if(entries.length)onBatch(entries);}
  }finally{busy=false;failed=[...errors];onState(state());}
  return state();
 }
 return {load,state};
}
function mount({container,status,more,kinds,term='',group=''}={}){
 if(!container||!status)return null;setupGrid(container);container.replaceChildren();status.hidden=false;
 if(!more){more=node('button','btn sdcompact-more','Load more advertisements');more.type='button';container.after(more);}
 const entries=new Map();
 const loader=createLoader({kinds,term,group,onBatch(batch){for(const entry of batch){const key=entry.kind+':'+entry.id;if(!entries.has(key))entries.set(key,{entry,element:card(entry)});}const left=container.scrollLeft;const sorted=[...entries.values()].sort((a,b)=>newest(a.entry,b.entry));container.replaceChildren(...sorted.map(x=>x.element));container.scrollLeft=left;},onState(s){
  container.setAttribute('aria-busy',String(s.busy));status.hidden=false;more.disabled=s.busy;more.hidden=s.done&&!s.failed.length;
  more.textContent=s.busy?'Loading advertisements…':s.failed.length?'Retry loading advertisements':'Load more advertisements';
  status.textContent=s.busy?'Loading available advertisements…':s.failed.length?(s.total?s.total+' advertisements displayed. ':'')+'Some advertisements could not load. Tap Retry.':s.total?s.total+' advertisements displayed. '+(s.done?'You have reached the end.':'Swipe sideways for more.'):s.done?'No published advertisements available yet.':'No matching advertisements in this batch. Load more to continue.';
 }});
 more.addEventListener('click',()=>loader.load());container.addEventListener('scroll',()=>{const s=loader.state();if(!s.busy&&!s.done&&!s.failed.length&&container.scrollLeft>0&&container.scrollWidth-container.clientWidth-container.scrollLeft<=Math.max(160,container.clientWidth*.75))loader.load();},{passive:true});loader.load();return loader;
}
function productCard(row,photo){return card({...item('product',row),photo:publicPhoto(photo)});}
function serviceCard(row){return card(item('service',{...row,price:Number.isSafeInteger(row.provider_amount_cents)?row.provider_amount_cents/100:null,currency:row.currency_code,service_photo_url:row.photo_url}));}
function transportCard(row){return card(item('transport',row));}
// This is an additional view of the OLD Browse All Items page, not a replacement for
// its category/search routes. Each source is fetched once per page; the groups share it.
function mountDivisions(host){
 if(!host)return null;
 const sections=new Map();const nav=node('nav','sdDivisionNav02');nav.setAttribute('aria-label','Browse by division');
 const title=node('h2',null,'Browse advertisements by division');
 const intro=node('p','muted','Choose a division or swipe its photographs left and right. Tap any advertisement to open its complete details.');
 host.replaceChildren(title,intro,nav);
 const links=node('div','sdDivisionActions02');
 const all=node('a','btn','View all new & featured advertisements');all.href='./shopdrop-featured-gallery.html';
 const categories=node('a','btn','Browse product categories A–Z');categories.href='./categories.html?entry=categories&v=198d';links.append(all,categories);host.append(links);
 for(const g of divisionGroups){
  const section=node('section','sdDivisionSection02');section.id='sdDivision-'+g.id;section.hidden=Boolean(g.optional);
  const jump=node('a','btn',g.label);jump.href='#'+section.id;jump.hidden=Boolean(g.optional);nav.append(jump);
  const heading=node('h2',null,g.label);section.append(heading);
  const status=node('p','muted',g.kind?'Loading advertisements…':'No published advertisements available in this division yet.');status.setAttribute('role','status');section.append(status);
  const grid=node('div','sdcompact-division-grid');section.append(grid);setupGrid(grid);
  const browse=node('a','btn',g.kind?'Browse all '+g.label:'Browse '+g.label+' categories');browse.href=g.kind?'./shopdrop-featured-gallery.html?group='+encodeURIComponent(g.id):g.href;section.append(browse);
  const more=node('button','btn sdcompact-more','Load more advertisements');more.type='button';more.hidden=true;section.append(more);host.append(section);
  sections.set(g.id,{g,section,jump,grid,status,more,entries:new Map()});
 }
 const loaders=[];
 for(const kind of Object.keys(sources)){
  const groups=[...sections.values()].filter(x=>x.g.kind===kind);
  const loader=createLoader({kinds:[kind],onBatch(batch){for(const entry of batch){
   const target=sections.get(entry.group);if(!target||target.g.kind!==kind||target.entries.has(entry.id))continue;
   target.entries.set(entry.id,entry);target.grid.append(card(entry));target.section.hidden=false;target.jump.hidden=false;
  }},onState(s){for(const x of groups){
   const count=x.entries.size;x.more.disabled=s.busy;x.more.hidden=s.done&&!s.failed.length;
   x.more.textContent=s.busy?'Loading advertisements…':s.failed.length?'Retry loading advertisements':'Load more '+x.g.label;
   x.grid.setAttribute('aria-busy',String(s.busy));
   x.status.textContent=s.busy?'Loading advertisements…':s.failed.length?'Some advertisements could not load. Tap Retry.':count?count+' advertisement(s) displayed.'+(s.done?'':' Swipe sideways or load more.'):s.done?'No published advertisements available in this division yet.':'No matching advertisements in this batch. Load more to continue.';
  }}});
  for(const x of groups){x.more.addEventListener('click',()=>loader.load());x.grid.addEventListener('scroll',()=>{const s=loader.state();if(!s.busy&&!s.done&&!s.failed.length&&x.grid.scrollLeft>0&&x.grid.scrollWidth-x.grid.clientWidth-x.grid.scrollLeft<=Math.max(160,x.grid.clientWidth*.75))loader.load();},{passive:true});}
  loaders.push(loader);loader.load();
 }
 return loaders;
}
const api={validId,safePath,signedURL,signTransportPhoto,link,rateLabel,pageParams,createLoader,setupGrid,mount,productCard,serviceCard,transportCard,groupFor,divisionGroups,mountDivisions};
if(typeof module==='object'&&module.exports)module.exports=api;else root.ShopDropCompactCatalogue01=Object.freeze(api);
})(typeof window==='undefined'?globalThis:window);

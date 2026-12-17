/* SHOPDROP FEATURED-GALLERY-01: public read-only catalogue, no checkout or listing changes. */
(function(root){
'use strict';
const PAGE_SIZE=24;
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const STAMP=/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})$/i;
function validId(id){return typeof id==='string'&&UUID.test(id);}
function validStamp(value){return typeof value==='string'&&STAMP.test(value)&&Number.isFinite(Date.parse(value));}
function cursorFor(p){if(!validId(p?.id)||!validStamp(p?.created_at))throw Error('The catalogue returned an invalid product reference. Please refresh.');return {id:p.id,created_at:p.created_at};}
function productParams(cursor){
 const p=new URLSearchParams({select:'id,title,price,currency,created_at',listing_status:'eq.active',quantity:'gt.0',country_code:'eq.ZA',order:'created_at.desc,id.desc',limit:String(PAGE_SIZE)});
 if(cursor){const c=cursorFor(cursor);p.set('or','(created_at.lt.'+c.created_at+',and(created_at.eq.'+c.created_at+',id.lt.'+c.id+'))');}
 return p;
}
function photoURL(endpoint,row){
 const path=row?.storage_path;
 if(row?.storage_bucket!=='listing-images'||typeof path!=='string'||!path||path.length>2048||/[\\\x00-\x1f\x7f]/.test(path)||path.split('/').some(part=>!part||part==='.'||part==='..'))return null;
 return endpoint+'/storage/v1/object/public/listing-images/'+path.split('/').map(encodeURIComponent).join('/');
}
function primaryPhotos(endpoint,ids,rows){
 const allowed=new Set(ids),result=new Map();
 const sorted=rows.slice().sort((a,b)=>Number(b.is_primary===true)-Number(a.is_primary===true)||(Number(a.image_position)||0)-(Number(b.image_position)||0));
 for(const row of sorted){if(!allowed.has(row?.product_id)||result.has(row.product_id))continue;const url=photoURL(endpoint,row);if(url)result.set(row.product_id,url);}
 return result;
}
function priceLabel(price,currency){
 if(price===null||price===''||!['number','string'].includes(typeof price)||!Number.isFinite(Number(price))||Number(price)<0)return 'Price unavailable';
 try{return new Intl.NumberFormat('en-ZA',{style:'currency',currency:/^[A-Z]{3}$/.test(currency||'')?currency:'ZAR',minimumFractionDigits:2,maximumFractionDigits:2}).format(Number(price));}catch{return 'R '+Number(price).toFixed(2);}
}
function createLoader({fetchImpl,endpoint,key,onBatch,onState}){
 let cursor=null,loading=false,done=false,failed=false,total=0;const seen=new Set();
 const headers={apikey:key,Accept:'application/json'};
 async function request(url){
  const response=await fetchImpl(url,{headers,cache:'no-store'});
  if(!response.ok)throw Error('The catalogue is temporarily unavailable. Please try again.');
  const data=await response.json();if(!Array.isArray(data))throw Error('The catalogue returned an unexpected response. Please try again.');return data;
 }
 function state(){return {loading,done,failed,total};}
 async function load(){
  if(loading||done)return state();
  loading=true;failed=false;onState(state());
  try{
   const rows=await request(endpoint+'/rest/v1/products?'+productParams(cursor));
   if(rows.length>PAGE_SIZE)throw Error('Unexpected catalogue page size.');
   // Validate cursor and every listing ID before appending. Preserve full timestamp precision.
   rows.forEach(cursorFor);
   const next=rows.length?cursorFor(rows[rows.length-1]):null;
   if(next&&cursor&&next.id===cursor.id&&next.created_at===cursor.created_at)throw Error('The catalogue did not advance. Please refresh.');
   const fresh=[];const batchIds=new Set();
   for(const row of rows){if(!seen.has(row.id)&&!batchIds.has(row.id)){fresh.push(row);batchIds.add(row.id);}}
   let photos=new Map();
   if(fresh.length){
    const ids=fresh.map(p=>p.id);
    const p=new URLSearchParams({select:'product_id,storage_bucket,storage_path,is_primary,image_position',product_id:'in.('+ids.join(',')+')',order:'is_primary.desc,image_position.asc',limit:String(PAGE_SIZE*6)});
    const metadata=await request(endpoint+'/rest/v1/listing_images?'+p);
    photos=primaryPhotos(endpoint,ids,metadata);
    onBatch(fresh.map(row=>({id:row.id,title:typeof row.title==='string'&&row.title.trim()?row.title:'Product advertisement',price:priceLabel(row.price,row.currency),photo:photos.get(row.id)||null})));
    for(const row of fresh)seen.add(row.id);total+=fresh.length;
   }
   if(next)cursor=next;done=rows.length<PAGE_SIZE;
  }catch(error){failed=true;}finally{loading=false;onState(state());}
  return state();
 }
 return {load,state};
}
function mount(doc){
 const gallery=doc.getElementById('featuredGallery'),status=doc.getElementById('galleryStatus'),more=doc.getElementById('galleryMore');
 if(!gallery||!status||!more)return;
 const endpoint='https://dtkdvvxpwonywtsgqmdx.supabase.co';
 const key='sb_publishable_yHOcyzuuSWDzshhcAF9N8Q_7JiGFq2q';
 function onBatch(items){
  const fragment=doc.createDocumentFragment();
  for(const item of items){
   const tile=doc.createElement('a');tile.className='featured-tile';tile.href='./product.html?id='+encodeURIComponent(item.id)+'#shopdropProductPhotos01';
   const photo=doc.createElement('div');photo.className='featured-photo';
   const placeholder=doc.createElement('span');placeholder.textContent='Photograph unavailable';photo.append(placeholder);
   if(item.photo){const image=doc.createElement('img');image.alt=item.title;image.loading='lazy';image.decoding='async';image.addEventListener('error',()=>image.remove(),{once:true});image.src=item.photo;photo.append(image);}
   const info=doc.createElement('div');info.className='featured-info';
   const title=doc.createElement('span');title.className='featured-name';title.textContent=item.title;
   const price=doc.createElement('span');price.className='featured-price';price.textContent=item.price;
   info.append(title,price);tile.append(photo,info);fragment.append(tile);
  }
  gallery.append(fragment);
 }
 function onState(s){
  gallery.setAttribute('aria-busy',String(s.loading));
  more.hidden=s.done;more.disabled=s.loading;more.textContent=s.failed?'Retry loading products':s.loading?'Loading…':'Load more products';
  if(s.loading)status.textContent=s.total?'Loading more advertisements…':'Loading available advertisements…';
  else if(s.failed)status.textContent='Unable to load advertisements. Tap Retry to continue. Previously loaded advertisements are still available.';
  else if(s.done)status.textContent=s.total?s.total+' advertisement'+(s.total===1?'':'s')+' displayed. You have reached the end.':'No available product advertisements yet.';
  else status.textContent=s.total+' advertisements displayed. Swipe sideways for more, or tap Load more products.';
 }
 const loader=createLoader({fetchImpl:root.fetch.bind(root),endpoint,key,onBatch,onState});
 more.addEventListener('click',()=>loader.load());
 // HORIZONTAL-BROWSE-01: load only as the customer approaches the right-hand end.
 gallery.addEventListener('scroll',()=>{
  const s=loader.state();
  if(!s.loading&&!s.failed&&!s.done&&gallery.scrollLeft>0&&gallery.scrollWidth>gallery.clientWidth&&gallery.scrollWidth-gallery.clientWidth-gallery.scrollLeft<=Math.max(160,gallery.clientWidth*.75))loader.load();
 },{passive:true});
 loader.load();
}
if(typeof module==='object'&&module.exports)module.exports={PAGE_SIZE,productParams,primaryPhotos,photoURL,priceLabel,createLoader};
else if(root.document)mount(root.document);
})(typeof window==='undefined'?globalThis:window);

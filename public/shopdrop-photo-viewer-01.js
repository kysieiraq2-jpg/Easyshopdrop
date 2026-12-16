/* PHOTO-VIEWER-01: view the existing public product photos in place.
   No API, account, advertisement, payment or shopping-bag changes. */
(function(root){
 'use strict';
 const origin='https://dtkdvvxpwonywtsgqmdx.supabase.co';
 const prefix='/storage/v1/object/public/listing-images/';
 function photoUrl(raw){
  try{
   const u=new URL(raw);
   if(u.origin!==origin||u.protocol!=='https:'||u.username||u.password||!u.pathname.startsWith(prefix)||u.search||u.hash)return null;
   const segments=u.pathname.slice(prefix.length).split('/').map(decodeURIComponent);
   if(segments.length<2||segments.some(s=>!s||s==='.'||s==='..'||/[\\/\x00-\x1f\x7f]/.test(s)))return null;
   return u.href;
  }catch{return null;}
 }
 function swipeDirection(dx,dy){
  return Number.isFinite(dx)&&Number.isFinite(dy)&&Math.abs(dx)>=45&&Math.abs(dx)>Math.abs(dy)*1.35?(dx<0?1:-1):0;
 }
 function nextIndex(index,step,length){return Math.max(0,Math.min(length-1,index+step));}
 function mount(doc){
  const detail=doc.getElementById('detail');
  if(!detail||detail.dataset.photoViewer01)return false;
  const probe=doc.createElement('dialog');
  if(typeof probe.showModal!=='function')return false; // retain the original photo links on older browsers
  detail.dataset.photoViewer01='ready';
  let dialog=null,stage=null,photo=null,caption=null,count=null,previous=null,next=null,closeButton=null,missing=null,items=[],index=0,returnFocus=null,gesture=null;
  const node=(tag,text)=>{const el=doc.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
  function button(label,aria){const b=node('button',label);b.type='button';if(aria)b.setAttribute('aria-label',aria);return b;}
  function update(){
   const entry=items[index];if(!entry)return;
   missing.hidden=true;photo.hidden=false;photo.alt=entry.alt;photo.src=entry.url;
   count.textContent=(index+1)+' of '+items.length;
   caption.textContent=entry.alt;
   previous.disabled=index===0;next.disabled=index===items.length-1;
   previous.hidden=next.hidden=items.length===1;
  }
  function move(step){if(!dialog?.open)return;const target=nextIndex(index,step,items.length);if(target!==index){index=target;update();}}
  function create(){
   dialog=probe;dialog.id='shopdropPhotoViewer01';dialog.setAttribute('aria-label','Product photograph viewer');
   const frame=node('div');frame.className='sdpv-frame';
   const bar=node('div');bar.className='sdpv-bar';
   count=node('strong');count.setAttribute('role','status');count.setAttribute('aria-live','polite');
   closeButton=button('Close ✕','Close photograph viewer');closeButton.className='sdpv-close';
   bar.append(count,closeButton);
   stage=node('div');stage.className='sdpv-stage';
   photo=node('img');photo.alt='';photo.decoding='async';photo.draggable=false;
   missing=node('p','Photograph unavailable. You can still browse the other photographs.');missing.hidden=true;
   photo.addEventListener('error',()=>{if(dialog.open){photo.hidden=true;missing.hidden=false;}});
   stage.append(photo,missing);
   const nav=node('div');nav.className='sdpv-nav';previous=button('‹ Previous','Previous photograph');next=button('Next ›','Next photograph');
   caption=node('span');caption.className='sdpv-caption';
   nav.append(previous,caption,next);frame.append(bar,stage,nav);dialog.append(frame);doc.body.append(dialog);
   previous.addEventListener('click',()=>move(-1));next.addEventListener('click',()=>move(1));
   closeButton.addEventListener('click',()=>dialog.close());
   dialog.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();move(e.key==='ArrowLeft'?-1:1);}});
   stage.addEventListener('pointerdown',e=>{gesture=e.isPrimary&&e.button===0?{id:e.pointerId,x:e.clientX,y:e.clientY}:null;});
   stage.addEventListener('pointerup',e=>{const g=gesture;gesture=null;if(g&&g.id===e.pointerId){const step=swipeDirection(e.clientX-g.x,e.clientY-g.y);if(step)move(step);}});
   stage.addEventListener('pointercancel',()=>{gesture=null;});
   dialog.addEventListener('close',()=>{gesture=null;photo.removeAttribute('src');items=[];doc.body.classList.remove('sdpv-open01');const old=returnFocus;returnFocus=null;if(old?.isConnected)old.focus({preventScroll:true});});
   dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
  }
  detail.addEventListener('click',e=>{
   if(e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
   const a=e.target.closest?.('a[href]');const gallery=a?.closest('section[aria-label="Product photographs"]');
   if(!gallery||!detail.contains(gallery)||!a.querySelector('img'))return;
   const links=Array.from(gallery.querySelectorAll('a[href]')).filter(l=>l.querySelector('img')&&photoUrl(l.href)).slice(0,6);
   const start=links.indexOf(a);if(start<0)return;
   const batch=links.map((l,i)=>({url:photoUrl(l.href),alt:l.querySelector('img').alt||'Product photograph '+(i+1)}));
   try{
    if(!dialog)create();if(dialog.open)return;
    items=batch;index=start;returnFocus=a;dialog.showModal();doc.body.classList.add('sdpv-open01');update();closeButton.focus({preventScroll:true});e.preventDefault();
   }catch(error){if(dialog?.open)dialog.close();doc.body.classList.remove('sdpv-open01');/* native link remains the fallback */}
  });
  return true;
 }
 if(typeof module==='object'&&module.exports)module.exports={photoUrl,swipeDirection,nextIndex,mount};
 else if(root.document)mount(root.document);
})(typeof window==='undefined'?globalThis:window);

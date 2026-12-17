/* PHOTO-ENTRY-01: only the explicitly requested featured gallery entry scrolls.
   The existing product loader, seller identity and full-size viewer are unchanged. */
(function(){
 'use strict';
 const anchor='shopdropProductPhotos01';
 if(location.hash!=='#'+anchor)return;
 const detail=document.getElementById('detail');
 if(!detail||typeof MutationObserver!=='function')return;
 let stopped=false,frame=0,timeout=0,positioned=false,identityPresent=false;
 const cancelEvents=['pointerdown','touchstart','wheel','keydown'];
 const observer=new MutationObserver(schedule);
 function stop(){
  if(stopped)return;
  stopped=true;observer.disconnect();
  if(frame)cancelAnimationFrame(frame);
  if(timeout)clearTimeout(timeout);
  for(const name of cancelEvents)window.removeEventListener(name,stop,true);
  window.removeEventListener('pagehide',stop);
  window.removeEventListener('hashchange',stop);
 }
 function align(){
  frame=0;
  if(stopped)return;
  if(location.hash!=='#'+anchor){stop();return;}
  const gallery=detail.querySelector('section[aria-label="Product photographs"]');
  // A failed/missing photo response leaves the full advert at its normal entry point.
  if(!gallery||!gallery.querySelector('img'))return;
  const hasIdentity=Boolean(detail.querySelector('.shopdrop-detail-advertiser'));
  if(positioned&&(!hasIdentity||identityPresent))return;
  gallery.id=anchor;
  gallery.style.scrollMarginTop='12px';
  gallery.scrollIntoView({block:'start',inline:'nearest',behavior:'auto'});
  positioned=true;identityPresent=hasIdentity;
  // Seller details may arrive after the photographs and shift their position.
  // Align at most once more, and never override a customer's own interaction.
  if(hasIdentity){stop();return;}
  if(!timeout)timeout=setTimeout(stop,5000);
 }
 function schedule(){if(!stopped&&!frame)frame=requestAnimationFrame(align);}
 for(const name of cancelEvents)window.addEventListener(name,stop,{capture:true,passive:true});
 window.addEventListener('pagehide',stop,{once:true});
 window.addEventListener('hashchange',stop,{once:true});
 observer.observe(detail,{childList:true,subtree:true});
 schedule();
})();

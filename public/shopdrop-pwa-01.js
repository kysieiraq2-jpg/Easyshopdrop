/* Shop&Drop PWA-01: installation only. No storage, network, service worker or marketplace hooks. */
(function(){
  'use strict';
  var panel=document.getElementById('sd-pwa-install-01');
  var button=document.getElementById('sd-pwa-native-01');
  var manual=document.getElementById('sd-pwa-manual-01');
  if(!panel||!button||!manual)return;
  var deferred=null;
  var installed=!!((window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true);
  function fallback(open){button.hidden=true;manual.hidden=false;if(open)manual.open=true;}
  if(installed){panel.hidden=true;return;}
  /* SHOPDROP-PWA-INSTALL-04: progressive enhancement; the existing prompt handler remains intact. */
  if(typeof window.__sdPwa04TakeEarlyPrompt==='function'){
    deferred=window.__sdPwa04TakeEarlyPrompt();
    delete window.__sdPwa04TakeEarlyPrompt;
  }
  var modernInstall=typeof navigator.install==='function';
  var summary=manual.querySelector('summary');
  if(summary)summary.textContent='App installation help — FREE';
  var agent=navigator.userAgent||'';
  var platform=navigator.platform||'';
  var device=/Android/i.test(agent)?0:
    /iPhone|iPad|iPod/i.test(agent)||(/Mac/i.test(platform)&&navigator.maxTouchPoints>1)?1:
    /Windows/i.test(agent)?2:/Macintosh|Mac OS X/i.test(agent)?3:-1;
  var items=manual.querySelectorAll('.sd-pwa-help-01 li');
  if(device>=0&&items.length===4){
    var shortHelp=[
      'In Chrome, choose Install app or Add to Home screen from the browser menu.',
      'In Safari, tap Share, then Add to Home Screen. Enable Open as Web App if offered.',
      'In Chrome or Edge, use the install icon or the Apps / Install option in the browser menu.',
      'In Safari, choose File > Add to Dock, or use the install option in Chrome.'
    ];
    Array.prototype.forEach.call(items,function(item,i){item.hidden=i!==device;});
    items[device].textContent=shortHelp[device];
  }
  var intro=manual.querySelector('.sd-pwa-help-01 > p:first-child');
  if(intro)intro.textContent='If Shop&Drop is already installed, open it from your home screen or apps list. Otherwise, follow this device’s installation option.';
  var outro=manual.querySelector('.sd-pwa-help-01 > p:last-child');
  if(outro)outro.textContent='If installation is not offered, you can keep using Shop&Drop here as normal.';
  if(deferred||modernInstall){button.hidden=false;manual.hidden=true;}
  window.addEventListener('beforeinstallprompt',function(event){
    if(installed||typeof event.prompt!=='function')return;
    event.preventDefault();deferred=event;button.hidden=false;manual.hidden=true;
    manual.open=false;
  });
  button.addEventListener('click',async function(){
    var prompt=deferred;deferred=null;button.disabled=true;
    /* SHOPDROP-PWA-INSTALL-04: use an available modern browser install method only if no saved prompt exists. */
    if(!prompt&&modernInstall){
      try{
        await navigator.install();
        installed=true;panel.hidden=true;
      }catch(error){
        if(!installed){
          if(error&&error.name==='AbortError'){
            button.hidden=false;manual.hidden=false;manual.open=true;
          }else{modernInstall=false;fallback(true);}
        }
      }finally{button.disabled=false;}
      return;
    }
    if(!prompt){button.disabled=false;fallback(true);return;}
    try{
      await prompt.prompt();
      var choice=await prompt.userChoice;
      if(choice&&choice.outcome==='accepted'){installed=true;panel.hidden=true;}
      else if(!installed)fallback(true);
    }catch(error){if(!installed)fallback(true);}
    finally{button.disabled=false;}
  });
  window.addEventListener('appinstalled',function(){installed=true;deferred=null;panel.hidden=true;});
})();

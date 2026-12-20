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
  window.addEventListener('beforeinstallprompt',function(event){
    if(installed||typeof event.prompt!=='function')return;
    event.preventDefault();deferred=event;button.hidden=false;manual.hidden=true;
  });
  button.addEventListener('click',async function(){
    var prompt=deferred;deferred=null;button.disabled=true;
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

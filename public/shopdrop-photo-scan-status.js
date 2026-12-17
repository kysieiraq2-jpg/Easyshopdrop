(() => {
  'use strict';

  let sequence=0;

  function statusBox(){
    let box=document.getElementById(
      'shopdropVisibleScanStatus'
    );

    if(box)return box;

    const anchor=document.getElementById(
      'uploadStatus'
    );

    if(!anchor)return null;

    box=document.createElement('div');
    box.id='shopdropVisibleScanStatus';
    box.setAttribute('role','status');
    box.setAttribute('aria-live','polite');
    box.style.cssText=
      'display:block;margin:12px 0;'+
      'padding:14px;border-radius:9px;'+
      'border:2px solid #0f766e;'+
      'background:#effcf8;color:#123b32;'+
      'white-space:pre-line;'+
      'font-weight:600';

    box.textContent=
      'Photograph scanner ready. '+
      'Choose a photograph to check.';

    anchor.after(box);
    return box;
  }

  async function scan(files){
    const box=statusBox();
    if(!box||!files.length)return;

    const run=++sequence;

    box.textContent=
      'Scanning '+files.length+
      ' photograph(s)… Please wait.';

    try{
      const module=await import(
        './shopdrop-free-photo-screen.mjs?v=admin2-photo-rate-01'
      );

      if(run!==sequence)return;

      if(typeof module.scanPhotos!=='function'){
        throw Error('Scanner unavailable');
      }

      const check=window.ShopDropProductPhotos?.screenSelected;
      // Use the exact captured upload bytes when the product reader is present.
      const runCheck=typeof check==='function'?(_,progress)=>check(progress):module.scanPhotos;
      const results=await runCheck(
        files,
        progress=>{
          if(run!==sequence)return;

          if(progress?.state==='scanning'){
            box.textContent=
              'Scanning photograph '+
              progress.current+
              ' of '+progress.total+'…';
          }
        }
      );

      if(run!==sequence)return;

      const lines=results.map((result,i)=>{
        let outcome='No prohibited contact information detected';

        if(result.status==='reject'){
          outcome='Blocked by photograph check';
        }else if(result.status==='review'){
          outcome='Check incomplete';
        }

        return (
          'Photograph '+(i+1)+': '+
          outcome+
          (result.reason
            ?' — '+result.reason
            :'')
        );
      });

      box.textContent=
        'Scan completed.\n'+
        lines.join('\n')+
        '\n\nOrdinary product writing is allowed. '+
        'Completed checks are reused for unchanged photographs when you post.';

    }catch(error){
      if(run!==sequence)return;

      box.textContent=
        'Photograph scanning could not finish. '+
        'Please retry the photograph check before posting.';
    }
  }

  function init(){
    statusBox();

    for(const id of [
      'photo',
      'shopdropPhotoCamera'
    ]){
      const input=document.getElementById(id);
      if(!input)continue;

      input.addEventListener(
        'change',
        event=>{
          const files=Array.from(
            event.target.files||[]
          );

          if(files.length){
            // Let the original picker copy provider-backed files first.
            setTimeout(()=>void scan(files),0);
          }
        },
        true
      );
    }
  }

  if(document.readyState==='loading'){
    document.addEventListener(
      'DOMContentLoaded',init,{once:true}
    );
  }else{
    init();
  }
})();

/* ADVERT-FORM-USABILITY-02: presentation only. Keep existing authoritative controls,
   rate collection, publication, booking, payment and data-storage code untouched. */
(function(root){
 'use strict';
 const presets=[['','Not specified'],['15','15 minutes'],['30','30 minutes'],['45','45 minutes'],['60','1 hour'],['90','1 hour 30 minutes'],['120','2 hours'],['180','3 hours'],['240','4 hours'],['480','8 hours'],['720','12 hours'],['1440','24 hours'],['custom','Custom minutes']];
 const $=(d,id)=>d.getElementById(id);
 const make=(d,tag,text,cls)=>{const el=d.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
 const option=(d,v,t)=>{const e=make(d,'option',t);e.value=v;return e;};
 const change=(e,type='change')=>e.dispatchEvent(new Event(type,{bubbles:true}));
 const field=(d,name,control)=>{const l=make(d,'label',undefined,'sd02-field');l.append(make(d,'span',name),control);return l;};
 const group=(d,name)=>{const g=make(d,'section',undefined,'sd02-group');g.append(make(d,'h3',name));return g;};
 const parts=v=>[...new Set(String(v||'').split(',').map(x=>x.trim()).filter(Boolean))];
 function wrapOriginal(d,name,nodes){
  if(!nodes.length||nodes.some(n=>!n||!n.parentNode)||!nodes.every(n=>n.parentNode===nodes[0].parentNode))return null;
  const g=group(d,name);nodes[0].before(g);g.append(...nodes);return g;
 }
 function setLabel(el,text){const l=el?.closest('label');if(!l)return;const span=Array.from(l.children).find(x=>x.tagName==='SPAN');if(span){span.textContent=text;return;}const node=Array.from(l.childNodes).find(n=>n.nodeType===3&&n.textContent.trim());if(node)node.textContent=text+' ';else l.prepend(make(el.ownerDocument,'span',text));}
 function setPrompt(el,text){if(!el||el.tagName!=='SELECT')return;const opt=Array.from(el.options).find(x=>x.value==='');if(opt&&opt.textContent!==text)opt.textContent=text;}
 function serviceRates(d){
  const unit=$(d,'su'),price=$(d,'sp'),min=$(d,'smin'),host=$(d,'shopdropExtraServiceRates');
  if(!unit||!price||!min||!host||host.dataset.serviceCompact01!=='ready'||host.dataset.sd02==='ready')return;
  const row=unit.closest('.pricing-row'),priceLabel=price.closest('label'),minLabel=min.closest('label');
  const section=host.querySelector('section'),picker=host.querySelector('.sd-rate-picker01'),cards=host.querySelector('.sd-rate-cards01'),controls=host.querySelector('.sd-rate-picker-controls01'),schedule=host.querySelector('.sd-rate-schedule01');
  if(!row||!priceLabel||!minLabel||!section||!picker||!cards||!controls||!schedule||cards.parentNode!==picker||controls.parentNode!==picker)return;
  const g=wrapOriginal(d,'Your service rates',[row,priceLabel,minLabel,host]);if(!g)return;
  g.id='shopdropUnifiedServiceRates02';
  // One visual rates section. The original primary fields and additional-rate input objects remain unchanged.
  for(const n of Array.from(section.children).slice(0,2))if(['H3','P'].includes(n.tagName))n.hidden=true;
  const add=make(d,'details',undefined,'sd02-add-rate');add.append(make(d,'summary','+ Add another rate'),controls);
  picker.append(add); // Existing selected rate cards appear before the next add control.
  const btn=controls.querySelector('button');btn?.addEventListener('click',()=>{if(!controls.querySelector('select')?.value)add.open=false;});
  const pick=controls.querySelector('select');if(pick)setLabel(pick,'Choose another pricing method');
  price.placeholder='Enter amount';price.setAttribute('inputmode','decimal');
  function update(){const name=unit.selectedOptions[0]?.textContent.trim()||'Per unit';setLabel(price,'Amount you want to receive — '+name.toLowerCase()+' (R)');}
  unit.addEventListener('change',update);update();
  function updateExtras(){for(const c of cards.querySelectorAll('.sd-extra-rate01')){const h=c.querySelector('h4'),p=c.querySelector('input[data-sd-exact04]')||c.querySelector('input[aria-label$=" price"]')||c.querySelector('input[type=number]');if(h&&p&&!c.dataset.sd02){setLabel(p,'Amount you want to receive — '+h.textContent.toLowerCase()+' (R)');p.placeholder='Enter amount';p.setAttribute('inputmode','decimal');c.dataset.sd02='ready';}}}
  new MutationObserver(updateExtras).observe(cards,{childList:true});updateExtras();
  // Keep availability dates inside the same existing availability section, without changing their values.
  const from=$(d,'sfrom'),until=$(d,'sto');if(from&&until){const a=from.closest('label'),b=until.closest('label');if(a&&b&&a!==b){setLabel(from,'Available from (optional date & time)');setLabel(until,'Available until (optional date & time)');schedule.append(a,b);}}
  host.dataset.sd02='ready';
 }
 function townLabels(d,province,town,base){
  if(!province||!town||province.tagName!=='SELECT'||town.tagName!=='SELECT')return false;
  if(town.dataset.sd02Town==='ready')return true;
  const prefix=base?'Base ':'Coverage ';
  setLabel(province,prefix+'province');setLabel(town,prefix+'town');
  const update=()=>{setPrompt(town,province.value?'Choose town':'Choose town (select province first)');};
  province.addEventListener('change',update);new MutationObserver(update).observe(town,{childList:true});update();town.dataset.sd02Town='ready';return true;
 }
 function serviceCoverage(d){
  const country=$(d,'serviceCountry'),region=$(d,'serviceRegion'),city=$(d,'serviceCity'),mode=$(d,'shopdropServiceCoverageMode'),area=$(d,'sarea'),extra=$(d,'shopdropCoverage182B');
  if(!country||!region||!city||!mode||!area||!extra||extra.dataset.sd02==='ready'||country.value!=='ZA'||!townLabels(d,region,city,true))return;
  const grid=area.closest('.location-grid'),areaLabel=area.closest('label'),modeLabel=mode.closest('label'),sels=extra.querySelectorAll('select'),button=extra.querySelector('button');
  if(!grid||!areaLabel||!modeLabel||sels.length!==2||!button||areaLabel.parentNode!==grid||modeLabel.parentNode!==grid||extra.parentNode!==grid)return;
  const province=sels[0],town=sels[1],heading=extra.querySelector('p');
  const oldNote=Array.from(grid.children).find(n=>n.tagName==='P'&&n.classList.contains('helper'));
  grid.classList.add('sd02-location-grid');grid.id='shopdropServiceLocation02';
  const g=group(d,'Where do you provide your service?');grid.before(g);g.append(grid);
  setLabel(country,'Country');setLabel(mode,'Service coverage');
  const labels={local:'My town only',selected:'Selected towns or provinces',nationwide:'Nationwide'};
  const localOption=Array.from(mode.options).find(o=>o.value==='local');
  // Preserve any already entered local-area draft rather than silently altering its coverage.
  const legacyLocal=mode.value==='local'&&parts(area.value).length>0;
  for(const o of mode.options)if(labels[o.value])o.textContent=o.value==='local'&&legacyLocal?'My town and nearby towns':labels[o.value];
  const custom=make(d,'details',undefined,'sd02-custom-area');custom.append(make(d,'summary','Town not listed?'));
  const manual=make(d,'input');manual.type='text';manual.maxLength=120;manual.placeholder='Enter town or province name';
  const manualAdd=make(d,'button','Add area','sd02-button');manualAdd.type='button';custom.append(field(d,'Town or province',manual),manualAdd);
  const list=make(d,'ul',undefined,'sd02-area-list');list.setAttribute('aria-label','Selected coverage areas');
  const status=make(d,'p',undefined,'sd02-note');status.setAttribute('role','status');
  const savedHint=make(d,'p','Choose Selected towns or provinces to restore the additional areas entered in this form.','sd02-note');savedHint.hidden=true;
  extra.classList.add('sd02-coverage-picker');if(heading)heading.textContent='Additional areas you serve';
  // Use the very same province/town controls and original Add handler.
  function wrapField(control,label){const l=make(d,'label',undefined,'sd02-field');control.before(l);l.append(make(d,'span',label),control);}
  wrapField(province,'Coverage province');wrapField(town,'Coverage town');townLabels(d,province,town,false);
  extra.append(list,custom,status);grid.append(savedHint);areaLabel.style.display='none';areaLabel.hidden=true;
  button.textContent='+ Add area';button.classList.add('sd02-button');
  if(oldNote){oldNote.classList.add('sd02-note');oldNote.textContent='Only your base town and province appear publicly. Your street address stays private. Travel charges may be agreed before booking.';}
  const helper=Array.from(g.parentNode.children).find(n=>n.tagName==='P'&&n.classList.contains('helper')&&n.textContent.includes('Choose the service country first'));
  if(helper)helper.hidden=true; // superseded instructions; retained in source
  let saved=parts(area.value);const enabled=()=>mode.value==='selected'||(legacyLocal&&mode.value==='local');
  function render(){
   list.replaceChildren();const values=parts(area.value);
   for(const name of values){const item=make(d,'li');item.append(make(d,'span',name));const remove=make(d,'button','Remove','sd02-remove');remove.type='button';remove.setAttribute('aria-label','Remove '+name);remove.addEventListener('click',()=>write(parts(area.value).filter(x=>x!==name)));item.append(remove);list.append(item);}
   if(!values.length)list.append(make(d,'li','No additional areas selected.'));
   if(enabled())saved=values;
   button.disabled=!province.value||!town.value||values.length>=30;
  }
  function write(values){area.value=values.join(', ');change(area,'input');render();}
  function prepareTown(){
   const old=Array.from(town.options).find(o=>o.dataset.wholeProvince02==='1');if(old)old.remove();
   if(province.value&&mode.value==='selected'&&!Array.from(town.options).some(o=>o.value===province.value)){const o=option(d,province.value,'Whole province — '+province.value);o.dataset.wholeProvince02='1';town.add(o,Math.min(1,town.options.length));}
   town.disabled=!province.value;setPrompt(town,province.value?'Choose town':'Choose town (select province first)');
   render();
  }
  province.addEventListener('change',prepareTown);town.addEventListener('change',render);
  button.addEventListener('click',e=>{const values=parts(area.value);if(!enabled()||!province.value||!town.value||values.length>=30||values.includes(town.value)){e.stopImmediatePropagation();e.preventDefault();status.textContent=values.includes(town.value)?'That area is already selected.':values.length>=30?'Maximum 30 additional areas.':'Choose a province and town first.';}else status.textContent='';},true);
  button.addEventListener('click',render);
  area.addEventListener('input',render);
  manualAdd.addEventListener('click',()=>{const v=manual.value.trim(),values=parts(area.value);if(!enabled())return;if(v.length<2||v.length>120||v.includes(',')){status.textContent='Enter one valid town or province.';return;}if(values.length>=30||values.includes(v)){status.textContent=values.includes(v)?'That area is already selected.':'Maximum 30 additional areas.';return;}write([...values,v]);manual.value='';status.textContent='';custom.open=false;});
  function updateMode(){
   if(!enabled()){if(parts(area.value).length)saved=parts(area.value);area.value='';extra.hidden=true;savedHint.hidden=!saved.length;}
   else{extra.hidden=false;savedHint.hidden=true;if(!area.value&&saved.length)area.value=saved.join(', ');}
   areaLabel.hidden=true;areaLabel.style.display='none';status.textContent='';prepareTown();
  }
  mode.addEventListener('change',updateMode);updateMode();extra.dataset.sd02='ready';
 }
 function collapseHelp(d,node,summary){if(!node||node.closest('details'))return;const box=make(d,'details',undefined,'sd02-help');box.append(make(d,'summary',summary));node.before(box);box.append(node);}
 function serviceBasics(d){
  const f=$(d,'list-service'),title=$(d,'sn'),cat=$(d,'sc'),sub=$(d,'ssc'),desc=$(d,'sd'),photo=$(d,'shopdropServicePhotoControls');
  if(!f||!title||!cat||!sub||!desc||!photo||f.dataset.sd02Basic)return;
  const nodes=[title,cat,sub,desc];if(!nodes.every(n=>n.parentNode===f))return;
  const g=wrapOriginal(d,'Service details',nodes);if(!g)return;
  // Accessible labels without replacing original inputs or options.
  for(const [el,name] of [[title,'Service title'],[cat,'Category'],[sub,'Subcategory'],[desc,'What does your service include?']]){const l=make(d,'label',undefined,'sd02-field');el.before(l);l.append(make(d,'span',name),el);}
  const pg=group(d,'Photographs');photo.before(pg);pg.append(photo);
  f.dataset.sd02Basic='ready';
 }
 function transport(d){
  const form=$(d,'draftForm'),title=$(d,'title'),cat=$(d,'dispatchCategory174'),type=$(d,'dispatchSubtype174'),arr=$(d,'dispatchArrangement174'),equipment=$(d,'shopdropEquipmentFields174'),desc=$(d,'description');
  if(!form||!title||!cat||!type||!arr||!equipment||!desc)return;
  if(!form.dataset.sd02Basic){
   const titleLabel=title.closest('label'),oldType=$(d,'type')?.closest('label'),descLabel=desc.closest('label');
   const same=JSON.stringify(Array.from(title.options).map(o=>o.value).sort())===JSON.stringify(Array.from(cat.options).map(o=>o.value).sort());
   if(same&&(!title.value||!cat.value||title.value===cat.value)){
    if(title.value&&!cat.value&&!type.value){cat.value=title.value;change(cat);}
    if(!title.value||title.value===cat.value){title.value=cat.value;titleLabel.hidden=true;titleLabel.style.display='none';cat.addEventListener('change',()=>{title.value=cat.value;});setLabel(cat,'Transport or equipment category');}
   }
   setLabel(type,'Vehicle or equipment type');setPrompt(type,type.options.length>1?'Choose type':'Choose type (select category first)');
   cat.addEventListener('change',()=>setPrompt(type,cat.value?'Choose type':'Choose type (select category first)'));
   const h=equipment.querySelector('h3'),p=equipment.querySelector('p');if(h)h.hidden=true;if(p)p.hidden=true;
   const basics=wrapOriginal(d,'Transport or equipment details',[titleLabel,equipment,oldType,descLabel]);
   const province=$(d,'province'),town=$(d,'town'),coverage=$(d,'coverage');
   if(province&&town&&coverage){wrapOriginal(d,'Where do you operate?',[province.closest('label'),town.closest('label'),coverage.closest('label')]);setLabel(province,'Base province');setLabel(town,'Base town');}
   const photo=$(d,'vehiclePhotos'),camera=$(d,'vehicleCamera'),count=$(d,'vehiclePhotoCount');
   if(photo&&camera&&count){const max=count.nextElementSibling,pg=wrapOriginal(d,'Photographs',[photo.closest('label'),camera.closest('label')]);if(pg){pg.append(count);if(max?.tagName==='P'&&max.textContent.includes('Maximum 10 MB'))pg.append(max);}}
   collapseHelp(d,$(d,'shopdrop-banking-guidance-01'),'Payment & banking information');collapseHelp(d,form.querySelector('.shopdrop-purpose-195a'),'How to receive payment after completion');
   const submit=$(d,'submit');if(submit)submit.textContent='Submit Advertisement — FREE';
   form.dataset.sd02Basic='ready';
  }
  townLabels(d,$(d,'province'),$(d,'town'),true);
  const host=$(d,'shopdropDispatchRates'),compact=$(d,'shopdropCompactDispatchRates');
  if(!host||!compact||host.dataset.sd02==='ready')return;
  const section=compact.parentNode;const nodes=Array.from(section.children);const i=nodes.findIndex(n=>n.tagName==='H3'&&n.textContent.trim()==='Operating days');if(i<0)return;
  const schedule=make(d,'details',undefined,'sd02-schedule');schedule.append(make(d,'summary','Operating days, hours & package details'));const original=nodes.slice(i);for(const n of original)schedule.append(n);section.append(schedule);
  for(const n of nodes.slice(0,i))if(n!==compact&&['H3','P'].includes(n.tagName))n.hidden=true;
  const h=compact.querySelector('h3');if(h)h.textContent='Your service rates';const p=compact.querySelector('p');if(p)p.textContent='Choose how you charge and enter your amount.';
  const rows=compact.querySelector('div');
  function enhanceRates(){for(const card of Array.from(rows?.children||[])){if(card.dataset.sd02==='ready')continue;const unit=card.querySelector('select'),price=card.querySelector('input[data-shopdrop-exact-rate]')||card.querySelector('input[type=number]'),details=card.querySelector('details'),duration=details?.querySelector('input[type=number]');if(!unit||!price||!duration||!details)continue;
   const update=()=>{setLabel(price,'Amount (R) — '+(unit.selectedOptions[0]?.textContent||'per unit').toLowerCase());};unit.addEventListener('change',update);update();price.placeholder='Enter amount';price.setAttribute('inputmode','decimal');
   const select=make(d,'select');select.append(...presets.map(([v,t])=>option(d,v,t)));const label=duration.closest('label');label.before(field(d,'Estimated duration (optional)',select));setLabel(duration,'Custom duration (minutes)');
   const sync=()=>{const v=duration.value;select.value=presets.some(([x])=>x===v)?v:'custom';label.hidden=select.value!=='custom';};sync();select.addEventListener('change',()=>{label.hidden=select.value!=='custom';if(select.value!=='custom'){duration.value=select.value;change(duration,'input');}else duration.focus();});
   card.dataset.sd02='ready';}}
  if(rows){new MutationObserver(enhanceRates).observe(rows,{childList:true});enhanceRates();}
  host.classList.add('sd02-group');host.dataset.sd02='ready';
 }
 function mount(d){serviceBasics(d);serviceRates(d);serviceCoverage(d);transport(d);}
 if(typeof module==='object'&&module.exports)module.exports={parts,serviceRates,townLabels,serviceCoverage,transport,mount};
 else if(root.document){const boot=()=>{const d=root.document,target=$(d,'list-service')||$(d,'draftForm');if(!target)return;let pending=false;const run=()=>{pending=false;mount(d);};const schedule=()=>{if(pending)return;pending=true;queueMicrotask(run);};new MutationObserver(schedule).observe(target,{childList:true,subtree:true});schedule();};if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();}
})(typeof window==='undefined'?globalThis:window);

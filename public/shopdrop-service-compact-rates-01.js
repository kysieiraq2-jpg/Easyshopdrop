/* SERVICE-USABILITY-01: service-only presentation of existing authoritative rate inputs.
   No database access, no payment, pricing, publishing or booking changes. */
(function(root){
 'use strict';
 const UNITS=[['hour','Per hour'],['half_day','Per half-day'],['day','Per day'],['night','Per night'],['week','Per week'],['month','Per month'],['kilometre','Per kilometre'],['trip','Per trip'],['load','Per load'],['visit','Per visit'],['job','Per completed job'],['square_metre','Per square metre']];
 const minimumLabels={hour:'hours',half_day:'half-days',day:'days',night:'nights',week:'weeks',month:'months',kilometre:'kilometres',trip:'trips',load:'loads',visit:'visits',job:'jobs',square_metre:'square metres',gig:'gigs',event:'events',treatment:'treatments'};
 const PRESETS=[['','Not specified'],['15','15 minutes'],['30','30 minutes'],['45','45 minutes'],['60','1 hour'],['90','1 hour 30 minutes'],['120','2 hours'],['180','3 hours'],['240','4 hours'],['480','8 hours'],['720','12 hours'],['1440','24 hours'],['custom','Custom duration']];
 const make=(doc,tag,text)=>{const e=doc.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 function option(doc,value,label){const e=make(doc,'option',label);e.value=value;return e;}
 function labelField(doc,title,input){const l=make(doc,'label');l.className='sd-rate-field01';l.append(make(doc,'span',title),input);return l;}
 function compact(doc){
  const host=doc.getElementById('shopdropExtraServiceRates');
  if(!host||host.dataset.serviceCompact01==='ready')return false;
  const section=host.querySelector('section');if(!section)return false;
  const inputs=Array.from(section.querySelectorAll('input'));
  const original=new Map();
  for(const [unit,name] of UNITS){
   const price=inputs.find(e=>e.getAttribute('aria-label')===name+' price');
   const duration=inputs.find(e=>e.getAttribute('aria-label')===name+' duration in minutes per unit');
   const capacity=inputs.find(e=>e.getAttribute('aria-label')===name+' maximum concurrent bookings');
   const line=price?.parentNode;
   if(!price||!duration||!capacity||line?.parentNode!==section||duration.parentNode!==line||capacity.parentNode!==line)return false;
   original.set(unit,{name,price,duration,capacity,line});
  }
  const children=Array.from(section.children);
  const firstLine=children.indexOf(original.get(UNITS[0][0]).line);
  const lastLine=children.indexOf(original.get(UNITS[UNITS.length-1][0]).line);
  if(firstLine<2||lastLine-firstLine!==UNITS.length-1)return false;
  const availability=children.slice(lastLine+1);
  if(!availability.length||!availability.some(e=>e.textContent.trim()==='Operating days')||!availability.some(e=>e.textContent.trim()==='Operating hours'))return false;
  const picker=make(doc,'div');picker.className='sd-rate-picker01';
  const cards=make(doc,'div');cards.className='sd-rate-cards01';
  const selector=make(doc,'select');selector.id='shopdropAdditionalRateChoice01';selector.setAttribute('aria-label','Choose an additional pricing method');
  const add=make(doc,'button','Add pricing method');add.type='button';add.className='sd-rate-button01';
  const controls=make(doc,'div');controls.className='sd-rate-picker-controls01';
  controls.append(labelField(doc,'Additional pricing method (optional)',selector),add);picker.append(controls,cards);
  const schedule=make(doc,'details');schedule.className='sd-rate-schedule01';
  const scheduleSummary=make(doc,'summary','Operating days, hours & package details');
  schedule.append(scheduleSummary);
  const active=new Map();
  function refresh(){
   const previous=selector.value;
   const available=UNITS.filter(([unit])=>!active.has(unit));
   selector.replaceChildren(option(doc,'',available.length?'Choose a pricing method':'All pricing methods added'),...available.map(([unit,name])=>option(doc,unit,name)));
   selector.value=available.some(([unit])=>unit===previous)?previous:'';
   selector.disabled=!available.length;add.disabled=!selector.value;
  }
  function show(unit){
   const item=original.get(unit);if(!item||active.has(unit))return false;
   const {name,price,duration,capacity,line}=item;
   const card=make(doc,'section');card.className='sd-extra-rate01';card.dataset.rateUnit=unit;
   const heading=make(doc,'h4',name);card.append(heading,labelField(doc,'Amount (R)',price));
   const advanced=make(doc,'details');advanced.className='sd-rate-advanced01';
   advanced.append(make(doc,'summary','Optional duration & booking capacity'));
   const choice=make(doc,'select');choice.setAttribute('aria-label',name+' estimated duration');
   choice.append(...PRESETS.map(([value,label])=>option(doc,value,label)));
   const custom=labelField(doc,'Custom duration (minutes)',duration);
   const setDurationView=()=>{const v=duration.value;choice.value=PRESETS.some(([value])=>value===v)?v:'custom';custom.hidden=choice.value!=='custom';};
   setDurationView();
   choice.addEventListener('change',()=>{if(choice.value!=='custom')duration.value=choice.value;custom.hidden=choice.value!=='custom';if(!custom.hidden)duration.focus();});
   advanced.append(labelField(doc,'Estimated duration (optional)',choice),custom,labelField(doc,'How many simultaneous bookings? (optional)',capacity));
   if(duration.value||capacity.value)advanced.open=true;
   const remove=make(doc,'button','Remove this rate');remove.type='button';remove.className='sd-rate-remove01';
   remove.addEventListener('click',()=>{
    price.value='';duration.value='';capacity.value='';line.append(price,duration,capacity);
    active.delete(unit);card.remove();refresh();selector.focus();
   });
   card.append(advanced,remove);cards.append(card);active.set(unit,card);refresh();return true;
  }
  selector.addEventListener('change',()=>{add.disabled=!selector.value;});
  add.addEventListener('click',()=>{const unit=selector.value;if(show(unit)){selector.value='';refresh();original.get(unit).price.focus();}});
  // Retain the original DOM input objects used by ShopDropSharedServiceRates.collect.
  // All pre-existing values, if present, remain visible and collectible.
  for(const {line} of original.values()){line.hidden=true;line.style.display='none';}
  children[0].textContent='Additional pricing methods (optional)';
  children[1].textContent='Add another rate only if you offer more than one way to charge.';
  section.insertBefore(picker,children[firstLine]);
  for(const e of availability)schedule.append(e);
  section.append(schedule);
  const dayInputs=Array.from(schedule.querySelectorAll('input')).filter(e=>e.type==='checkbox');
  const times=Array.from(schedule.querySelectorAll('input')).filter(e=>e.type==='time');
  function updateSchedule(){
   const selected=dayInputs.filter(e=>e.checked).length;
   scheduleSummary.textContent='Availability & package details — '+(selected===5&&dayInputs.slice(1,6).every(e=>e.checked)?'Mon–Fri':selected===7?'Every day':selected+' day'+(selected===1?'':'s'))+(times.length===2?' · '+times[0].value+'–'+times[1].value:'');
   if(!selected||times.length===2&&(!times[0].value||!times[1].value||times[0].value===times[1].value))schedule.open=true;
  }
  for(const e of [...dayInputs,...times])e.addEventListener('change',updateSchedule);
  updateSchedule();
  for(const [unit,item] of original)if(item.price.value||item.duration.value||item.capacity.value)show(unit);
  refresh();host.dataset.serviceCompact01='ready';return true;
 }
 function mount(doc){
  const service=doc.getElementById('list-service');if(!service)return false;
  const unit=doc.getElementById('su'),minimum=doc.getElementById('shopdropMinBookingLabel01');
  if(unit&&minimum){const update=()=>{minimum.textContent='Minimum booking ('+(minimumLabels[unit.value]||'units')+')';};unit.addEventListener('change',update);update();}
  return compact(doc);
 }
 if(typeof module==='object'&&module.exports)module.exports={compact,mount,UNITS};
 else if(root.document){const init=()=>mount(root.document);if(root.document.readyState==='loading')root.document.addEventListener('DOMContentLoaded',init,{once:true});else init();}
})(typeof window==='undefined'?globalThis:window);

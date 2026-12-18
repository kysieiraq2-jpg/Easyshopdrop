
/* Shop&Drop Phase 6C — Product and service listing bridge.
   Existing product submission preserved.
   Adds service location, coverage and Supabase submission.
   Seller receives their requested net amount; buyer fee is separate.
   Supabase RLS and server-side approval remain authoritative. */
(function(){
  'use strict';

  const URL='https://dtkdvvxpwonywtsgqmdx.supabase.co';
  const KEY='sb_publishable_yHOcyzuuSWDzshhcAF9N8Q_7JiGFq2q';
  let clientPromise;
  const checkedUser=async sb=>(await import('./shopdrop-auth-session-01.js?v=01')).verifiedUser(sb);

  function client(){
    return clientPromise ||= import('https://esm.sh/@supabase/supabase-js@2')
      .then(m=>m.createClient(URL,KEY,{
        auth:{
          persistSession:true,
          autoRefreshToken:true,
          detectSessionInUrl:true
        }
      }))
      .catch(e=>{clientPromise=null;throw e;});
  }

  const el=id=>document.getElementById(id);

  function value(id){
    return String(el(id)?.value??'').trim();
  }

  function positive(id,label){
    const n=Number(value(id));
    if(!value(id)||!Number.isFinite(n)||n<=0)
      throw Error('Enter a valid '+label+'.');
    return n;
  }

  // An ordinary advert requires an authenticated, unsuspended account.
// Provider payout onboarding is independent from advertising.
async function verifySeller(sb,userId){
  const {data,error}=await sb.from('seller_verification_status')
    .select('suspended_at').eq('seller_id',userId).maybeSingle();
  if(error)throw Error('Unable to check account restrictions. Please try again.');
  if(data?.suspended_at)throw Error('This account is suspended. Contact support.');
  return true;
}

  // Existing private courier collection address.
  async function preparePickupAddresses(sb,userId){
    if(el('shopdropPickupAddress'))return;

    const anchor=el('shippingWeightKg');
    if(!anchor)return;

    const wrapper=document.createElement('div');
    wrapper.id='shopdropPickupAddressWrapper';

    const label=document.createElement('label');
    label.htmlFor='shopdropPickupAddress';
    label.textContent='Courier collection address (optional)';

    const select=document.createElement('select');
    select.id='shopdropPickupAddress';

    const fallback=new Option(
      'Use my default registered address',''
    );
    select.add(fallback);

    const {data,error}=await sb.from('addresses')
      .select(
        'id,address_label,city,country_code,is_default'
      )
      .eq('user_id',userId)
      .order('is_default',{ascending:false});

    if(error){
      throw Error(
        'Cannot load your private collection addresses: '+
        error.message
      );
    }

    for(const a of data||[]){
      select.add(new Option(
        [
          a.address_label||'Saved address',
          a.city,
          a.country_code
        ].filter(Boolean).join(' — '),
        a.id
      ));
    }

    const defaultAddress=(data||[])
      .find(a=>a.is_default);

    if(defaultAddress){
      fallback.value=defaultAddress.id;
    }else if((data||[]).length){
      fallback.textContent=
        'Choose a saved collection address';
    }else{
      fallback.textContent=
        'Save a collection address in My Account first';
    }

    const hint=document.createElement('small');
    hint.textContent=
      'To collect from another location, save that '+
      'address privately in My Account first.';

    wrapper.append(label,select,hint);

    anchor.closest('label')?.after(wrapper) ||
      anchor.parentElement?.after(wrapper);
  }

  async function initPickupAddress(){
    try{
      const sb=await client();
      const {data:{user}}=await checkedUser(sb);

      if(user){
        await preparePickupAddresses(sb,user.id);
      }
    }catch(e){
      console.warn(
        'ShopDrop pickup address selector:',e
      );
    }
  }

  if(document.readyState==='loading'){
    document.addEventListener(
      'DOMContentLoaded',
      initPickupAddress,
      {once:true}
    );
  }else{
    initPickupAddress();
  }

  // Existing product submission preserved.
  async function submitProduct(){
    const status=el('productStatus');
    status.hidden=false;

    const button=document.querySelector(
      'button[onclick="add()"]'
    );

    if(button)button.disabled=true;

    try{
      const sb=await client();

      const {
        data:{user},
        error:authError
      }=await checkedUser(sb);

      if(authError?.shopdropTemporary)throw authError;
      if(authError||!user){
        throw Error(
          'Sign in to your seller account first.'
        );
      }

      await verifySeller(sb,user.id);

      const title=value('n');
      const category=value('mainCategory');
      const subcategory=value('c');

      const categoryName=
        el('mainCategory')?.selectedOptions
          ?.[0]?.textContent?.trim();

      const subcategoryName=
        el('c')?.selectedOptions?.[0]?.dataset?.name ||
        el('c')?.selectedOptions?.[0]
          ?.textContent?.trim();

      if(!title||!category||!subcategory){
        throw Error(
          'Enter product name and select both categories.'
        );
      }

      if(!el('releaseConfirm')?.checked){
        throw Error(
          'Confirm you can hand the item to a courier.'
        );
      }

      const sellerTarget=positive(
        'p','seller asking price'
      );

      const quantity=Number(value('s'));

      if(
        !Number.isSafeInteger(quantity)||
        quantity<1
      ){
        throw Error(
          'Enter a whole-number stock quantity of at least 1.'
        );
      }

      const country=value('productCountry');
      const currency=value('productCurrency');

      if(
        !/^[A-Z]{2}$/.test(country)||
        !/^[A-Z]{3}$/.test(currency)
      ){
        throw Error(
          'Select a valid country and currency.'
        );
      }

      const payload={
        seller_id:user.id,
        title,
        category:categoryName,
        subcategory:subcategoryName,
        condition:value('condition'),
        price:sellerTarget,
        currency,
        country_code:country,
        location:[
          value('productRegion'),
          value('productCity')
        ].filter(Boolean).join(', ')||null,
        quantity,
        listing_status:'pending',
        shipping_weight_kg:
          positive('shippingWeightKg','packed weight'),
        shipping_length_cm:
          positive('shippingLengthCm','packed length'),
        shipping_width_cm:
          positive('shippingWidthCm','packed width'),
        shipping_height_cm:
          positive('shippingHeightCm','packed height')
      };

      const pickupAddressId=value(
        'shopdropPickupAddress'
      );

      if(
        el('shopdropPickupAddress') &&
        !pickupAddressId
      ){
        throw Error(
          'Save or select a private courier collection '+
          'address in My Account before listing.'
        );
      }

      if(pickupAddressId){
        const {
          data:owned,
          error:addressError
        }=await sb.from('addresses')
          .select('id')
          .eq('id',pickupAddressId)
          .eq('user_id',user.id)
          .maybeSingle();

        if(addressError||!owned){
          throw Error(
            'Select a collection address belonging to your account.'
          );
        }

        payload.pickup_address_id=pickupAddressId;
      }

      // Fix40: Require 1–6 photos before saving.
      const photos=window.ShopDropProductPhotos;

      if(
        !photos ||
        photos.count()<1 ||
        photos.count()>6
      ){
        throw Error(
          'Select one to six product photographs first.'
        );
      }

      // Resume the same pending product after failed upload.
      let data=photos.pendingProduct();

      if(data){
        const {
          data:saved,
          error:resumeError
        }=await sb.from('products')
          .select('id,listing_reference,listing_status')
          .eq('id',data.id)
          .eq('seller_id',user.id)
          .single();

        if(
          resumeError ||
          !saved ||
          saved.listing_status!=='pending'
        ){
          throw Error(
            'Cannot resume this product. '+
            'Contact Shop&Drop support.'
          );
        }

        data=saved;

      }else{
        const {
          data:created,
          error
        }=await sb.from('products')
          .insert(payload)
          .select('id,listing_reference,listing_status')
          .single();

        if(error){
          throw Error(
            'Listing could not be saved: '+
            error.message
          );
        }

        data=created;
        photos.setPending(data);
      }

      let photoCount;

      try{
        photoCount=await photos.attach(
          sb,
          user.id,
          data,
          text=>{
            status.textContent=text;
          }
        );

      }catch(photoError){
        throw Error(
          'Product '+
          (data.listing_reference||data.id)+
          ' has been saved, '+
          'but photos are incomplete: '+
          (photoError?.message||'upload failed')+
          '. Keep this page open and press Submit '+
          'to retry the SAME product.'
        );
      }

      status.textContent=
        'Product saved with '+photoCount+
        ' photos. Reference: '+
        (data.listing_reference||data.id)+
        '. Status: '+data.listing_status+
        '. Publication follows the existing automated checks.';

    }catch(e){
      status.textContent=
        e?.message||'Unable to submit product.';
    }finally{
      if(button)button.disabled=false;
    }
  }

  window.add=submitProduct;

  // Other Services: operating location and coverage.
  function initServiceCoverage(){
    const area=el('sarea');

    if(
      !area||
      el('shopdropServiceCoverageMode')
    )return;

    const areaLabel=area.closest('label');
    if(!areaLabel)return;

    const label=document.createElement('label');
    label.className='field';

    const heading=document.createElement('span');
    heading.textContent=
      'Where can you provide this service?';

    const select=document.createElement('select');
    select.id='shopdropServiceCoverageMode';

    for(const [key,name] of [
      [
        'local',
        'My base town and listed surrounding towns'
      ],
      [
        'selected',
        'Selected towns or provinces'
      ],
      [
        'nationwide',
        'Anywhere in South Africa'
      ]
    ]){
      select.add(new Option(name,key));
    }

    label.append(heading,select);
    areaLabel.before(label);

    const areaHeading=areaLabel.querySelector(
      'span'
    );

    if(areaHeading){
      areaHeading.textContent=
        'Additional towns or provinces (comma-separated)';
    }

    area.placeholder='e.g. Centurion, Midrand';

    const note=document.createElement('p');
    note.className='helper';
    note.textContent=
      'Your base town and province appear publicly, '+
      'never your street address. For local coverage, '+
      'list nearby towns you serve. Nationwide providers '+
      'can quote travel charges before booking.';

    areaLabel.after(note);

    select.onchange=()=>{
      areaLabel.hidden=
        select.value==='nationwide';
    };

    select.onchange();
  }

  // Display the established Shop&Drop buyer fee.
  // Final charges remain backend-authoritative.
  function serviceFeePreviewLive(){ /* Fee display is checkout-only; compatibility hook. */ }

  function selectedServiceAreas(){
    const raw=value('sarea');

    const areas=[
      ...new Set(
        raw.split(',')
          .map(x=>x.trim())
          .filter(Boolean)
      )
    ];

    if(
      areas.length>30||
      areas.some(x=>
        x.length<2||x.length>120
      )
    ){
      throw Error(
        'Enter up to 30 valid towns or provinces, '+
        'separated by commas.'
      );
    }

    return areas;
  }

  function serviceDate(id){
    const raw=value(id);
    if(!raw)return null;

    const d=new Date(raw);

    if(Number.isNaN(d.getTime())){
      throw Error(
        'Enter valid service availability dates.'
      );
    }

    return d.toISOString();
  }

  // Shared photo selection for Other Services.
// Uses the same original-byte reader as Dispatch.
const serviceCameraPhotos=[];
const serviceGalleryPhotos=[];
let serviceCameraBusy=false;
let serviceGalleryBusy=false;

function serviceSelectedPhotos(){
  return [
    ...serviceGalleryPhotos,
    ...serviceCameraPhotos
  ];
}

function servicePhotoLocked04(){return serviceGalleryBusy||serviceCameraBusy||serviceSubmissionBusy09b||serviceSubmissionFinished01;}
function servicePhotoCount(){
  const count=serviceSelectedPhotos().length;
  const label=document.getElementById('servicePhotoCount');
  if(label)label.textContent=count?count+' of 6 photographs selected.':'No photographs selected yet.';
  for(const id of ['serviceGalleryPhotos','serviceCameraPhoto']){const input=document.getElementById(id);if(input)input.disabled=servicePhotoLocked04();}
  window.ShopDropSpecialAdvertQuality04?.syncPreview(label,[serviceGalleryPhotos,serviceCameraPhotos],servicePhotoLocked04,servicePhotoCount);
}

async function preserveServicePhotos(files){
  // Original supported bytes and the established shared photo reader are retained.
  return window.ShopDropSpecialAdvertQuality04.selectFiles(files,6-serviceSelectedPhotos().length);
}

function initServicePhotos(){
 const gallery=document.getElementById('serviceGalleryPhotos'),camera=document.getElementById('serviceCameraPhoto');
 if(!gallery||!camera)return;
 async function choose(input,destination){
  const label=document.getElementById('servicePhotoCount');
  if(servicePhotoLocked04()){input.value='';return;}
  const files=Array.from(input.files||[]);if(!files.length)return;
  serviceGalleryBusy=input===gallery;serviceCameraBusy=input===camera;servicePhotoCount();
  let errors=[];
  try{
   const result=await window.ShopDropSpecialAdvertQuality04.selectFiles(files,6-serviceSelectedPhotos().length,{progress:(i,n)=>{if(label)label.textContent='Preparing photograph '+i+' of '+n+'…';}});
   destination.push(...result.selected);errors=result.errors;
   void window.ShopDropAdGalleryUploader?.precheckGallery?.(result.selected)?.catch(()=>{});
  }catch(e){errors.push(e?.message||'Unable to prepare photographs.');}
  finally{input.value='';serviceGalleryBusy=false;serviceCameraBusy=false;servicePhotoCount();if(label&&errors.length)label.textContent+=' '+errors.join(' ');}
 }
 gallery.addEventListener('change',()=>choose(gallery,serviceGalleryPhotos));
 camera.addEventListener('change',()=>choose(camera,serviceCameraPhotos));
 servicePhotoCount();
}

  // ACTIVATION-AUDIT-09B: publication is the final authenticated step.
  // Keep only the completed draft's reference and counts for an explicit retry.
  // The existing gallery uploader and additional-rate writer remain authoritative.
  const servicePublicationUUID09b=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
  const servicePublicationMemory09b=new Map();
  let serviceSubmissionBusy09b=false;
  let serviceSubmissionFinished01=false;
  function showNextServiceAdvertisement01(){
    serviceSubmissionFinished01=true;
  const panel=el('shopdropNextServiceAd01');
  if(!panel)return;
  const link=panel.querySelector('a');
  if(!link)return;
  link.href='./seller.html?new=1&start='+Date.now()+'#sn';
  link.onclick=event=>{if(event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){event.preventDefault();window.location.replace(link.href);}};
  panel.hidden=false;
  link.scrollIntoView?.({block:'center',behavior:'auto'});
  }

  const publicationKey09b=owner=>'shopdrop-service-publication-09b:'+owner;

  function validServicePublication09b(record){
    return !!record && typeof record.service_id==='string' &&
      servicePublicationUUID09b.test(record.service_id) &&
      Number.isInteger(record.photo_count) && record.photo_count>=1 && record.photo_count<=6 &&
      Number.isInteger(record.rate_count) && record.rate_count>=0 && record.rate_count<=30;
  }

  function savedServicePublication09b(owner){
    const memory=servicePublicationMemory09b.get(owner);
    if(validServicePublication09b(memory))return memory;
    try{
      const raw=JSON.parse(sessionStorage.getItem(publicationKey09b(owner))||'null');
      if(validServicePublication09b(raw)){
        const record={service_id:raw.service_id.toLowerCase(),photo_count:raw.photo_count,rate_count:raw.rate_count};
        servicePublicationMemory09b.set(owner,record);
        return record;
      }
    }catch(_){}
    return null;
  }

  function rememberServicePublication09b(owner,record){
    if(!validServicePublication09b(record))throw Error('Saved service reference could not be verified.');
    const body={service_id:record.service_id.toLowerCase(),photo_count:record.photo_count,rate_count:record.rate_count};
    const remembered={...body,samePage:true};
    servicePublicationMemory09b.set(owner,remembered);
    try{sessionStorage.setItem(publicationKey09b(owner),JSON.stringify(body));}catch(_){}
    return remembered;
  }

  function clearServicePublication09b(owner,record){
    if(savedServicePublication09b(owner)?.service_id!==record.service_id)return;
    servicePublicationMemory09b.delete(owner);
    try{sessionStorage.removeItem(publicationKey09b(owner));}catch(_){}
  }

  async function publishSavedService09b(sb,record){
    if(!validServicePublication09b(record))throw Error('Saved service reference could not be verified.');
    const {data,error}=await sb.functions.invoke('shopdrop-service-publication-09b',{
      body:{service_id:record.service_id,photo_count:record.photo_count,rate_count:record.rate_count}
    });
    if(error || data?.ok!==true || data.published!==true ||
       data.service_id!==record.service_id || data.listing_status!=='approved' ||
       typeof data.already_published!=='boolean' || data.payment_enabled!==false || data.funds_moved!==false){
      throw Error('Publication has not been confirmed.');
    }
  }

  function resetServiceForm09b(){
    el('sn').value='';
    el('sp').value='';
    serviceGalleryPhotos.length=0;
    serviceCameraPhotos.length=0;
    servicePhotoCount();
    serviceFeePreviewLive();
  }

  function showSavedService09b(status,owner,record){
    status.textContent='Your service details, photographs and rates are saved. Reference: '+record.service_id+
      '. Publication has not been confirmed. Retry this saved advertisement without creating a duplicate. No payment is taken.';
    const retry=document.createElement('button');
    retry.type='button';
    retry.textContent='Retry publication';
    const keep=document.createElement('button');
    keep.type='button';
    keep.textContent='Keep saved advertisement and start another';
    retry.addEventListener('click',async()=>{
      if(serviceSubmissionBusy09b)return;
      serviceSubmissionBusy09b=true;
      retry.disabled=true;
      keep.disabled=true;
      const submit=document.querySelector('button[onclick="addService()"]');
      if(submit)submit.disabled=true;
      try{
        const sb=await client();
        const {data:{user},error}=await checkedUser(sb);
        if(error?.shopdropTemporary)throw error;
        if(error||!user||user.is_anonymous===true||user.id!==owner ||
           savedServicePublication09b(owner)?.service_id!==record.service_id){
          throw Error('Sign in to the original advertiser account to retry.');
        }
        await publishSavedService09b(sb,record);
        clearServicePublication09b(owner,record);
        status.textContent='Your service advertisement is posted! Reference: '+record.service_id+
          '. No listing fee or bank approval is required to advertise.';
        if(record.samePage)resetServiceForm09b();
        showNextServiceAdvertisement01();
      }catch(e){
        showSavedService09b(status,owner,record);
        const note=document.createElement('p');
        note.textContent=e?.message||'Publication could not be confirmed.';
        status.append(note);
      }finally{
        serviceSubmissionBusy09b=false;
        if(submit)submit.disabled=serviceSubmissionFinished01;
      }
    });
    keep.addEventListener('click',()=>{
      if(serviceSubmissionBusy09b)return;
      clearServicePublication09b(owner,record);
      status.textContent='Saved advertisement reference: '+record.service_id+
        '. The saved advertisement has not been deleted. Complete the form to submit another advertisement.';
      if(record.samePage)resetServiceForm09b();
    });
    status.append(retry,keep);
  }

  async function submitService(){
    const status=el('serviceStatus');
    if(!status||serviceSubmissionBusy09b||serviceSubmissionFinished01)return;
    if(serviceGalleryBusy||serviceCameraBusy){status.hidden=false;status.textContent='Please wait for your pictures.';return;}
    serviceSubmissionBusy09b=true;servicePhotoCount();

    status.hidden=false;

    const button=document.querySelector(
      'button[onclick="addService()"]'
    );

    if(button)button.disabled=true;

    try{
      const sb=await client();

      const {
        data:{user},
        error:authError
      }=await checkedUser(sb);

      if(authError?.shopdropTemporary)throw authError;
      if(authError||!user||user.is_anonymous===true){
        throw Error(
          'Sign in before advertising a service.'
        );
      }

      const saved09b=savedServicePublication09b(user.id);
      if(saved09b){
        showSavedService09b(status,user.id,saved09b);
        return;
      }

      const title=value('sn');
      const category=value('sc');
      const subcategory=value('ssc');
      const description=value('sd');

      const price=window.ShopDropSpecialAdvertQuality04.amount(value('sp'));

      const minUnits=positive(
        'smin','minimum booking units'
      );

      const country=value('serviceCountry');
      const currency=value('serviceCurrency');

      const baseTown=value('serviceCity');
      const baseProvince=value('serviceRegion');

      const mode=value(
        'shopdropServiceCoverageMode'
      );

      const areas=
        mode==='nationwide'
          ?[]
          :selectedServiceAreas();

      if(
        title.length<3||
        title.length>200
      ){
        throw Error(
          'Enter a valid service title.'
        );
      }

      if(!category||!subcategory){
        throw Error(
          'Choose a service category and subcategory.'
        );
      }

      if(!description){
        throw Error(
          'Describe what the service includes.'
        );
      }

      if(
        country!=='ZA'||
        currency!=='ZAR'
      ){
        throw Error(
          'South Africa and ZAR are required for the initial launch.'
        );
      }

      if(
        baseTown.length<2||
        baseTown.length>120||
        baseProvince.length<2||
        baseProvince.length>120
      ){
        throw Error(
          'Enter the service provider base town and province.'
        );
      }

      if(
        ![
          'local',
          'selected',
          'nationwide'
        ].includes(mode)
      ){
        throw Error(
          'Choose where you are willing to provide the service.'
        );
      }

      if(
        mode==='selected'&&
        !areas.length
      ){
        throw Error(
          'Enter the towns or provinces where you provide this service.'
        );
      }

      const from=serviceDate('sfrom');
      const until=serviceDate('sto');

      if(
        from&&
        until&&
        new Date(until)<=new Date(from)
      ){
        throw Error(
          'Availability end must be after availability start.'
        );
      }

      const photoUrl=value('sphoto');

      if(
        photoUrl&&
        (
          !photoUrl.startsWith('https://')||
          photoUrl.length>2000
        )
      ){
        throw Error(
          'Service photo link must be a valid HTTPS URL.'
        );
      }

      if(serviceCameraBusy||serviceGalleryBusy){
        throw Error('Please wait for your pictures.');
      }

      const extraRates=
      window.ShopDropSharedServiceRates
        ?.collect('shopdropExtraServiceRates',{pricing_unit:value('su')||'job',price_zar:price,minimum_units:minUnits});

    if(!Array.isArray(extraRates)||extraRates.length>30){
      throw Error('Additional rate form unavailable or too many rates.');
    }

      const servicePhotos=serviceSelectedPhotos();
      if(servicePhotos.length<1 ||
         servicePhotos.length>6){
        throw Error('Choose 1 to 6 photographs.');
      }

      const photoReader=
        window.ShopDropSharedPhotoReader;
      if(!photoReader?.readSelection){
        throw Error('Photograph reader unavailable.');
      }
      // SERVICE-PHOTO-SCREEN-01: run the original product scanner before saving.
      const screeningUploader=window.ShopDropAdGalleryUploader;
      if(!screeningUploader?.screenGallery)throw Error('Photograph screening unavailable. Refresh and try again.');
      status.textContent='Checking photographs…';
      const screenedGallery=await screeningUploader.screenGallery(servicePhotos,progress=>{
        if(progress?.state==='scanning')status.textContent='Checking photograph '+progress.current+' of '+progress.total+'…';
      });

      const payload={
        provider_id:user.id,
        title,
        description,
        category,
        subcategory,
        pricing_unit:value('su')||'job',
        price,
        currency,
        country_code:country,
        location:baseTown+', '+baseProvince,
        base_town:baseTown,
        base_province:baseProvince,
        coverage_mode:mode,
        covered_areas:areas,
        minimum_booking_units:minUnits,
        service_photo_url:photoUrl||null,
        available_from:from,
        available_until:until,
        listing_status:'pending',
        publication_after_upload:true
      };

      status.textContent=
        'Saving your service advertisement securely…';

      const {data,error}=await sb.from('services')
        .insert(payload)
        .select('id,listing_status,price,pricing_unit,minimum_booking_units')
        .single();

      if(error||!data||!servicePublicationUUID09b.test(String(data.id||''))||data.listing_status!=='pending'){
        throw Error(
          'Service could not be saved as a pending advertisement: '+
          (error?.message||'Saved reference could not be verified.')
        );
      }

      if(window.ShopDropSpecialAdvertQuality04.minor(data.price)!==window.ShopDropSpecialAdvertQuality04.minor(price)||data.pricing_unit!==payload.pricing_unit||Number(data.minimum_booking_units)!==minUnits)throw Error('Saved service price could not be confirmed. Keep this reference: '+data.id+'. Do not create a duplicate.');
      status.textContent=
        'Service saved. Uploading photographs...';

    const uploader=
      window.ShopDropAdGalleryUploader;

    if(!uploader?.uploadGallery){
      throw Error(
        'Service saved, but photograph uploader '+
        'is unavailable. Reference: '+data.id
      );
    }

    try{
      const gallery=await uploader.uploadGallery({
        client:sb,
        kind:'service',
        advertisementId:data.id,
        files:servicePhotos,
        onProgress:(i,n)=>{status.textContent='Uploading photograph '+i+' of '+n+'…';},
        screenedGallery
      });
      if(gallery?.advertisementId!==data.id||gallery.kind!=='service'||gallery.savedCount!==servicePhotos.length){
        throw Error('Photograph upload could not be confirmed.');
      }
    }catch(photoError){
      throw Error(
        'Service saved. Reference: '+data.id+
        '. Photographs need attention: '+
        (photoError?.message||'Upload incomplete')
      );
    }

    if(extraRates.length){
      status.textContent=
        'Saving advertised service rates...';

      try{
        const savedRates=await window.ShopDropSharedServiceRates.save(
          sb,'service',data.id,extraRates
        );
        if(savedRates!==extraRates.length)throw Error('Additional rate upload could not be confirmed.');
      }catch(rateError){
        throw Error(
          'Service and photographs saved. Reference: '+
          data.id+
          '. Additional rates need attention: '+
          rateError.message
        );
      }
    }

    const completed09b=rememberServicePublication09b(user.id,{
      service_id:data.id,photo_count:servicePhotos.length,rate_count:extraRates.length
    });
    status.textContent='Publishing your completed service advertisement…';
    try{
      await publishSavedService09b(sb,completed09b);
    }catch(_){
      showSavedService09b(status,user.id,completed09b);
      return;
    }
    clearServicePublication09b(user.id,completed09b);
    status.textContent='Your service advertisement is posted! Reference: '+data.id+
      '. No listing fee or bank approval is required to advertise. Your public location is '+
      baseTown+', '+baseProvince+'.';
    resetServiceForm09b();
    showNextServiceAdvertisement01();

    }catch(e){
      status.textContent=
        e?.message||
        'Unable to submit service.';
    }finally{
      serviceSubmissionBusy09b=false;
      if(button)button.disabled=serviceSubmissionFinished01;
      servicePhotoCount();
    }
  }

  function initService(){
    if(!el('sarea'))return;

    initServiceCoverage();
    initServicePhotos();
  window.ShopDropSharedServiceRates
    ?.mount('shopdropExtraServiceRates','service');


    window.addService=submitService;
    window.serviceFeePreview=serviceFeePreviewLive;

    if(el('su')){
      el('su').onchange=
        serviceFeePreviewLive;
    }

    serviceFeePreviewLive();
  }

  if(document.readyState==='loading'){
    document.addEventListener(
      'DOMContentLoaded',
      initService,
      {once:true}
    );
  }else{
    initService();
  }
})();

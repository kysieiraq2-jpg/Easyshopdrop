/*
 Shop&Drop Fix87
 Isolated advertisement gallery uploader.
 Not connected to any live page.
 No payment, booking or product changes.
*/
(() => {
  'use strict';

  const TYPES=Object.freeze({
    service:{
      bucket:'shopdrop-service-ad-gallery',
      table:'shopdrop_service_ad_photos',
      parent:'service_id',
      ownerTable:'services'
    },
    vehicle:{
      bucket:'shopdrop-vehicle-ad-gallery',
      table:'shopdrop_vehicle_ad_photos',
      parent:'vehicle_advert_id',
      ownerTable:'shopdrop_vehicle_adverts'
    }
  });

  const MIME=Object.freeze({
    'image/jpeg':'jpg',
    'image/png':'png',
    'image/webp':'webp'
  });

  const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  // SERVICE-PHOTO-SCREEN-01: reuse the original product scanner for both galleries.
  // Tokens are private, single-use, and bound to the exact selected File objects.
  const screenedSelections=new WeakMap();

  async function scanGalleryBytes(blobs,onProgress=()=>{}){
    const scanner=await import('./shopdrop-free-photo-screen.mjs?v=admin2-photo-rate-01');
    if(typeof scanner.scanPhotos!=='function')throw Error('Photograph screening unavailable. Refresh and try again.');
    const results=await scanner.scanPhotos(blobs,onProgress);
    if(!Array.isArray(results)||results.length!==blobs.length){
      throw Error('Photograph screening incomplete. Please try again.');
    }
    const rejected=results.find(result=>result?.status==='reject');
    if(rejected)throw Error('Photograph blocked: '+(rejected.reason||'Prohibited content detected')+'. Remove or replace the photograph.');
    const uncertain=results.find(result=>result?.status!=='preliminary_pass');
    // Explicit every() also rejects sparse arrays and missing results below.
    if(uncertain || !Array.from(results).every(result=>result?.status==='preliminary_pass')){
      throw Error('Photograph check incomplete: '+(uncertain?.reason||'Screening could not be confirmed')+'. Please try again or replace the photograph.');
    }
  }

  // Start checking already prepared immutable files while the form is being filled.
  // The existing screenGallery gate still verifies the actual prepared upload bytes.
  async function precheckGallery(files){
    const selected=Array.from(files||[]);
    if(selected.length<1||selected.length>6)return;
    const scanner=await import('./shopdrop-free-photo-screen.mjs?v=admin2-photo-rate-01');
    return scanner.scanPhotos(selected);
  }

  async function screenGallery(files,onProgress=()=>{}){
    const selected=Array.from(files||[]);
    if(selected.length<1||selected.length>6)throw Error('Select between 1 and 6 photographs.');
    const reader=window.ShopDropSharedPhotoReader;
    if(!reader?.readSelection)throw Error('Photograph reader unavailable. Refresh and try again.');
    const prepared=await reader.readSelection(selected);
    if(!Array.isArray(prepared)||prepared.length!==selected.length||
       !Array.from(prepared).every(photo=>photo?.blob&&MIME[photo.mime]&&photo.blob.type===photo.mime&&photo.blob.size>0&&photo.blob.size<=10485760)){
      throw Error('Photograph preparation incomplete. Please try again.');
    }
    // The real reader returns frozen descriptors and immutable Blobs.
    const snapshot=prepared.map(photo=>Object.freeze({blob:photo.blob,mime:photo.mime}));
    await scanGalleryBytes(snapshot.map(photo=>photo.blob),onProgress);
    const token=Object.freeze({});
    screenedSelections.set(token,{selected,prepared:snapshot});
    return token;
  }

  function takeScreenedGallery(token,selected){
    const saved=screenedSelections.get(token);
    if(!saved||saved.selected.length!==selected.length||saved.selected.some((file,index)=>file!==selected[index])){
      throw Error('Photograph selection changed. Please submit again to check the photographs.');
    }
    screenedSelections.delete(token);
    return saved.prepared;
  }

  async function uploadGallery({
    client,
    kind,
    advertisementId,
    files,
    screenedGallery=null,
    onProgress=()=>{}
  }){
    if(!client?.auth || !client?.storage ||
       !client?.from){
      throw Error('Supabase client required.');
    }

    const type=TYPES[kind];
    if(!type){
      throw Error('Invalid advertisement type.');
    }

    if(!UUID.test(String(advertisementId))){
      throw Error('Valid advertisement ID required.');
    }

    const selected=Array.from(files||[]);

    if(!selected.length || selected.length>6){
      throw Error('Select between 1 and 6 photographs.');
    }

    // Fix112: Use original-byte reading when available.
    // Preserve the previous uploader when it is absent.
    const reader=window.ShopDropSharedPhotoReader;
    const prepared=screenedGallery===null
      ?(reader?.readSelection
        ?await reader.readSelection(selected)
        :null)
      :takeScreenedGallery(screenedGallery,selected);

    if(!prepared){
    for(const file of selected){
      if(!MIME[file.type] ||
         file.size<1 ||
         file.size>10485760){
        throw Error(
          'JPEG, PNG or WebP required; maximum 10 MB each.'
        );
      }
    }
    }

    const {data:userData,error:userError}=
      await client.auth.getUser();

    if(userError || !userData?.user?.id){
      throw Error('Please sign in first.');
    }

    const userId=userData.user.id;

    const {data:owner,error:ownerError}=
      await client.from(type.ownerTable)
        .select('id')
        .eq('id',advertisementId)
        .eq('provider_id',userId)
        .maybeSingle();

    if(ownerError || !owner){
      throw Error(
        'Advertisement ownership could not be verified.'
      );
    }

    const {data:existing,error:listError}=
      await client.from(type.table)
        .select('photo_position')
        .eq(type.parent,advertisementId);

    if(listError){
      throw Error('Unable to check existing photographs.');
    }

    const occupied=new Set(
      (existing||[]).map(x=>x.photo_position)
    );

    const available=[1,2,3,4,5,6]
      .filter(position=>!occupied.has(position));

    if(selected.length>available.length){
      throw Error(
        'This advertisement already has photographs. '+
        'Maximum six in total.'
      );
    }

    // Legacy callers must also pass screening before the first storage write.
    if(screenedGallery===null){
      await scanGalleryBytes(selected.map((file,index)=>prepared?.[index]?.blob||file));
    }

    const saved=[];

    for(let i=0;i<selected.length;i++){
      onProgress(i+1,selected.length);
      const file=selected[i];
      const originalPhoto=prepared?.[i];
      const uploadBody=originalPhoto?.blob||file;
      const uploadMime=originalPhoto?.mime||file.type;
      const position=available[i];
      const filename=
        crypto.randomUUID()+'.'+MIME[uploadMime];

      const path=[
        userId,
        advertisementId,
        filename
      ].join('/');

      const {error:uploadError}=
        await client.storage.from(type.bucket)
          .upload(path,uploadBody,{
            contentType:uploadMime,
            upsert:false
          });

      if(uploadError){
        throw Error(
          'Photograph '+(i+1)+
          ' could not be uploaded. '+
          saved.length+
          ' earlier photograph(s) were saved. '+(window.ShopDropSpecialAdvertQuality04?.errorStage(uploadError)||'Keep the existing advertisement reference.')
        );
      }

      const record={
        [type.parent]:advertisementId,
        photo_position:position,
        storage_bucket:type.bucket,
        storage_path:path
      };

      const {error:recordError}=
        await client.from(type.table)
          .insert(record);

      if(recordError){
        // Only remove this newly uploaded,
        // unlinked object. Never remove
        // photographs already saved.
        const {error:cleanupError}=
          await client.storage.from(type.bucket)
            .remove([path]);

        if(cleanupError){
          throw Error(
            'Photograph record failed and cleanup '+
            'could not be confirmed. '+
            'Contact support before retrying.'
          );
        }

        throw Error(
          'Photograph record failed. '+
          saved.length+
          ' earlier photograph(s) were saved. '+(window.ShopDropSpecialAdvertQuality04?.errorStage(recordError)||'Keep the existing advertisement reference.')
        );
      }

      saved.push({
        position,
        storage_path:path
      });
    }

    return {
      advertisementId,
      kind,
      savedCount:saved.length,
      photographs:saved
    };
  }

  window.ShopDropAdGalleryUploader=
    Object.freeze({uploadGallery,screenGallery,precheckGallery});
})();

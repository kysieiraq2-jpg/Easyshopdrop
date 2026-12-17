/*
 * Shop&Drop Fix119
 * Free preliminary photograph screening.
 *
 * Tesseract.js: text recognition
 * ZXing: QR and barcode recognition
 *
 * Does not authorize public publication.
 * Does not change existing uploaders.
 */

let workerPromise;
let barcodeReaderPromise;

// PHOTO-SCREEN-02: distinguish contact routes from ordinary object markings.
// OCR cannot determine whether text was physically printed or added digitally.
const patterns = [
  ['Email address', /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i],
  ['Website', /https?:\/\/\S|www\.[a-z0-9]|\b[a-z0-9-]+\.(?:co\.za|com|net|org|me|io|app|biz|info|online)\b/i],
  ['Contact invitation', /\b(?:call|phone|text|message|dm|whatsapp|telegram)\s+(?:me|the seller)\b|\b(?:contact|message)\s+(?:the\s+)?seller\b/i],
  ['Social contact details', /\b(?:whats\s*app|instagram|facebook|telegram|tiktok|signal)\b[^\r\n]{0,25}@[a-z0-9_.-]{2,}/i],
  ['Street address', /\b\d{1,5}\s+(?:[a-z]+\s+){1,4}(?:street|road|avenue|drive|lane|close|crescent)\b/i]
];
const contactCue = /\b(?:phone|telephone|tel|mobile|cell|call|contact|whats\s*app|text|message|sms|fax)\b/i;
const identifierLabel = /(?:\b(?:engine|chassis|serial|model|part|product|item|vin|ean|upc|gtin)(?:[ \t]+(?:number|no\.?|code|id))?|\b[sp]\/[nN])\s*[:#=-]?\s*$/i;
const phonePattern = /(?<![A-Za-z0-9])(?:\+27|0027|0)[ \t().-]*(?:\d[ \t().-]*){8}\d(?![A-Za-z0-9]|[ \t().-]*\d)/g;
function contactPhone(text) {
  for (const line of text.split(/\r?\n/)) {
    for (const match of line.matchAll(phonePattern)) {
      const value=match[0];
      // A clearly labelled product identifier is not a telephone number merely
      // because it has ten digits. An international prefix or contact cue wins.
      if (!value.startsWith('+27') && !value.startsWith('0027') &&
          !contactCue.test(line) && identifierLabel.test(line.slice(0,match.index))) continue;
      return true;
    }
  }
  // Retain protection for clearly formatted international telephone numbers.
  return /(?<![A-Za-z0-9])\+[1-9](?:[ \t().-]*\d){7,14}(?![A-Za-z0-9]|[ \t().-]*\d)/.test(text);
}


const scriptLoads=new Map();

function loadLibrary(url,globalName){
  if(globalThis[globalName]){
    return Promise.resolve(globalThis[globalName]);
  }

  if(!scriptLoads.has(url)){
    const loading=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      let finished=false;

      const timeout=setTimeout(()=>{
        fail(new Error(
          globalName+' library loading timed out'
        ));
      },30000);

      function fail(error){
        if(finished)return;
        finished=true;
        clearTimeout(timeout);
        script.remove();
        reject(error);
      }

      script.src=url;
      script.async=true;

      script.onload=()=>{
        if(finished)return;
        clearTimeout(timeout);
        finished=true;

        const library=globalThis[globalName];

        if(library){
          resolve(library);
        }else{
          reject(new Error(
            globalName+' library did not initialize'
          ));
        }
      };

      script.onerror=()=>fail(new Error(
        globalName+' library download failed'
      ));

      document.head.appendChild(script);
    }).catch(error=>{
      scriptLoads.delete(url);
      throw error;
    });

    scriptLoads.set(url,loading);
  }

  return scriptLoads.get(url);
}

async function getOCRWorker(){
  if(!workerPromise){
    workerPromise=loadLibrary(
      'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
      'Tesseract'
    ).then(async library=>{
      if(typeof library.createWorker!=='function'){
        throw new Error(
          'OCR createWorker unavailable'
        );
      }

      try{
        return await library.createWorker(
          'eng',
          1,
          {
            workerPath:
              'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',
            corePath:
              'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.0.0',
            langPath:
              'https://tessdata.projectnaptha.com/4.0.0',
            workerBlobURL:true
          }
        );
      }catch(error){
        throw new Error(
          'OCR initialization failed: '+
          String(
            error?.message||
            error?.name||
            error
          ).slice(0,180)
        );
      }
    }).catch(error=>{
      workerPromise=null;
      throw error;
    });
  }

  return workerPromise;
}

async function getBarcodeReader(){
  if(!barcodeReaderPromise){
    barcodeReaderPromise=loadLibrary(
      'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js',
      'ZXing'
    ).then(library=>{
      if(!library.BrowserMultiFormatReader){
        throw new Error(
          'Barcode reader unavailable'
        );
      }

      return new library.BrowserMultiFormatReader();
    }).catch(error=>{
      barcodeReaderPromise=null;
      throw error;
    });
  }

  return barcodeReaderPromise;
}

// PHOTO-SCREEN-02: keep the existing detectors, inspect their decoded payloads.
// Neither decoder opens a URL. Unknown/unreadable code results remain review.
function normalizeFormat(format){
  return String(format??'').toLowerCase().replace(/[^a-z0-9]/g,'');
}
function resultCode(result){
  if(!result)return null;
  const format=result.getBarcodeFormat();
  return {format:normalizeFormat(typeof format==='number'?globalThis.ZXing?.BarcodeFormat?.[format]:format),value:result.getText()};
}
async function decodeCode(reader,url){
  try{return resultCode(await reader.decodeFromImageUrl(url));}
  catch(error){
    // ADMIN2-PHOTO-RATE-01: minified ZXing exception names are not stable.
    // A genuine no-code result is normal; all other decoder failures still block screening.
    const NotFound=globalThis.ZXing?.NotFoundException;
    if((typeof NotFound==='function' && error instanceof NotFound)||
       error?.name==='NotFoundException'||error?.constructor?.name==='NotFoundException')return null;
    throw error;
  }
}
async function detectBarcode(file){
  if(typeof globalThis.BarcodeDetector==='function'){
    try{
      // A native reader with no QR support must not suppress the fallback.
      if(typeof BarcodeDetector.getSupportedFormats==='function'){
        const formats=await BarcodeDetector.getSupportedFormats();
        if(!formats.includes('qr_code'))throw Error('QR format unavailable');
      }
      const detector=new BarcodeDetector();
      const bitmap=await createImageBitmap(file);
      try{
        const found=await detector.detect(bitmap);
        if(!Array.isArray(found))throw Error('Invalid barcode result');
        return found.map(item=>({format:normalizeFormat(item.format),value:item.rawValue}));
      }finally{bitmap.close();}
    }catch(error){
      // Use the existing ZXing library if native detection fails.
    }
  }
  const reader=await getBarcodeReader();
  const url=URL.createObjectURL(file);
  try{
    const result=await decodeCode(reader,url);
    if(!result)return [];
    const codes=[result];
    // The multi-format fallback returns one code. Check separately for QR
    // when it found an ordinary barcode so a retail code cannot mask a QR.
    if(result.format!=='qrcode'){
      const QRReader=globalThis.ZXing?.BrowserQRCodeReader;
      if(typeof QRReader!=='function')throw Error('QR reader unavailable');
      const qr=await decodeCode(new QRReader(),url);
      if(qr)codes.push(qr);
    }
    return codes;
  }finally{URL.revokeObjectURL(url);}
}

function inspectText(text) {
  if(typeof text!=='string')return {status:'review',reason:'Text recognition result unavailable'};
  const normalized=text.normalize('NFKC').replace(/[\u200B-\u200D\u2060\uFEFF]/g,'');
  for(const [reason,pattern] of patterns){
    if(pattern.test(normalized))return {status:'reject',reason};
  }
  if(contactPhone(normalized))return {status:'reject',reason:'Telephone number'};
  return {status:'preliminary_pass',reason:normalized.trim()?'Ordinary writing allowed; no prohibited contact details detected':'No prohibited contact details detected'};
}

const retailFormats=Object.freeze({ean13:13,ean8:8,upca:12,upce:8});
const identifierFormats=new Set(['code39','code93','code128','itf','codabar','datamatrix','qrcode','aztec','pdf417']);
function inspectCodes(codes){
  if(!Array.isArray(codes))return {status:'review',reason:'Barcode recognition result unavailable'};
  let uncertain=false;
  for(const code of codes){
    const format=code?.format;
    if(typeof code?.value!=='string'||!code.value.trim()){uncertain=true;continue;}
    const value=code.value.normalize('NFKC').trim();
    if(Object.hasOwn(retailFormats,format)&&/^\d+$/.test(value)&&value.length===retailFormats[format])continue;
    const contact=inspectText(value);
    // Also detect non-web contact schemes and contact-card payloads.
    if(contact.status==='reject'||/^(?:[a-z][a-z0-9+.-]*:\/\/|mailto:|tel:|sms:|smsto:|whatsapp:|geo:|mecard:|begin:vcard)/i.test(value)){
      return {status:'reject',reason:'Code contains an external link or contact details'};
    }
    // Allow recognizable product identifiers, not arbitrary or opaque payloads.
    if(!identifierFormats.has(format)||!(/^[A-Za-z0-9][A-Za-z0-9._/-]{0,79}$/.test(value)))uncertain=true;
  }
  return uncertain?{status:'review',reason:'A code could not be confirmed as an ordinary product identifier'}:{status:'preliminary_pass',reason:'No prohibited contact code detected'};
}


// ADVERT-FLOW-01: scan once per exact immutable image, in this page only.
// Keep all original detectors, resolutions, size rules and decision rules.
// No persisted results, no file names as cache keys, no bypass for incomplete checks.
const photoByteChecks = new Map();
const photoObjectChecks = new WeakMap();
const maxPhotoChecks = 24;
let photoScanQueue = Promise.resolve();
async function photoFingerprint(file){
  try{
    if(!globalThis.crypto?.subtle || typeof file.arrayBuffer!=='function')return null;
    const bytes=await file.arrayBuffer();
    if(bytes.byteLength!==file.size)return null;
    const digest=await globalThis.crypto.subtle.digest('SHA-256',bytes);
    return file.type+':'+file.size+':'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  }catch{return null;}
}
function queuePhotoCheck(file){
  // Tesseract and ZXing share workers/readers. Avoid overlapping recognition jobs.
  // Each job retains the existing parallel OCR and barcode checks.
  const work=photoScanQueue.then(()=>inspectPhotoBytes(file));
  photoScanQueue=work.catch(()=>{});
  return work;
}
function trimPhotoChecks(){
  for(const [key,entry] of photoByteChecks){
    if(photoByteChecks.size<=maxPhotoChecks)break;
    if(entry.done)photoByteChecks.delete(key);
  }
}
function checkedPhoto(file){
  const known=photoObjectChecks.get(file);
  if(known)return known;
  const promise=(async()=>{
    const key=await photoFingerprint(file);
    if(key && photoByteChecks.has(key))return photoByteChecks.get(key).promise;
    const work=queuePhotoCheck(file);
    if(!key)return work;
    const entry={promise:work,done:false};
    photoByteChecks.set(key,entry);
    work.then(result=>{
      entry.done=true;
      if(result.status!=='preliminary_pass'&&result.status!=='reject'&&photoByteChecks.get(key)===entry)photoByteChecks.delete(key);
      trimPhotoChecks();
    },()=>{
      if(photoByteChecks.get(key)===entry)photoByteChecks.delete(key);
    });
    trimPhotoChecks();
    return work;
  })();
  photoObjectChecks.set(file,promise);
  promise.then(result=>{
    if(result.status!=='preliminary_pass'&&result.status!=='reject'&&photoObjectChecks.get(file)===promise)photoObjectChecks.delete(file);
  },()=>{
    if(photoObjectChecks.get(file)===promise)photoObjectChecks.delete(file);
  });
  return promise;
}

async function inspectPhotoBytes(file){
    const [ocrCheck,barcodeCheck] =
      await Promise.allSettled([
        getOCRWorker().then(worker =>
          worker.recognize(file)
        ),
        detectBarcode(file)
      ]);

    // Both checks must finish; an identified prohibited route takes priority.
    const textDecision=ocrCheck.status==='fulfilled'
      ?inspectText(ocrCheck.value?.data?.text)
      :{status:'review',reason:'Text recognition unavailable: '+String(ocrCheck.reason?.message||ocrCheck.reason?.name||'Unknown error').slice(0,80)};
    const barcodeDecision=barcodeCheck.status==='fulfilled'
      ?inspectCodes(barcodeCheck.value)
      :{status:'review',reason:'Barcode check unavailable: '+String(barcodeCheck.reason?.name||'Unknown error').slice(0,80)};
    const decision=[textDecision,barcodeDecision].find(r=>r.status==='reject')
      ||[textDecision,barcodeDecision].find(r=>r.status==='review')
      ||textDecision;
    return decision;
}

export async function scanPhotos(
  files,
  onProgress = () => {}
) {
  const selected = Array.from(files || []);

  if (
    selected.length < 1 ||
    selected.length > 6
  ) {
    throw Error(
      'Choose between 1 and 6 photographs.'
    );
  }

  const results = [];

  for (
    let i = 0;
    i < selected.length;
    i++
  ) {
    const file = selected[i];
    const started = performance.now();

    onProgress({
      state: 'scanning',
      current: i + 1,
      total: selected.length
    });

    if (
      !file.type.startsWith('image/') ||
      !file.size ||
      file.size > 10485760
    ) {
      results.push({
        name: file.name,
        status: 'review',
        reason: 'Invalid or oversized photograph',
        seconds: 0
      });

      continue;
    }

    try {
      const decision=await checkedPhoto(file);

      results.push({
        name: file.name,
        ...decision,
        seconds: Number(
          (
            (performance.now() - started) /
            1000
          ).toFixed(1)
        )
      });

    } catch (error) {
      results.push({
        name: file.name,
        status: 'review',
        reason:
          'Scanner error: '+String(error?.name||'Unknown error').slice(0,80),
        seconds: Number(
          (
            (performance.now() - started) /
            1000
          ).toFixed(1)
        )
      });
    }
  }

  onProgress({
    state: 'finished',
    current: selected.length,
    total: selected.length
  });

  return results;
}

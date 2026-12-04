/* PAY-04R: shared read-only single-payment preview for all three divisions.
 * Never initiates payment, changes a reservation, or redirects a customer. */
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const kinds=new Set(['product','service','dispatch']);
const amounts=['payee_minor','commission_minor','courier_minor','total_minor'];
const minor=n=>Number.isSafeInteger(n)&&n>=0;
const safeAmounts=d=>amounts.every(k=>minor(d?.[k]))&&d.payee_minor>0&&d.total_minor===d.payee_minor+d.commission_minor+d.courier_minor;

export function validPreview(d,e){
  if(!d||!e||!kinds.has(e.kind)||!UUID.test(e.reference_id)||!safeAmounts(e)||!safeAmounts(d))return false;
  if(d.status!=='preview_only'||d.kind!==e.kind||d.reference_id!==e.reference_id.toLowerCase()||d.currency!=='ZAR'||d.payment_authorized!==false||d.provider_session_created!==false||d.payment_url!==null||d.payment_available!==false||d.checkout_ready!==false||d.beneficiaries_verified!==false||d.reservation_locked!==false||d.external_provider_activation_required!==true)return false;
  if(!amounts.every(k=>d[k]===e[k]))return false;
  if(e.kind!=='product')return e.courier_minor===0&&d.courier_quote===null;
  const q=d.courier_quote,expiry=Date.parse(q?.expires_at);
  return e.courier_minor>0&&typeof e.quote_reference==='string'&&e.quote_reference.trim()!==''&&q?.quote_reference===e.quote_reference&&Number.isFinite(expiry)&&expiry>Date.now()&&expiry===Date.parse(e.quote_expires_at);
}

// Use the existing Supabase client and session; do not start another auth client.
export async function fromClient(db,body){
  if(typeof db?.functions?.invoke!=='function')throw Error('Preview unavailable');
  const {data,error}=await db.functions.invoke('shopdrop-single-checkout-preview',{body});
  if(error)throw Error('Preview unavailable');
  return data;
}

// A supplemental check, never a replacement for existing order-preparation logic.
// Stale replies are ignored; no private addresses or amounts are sent to the endpoint.
export async function verify(note,expected,request,stillCurrent){
  let timer;
  const current=()=>note?.isConnected===true&&stillCurrent()===true;
  try{
    if(!current())return false;
    if(!kinds.has(expected.kind)||!UUID.test(expected.reference_id)||!safeAmounts(expected))throw Error('Preview unavailable');
    const body={kind:expected.kind,reference_id:expected.reference_id.toLowerCase()};
    const d=await Promise.race([
      Promise.resolve().then(()=>request(body)),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Preview timeout')),20000);})
    ]);
    if(!current())return false;
    if(!validPreview(d,expected))throw Error('Preview mismatch');
    note.textContent='Single-payment amount verified. No money has been collected.';
    return true;
  }catch(_){
    if(current())note.textContent='Additional single-payment verification unavailable. Payments are not active.';
    return false;
  }finally{clearTimeout(timer);}
}

/* AUTH-SESSION-01: bounded, fail-closed verification; never clears or persists tokens. */
const terminalCodes = new Set([
  'session_not_found','session_expired','refresh_token_not_found',
  'refresh_token_already_used','user_not_found','user_banned','user_sso_managed',
  'invalid_credentials','user_deleted'
]);
const terminalNames = new Set(['AuthSessionMissingError']);
const staleCodes = new Set(['bad_jwt','invalid_jwt','invalid_token','jwt_expired']);
function classification(error) {
  if (terminalCodes.has(error?.code) || terminalNames.has(error?.name)) return 'sign_in_required';
  if (staleCodes.has(error?.code)) return 'stale';
  return 'temporary';
}
export const TEMPORARY_MESSAGE = 'Your sign-in could not be verified temporarily. Please try again. Your account has not been signed out by this check.';
const pause = () => new Promise(resolve => setTimeout(resolve, 350));
const failure = state => ({state, user:null, token:null});
export async function verifiedSession(db, {wait = pause} = {}) {
  let expectedOwner = null;
  for (let attempt=0; attempt<2; attempt++) {
    let problem;
    try {
      const snapshot = await db.auth.getSession();
      if (snapshot?.error) problem = classification(snapshot.error);
      else {
        const session = snapshot?.data?.session;
        if (!session?.access_token) return failure('sign_in_required');
        const owner = session.user?.id;
        if (expectedOwner && owner && owner !== expectedOwner) return failure('sign_in_required');
        if (!expectedOwner && owner) expectedOwner = owner;
        const checked = await db.auth.getUser(session.access_token);
        if (checked?.error) problem = classification(checked.error);
        else {
          const user = checked?.data?.user;
          if (!user?.id || (expectedOwner && user.id !== expectedOwner)) return failure('sign_in_required');
          return {state:'ok', user, token:session.access_token};
        }
      }
    } catch (error) { problem = classification(error); }
    if (problem === 'sign_in_required') return failure(problem);
    if (attempt === 1) return failure(problem === 'stale' ? 'sign_in_required' : 'temporary');
    await wait();
  }
  return failure('temporary');
}
export async function verifiedUser(db) {
  const result = await verifiedSession(db);
  if (result.state === 'ok') return {data:{user:result.user},error:null};
  return {data:{user:null},error:Object.assign(new Error(result.state === 'temporary' ? TEMPORARY_MESSAGE : 'Sign in required.'),{shopdropTemporary:result.state === 'temporary',signInRequired:result.state === 'sign_in_required'})};
}
/* Only used by the two existing account-page clients with identical options. */
let accountClient;
export function sharedAccountClient(factory) {
  if (!accountClient) accountClient = factory();
  return accountClient;
}

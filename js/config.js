// Build flags. The public site ships with DEV = false and does not even contain the developer files.
export const DEV = false;
export let DEV_PHONE = '';
/** Cloud mode: the server says who the developer is; the phone is filled in only after that check. */
export const setDevPhone = p => { DEV_PHONE = p; };
// true: accounts and applications live in Supabase. false: everything stays on this device (artifact previews).
export const CLOUD = true;

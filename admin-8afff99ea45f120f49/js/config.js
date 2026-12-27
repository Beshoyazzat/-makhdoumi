// DEVELOPER BUILD. Contains the developer panel. The public user site has DEV = false and none of these files.
// Who is the developer is decided by the server (row level security). This flag only decides what the screens show.
export const DEV = true;
export let DEV_PHONE = '';
export const setDevPhone = p => { DEV_PHONE = p; };
export const CLOUD = true;

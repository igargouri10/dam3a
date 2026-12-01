import{timingSafeEqual}from"node:crypto";

// Constant-time bearer check. Fails closed when the secret env var is unset or empty.
export function hasValidBearer(request:Request,secret:string|undefined){
 if(!secret)return false;
 const got=Buffer.from(request.headers.get("authorization")??""),want=Buffer.from(`Bearer ${secret}`);
 return got.length===want.length&&timingSafeEqual(got,want);
}
export const hasSyncAuth=(request:Request)=>hasValidBearer(request,process.env.SYNC_SECRET);
export const hasCronAuth=(request:Request)=>hasValidBearer(request,process.env.CRON_SECRET);

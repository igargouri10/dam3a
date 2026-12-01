import{NextResponse,type NextRequest}from"next/server";

const ACCESS_COOKIE="kp-access-token",REFRESH_COOKIE="kp-refresh-token";

function expiresSoon(token:string){try{const part=token.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"),payload=JSON.parse(atob(part));return typeof payload.exp!=="number"||payload.exp<=Math.floor(Date.now()/1000)+30}catch{return true}}

// Per-request nonce CSP. Next reads the nonce from the request's CSP header and applies it to its own inline scripts; all pages are dynamic so this works.
// style-src keeps 'unsafe-inline' because React/Next emit inline style attributes; Google Fonts is imported in globals.css.
function buildCsp(nonce:string){const supabase=process.env.NEXT_PUBLIC_SUPABASE_URL??"",dev=process.env.NODE_ENV!=="production";return[`default-src 'self'`,`script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev?" 'unsafe-eval'":""}`,`style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,`font-src 'self' https://fonts.gstatic.com`,`img-src 'self' data: blob: https://media.api-sports.io`,`connect-src 'self'${supabase?` ${supabase}`:""}${dev?" ws:":""}`,`object-src 'none'`,`base-uri 'self'`,`form-action 'self'`,`frame-ancestors 'none'`].join("; ")}

export async function proxy(request:NextRequest){
 let access=request.cookies.get(ACCESS_COOKIE)?.value,refresh=request.cookies.get(REFRESH_COOKIE)?.value,newRefresh:string|undefined,expiresIn=3600;
 if((!access||expiresSoon(access))&&refresh){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY??process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(url&&key)try{const authResponse=await fetch(`${url}/auth/v1/token?grant_type=refresh_token`,{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:JSON.stringify({refresh_token:refresh}),cache:"no-store"});if(authResponse.ok){const session=await authResponse.json();access=session.access_token;newRefresh=session.refresh_token;expiresIn=session.expires_in??3600}else{access=undefined;refresh=undefined}}catch{}
 }

 const nonce=btoa(crypto.randomUUID()),csp=buildCsp(nonce),requestHeaders=new Headers(request.headers);
 requestHeaders.set("x-nonce",nonce);requestHeaders.set("Content-Security-Policy",csp);
 if(access){const cookieMap=new Map((request.headers.get("cookie")??"").split(";").map(value=>value.trim()).filter(Boolean).map(value=>{const index=value.indexOf("=");return[index<0?value:value.slice(0,index),index<0?"":value.slice(index+1)]}));cookieMap.set(ACCESS_COOKIE,access);if(newRefresh)cookieMap.set(REFRESH_COOKIE,newRefresh);requestHeaders.set("cookie",[...cookieMap].map(([name,value])=>`${name}=${value}`).join("; "))}

 const response=NextResponse.next({request:{headers:requestHeaders}}),cookieOptions={httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax"as const,path:"/"};
 if(access&&expiresSoon(request.cookies.get(ACCESS_COOKIE)?.value??"")){response.cookies.set(ACCESS_COOKIE,access,{...cookieOptions,maxAge:expiresIn});if(newRefresh)response.cookies.set(REFRESH_COOKIE,newRefresh,{...cookieOptions,maxAge:60*60*24*30})}
 if(!access&&request.cookies.has(ACCESS_COOKIE)){response.cookies.delete(ACCESS_COOKIE);response.cookies.delete(REFRESH_COOKIE)}
 response.headers.set("Content-Security-Policy",csp);response.headers.set("Strict-Transport-Security","max-age=31536000; includeSubDomains");response.headers.set("X-Content-Type-Options","nosniff");response.headers.set("X-Frame-Options","DENY");response.headers.set("Referrer-Policy","strict-origin-when-cross-origin");response.headers.set("Permissions-Policy","camera=(), microphone=(), geolocation=()");response.headers.set("Cross-Origin-Opener-Policy","same-origin");if(request.nextUrl.pathname.startsWith("/api/"))response.headers.set("X-Robots-Tag","noindex");return response;
}

export const config={matcher:["/((?!_next/static|_next/image|favicon.ico).*)"]};

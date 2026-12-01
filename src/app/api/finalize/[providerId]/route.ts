import{hasSyncAuth}from"@/lib/auth";
import{NextResponse}from"next/server";import{finalizeProviderMatch}from"@/lib/football/finalize";
export async function POST(request:Request,{params}:{params:Promise<{providerId:string}>}){try{if(!hasSyncAuth(request))return NextResponse.json({error:"Unauthorized"},{status:401});return NextResponse.json(await finalizeProviderMatch((await params).providerId));}catch(e){const message=e instanceof Error?e.message:"Finalization failed";return NextResponse.json({error:message},{status:message==="Match is not final"?409:400})}}

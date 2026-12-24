import{hasCronAuth}from"@/lib/auth";
import{NextResponse}from"next/server";import{runCatalogSync}from"@/lib/football/jobs";
export const maxDuration=300;
export async function GET(request:Request){if(!hasCronAuth(request))return NextResponse.json({error:"Unauthorized"},{status:401});try{return NextResponse.json(await runCatalogSync(new Date(),new URL(request.url).searchParams.get("dryRun")==="1"))}catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Catalog sync failed"},{status:500})}}

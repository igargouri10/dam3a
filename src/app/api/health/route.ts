import{NextResponse}from"next/server";
// Status only: do not disclose which secrets/services are configured.
export function GET(){return NextResponse.json({status:"ok"},{status:200,headers:{"Cache-Control":"no-store"}})}

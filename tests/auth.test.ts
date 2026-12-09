import{describe,expect,it}from"vitest";
import{hasValidBearer}from"../src/lib/auth";

const req=(authorization?:string)=>new Request("http://localhost/x",{headers:authorization?{authorization}:{}});

describe("hasValidBearer",()=>{
 it("accepts the exact bearer secret",()=>expect(hasValidBearer(req("Bearer s3cret"),"s3cret")).toBe(true));
 it("rejects a wrong secret of the same length",()=>expect(hasValidBearer(req("Bearer s3creX"),"s3cret")).toBe(false));
 it("rejects a different length without throwing",()=>expect(hasValidBearer(req("Bearer s3"),"s3cret")).toBe(false));
 it("rejects a missing header",()=>expect(hasValidBearer(req(),"s3cret")).toBe(false));
 it("fails closed when the secret is unset or empty",()=>{expect(hasValidBearer(req("Bearer undefined"),undefined)).toBe(false);expect(hasValidBearer(req("Bearer "),"")).toBe(false)});
});

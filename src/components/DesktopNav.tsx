"use client";
import Link from"next/link";import{usePathname}from"next/navigation";import{TabIndicator}from"@/components/motion";
export function DesktopNav({items}:{items:{href:string;label:string}[]}){const pathname=usePathname(),current=items.find(({href})=>href==="/"?pathname===href:pathname.startsWith(href))?.href??"";return <nav className="desktop-nav">{items.map(({href,label})=><Link href={href}className={href===current?"active":undefined}aria-current={href===current?"page":undefined}key={href}>{label}</Link>)}<TabIndicator active={current}/></nav>}

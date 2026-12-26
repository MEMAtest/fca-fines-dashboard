import { useState } from "react";
import { ArrowUpRight, ChevronRight, ChevronLeft, Search } from "lucide-react";
import { formatDate } from "../../data/countryView.js";
import dataset from "./register.json" with { type: "json" };
import "./register.css";

type Entry = [string,string,string,string,number?,string?];
const rows = dataset as unknown as Record<string,Entry[]>;
export const scopeNotes:Record<string,string> = {
  PA:"The banking supervisor publishes fines above B/.5,000 after administrative proceedings conclude. Grouped by register year, not decision date. Updated by the supervisor on 10 September 2026.",
  VG:"Enforcement entries include warnings and orders lifting earlier restrictions. Dollar amounts are shown as published. Find the name and date on the linked register page.",
  KY:"One entry per Cayman notice link in our records. A notice can cover several parties. The date is the one recorded by RegActions.",
  BS:"Settlement documents by archive year. An agreement may involve multiple parties or include payments other than fines.",
  BM:"The authority’s enforcement notices, including winding-up and prohibition orders. Multiple notices may concern one case.",
  SC:"Revocation notices identified by title in the financial services authority’s regulatory updates. This does not cover every form of discipline.",
  BZ:"Licence suspensions, extensions and revocations. Consumer warnings are separate and are not counted here.",
  MU:"Enforcement publications include alerts and notices, not just fines. Search covers indexed names only. Use the date or sequence number to locate an item in the original archive.",
};
export function rangeFor(code:string) {
  const years = rows[code].map(x=>x[0].slice(0,4)).filter(Boolean).sort();
  return years[0]+"–"+years[years.length-1];
}
export function publicationCount(code:string){return rows[code].length}
export function matchingEntries(code:string, term:string, year:string) {
  const text=clean(term.trim());
  return rows[code].filter(([date,name,type])=>
    (!year || date.startsWith(year)) && clean(name+" "+type).includes(text));
}
const clean=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export function LocalRegister({code}:{code:string}) {
  const all=rows[code];
  const [year,pick]=useState("");
  const [q,search]=useState("");
  const [type,choose]=useState("");
  const [order,sort]=useState("latest");
  const [page,go]=useState(0);
  const money=code==="PA"||code==="VG";
  const years=[...new Set(all.map(x=>x[0].slice(0,4)).filter(Boolean))].sort().reverse();
  const types=[...new Set(all.map(x=>x[2]))].sort();
  const matching=all.filter(x=>(!type||x[2]===type)&&clean(x[1]+" "+x[2]).includes(clean(q.trim())));
  const filtered=matching.filter(x=>!year||x[0].startsWith(year)).sort((a,b)=>{
    if(order==="name")return a[1].localeCompare(b[1]);
    if(order==="amount")return (b[4]??-1)-(a[4]??-1);
    if(!a[0]||!b[0])return Number(!a[0])-Number(!b[0]);
    return order==="latest"?b[0].localeCompare(a[0]):a[0].localeCompare(b[0]);
  });
  const annual=years.map(y=>matching.filter(x=>x[0].startsWith(y)).length);
  const maximum=Math.max(...annual,1);
  const size=6;
  const fmt=(n:number)=>(code==="PA"?"B/.":"$")+n.toLocaleString("en-US",{maximumFractionDigits:2});
  const current=all.filter(x=>x[0]==="2026");
  const reset=()=>{go(0);pick("");search("");choose("");sort("latest")};
  return <div className="reg-list">
    <div className="reg-meta">
      <strong aria-live="polite">{filtered.length} {filtered.length===1?"entry":"entries"} · {year||rangeFor(code)}</strong>
      {(year||type||q||order!=="latest")&&<button onClick={reset}>Reset filters</button>}
    </div>
    {code==="PA"&&(!year||year==="2026")&&!type&&!q&&<div className="reg-sum"><span>2026 · through 10 September</span><b>{fmt(current.reduce((n,r)=>n+(r[4]??0),0))}</b><span>{current.length} fines</span></div>}
    <div className="reg-bars" style={{"--years":years.length} as React.CSSProperties} aria-label="Entries by year">
      {years.slice().reverse().map((y,i)=>{
        const count=annual[years.length-1-i];
        return <button key={y} aria-label={y+": "+count+" entries"} aria-pressed={y===year} onClick={()=>{pick(year===y?"":y);go(0)}}>
          <b>{count}</b><i style={{height:Math.round(48*count/maximum)+"px"}}/>{y}
        </button>
      })}
    </div>
    <div className="reg-tools">
      <label><Search size={16} aria-hidden="true"/><input type="search" aria-label="Search publications" placeholder="Search name or action" value={q} onChange={e=>{search(e.target.value);go(0)}}/></label>
      <select aria-label="Publication year" value={year} onChange={e=>{pick(e.target.value);go(0)}}><option value="">All years</option>{years.map(y=><option key={y}>{y}</option>)}</select>
      {types.length>1&&<select aria-label="Action type" value={type} onChange={e=>{choose(e.target.value);go(0)}}><option value="">All types</option>{types.map(t=><option key={t}>{t}</option>)}</select>}
      <select aria-label="Sort publications" value={order} onChange={e=>{sort(e.target.value);go(0)}}><option value="latest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A–Z</option>{money&&<option value="amount">Largest first</option>}</select>
    </div>
    {!filtered.length&&<p>No entries match. Try another year or clear the filters.</p>}
    {filtered.slice(page*size,page*size+size).map(([d,n,k,url,value,note],i)=><a key={i} href={url} target="_blank" rel="noopener noreferrer" className="reg-entry">
      <time>{d?formatDate(d):"Undated"}</time><span><strong>{n}</strong><small>{k}{note?" · "+note:""}</small></span>
      <b>{value!=null?fmt(value):""}</b><ArrowUpRight size={16} aria-label="Open official source"/>
    </a>)}
    <div className="reg-nav"><span>Archive as at 18 Dec 2026 · Select a row for the official source. Entries may relate to the same case.</span>
      {filtered.length>size&&<div><button aria-label="Previous entries" disabled={!page} onClick={()=>go(page-1)}><ChevronLeft size={17}/></button>{page+1} / {Math.ceil(filtered.length/size)}<button aria-label="Next entries" disabled={(page+1)*size>=filtered.length} onClick={()=>go(page+1)}><ChevronRight size={17}/></button></div>}
    </div>
  </div>
}

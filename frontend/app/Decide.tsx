import { useEffect, useRef, useState } from "react";
import { useInView } from "motion/react";
import { request } from "./api";
import Metric from "./Metric";

type Totals = {before_total:number, after_total:number};
type Result = Totals & {
  delta:number, delta_pct:number|null, rows_in_scope:number, missing_amounts:number, note:string,
  field:string, scope_columns:string[], product_field:string, city_field:string,
  by_product:(Totals & {product:string|null})[], by_city:(Totals & {city:string|null})[],
};
const base = {product:"",city:"",product_field:"",city_field:"",price:0,volume:0};
const presets = [
  {label:"Watches price +10%", values:{...base,product:"Watches",price:10}},
  {label:"20% discount in Pune", values:{...base,city:"Pune",price:-20}},
  {label:"Stop selling Bags in Nashik", values:{...base,product:"Bags",city:"Nashik",volume:-100}},
];
const number = (n:number)=>n.toLocaleString("en-US",{maximumFractionDigits:2});
const pct = (n:number)=>(n>0?"+":"")+number(n)+"%";

function Comparison({result:r}:{result:Result}) {
  const min = Math.min(0,r.before_total,r.after_total);
  const span = Math.max(0,r.before_total,r.after_total)-min || 1;
  return <>
    <div className="flex items-center justify-between gap-3">
      <dl data-tone="warn"><Metric label="Total sales change" value={r.delta} decimals={2} signed/></dl>
      <span className="font-mono text-warn">{r.delta_pct===null ? "Zero baseline" :
        (r.delta_pct>0?"↑ ":r.delta_pct<0?"↓ ":"")+number(Math.abs(r.delta_pct))+"%"}</span>
    </div>
    {(["before_total","after_total"] as const).map((key,i)=>
      <div key={key}>
        <div className="flex justify-between font-mono gap-2"><span>{i?"After":"Before"}</span>{number(r[key])}</div>
        <div className={i?"bar text-warn":"bar text-trace"}><div style={{width:Math.abs(r[key])/span*100+"%",
          marginLeft:(Math.min(0,r[key])-min)/span*100+"%"}}/></div>
      </div>)}
    <p className="font-mono text-sm">{r.rows_in_scope} rows in scope · All sales shown</p>
    {!!r.missing_amounts && <span className="text-muted">{r.missing_amounts} missing amounts excluded from totals.</span>}
  </>;
}

export default function Decide({source}:{source:File|string}) {
  const ref = useRef<HTMLElement>(null);
  const visible = useInView(ref,{once:true,margin:"200px"});
  const [scenario,set] = useState(base);
  const [result,setResult] = useState<Result>();
  const [error,setError] = useState("");
  const [pending,setPending] = useState(true);
  const {product,city,price,volume,product_field,city_field} = scenario;
  const stopped = volume===-100;

  useEffect(()=>{
    if (!visible) return;
    const controller = new AbortController();
    setPending(true);
    setError("");
    const timer = setTimeout(async()=>{
      const file = typeof source==="string" ? new File([source],"sample_sales_dirty.csv") : source;
      try {
        const next = await request<Result>("/simulate",file,{
          product,city,product_field,city_field,price_change_pct:String(price),volume_change_pct:String(volume),stop_selling:String(stopped)
        },"",controller.signal);
        if (!controller.signal.aborted) setResult(next);
      } catch (e) {
        if (!controller.signal.aborted) setError((e as Error).message);
      } finally {
        if (!controller.signal.aborted) setPending(false);
      }
    },160);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[source,visible,product,city,product_field,city_field,price,volume,stopped]);

  const groups = [
    {field:"product",label:product_field || result?.product_field,rows:result?.by_product.map(r=>({...r,name:r.product})) ?? []},
    {field:"city",label:city_field || result?.city_field,rows:result?.by_city.map(r=>({...r,name:r.city})) ?? []},
  ] as const;

  return <article id="decide" ref={ref} className="unit">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3>Decide / What if?</h3>
      <span className="micro">{typeof source==="string" ? "Sample sales" : source.name}</span>
    </div>
    <p>Set a price and volume change for the selected rows.</p>
    {result && <form onSubmit={e=>e.preventDefault()}>
      <div className="flex items-center flex-wrap gap-2">
        <span className="font-mono text-sm text-muted mr-auto">VALUE: {result.field}</span>
        {presets.map(({label,values})=>groups.every(g=>!values[g.field] || (g.label===g.field && g.rows.some(r=>r.name===values[g.field]))) &&
          <button key={label} type="button" onClick={()=>set(values)}
            aria-pressed={product===values.product && city===values.city && price===values.price && volume===values.volume}>{label}</button>)}
        <button type="button" onClick={()=>set(base)}>Reset</button>
      </div>
      <div className="scenario">
        <div>
          <div className="grid grid-cols-2 gap-3">
            {groups.map(({field,label,rows})=>label && <div key={field} className="min-w-0">
              {result.scope_columns.length>2 ?
                <select className="scope-name" aria-label={field==="product"?"First scope column":"Second scope column"}
                  value={label} onChange={e=>set({...scenario,
                    product_field:groups[0].label || "",city_field:groups[1].label || "",
                    [field+"_field"]:e.target.value,[field]:"",volume:stopped?0:volume})}>
                  {result.scope_columns.map(c=><option key={c} disabled={groups.some(g=>g.field!==field && g.label===c)}>{c}</option>)}
                </select> : <label htmlFor={"scope-"+field} className="capitalize">{label}</label>}
              <select id={"scope-"+field} className="mt-2 w-full" aria-label={label} value={scenario[field]} disabled={!rows.length}
                onChange={e=>set({...scenario,[field]:e.target.value,volume:stopped?0:volume})}>
                <option value="">All</option>
                {rows.map(({name})=>name && <option key={name}>{name}</option>)}
              </select>
            </div>)}
          </div>
          {(["price","volume"] as const).map(field=><label className="block mt-4" key={field}>
            <span className="float-right text-muted font-mono">{pct(scenario[field])}</span>
            {field==="price"?"Price change":"Volume change"}
            {field==="volume" && stopped ?
              <button type="button" className="block mt-2" onClick={()=>set({...scenario,volume:0})}>Resume sales</button> :
              <input type="range" aria-label={field==="price"?"Price change":"Volume change"}
                min={field==="price"?-50:-90} max={field==="price"?100:200} value={scenario[field]}
                aria-valuetext={pct(scenario[field])} onChange={e=>set({...scenario,[field]:e.target.valueAsNumber})}/>}
          </label>)}
        </div>
        <div className="comparison" aria-busy={pending} aria-live="polite">
          {pending && <span className="micro" role="status">Calculating…</span>}
          {!error && <Comparison result={result}/>}
        </div>
      </div>
      <div className="assumptions">
        {groups.map(g=>g.label && <span key={g.field}>{g.label}: {scenario[g.field] || "All"} · </span>)}Price {pct(price)} · Volume {pct(volume)}
        <p>{result.note}</p>
      </div>
    </form>}
    {!result && pending && <span className="micro" role="status">Calculating…</span>}
    {error && <p role="alert">{error}</p>}
    {result && !error && groups.map(({field,label,rows})=>rows.length>0 &&
      <details key={field} hidden={pending}><summary>Sales by {label}</summary>
        <div className="overflow-auto max-h-80" tabIndex={0}>
          <table><thead><tr><th>{label}</th><th>Before</th><th>After</th></tr></thead>
            <tbody>{rows.map(r=><tr key={r.name ?? ""}><td>{r.name ?? "Unspecified"}</td>
              <td>{number(r.before_total)}</td><td>{number(r.after_total)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>)}
  </article>;
}

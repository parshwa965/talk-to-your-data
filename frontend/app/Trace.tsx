import { useRef, useState } from "react";
import { useInView } from "motion/react";
import type { Table } from "./Lab";

export default function Trace({data,future,mae=0}:{data:Table,future?:Table,mae?:number}) {
  const ref = useRef<HTMLElement>(null);
  const visible = useInView(ref,{once:true});
  const [hover,setHover] = useState<number>();
  const rows = data.rows.concat(future?.rows ?? []);
  if (rows.length < 2 || rows.some(row=>typeof row[1] !== "number")) return null;

  const line = !!future || rows.every(row=>/^\d{4}-\d\d-\d\d/.test(String(row[0])));
  const values = rows.map(row=>Number(row[1]));
  const bounds = values.slice(data.rows.length);
  const low = Math.min(0,...values,...bounds.map(n=>n-mae));
  const high = Math.max(0,...values,...bounds.map(n=>n+mae));
  const y = (n:number)=>224-(n-low)/(high-low || 1)*208;
  const x = (i:number)=>12+576*(i+(line?0:.5))/(values.length-(line?1:0));
  const point = (i:number,offset=0)=>x(i)+","+y(values[i]+offset);
  const end = data.rows.length-1;
  const width = Math.min(90,435/values.length);
  const edge = (side:number)=>[point(end),...bounds.map((_,i)=>point(end+i+1,side*mae))];
  const label = (i:number)=>String(rows[i][0]).replace(/T00:00:00\.000$/,"");
  const scale = new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1});
  const index = Math.min(hover ?? values.length-1,values.length-1);

  return <figure ref={ref} className={visible ? "trace active" : "trace"}>
    <figcaption>{data.columns[0]} / {data.columns[1]}
      <strong data-tone={index > end ? "cyan" : "trace"}>{label(index)} · {values[index].toLocaleString("en-US",{maximumFractionDigits:2})}</strong>
    </figcaption>
    <svg viewBox="0 0 600 240" preserveAspectRatio="none" role="img"
      aria-label={data.columns[1]+" by "+data.columns[0]}
      onPointerLeave={()=>setHover(undefined)}
      onPointerMove={e=>{
        const box=e.currentTarget.getBoundingClientRect();
        const u=((e.clientX-box.left)*600/box.width-12)/576;
        setHover(Math.max(0,line?Math.round(u*(values.length-1)):Math.floor(u*values.length)));
      }}>
      {[16,68,120,172,224].map(n=><path key={n} d={"M0 "+n+"h600"} stroke="#29372f"/>)}
      <path d={"M0 "+y(0)+"h600"} stroke="#647a69"/>
      {line ? <>
        <polyline pathLength="1" className="signal" points={data.rows.map((_,i)=>point(i)).join(" ")}/>
        {future && <g className="projection">
          <polygon points={edge(1).concat(edge(-1).reverse()).join(" ")} fill="currentColor" fillOpacity=".2"/>
          <polyline className="signal" points={edge(0).join(" ")} strokeDasharray="6 5"/>
        </g>}
      </> : values.map((n,i)=><rect key={i} x={x(i)-width/2} width={width}
        y={Math.min(y(n),y(0))} height={Math.abs(y(0)-y(n))} fill={index===i?"#d2ffdb":"#78ff9c"}
        style={{transformOrigin:"0 "+y(0)+"px",animationDelay:Math.min(600,i*55)+"ms"}}/>)}
      <path d={"M"+x(index)+" 0v240"} stroke="#bdcfc4" strokeDasharray="2 4"/>
      <circle cx={x(index)} cy={y(values[index])} r="4" fill={index > end ? "var(--color-cyan)" : "var(--color-trace)"}/>
    </svg>
    <div className="flex justify-between gap-4"><span>{label(0)}</span>
      <span>Y {scale.format(low)} – {scale.format(high)}</span><span>{label(values.length-1)}</span></div>
    {future && <p><span className="text-trace">Solid · observed</span> / <span className="text-cyan">Dashed · forecast / Band · ±1 MAE</span></p>}
  </figure>;
}

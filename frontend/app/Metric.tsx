import { useEffect, useRef } from "react";
import { animate, useInView, useReducedMotion } from "motion/react";

export default function Metric({label,value,decimals=0,signed=false}:{label:string,value:number,decimals?:number,signed?:boolean}) {
  const format = (n:number)=>n.toLocaleString("en-US",{minimumFractionDigits:decimals,maximumFractionDigits:decimals,
    signDisplay:signed?"exceptZero":"auto"});
  const ref = useRef<HTMLElement>(null);
  const visible = useInView(ref,{once:true});
  const reduced = useReducedMotion();
  useEffect(()=>{
    if (!visible || reduced) return;
    const el=ref.current!;
    const counter=animate(0,value,{duration:.55,onUpdate:n=>{
      el.textContent=format(n);
    }});
    return ()=>{ counter.stop(); el.textContent=format(value); };
  },[visible,reduced,value,decimals,signed]);
  return <div><dt className="micro">{label}</dt>
    <dd ref={ref}>{format(value)}</dd></div>;
}

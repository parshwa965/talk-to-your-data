"use client";

import { useRef, useState } from "react";
import { useMotionValueEvent, useScroll } from "motion/react";
import { Pulse } from "./Hero";

const tones = ["warn","trace","cyan","trace","cyan","warn"];
const stages = [
  ["Noise", "Mixed date formats, inconsistent city names and duplicate rows distort the picture."],
  ["Clean", "Review each change before you ask a question. The original file stays intact."],
  ["Probe", "Ask in plain English. Inspect the generated SQL and see what the validator allows."],
  ["Signal", "November led 2025 with 299,311 in sales. December fell to 124,612."],
  ["Forecast", "The dashed trace estimates the next three months. The band shows one average test error on either side."],
  ["Decide", "Next phase: explore how a price change or discount could affect sales."],
];

function Sample({ step }: { step: number }) {
  if (step < 2) return <>
    <div className="micro mb-5">{step ? "144 rows after cleaning" : "147 raw rows"}</div>
    {(step ? ["28 Nov 2025   Pune   41,828","23 Dec 2025   Pune   13,422","03 Jun 2024   Pune   23,430"]
      : ["2025-11-28,Bags,PUNE,41828",'23/12/2025,Bags,Pune,"₹13,422"','2024-06-03,Shoes,pune ,"₹23,430"'])
      .map((line,i)=><pre className={step ? "snap" : "noise"} style={{animationDelay:i*90+"ms"}} key={line}>{line}</pre>)}
    {step === 1 && ["3 duplicates removed","Dates and cities standardized","Amounts converted to numbers"].map((s,i)=>
      <div className="snap text-trace mt-2" style={{animationDelay:300+i*140+"ms"}} key={s}>{s}</div>)}
  </>;
  if (step === 2) return <>
    <p className="typing mb-6">Monthly sales in 2025?</p>
    {["SELECT month(date), sum(amount)", "FROM data", "WHERE year(date) = 2025", "GROUP BY 1 ORDER BY 1"].map((line,i)=>
      <pre className="snap text-cyan" key={line} style={{animationDelay:900+i*170+"ms"}}>{line}</pre>)}
  </>;
  if (step < 5) return <>
    <p className="micro">{step===3 ? "Peak sales / Nov 2025" : "Jan 2026 / estimate"}</p>
    <strong className="text-4xl stage-tone">{step===3 ? "299,311" : "163,596"}</strong>
    <svg viewBox="0 0 450 205" className="w-full" aria-label="Monthly sales, 2025">
      <path className="signal" pathLength="1" d="M5 142L36 121L67 119L98 114L129 140L160 143L191 126L222 108L253 112L284 62L315 1L346 155"/>
      {step===4 && <g className="projection"><path fill="currentColor" fillOpacity=".2" d="M346 155L377 86L408 83L439 79V149L408 153L377 156Z"/>
        <path className="signal" strokeDasharray="5 4" d="M346 155L377 121L408 118L439 114"/></g>}
    </svg>
    <p className="stage-tone">{step===3 ? "Jan – Dec 2025" : "Jan – Mar 2026  /  MAE 39,594"}</p>
  </>;
  return <fieldset disabled className="space-y-3">
    <legend className="text-warn mb-5">What-if simulator · Coming soon</legend>
    <p className="micro"><span className="text-trace">Before ━</span> / <span className="text-warn">After ┄</span></p>
    {["Price change","Discount"].map(label=><label className="block" key={label}>{label}
      <input type="range" className="block w-full mt-3" defaultValue={0}/></label>)}
  </fieldset>;
}

export default function Story() {
  const ref = useRef<HTMLElement>(null);
  const [step,setStep] = useState(0);
  const {scrollYProgress} = useScroll({target:ref,offset:["start start","end end"]});
  useMotionValueEvent(scrollYProgress,"change",value=>{
    if (matchMedia("(min-height:691px) and (prefers-reduced-motion:no-preference)").matches)
      setStep(Math.min(5,Math.floor(value*6)));
  });
  function jump(i:number) {
    const el = ref.current!;
    setStep(i);
    if (getComputedStyle(el.firstElementChild!).position==="sticky")
      window.scrollTo(0,el.offsetTop+(el.offsetHeight-innerHeight)*(i+.45)/6);
  }
  return <section id="story" ref={ref}>
    <div className="story frame" data-tone={tones[step]}>
      <div className="flex items-center justify-between">
        <span className="micro">Sales sample</span>
        <Pulse/><a className="micro" href="#lab">Skip to lab ↓</a>
      </div>
      <div className="stage">
        <div>
          <h2 className="stage-tone">{stages[step][0].toUpperCase()}</h2>
          <p className="text-muted max-w-sm md:text-xl">{stages[step][1]}</p>
        </div>
        <div className="screen" key={step}><Sample step={step}/></div>
      </div>
      <nav aria-label="Walkthrough stages" className="steps">
        {stages.map(([title],i)=><button data-tone={tones[i]} key={title} onClick={()=>jump(i)} aria-current={step===i?"step":undefined}
          className="micro"><span>0{i+1} / </span>{title}</button>)}
      </nav>
    </div>
  </section>;
}

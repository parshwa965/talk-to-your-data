"use client";

import { useEffect, useRef, useState } from "react";

export function Pulse() {
  return <svg className="pulse" viewBox="0 0 300 48" aria-hidden="true">
    <path pathLength="1" d="M0 24H102Q111 24 114 17T122 24T130 32L139 4L148 44L158 10L166 32L175 20Q181 24 188 24H300"/>
  </svg>;
}

function Scope({ paused }: { paused: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const time = useRef(0);
  useEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext("2d")!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const mouse = matchMedia("(hover: hover) and (min-width: 761px)");
    let w = 0, h = 0, frame = 0, last = 0, x = .64, y = .36, gain = 1;
    let visible = false, tracking = false;
    const draw = (now: number) => {
      if (!visible || document.hidden) return;
      const play = !paused && !reduce.matches;
      if (play) {
        frame = requestAnimationFrame(draw);
        if (now - last < 32) return;
        time.current += Math.min(50, now - last) / 1000;
        last = now;
      }
      const t = time.current;
      gain += ((tracking ? 1.4 - y * .85 : 1) - gain) * .12;
      ctx.clearRect(0, 0, w, h);
      // Phase-offset samples form the phosphor persistence around the live trace.
      for (let i = 48; i >= 0; i--) {
        const k = i / 48;
        ctx.beginPath();
        for (let px = 0; px <= w; px += 2) {
          const u = px / w;
          const envelope = Math.exp(-(((u - .57) * 4.4) ** 2)) + .37 * Math.exp(-(((u - .86) * 7) ** 2)) + .035;
          const phase = u * 31 - t * .85 + 1.6 * Math.sin(u * 8 + t * .46);
          const v = Math.sin(phase + k * 3.4) * (.74 + .25 * Math.sin(u * 13 + t + k * 3))
            + .17 * Math.sin(phase * 2.3 - k * 3);
          ctx.lineTo(px, h * (.5 - gain * envelope * v * .37));
        }
        ctx.lineWidth = i ? .8 : 2;
        ctx.strokeStyle = i ? "rgba(85,255,137," + (.13 + .45 * (1-k)**3) + ")" : "#a2ffb5";
        ctx.stroke();
      }
      if (!mouse.matches) return;
      const a = x*w, b = y*h;
      ctx.strokeStyle = "#9bffb56b";
      ctx.lineWidth = 1;
      ctx.setLineDash([3,5]);
      ctx.beginPath(); ctx.moveTo(a,0); ctx.lineTo(a,h); ctx.moveTo(0,b); ctx.lineTo(w,b); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#b3ffca";
      ctx.fillRect(a-3,b-3,6,6);
      ctx.font = '11px "JetBrains Mono Variable", monospace';
      ctx.fillText("X " + x.toFixed(3) + "   Y " + (1-2*y).toFixed(3), Math.min(a+12,w-155), Math.max(18,b-12));
    };
    function refresh() { cancelAnimationFrame(frame); draw(performance.now()); }
    const resize = new ResizeObserver(() => {
      const d = Math.min(devicePixelRatio,2);
      w = el.clientWidth; h = el.clientHeight;
      el.width = w*d; el.height = h*d; ctx.scale(d,d);
      refresh();
    });
    const view = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; refresh(); });
    el.onpointermove = e => {
      if (!mouse.matches || reduce.matches || paused) return;
      tracking = true; x = e.offsetX/w; y = e.offsetY/h;
    };
    el.onpointerleave = () => { tracking = false; };
    document.addEventListener("visibilitychange",refresh);
    resize.observe(el); view.observe(el); reduce.addEventListener("change",refresh);
    return () => {
      document.removeEventListener("visibilitychange",refresh);
      resize.disconnect(); view.disconnect(); cancelAnimationFrame(frame);
      reduce.removeEventListener("change",refresh);
      el.onpointermove = el.onpointerleave = null;
    };
  }, [paused]);
  return <canvas ref={canvas} className="scope" aria-label="Interactive signal. Move vertically to adjust amplitude." />;
}

export default function Hero() {
  const [paused, setPaused] = useState(false);
  const trail = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const fine = matchMedia("(hover:hover) and (pointer:fine) and (min-width:761px) and (prefers-reduced-motion:no-preference)");
    let magnet: HTMLElement | null = null;
    function move(e:PointerEvent) {
      if (!fine.matches || !(e.target instanceof Element)) return;
      const target = e.target.closest<HTMLElement>(".action");
      if (magnet && magnet!==target) magnet.style.transform="";
      magnet = target;
      if (target) {
        const r=target.getBoundingClientRect();
        target.style.transform="translate("+(e.clientX-r.left-r.width/2)*.09+"px,"+(e.clientY-r.top-r.height/2)*.15+"px)";
      }
      const el=trail.current!;
      el.style.transform="translate("+(e.clientX-64)+"px,"+(e.clientY-6)+"px)";
      el.getAnimations().forEach(a=>a.cancel());
      el.animate([{opacity:.35},{opacity:0}],400);
    }
    document.addEventListener("pointermove",move);
    return ()=>document.removeEventListener("pointermove",move);
  },[]);
  return <section className="hero" id="top">
    <div ref={trail} className="trail" aria-hidden="true"><Pulse/></div>
    <div className="boot micro" aria-hidden="true"><Pulse/>Calibrating…</div>
    <header className="frame flex items-center justify-between">
      <a className="flex gap-3 items-center text-lg font-bold tracking-tight" href="#top">
        <svg width="40" height="34" viewBox="0 0 40 34" aria-hidden="true">
          <defs><linearGradient id="logo"><stop stopColor="#ff4fb9"/><stop offset="1" stopColor="#36f3ff"/></linearGradient></defs>
          <path stroke="url(#logo)" strokeWidth="3.5" strokeLinecap="round" d="M2 15v4M8 9v16M14 3v28M20 11v12M26 6v22M32 12v10M38 16v2"/>
        </svg>Talk to Your Data
      </a>
      <nav className="flex items-center gap-9 text-sm font-semibold">
        <a href="#story" className="hidden md:block">How it works</a>
        <a className="action outline-btn" href="#lab">Open lab <span>↗</span></a>
      </nav>
    </header>
    <div className="display">
      <Scope paused={paused}/>
      <div className="frame message">
        <h1>Talk to<br/>your data<span className="text-trace">.</span></h1>
        <p>Ask questions about your CSV, inspect the SQL and forecast monthly trends.</p>
        <a className="action primary" href="#lab">
          <svg width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M10 13V2M5 7l5-5 5 5M3 12v5h14v-5"/></svg>
          Upload CSV
        </a>
      </div>
      <div className="scale micro" aria-hidden="true"><span>+1.0</span><span>0.0</span><span>−1.0</span></div>
    </div>
    <div className="frame strip micro flex items-center justify-between">
      <a href="#story" className="flex items-center gap-3"><span className="text-trace text-xl">↓</span> Scroll to explore</a>
      <div className="flex items-center gap-6">
        <span className="hidden md:block">CH 01 &nbsp; / &nbsp; Demo signal</span>
        <button className="toggle" onClick={()=>setPaused(!paused)}>{paused ? "Resume" : "Pause"} trace</button>
      </div>
    </div>
  </section>;
}

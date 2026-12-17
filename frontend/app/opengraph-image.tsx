import { ImageResponse } from "next/og";

export const alt = "Talk to Your Data — CSV Signal Lab";
export const size = {width:1200, height:630};
export const contentType = "image/png";

export default function Image() {
  return new ImageResponse(
    <div style={{display:"flex", flexDirection:"column", justifyContent:"center", padding:80,
      width:"100%", height:"100%", background:"#0a0a0b", color:"#f3f4eb", fontSize:108, letterSpacing:-5}}>
      Talk to Your Data
      <svg width="1040" height="200" viewBox="0 0 1040 200" fill="none" strokeWidth="5">
        <path stroke="#78ff9c" d="M0 100H190L216 80L248 125L285 54L336 149L392 15L450 184L520 52L582 127L632 74L710 100"/>
        <path stroke="#60e5ff" strokeDasharray="14 10" d="M710 100L800 64L878 94L1040 25"/>
      </svg>
      <span style={{fontSize:38,letterSpacing:0}}>CSV Signal Lab / Cleaning · SQL · Forecasts</span>
    </div>, size);
}

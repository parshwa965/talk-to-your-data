"use client";

import { useEffect, useRef, useState } from "react";
import { animate, useInView, useReducedMotion } from "motion/react";
import { Pulse } from "./Hero";
import Trace from "./Trace";

export type Table = {columns: string[], count: number, rows: (number|string|null)[][]};
type Upload = {original: {rows:number}, cleaned:{rows:number}, report:string[], preview:Table};
type Forecast = {history:Table, future:Table, mae:number, field:string, model:string};
type Answer = {queries?:string[], result?:Table, warning?:string, forecast?:Forecast};

async function request<T>(route:string, file:File, fields:Record<string,string>={}, key=""):Promise<T> {
  const body = new FormData();
  body.set("file",file);
  for (const [name,value] of Object.entries(fields)) body.set(name,value);
  const res = await fetch((process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000") + route,{
    method:"POST", body, headers: key ? {"X-API-Key": key} : {}, redirect:"error",
  }).catch(()=>{ throw Error("Cannot reach the lab. Check that FastAPI is running.") });
  const payload = await res.json().catch(()=>null);
  if (res.ok && payload) return payload;
  if (res.status === 401) throw Error("Key missing / Enter your provider API key to generate SQL.");
  if (res.status === 413) throw Error("File too large / Choose a CSV up to 10 MiB.");
  if (res.status === 502) throw Error("Provider unavailable / Check your API key and quota, then retry.");
  if (res.status === 422) {
    const detail = String(payload?.detail);
    if (detail.startsWith("Forecast needs at least")) throw Error("Short history / Use at least 12 months of data.");
    if (detail.startsWith("Forecast needs a date")) throw Error("Forecast unavailable / Include a column named date and a numeric column.");
    if (detail.startsWith("Choose a horizon")) throw Error("Out of range / Ask for a month within the next 10 years of data.");
    if (route === "/upload") throw Error("CSV unreadable / Check headers, commas and column types.");
  }
  throw Error("Request failed / Check your input and try again.");
}

function SQL({sql, corrected}:{sql:string, corrected:boolean}) {
  const [status,setStatus] = useState("Copy SQL");
  async function copy() {
    try {
      await navigator.clipboard.writeText(sql);
      setStatus("Copied");
    } catch { setStatus("Select SQL to copy manually"); }
  }
  return <div>
    <div className="tools"><h4>{corrected ? "Corrected SQL" : "Generated SQL"}</h4>
      <button onClick={copy} aria-live="polite">{status}</button>
    </div>
    <pre>{sql}</pre>
  </div>;
}

function download(data:Table) {
  const csv = [data.columns,...data.rows].map(row=>row.map(value=>{
    // Keep text that looks like a spreadsheet formula literal.
    const prefix = typeof value === "string" && /^\s*[=+@-]/.test(value) ? "'" : "";
    return '"' + prefix + String(value ?? "").replaceAll('"','""') + '"';
  }).join(",")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
  link.download = "query-result.csv";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}

function Grid({data,forecast=false}:{data:Table,forecast?:boolean}) {
  return <div className="overflow-auto max-h-80" tabIndex={0} data-tone={forecast ? "cyan" : "trace"}>
    <table><caption>{data.rows.length} of {data.count} rows</caption>
      <thead><tr>{data.columns.map(col=><th key={col}>{col}</th>)}</tr></thead>
      <tbody>{data.rows.map((row,i)=><tr key={i}>{row.map((value,j)=>
        <td key={j} className={value == null ? "text-warn" : undefined}>{typeof value==="number" ? value.toLocaleString("en-US",{maximumFractionDigits:forecast?0:12}) :
          String(value ?? "—").replace(/T00:00:00\.000$/,"")}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}

function Metric({label,value}:{label:string,value:number}) {
  const ref = useRef<HTMLElement>(null);
  const visible = useInView(ref,{once:true});
  const reduced = useReducedMotion();
  useEffect(()=>{
    if (!visible || reduced) return;
    const el=ref.current!;
    const counter=animate(0,value,{duration:.55,onUpdate:n=>{
      el.textContent=Math.round(n).toLocaleString("en-US");
    }});
    return ()=>{ counter.stop(); el.textContent=Math.round(value).toLocaleString("en-US"); };
  },[visible,reduced,value]);
  return <div><dt className="micro">{label}</dt>
    <dd ref={ref}>{Math.round(value).toLocaleString("en-US")}</dd></div>;
}

function Prediction({data}:{data:Forecast}) {
  const {field,model,mae,future} = data;
  const [month,estimate] = future.rows[future.count-1];
  return <>
    <p>{model} · Monthly total of {field}</p>
    <dl data-tone="cyan">
      <Metric label={"Estimate / "+String(month).slice(0,7)} value={Number(estimate)}/>
      <Metric label="Mean absolute error (MAE)" value={mae}/>
    </dl>
    <Trace data={data.history} future={future} mae={mae}/>
    <Grid data={future} forecast/>
  </>;
}

export default function Lab({sample}:{sample:string}) {
  const [file,setFile] = useState<File>();
  const [upload,setUpload] = useState<Upload>();
  const [forecast,setForecast] = useState<Forecast>();
  const [answer,setAnswer] = useState<Answer>();
  const [busy,setBusy] = useState("");
  const [problem,setProblem] = useState("");
  const [notice,setNotice] = useState("");
  const [question,setQuestion] = useState("");

  async function load(csv:File) {
    setUpload(undefined); setForecast(undefined); setAnswer(undefined);
    setNotice(""); setProblem(""); setQuestion(""); setFile(csv);
    setBusy("Cleaning CSV");
    try {
      setUpload(await request<Upload>("/upload",csv));
      setBusy("Forecasting");
      setForecast(await request<Forecast>("/forecast",csv));
    } catch (e) { setNotice((e as Error).message); }
    finally { setBusy(""); }
  }

  async function ask(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !question.trim()) return;
    const form = new FormData(event.currentTarget);
    setBusy("Probing"); setProblem(""); setAnswer(undefined);
    try {
      setAnswer(await request<Answer>("/ask",file,{
        question:question.trim(), provider:String(form.get("provider")),
      },String(form.get("key")).trim()));
    } catch (e) { setProblem((e as Error).message); }
    finally { setBusy(""); }
  }

  return <section className="frame" id="lab">
    <div className="flex items-center justify-between"><h2>Signal lab</h2><Pulse/></div>
    <p className="privacy">Data is processed in memory. The lab never stores your API key.</p>
    <div className="unit flex flex-wrap items-center justify-between gap-5">
      <div><h3>{file?.name || "Upload a CSV"}</h3>
        <p>Up to 10 MiB. Cleaning and forecasts work without an API key.</p></div>
      <div className="flex flex-wrap gap-3">
      <button className="action outline-btn" disabled={!!busy}
        onClick={()=>load(new File([sample],"sample_sales_dirty.csv",{type:"text/csv"}))}>Load sample data</button>
      <label className="action primary relative">{file ? "Replace CSV" : "Select CSV"}
        <input className="absolute inset-0 w-full opacity-0 cursor-pointer" type="file" accept=".csv,text/csv"
          disabled={!!busy} onChange={e=>{const f=e.target.files?.[0]; if(f) load(f); e.target.value="";}}/>
      </label>
      </div>
    </div>
    {busy && <div className="micro flex items-center gap-3" role="status">{busy}… <Pulse/></div>}
    {!upload && notice && <p role="alert">{notice}</p>}
    {upload?.original.rows === 0 && <p role="alert">Empty CSV / Add data rows below the headers.</p>}
    {upload && <>
      <article className="unit">
        <h3 className="text-trace">Cleaning report</h3>
        <dl><Metric label="Input rows" value={upload.original.rows}/>
          <Metric label="Clean rows" value={upload.cleaned.rows}/>
          <Metric label="Columns" value={upload.preview.columns.length}/></dl>
        <ul>{upload.report.map(line=><li key={line}>{line}</li>)}</ul>
        <details><summary>Cleaned data preview</summary><Grid data={upload.preview}/></details>
      </article>
      <article className="unit">
        <h3 className="text-cyan">Ask your data</h3>
        {forecast && <p>For a forecast without a key, include a future month and year in your question.</p>}
        <p>The provider receives your question, column names and types. A retry also sends the failed SQL and error.</p>
        <form onSubmit={ask}>
          <div className="flex flex-wrap gap-4">
            <label>Provider<select name="provider"><option value="gemini">Gemini</option><option value="deepseek">DeepSeek</option></select></label>
            <label className="grow">API key<input type="password" name="key" autoComplete="off" placeholder="For SQL questions only"/></label>
          </div>
          <div className="flex gap-3 flex-wrap my-5">
            {["How many rows are there?","Show the first 5 rows", "Which columns have missing values?"].map(q=>
              <button type="button" key={q} onClick={()=>setQuestion(q)}>{q}</button>)}
          </div>
          <div className="flex gap-3 flex-wrap">
            <input className="grow" aria-label="Question" value={question} onChange={e=>setQuestion(e.target.value)}
              required maxLength={2000} placeholder="Ask a question about your CSV"/>
            <button className="primary action probe" disabled={!!busy}>Run probe</button>
          </div>
        </form>
        {problem && <p role="alert">{problem}</p>}
        {answer?.queries?.map((sql,i)=><SQL key={i} sql={sql} corrected={i>0}/>)}
        {answer?.warning && <p role="alert">{answer.warning}</p>}
        {answer?.result && <>
          <div className="tools"><h4>Result</h4>
            <button onClick={()=>download(answer.result!)}>Download CSV · {answer.result.rows.length} rows</button>
          </div>
          {answer.result.count === 0 && <p className="privacy">No matching rows / Try a broader question.</p>}
          <Trace data={answer.result}/><Grid data={answer.result}/>
        </>}
        {answer?.forecast && <Prediction data={answer.forecast}/>}
      </article>
      <article className="unit">
        <h3 className="text-cyan">Three-month forecast</h3>
        {notice && <p role="alert">{notice}</p>}
        {forecast && <Prediction data={forecast}/>}
      </article>
    </>}
    <footer className="flex justify-between micro py-8"><span>Talk to Your Data</span><a href="#top">Back to top ↑</a></footer>
  </section>;
}

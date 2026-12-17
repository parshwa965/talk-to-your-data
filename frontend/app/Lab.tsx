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
  if (!res.ok) {
    const error = await res.json().catch(()=>null);
    throw Error(typeof error?.detail==="string" ? error.detail : "Request failed. Check your inputs.");
  }
  return res.json();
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

export default function Lab() {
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
    <div className="unit flex flex-wrap items-center justify-between gap-5">
      <div><h3>{file?.name || "Upload a CSV"}</h3>
        <p>Up to 10 MiB. Cleaning and forecasts work without an API key.</p></div>
      <label className="action primary relative">{file ? "Replace CSV" : "Select CSV"}
        <input className="absolute inset-0 w-full opacity-0 cursor-pointer" type="file" accept=".csv,text/csv"
          disabled={!!busy} onChange={e=>{const f=e.target.files?.[0]; if(f) load(f); e.target.value="";}}/>
      </label>
    </div>
    {busy && <div className="micro flex items-center gap-3" role="status">{busy}… <Pulse/></div>}
    {!upload && notice && <p role="alert">{notice}</p>}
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
        {answer?.queries?.map((sql,i)=><div key={i}><h4>{i ? "Corrected SQL" : "Generated SQL"}</h4><pre>{sql}</pre></div>)}
        {answer?.warning && <p role="alert">{answer.warning}</p>}
        {answer?.result && <><h4>Result</h4><Trace data={answer.result}/><Grid data={answer.result}/></>}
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

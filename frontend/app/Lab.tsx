"use client";

import { useState } from "react";
import { request } from "./api";
import Metric from "./Metric";
import Decide from "./Decide";
import { Pulse } from "./Hero";
import Trace from "./Trace";
import demo from "./demo.json";

export type Table = {columns: string[], count: number, rows: (number|string|null)[][]};
type Upload = {original: {rows:number}, cleaned:{rows:number}, report:string[], preview:Table};
type Forecast = {history:Table, future:Table, mae:number, date_field:string, field:string, model:string};
type Answer = {queries?:string[], executed_sql?:string, result?:Table, warning?:string, forecast?:Forecast};

function SQL({sql, corrected, preset}:{sql:string, corrected:boolean, preset:boolean}) {
  const [status,setStatus] = useState("Copy SQL");
  async function copy() {
    try {
      await navigator.clipboard.writeText(sql);
      setStatus("Copied");
    } catch { setStatus("Select SQL to copy manually"); }
  }
  return <div>
    <div className="tools"><h4>{preset ? "Sample SQL" : corrected ? "Corrected SQL" : "Generated SQL"}</h4>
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

const tableNumber = new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const wholeNumber = new Intl.NumberFormat("en-US",{maximumFractionDigits:0});

function Grid({data,forecast=false}:{data:Table,forecast?:boolean}) {
  return <div className="overflow-auto max-h-80" tabIndex={0}>
    <table><caption>{data.rows.length} of {data.count} rows</caption>
      <thead><tr>{data.columns.map(col=><th key={col}>{col}</th>)}</tr></thead>
      <tbody>{data.rows.map((row,i)=><tr key={i}>{row.map((value,j)=>
        <td key={j} className={value == null ? "text-muted" : undefined}>{typeof value==="number" ? (forecast || Number.isInteger(value) ? wholeNumber : tableNumber).format(value) :
          String(value ?? "—").replace(/T00:00:00(?:\.000)?$/,"")}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}

function Prediction({data}:{data:Forecast}) {
  const {field,model,mae,future} = data;
  const [month,estimate] = future.rows[future.count-1];
  return <>
    <p>{model} · Monthly totals</p>
    <div className="font-mono text-sm text-muted">DATE: {data.date_field} · VALUE: {field}</div>
    <dl data-tone="cyan">
      <Metric label={"Estimate / "+String(month).slice(0,7)} value={Number(estimate)}/>
      <Metric label="Mean absolute error (MAE)" value={mae}/>
    </dl>
    <Trace data={data.history} future={future} mae={mae}/>
    <Grid data={future} forecast/>
  </>;
}

function AnswerView({answer,preset=false}:{answer:Answer,preset?:boolean}) {
  const {result,forecast,queries,warning} = answer;
  return <>
    {queries?.map((sql,i)=><SQL key={sql} sql={sql} corrected={i>0} preset={preset}/>)}
    {warning && <p role="alert">{warning}</p>}
    {result && <>
      <div className="tools"><h4>Result</h4>
        <button onClick={()=>download(result)}>Download CSV · {result.rows.length} rows</button>
      </div>
      {result.count === 0 && <p className="privacy">No matching rows / Try a broader question.</p>}
      <Trace data={result}/><Grid data={result}/>
    </>}
    {forecast && <Prediction data={forecast}/>}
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
  const [previous,setPrevious] = useState<{previous_question:string,previous_sql:string}>();
  const [preset,setPreset] = useState<typeof demo.answers[number]>();
  const isDemo = upload === demo.upload;

  async function load(csv:File, demoMode=false) {
    setPreset(undefined);
    setPrevious(undefined);
    setUpload(undefined); setForecast(undefined); setAnswer(undefined);
    setNotice(""); setProblem(""); setQuestion(""); setFile(csv);
    setBusy("Cleaning CSV");
    try {
      setUpload(demoMode ? demo.upload : await request<Upload>("/upload",csv));
      setBusy("Forecasting");
      setForecast(await request<Forecast>("/forecast",csv));
    } catch (e) { setNotice((e as Error).message); }
    finally { setBusy(""); }
  }

  function startDemo(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy) load(new File([sample],"sample_sales_dirty.csv",{type:"text/csv"}),true);
    const title = document.getElementById("lab-title");
    title?.focus({preventScroll:true});
    title?.scrollIntoView();
  }

  async function ask(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || !question.trim()) return;
    const form = new FormData(event.currentTarget);
    const key = String(form.get("key")).trim();
    if (isDemo && !key) {
      setAnswer(undefined);
      setProblem("Demo presets are instant. For a custom question, add your own free Gemini key or a DeepSeek key.");
      return;
    }
    setBusy("Probing"); setProblem(""); setAnswer(undefined);
    try {
      const response = await request<Answer>("/ask",file,{
        question:question.trim(), provider:String(form.get("provider")), ...previous,
      },key);
      setAnswer(response);
      if (response.result && response.executed_sql) {
        setPrevious({previous_question:question.trim(), previous_sql:response.executed_sql});
      }
    } catch (e) { setProblem((e as Error).message); }
    finally { setBusy(""); }
  }

  return <section className="frame" id="lab">
    <div className="flex items-center justify-between"><h2 id="lab-title" tabIndex={-1}>Signal lab</h2><Pulse/></div>
    <p className="privacy">Data is processed in memory. The lab never stores your API key.</p>
    <div className="unit flex flex-wrap items-center justify-between gap-5">
      <div><h3>{isDemo ? "Sample sales" : file?.name || "Upload a CSV"}</h3>
        {isDemo ? <p className="demo-label">Demo Mode — precomputed sample answers, no API key used.</p>
          : <p>Up to 10 MiB. Cleaning and forecasts work without an API key.</p>}</div>
      <div className="flex flex-wrap gap-3">
      {isDemo && <a className="action primary" href="#demo-questions">Try preset questions ↓</a>}
      <form id="start-demo" onSubmit={startDemo}>
        {!isDemo && <button className="action primary" disabled={!!busy}>Try Demo — no API key needed</button>}
      </form>
      <label className="action outline-btn relative">{isDemo ? "Use your own CSV" : file ? "Replace CSV" : "Select CSV"}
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
        <div className="flex flex-wrap items-center justify-between">
          <h3>Cleaning report</h3>
          <a href="#decide" className="inline-flex items-center text-muted">Try a what-if scenario ↓</a>
        </div>
        <dl><Metric label="Input rows" value={upload.original.rows}/>
          <Metric label="Clean rows" value={upload.cleaned.rows}/>
          <Metric label="Columns" value={upload.preview.columns.length}/></dl>
        <ul>{upload.report.map(line=><li key={line}>{line}</li>)}</ul>
        <details><summary>Cleaned data preview</summary><Grid data={upload.preview}/></details>
      </article>
      {isDemo && <article id="demo-questions" className="unit demo-questions">
        <h3>Explore sample sales</h3>
        <div className="presets">
          {demo.answers.map(item=><button key={item.question} aria-pressed={item===preset}
            disabled={busy==="Probing"} onClick={()=>{
              setPreset(item);
              setProblem(""); setAnswer(undefined);
              if (item.queries) setPrevious({previous_question:item.question, previous_sql:item.queries[0]});
            }}>{item.question}</button>)}
        </div>
        {preset && <div key={preset.question}>
          <p role="status" className="demo-result">{preset.summary}</p>
          <AnswerView answer={preset} preset/>
        </div>}
      </article>}
      <article className="unit">
        <h3>{isDemo ? "Ask a custom question" : "Ask your data"}</h3>
        {forecast && !isDemo && <p>For a forecast without a key, include a future month and year in your question.</p>}
        <p>The provider receives your question, column names and types. Follow-ups include the last successful question and SQL. A retry also sends the failed SQL and error.</p>
        <form onSubmit={ask} key={isDemo ? "demo" : "custom"}>
          <div className="flex flex-wrap gap-4">
            <label>Provider<select name="provider"><option value="gemini">Gemini</option><option value="deepseek">DeepSeek</option></select></label>
            <label className="grow">API key<input type="password" name="key" autoComplete="off" placeholder="For SQL questions only"/></label>
          </div>
          <a className="key-link" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">Get a free Gemini API key ↗</a>
          {!isDemo && <div className="flex gap-3 flex-wrap my-5">
            {["How many rows are there?","Show the first 5 rows", "Which columns have missing values?"].map(q=>
              <button type="button" key={q} onClick={()=>setQuestion(q)}>{q}</button>)}
          </div>}
          <div className="flex gap-3 flex-wrap">
            <input className="grow" aria-label="Question" value={question} onChange={e=>setQuestion(e.target.value)}
              required maxLength={2000} placeholder="Ask a question about your CSV"/>
            <button className="primary action" disabled={!!busy}>Run probe</button>
          </div>
        </form>
        {problem && <p role="alert">{problem}</p>}
        {answer && <AnswerView answer={answer}/>}
      </article>
      <article className="unit">
        <h3>Three-month forecast</h3>
        {notice && <p role="alert">{notice}</p>}
        {forecast && <Prediction data={forecast}/>}
      </article>
    </>}

    {busy !== "Cleaning CSV" && <Decide key={isDemo ? "demo" : "lab"} source={upload && file ? file : sample}/>}
    <footer className="flex justify-between micro py-8"><span>Talk to Your Data</span><a href="#top">Back to top ↑</a></footer>
  </section>;
}

export async function request<T>(route:string, file:File, fields:Record<string,string>={}, key="", signal?:AbortSignal):Promise<T> {
  const body = new FormData();
  body.set("file",file);
  for (const [name,value] of Object.entries(fields)) body.set(name,value);
  const base = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
  const res = await fetch(base.replace(/\/+$/, "") + route,{
    method:"POST", signal, body, headers: key ? {"X-API-Key": key} : {}, redirect:"error",
  }).catch(()=>{ throw Error("Cannot reach the lab. Check that FastAPI is running.") });
  const payload = await res.json().catch(()=>null);
  if (res.ok && payload) return payload;
  if (res.status === 401) throw Error("Key missing / Enter your provider API key to generate SQL.");
  if (res.status === 413) throw Error("File too large / Choose a CSV up to 10 MiB.");
  if (res.status === 502) throw Error("Provider unavailable / Check your API key and quota, then retry.");
  if (res.status === 422) {
    if (route === "/simulate" && typeof payload?.detail === "string") throw Error(payload.detail);
    const detail = String(payload?.detail);
    if (detail.startsWith("Forecast needs at least")) throw Error("Short history / Use at least 12 months of data.");
    if (detail.startsWith("Forecast needs a date")) throw Error("Forecast unavailable / Include readable dates and a numeric value column.");
    if (detail.startsWith("Choose a horizon")) throw Error("Out of range / Ask for a month within the next 10 years of data.");
    if (route === "/upload") throw Error("CSV unreadable / Check headers, commas and column types.");
  }
  throw Error("Request failed / Check your input and try again.");
}

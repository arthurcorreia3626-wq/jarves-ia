import fs from 'fs';
const FILE = new URL('./memory.json', import.meta.url).pathname;
function load(){ if(!fs.existsSync(FILE)) fs.writeFileSync(FILE, JSON.stringify({facts:[],pending:[],logs:[]},null,2)); return JSON.parse(fs.readFileSync(FILE,'utf8')); }
function save(d){ fs.writeFileSync(FILE, JSON.stringify(d,null,2)); }
export function getMemory(){ return load(); }
export function addFact(fact){ const d=load(); const k=String(fact).toLowerCase().trim().replace(/\s+/g,' '); if(!d.facts.some(f=>String(f.fact).toLowerCase().trim().replace(/\s+/g,' ')===k)) d.facts.push({fact,at:new Date().toISOString()}); save(d); return d; }
export function forgetFact(fact){ const d=load(); const k=String(fact).toLowerCase().trim().replace(/\s+/g,' '); const antes=d.facts.length; d.facts=d.facts.filter(f=>!String(f.fact).toLowerCase().trim().replace(/\s+/g,' ').includes(k)); save(d); return {removed:antes-d.facts.length,facts:d.facts}; }
export function addPending(item){ const d=load(); d.pending.push({item,at:new Date().toISOString(),done:false}); save(d); return d; }
export function addLog(log){ const d=load(); d.logs.push({log,at:new Date().toISOString()}); if(d.logs.length>200) d.logs=d.logs.slice(-200); save(d); }
export function summary(){ const d=load(); return `Fatos: ${d.facts.map(f=>f.fact).join('; ')||'nenhum'}\nPendências: ${d.pending.filter(p=>!p.done).map(p=>p.item).join('; ')||'nenhuma'}`; }
export function completeTask(item,result){ const d=load(); const p=d.pending.find(x=>!x.done&&x.item===item); if(p){p.done=true;p.result=result;p.doneAt=new Date().toISOString();} if(!d.results)d.results=[]; d.results.push({item,result,at:new Date().toISOString()}); save(d); return d; }

export function syncFacts(facts){ const d=load(); const chave=x=>String(x).toLowerCase().trim().replace(/\s+/g,' '); const vistos=new Set(d.facts.map(f=>chave(f.fact))); let added=0; for(const bruto of (facts||[]).slice(0,200)){ const fact=String(bruto||'').trim().slice(0,500); const k=chave(fact); if(fact&&!vistos.has(k)){ vistos.add(k); d.facts.push({fact,at:new Date().toISOString()}); added++; } } save(d); return {added,facts:d.facts}; }

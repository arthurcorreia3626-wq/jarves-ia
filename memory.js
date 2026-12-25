import fs from 'fs';
const FILE = new URL('./memory.json', import.meta.url).pathname;
function load(){ if(!fs.existsSync(FILE)) fs.writeFileSync(FILE, JSON.stringify({facts:[],pending:[],logs:[]},null,2)); return JSON.parse(fs.readFileSync(FILE,'utf8')); }
function save(d){ fs.writeFileSync(FILE, JSON.stringify(d,null,2)); }
export function getMemory(){ return load(); }
export function addFact(fact){ const d=load(); d.facts.push({fact,at:new Date().toISOString()}); save(d); return d; }
export function addPending(item){ const d=load(); d.pending.push({item,at:new Date().toISOString(),done:false}); save(d); return d; }
export function addLog(log){ const d=load(); d.logs.push({log,at:new Date().toISOString()}); if(d.logs.length>200) d.logs=d.logs.slice(-200); save(d); }
export function summary(){ const d=load(); return `Fatos: ${d.facts.map(f=>f.fact).join('; ')||'nenhum'}\nPendências: ${d.pending.filter(p=>!p.done).map(p=>p.item).join('; ')||'nenhuma'}`; }

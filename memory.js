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

// Rotinas automaticas (v92): todo dia no horario, viram tarefa em segundo plano
function chaveRotina(r){ return r.hora+'|'+String(r.item||'').toLowerCase().trim().replace(/\s+/g,' '); }
export function addRoutine(hora,item){ const d=load(); if(!d.routines)d.routines=[]; const nova={hora,item:String(item).trim()}; if(!d.routines.some(r=>chaveRotina(r)===chaveRotina(nova))) d.routines.push({hora:nova.hora,item:nova.item,ultimaExecucao:'',at:new Date().toISOString()}); save(d); return {routines:d.routines}; }
export function removeRoutine(hora,item){ const d=load(); const antes=(d.routines||[]).length; const k=chaveRotina({hora,item}); d.routines=(d.routines||[]).filter(r=>chaveRotina(r)!==k); save(d); return {removed:antes-d.routines.length,routines:d.routines}; }
export function syncRoutines(routines){ const d=load(); if(!d.routines)d.routines=[]; const vistos=new Set(d.routines.map(chaveRotina)); let added=0; for(const bruto of (routines||[]).slice(0,50)){ const hora=String((bruto||{}).hora||''); const item=String((bruto||{}).item||'').trim().slice(0,500); if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)||!item)continue; const k=chaveRotina({hora,item}); if(!vistos.has(k)){ vistos.add(k); d.routines.push({hora,item,ultimaExecucao:'',at:new Date().toISOString()}); added++; } } save(d); return {added,routines:d.routines}; }
export function checkRoutines(hoje,horaAtual){ const d=load(); const disparadas=[]; for(const r of (d.routines||[])){ if(r.ultimaExecucao!==hoje && horaAtual>=r.hora){ r.ultimaExecucao=hoje; d.pending.push({item:'Rotina das '+r.hora+': '+r.item,at:new Date().toISOString(),done:false}); disparadas.push({hora:r.hora,item:r.item}); } } if(disparadas.length)save(d); return disparadas; }

// v258: 'apaga a luz da sala' na pagina e casa, nao lista de compras
// (teste digitando na v257 caiu no comandoLista).
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { comandoNucleoServidor } from './sistemas.js';
let falhas=0,total=0;
const confere=(n,ok,x='')=>{total++;console.log((ok?'ok   ':'FALHA')+' '+n+(x?' '+x:''));if(!ok)falhas++;};
const raiz=new URL('.',import.meta.url).pathname;
const fonte=fs.readFileSync(path.join(raiz,'index.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(raiz,'package.json'),'utf8'));
confere('versao v258',fonte.includes("const VERSAO_JARVES='v258'"));
confere('package 1.0.258',pkg.version==='1.0.258');
confere('um robo so intacto',fonte.includes('id="roboUnico"')&&!fonte.includes('id="roboVivo"'));
const est={versao:'v258',geminiAtivo:true,apkVersao:'v227',autonomia:null};
confere('servidor casa intacto',comandoNucleoServidor('apaga a luz da sala',est)?.tipo==='casa-controle');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarves-v258-'));const porta=18761;
const filho=spawn('node',['index.js'],{cwd:raiz,env:{...process.env,PORT:String(porta),GEMINI_API_KEY:'teste',GROQ_API_KEY:'',JARVES_MEMORY_FILE:path.join(dir,'mem.json'),JARVES_DB_URL:'',JARVES_DB_TOKEN:'',GOOGLE_CLIENT_ID:'',GOOGLE_CLIENT_SECRET:''},stdio:['ignore','pipe','pipe']});
try{
  let health=null;
  for(let k=0;k<40&&!health;k++){try{const r=await fetch('http://127.0.0.1:'+porta+'/health');if(r.ok)health=await r.json();}catch(e){}if(!health)await new Promise(r=>setTimeout(r,500));}
  confere('health v258',!!health&&health.versao==='v258',health&&health.versao);
  const pagina=await (await fetch('http://127.0.0.1:'+porta+'/')).text();
  confere('pagina v258',pagina.includes('v258'));
  // regex renderizada de verdade (barra dupla no template vira simples)
  confere('pagina aceita apagar aparelho',pagina.includes('desligar|desliga|apagar|apaga'));
  confere('pagina guarda apagar so aparelho',pagina.includes('apagar so aparelho'));
  const scripts=[...pagina.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  let ok=true;try{scripts.forEach(s=>new Function(s));}catch(e){ok=false;console.log(e.message);}
  confere('script pagina sintaxe',ok);
  const chat=await (await fetch('http://127.0.0.1:'+porta+'/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:'apaga a luz da sala'})})).json();
  confere('chat local apaga luz',chat.provider==='local'&&String(chat.reply).includes('NÃO desliguei'),String(chat.reply).slice(0,80));
}finally{filho.kill('SIGKILL');}
console.log(total+' testes, '+falhas+' falhas');
process.exit(falhas?1:0);

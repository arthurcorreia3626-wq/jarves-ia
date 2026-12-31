// v244: proximo passo unico — fila real, um de cada vez, ja fiz/volta passo.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { filaPassosUnicos } from './sistemas.js';
let falhas=0,total=0;
const confere=(n,ok,x='')=>{total++;console.log((ok?'ok   ':'FALHA')+' '+n+(x?' '+x:''));if(!ok)falhas++;};
const raiz=new URL('.',import.meta.url).pathname;
const fonte=fs.readFileSync(path.join(raiz,'index.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(raiz,'package.json'),'utf8'));
confere('versao v244',fonte.includes("const VERSAO_JARVES='v244'"));
confere('package 1.0.244',pkg.version==='1.0.244');
confere('atalho proximo passo',fonte.includes('data-cmd="próximo passo"'));
confere('comando ligado',fonte.includes('comandoProximoPasso')&&fonte.includes('jarves-passos-feitos'));
confere('ampliar vira reduzir',fonte.includes("?'Reduzir':'Ampliar'"));
confere('fundo vazio gate',fonte.includes("if(tipo!=='criar'&&tipo!=='alarme')return; // v244"));
confere('um robo so intacto',fonte.includes('id="roboUnico"')&&!fonte.includes('id="roboVivo"'));
const fila=filaPassosUnicos({groqAtiva:false,bancoPermanente:false,googleConectado:false,googleConfigurado:false});
confere('fila ordem nucleo',fila.map(x=>x.id).join(',')==='apk,voz,groq,banco,google,casa',fila.map(x=>x.id).join(','));
const fila2=filaPassosUnicos({groqAtiva:true,bancoPermanente:true,googleConectado:true});
confere('ligado some da fila',fila2.map(x=>x.id).join(',')==='apk,voz,casa');
confere('sem segredo na fila',!/GROQ_API_KEY=|sk-|AIza/.test(JSON.stringify(fila)));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarves-v244-'));const porta=18744;
const filho=spawn('node',['index.js'],{cwd:raiz,env:{...process.env,PORT:String(porta),GEMINI_API_KEY:'teste',GROQ_API_KEY:'',JARVES_MEMORY_FILE:path.join(dir,'mem.json'),JARVES_DB_URL:'',JARVES_DB_TOKEN:''},stdio:['ignore','pipe','pipe']});
try{
  let health=null;
  for(let i=0;i<40&&!health;i++){try{const r=await fetch('http://127.0.0.1:'+porta+'/health');if(r.ok)health=await r.json();}catch(e){}if(!health)await new Promise(r=>setTimeout(r,500));}
  confere('health v244',!!health&&health.versao==='v244',health&&health.versao);
  const sis=await (await fetch('http://127.0.0.1:'+porta+'/sistemas')).json();
  confere('sistemas com fila',Array.isArray(sis.filaPassos)&&sis.filaPassos[0].id==='apk');
  const pagina=await (await fetch('http://127.0.0.1:'+porta+'/')).text();
  confere('pagina atalho+comando',pagina.includes('data-cmd="próximo passo"')&&pagina.includes('comandoProximoPasso'));
  const scripts=[...pagina.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  let ok=true;try{scripts.forEach(s=>new Function(s));}catch(e){ok=false;}
  confere('script pagina sintaxe',ok);
}finally{filho.kill('SIGKILL');}
console.log(total-falhas+'/'+total+' ok');process.exit(falhas?1:0);

// v244: comandos do relatorio testados + correcoes piada/capital/muleta.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { respostaRapida, limparRepeticao } from './resposta-rapida.js';
let falhas=0,total=0;
const confere=(n,ok,x='')=>{total++;console.log((ok?'ok   ':'FALHA')+' '+n+(x?' '+x:''));if(!ok)falhas++;};
const raiz=new URL('.',import.meta.url).pathname;
const fonte=fs.readFileSync(path.join(raiz,'index.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(raiz,'package.json'),'utf8'));
confere('versao v244',fonte.includes("const VERSAO_JARVES='v244'"));
confere('package 1.0.244',pkg.version==='1.0.244');
confere('um robo so',fonte.includes('id="roboUnico"')&&!fonte.includes('id="roboVivo"'));
confere('piada curta local',respostaRapida('conta uma piada curta')?.tipo==='piada');
confere('piada engracada local',respostaRapida('manda uma piada engraçada')?.tipo==='piada');
confere('capital Japao certa',respostaRapida('qual a capital do Japão?')?.reply==='A capital do Japão é Tóquio, Senhor Chefe.',respostaRapida('qual a capital do Japão?')?.reply);
confere('capital Franca certa',respostaRapida('capital da França')?.reply==='A capital da França é Paris, Senhor Chefe.');
confere('conta local',respostaRapida('quanto é 17 vezes 6?')?.reply==='102, Senhor Chefe.');
confere('muleta inicial cortada',limparRepeticao('Às suas ordens, Senhor Chefe. Chega de fio embolado.')==='Chega de fio embolado.');
confere('muleta sozinha fica',limparRepeticao('Às suas ordens, Senhor Chefe.')==='Às suas ordens, Senhor Chefe.');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarves-v244-'));const porta=18744;
const filho=spawn('node',['index.js'],{cwd:raiz,env:{...process.env,PORT:String(porta),GEMINI_API_KEY:'teste',GROQ_API_KEY:'',JARVES_MEMORY_FILE:path.join(dir,'mem.json'),JARVES_DB_URL:'',JARVES_DB_TOKEN:''},stdio:['ignore','pipe','pipe']});
try{
  let health=null;
  for(let i=0;i<40&&!health;i++){try{const r=await fetch('http://127.0.0.1:'+porta+'/health');if(r.ok)health=await r.json();}catch(e){}if(!health)await new Promise(r=>setTimeout(r,500));}
  confere('health v244',!!health&&health.versao==='v244',health&&health.versao);
  const chat=async(text)=>{const t=Date.now();const r=await fetch('http://127.0.0.1:'+porta+'/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text,requestId:'v244-'+text})});const j=await r.json();return {r,j,ms:Date.now()-t};};
  const piada=await chat('conta uma piada curta'); confere('chat piada rapida',piada.r.status===200&&piada.ms<1000,piada.ms+'ms');
  const cap=await chat('qual a capital do Japão?'); confere('chat capital certa',String(cap.j.resposta||cap.j.reply||'').includes('do Japão é Tóquio'),cap.ms+'ms');
  const pix=await chat('faz um pix de 10 reais'); confere('financeiro 403',pix.r.status===403);
  const pagina=await (await fetch('http://127.0.0.1:'+porta+'/')).text();
  confere('pagina um robo+completo',pagina.includes('id="roboUnico"')&&pagina.includes('jarves completo'));
  const scripts=[...pagina.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  let ok=true;try{scripts.forEach(s=>new Function(s));}catch(e){ok=false;}
  confere('script pagina sintaxe',ok);
}finally{filho.kill('SIGKILL');}
console.log(total-falhas+'/'+total+' ok');process.exit(falhas?1:0);

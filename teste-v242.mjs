// v242: painel de conversa legivel — nao corta a resposta, sem rolagem horizontal.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
let falhas=0,total=0;
const confere=(n,ok,x='')=>{total++;console.log((ok?'ok   ':'FALHA')+' '+n+(x?' '+x:''));if(!ok)falhas++;};
const raiz=new URL('.',import.meta.url).pathname;
const fonte=fs.readFileSync(path.join(raiz,'index.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(raiz,'package.json'),'utf8'));
confere('versao v242',fonte.includes("const VERSAO_JARVES='v242'"));
confere('package 1.0.242',pkg.version==='1.0.242');
confere('painel largo',fonte.includes('#telinha{width:min(86vw,380px)'));
confere('chat alto',fonte.includes('#telinha #chat{height:min(36dvh,320px);overflow-x:hidden}'));
confere('palavra longa quebra',fonte.includes('#telinha .msg{max-width:100%;overflow-wrap:anywhere}'));
confere('botao Ampliar em texto',fonte.includes('id="telinhaGrande" title="Expandir">Ampliar<'));
confere('um robo so v239 intacto',fonte.includes('id="roboUnico"')&&!fonte.includes('id="roboVivo"'));
confere('chat rola v240 junto',fonte.includes('v240 abre conversa e rola pro fim'));
confere('jarves completo v241 junto',fonte.includes('comandoSistemas')&&fonte.includes("data-cmd=\"jarves completo\""));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarves-v242-'));const porta=18742;
const filho=spawn('node',['index.js'],{cwd:raiz,env:{...process.env,PORT:String(porta),GEMINI_API_KEY:'teste',GROQ_API_KEY:'',JARVES_MEMORY_FILE:path.join(dir,'mem.json'),JARVES_DB_URL:'',JARVES_DB_TOKEN:''},stdio:['ignore','pipe','pipe']});
try{
  let health=null;
  for(let i=0;i<40&&!health;i++){try{const r=await fetch('http://127.0.0.1:'+porta+'/health');if(r.ok)health=await r.json();}catch(e){}if(!health)await new Promise(r=>setTimeout(r,500));}
  confere('health v242',!!health&&health.versao==='v242',health&&health.versao);
  const pagina=await (await fetch('http://127.0.0.1:'+porta+'/')).text();
  confere('pagina painel legivel',pagina.includes('width:min(86vw,380px)')&&pagina.includes('overflow-x:hidden'));
  confere('pagina um robo so',pagina.includes('id="roboUnico"')&&!pagina.includes('id="roboVivo"'));
  const scripts=[...pagina.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  let ok=true;try{scripts.forEach(s=>new Function(s));}catch(e){ok=false;}
  confere('script pagina sintaxe',ok);
}finally{filho.kill('SIGKILL');}
console.log(total-falhas+'/'+total+' ok');process.exit(falhas?1:0);

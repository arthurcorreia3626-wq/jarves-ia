// v245: piada nao vira conta a pagar + resposta-rapida sobe junto.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { respostaRapida } from './resposta-rapida.js';
let falhas=0,total=0;
const confere=(n,ok,x='')=>{total++;console.log((ok?'ok   ':'FALHA')+' '+n+(x?' '+x:''));if(!ok)falhas++;};
const raiz=new URL('.',import.meta.url).pathname;
const fonte=fs.readFileSync(path.join(raiz,'index.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(raiz,'package.json'),'utf8'));
confere('versao v245',fonte.includes("const VERSAO_JARVES='v245'"));
confere('package 1.0.245',pkg.version==='1.0.245');
confere('guarda piada na pagina',fonte.includes('v245: contar piada/historia nao e conta a pagar'));
confere('um robo so intacto',fonte.includes('id="roboUnico"')&&!fonte.includes('id="roboVivo"'));
const cap=respostaRapida('qual a capital do Japão');
confere('capital do Japao certa',!!cap&&cap.reply==='A capital do Japão é Tóquio, Senhor Chefe.',cap&&cap.reply);
const p1=respostaRapida('conta uma piada curta');
confere('piada curta local',!!p1&&p1.tipo==='piada',p1&&p1.reply);
const p2=respostaRapida('conta uma piada curta',{historico:'Senhor Chefe: conta uma piada curta\nJarves: '+(p1?p1.reply:'')});
confere('piada nao repete',!!p2&&p2.reply!==(p1&&p1.reply),p2&&p2.reply);
confere('conta a pagar nao e piada',respostaRapida('conta internet 99,90 vence dia 10')===null);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarves-v245-'));const porta=18745;
const filho=spawn('node',['index.js'],{cwd:raiz,env:{...process.env,PORT:String(porta),GEMINI_API_KEY:'teste',GROQ_API_KEY:'',JARVES_MEMORY_FILE:path.join(dir,'mem.json'),JARVES_DB_URL:'',JARVES_DB_TOKEN:''},stdio:['ignore','pipe','pipe']});
try{
  let health=null;
  for(let i=0;i<40&&!health;i++){try{const r=await fetch('http://127.0.0.1:'+porta+'/health');if(r.ok)health=await r.json();}catch(e){}if(!health)await new Promise(r=>setTimeout(r,500));}
  confere('health v245',!!health&&health.versao==='v245',health&&health.versao);
  const pagina=await (await fetch('http://127.0.0.1:'+porta+'/')).text();
  confere('pagina com guarda piada',pagina.includes('v245: contar piada/historia'));
  confere('guarda com word boundary de verdade',pagina.includes(String.raw`(piada|historia|conto|causo)\b`));
  const scripts=[...pagina.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  let ok=true;try{scripts.forEach(s=>new Function(s));}catch(e){ok=false;}
  confere('script pagina sintaxe',ok);
  const chat=await (await fetch('http://127.0.0.1:'+porta+'/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:'conta uma piada curta'})})).json();
  confere('chat piada local',chat.rapida==='piada',chat.reply);
}finally{filho.kill('SIGKILL');}
console.log(total-falhas+'/'+total+' ok');process.exit(falhas?1:0);

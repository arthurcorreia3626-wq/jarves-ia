// v246: comandos do nucleo no servidor + variacao digitada na pagina.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { comandoNucleoServidor } from './sistemas.js';
let falhas=0,total=0;
const confere=(n,ok,x='')=>{total++;console.log((ok?'ok   ':'FALHA')+' '+n+(x?' '+x:''));if(!ok)falhas++;};
const raiz=new URL('.',import.meta.url).pathname;
const fonte=fs.readFileSync(path.join(raiz,'index.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(raiz,'package.json'),'utf8'));
confere('versao v246',fonte.includes("const VERSAO_JARVES='v246'"));
confere('package 1.0.246',pkg.version==='1.0.246');
confere('servidor ligado no chat',fonte.includes('comandoNucleoServidor(text,'));
confere('pagina aceita qual o proximo passo',fonte.includes("'qual o proximo passo'"));
confere('um robo so intacto',fonte.includes('id="roboUnico"')&&!fonte.includes('id="roboVivo"'));
const est={versao:'v246',geminiAtivo:true,groqAtiva:false,bancoPermanente:false,googleConfigurado:false,googleConectado:false,apkVersao:'v227'};
const p1=comandoNucleoServidor('próximo passo',est);
confere('proximo passo da fila real',!!p1&&p1.reply.includes('Instalar o app Android'),p1&&p1.reply.split('\n')[1]);
const p2=comandoNucleoServidor('Jarves, qual o próximo passo?',est);
confere('variacao com pontuacao',!!p2&&p2.tipo==='proximo-passo');
const p3=comandoNucleoServidor('jarves completo?',est);
confere('jarves completo 6 sistemas',!!p3&&p3.reply.includes('Core')&&p3.reply.includes('Autonomia'));
const p4=comandoNucleoServidor('qual teu status?',est);
confere('status real',!!p4&&p4.reply.includes('v246')&&p4.reply.includes('Arthur Correia Pereira'));
confere('pergunta normal nao sequestra',comandoNucleoServidor('qual a capital do Japão',est)===null);
confere('proximo passo de receita nao sequestra',comandoNucleoServidor('qual o próximo passo da receita de bolo',est)===null);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarves-v246-'));const porta=18746;
const filho=spawn('node',['index.js'],{cwd:raiz,env:{...process.env,PORT:String(porta),GEMINI_API_KEY:'teste',GROQ_API_KEY:'',JARVES_MEMORY_FILE:path.join(dir,'mem.json'),JARVES_DB_URL:'',JARVES_DB_TOKEN:''},stdio:['ignore','pipe','pipe']});
try{
  let health=null;
  for(let i=0;i<40&&!health;i++){try{const r=await fetch('http://127.0.0.1:'+porta+'/health');if(r.ok)health=await r.json();}catch(e){}if(!health)await new Promise(r=>setTimeout(r,500));}
  confere('health v246',!!health&&health.versao==='v246',health&&health.versao);
  const chat=await (await fetch('http://127.0.0.1:'+porta+'/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:'qual o próximo passo?'})})).json();
  confere('chat proximo passo local',chat.provider==='local'&&String(chat.reply).includes('Instalar o app Android'),String(chat.reply).slice(0,120));
  const pagina=await (await fetch('http://127.0.0.1:'+porta+'/')).text();
  confere('pagina v246 variacao',pagina.includes('qual o proximo passo'));
  const scripts=[...pagina.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  let ok=true;try{scripts.forEach(s=>new Function(s));}catch(e){ok=false;console.log(e.message);}
  confere('script pagina sintaxe',ok);
}finally{filho.kill('SIGKILL');}
console.log(total+' testes, '+falhas+' falhas');
process.exit(falhas?1:0);

// v256: alarme no servidor sem fingir que agendou no aparelho.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { comandoNucleoServidor } from './sistemas.js';
let falhas=0,total=0;
const confere=(n,ok,x='')=>{total++;console.log((ok?'ok   ':'FALHA')+' '+n+(x?' '+x:''));if(!ok)falhas++;};
const raiz=new URL('.',import.meta.url).pathname;
const fonte=fs.readFileSync(path.join(raiz,'index.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(raiz,'package.json'),'utf8'));
confere('versao v256',fonte.includes("const VERSAO_JARVES='v256'"));
confere('package 1.0.256',pkg.version==='1.0.256');
confere('um robo so intacto',fonte.includes('id="roboUnico"')&&!fonte.includes('id="roboVivo"'));
const est={versao:'v256',geminiAtivo:true,groqAtiva:false,bancoPermanente:false,googleConfigurado:false,googleConectado:false,apkVersao:'v227',autonomia:null};
const em=comandoNucleoServidor('alarme em 5 minutos pra testar',est);
confere('alarme em minutos honesto',em.tipo==='alarme-controle'&&em.reply.includes('NÃO agendei')&&em.reply.includes('alarme em 5 minutos pra testar'));
confere('alarme em horas',comandoNucleoServidor('cria alarme em 2 horas',est).reply.includes('NÃO agendei'));
confere('me lembra em',comandoNucleoServidor('me lembra em 10 minutos',est).tipo==='alarme-controle');
const as=comandoNucleoServidor('alarme às 7:30 pra acordar',est);
confere('alarme as hora certa',as.reply.includes('07:30')&&as.reply.includes('alarme às 07:30 pra acordar'));
confere('alarme hora invalida',comandoNucleoServidor('alarme às 25:99',est).reply.includes('não existe'));
confere('meus alarmes honesto',comandoNucleoServidor('meus alarmes',est).reply.includes('não enxergo a lista'));
confere('cancela alarme honesto',comandoNucleoServidor('cancela alarme',est).reply.includes('NÃO cancelei'));
confere('alarme pelado ensina',comandoNucleoServidor('alarme',est).reply.includes('alarme em 5 minutos'));
confere('pergunta normal nao sequestra',comandoNucleoServidor('qual a capital do Japão',est)===null);
confere('foco nao sequestra',comandoNucleoServidor('foco 25 minutos',est)===null);
confere('nucleo anterior intacto',comandoNucleoServidor('ajuda',est)?.tipo==='ajuda'&&comandoNucleoServidor('rota para Olinda',est)?.tipo==='abrir-mapa');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarves-v256-'));const porta=18759;
const filho=spawn('node',['index.js'],{cwd:raiz,env:{...process.env,PORT:String(porta),GEMINI_API_KEY:'teste',GROQ_API_KEY:'',JARVES_MEMORY_FILE:path.join(dir,'mem.json'),JARVES_DB_URL:'',JARVES_DB_TOKEN:'',GOOGLE_CLIENT_ID:'',GOOGLE_CLIENT_SECRET:''},stdio:['ignore','pipe','pipe']});
try{
  let health=null;
  for(let k=0;k<40&&!health;k++){try{const r=await fetch('http://127.0.0.1:'+porta+'/health');if(r.ok)health=await r.json();}catch(e){}if(!health)await new Promise(r=>setTimeout(r,500));}
  confere('health v256',!!health&&health.versao==='v256',health&&health.versao);
  for(const m of ['alarme em 5 minutos pra testar','alarme às 7:30','meus alarmes','cancela alarme']){
    const chat=await (await fetch('http://127.0.0.1:'+porta+'/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:m})})).json();
    confere('chat local: '+m,chat.provider==='local',String(chat.reply).slice(0,80));
  }
  const pagina=await (await fetch('http://127.0.0.1:'+porta+'/')).text();
  confere('pagina v256',pagina.includes('v256'));
  const scripts=[...pagina.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  let ok=true;try{scripts.forEach(s=>new Function(s));}catch(e){ok=false;console.log(e.message);}
  confere('script pagina sintaxe',ok);
}finally{filho.kill('SIGKILL');}
console.log(total+' testes, '+falhas+' falhas');
process.exit(falhas?1:0);

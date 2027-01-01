// v247: ajuda/ja fiz/testa tudo/conectar google no servidor, estado real.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { comandoNucleoServidor } from './sistemas.js';
let falhas=0,total=0;
const confere=(n,ok,x='')=>{total++;console.log((ok?'ok   ':'FALHA')+' '+n+(x?' '+x:''));if(!ok)falhas++;};
const raiz=new URL('.',import.meta.url).pathname;
const fonte=fs.readFileSync(path.join(raiz,'index.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(raiz,'package.json'),'utf8'));
confere('versao v247',fonte.includes("const VERSAO_JARVES='v247'"));
confere('package 1.0.247',pkg.version==='1.0.247');
confere('pagina aceita voce sem acento',fonte.includes("'o que voce sabe fazer'"));
confere('um robo so intacto',fonte.includes('id="roboUnico"')&&!fonte.includes('id="roboVivo"'));
const est={versao:'v247',geminiAtivo:true,groqAtiva:false,bancoPermanente:false,googleConfigurado:false,googleConectado:false,apkVersao:'v227'};
const a=comandoNucleoServidor('o que voce sabe fazer?',est);
confere('ajuda honesta sem inventar',!!a&&a.tipo==='ajuda'&&a.reply.includes('ainda NÃO conectado')&&a.reply.includes('não movimento dinheiro'));
const j=comandoNucleoServidor('ja fiz',est);
confere('ja fiz nao finge avancar',!!j&&j.reply.includes('eu não marco')&&j.reply.includes('Instalar o app Android'));
const t=comandoNucleoServidor('testa tudo',est);
confere('testa tudo servidor real',!!t&&t.reply.includes('v247')&&t.reply.includes('NÃO testo daqui')&&!t.reply.includes('Comando enviado'));
const g=comandoNucleoServidor('conectar google',est);
confere('google tela certa',!!g&&g.reply.includes('só no Render')&&g.reply.includes('Nunca no chat'));
const g2=comandoNucleoServidor('conectar google',{...est,googleConfigurado:true});
confere('google configurado oficial',!!g2&&g2.reply.includes('tela oficial'));
confere('pergunta normal nao sequestra',comandoNucleoServidor('qual a capital do Japão',est)===null);
confere('ajuda com objeto nao sequestra',comandoNucleoServidor('ajuda a escrever um poema',est)===null);
confere('proximo passo intacto',comandoNucleoServidor('qual o próximo passo?',est)?.tipo==='proximo-passo');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarves-v247-'));const porta=18747;
const filho=spawn('node',['index.js'],{cwd:raiz,env:{...process.env,PORT:String(porta),GEMINI_API_KEY:'teste',GROQ_API_KEY:'',JARVES_MEMORY_FILE:path.join(dir,'mem.json'),JARVES_DB_URL:'',JARVES_DB_TOKEN:'',GOOGLE_CLIENT_ID:'',GOOGLE_CLIENT_SECRET:''},stdio:['ignore','pipe','pipe']});
try{
  let health=null;
  for(let i=0;i<40&&!health;i++){try{const r=await fetch('http://127.0.0.1:'+porta+'/health');if(r.ok)health=await r.json();}catch(e){}if(!health)await new Promise(r=>setTimeout(r,500));}
  confere('health v247',!!health&&health.versao==='v247',health&&health.versao);
  for(const m of ['ajuda','ja fiz','testa tudo','conectar google']){
    const chat=await (await fetch('http://127.0.0.1:'+porta+'/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:m})})).json();
    confere('chat local: '+m,chat.provider==='local',String(chat.reply).slice(0,80));
  }
  const pagina=await (await fetch('http://127.0.0.1:'+porta+'/')).text();
  confere('pagina v247',pagina.includes('v247'));
  const scripts=[...pagina.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  let ok=true;try{scripts.forEach(s=>new Function(s));}catch(e){ok=false;console.log(e.message);}
  confere('script pagina sintaxe',ok);
}finally{filho.kill('SIGKILL');}
console.log(total+' testes, '+falhas+' falhas');
process.exit(falhas?1:0);

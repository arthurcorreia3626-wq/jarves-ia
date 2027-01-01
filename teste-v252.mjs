// v252: contas Google no servidor, sem inventar nem fingir escrita.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { comandoNucleoServidor } from './sistemas.js';
let falhas=0,total=0;
const confere=(n,ok,x='')=>{total++;console.log((ok?'ok   ':'FALHA')+' '+n+(x?' '+x:''));if(!ok)falhas++;};
const raiz=new URL('.',import.meta.url).pathname;
const fonte=fs.readFileSync(path.join(raiz,'index.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(raiz,'package.json'),'utf8'));
confere('versao v252',fonte.includes("const VERSAO_JARVES='v252'"));
confere('package 1.0.252',pkg.version==='1.0.252');
confere('um robo so intacto',fonte.includes('id="roboUnico"')&&!fonte.includes('id="roboVivo"'));
const est={versao:'v252',geminiAtivo:true,groqAtiva:false,bancoPermanente:false,googleConfigurado:false,googleConectado:false,apkVersao:'v227'};
for(const m of ['agenda google','meus emails','meus arquivos','meu canal']){
  const r=comandoNucleoServidor(m,est);
  confere('leitura honesta sem google: '+m,!!r&&r.tipo==='google-leitura'&&r.reply.includes('NÃO consigo ler')&&r.reply.includes('Não vou inventar'));
}
confere('leitura configurado pede tela oficial',comandoNucleoServidor('meus emails',{...est,googleConfigurado:true}).reply.includes('tela oficial do Google'));
confere('leitura conectado manda pra pagina real',comandoNucleoServidor('meus emails',{...est,googleConectado:true}).reply.includes('lista real'));
for(const m of ['marca na agenda amanhã 9h gravar vídeo','manda email pra fulano@exemplo.com assunto: oi texto: tudo bem?','cria documento','confirma email','confirma marca','cancela email']){
  const r=comandoNucleoServidor(m,est);
  confere('escrita so com aprovacao: '+m,!!r&&r.tipo==='google-escrita-aprovacao'&&r.reply.includes('nada foi marcado, enviado nem criado'));
}
confere('pergunta normal nao sequestra',comandoNucleoServidor('qual a capital do Japão',est)===null);
confere('email generico nao sequestra',comandoNucleoServidor('o que e um email',est)===null);
confere('nucleo anterior intacto',comandoNucleoServidor('instalar jarves',est)?.tipo==='instalar-apk'&&comandoNucleoServidor('ajuda',est)?.tipo==='ajuda');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarves-v252-'));const porta=18755;
const filho=spawn('node',['index.js'],{cwd:raiz,env:{...process.env,PORT:String(porta),GEMINI_API_KEY:'teste',GROQ_API_KEY:'',JARVES_MEMORY_FILE:path.join(dir,'mem.json'),JARVES_DB_URL:'',JARVES_DB_TOKEN:'',GOOGLE_CLIENT_ID:'',GOOGLE_CLIENT_SECRET:''},stdio:['ignore','pipe','pipe']});
try{
  let health=null;
  for(let k=0;k<40&&!health;k++){try{const r=await fetch('http://127.0.0.1:'+porta+'/health');if(r.ok)health=await r.json();}catch(e){}if(!health)await new Promise(r=>setTimeout(r,500));}
  confere('health v252',!!health&&health.versao==='v252',health&&health.versao);
  for(const m of ['meus emails','agenda google','meus arquivos','meu canal','confirma email']){
    const chat=await (await fetch('http://127.0.0.1:'+porta+'/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:m})})).json();
    confere('chat local: '+m,chat.provider==='local',String(chat.reply).slice(0,80));
  }
  const pagina=await (await fetch('http://127.0.0.1:'+porta+'/')).text();
  confere('pagina v252',pagina.includes('v252'));
  const scripts=[...pagina.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  let ok=true;try{scripts.forEach(s=>new Function(s));}catch(e){ok=false;console.log(e.message);}
  confere('script pagina sintaxe',ok);
}finally{filho.kill('SIGKILL');}
console.log(total+' testes, '+falhas+' falhas');
process.exit(falhas?1:0);

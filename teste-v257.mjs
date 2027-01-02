// v257: casa no servidor sem fingir que ligou/permitiu/ativou.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { comandoNucleoServidor } from './sistemas.js';
let falhas=0,total=0;
const confere=(n,ok,x='')=>{total++;console.log((ok?'ok   ':'FALHA')+' '+n+(x?' '+x:''));if(!ok)falhas++;};
const raiz=new URL('.',import.meta.url).pathname;
const fonte=fs.readFileSync(path.join(raiz,'index.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(raiz,'package.json'),'utf8'));
confere('versao v257',fonte.includes("const VERSAO_JARVES='v257'"));
confere('package 1.0.257',pkg.version==='1.0.257');
confere('um robo so intacto',fonte.includes('id="roboUnico"')&&!fonte.includes('id="roboVivo"'));
const est={versao:'v257',geminiAtivo:true,groqAtiva:false,bancoPermanente:false,googleConfigurado:false,googleConectado:false,apkVersao:'v227',autonomia:null};
const tv=comandoNucleoServidor('ligar tv',est);
confere('ligar tv honesto',tv.tipo==='casa-controle'&&tv.reply.includes('NÃO liguei')&&tv.reply.includes('“ligar tv”'));
confere('desligar tv honesto',comandoNucleoServidor('desligar tv',est).reply.includes('NÃO desliguei'));
confere('acende luz da sala',comandoNucleoServidor('acende a luz da sala',est).reply.includes('ligar luz da sala'));
confere('apaga luz',comandoNucleoServidor('apaga a luz',est).tipo==='casa-controle');
confere('liga ar condicionado',comandoNucleoServidor('liga o ar condicionado',est).reply.includes('ar condicionado'));
confere('permitir honesto',comandoNucleoServidor('permitir tv',est).reply.includes('NÃO permiti'));
confere('bloquear honesto',comandoNucleoServidor('bloquear camera',est).reply.includes('bloqueio manual vence'));
confere('aprovo todos honesto',comandoNucleoServidor('aprovo todos os aparelhos',est).reply.includes('NÃO aprovei'));
confere('abrir camera honesto',comandoNucleoServidor('abrir camera',est).reply.includes('NÃO abro imagem'));
confere('modo seguranca honesto',comandoNucleoServidor('ativar modo seguranca',est).reply.includes('NÃO ativei'));
confere('ligar numero intacto',comandoNucleoServidor('ligar para 81999998888',est).tipo==='ligar-controle');
confere('alarme intacto',comandoNucleoServidor('alarme em 5 minutos',est).tipo==='alarme-controle');
confere('pergunta normal nao sequestra',comandoNucleoServidor('qual a capital do Japão',est)===null);
confere('apaga nota nao sequestra',comandoNucleoServidor('apaga nota comprar parafuso',est)===null);
confere('desligar escuta nao sequestra',comandoNucleoServidor('desligar escuta',est)===null);
confere('nucleo anterior intacto',comandoNucleoServidor('ajuda',est)?.tipo==='ajuda'&&comandoNucleoServidor('rota para Olinda',est)?.tipo==='abrir-mapa');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarves-v257-'));const porta=18760;
const filho=spawn('node',['index.js'],{cwd:raiz,env:{...process.env,PORT:String(porta),GEMINI_API_KEY:'teste',GROQ_API_KEY:'',JARVES_MEMORY_FILE:path.join(dir,'mem.json'),JARVES_DB_URL:'',JARVES_DB_TOKEN:'',GOOGLE_CLIENT_ID:'',GOOGLE_CLIENT_SECRET:''},stdio:['ignore','pipe','pipe']});
try{
  let health=null;
  for(let k=0;k<40&&!health;k++){try{const r=await fetch('http://127.0.0.1:'+porta+'/health');if(r.ok)health=await r.json();}catch(e){}if(!health)await new Promise(r=>setTimeout(r,500));}
  confere('health v257',!!health&&health.versao==='v257',health&&health.versao);
  for(const m of ['ligar tv','permitir tv','abrir camera','ativar modo seguranca']){
    const chat=await (await fetch('http://127.0.0.1:'+porta+'/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:m})})).json();
    confere('chat local: '+m,chat.provider==='local',String(chat.reply).slice(0,80));
  }
  const pagina=await (await fetch('http://127.0.0.1:'+porta+'/')).text();
  confere('pagina v257',pagina.includes('v257'));
  const scripts=[...pagina.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  let ok=true;try{scripts.forEach(s=>new Function(s));}catch(e){ok=false;console.log(e.message);}
  confere('script pagina sintaxe',ok);
}finally{filho.kill('SIGKILL');}
console.log(total+' testes, '+falhas+' falhas');
process.exit(falhas?1:0);

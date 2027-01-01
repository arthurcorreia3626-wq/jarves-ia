// v251: instalar APK/assistente/bolinha/ler tela/casa/memoria
// permanente/minhas ias/versao no servidor, estado real.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { comandoNucleoServidor } from './sistemas.js';
let falhas=0,total=0;
const confere=(n,ok,x='')=>{total++;console.log((ok?'ok   ':'FALHA')+' '+n+(x?' '+x:''));if(!ok)falhas++;};
const raiz=new URL('.',import.meta.url).pathname;
const fonte=fs.readFileSync(path.join(raiz,'index.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(raiz,'package.json'),'utf8'));
confere('versao v251',fonte.includes("const VERSAO_JARVES='v251'"));
confere('package 1.0.251',pkg.version==='1.0.251');
confere('palco nao sequestra nucleo',fonte.includes('v251: nucleo mora no servidor')||fonte.includes('nucleo mora no servidor'));
confere('um robo so intacto',fonte.includes('id="roboUnico"')&&!fonte.includes('id="roboVivo"'));
const est={versao:'v251',geminiAtivo:true,groqAtiva:false,bancoPermanente:false,googleConfigurado:false,googleConectado:false,apkVersao:'v227'};
const i=comandoNucleoServidor('instalar jarves',est);
confere('instalar apk link real',!!i&&i.reply.includes('https://jarves-ia.onrender.com/jarves.apk')&&i.reply.includes('POR CIMA'));
const ap=comandoNucleoServidor('assistente padrão',est);
confere('assistente so no apk',!!ap&&ap.reply.includes('só dentro do APK')&&ap.reply.includes('NÃO enxergo'));
confere('bolinha e ler tela',comandoNucleoServidor('bolinha flutuante',est)?.tipo==='controle-aparelho'&&comandoNucleoServidor('ler minha tela',est)?.tipo==='controle-aparelho');
const c=comandoNucleoServidor('conectar casa tudo',est);
confere('casa honesta oficial',!!c&&c.reply.includes('NÃO enxergo tua rede')&&c.reply.includes('Mibo Smart oficial'));
const mp=comandoNucleoServidor('memória permanente',est);
confere('memoria permanente estado real',!!mp&&mp.reply.includes('ainda NÃO ligada')&&mp.reply.includes('só no Render'));
confere('memoria ligada quando banco',comandoNucleoServidor('memoria permanente',{...est,bancoPermanente:true}).reply.includes('LIGADA'));
const ia=comandoNucleoServidor('minhas ias',est);
confere('minhas ias sem fingir vinculo',!!ia&&ia.reply.includes('Gemini')&&ia.reply.includes('NÃO tem ligação direta')&&ia.reply.includes('Manus foi desligado'));
const v=comandoNucleoServidor('qual tua versão?',est);
confere('versao servidor real',!!v&&v.reply.includes('v251')&&v.reply.includes('não recarrego'));
confere('pergunta normal nao sequestra',comandoNucleoServidor('qual a capital do Japão',est)===null);
confere('instalar com objeto nao sequestra',comandoNucleoServidor('instalar jarves no computador da loja',est)===null);
confere('nucleo anterior intacto',comandoNucleoServidor('ajuda',est)?.tipo==='ajuda'&&comandoNucleoServidor('qual o próximo passo?',est)?.tipo==='proximo-passo');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarves-v251-'));const porta=18754;
const filho=spawn('node',['index.js'],{cwd:raiz,env:{...process.env,PORT:String(porta),GEMINI_API_KEY:'teste',GROQ_API_KEY:'',JARVES_MEMORY_FILE:path.join(dir,'mem.json'),JARVES_DB_URL:'',JARVES_DB_TOKEN:'',GOOGLE_CLIENT_ID:'',GOOGLE_CLIENT_SECRET:''},stdio:['ignore','pipe','pipe']});
try{
  let health=null;
  for(let k=0;k<40&&!health;k++){try{const r=await fetch('http://127.0.0.1:'+porta+'/health');if(r.ok)health=await r.json();}catch(e){}if(!health)await new Promise(r=>setTimeout(r,500));}
  confere('health v251',!!health&&health.versao==='v251',health&&health.versao);
  for(const m of ['instalar jarves','assistente padrão','conectar casa tudo','memória permanente','minhas ias','qual tua versão?']){
    const chat=await (await fetch('http://127.0.0.1:'+porta+'/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:m})})).json();
    confere('chat local: '+m,chat.provider==='local',String(chat.reply).slice(0,80));
  }
  const pagina=await (await fetch('http://127.0.0.1:'+porta+'/')).text();
  confere('pagina v251',pagina.includes('v251'));
  confere('pagina renderizada com guarda v251',pagina.includes('nucleo mora no servidor'));
  const scripts=[...pagina.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  let ok=true;try{scripts.forEach(s=>new Function(s));}catch(e){ok=false;console.log(e.message);}
  confere('script pagina sintaxe',ok);
  const iG=pagina.indexOf('nucleo mora no servidor'); const segG=pagina.slice(pagina.lastIndexOf('if(/',iG),iG); const mg=segG.match(/if\((\/\^[\s\S]*?\/)\.test\(_tnVig\)\)return null;/);
  confere('guarda renderizada casa instalar jarves',!!mg&&eval(mg[1]).test('instalar jarves'),mg&&mg[1].slice(-30));
}finally{filho.kill('SIGKILL');}
console.log(total+' testes, '+falhas+' falhas');
process.exit(falhas?1:0);

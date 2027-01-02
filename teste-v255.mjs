// v255: controle abrir no servidor com link real, sem fingir que abriu.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { comandoNucleoServidor } from './sistemas.js';
let falhas=0,total=0;
const confere=(n,ok,x='')=>{total++;console.log((ok?'ok   ':'FALHA')+' '+n+(x?' '+x:''));if(!ok)falhas++;};
const raiz=new URL('.',import.meta.url).pathname;
const fonte=fs.readFileSync(path.join(raiz,'index.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(raiz,'package.json'),'utf8'));
confere('versao v255',fonte.includes("const VERSAO_JARVES='v255'"));
confere('package 1.0.255',pkg.version==='1.0.255');
confere('um robo so intacto',fonte.includes('id="roboUnico"')&&!fonte.includes('id="roboVivo"'));
const est={versao:'v255',geminiAtivo:true,groqAtiva:false,bancoPermanente:false,googleConfigurado:false,googleConectado:false,apkVersao:'v227',autonomia:null};
const yt=comandoNucleoServidor('abrir youtube',est);
confere('abrir youtube link real',yt.tipo==='abrir-controle'&&yt.reply.includes('https://youtube.com/@achadinhospracasa-081')&&yt.reply.includes('NÃO abro'));
confere('meu instagram',comandoNucleoServidor('meu instagram',est).reply.includes('https://instagram.com/malvado.1998'));
confere('minha loja',comandoNucleoServidor('abrir minha loja',est).reply.includes('magazineachadinhopralar'));
confere('abrir shopee',comandoNucleoServidor('abre a shopee',est).reply.includes('https://shopee.com.br'));
confere('mapa sem preposicao',comandoNucleoServidor('abrir mapa de Olinda',est).reply.includes('maps/search/olinda')&&!comandoNucleoServidor('abrir mapa de Olinda',est).reply.includes('de%20olinda'));
confere('rota destino',comandoNucleoServidor('rota para Olinda',est).reply.includes('maps/dir/?api=1&destination=olinda'));
confere('como chegar',comandoNucleoServidor('como chegar em Recife',est).reply.includes('destination=recife'));
confere('rota sem lugar pede',comandoNucleoServidor('rota',est).reply.includes('Me diz pra onde'));
confere('liga pra numero',comandoNucleoServidor('liga pra 81 99999-8888',est).reply.includes('tel:81999998888'));
confere('ligar tv nao sequestra',comandoNucleoServidor('ligar tv',est)===null);
confere('ligar numero',comandoNucleoServidor('ligar para 81 99999-8888',est).reply.includes('tel:81999998888'));
confere('ligar sem numero pede',comandoNucleoServidor('ligar',est).reply.includes('Me diz o número'));
confere('pergunta normal nao sequestra',comandoNucleoServidor('qual a capital do Japão',est)===null);
confere('generico nao sequestra',comandoNucleoServidor('como abrir uma loja online',est)===null);
confere('nucleo anterior intacto',comandoNucleoServidor('ajuda',est)?.tipo==='ajuda'&&comandoNucleoServidor('proximo passo',est)?.tipo==='proximo-passo');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarves-v255-'));const porta=18758;
const filho=spawn('node',['index.js'],{cwd:raiz,env:{...process.env,PORT:String(porta),GEMINI_API_KEY:'teste',GROQ_API_KEY:'',JARVES_MEMORY_FILE:path.join(dir,'mem.json'),JARVES_DB_URL:'',JARVES_DB_TOKEN:'',GOOGLE_CLIENT_ID:'',GOOGLE_CLIENT_SECRET:''},stdio:['ignore','pipe','pipe']});
try{
  let health=null;
  for(let k=0;k<40&&!health;k++){try{const r=await fetch('http://127.0.0.1:'+porta+'/health');if(r.ok)health=await r.json();}catch(e){}if(!health)await new Promise(r=>setTimeout(r,500));}
  confere('health v255',!!health&&health.versao==='v255',health&&health.versao);
  for(const m of ['abrir youtube','rota para Olinda','como chegar em Recife','abrir mapa de Olinda']){
    const chat=await (await fetch('http://127.0.0.1:'+porta+'/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({message:m})})).json();
    confere('chat local: '+m,chat.provider==='local',String(chat.reply).slice(0,80));
  }
  const pagina=await (await fetch('http://127.0.0.1:'+porta+'/')).text();
  confere('pagina v255',pagina.includes('v255'));
  confere('pagina rota/mapa novo',pagina.includes('maps/dir/?api=1&destination=')&&!pagina.includes("replace(/^(abrir )?mapa ?/i,''))"));
  const scripts=[...pagina.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  let ok=true;try{scripts.forEach(s=>new Function(s));}catch(e){ok=false;console.log(e.message);}
  confere('script pagina sintaxe',ok);
}finally{filho.kill('SIGKILL');}
console.log(total+' testes, '+falhas+' falhas');
process.exit(falhas?1:0);

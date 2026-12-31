// v241: Jarves completo — 6 sistemas com estado real, um robo so preservado.
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { inventarioSistemas } from './sistemas.js';
let falhas=0,total=0;
const confere=(n,ok,x='')=>{total++;console.log((ok?'ok   ':'FALHA')+' '+n+(x?' '+x:''));if(!ok)falhas++;};
const raiz=new URL('.',import.meta.url).pathname;
const fonte=fs.readFileSync(path.join(raiz,'index.js'),'utf8');
const pkg=JSON.parse(fs.readFileSync(path.join(raiz,'package.json'),'utf8'));
confere('versao v241',fonte.includes("const VERSAO_JARVES='v241'"));
confere('package 1.0.241',pkg.version==='1.0.241');
confere('um robo so v239 intacto',fonte.includes('id="roboUnico"')&&!fonte.includes('id="roboVivo"'));
confere('chat rola v240 junto',fonte.includes('v240 abre conversa e rola pro fim'));
confere('comando jarves completo',fonte.includes('comandoSistemas')&&fonte.includes("data-cmd=\"jarves completo\""));
const inv=inventarioSistemas({versao:'v241',geminiAtivo:true,groqAtiva:false,bancoPermanente:false,googleConfigurado:false,googleConectado:false,apkVersao:'v227'});
confere('6 sistemas',inv.sistemas.length===6,inv.sistemas.map(s=>s.id).join(','));
confere('core funcionando, groq honesto',inv.sistemas[0].estado==='funcionando'&&/falta chave/.test(inv.sistemas[0].detalhe));
confere('memoria parcial sem banco',inv.sistemas[1].estado==='parcial');
confere('controle aguardando sem google',inv.sistemas[4].estado==='aguardando');
confere('autonomia funcionando com aprovacao',inv.sistemas[5].estado==='funcionando'&&/aprova/.test(inv.regra));
confere('evolucao 5 etapas',inv.evolucao.length===5);
const inv2=inventarioSistemas({geminiAtivo:true,groqAtiva:true,bancoPermanente:true,googleConectado:true});
confere('tudo ligado muda estado',inv2.sistemas[1].estado==='funcionando'&&inv2.sistemas[4].estado==='parcial');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'jarves-v241-'));const porta=18741;
const filho=spawn('node',['index.js'],{cwd:raiz,env:{...process.env,PORT:String(porta),GEMINI_API_KEY:'teste',GROQ_API_KEY:'',JARVES_MEMORY_FILE:path.join(dir,'mem.json'),JARVES_DB_URL:'',JARVES_DB_TOKEN:''},stdio:['ignore','pipe','pipe']});
try{
  let health=null;
  for(let i=0;i<40&&!health;i++){try{const r=await fetch('http://127.0.0.1:'+porta+'/health');if(r.ok)health=await r.json();}catch(e){}if(!health)await new Promise(r=>setTimeout(r,500));}
  confere('health v241',!!health&&health.versao==='v241',health&&health.versao);
  const sis=await (await fetch('http://127.0.0.1:'+porta+'/sistemas')).json();
  confere('/sistemas 6 sistemas',sis.sistemas&&sis.sistemas.length===6);
  confere('/sistemas regra aprovacao',/aprova/.test(sis.regra||''));
  const pagina=await (await fetch('http://127.0.0.1:'+porta+'/')).text();
  confere('pagina atalho jarves completo',pagina.includes('data-cmd="jarves completo"'));
  confere('pagina um robo so',(pagina.match(/roboUnico/g)||[]).length>=1&&!pagina.includes('id="roboVivo"'));
  const scripts=[...pagina.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
  let ok=true;try{scripts.forEach(s=>new Function(s));}catch(e){ok=false;}
  confere('script pagina sintaxe',ok);
}finally{filho.kill('SIGKILL');}
console.log(total-falhas+'/'+total+' ok');process.exit(falhas?1:0);

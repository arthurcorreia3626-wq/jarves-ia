import 'dotenv/config';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { getMemory, addFact, addLog, summary } from './memory.js';
import { startScheduler } from './scheduler.js';
const app = express();
app.use(express.json({limit:'10mb'}));
app.use(express.static(new URL('./public', import.meta.url).pathname));
app.get('/manifest.json',(req,res)=>res.json({name:'Jarves — Minha IA',short_name:'Jarves',start_url:'/',display:'standalone',background_color:'#0b1220',theme_color:'#111827',icons:[{src:'/icon.svg',sizes:'any',type:'image/svg+xml',purpose:'any'}]}));
app.get('/icon.svg',(req,res)=>res.type('image/svg+xml').send('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#111827"/><text x="50" y="68" font-size="54" text-anchor="middle">J</text></svg>'));
app.get('/sw.js',(req,res)=>res.type('application/javascript').send("self.addEventListener('install',e=>self.skipWaiting());self.addEventListener('fetch',e=>{});"));
app.get('/', (req,res)=>res.type('html').send(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#111827"><title>Jarves — Minha IA</title><link rel="manifest" href="/manifest.json"><link rel="icon" href="/icon.svg"><style>*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;background:#0b1220;color:#f9fafb;height:100dvh;display:flex;flex-direction:column}header{padding:16px;background:#111827}header small{display:block;color:#9ca3af}#chat{flex:1;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:10px}.msg{max-width:88%;padding:12px 14px;border-radius:18px;line-height:1.45;white-space:pre-wrap}.eu{align-self:flex-end;background:#2563eb}.ia{align-self:flex-start;background:#1f2937}form{display:flex;gap:8px;padding:12px;background:#111827}input{flex:1;border:1px solid #374151;background:#0b1220;color:#fff;border-radius:999px;padding:14px;font-size:16px}button{border:0;border-radius:999px;padding:0 20px;background:#22c55e;font-weight:700}#install{display:none;margin:10px 16px 0;padding:12px;background:#14532d;color:#fff}</style></head><body><header><b>⚙️ Jarves — Minha IA</b><small>Gemini + voz + comandos + memória</small></header><button id="install">Instalar no celular</button><main id="chat"><div class="msg ia">Fala, Senhor Chefe. Sou tua IA. Manda tua pergunta.</div></main><form id="form"><input id="text" placeholder="Escreve aqui..." autocomplete="off"><button type="button" id="mic" title="Falar">🎤</button><button>Enviar</button></form><script>const chat=document.getElementById('chat'),form=document.getElementById('form'),text=document.getElementById('text');function add(t,c){const d=document.createElement('div');d.className='msg '+c;d.textContent=t;chat.appendChild(d);chat.scrollTop=chat.scrollHeight;return d}function falar(t){try{const u=new SpeechSynthesisUtterance(t);u.lang='pt-BR';speechSynthesis.speak(u)}catch(e){}}
async function comando(v){const t=v.toLowerCase();const apps={youtube:'https://youtube.com',instagram:'https://instagram.com',shopee:'https://shopee.com.br',whatsapp:'https://wa.me',kwai:'https://kwai.com',google:'https://google.com'};for(const k in apps){if(t.includes('abrir '+k)||t.includes('abre '+k)){window.open(apps[k],'_blank');return 'Abrindo '+k+', Senhor Chefe.'}}if(t.startsWith('pesquisar ')||t.startsWith('pesquisa ')){const q=encodeURIComponent(v.replace(/^pesquisa(r)? /i,''));window.open('https://www.google.com/search?q='+q,'_blank');return 'Pesquisando pra ti.'}if(t.startsWith('lembra que ')||t.startsWith('lembrar que ')){const f=v.replace(/^lembra(r)? que /i,'');await fetch('/memory/fact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({fact:f})});return 'Guardado na memória: '+f}if(t.includes('que horas'))return 'Agora são '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})+'.';if(t.includes('que dia'))return 'Hoje é '+new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'})+'.';return null}
form.onsubmit=async e=>{e.preventDefault();const v=text.value.trim();if(!v)return;text.value='';add(v,'eu');const w=add('Pensando...','ia');try{const c=await comando(v);if(c){w.textContent=c;falar(c);return}const r=await fetch('/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text:v})});const j=await r.json();w.textContent=j.reply||j.error||'Sem resposta.';falar(w.textContent)}catch(x){w.textContent='Não consegui ligar agora.'}};
document.getElementById('mic').onclick=()=>{const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR){add('Teu navegador não liberou microfone aqui. Escreve que eu respondo.','ia');return}const r=new SR();r.lang='pt-BR';r.onresult=e=>{text.value=e.results[0][0].transcript;form.requestSubmit()};r.start()};let p;addEventListener('beforeinstallprompt',e=>{e.preventDefault();p=e;document.getElementById('install').style.display='block'});document.getElementById('install').onclick=()=>p&&p.prompt();if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js');</script></body></html>`));
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
app.get('/health', (req,res)=>res.json({ok:true}));
app.get('/memory', (req,res)=>res.json(getMemory()));
app.post('/memory/fact', (req,res)=>{ const {fact}=req.body||{}; if(!fact) return res.status(400).json({error:'fact obrigatório'}); res.json(addFact(fact)); });
app.post('/chat', async (req,res)=>{
  try{
    const {text, imageBase64, mimeType} = req.body||{};
    const parts = [{text: `Contexto:\n${summary()}\n\nUsuário: ${text||''}`}];
    if(imageBase64) parts.push({inlineData:{data:imageBase64, mimeType:mimeType||'image/jpeg'}});
    const r = await ai.models.generateContent({ model:'gemini-3.5-flash-lite', contents:[{role:'user',parts}] });
    const reply = r.text;
    addLog(`chat: ${text||'[imagem]'} -> ${reply.slice(0,120)}`);
    res.json({reply});
  }catch(e){ res.status(500).json({error:e.message}); }
});
startScheduler();
app.listen(process.env.PORT||3000, ()=>console.log('Rodando na porta', process.env.PORT||3000));

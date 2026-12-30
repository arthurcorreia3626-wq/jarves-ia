# Central de conexões da Jarves — v229 (2026-12-30)

Ordem do Senhor Chefe: conectar a Jarves com todos os apps dele.
Regra: só rota oficial, senha/chave/documento nunca no chat, publicar/enviar
só com aprovação, dinheiro bloqueado. Estado ao vivo em `GET /conexoes` e no
comando **“conectar todos os apps”** (atalho 🔗 Conectar apps).

## Estado real conferido

| Grupo | Apps | Estado | Próximo passo |
|---|---|---|---|
| Inteligência/infra | Gemini, Render, GitHub | ✅ ativos | — |
| Inteligência/infra | Groq, memória permanente | 🛠️ preparados | Valores só no Render (`GROQ_API_KEY`, `JARVES_DB_URL`, `JARVES_DB_TOKEN`) |
| Google | Conta, Gmail, Agenda, Drive, YouTube | 🛠️ OAuth pronto, não configurado/conectado | Cliente OAuth no Google Cloud + `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` só no Render; depois confirmar em `/auth/google` |
| Aparelho/casa | APK Android, Mibo, Google Home | 📱/👉 aguardando | APK v227 + permissões + “testa celular”; câmeras no Mibo oficial; vincular no Google Home |
| Meta | Instagram, Facebook, Threads, WhatsApp | 🧭 rota oficial futura | App Meta, permissões mínimas e revisão quando exigida; WhatsApp só Business Platform |
| Renda com API | Mercado Livre, Shopee | 🧭 rota oficial futura | App OAuth do Mercado Livre; Shopee Open Platform com aprovação de parceiro |
| Renda sem integração | Magalu, Méliuz, Kiwify, 99Freelas, T&M, Kwai | ↗️ abrir/preparar | Sem fingir integração: preparar conteúdo/proposta e ele confirma na tela oficial |

Total inventariado: **24 apps/serviços**.

## Fila de ativação

1. Google OAuth (libera Gmail, Agenda, Drive e YouTube de uma vez).
2. Groq + banco permanente no Render.
3. APK/permissões no Galaxy A07.
4. Mibo → Google Home.
5. Meta/Mercado Livre/Shopee pelas rotas oficiais com app/revisão.

Nada disso foi declarado conectado sem confirmação do servidor ou da tela
oficial. Percentual honesto segue ~46/100: esta fatia organiza e prepara as
conexões; ela não fecha APK/voz/casa nem conecta conta sozinha.

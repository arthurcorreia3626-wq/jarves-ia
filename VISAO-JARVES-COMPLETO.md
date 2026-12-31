# Jarves completo — plano definitivo (31/12/2026)

Visão trazida pelo Senhor Chefe, aplicada sem fingir. Comando na Jarves:
**“jarves completo”** (atalho 🧠) mostra os 6 sistemas com estado real.
Rota: `GET /sistemas` (`sistemas.js`).

## Arquitetura (A07 4GB)
- Pesado na nuvem: Render (Node) + Gemini Lite/Flash; Groq grátis de reserva.
- Celular: página/PWA leve + APK (bolinha, assistente, ler tela, alarme).
- **Sem Termux/MacroDroid**: não precisa, pesaria no aparelho e duplicaria o APK.
- Um robô só (o do computador, colete), fundo vazio até pedir montar objeto 3D.
- Autonomia alta; dinheiro/compra/mensagem importante/ação sensível só com aprovação dele.

## 6 sistemas
| Sistema | Estado real | Próximo passo |
|---|---|---|
| Core | Gemini funcionando; Groq preparada | chave Groq só no Render |
| Memória | contínua + cópia no aparelho; banco parcial | JARVES_DB_URL/TOKEN só no Render |
| Voz | Antonio rápido no servidor | ele ouvir/confirmar no A07 |
| Visão | foto funcionando; tela via APK | instalar APK, “testa celular” |
| Controle | APK v227 baixável; Google aguardando | instalar APK; “conectar google” oficial |
| Autonomia | tarefas/rotinas/vigilância/estudo funcionando | manter (Render grátis dorme) |

## Evolução
1.0 Consciência ✅ · 2.0 Controle 🟡 (APK/Google) · 3.0 Inteligência 🟡 (tela via APK) ·
4.0 Autonomia ✅ · 5.0 Ecossistema ⏳ (Mibo/Google Home oficiais, computador depois)

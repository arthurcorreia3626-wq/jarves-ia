package com.jarves.ia;

import android.accessibilityservice.AccessibilityService;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

// Ler tela de outros apps: so funciona se o Senhor Chefe ligar a Jarves
// em Acessibilidade nas configuracoes do celular (permissao dele).
// Nao grava nada sozinho: so le quando ele toca "Ler tela" no app.
public class LerTelaService extends AccessibilityService {
    public static LerTelaService instancia;

    @Override protected void onServiceConnected() { instancia = this; }

    @Override public boolean onUnbind(android.content.Intent intent) {
        instancia = null;
        return super.onUnbind(intent);
    }

    @Override public void onAccessibilityEvent(AccessibilityEvent event) { }

    @Override public void onInterrupt() { }

    // Junta o texto visivel da janela ativa (texto + descricao), sem repetir.
    public String lerAgora() {
        AccessibilityNodeInfo raiz = getRootInActiveWindow();
        if (raiz == null) return "";
        StringBuilder sb = new StringBuilder();
        coletar(raiz, sb, 0);
        return sb.toString().trim();
    }

    private void coletar(AccessibilityNodeInfo no, StringBuilder sb, int nivel) {
        if (no == null || nivel > 40 || sb.length() > 6000) return;
        CharSequence t = no.getText();
        if (t == null || t.length() == 0) t = no.getContentDescription();
        if (t != null && t.length() > 0) {
            String s = t.toString().trim();
            if (s.length() > 0 && sb.indexOf(s) < 0) {
                if (sb.length() > 0) sb.append(" | ");
                sb.append(s);
            }
        }
        for (int i = 0; i < no.getChildCount(); i++) {
            coletar(no.getChild(i), sb, nivel + 1);
        }
    }
}

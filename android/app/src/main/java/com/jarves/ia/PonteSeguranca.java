package com.jarves.ia;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.webkit.JavascriptInterface;

// Ponte pagina -> Android (v101): modo seguranca da casa.
// A pagina manda a palavra-chave escolhida pelo Senhor Chefe e as acoes
// autorizadas (aparelhos JA permitidos na pagina). Quem escuta e o
// EscutaService (o mesmo da palavra "Jarves"), com notificacao visivel e
// botao Desligar. Nada de audio gravado/escondido nem enviado: so o texto
// reconhecido pelo Android e comparado localmente com a palavra-chave.
public class PonteSeguranca {
    private final Context ctx;

    public PonteSeguranca(Context ctx) { this.ctx = ctx.getApplicationContext(); }

    static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences("jarves-seguranca", Context.MODE_PRIVATE);
    }

    @JavascriptInterface
    public String ativar(String palavra, String acoesJson) {
        if (Build.VERSION.SDK_INT >= 23
                && ctx.checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                        != PackageManager.PERMISSION_GRANTED) {
            return "sem-permissao";
        }
        SharedPreferences.Editor e = prefs(ctx).edit();
        e.putBoolean("ativa", true);
        if (palavra != null && palavra.trim().length() >= 3)
            e.putString("palavra", palavra.trim());
        if (acoesJson != null) e.putString("acoes", acoesJson);
        e.apply();
        Intent i = new Intent(ctx, EscutaService.class);
        i.setAction(EscutaService.ACAO_SEGURANCA_LIGAR);
        try {
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i);
            else ctx.startService(i);
        } catch (Exception ex) {
            return "erro";
        }
        return "ok";
    }

    @JavascriptInterface
    public String desativar() {
        prefs(ctx).edit().putBoolean("ativa", false).putBoolean("protecao", false).apply();
        Intent i = new Intent(ctx, EscutaService.class);
        i.setAction(EscutaService.ACAO_SEGURANCA_DESLIGAR);
        try { ctx.startService(i); } catch (Exception ignored) { }
        return "ok";
    }

    @JavascriptInterface
    public String desproteger() {
        Intent i = new Intent(ctx, EscutaService.class);
        i.setAction(EscutaService.ACAO_DESPROTEGER);
        try { ctx.startService(i); } catch (Exception ignored) { }
        return "ok";
    }

    @JavascriptInterface
    public String definirPalavra(String palavra) {
        if (palavra == null || palavra.trim().length() < 3) return "curta";
        prefs(ctx).edit().putString("palavra", palavra.trim()).apply();
        Intent i = new Intent(ctx, EscutaService.class);
        i.setAction(EscutaService.ACAO_SEGURANCA_LIGAR);
        try { ctx.startService(i); } catch (Exception ignored) { }
        return "ok";
    }

    @JavascriptInterface
    public String definirAcoes(String acoesJson) {
        prefs(ctx).edit().putString("acoes", acoesJson == null ? "[]" : acoesJson).apply();
        return "ok";
    }

    @JavascriptInterface
    public String estado() {
        SharedPreferences p = prefs(ctx);
        return "ativa=" + (p.getBoolean("ativa", false) ? "sim" : "nao")
                + ";palavra=" + p.getString("palavra", "proteja o celeiro")
                + ";protecao=" + (p.getBoolean("protecao", false) ? "sim" : "nao")
                + ";ultimo=" + p.getLong("ultimo", 0L);
    }

    @JavascriptInterface
    public String historico() {
        return prefs(ctx).getString("historico", "");
    }
}

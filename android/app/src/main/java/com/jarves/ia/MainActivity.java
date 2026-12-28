package com.jarves.ia;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.Toast;

// Jarves Android: abre a Jarves do Render e liga os dois poderes que a
// pagina/PWA nao tem: bolinha sobre outros apps e escuta "Jarves" com o
// app fechado (servico em primeiro plano com microfone). Cada poder so
// liga com a permissao do Senhor Chefe, um passo por vez.
public class MainActivity extends Activity {
    private WebView web;
    private String comandoPendente;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout raiz = new LinearLayout(this);
        raiz.setOrientation(LinearLayout.VERTICAL);

        LinearLayout barra = new LinearLayout(this);
        barra.setOrientation(LinearLayout.HORIZONTAL);
        Button escuta = new Button(this);
        escuta.setText("👂 Escuta Jarves");
        escuta.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { ligarEscuta(); }
        });
        Button bolha = new Button(this);
        bolha.setText("🫧 Bolinha");
        bolha.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { ligarBolha(); }
        });
        Button tela = new Button(this);
        tela.setText("🖥️ Ler tela");
        tela.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { lerTela(); }
        });
        barra.addView(escuta, new LinearLayout.LayoutParams(0, -2, 1));
        barra.addView(bolha, new LinearLayout.LayoutParams(0, -2, 1));
        barra.addView(tela, new LinearLayout.LayoutParams(0, -2, 1));
        raiz.addView(barra);

        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.addJavascriptInterface(new PonteAlarme(this), "JarvesAndroid");
        web.addJavascriptInterface(new PonteCasa(this), "JarvesCasa");
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(final PermissionRequest req) {
                runOnUiThread(new Runnable() { public void run() { req.grant(req.getResources()); } });
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                if (comandoPendente != null) {
                    String cmd = comandoPendente.replace("\\", "\\\\").replace("'", "\\'")
                        .replace("\n", " ").replace("\r", " ");
                    comandoPendente = null;
                    view.evaluateJavascript(
                        "(function(){var t=document.getElementById('text');" +
                        "if(t){t.value='" + cmd + "';var f=document.getElementById('form');" +
                        "if(f)f.requestSubmit();}})()", null);
                }
            }
        });
        raiz.addView(web, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(raiz);

        if (getIntent() != null) comandoPendente = getIntent().getStringExtra("cmd");
        web.loadUrl("https://jarves-ia.onrender.com");

        if (Build.VERSION.SDK_INT >= 23) {
            String[] perms = Build.VERSION.SDK_INT >= 33
                ? new String[]{Manifest.permission.RECORD_AUDIO, Manifest.permission.POST_NOTIFICATIONS}
                : new String[]{Manifest.permission.RECORD_AUDIO};
            requestPermissions(perms, 1);
        }
    }

    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String cmd = intent.getStringExtra("cmd");
        if (cmd != null) {
            comandoPendente = cmd;
            web.reload();
        }
    }

    private void ligarEscuta() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, 1);
            Toast.makeText(this, "Permite o microfone e toca de novo, Senhor Chefe.", Toast.LENGTH_LONG).show();
            return;
        }
        Intent i = new Intent(this, EscutaService.class);
        if (Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
        Toast.makeText(this, "Escuta ligada: fala “Jarves” em qualquer tela.", Toast.LENGTH_LONG).show();
    }

    private void ligarBolha() {
        if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(this)) {
            Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:" + getPackageName()));
            startActivity(i);
            Toast.makeText(this, "Liga “permitir sobre outros apps” pra Jarves e volta.", Toast.LENGTH_LONG).show();
            return;
        }
        startService(new Intent(this, BolhaService.class));
        Toast.makeText(this, "Bolinha ligada: ela fica sobre os outros apps.", Toast.LENGTH_LONG).show();
    }

    private void lerTela() {
        if (LerTelaService.instancia == null) {
            startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
            Toast.makeText(this, "Liga a Jarves em Acessibilidade (apps instalados) e volta, Senhor Chefe.", Toast.LENGTH_LONG).show();
            return;
        }
        String texto = LerTelaService.instancia.lerAgora();
        if (texto == null || texto.length() == 0) {
            Toast.makeText(this, "Não achei texto nesta tela, Senhor Chefe.", Toast.LENGTH_LONG).show();
            return;
        }
        if (texto.length() > 3000) texto = texto.substring(0, 3000);
        comandoPendente = "Lê esta tela e me diz o que fazer, Senhor Chefe: " + texto;
        web.reload();
    }

    @Override public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
}

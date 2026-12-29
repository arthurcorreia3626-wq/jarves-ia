package com.jarves.ia;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.Context;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.widget.TextView;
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
    private PonteAudio ponteAudio;
    private String comandoPendente;
    // Reconexao (v97, sugestao do Manus revisada): detectar rede, tela offline
    // e backoff 1s->30s, max 6 tentativas, sem reload em loop.
    private TextView avisoRede;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private int tentativa = 0;
    private boolean paginaOk = false;
    private ConnectivityManager.NetworkCallback callbackRede;

    private boolean temInternet() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return false;
        Network n = cm.getActiveNetwork();
        if (n == null) return false;
        NetworkCapabilities c = cm.getNetworkCapabilities(n);
        return c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
    }

    private void mostrarAviso(String texto) {
        avisoRede.setText(texto);
        avisoRede.setVisibility(texto == null ? View.GONE : View.VISIBLE);
    }

    private void reconectarComAtraso() {
        if (tentativa >= 6) {
            mostrarAviso("⚠️ Sem ligação com a Jarves, Senhor Chefe. Confere a internet e toca aqui pra tentar de novo.");
            return;
        }
        long atraso = Math.min(30000L, 1000L * (1L << tentativa));
        tentativa++;
        mostrarAviso("📡 A Jarves está acordando o servidor… tentativa " + tentativa + " de 6.");
        handler.postDelayed(new Runnable() {
            public void run() {
                if (temInternet()) web.reload(); else reconectarComAtraso();
            }
        }, atraso);
    }

    private void observarRede() {
        final ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) return;
        NetworkRequest req = new NetworkRequest.Builder()
            .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET).build();
        callbackRede = new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(Network n) {
                runOnUiThread(new Runnable() { public void run() {
                    web.getSettings().setCacheMode(WebSettings.LOAD_DEFAULT);
                    if (!paginaOk) reconectarComAtraso();
                }});
            }
            @Override public void onLost(Network n) {
                runOnUiThread(new Runnable() { public void run() {
                    web.getSettings().setCacheMode(WebSettings.LOAD_CACHE_ELSE_NETWORK);
                    mostrarAviso("📴 Sem internet, Senhor Chefe. A conversa guardada continua aqui; mando quando voltar.");
                }});
            }
        };
        cm.registerNetworkCallback(req, callbackRede);
    }

    @Override protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm != null && callbackRede != null) {
            try { cm.unregisterNetworkCallback(callbackRede); } catch (Exception e) {}
        }
        super.onDestroy();
    }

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
        avisoRede = new TextView(this);
        avisoRede.setTextColor(Color.WHITE);
        avisoRede.setBackgroundColor(Color.rgb(22, 78, 99));
        avisoRede.setPadding(24, 16, 24, 16);
        avisoRede.setVisibility(View.GONE);
        avisoRede.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { tentativa = 0; reconectarComAtraso(); }
        });
        raiz.addView(avisoRede);

        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        // v98: WebView fechado — sem acesso a arquivo local, sem conteudo misto
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.getSettings().setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.getSettings().setCacheMode(temInternet()
            ? WebSettings.LOAD_DEFAULT : WebSettings.LOAD_CACHE_ELSE_NETWORK);
        web.addJavascriptInterface(new PonteAlarme(this), "JarvesAndroid");
        web.addJavascriptInterface(new PonteCasa(this), "JarvesCasa");
        web.addJavascriptInterface(new PonteSeguranca(this), "JarvesSeguranca");
        web.addJavascriptInterface(new PonteDiagnostico(this), "JarvesDiagnostico");
        ponteAudio = new PonteAudio(this, this, web);
        web.addJavascriptInterface(ponteAudio, "JarvesAudio");
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(final PermissionRequest req) {
                // v98: microfone/camera so pra origem da Jarves, nunca pra outro site
                final String origem = req.getOrigin() == null ? "" : req.getOrigin().toString();
                runOnUiThread(new Runnable() { public void run() {
                    if (origem.startsWith("https://jarves-ia.onrender.com")) req.grant(req.getResources());
                    else req.deny();
                } });
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                // v98: pontes Android so valem dentro da Jarves; link de fora abre no navegador
                String url = req.getUrl() == null ? "" : req.getUrl().toString();
                if (url.startsWith("https://jarves-ia.onrender.com")) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url))); } catch (Exception e) {}
                return true;
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) { paginaOk = false; reconectarComAtraso(); }
            }
            @Override public void onReceivedHttpError(WebView view, WebResourceRequest req, WebResourceResponse resp) {
                if (req.isForMainFrame() && resp.getStatusCode() >= 500) { paginaOk = false; reconectarComAtraso(); }
            }
            @Override public void onPageFinished(WebView view, String url) {
                paginaOk = true; tentativa = 0; mostrarAviso(null);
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
        observarRede();
        AvisoTarefasReceiver.agendar(this);
        if (!temInternet()) mostrarAviso("📴 Sem internet, Senhor Chefe. Abro o guardado e reconecto quando voltar.");
        web.loadUrl("https://jarves-ia.onrender.com/?app=v173&t=" + System.currentTimeMillis());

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

    @Override public void onRequestPermissionsResult(int codigo, String[] perms, int[] res) {
        super.onRequestPermissionsResult(codigo, perms, res);
        // v130: permitiu o microfone pelo botao Audio -> ja comeca a ouvir
        if (codigo == 7 && res.length > 0
                && res[0] == PackageManager.PERMISSION_GRANTED && ponteAudio != null) {
            ponteAudio.ouvirUmaVez();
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

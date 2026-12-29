package com.jarves.ia;

import android.app.Service;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Point;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.IBinder;
import android.provider.Settings;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

// Bolinha flutuante da Jarves sobre outros apps (permissao de sobreposicao
// do Senhor Chefe). Arrasta pra mover, toca pra abrir o PAINEL da Jarves
// por cima da tela atual, sem sair do app em que ele esta (v83), segura
// pra desligar a bolinha. No painel: conversar, "Ler tela" (le o texto da
// tela que estava atras, capturado antes do painel abrir), abrir o app
// inteiro e fechar voltando pra tela de antes.
public class BolhaService extends Service {
    private WindowManager wm;
    private TextView bolha;
    private WindowManager.LayoutParams params;
    private LinearLayout painel;
    private WebView webPainel;
    private String comandoPendente;
    private String telaCapturada = "";

    @Override public void onCreate() {
        super.onCreate();
        wm = (WindowManager) getSystemService(WINDOW_SERVICE);
        bolha = new TextView(this);
        bolha.setText("⚙️");
        bolha.setTextSize(26);
        bolha.setGravity(Gravity.CENTER);
        GradientDrawable fundo = new GradientDrawable();
        fundo.setShape(GradientDrawable.OVAL);
        fundo.setColor(Color.rgb(37, 99, 235));
        fundo.setStroke(4, Color.rgb(56, 189, 248));
        bolha.setBackground(fundo);
        params = new WindowManager.LayoutParams(
                150, 150, tipoJanela(),
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                PixelFormat.TRANSLUCENT);
        params.gravity = Gravity.TOP | Gravity.START;
        params.x = 40;
        params.y = 400;
        bolha.setOnTouchListener(new View.OnTouchListener() {
            private int iniX, iniY;
            private float toqueX, toqueY;
            private long iniTempo;
            public boolean onTouch(View v, MotionEvent e) {
                switch (e.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        iniX = params.x; iniY = params.y;
                        toqueX = e.getRawX(); toqueY = e.getRawY();
                        iniTempo = System.currentTimeMillis();
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        params.x = iniX + (int) (e.getRawX() - toqueX);
                        params.y = iniY + (int) (e.getRawY() - toqueY);
                        wm.updateViewLayout(bolha, params);
                        return true;
                    case MotionEvent.ACTION_UP:
                        long dur = System.currentTimeMillis() - iniTempo;
                        float dx = Math.abs(e.getRawX() - toqueX);
                        float dy = Math.abs(e.getRawY() - toqueY);
                        if (dx < 20 && dy < 20) {
                            if (dur > 700) stopSelf();
                            else if (painel != null) fecharPainel();
                            else abrirPainel(null);
                        }
                        return true;
                }
                return false;
            }
        });
        wm.addView(bolha, params);
    }

    // A escuta "Jarves" chama aqui com o comando falado: abre o painel por
    // cima da tela atual e executa, sem trocar de app.
    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && intent.hasExtra("cmd")) {
            abrirPainel(intent.getStringExtra("cmd"));
        }
        return START_STICKY;
    }

    private int tipoJanela() {
        return Build.VERSION.SDK_INT >= 26
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
    }

    private void capturarTela() {
        telaCapturada = "";
        try {
            if (LerTelaService.instancia != null) {
                String t = LerTelaService.instancia.lerAgora();
                if (t != null) telaCapturada = t.length() > 3000 ? t.substring(0, 3000) : t;
            }
        } catch (Exception ignored) { }
    }

    private void abrirPainel(String cmd) {
        if (painel == null) {
            capturarTela();
            painel = new LinearLayout(this);
            painel.setOrientation(LinearLayout.VERTICAL);
            GradientDrawable fundo = new GradientDrawable();
            fundo.setColor(Color.rgb(2, 6, 23));
            fundo.setCornerRadius(36f);
            fundo.setStroke(4, Color.rgb(56, 189, 248));
            painel.setBackground(fundo);
            painel.setPadding(14, 14, 14, 14);
            LinearLayout barra = new LinearLayout(this);
            barra.setOrientation(LinearLayout.HORIZONTAL);
            barra.addView(botao("🖥️ Ler tela", new View.OnClickListener() {
                public void onClick(View v) { lerTelaDoPainel(); }
            }), new LinearLayout.LayoutParams(0, -2, 1));
            barra.addView(botao("⛶ App inteiro", new View.OnClickListener() {
                public void onClick(View v) {
                    fecharPainel();
                    Intent i = new Intent(BolhaService.this, MainActivity.class);
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                            | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                    startActivity(i);
                }
            }), new LinearLayout.LayoutParams(0, -2, 1));
            barra.addView(botao("✕ Fechar", new View.OnClickListener() {
                public void onClick(View v) { fecharPainel(); }
            }), new LinearLayout.LayoutParams(0, -2, 1));
            painel.addView(barra);
            webPainel = new WebView(this);
            webPainel.getSettings().setJavaScriptEnabled(true);
            webPainel.getSettings().setDomStorageEnabled(true);
            webPainel.getSettings().setMediaPlaybackRequiresUserGesture(false);
            // v152: painel fechado igual ao app principal + pontes que faltavam
            // (casa/Wi-Fi, seguranca e diagnostico so funcionavam no app inteiro)
            webPainel.getSettings().setAllowFileAccess(false);
            webPainel.getSettings().setAllowContentAccess(false);
            webPainel.getSettings().setMixedContentMode(
                    android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
            webPainel.addJavascriptInterface(new PonteAlarme(this), "JarvesAndroid");
            webPainel.addJavascriptInterface(new PonteCasa(this), "JarvesCasa");
            webPainel.addJavascriptInterface(new PonteSeguranca(this), "JarvesSeguranca");
            webPainel.addJavascriptInterface(new PonteDiagnostico(this), "JarvesDiagnostico");
            webPainel.addJavascriptInterface(new PonteAudio(this, null, webPainel), "JarvesAudio");
            webPainel.setWebChromeClient(new WebChromeClient() {
                @Override public void onPermissionRequest(final PermissionRequest req) {
                    // microfone/camera so pra origem da Jarves, nunca pra outro site
                    final String origem = req.getOrigin() == null ? "" : req.getOrigin().toString();
                    if (origem.startsWith("https://jarves-ia.onrender.com")) req.grant(req.getResources());
                    else req.deny();
                }
            });
            webPainel.setWebViewClient(new WebViewClient() {
                @Override public void onPageFinished(WebView view, String url) {
                    enviarComandoPendente();
                }
            });
            painel.addView(webPainel, new LinearLayout.LayoutParams(-1, 0, 1));
            Point tela = new Point();
            wm.getDefaultDisplay().getSize(tela);
            WindowManager.LayoutParams pp = new WindowManager.LayoutParams(
                    (int) (tela.x * 0.94), (int) (tela.y * 0.72), tipoJanela(),
                    WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                    PixelFormat.TRANSLUCENT);
            pp.gravity = Gravity.CENTER;
            pp.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE;
            wm.addView(painel, pp);
            webPainel.loadUrl("https://jarves-ia.onrender.com/?app=v152&painel=bolinha&t=" + System.currentTimeMillis());
        }
        if (cmd != null && cmd.trim().length() > 0) {
            comandoPendente = cmd.trim();
            enviarComandoPendente();
        }
    }

    private Button botao(String texto, View.OnClickListener clique) {
        Button b = new Button(this);
        b.setText(texto);
        b.setTextSize(13);
        b.setOnClickListener(clique);
        return b;
    }

    private void lerTelaDoPainel() {
        if (LerTelaService.instancia == null) {
            Toast.makeText(this,
                "Liga a Jarves em Acessibilidade (apps instalados) e volta, Senhor Chefe.",
                Toast.LENGTH_LONG).show();
            Intent i = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
            return;
        }
        if (telaCapturada == null || telaCapturada.length() == 0) capturarTela();
        if (telaCapturada == null || telaCapturada.length() == 0) {
            Toast.makeText(this, "Não achei texto na tela de trás, Senhor Chefe.",
                    Toast.LENGTH_LONG).show();
            return;
        }
        comandoPendente = "Lê esta tela e me diz o que fazer, Senhor Chefe: " + telaCapturada;
        enviarComandoPendente();
    }

    private void enviarComandoPendente() {
        if (comandoPendente == null || webPainel == null) return;
        String cmd = comandoPendente.replace("\\", "\\\\").replace("'", "\\'")
                .replace("\n", " ").replace("\r", " ");
        comandoPendente = null;
        webPainel.evaluateJavascript(
            "(function(){var t=document.getElementById('text');" +
            "if(t){t.value='" + cmd + "';var f=document.getElementById('form');" +
            "if(f)f.requestSubmit();}})()", null);
    }

    private void fecharPainel() {
        if (painel != null) {
            if (webPainel != null) { webPainel.destroy(); webPainel = null; }
            wm.removeView(painel);
            painel = null;
        }
    }

    @Override public void onDestroy() {
        fecharPainel();
        if (bolha != null) { wm.removeView(bolha); bolha = null; }
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}

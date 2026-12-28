package com.jarves.ia;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

// Tela de emergencia (v101): abre quando a palavra-chave de seguranca e
// ouvida. Botao GRANDE "Ligar 190" abre o discador ja com 190 — quem toca
// pra ligar e o Senhor Chefe (sem ligacao automatica, pra falso disparo
// nao chamar a policia a toa).
public class EmergenciaActivity extends Activity {
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        }
        String palavra = getIntent() == null ? "" : getIntent().getStringExtra("palavra");
        long quando = getIntent() == null ? System.currentTimeMillis()
                : getIntent().getLongExtra("quando", System.currentTimeMillis());
        String hora = new SimpleDateFormat("HH:mm:ss", new Locale("pt", "BR"))
                .format(new Date(quando));

        LinearLayout raiz = new LinearLayout(this);
        raiz.setOrientation(LinearLayout.VERTICAL);
        raiz.setGravity(Gravity.CENTER);
        raiz.setBackgroundColor(Color.rgb(69, 10, 10));
        raiz.setPadding(48, 48, 48, 48);

        TextView titulo = new TextView(this);
        titulo.setText("🛡️ MODO SEGURANÇA ATIVO");
        titulo.setTextColor(Color.WHITE);
        titulo.setTextSize(30);
        titulo.setGravity(Gravity.CENTER);
        raiz.addView(titulo);

        TextView detalhe = new TextView(this);
        detalhe.setText("Ouvi a palavra-chave “" + (palavra == null ? "" : palavra)
                + "” às " + hora + ", Senhor Chefe.\n"
                + "Registrei o horário e fiz só as ações que tu autorizou.\n"
                + "Se precisar da polícia, toca no botão grande:");
        detalhe.setTextColor(Color.rgb(254, 202, 202));
        detalhe.setTextSize(17);
        detalhe.setGravity(Gravity.CENTER);
        detalhe.setPadding(0, 32, 0, 32);
        raiz.addView(detalhe);

        Button ligar = new Button(this);
        ligar.setText("📞 LIGAR 190");
        ligar.setTextSize(30);
        ligar.setTextColor(Color.WHITE);
        ligar.setBackgroundColor(Color.rgb(220, 38, 38));
        ligar.setPadding(24, 48, 24, 48);
        ligar.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                try {
                    startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:190")));
                } catch (Exception ignored) { }
            }
        });
        raiz.addView(ligar, new LinearLayout.LayoutParams(-1, -2));

        Button desproteger = new Button(this);
        desproteger.setText("Desligar proteção");
        desproteger.setTextSize(18);
        desproteger.setPadding(24, 32, 24, 32);
        desproteger.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) {
                Intent i = new Intent(EmergenciaActivity.this, EscutaService.class);
                i.setAction(EscutaService.ACAO_DESPROTEGER);
                try { startService(i); } catch (Exception ignored) { }
                finish();
            }
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = 40;
        raiz.addView(desproteger, lp);

        Button fechar = new Button(this);
        fechar.setText("Foi engano — fechar");
        fechar.setTextSize(16);
        fechar.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { finish(); }
        });
        LinearLayout.LayoutParams lp2 = new LinearLayout.LayoutParams(-1, -2);
        lp2.topMargin = 24;
        raiz.addView(fechar, lp2);

        setContentView(raiz);
    }
}

package com.jarves.ia;

import android.app.Service;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.IBinder;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.TextView;

// Bolinha flutuante da Jarves sobre outros apps (permissao de sobreposicao
// do Senhor Chefe). Arrasta pra mover, toca pra abrir a Jarves sem sair do
// que ele estava fazendo, segurar aperta pra desligar a bolinha.
public class BolhaService extends Service {
    private WindowManager wm;
    private TextView bolha;
    private WindowManager.LayoutParams params;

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

        int tipo = Build.VERSION.SDK_INT >= 26
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
        params = new WindowManager.LayoutParams(
                150, 150, tipo,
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
                            if (dur > 700) {
                                stopSelf();
                            } else {
                                Intent i = new Intent(BolhaService.this, MainActivity.class);
                                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                                        | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                                startActivity(i);
                            }
                        }
                        return true;
                }
                return false;
            }
        });
        wm.addView(bolha, params);
    }

    @Override public void onDestroy() {
        if (bolha != null) { wm.removeView(bolha); bolha = null; }
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}

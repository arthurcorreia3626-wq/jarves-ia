package com.jarves.ia;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;

// v173: aviso de tarefa pronta com o app fechado. A cada 15 min (alarme
// inexato, leve pra bateria do A07) o app pergunta /results no servidor e,
// se entrou resultado novo desde o ultimo aviso, mostra notificacao.
// Na primeira vez so guarda o ponto de partida, sem avisar resultado velho.
public class AvisoTarefasReceiver extends BroadcastReceiver {
    private static final String PREFS = "jarves-avisos";
    private static final String CHAVE_ULTIMO = "ultimoResultadoAt";

    public static void agendar(Context ctx) {
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent i = new Intent(ctx, AvisoTarefasReceiver.class);
            PendingIntent pi = PendingIntent.getBroadcast(ctx, 1730, i,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            am.setInexactRepeating(AlarmManager.ELAPSED_REALTIME_WAKEUP,
                SystemClock.elapsedRealtime() + AlarmManager.INTERVAL_FIFTEEN_MINUTES,
                AlarmManager.INTERVAL_FIFTEEN_MINUTES, pi);
        } catch (Exception e) {}
    }

    @Override public void onReceive(final Context ctx, Intent intent) {
        final PendingResult pendente = goAsync();
        new Thread(new Runnable() {
            public void run() {
                try { conferir(ctx); } catch (Exception e) {}
                pendente.finish();
            }
        }).start();
    }

    private void conferir(Context ctx) throws Exception {
        HttpURLConnection c = (HttpURLConnection)
            new URL("https://jarves-ia.onrender.com/results").openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(20000);
        if (c.getResponseCode() != 200) return;
        BufferedReader br = new BufferedReader(new InputStreamReader(c.getInputStream(), "UTF-8"));
        StringBuilder sb = new StringBuilder();
        String linha;
        while ((linha = br.readLine()) != null) sb.append(linha);
        br.close();
        JSONArray resultados = new JSONObject(sb.toString()).optJSONArray("results");
        if (resultados == null || resultados.length() == 0) return;

        SharedPreferences prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String ultimo = prefs.getString(CHAVE_ULTIMO, null);
        String maisNovo = ultimo;
        List<String> novos = new ArrayList<String>();
        java.util.HashSet<String> vistos = new java.util.HashSet<String>();
        for (int k = 0; k < resultados.length(); k++) {
            JSONObject r = resultados.optJSONObject(k);
            if (r == null) continue;
            String at = r.optString("at", "");
            if (at.length() == 0) continue;
            if (maisNovo == null || at.compareTo(maisNovo) > 0) maisNovo = at;
            if (ultimo != null && at.compareTo(ultimo) > 0) {
                String item = r.optString("item", "tarefa");
                String chave = at + "|" + item;
                if (!vistos.contains(chave)) { vistos.add(chave); novos.add(item); }
            }
        }
        if (maisNovo != null && !maisNovo.equals(ultimo)) {
            prefs.edit().putString(CHAVE_ULTIMO, maisNovo).apply();
        }
        if (ultimo == null || novos.isEmpty()) return;
        // v176: UMA notificacao so (resumo), nunca uma por item/duplicado.
        String ultimoItem = novos.get(novos.size() - 1);
        String texto = novos.size() == 1 ? ultimoItem
            : novos.size() + " trabalhos prontos — ultimo: " + ultimoItem;
        avisar(ctx, texto, 1731);
    }

    private void avisar(Context ctx, String item, int id) {
        NotificationManager nm =
            (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel canal = new NotificationChannel(
                "tarefas", "Tarefas prontas", NotificationManager.IMPORTANCE_DEFAULT);
            nm.createNotificationChannel(canal);
        }
        Intent abrir = new Intent(ctx, MainActivity.class);
        abrir.putExtra("cmd", "resultados");
        abrir.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(ctx, id, abrir,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(ctx, "tarefas")
            : new Notification.Builder(ctx);
        Notification n = b
            .setSmallIcon(android.R.drawable.stat_notify_chat)
            .setContentTitle("⚙️ Jarves terminou uma tarefa")
            .setContentText(item)
            .setStyle(new Notification.BigTextStyle().bigText(
                item + "\nToca pra ver o resultado, Senhor Chefe."))
            .setContentIntent(pi)
            .setAutoCancel(true)
            .build();
        nm.notify(id, n);
    }
}

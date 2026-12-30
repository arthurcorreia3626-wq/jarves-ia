package com.jarves.ia;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.app.role.RoleManager;
import android.provider.Settings;
import android.webkit.JavascriptInterface;

import java.util.HashSet;
import java.util.Set;

// Ponte pagina -> Android (v84): alarme de verdade com o app FECHADO.
// A pagina chama JarvesAndroid.agendarAlarme(quandoMs, rotulo) e o Android
// guarda no AlarmManager (setAlarmClock, o mesmo relogio do despertador:
// toca na hora mesmo com o app fechado e sem permissao extra). Os alarmes
// ficam salvos e o BootReceiver reagenda se o celular reiniciar.
public class PonteAlarme {
    private final Context ctx;

    public PonteAlarme(Context ctx) { this.ctx = ctx.getApplicationContext(); }

    @JavascriptInterface
    public String agendarAlarme(String quandoMs, String rotulo) {
        try {
            long at = Long.parseLong(quandoMs);
            agendar(ctx, at, rotulo == null ? "" : rotulo);
            return "ok";
        } catch (Exception e) {
            return "erro";
        }
    }

    @JavascriptInterface
    public String cancelarAlarmes() {
        cancelarTodos(ctx);
        return "ok";
    }

    @JavascriptInterface
    public String versaoApp() {
        // v227: versao real do pacote instalado, nunca fixa no codigo
        // (antes retornava "v173" com o APK ja na v176 e o "testa celular"
        // comparava com um numero velho).
        try {
            PackageInfo info = ctx.getPackageManager()
                    .getPackageInfo(ctx.getPackageName(), 0);
            if (info.versionName != null) return info.versionName;
        } catch (Exception ignored) {}
        return "v227";
    }

    @JavascriptInterface
    public String ehAssistentePadrao() {
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                RoleManager rm = (RoleManager) ctx.getSystemService(Context.ROLE_SERVICE);
                return (rm != null && rm.isRoleHeld(RoleManager.ROLE_ASSISTANT)) ? "sim" : "nao";
            }
        } catch (Exception ignored) {}
        return "nao";
    }

    @JavascriptInterface
    public String abrirAssistentePadrao() {
        try {
            Intent i = null;
            if (Build.VERSION.SDK_INT >= 29) {
                RoleManager rm = (RoleManager) ctx.getSystemService(Context.ROLE_SERVICE);
                if (rm != null && rm.isRoleAvailable(RoleManager.ROLE_ASSISTANT)
                        && !rm.isRoleHeld(RoleManager.ROLE_ASSISTANT)) {
                    i = rm.createRequestRoleIntent(RoleManager.ROLE_ASSISTANT);
                }
            }
            if (i == null) i = new Intent(Settings.ACTION_VOICE_INPUT_SETTINGS);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(i);
            return "ok";
        } catch (Exception e) {
            return "erro";
        }
    }

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences("jarves-alarmes-nativos", Context.MODE_PRIVATE);
    }

    private static int codigo(long at, String rotulo) {
        return (int) (at / 1000) * 31 + (rotulo == null ? 0 : rotulo.hashCode());
    }

    private static PendingIntent pendente(Context ctx, long at, String rotulo) {
        Intent i = new Intent(ctx, AlarmeReceiver.class);
        i.putExtra("at", at);
        i.putExtra("rotulo", rotulo == null ? "" : rotulo);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(ctx, codigo(at, rotulo), i, flags);
    }

    public static void agendar(Context ctx, long at, String rotulo) {
        if (at <= System.currentTimeMillis()) return;
        if (rotulo == null) rotulo = "";
        Set<String> salvos = new HashSet<String>(
                prefs(ctx).getStringSet("alarmes", new HashSet<String>()));
        salvos.add(at + "\n" + rotulo);
        prefs(ctx).edit().putStringSet("alarmes", salvos).apply();
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Intent mostrar = new Intent(ctx, MainActivity.class);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        PendingIntent mostrarPi = PendingIntent.getActivity(ctx, 8401, mostrar, flags);
        am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, mostrarPi),
                pendente(ctx, at, rotulo));
    }

    public static void cancelarTodos(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        Set<String> salvos = prefs(ctx).getStringSet("alarmes", new HashSet<String>());
        for (String s : salvos) {
            try {
                int quebra = s.indexOf('\n');
                long at = Long.parseLong(s.substring(0, quebra));
                String rotulo = s.substring(quebra + 1);
                if (am != null) am.cancel(pendente(ctx, at, rotulo));
            } catch (Exception ignored) { }
        }
        prefs(ctx).edit().remove("alarmes").apply();
    }

    public static void esquecer(Context ctx, long at, String rotulo) {
        Set<String> salvos = new HashSet<String>(
                prefs(ctx).getStringSet("alarmes", new HashSet<String>()));
        salvos.remove(at + "\n" + (rotulo == null ? "" : rotulo));
        prefs(ctx).edit().putStringSet("alarmes", salvos).apply();
    }

    public static void reagendarTodos(Context ctx) {
        Set<String> salvos = new HashSet<String>(
                prefs(ctx).getStringSet("alarmes", new HashSet<String>()));
        long agora = System.currentTimeMillis();
        for (String s : salvos) {
            try {
                int quebra = s.indexOf('\n');
                long at = Long.parseLong(s.substring(0, quebra));
                String rotulo = s.substring(quebra + 1);
                if (at > agora) agendar(ctx, at, rotulo);
                else esquecer(ctx, at, rotulo);
            } catch (Exception ignored) { }
        }
    }
}

package com.semefueelcamion.juego;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Rect;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Display;
import android.view.DisplayCutout;
import android.view.Gravity;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * ¡Se me fue el camión! como app de Android: un WebView a pantalla completa que corre el juego desde dentro del APK
 * (sin internet). Lo que el navegador no trae se resuelve aquí: el botón ATRÁS, «Exportar partida» (Guardar como de
 * Android), «Importar partida» (selector de archivos), los avisos del juego (confirm), el gesto de ATRÁS desde el borde
 * mientras se juega, la pausa al salir de la app y el reinicio si Android cierra el proceso del navegador interno por
 * falta de memoria. El mando funciona con la API Gamepad del propio WebView.
 */
public final class MainActivity extends Activity {
    static final String INICIO = ServidorJuego.ORIGEN + Rutas.PAGINA_INICIO;
    static final String PUENTE = "CamionAndroid";
    /** main.js define CAMION_ANDROID_BACK solo cuando existe el puente; si aún no carga, la app se minimiza. */
    static final String JS_ATRAS =
        "(function(){try{return !!(window.CAMION_ANDROID_BACK&&window.CAMION_ANDROID_BACK());}catch(e){return false;}})()";
    static final int PIDE_ARCHIVO = 41;
    static final int GUARDA_ARCHIVO = 42;
    private static final int FONDO = 0xff101725;   // el color del juego: sin destello blanco al abrir
    /** Más ancho que la zona del gesto ATRÁS con la sensibilidad más alta: lo que sobra no afecta a nada. */
    static final int BORDE_DP = 48;

    private FrameLayout raiz;
    WebView web;                                     // visible en el paquete para las pruebas
    private ServidorJuego servidor;
    private ValueCallback<Uri[]> archivoPendiente;
    private String partidaPendiente;
    private boolean bordesProtegidos;

    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);              // las teclas de volumen mueven el del juego
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        raiz = new FrameLayout(this);
        raiz.setBackgroundColor(FONDO);
        raiz.setOnApplyWindowInsetsListener(this::margenSeguro);
        raiz.addOnLayoutChangeListener((v, l, t, r, b, l0, t0, r0, b0) -> {
            if (bordesProtegidos && (r - l != r0 - l0 || b - t != b0 - t0)) aplicarBordes();   // al girar
        });
        setContentView(raiz);
        pantallaCompleta();
        pantallaA60();
        servidor = new ServidorJuego(getAssets(), "www");
        try {
            crearWeb();
            web.loadUrl(INICIO);
        } catch (RuntimeException e) {
            // Sin «Android System WebView» (desactivado o a media actualización) no hay dónde correr el juego.
            raiz.removeAllViews();
            web = null;
            sinWebView();
        }
    }

    private void crearWeb() {
        WebView w = new WebView(this);
        w.setBackgroundColor(FONDO);
        w.setOverScrollMode(View.OVER_SCROLL_NEVER);
        w.setVerticalScrollBarEnabled(false);
        w.setHorizontalScrollBarEnabled(false);
        // Dejar el dedo sobre un botón táctil no debe abrir la selección de texto ni vibrar.
        w.setLongClickable(false);
        w.setOnLongClickListener(v -> true);
        w.setHapticFeedbackEnabled(false);
        w.setFocusable(true);
        w.setFocusableInTouchMode(true);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);                       // localStorage: la partida, las opciones y los logros
        s.setMediaPlaybackRequiresUserGesture(false);       // la música de cada mundo entra sin otro toque
        s.setTextZoom(100);                                 // el tamaño de letra del sistema no descuadra el HUD (el juego trae «texto grande»)
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setAllowFileAccess(false);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        w.addJavascriptInterface(new Puente(this), PUENTE);
        w.setWebViewClient(new Cliente());
        w.setWebChromeClient(new Cromo());
        if (Build.VERSION.SDK_INT >= 26) w.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true);
        raiz.addView(w, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        w.requestFocus();                                   // teclado y mando llegan al juego
        web = w;
    }

    private void sinWebView() {
        TextView t = new TextView(this);
        t.setText(R.string.sin_webview);
        t.setTextColor(Color.WHITE);
        t.setTextSize(18);
        t.setGravity(Gravity.CENTER);
        int p = Math.round(28 * getResources().getDisplayMetrics().density);
        t.setPadding(p, p, p, p);
        raiz.addView(t, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
    }

    /** Android cerró el proceso del navegador interno (memoria o fallo): WebView nuevo y el juego vuelve a cargar. */
    void reiniciarWeb() {
        WebView viejo = web;
        web = null;
        if (viejo != null) {
            raiz.removeView(viejo);
            viejo.destroy();
        }
        protegerBordes(false);      // la página vuelve al título
        crearWeb();
        web.loadUrl(INICIO);
    }

    /* ---------- Pantalla completa y zonas seguras ---------- */

    private void pantallaCompleta() {
        ocultarBarras(getWindow(), true);
    }

    /**
     * Barras del sistema ocultas; un deslizamiento desde el borde las muestra un momento. La ventana principal además
     * se dibuja detrás de ellas; un diálogo solo las mantiene ocultas (si no, aparecerían mientras está abierto).
     */
    @SuppressWarnings("deprecation")
    static void ocultarBarras(Window w, boolean principal) {
        View decor = w.getDecorView();
        if (Build.VERSION.SDK_INT >= 30) {
            if (principal) w.setDecorFitsSystemWindows(false);
            WindowInsetsController c = decor.getWindowInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            int f = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION;
            if (principal) f |= View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION;
            decor.setSystemUiVisibility(f);
        }
    }

    /**
     * El juego no se dibuja bajo la cámara frontal (notch) ni bajo barras que se queden visibles: ese borde queda del
     * color de fondo. Con las barras ocultas (pantalla completa) solo cuenta el recorte de la cámara. Las zonas quedan
     * consumidas aquí: el WebView no las recibe y el CSS del juego (env(safe-area-inset-*)) no las vuelve a sumar.
     */
    @SuppressWarnings("deprecation")
    private WindowInsets margenSeguro(View v, WindowInsets in) {
        int l, t, r, b;
        if (Build.VERSION.SDK_INT >= 30) {
            android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            l = i.left;
            t = i.top;
            r = i.right;
            b = i.bottom;
        } else {
            l = in.getSystemWindowInsetLeft();
            t = in.getSystemWindowInsetTop();
            r = in.getSystemWindowInsetRight();
            b = in.getSystemWindowInsetBottom();
            if (Build.VERSION.SDK_INT >= 28) {
                DisplayCutout c = in.getDisplayCutout();
                if (c != null) {
                    l = Math.max(l, c.getSafeInsetLeft());
                    t = Math.max(t, c.getSafeInsetTop());
                    r = Math.max(r, c.getSafeInsetRight());
                    b = Math.max(b, c.getSafeInsetBottom());
                }
            }
        }
        v.setPadding(l, t, r, b);
        if (Build.VERSION.SDK_INT >= 30) return WindowInsets.CONSUMED;
        WindowInsets sin = in.consumeSystemWindowInsets();
        return Build.VERSION.SDK_INT >= 28 ? sin.consumeDisplayCutout() : sin;
    }

    /* ---------- Gesto ATRÁS desde el borde (navegación por gestos, Android 10+) ---------- */

    /**
     * Mientras se juega, deslizar desde el borde izquierdo o derecho no es ATRÁS: los controles táctiles están pegados
     * a los bordes y un pulgar que entra desde fuera pausaría la partida. main.js avisa al empezar y al abrir un panel
     * (pausa, menú, resultados), donde el gesto vuelve a funcionar. Con las barras ocultas Android acepta excluir el
     * borde entero. El gesto de inicio (desde abajo) nunca se toca: siempre se puede salir de la app.
     */
    void protegerBordes(boolean si) {
        bordesProtegidos = si;
        aplicarBordes();
    }

    private void aplicarBordes() {
        if (Build.VERSION.SDK_INT < 29) return;
        List<Rect> zonas = new ArrayList<>(2);
        int w = raiz.getWidth(), h = raiz.getHeight();
        if (bordesProtegidos && w > 0 && h > 0) {
            int ancho = Math.min(w / 2, Math.round(BORDE_DP * getResources().getDisplayMetrics().density));
            zonas.add(new Rect(0, 0, ancho, h));
            zonas.add(new Rect(w - ancho, 0, w, h));
        }
        raiz.setSystemGestureExclusionRects(zonas);
    }

    /**
     * El juego va a 60 cuadros por segundo. En una pantalla de 90 o 120 Hz, dibujar más solo calienta el teléfono y deja menos
     * tiempo a cada cuadro (a 90 Hz ni siquiera cae parejo): se pide el refresco más cercano a 60 a la misma resolución. Si el
     * teléfono no hace caso, la página se salta los cuadros que sobran (js/app/lienzo.js).
     */
    @SuppressWarnings("deprecation")   // getDefaultDisplay: su reemplazo es de Android 11
    private void pantallaA60() {
        Display pantalla = getWindowManager().getDefaultDisplay();
        if (pantalla == null || pantalla.getMode() == null) return;
        Display.Mode hoy = pantalla.getMode();
        Display.Mode[] modos = pantalla.getSupportedModes();
        float[] hz = new float[modos.length];
        for (int i = 0; i < modos.length; i++) {
            boolean igual = modos[i].getPhysicalWidth() == hoy.getPhysicalWidth() && modos[i].getPhysicalHeight() == hoy.getPhysicalHeight();
            hz[i] = igual ? modos[i].getRefreshRate() : 0f;
        }
        float mejor = refrescoParaJugar(hz);
        if (mejor <= 0f) return;
        WindowManager.LayoutParams p = getWindow().getAttributes();
        p.preferredRefreshRate = mejor;
        getWindow().setAttributes(p);
    }

    /** El refresco más bajo que alcanza para 60 cuadros (algunos teléfonos reportan 59.94); 0 si no hay ninguno. */
    static float refrescoParaJugar(float[] hz) {
        float mejor = 0f;
        for (float h : hz) if (h >= 59f && (mejor == 0f || h < mejor)) mejor = h;
        return mejor;
    }

    /* ---------- Ciclo de vida: el juego se pausa solo al salir (visibilitychange) ---------- */

    @Override
    protected void onResume() {
        super.onResume();
        pantallaCompleta();
        if (web != null) {
            web.resumeTimers();
            web.onResume();
        }
    }

    @Override
    protected void onPause() {
        if (web != null) {
            web.onPause();          // la página pasa a «oculta»: main.js pausa la partida y suspende el audio
            web.pauseTimers();
        }
        super.onPause();
    }

    @Override
    public void onWindowFocusChanged(boolean foco) {
        super.onWindowFocusChanged(foco);
        if (foco) pantallaCompleta();
    }

    @Override
    public void onConfigurationChanged(Configuration nueva) {
        super.onConfigurationChanged(nueva);   // al girar no se recrea nada: el juego sigue donde iba
        pantallaCompleta();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            raiz.removeView(web);
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    /* ---------- Botón ATRÁS ---------- */

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        if (web == null) {
            super.onBackPressed();
            return;
        }
        web.evaluateJavascript(JS_ATRAS, this::alResponderAtras);
    }

    /** "true": el juego lo usó (cerró un panel, pausó…). Otro valor: estamos en el título o el menú y la app se minimiza. */
    void alResponderAtras(String valor) {
        if (!"true".equals(valor)) moveTaskToBack(true);
    }

    /* ---------- Exportar e importar la partida ---------- */

    /** Lo que el juego puede pedirle a Android (window.CamionAndroid en la página). */
    public static final class Puente {
        private final MainActivity app;

        Puente(MainActivity app) {
            this.app = app;
        }

        @JavascriptInterface
        public void guardarPartida(String nombre, String json) {
            app.runOnUiThread(() -> app.pedirDondeGuardar(nombre, json));
        }

        /** true al jugar (sin panel encima o en Puente Grande); false en menús, pausa y resultados. */
        @JavascriptInterface
        public void bordes(boolean jugando) {
            app.runOnUiThread(() -> app.protegerBordes(jugando));
        }
    }

    void pedirDondeGuardar(String nombre, String json) {
        if (json == null || json.isEmpty()) return;
        partidaPendiente = json;
        Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/json")
            .putExtra(Intent.EXTRA_TITLE, nombreSeguro(nombre));
        try {
            startActivityForResult(i, GUARDA_ARCHIVO);
        } catch (ActivityNotFoundException e) {
            partidaPendiente = null;
            aviso(R.string.guardar_no_disponible);
        }
    }

    static String nombreSeguro(String nombre) {
        String s = nombre == null ? "" : nombre.replaceAll("[^A-Za-z0-9._-]", "_");
        if (s.isEmpty() || s.length() > 90) s = "se-me-fue-el-camion-partida.json";
        if (!s.toLowerCase(Locale.ROOT).endsWith(".json")) s += ".json";
        return s;
    }

    boolean elegirArchivo(ValueCallback<Uri[]> cb) {
        if (archivoPendiente != null) archivoPendiente.onReceiveValue(null);
        archivoPendiente = cb;
        // Cualquier tipo: muchos administradores de archivos no reconocen .json como «application/json».
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
        try {
            startActivityForResult(i, PIDE_ARCHIVO);
        } catch (ActivityNotFoundException e) {
            archivoPendiente = null;
            cb.onReceiveValue(null);
        }
        return true;
    }

    @Override
    protected void onActivityResult(int pedido, int resultado, Intent datos) {
        if (pedido == PIDE_ARCHIVO) {
            ValueCallback<Uri[]> cb = archivoPendiente;
            archivoPendiente = null;
            if (cb != null) cb.onReceiveValue(archivosElegidos(resultado, datos));
            return;
        }
        if (pedido == GUARDA_ARCHIVO) {
            String json = partidaPendiente;
            partidaPendiente = null;
            Uri destino = datos == null ? null : datos.getData();
            if (resultado != RESULT_OK || destino == null || json == null) {
                aviso(R.string.guardar_cancelado);
                return;
            }
            try (OutputStream out = getContentResolver().openOutputStream(destino)) {
                if (out == null) throw new IOException("sin destino");
                out.write(json.getBytes(StandardCharsets.UTF_8));
                aviso(R.string.guardar_listo);
            } catch (IOException | RuntimeException e) {
                aviso(R.string.guardar_error);
            }
            return;
        }
        super.onActivityResult(pedido, resultado, datos);
    }

    /** Igual que FileChooserParams.parseResult, sin depender del proveedor de WebView (funciona también en las pruebas). */
    static Uri[] archivosElegidos(int resultado, Intent datos) {
        if (resultado != RESULT_OK || datos == null) return null;
        ClipData clip = datos.getClipData();
        if (clip != null && clip.getItemCount() > 0) {
            Uri[] out = new Uri[clip.getItemCount()];
            for (int i = 0; i < out.length; i++) out[i] = clip.getItemAt(i).getUri();
            return out;
        }
        return datos.getData() != null ? new Uri[] {datos.getData()} : null;
    }

    private void aviso(int texto) {
        Toast.makeText(this, texto, Toast.LENGTH_SHORT).show();
    }

    /* ---------- Avisos del juego (alert / confirm) ---------- */

    /**
     * «¿Reemplazar tu partida actual…?» y los demás confirm() del juego en un diálogo de la app: el que trae WebView
     * lleva por título «La página en https://appassets.androidplatform.net dice:». Responde una sola vez: Aceptar es
     * sí; Cancelar, ATRÁS o tocar fuera es no (la página espera la respuesta).
     */
    void dialogo(String mensaje, boolean conCancelar, Runnable si, Runnable no) {
        final boolean[] hecho = {false};
        Runnable aceptar = () -> { if (!hecho[0]) { hecho[0] = true; si.run(); } };
        Runnable cancelar = () -> { if (!hecho[0]) { hecho[0] = true; no.run(); } };
        if (isFinishing() || isDestroyed()) {
            cancelar.run();
            return;
        }
        AlertDialog.Builder b = new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
            .setMessage(mensaje)
            .setPositiveButton(android.R.string.ok, (d, w) -> aceptar.run())
            .setOnCancelListener(d -> cancelar.run())
            .setOnDismissListener(d -> cancelar.run());
        if (conCancelar) b.setNegativeButton(android.R.string.cancel, (d, w) -> cancelar.run());
        AlertDialog d = b.create();
        if (d.getWindow() != null) ocultarBarras(d.getWindow(), false);
        d.show();
    }

    /* ---------- Navegación ---------- */

    /** true si el enlace se abre fuera (navegador u otra app); false si es del juego y lo carga el WebView. */
    boolean abrirFuera(Uri u) {
        if (u == null) return false;
        String esquema = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
        if (esquema.equals("https") && ServidorJuego.HOST.equalsIgnoreCase(u.getHost())) return false;
        if (esquema.equals("about") || esquema.equals("data") || esquema.equals("blob") || esquema.equals("javascript")) return false;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException | SecurityException e) {
            // nada en el teléfono abre ese enlace
        }
        return true;
    }

    private final class Cliente extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            return servidor.atender(r.getUrl(), r.getRequestHeaders());
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return abrirFuera(r.getUrl());
        }

        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detalle) {
            if (v == web) reiniciarWeb();
            return true;            // la app sigue viva (sin esto Android la cerraría junto con el renderizador)
        }
    }

    private final class Cromo extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
            return elegirArchivo(cb);
        }

        @Override
        public boolean onJsAlert(WebView v, String url, String mensaje, JsResult r) {
            dialogo(mensaje, false, r::confirm, r::cancel);
            return true;
        }

        @Override
        public boolean onJsConfirm(WebView v, String url, String mensaje, JsResult r) {
            dialogo(mensaje, true, r::confirm, r::cancel);
            return true;
        }
    }
}

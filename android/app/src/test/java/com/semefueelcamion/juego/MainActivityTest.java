package com.semefueelcamion.juego;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNotSame;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.graphics.Insets;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Looper;
import android.text.TextUtils;
import android.view.Display;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.android.controller.ActivityController;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowActivity;
import org.robolectric.shadows.ShadowAlertDialog;
import org.robolectric.shadows.ShadowDisplayManager;
import org.robolectric.shadows.ShadowToast;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;

/**
 * La app sobre el framework real de Android (Robolectric): qué carga, cómo sirve los archivos del juego, enlaces,
 * guardar/importar partida, avisos del juego, botón y gesto ATRÁS, zonas seguras, pausa al salir y recuperación si se
 * cae el navegador interno.
 */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
public class MainActivityTest {
    private static final String ORIGEN = "https://appassets.androidplatform.net/";
    private static final File WWW = new File("src/main/assets/www");

    private ActivityController<MainActivity> control;
    private MainActivity app;

    @Before
    public void abrir() {
        assertTrue("Falta el juego en " + WWW.getAbsolutePath() + ": corre antes «python3 android/construir_apk.py --solo-preparar»",
            new File(WWW, "Se_Me_Fue_El_Camion.html").isFile());
        control = Robolectric.buildActivity(MainActivity.class).setup();
        app = control.get();
    }

    /* ---------- Arranque ---------- */

    @Test
    public void cargaElJuegoDesdeElOrigenInternoConSusAjustes() {
        assertNotNull(app.web);
        assertEquals(ORIGEN + "Se_Me_Fue_El_Camion.html", shadowOf(app.web).getLastLoadedUrl());
        WebSettings s = app.web.getSettings();
        assertTrue(s.getJavaScriptEnabled());
        assertTrue(s.getDomStorageEnabled());
        assertFalse(s.getMediaPlaybackRequiresUserGesture());
        assertEquals(100, s.getTextZoom());
        assertFalse(s.getAllowFileAccess());
        assertNotNull(shadowOf(app.web).getJavascriptInterface("CamionAndroid"));
    }

    @Test
    public void girarElTelefonoNoRecreaLaPantalla() throws Exception {
        ActivityInfo info = app.getPackageManager().getActivityInfo(new ComponentName(app, MainActivity.class), PackageManager.GET_META_DATA);
        int necesarios = ActivityInfo.CONFIG_ORIENTATION | ActivityInfo.CONFIG_SCREEN_SIZE | ActivityInfo.CONFIG_SMALLEST_SCREEN_SIZE
            | ActivityInfo.CONFIG_SCREEN_LAYOUT | ActivityInfo.CONFIG_UI_MODE | ActivityInfo.CONFIG_FONT_SCALE | ActivityInfo.CONFIG_KEYBOARD_HIDDEN;
        assertEquals(necesarios, info.configChanges & necesarios);
        assertEquals(ActivityInfo.SCREEN_ORIENTATION_FULL_USER, info.screenOrientation);
    }

    /** V116.4: el juego va a 60 cuadros; a 90 o 120 Hz solo se calienta y le queda menos tiempo a cada uno. */
    @Test
    public void laPantallaSePideA60() {
        assertEquals(60f, MainActivity.refrescoParaJugar(new float[] {120f, 60f, 90f}), 0.01f);
        assertEquals(59.94f, MainActivity.refrescoParaJugar(new float[] {119.88f, 59.94f}), 0.01f);
        assertEquals("sin 60 se queda la que haya", 90f, MainActivity.refrescoParaJugar(new float[] {0f, 90f, 120f}), 0.01f);
        assertEquals("menos de 60 no alcanza", 0f, MainActivity.refrescoParaJugar(new float[] {48f, 0f}), 0.01f);
        Display.Mode hoy = app.getWindowManager().getDefaultDisplay().getMode();
        int w = hoy.getPhysicalWidth(), h = hoy.getPhysicalHeight();
        assertEquals("en una pantalla de 120, 90 y 60", 60f, refrescoPedido(modo(11, w, h, 120f), modo(12, w, h, 90f), modo(13, w, h, 60f)), 0.01f);
        assertEquals("si 60 solo está a otra resolución, no se la cambia", 90f, refrescoPedido(modo(11, w, h, 120f), modo(12, w, h, 90f), modo(13, w / 2, h / 2, 60f)), 0.01f);
        assertEquals("sin lista de refrescos no pide nada", 0f, refrescoPedido(), 0.01f);
    }

    private static Display.Mode modo(int id, int w, int h, float hz) {
        return ShadowDisplayManager.ModeBuilder.modeBuilder(id).setWidth(w).setHeight(h).setRefreshRate(hz).build();
    }

    /** Abre la app en un teléfono con esos refrescos y devuelve el que pidió. */
    private static float refrescoPedido(Display.Mode... modos) {
        ShadowDisplayManager.setSupportedModes(Display.DEFAULT_DISPLAY, modos);
        return Robolectric.buildActivity(MainActivity.class).setup().get().getWindow().getAttributes().preferredRefreshRate;
    }

    @Test
    public void noPideInternet() throws Exception {
        String[] permisos = app.getPackageManager().getPackageInfo(app.getPackageName(), PackageManager.GET_PERMISSIONS).requestedPermissions;
        for (String p : permisos == null ? new String[0] : permisos) assertFalse(p, p.equals("android.permission.INTERNET"));
    }

    /* ---------- Servidor interno ---------- */

    @Test
    public void sirveCadaArchivoConSuTipoYSuContenidoExacto() throws Exception {
        comprobarArchivo("Se_Me_Fue_El_Camion.html", "text/html", "utf-8");
        comprobarArchivo("css/v64_epico.css", "text/css", "utf-8");
        comprobarArchivo("js/app/main.js", "text/javascript", "utf-8");
        comprobarArchivo("assets/fx/combat_hd.json", "application/json", "utf-8");
        comprobarArchivo("assets/scenes/generated/metro_linea3.webp", "image/webp", null);
        comprobarArchivo("icon-192.png", "image/png", null);
        // La consulta ?v= no cambia el archivo.
        WebResourceResponse r = pedir(ORIGEN + "js/app/ui.js?v=64.1.0", Collections.emptyMap());
        assertEquals(200, r.getStatusCode());
        assertArrayEquals(Files.readAllBytes(new File(WWW, "js/app/ui.js").toPath()), leer(r.getData()));
    }

    @Test
    public void laRaizEsElJuego() throws Exception {
        WebResourceResponse r = pedir(ORIGEN, Collections.emptyMap());
        assertEquals(200, r.getStatusCode());
        assertEquals("text/html", r.getMimeType());
        assertArrayEquals(Files.readAllBytes(new File(WWW, "Se_Me_Fue_El_Camion.html").toPath()), leer(r.getData()));
    }

    @Test
    public void elAudioSeSirvePorTramos() throws Exception {
        String mp3 = "assets/audio/cancion_fondo_v40.mp3";
        byte[] todo = Files.readAllBytes(new File(WWW, mp3).toPath());
        Map<String, String> h = new HashMap<>();
        h.put("range", "bytes=1000-1999");                 // minúsculas a propósito: las cabeceras no distinguen
        WebResourceResponse r = pedir(ORIGEN + mp3, h);
        assertEquals(206, r.getStatusCode());
        assertEquals("audio/mpeg", r.getMimeType());
        assertEquals("bytes 1000-1999/" + todo.length, r.getResponseHeaders().get("Content-Range"));
        assertEquals("1000", r.getResponseHeaders().get("Content-Length"));
        assertEquals("bytes", r.getResponseHeaders().get("Accept-Ranges"));
        byte[] tramo = leer(r.getData());
        byte[] esperado = new byte[1000];
        System.arraycopy(todo, 1000, esperado, 0, 1000);
        assertArrayEquals(esperado, tramo);

        h.put("range", "bytes=0-");
        r = pedir(ORIGEN + mp3, h);
        assertEquals(206, r.getStatusCode());
        assertArrayEquals(todo, leer(r.getData()));

        h.put("range", "bytes=" + todo.length + "-");
        r = pedir(ORIGEN + mp3, h);
        assertEquals(416, r.getStatusCode());
        assertEquals("bytes */" + todo.length, r.getResponseHeaders().get("Content-Range"));
    }

    @Test
    public void loQueNoExisteOIntentaSalirEs404YLoAjenoNoSeToca() {
        assertEquals(404, pedir(ORIGEN + "assets/no_existe.png", Collections.emptyMap()).getStatusCode());
        assertEquals(404, pedir(ORIGEN + "%2e%2e/%2e%2e/datos", Collections.emptyMap()).getStatusCode());
        assertEquals(404, pedir(ORIGEN + "sw.js", Collections.emptyMap()).getStatusCode());   // el service worker no viaja en el APK
        // Excluido del APK por no usarse (el juego pide la versión .webp).
        assertEquals(404, pedir(ORIGEN + "assets/scenes/generated/metro_linea3.png", Collections.emptyMap()).getStatusCode());
        assertNull(pedir("https://example.com/x.js", Collections.emptyMap()));
        assertNull(pedir("http://appassets.androidplatform.net/Se_Me_Fue_El_Camion.html", Collections.emptyMap()));
    }

    /* ---------- Enlaces ---------- */

    @Test
    public void loDelJuegoSeQuedaYLoDeFueraSeAbreFuera() {
        assertFalse(app.abrirFuera(Uri.parse(ORIGEN + "puente_grande_sobrevive.html?integrado=1")));
        assertFalse(app.abrirFuera(Uri.parse("about:blank")));
        assertFalse(app.abrirFuera(Uri.parse("blob:" + ORIGEN + "1234")));
        assertNull(shadowOf(app).getNextStartedActivity());
        assertTrue(app.abrirFuera(Uri.parse("https://example.com/")));
        Intent i = shadowOf(app).getNextStartedActivity();
        assertEquals(Intent.ACTION_VIEW, i.getAction());
        assertEquals("https://example.com/", i.getDataString());
    }

    /* ---------- Exportar / importar partida ---------- */

    @Test
    public void exportarPartidaAbreGuardarComoYEscribeElArchivo() throws Exception {
        String json = "{\n  \"juego\": \"Se me fue el camión\",\n  \"partida\": {\"missions\": {\"escuela\": 3}}\n}";
        Object puente = shadowOf(app.web).getJavascriptInterface("CamionAndroid");
        puente.getClass().getMethod("guardarPartida", String.class, String.class)
            .invoke(puente, "se-me-fue-el-camion-v64.1.0-partida.json", json);
        shadowOf(Looper.getMainLooper()).idle();
        ShadowActivity.IntentForResult pedido = shadowOf(app).getNextStartedActivityForResult();
        assertNotNull("no se abrió Guardar como", pedido);
        assertEquals(Intent.ACTION_CREATE_DOCUMENT, pedido.intent.getAction());
        assertEquals("application/json", pedido.intent.getType());
        assertEquals("se-me-fue-el-camion-v64.1.0-partida.json", pedido.intent.getStringExtra(Intent.EXTRA_TITLE));
        assertTrue(pedido.intent.hasCategory(Intent.CATEGORY_OPENABLE));

        Uri destino = Uri.parse("content://documentos/partida.json");
        ByteArrayOutputStream escrito = new ByteArrayOutputStream();
        shadowOf(app.getContentResolver()).registerOutputStream(destino, escrito);
        shadowOf(app).receiveResult(pedido.intent, Activity.RESULT_OK, new Intent().setData(destino));
        assertEquals(json, new String(escrito.toByteArray(), UTF_8));      // acentos intactos (UTF-8)
        assertEquals("Partida guardada", ShadowToast.getTextOfLatestToast());
    }

    @Test
    public void cancelarGuardarComoNoEscribeNada() throws Exception {
        Object puente = shadowOf(app.web).getJavascriptInterface("CamionAndroid");
        puente.getClass().getMethod("guardarPartida", String.class, String.class).invoke(puente, "x.json", "{}");
        shadowOf(Looper.getMainLooper()).idle();
        ShadowActivity.IntentForResult pedido = shadowOf(app).getNextStartedActivityForResult();
        shadowOf(app).receiveResult(pedido.intent, Activity.RESULT_CANCELED, null);
        assertEquals("No se guardó la partida", ShadowToast.getTextOfLatestToast());
    }

    @Test
    public void nombresDeArchivoSeguros() {
        assertEquals("se-me-fue-el-camion-v64.1.0-partida.json", MainActivity.nombreSeguro("se-me-fue-el-camion-v64.1.0-partida.json"));
        assertEquals("partida___.json", MainActivity.nombreSeguro("partida ñ!"));
        assertEquals("se-me-fue-el-camion-partida.json", MainActivity.nombreSeguro(null));
        assertFalse(MainActivity.nombreSeguro("../../x").contains("/"));
    }

    @Test
    public void importarPartidaUsaElSelectorDeArchivosDeAndroid() {
        final Uri[][] recibido = {null};
        final int[] llamadas = {0};
        WebChromeClient cromo = shadowOf(app.web).getWebChromeClient();
        assertTrue(cromo.onShowFileChooser(app.web, v -> { llamadas[0]++; recibido[0] = v; }, null));
        ShadowActivity.IntentForResult pedido = shadowOf(app).getNextStartedActivityForResult();
        assertEquals(Intent.ACTION_GET_CONTENT, pedido.intent.getAction());
        assertEquals("*/*", pedido.intent.getType());
        Uri elegido = Uri.parse("content://descargas/se-me-fue-el-camion-partida.json");
        shadowOf(app).receiveResult(pedido.intent, Activity.RESULT_OK, new Intent().setData(elegido));
        assertEquals(1, llamadas[0]);
        assertArrayEquals(new Uri[] {elegido}, recibido[0]);

        // Cancelar también responde (si no, el botón de importar quedaría muerto).
        assertTrue(cromo.onShowFileChooser(app.web, v -> { llamadas[0]++; recibido[0] = v; }, null));
        pedido = shadowOf(app).getNextStartedActivityForResult();
        shadowOf(app).receiveResult(pedido.intent, Activity.RESULT_CANCELED, null);
        assertEquals(2, llamadas[0]);
        assertNull(recibido[0]);
    }

    /* ---------- Avisos del juego ---------- */

    @Test
    public void losAvisosDelJuegoSalenEnUnDialogoDeLaAppSinLaDireccionInterna() throws Exception {
        WebChromeClient cromo = shadowOf(app.web).getWebChromeClient();
        // confirm() + Aceptar → true
        Object[] res = {null, 0};
        assertTrue(cromo.onJsConfirm(app.web, ORIGEN + "Se_Me_Fue_El_Camion.html", "¿Reemplazar tu partida actual?", jsResult(res)));
        AlertDialog d = ShadowAlertDialog.getLatestAlertDialog();
        assertNotNull(d);
        assertTrue(d.isShowing());
        assertEquals("¿Reemplazar tu partida actual?", shadowOf(d).getMessage().toString());
        assertTrue("sin «La página en https://… dice:»", TextUtils.isEmpty(shadowOf(d).getTitle()));
        assertEquals(View.VISIBLE, d.getButton(AlertDialog.BUTTON_NEGATIVE).getVisibility());
        d.getButton(AlertDialog.BUTTON_POSITIVE).performClick();
        shadowOf(Looper.getMainLooper()).idle();
        assertFalse(d.isShowing());
        assertEquals(Boolean.TRUE, res[0]);
        assertEquals(1, res[1]);                                   // una sola respuesta

        // confirm() + Cancelar → false. (Robolectric cambia JsResult.cancel() por una marca: se mira esa marca.)
        Object[] no = {null, 0};
        JsResult rNo = jsResult(no);
        cromo.onJsConfirm(app.web, ORIGEN, "¿Volver a las misiones?", rNo);
        d = ShadowAlertDialog.getLatestAlertDialog();
        d.getButton(AlertDialog.BUTTON_NEGATIVE).performClick();
        shadowOf(Looper.getMainLooper()).idle();
        assertFalse(d.isShowing());
        assertTrue(shadowOf(rNo).wasCancelled());
        assertEquals("no se respondió también «sí»", 0, no[1]);

        // confirm() + ATRÁS (el diálogo se cancela) → false: la página no queda esperando
        Object[] atras = {null, 0};
        JsResult rAtras = jsResult(atras);
        cromo.onJsConfirm(app.web, ORIGEN, "¿Borrar récords?", rAtras);
        d = ShadowAlertDialog.getLatestAlertDialog();
        d.cancel();
        shadowOf(Looper.getMainLooper()).idle();
        assertTrue(shadowOf(rAtras).wasCancelled());
        assertEquals(0, atras[1]);

        // alert(): solo Aceptar
        Object[] aviso = {null, 0};
        assertTrue(cromo.onJsAlert(app.web, ORIGEN, "Listo", jsResult(aviso)));
        d = ShadowAlertDialog.getLatestAlertDialog();
        assertTrue(d.getButton(AlertDialog.BUTTON_NEGATIVE) == null || d.getButton(AlertDialog.BUTTON_NEGATIVE).getVisibility() != View.VISIBLE);
        d.getButton(AlertDialog.BUTTON_POSITIVE).performClick();
        shadowOf(Looper.getMainLooper()).idle();
        assertEquals(1, aviso[1]);
    }

    /* ---------- Zonas seguras y gesto ATRÁS desde el borde ---------- */

    @Test
    public void elJuegoNoQuedaBajoLaCamaraYLaZonaSeguraNoSeSumaDosVeces() {
        View raiz = (View) app.web.getParent();
        WindowInsets in = new WindowInsets.Builder()
            .setInsets(WindowInsets.Type.displayCutout(), Insets.of(0, 90, 0, 0))
            .setInsets(WindowInsets.Type.systemBars(), Insets.of(0, 0, 0, 0))
            .build();
        WindowInsets fuera = raiz.dispatchApplyWindowInsets(in);
        assertEquals(90, raiz.getPaddingTop());
        assertEquals(0, raiz.getPaddingLeft());
        assertEquals(0, raiz.getPaddingBottom());
        assertTrue("el WebView no recibe otra vez el recorte", fuera.isConsumed());
    }

    @Test
    public void alJugarDeslizarDesdeElBordeNoEsAtras() throws Exception {
        View raiz = (View) app.web.getParent();
        raiz.layout(0, 0, 2400, 1080);
        Object puente = shadowOf(app.web).getJavascriptInterface("CamionAndroid");
        Method bordes = puente.getClass().getMethod("bordes", boolean.class);
        assertNotNull("el juego no podría llamarlo", bordes.getAnnotation(JavascriptInterface.class));
        int ancho = Math.round(MainActivity.BORDE_DP * app.getResources().getDisplayMetrics().density);

        bordes.invoke(puente, true);
        shadowOf(Looper.getMainLooper()).idle();
        assertEquals(Arrays.asList(new Rect(0, 0, ancho, 1080), new Rect(2400 - ancho, 0, 2400, 1080)), raiz.getSystemGestureExclusionRects());

        raiz.layout(0, 0, 1080, 2400);                          // al girar el teléfono
        assertEquals(Arrays.asList(new Rect(0, 0, ancho, 2400), new Rect(1080 - ancho, 0, 1080, 2400)), raiz.getSystemGestureExclusionRects());

        bordes.invoke(puente, false);                           // menú, pausa o resultados: el gesto vuelve
        shadowOf(Looper.getMainLooper()).idle();
        assertTrue(raiz.getSystemGestureExclusionRects().isEmpty());
        raiz.layout(0, 0, 2400, 1080);
        assertTrue(raiz.getSystemGestureExclusionRects().isEmpty());
    }

    /* ---------- ATRÁS, ciclo de vida y caída del navegador interno ---------- */

    @Test
    public void atrasLePreguntaAlJuego() {
        app.onBackPressed();
        assertEquals(MainActivity.JS_ATRAS, shadowOf(app.web).getLastEvaluatedJavascript());
        app.alResponderAtras("true");                       // el juego lo usó: la app sigue al frente
        assertFalse(app.isFinishing());
    }

    @Test
    public void alSalirDeLaAppSePausaYAlVolverSigue() {
        WebView w = app.web;
        control.pause();
        assertTrue(shadowOf(w).wasOnPauseCalled());
        control.resume();
        assertTrue(shadowOf(w).wasOnResumeCalled());
    }

    @Test
    public void siAndroidCierraElNavegadorInternoLaAppLoRecrea() {
        View raiz = (View) app.web.getParent();
        raiz.layout(0, 0, 2400, 1080);
        app.protegerBordes(true);
        assertEquals(2, raiz.getSystemGestureExclusionRects().size());
        WebView viejo = app.web;
        WebViewClient cliente = shadowOf(viejo).getWebViewClient();
        boolean manejado = cliente.onRenderProcessGone(viejo, new RenderProcessGoneDetail() {
            @Override public boolean didCrash() { return false; }
            @Override public int rendererPriorityAtExit() { return WebView.RENDERER_PRIORITY_BOUND; }
        });
        assertTrue(manejado);
        assertNotSame(viejo, app.web);
        assertTrue(shadowOf(viejo).wasDestroyCalled());
        assertEquals(ORIGEN + "Se_Me_Fue_El_Camion.html", shadowOf(app.web).getLastLoadedUrl());
        assertNotNull(shadowOf(app.web).getJavascriptInterface("CamionAndroid"));
        assertTrue("el juego vuelve al título: el gesto ATRÁS funciona otra vez", raiz.getSystemGestureExclusionRects().isEmpty());
    }

    @Test
    public void alCerrarSeLiberaElWebView() {
        WebView w = app.web;
        control.pause().stop().destroy();
        assertTrue(shadowOf(w).wasDestroyCalled());
    }

    /* ---------- utilidades ---------- */

    private WebResourceResponse pedir(String url, Map<String, String> cabeceras) {
        WebViewClient cliente = shadowOf(app.web).getWebViewClient();
        return cliente.shouldInterceptRequest(app.web, new Peticion(Uri.parse(url), cabeceras));
    }

    private void comprobarArchivo(String rel, String mime, String codificacion) throws IOException {
        WebResourceResponse r = pedir(ORIGEN + rel, Collections.emptyMap());
        assertNotNull(rel, r);
        assertEquals(rel, 200, r.getStatusCode());
        assertEquals(rel, mime, r.getMimeType());
        assertEquals(rel, codificacion, r.getEncoding());
        assertEquals("*", r.getResponseHeaders().get("Access-Control-Allow-Origin"));
        assertArrayEquals(rel, Files.readAllBytes(new File(WWW, rel).toPath()), leer(r.getData()));
    }

    /**
     * JsResult no tiene constructor público en el SDK (es de sistema): se crea por reflexión con el de Android.
     * salida[0] = lo que recibe la página (true/false), salida[1] = cuántas veces se respondió.
     */
    private static JsResult jsResult(Object[] salida) throws Exception {
        Class<?> receptor = Class.forName("android.webkit.JsResult$ResultReceiver");
        Object proxy = Proxy.newProxyInstance(receptor.getClassLoader(), new Class<?>[] {receptor}, (p, m, a) -> {
            if (m.getName().equals("onJsResultComplete")) {
                salida[0] = a[0].getClass().getMethod("getResult").invoke(a[0]);
                salida[1] = (Integer) salida[1] + 1;
            }
            return null;
        });
        return (JsResult) JsResult.class.getConstructor(receptor).newInstance(proxy);
    }

    private static byte[] leer(InputStream in) throws IOException {
        try (InputStream i = in) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[65536];
            int n;
            while ((n = i.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        }
    }

    private static final class Peticion implements WebResourceRequest {
        private final Uri url;
        private final Map<String, String> cabeceras;

        Peticion(Uri url, Map<String, String> cabeceras) {
            this.url = url;
            this.cabeceras = cabeceras;
        }

        @Override public Uri getUrl() { return url; }
        @Override public boolean isForMainFrame() { return false; }
        @Override public boolean isRedirect() { return false; }
        @Override public boolean hasGesture() { return false; }
        @Override public String getMethod() { return "GET"; }
        @Override public Map<String, String> getRequestHeaders() { return cabeceras; }
    }
}

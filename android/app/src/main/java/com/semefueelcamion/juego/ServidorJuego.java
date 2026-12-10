package com.semefueelcamion.juego;

import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.EOFException;
import java.io.FileNotFoundException;
import java.io.FilterInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Servidor interno: entrega los archivos del juego (assets/www del APK) en https://appassets.androidplatform.net/.
 * Ese dominio está reservado por Android para esto y nunca sale a internet. Al ser https, el juego corre como en un
 * sitio normal: localStorage guarda la partida, fetch() lee el audio y las imágenes del lienzo no quedan «manchadas».
 */
final class ServidorJuego {
    static final String HOST = "appassets.androidplatform.net";
    static final String ORIGEN = "https://" + HOST + "/";

    private final AssetManager assets;
    private final String carpeta;

    ServidorJuego(AssetManager assets, String carpeta) {
        this.assets = assets;
        this.carpeta = carpeta;
    }

    /** null si la petición no es del juego (WebView sigue su camino normal y, sin permiso de internet, no carga nada). */
    WebResourceResponse atender(Uri url, Map<String, String> cabeceras) {
        if (url == null || !"https".equalsIgnoreCase(url.getScheme()) || !HOST.equalsIgnoreCase(url.getHost())) return null;
        String rel = Rutas.rutaArchivo(url.getPath());
        if (rel == null) return error(404, "Not Found");
        String archivo = carpeta + "/" + rel;
        String mime = Rutas.tipoMime(rel);
        String cod = Rutas.esTexto(mime) ? "utf-8" : null;
        Map<String, String> h = cabecerasBase();
        try {
            String rango = cabecera(cabeceras, "Range");
            if (rango != null) {
                WebResourceResponse parcial = parcial(archivo, mime, cod, h, rango);
                if (parcial != null) return parcial;
            }
            InputStream in = assets.open(archivo, AssetManager.ACCESS_STREAMING);
            return new WebResourceResponse(mime, cod, 200, "OK", h, in);
        } catch (FileNotFoundException e) {
            return error(404, "Not Found");
        } catch (IOException e) {
            return error(500, "Internal Server Error");
        }
    }

    /**
     * El audio pide tramos (Range) para poder repetir y adelantar. Solo se atiende con archivos guardados sin comprimir
     * en el APK (openFd falla con los comprimidos); si no, null y se manda el archivo entero, que también es válido.
     */
    private WebResourceResponse parcial(String archivo, String mime, String cod, Map<String, String> h, String rango)
            throws IOException {
        AssetFileDescriptor fd;
        try {
            fd = assets.openFd(archivo);
        } catch (FileNotFoundException e) {
            return null;
        }
        long largo = fd.getLength();
        long[] r = Rutas.rango(rango, largo);
        if (r == null || largo < 0) {
            fd.close();
            return null;
        }
        h.put("Accept-Ranges", "bytes");
        if (r[0] == Rutas.FUERA) {
            fd.close();
            h.put("Content-Range", "bytes */" + largo);
            return new WebResourceResponse(mime, cod, 416, "Range Not Satisfiable", h, new ByteArrayInputStream(new byte[0]));
        }
        InputStream in = fd.createInputStream();
        try {
            saltar(in, r[0]);
        } catch (IOException e) {
            in.close();
            throw e;
        }
        long n = r[1] - r[0] + 1;
        h.put("Content-Range", "bytes " + r[0] + "-" + r[1] + "/" + largo);
        h.put("Content-Length", Long.toString(n));
        return new WebResourceResponse(mime, cod, 206, "Partial Content", h, new Limitado(in, n));
    }

    private static Map<String, String> cabecerasBase() {
        Map<String, String> h = new HashMap<>();
        h.put("Access-Control-Allow-Origin", "*");
        return h;
    }

    private static WebResourceResponse error(int codigo, String razon) {
        return new WebResourceResponse("text/plain", "utf-8", codigo, razon, cabecerasBase(), new ByteArrayInputStream(new byte[0]));
    }

    /** Las cabeceras HTTP no distinguen mayúsculas: "Range" y "range" son la misma. */
    static String cabecera(Map<String, String> cabeceras, String nombre) {
        if (cabeceras == null) return null;
        for (Map.Entry<String, String> e : cabeceras.entrySet()) {
            if (e.getKey() != null && e.getKey().equalsIgnoreCase(nombre)) return e.getValue();
        }
        return null;
    }

    private static void saltar(InputStream in, long n) throws IOException {
        while (n > 0) {
            long s = in.skip(n);
            if (s > 0) { n -= s; continue; }
            if (in.read() < 0) throw new EOFException("rango más allá del final");
            n--;
        }
    }

    /** Entrega exactamente n bytes (lo que promete Content-Length) aunque el archivo siga. */
    static final class Limitado extends FilterInputStream {
        private long resto;

        Limitado(InputStream in, long n) {
            super(in);
            resto = n;
        }

        @Override public int read() throws IOException {
            if (resto <= 0) return -1;
            int b = super.read();
            if (b >= 0) resto--;
            return b;
        }

        @Override public int read(byte[] buf, int off, int len) throws IOException {
            if (resto <= 0) return -1;
            int k = super.read(buf, off, (int) Math.min(len, resto));
            if (k > 0) resto -= k;
            return k;
        }

        @Override public long skip(long n) throws IOException {
            long k = super.skip(Math.min(n, resto));
            if (k > 0) resto -= k;
            return k;
        }

        @Override public int available() throws IOException {
            return (int) Math.min(super.available(), resto);
        }

        @Override public boolean markSupported() {
            return false;
        }
    }
}

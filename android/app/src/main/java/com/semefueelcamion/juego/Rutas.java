package com.semefueelcamion.juego;

import java.util.Locale;

/**
 * Reglas del servidor interno sin nada de Android (se prueban en la JVM): qué archivo del APK corresponde a una ruta
 * pedida, con qué tipo MIME se entrega y qué tramo de bytes pide una cabecera Range.
 */
final class Rutas {
    /** La página que abre la app (index.html solo redirige a esta). */
    static final String PAGINA_INICIO = "Se_Me_Fue_El_Camion.html";

    private Rutas() {}

    /**
     * "/css/game.css" → "css/game.css" (la consulta "?v=…" ya no viene en la ruta). Devuelve null si la ruta intenta
     * salir de la carpeta del juego ("..", "."), trae segmentos vacíos ("a//b") o caracteres que no son de ruta.
     */
    static String rutaArchivo(String rutaUrl) {
        if (rutaUrl == null || rutaUrl.isEmpty() || rutaUrl.equals("/")) return PAGINA_INICIO;
        if (rutaUrl.indexOf('\\') >= 0 || rutaUrl.indexOf('\0') >= 0) return null;
        String p = rutaUrl.startsWith("/") ? rutaUrl.substring(1) : rutaUrl;
        if (p.endsWith("/")) p = p + "index.html";
        StringBuilder out = new StringBuilder(p.length());
        for (String seg : p.split("/", -1)) {
            if (seg.isEmpty() || seg.equals(".") || seg.equals("..")) return null;
            if (out.length() > 0) out.append('/');
            out.append(seg);
        }
        return out.toString();
    }

    /** Tipo MIME por extensión (sin «charset»: la codificación va aparte en WebResourceResponse). */
    static String tipoMime(String ruta) {
        int punto = ruta.lastIndexOf('.');
        int barra = ruta.lastIndexOf('/');
        String ext = punto > barra ? ruta.substring(punto + 1).toLowerCase(Locale.ROOT) : "";
        switch (ext) {
            case "html": case "htm": return "text/html";
            case "js": case "mjs": return "text/javascript";
            case "css": return "text/css";
            case "json": return "application/json";
            case "webmanifest": return "application/manifest+json";
            case "png": return "image/png";
            case "webp": return "image/webp";
            case "jpg": case "jpeg": return "image/jpeg";
            case "gif": return "image/gif";
            case "svg": return "image/svg+xml";
            case "ico": return "image/x-icon";
            case "mp3": return "audio/mpeg";
            case "ogg": return "audio/ogg";
            case "wav": return "audio/wav";
            case "m4a": return "audio/mp4";
            case "mp4": return "video/mp4";
            case "webm": return "video/webm";
            case "csv": return "text/csv";
            case "txt": return "text/plain";
            case "woff2": return "font/woff2";
            case "woff": return "font/woff";
            case "ttf": return "font/ttf";
            case "otf": return "font/otf";
            case "wasm": return "application/wasm";
            default: return "application/octet-stream";
        }
    }

    /** Los tipos de texto se entregan en UTF-8 (el juego está escrito en UTF-8: acentos, ñ, «comillas»). */
    static boolean esTexto(String mime) {
        return mime.startsWith("text/") || mime.equals("application/json")
            || mime.equals("application/manifest+json") || mime.equals("image/svg+xml");
    }

    /** Resultado de {@link #rango} cuando lo pedido empieza después del final del archivo (respuesta 416). */
    static final long FUERA = -1;

    /**
     * Cabecera Range de un solo tramo: "bytes=a-b", "bytes=a-" o "bytes=-n" (los últimos n). Devuelve {inicio, fin}
     * inclusivos; {FUERA, FUERA} si el tramo empieza después del final (416); null si la cabecera no se entiende o
     * pide varios tramos: entonces se manda el archivo entero (200), que es lo que dice la norma HTTP.
     */
    static long[] rango(String cabecera, long largo) {
        if (cabecera == null) return null;
        String h = cabecera.trim().toLowerCase(Locale.ROOT);
        if (!h.startsWith("bytes=") || h.indexOf(',') >= 0) return null;
        String spec = h.substring(6).trim();
        int guion = spec.indexOf('-');
        if (guion < 0) return null;
        String a = spec.substring(0, guion).trim(), b = spec.substring(guion + 1).trim();
        long inicio, fin;
        try {
            if (a.isEmpty()) {
                if (b.isEmpty()) return null;
                long n = Long.parseLong(b);
                if (n <= 0) return new long[] {FUERA, FUERA};
                inicio = Math.max(0, largo - n);
                fin = largo - 1;
            } else {
                inicio = Long.parseLong(a);
                fin = b.isEmpty() ? largo - 1 : Math.min(Long.parseLong(b), largo - 1);
            }
        } catch (NumberFormatException e) {
            return null;
        }
        if (inicio < 0) return null;
        if (inicio >= largo) return new long[] {FUERA, FUERA};
        if (fin < inicio) return null;
        return new long[] {inicio, fin};
    }
}

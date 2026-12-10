package com.semefueelcamion.juego;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Reglas puras del servidor interno (JVM, sin Android). */
public class RutasTest {

    @Test
    public void laRaizAbreElJuego() {
        assertEquals("Se_Me_Fue_El_Camion.html", Rutas.rutaArchivo(null));
        assertEquals("Se_Me_Fue_El_Camion.html", Rutas.rutaArchivo(""));
        assertEquals("Se_Me_Fue_El_Camion.html", Rutas.rutaArchivo("/"));
    }

    @Test
    public void rutasNormalesDelJuego() {
        assertEquals("css/game.css", Rutas.rutaArchivo("/css/game.css"));
        assertEquals("assets/audio/cancion_fondo_v40.mp3", Rutas.rutaArchivo("/assets/audio/cancion_fondo_v40.mp3"));
        assertEquals("puente_grande_sobrevive.html", Rutas.rutaArchivo("/puente_grande_sobrevive.html"));
        assertEquals("assets/index.html", Rutas.rutaArchivo("/assets/"));
    }

    @Test
    public void nadaPuedeSalirDeLaCarpetaDelJuego() {
        assertNull(Rutas.rutaArchivo("/../secreto"));
        assertNull(Rutas.rutaArchivo("/css/../../x"));
        assertNull(Rutas.rutaArchivo("/./css/game.css"));
        assertNull(Rutas.rutaArchivo("/css//game.css"));
        assertNull(Rutas.rutaArchivo("/css\\game.css"));
        assertNull(Rutas.rutaArchivo("/css/game.css\0.png"));
    }

    @Test
    public void tiposMime() {
        assertEquals("text/html", Rutas.tipoMime("Se_Me_Fue_El_Camion.html"));
        assertEquals("text/javascript", Rutas.tipoMime("js/app/main.js"));
        assertEquals("text/css", Rutas.tipoMime("css/v64_epico.css"));
        assertEquals("application/json", Rutas.tipoMime("assets/fx/combat_hd.json"));
        assertEquals("application/manifest+json", Rutas.tipoMime("manifest.webmanifest"));
        assertEquals("image/png", Rutas.tipoMime("assets/player/sofia/idle_01.PNG"));
        assertEquals("image/webp", Rutas.tipoMime("assets/scenes/generated/metro_linea3.webp"));
        assertEquals("image/svg+xml", Rutas.tipoMime("assets/ui/jump.svg"));
        assertEquals("audio/mpeg", Rutas.tipoMime("assets/audio/cancion_fondo_v40.mp3"));
        assertEquals("text/csv", Rutas.tipoMime("assets/fx/combat_hd.csv"));
        assertEquals("application/octet-stream", Rutas.tipoMime("assets/raro.xyz"));
        assertEquals("application/octet-stream", Rutas.tipoMime("assets.v2/sin_extension"));
    }

    @Test
    public void textoEnUtf8YBinariosSinCodificacion() {
        assertTrue(Rutas.esTexto("text/html"));
        assertTrue(Rutas.esTexto("text/javascript"));
        assertTrue(Rutas.esTexto("application/json"));
        assertTrue(Rutas.esTexto("image/svg+xml"));
        assertFalse(Rutas.esTexto("image/png"));
        assertFalse(Rutas.esTexto("audio/mpeg"));
    }

    @Test
    public void rangosDeBytes() {
        assertArrayEquals(new long[] {0, 99}, Rutas.rango("bytes=0-", 100));
        assertArrayEquals(new long[] {10, 19}, Rutas.rango("bytes=10-19", 100));
        assertArrayEquals(new long[] {90, 99}, Rutas.rango("bytes=90-200", 100));
        assertArrayEquals(new long[] {90, 99}, Rutas.rango("bytes=-10", 100));
        assertArrayEquals(new long[] {0, 99}, Rutas.rango("bytes=-500", 100));
        assertArrayEquals(new long[] {0, 9}, Rutas.rango("  Bytes=0-9 ", 100));
        assertArrayEquals(new long[] {99, 99}, Rutas.rango("bytes=99-99", 100));
    }

    @Test
    public void rangosImposiblesORaros() {
        long[] fuera = {Rutas.FUERA, Rutas.FUERA};
        assertArrayEquals(fuera, Rutas.rango("bytes=100-", 100));
        assertArrayEquals(fuera, Rutas.rango("bytes=0-", 0));
        assertArrayEquals(fuera, Rutas.rango("bytes=-0", 100));
        assertNull(Rutas.rango(null, 100));
        assertNull(Rutas.rango("bytes=5-3", 100));          // al revés: se ignora y va el archivo entero
        assertNull(Rutas.rango("bytes=0-1,5-6", 100));      // varios tramos: archivo entero
        assertNull(Rutas.rango("items=0-1", 100));
        assertNull(Rutas.rango("bytes=abc", 100));
        assertNull(Rutas.rango("bytes=-", 100));
        assertNull(Rutas.rango("bytes=x-9", 100));
    }
}

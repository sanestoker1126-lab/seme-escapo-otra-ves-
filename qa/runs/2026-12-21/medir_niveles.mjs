// Mide en Chromium el nivel REAL a la salida del motor de audio (misma cadena: buses, compresor maestro, reverb) de
// efectos sintetizados y de muestras, renderizando con OfflineAudioContext. Uso: node medir_niveles.mjs <raíz del juego> <json de casos>
// caso: {"nombre":..., "tipo":"sfx"|"archivo"|"musica"|"impacto", "clave":..., "url":..., "dur":s, "desde":s}
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
const ROOT = path.resolve(process.argv[2]);
const CASOS = JSON.parse(process.argv[3]);
const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 9300 + Math.floor(Math.random() * 300), BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn(process.execPath, ['server.mjs'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE + '/game.html', { method: 'HEAD' })).ok) break; } catch {} await sleep(100); }
const browser = await chromium.launch();
const HTML = `<!doctype html><meta charset="utf-8"><script>
  window.__DUR = 3;
  const RealOAC = window.OfflineAudioContext;
  window.AudioContext = function(){ const c = new RealOAC(2, Math.round(44100 * window.__DUR), 44100); c.resume = () => Promise.resolve(); window.__ctx = c; return c; };
</script><script src="engine/pg_audio.js"></script>`;
const out = [];
try {
  for (const c of CASOS) {
    const page = await browser.newPage();
    await page.route('**/__medir.html', (r) => r.fulfill({ contentType: 'text/html', body: HTML }));
    // el motor solo carga rutas que estén en audio-index.json: se le agregan las de prueba
    await page.route('**/assets/audio/audio-index.json', async (r) => { const res = await r.fetch(); const j = await res.json();
      for (const k of CASOS) if (k.url) j.files.push(k.url.replace(/^assets\/audio\//, '')); r.fulfill({ response: res, json: j }); });
    await page.goto(BASE + '/__medir.html');
    const r = await page.evaluate(async (c) => {
      window.__DUR = c.dur || 3;
      const A = window.PGAudio;
      A.setMuted(false);
      A.watch({ fighters: [] });   // crea el contexto (y la cadena de buses) sin hacer sonar nada
      if (c.tipo === 'archivo') { const b = await A.loadAudioFile(c.clave, [c.url]); if (!b) return { error: 'no cargó ' + c.url }; A.sfx(c.clave); }
      else if (c.tipo === 'sfx') { A.sfx(c.clave); }
      else if (c.tipo === 'ambiente') { A.ambience(c.clave); for (let i = 0; i < 100 && !A.getExtraStats().ambiente.sounding; i++) await new Promise((r) => setTimeout(r, 100)); if (!A.getExtraStats().ambiente.sounding) return { error: 'el ambiente no sonó' }; }
      else if (c.tipo === 'musica') { A.music(c.clave); for (let i = 0; i < 100 && !(A.getMusicStats().source === 'archivo'); i++) await new Promise((r) => setTimeout(r, 100)); }
      const ctx = window.__ctx; if (!ctx) return { error: 'sin contexto' };
      const buf = await ctx.startRendering();
      const sr = buf.sampleRate, a = Math.round((c.desde || 0) * sr);
      const L = buf.getChannelData(0), R = buf.getChannelData(1);
      let pk = 0, sum = 0, n = 0; const w = Math.round(sr * 0.01), wins = [];
      for (let i = a; i < L.length; i++) { const m = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (m > pk) pk = m; sum += (L[i] * L[i] + R[i] * R[i]) / 2; n++; }
      for (let i = a; i + w <= L.length; i += w) { let s = 0; for (let j = i; j < i + w; j++) s += (L[j] * L[j] + R[j] * R[j]) / 2; wins.push(Math.sqrt(s / w)); }
      const mx = Math.max(...wins), act = wins.filter((x) => x > mx * 0.0316);
      const ra = Math.sqrt(act.reduce((s, x) => s + x * x, 0) / Math.max(1, act.length));
      const db = (v) => 20 * Math.log10(Math.max(v, 1e-9));
      return { pico: db(pk), rmsActivo: db(ra), rmsTotal: db(Math.sqrt(sum / Math.max(1, n))), maxVentana: db(mx), musica: A.getMusicStats().source || null };
    }, c);
    out.push({ ...c, ...r });
    await page.close();
  }
} finally { await browser.close(); server.kill(); }
for (const r of out) console.log(`${r.nombre.padEnd(28)} pico ${r.pico?.toFixed(1)} dB · RMS activo ${r.rmsActivo?.toFixed(1)} dB · RMS total ${r.rmsTotal?.toFixed(1)} dB · ventana máx 10 ms ${r.maxVentana?.toFixed(1)} dB${r.error ? ' · ' + r.error : ''}${r.tipo === 'musica' ? ' · ' + r.musica : ''}`);

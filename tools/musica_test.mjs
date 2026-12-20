// Prueba de la música desde archivo (2026-12-20). WebAudio simulado que sirve los archivos REALES del proyecto.
// Verifica en engine/pg_audio.js:
//  1. Cada pista suena desde su archivo, con los puntos de bucle de data/music.json (o el archivo completo si son null).
//  2. Pedir la pista que ya suena (o que se está cargando) no la reinicia.
//  3. Al cambiar de pista: fundido (stop programado, no inmediato) y solo UNA pista decodificada en memoria.
//  4. Carrera: si se pide otra pista antes de que acabe de cargar la primera, suena la última y la otra se suelta.
//  5. Sin archivos de música en el índice, entra el sintetizador (como antes).
//  6. data/music.json es coherente: archivos existentes e indexados, 0 <= loopStart < loopEnd <= duración.
// Uso: node tools/musica_test.mjs
import fs from "node:fs";
import vm from "node:vm";

const root = new URL("..", import.meta.url).pathname;
const J = p => JSON.parse(fs.readFileSync(root + p, "utf8"));
const cfg = J("data/config.json"), music = J("data/music.json"), index = J("assets/audio/audio-index.json");

let fails = 0;
const ok = (c, m) => { console.log((c ? "OK   " : "FALLA") + " " + m); if (!c) fails++; };

// 6. coherencia de data/music.json (sin decodificar: la duración real la comprueba navegador_humo en Chromium)
for (const [k, t] of Object.entries(music.tracks)) {
  const okFile = fs.existsSync(root + "assets/audio/" + t.file) && index.files.includes(t.file);
  const loopOk = (t.loopStart === null && t.loopEnd === null) ||
    (typeof t.loopStart === "number" && typeof t.loopEnd === "number" && t.loopStart >= 0 && t.loopEnd - t.loopStart > 10 && t.loopEnd <= t.duracion + 1e-6);
  ok(okFile && loopOk, `data/music.json "${k}": ${t.file} existe e indexado; bucle ${t.loopStart ?? "completo"} -> ${t.loopEnd ?? "completo"} (duración ${t.duracion} s)`);
}

function harness({ hideMusic = false } = {}) {
  const rec = { sources: [], fetches: [], missing: [], now: 1.0, rafs: 0 };
  const param = (v = 0) => ({ value: v, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = (extra = {}) => Object.assign({ connect() {}, disconnect() {} }, extra);
  const gate = {};          // ruta -> función que libera la carga (para provocar la carrera)
  class Ctx {
    constructor() { this.sampleRate = 48000; this.state = "running"; this.destination = node(); }
    get currentTime() { return rec.now; }
    resume() { return Promise.resolve(); }
    createGain() { return node({ gain: param(1) }); }
    createDynamicsCompressor() { return node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }); }
    createConvolver() { return node({ buffer: null }); }
    createWaveShaper() { return node({ curve: null, oversample: "none" }); }
    createStereoPanner() { return node({ pan: param() }); }
    createBiquadFilter() { return node({ type: "lowpass", frequency: param(), Q: param(), gain: param() }); }
    createOscillator() { return node({ type: "sine", frequency: param(), detune: param(), start() {}, stop() {} }); }
    createBuffer(ch, len, sr) { const d = new Float32Array(len); return { numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: () => d }; }
    createBufferSource() {
      const s = node({ buffer: null, loop: false, loopStart: 0, loopEnd: 0, playbackRate: param(1), onended: null, stopAt: null,
        start(t) { s.startedAt = t; rec.sources.push(s); }, stop(t) { s.stopAt = t === undefined ? "ya" : t; } });
      return s;
    }
    decodeAudioData(ab) {
      const m = music.tracks[Object.keys(music.tracks).find(k => ab.__path.endsWith(music.tracks[k].file))];
      return Promise.resolve({ __path: ab.__path, duration: m ? m.duracion : 0.5, numberOfChannels: m ? 2 : 1, length: 1, sampleRate: 44100 });
    }
  }
  function fetchMock(url) {
    const u = String(url).split("?")[0]; rec.fetches.push(u);
    if (!fs.existsSync(root + u)) { rec.missing.push(u); return Promise.resolve({ ok: false, status: 404, json: () => Promise.reject(new Error("404")) }); }
    let body = JSON.parse(fs.existsSync(root + u) && u.endsWith(".json") ? fs.readFileSync(root + u, "utf8") : "null");
    if (hideMusic && u.endsWith("audio-index.json")) body = { files: body.files.filter(f => !/^music_/.test(f)) };
    const res = { ok: true, status: 200, json: () => Promise.resolve(body), arrayBuffer: () => Promise.resolve({ __path: u }) };
    if (/music_/.test(u)) return new Promise(r => { gate[u] = () => r(res); });
    return Promise.resolve(res);
  }
  const errors = [];
  const sb = {
    console: { log() {}, warn: (...a) => errors.push("warn: " + a.join(" ")), error: (...a) => errors.push("error: " + a.join(" ")) },
    Math, Object, Array, Number, String, Boolean, JSON, Date, Float32Array, WeakSet, Promise, Error, RegExp, Map, Set,
    AudioContext: Ctx, fetch: fetchMock, requestAnimationFrame: () => ++rec.rafs, cancelAnimationFrame: () => {}
  };
  sb.window = sb; vm.createContext(sb);
  vm.runInContext(fs.readFileSync(root + "engine/pg_audio.js", "utf8"), sb, { filename: "engine/pg_audio.js" });
  sb.PGAudio.init(Object.assign({}, cfg.audio));
  return { A: sb.PGAudio, rec, gate, errors };
}
const settle = async () => { for (let i = 0; i < 40; i++) await new Promise(r => setImmediate(r)); };
const release = async (h, file) => { await settle(); const u = "assets/audio/" + file; if (h.gate[u]) h.gate[u](); await settle(); };
const musicSrc = h => h.rec.sources.filter(s => s.buffer && /music_/.test(s.buffer.__path));

// 1-3. menú -> menú -> pelea -> jefe
{
  const h = harness(); await settle();
  ok(!h.rec.fetches.some(u => /music_/.test(u)), "al arrancar no se precarga ninguna pista de música");
  h.A.music("menu"); await release(h, music.tracks.menu.file);
  let st = h.A.getMusicStats(), src = musicSrc(h);
  ok(st.source === "archivo" && src.length === 1 && src[0].loop === true && st.loopStart === null,
     `menú: suena el archivo en bucle completo (${st.source}, fuentes ${src.length})`);
  h.A.music("menu"); h.A.music("menu"); await settle();
  ok(musicSrc(h).length === 1 && h.A.getMusicStats().starts === 1, "pedir de nuevo la pista que suena no la reinicia (1 arranque)");
  h.rec.now = 5.0;
  h.A.music("fight"); await release(h, music.tracks.fight.file);
  src = musicSrc(h); st = h.A.getMusicStats();
  const f = music.tracks.fight;
  ok(src[0].stopAt !== "ya" && Math.abs(src[0].stopAt - 5.16) < 1e-6, `al cambiar, el menú se apaga con fundido (stop a ${src[0].stopAt} s, no inmediato)`);
  ok(src.length === 2 && src[1].loopStart === f.loopStart && src[1].loopEnd === f.loopEnd,
     `pelea: puntos de bucle aplicados (${src[1] && src[1].loopStart} -> ${src[1] && src[1].loopEnd})`);
  ok(JSON.stringify(st.cached) === '["fight"]', `solo una pista decodificada en memoria (${JSON.stringify(st.cached)})`);
  h.A.music("boss"); await release(h, music.tracks.boss.file);
  st = h.A.getMusicStats();
  ok(st.track === "boss" && st.loopEnd === music.tracks.boss.loopEnd && JSON.stringify(st.cached) === '["boss"]',
     `jefe: bucle ${st.loopStart} -> ${st.loopEnd}; en memoria ${JSON.stringify(st.cached)}; soltadas ${st.evicted}`);
  h.A.stopMusic(); await settle();
  ok(h.A.getMusicStats().source === null, "stopMusic deja la música apagada");
  ok(h.rec.missing.length === 0 && h.errors.length === 0, `0 archivos faltantes y consola limpia (${h.rec.missing.join(", ")}${h.errors.join(" | ")})`);
}

// 4. carrera: se pide el jefe y, antes de que cargue, el menú
{
  const h = harness(); await settle();
  h.A.music("boss"); await settle();
  h.A.music("menu"); await settle();
  await release(h, music.tracks.boss.file);           // el jefe termina de cargar tarde
  await release(h, music.tracks.menu.file);
  const st = h.A.getMusicStats(), src = musicSrc(h);
  ok(st.track === "menu" && src.length === 1 && /music_menu/.test(src[0].buffer.__path) && JSON.stringify(st.cached) === '["menu"]',
     `carrera: suena la última pista pedida (menu) y la otra no queda en memoria (${JSON.stringify(st.cached)})`);
}

// 5. sin música en el índice: sintetizador
{
  const h = harness({ hideMusic: true }); await settle();
  h.A.music("fight"); await settle();
  const st = h.A.getMusicStats();
  ok(st.source === "sintetizador" && musicSrc(h).length === 0 && h.rec.rafs > 0, `sin archivo de música entra el sintetizador (${st.source})`);
}

console.log(fails ? `PROBLEMAS: ${fails}` : "TODO OK");
process.exit(fails ? 1 : 0);

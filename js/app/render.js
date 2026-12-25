/* ¡Se me fue el camión! — renderizador Canvas 2D en modo inmediato.
   Sustituye al "PIXI de respaldo" de la v21: no crea objetos por fotograma (menos recolección de basura en móviles),
   dibuja solo lo visible y cachea los fondos teñidos. Solo lee el estado del juego; nunca lo modifica. */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};

  /* V50 · Sofía: juego de frames revisado (assets/player/sofia). Todos del mismo diseño (diadema de reno),
     misma escala de cabeza y anclados al torso/pies con NS.ART.SOFIA, así no "crece" al correr ni flota al patear.
     Mapeo corregido: salto/caída usan la pose en el aire (antes poses de golpe con los pies en el piso),
     la carrera usa el ciclo nítido de zancada y el dash la pose de clavado. */
  const NINA_DIR = 'assets/player/sofia/';
  // V53 · Aspecto de Sofía (variantes de tierra). Comparten nombres de frame y anclas (NS.ART.SOFIA), así que
  // basta cambiar la carpeta. El nado (atlas SWIM) no cambia con esto.
  const NINA_VARIANT_DIR = { original: NINA_DIR, uniforme: 'assets/player/variants/uniforme/', rosa: 'assets/player/variants/rosa/' };
  const NINA = {
    idle: ['idle_01'],
    run: ['run_01', 'run_02', 'run_03', 'run_04'],
    fastRun: ['run_01', 'run_02', 'run_03', 'run_04'],
    jump: ['jump_00', 'jump_01', 'jump_02'],
    fall: ['air_02', 'fall_01', 'fall_02', 'land_00'],
    land: ['land_01', 'land_02'],
    climb: ['climb_01', 'run_02'],
    dash: ['dive_01'],
    kick: ['kick_01', 'kick_02', 'kick_03', 'kick_04'],
    hurt: ['hurt_01'],
    dead: ['dead_01'],
    cheer: ['cheer_01', 'cheer_02', 'cheer_03'],
    zip: ['hang_01'],                 // V60.9: pose dedicada colgada de tirolesa/cuerda
    swing: ['hang_01'],
    swimKick: ['kick_01', 'kick_02', 'kick_03', 'kick_04'],
    waterLeap: ['jump_01'],
    diveIn: ['dive_01']
  };
  const NINA_EXTRA_FRAMES = new Set(['jump_01', 'fall_01', 'hurt_01', 'dead_01', 'climb_01', 'hang_01']);
  const COMPANIONS = {
    luna: { name: 'LUNA', src: 'assets/companions/luna.png',
      idle: Array.from({ length: 6 }, (_, i) => `assets/companions/luna_idle_v38_0${i + 1}.png`),
      walk: Array.from({ length: 4 }, (_, i) => `assets/companions/luna_walk_v38_0${i + 1}.png`),
      shoulder: 'assets/companions/luna_shoulder.png', scale: 0.068, tint: '#fffdf4' },
    morita: { name: 'MORITA', src: 'assets/companions/morita.png',
      idle: Array.from({ length: 6 }, (_, i) => `assets/companions/morita_idle_v38_0${i + 1}.png`),
      walk: Array.from({ length: 4 }, (_, i) => `assets/companions/morita_walk_v38_0${i + 1}.png`),
      shoulder: 'assets/companions/morita_shoulder.png', scale: 0.066, tint: '#d7d9df' }
  };
  const PARAFALLS_ROBLOX_SOFIA = 'assets/player/sofia_roblox/sofia_atlas.png';
  const PARAFALLS_ROBLOX_CAT_DIR = 'assets/companions/roblox_parafalls/';
  const PARAFALLS_ROBLOX_PLAYER_STATE = { fastRun: 'run', dash: 'glide', parachute: 'glide', kick: 'attack', swimKick: 'attack', dead: 'knockdown', cheer: 'victory', zip: 'glide', swing: 'glide', waterLeap: 'jump', diveIn: 'jump' };
  const PARAFALLS_ROBLOX_URLS = [PARAFALLS_ROBLOX_SOFIA, ...['luna','morita'].map((id) => PARAFALLS_ROBLOX_CAT_DIR + id + '/atlas.png')];
  // V53 · Variante submarina de las gatitas (casco, tanque): se usa en el mundo submarino. Mismos tamaños (224 px)
  // que los frames de tierra, así que comparten escala. Los frames vienen del kit Luna/Morita submarinas.
  const subFrames = (cat, base, n) => Array.from({ length: n }, (_, i) => `assets/companions/sub/${cat}_${base}_0${i + 1}.png`);
  const COMPANIONS_SUB = {
    luna: { name: 'LUNA', src: 'assets/companions/sub/luna_idle_sub_01.png',
      idle: subFrames('luna', 'idle_sub', 6), walk: subFrames('luna', 'walk_sub', 4),
      shoulder: 'assets/companions/sub/luna_shoulder_sub.png', scale: 0.068, tint: '#e3f6ff' },
    morita: { name: 'MORITA', src: 'assets/companions/sub/morita_idle_sub_01.png',
      idle: subFrames('morita', 'idle_sub', 6), walk: subFrames('morita', 'walk_sub', 4),
      shoulder: 'assets/companions/sub/morita_shoulder_sub.png', scale: 0.066, tint: '#d2e2ec' }
  };
  // V58.1 · Gatitas astronautas (atlas aportado: Luna blanca, Morita gris). Mismo lienzo de 224 px que las de tierra.
  // El paquete trae reposo, dos pasos y salto: el reposo se repite en las poses de alerta/olfateo (no hay otras).
  const spaceCat = (cat, name, scale, tint) => {
    const f = (n) => `assets/companions/space/${cat}_${n}.webp`;
    return { name, src: f('idle'), idle: Array(6).fill(f('idle')), walk: [f('walk_a'), f('walk_b')], shoulder: f('idle'), scale, tint };
  };
  const COMPANIONS_SPACE = { luna: spaceCat('luna', 'LUNA', 0.068, '#fffdf4'), morita: spaceCat('morita', 'MORITA', 0.066, '#d7d9df') };
  /* V58.1 · Sofía astronauta (Luna V5): atlas aportados (falda roja). Lienzo 256 × 240 con los pies en (128, 232), todas
     las poses a la misma escala (igualadas por el ancho del casco). No hay patada propia: se usan las poses de salto con
     la pierna al frente; trepar usa los pasos. */
  const ASTRO_DIR = 'assets/player/astronauta/';
  const ASTRO = {
    idle: ['idle'], run: ['walk_a', 'walk_b'], fastRun: ['walk_a', 'walk_b'], jump: ['rise'], fall: ['fall'], land: ['land'],
    climb: ['climb'], dash: ['dash'], kick: ['kick_1', 'kick_2', 'kick_2', 'kick_1'], hurt: ['hurt'], dead: ['dead'],
    cheer: ['victory_1', 'victory_2', 'victory_3'], zip: ['hang'], swing: ['hang'], jetpack: ['jetpack']
  };
  const ASTRO_META = [1, 128, 232];
  const BUS_FRAMES = [1, 2, 3, 4].map((n) => 'assets/vehicles/camion_frame_0' + n + '.png');
  const FRAME_MS = { idle: 180, run: 92, fastRun: 64, jump: 110, fall: 180, land: 75, climb: 125, dash: 50, kick: 58, hurt: 100, dead: 260, cheer: 170 };
  // Escala base: un cuadro con k = 1 mide ≈ 61 u de pie, igual que la caja de colisión (62 u).
  const SOFIA_BASE = 0.33;
  const ninaSrc = (f, look) => (NINA_VARIANT_DIR[look] || NINA_DIR) + f + '.png';
  /* V58.6 · Ropa por nivel: cada vestuario solo en su mundo. Escuela = uniforme; Luna = astronauta; mar = buzo solo
     dentro del agua (drawDiveWater); Guadalajara y la isla del mar = ropa de calle (ORIGINAL o ROSA, opción). */
  const casualLook = () => (ropt.ninaLook === 'rosa' ? 'rosa' : 'original');
  function outfitFor(theme) { return theme === 'espacial' ? 'astronauta' : theme === 'escuela' ? 'uniforme' : casualLook(); }

  const hex = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0').slice(-6);
  const images = new Map();
  let frameNumber = 0;
  function image(src) {
    if (!images.has(src)) {
      const im = new Image();
      im.decoding = 'async';
      im.scenery = /^assets\/(scenes|parallax|backgrounds)\//.test(src);
      if ('fetchPriority' in im) im.fetchPriority = im.scenery ? 'high' : 'auto';
      im.espera = !!(NS.Lienzo && NS.Lienzo.conMapa);   // V116.4: cargada pero aún sin descomprimir: no cuenta como lista (js/app/lienzo.js)
      im.loaded = new Promise(resolve => {
        im.addEventListener('load', () => { if (!im.espera) { resolve(im.naturalWidth > 0); return; } NS.Lienzo.mapea(im, src).then(() => resolve(im.naturalWidth > 0)); }, { once: true });
        im.addEventListener('error', () => { im.espera = false; resolve(false); }, { once: true });
      });
      im.src = src;
      images.set(src, im);
    }
    const im = images.get(src);
    if (im.scenery) im.usedAt = frameNumber;
    return im;
  }
  const ready = (im) => !!(im && im.complete && !im.espera && im.naturalWidth > 0);
  function whenLoaded(im) {
    return ready(im) ? Promise.resolve(true) : im.loaded;
  }

  /** V116.4: marca un lienzo auxiliar que ya no cambia, para que js/app/lienzo.js guarde copias a la medida. */
  const fija = (c) => { if (c) c.fija = true; return c; };
  /* Fondo teñido cacheado (una vez por par archivo+tinte). */
  const tinted = new Map();
  /* `maxW`: ancho máximo del lienzo cacheado. V58.1: los fondos PRO de Guadalajara miden 1536 × 2504; reducirlos UNA vez
     al tamaño que el nivel realmente muestra evita reescalarlos cada cuadro (con la CPU frenada ×4 Portales bajó a
     12 fps por eso). */
  function tintedImage(src, tint, maxW = 0) {
    const im = image(src);
    if (!ready(im)) return null;
    const k = maxW && im.naturalWidth > maxW ? maxW / im.naturalWidth : 1;
    if (tint === 0xffffff && k === 1) return im;
    const key = src + '|' + tint + '|' + k.toFixed(4);
    if (tinted.has(key)) {
      const cached = tinted.get(key); tinted.delete(key); tinted.set(key, cached); return cached;
    }
    const c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    const x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(im, 0, 0, c.width, c.height);
    if (tint !== 0xffffff) {
      x.globalCompositeOperation = 'multiply';
      x.fillStyle = hex(tint);
      x.fillRect(0, 0, c.width, c.height);
      x.globalCompositeOperation = 'destination-in';
      x.drawImage(im, 0, 0, c.width, c.height);
    }
    if (tinted.size >= 4) tinted.delete(tinted.keys().next().value);
    tinted.set(key, fija(c));
    return c;
  }
  // Ancho al que se cachea el fondo de un tramo: 1.6x base o hasta 2.3x en modo 4K / alta densidad para nitidez UHD.
  const sceneArtW = (sc) => {
    const mul = ropt.quality === '4k' || dpr >= 1.85 ? 2.3 : 1.6;
    return Math.round(Math.max(640, sc.map.width * sc.scale * mul / ((sc.map.art && sc.map.art.length > 1) ? 2 : 1)));
  };

  const LZ = NS.Lienzo;   // V116.4: quién dibuja (procesador o gráfica) y copias a la medida
  const LIGERO = !!(LZ && LZ.procesador);   // V116.4: el lienzo lo dibuja el procesador; los fondos van por losetas
  let canvas, ctx, dpr = 1, cw = 1, ch = 1, debug = false;
  /* qRes: cuánta resolución se usa (0.55 a 1). qScale: cuántos efectos. Con la gráfica van juntos, como siempre. V116.4: con
     el procesador se separan: la resolución sube o baja según el teléfono, y los efectos de pantalla completa (resplandor,
     rayos, viñetas en degradado) se quedan siempre quietos, para que no aparezcan y desaparezcan jugando. */
  let qRes = 1, qScale = LIGERO ? 0.6 : 1;
  // V50 / V65: opciones visuales y pipeline 4K UHD (+ calma y contraste de la línea Sofevi).
  const ropt = { shake: 1, landingRing: true, ninaLook: 'original', quality: 'auto', bloom: true, volumetrics: true, calm: false, contrast: false, adornos: false };
  function setOptions(o) {
    Object.assign(ropt, o || {});
    if (NS.NextGenFX && NS.NextGenFX.setOptions) NS.NextGenFX.setOptions(ropt);
    if (o && 'quality' in o && canvas) resize();
  }

  /* Silueta de color de un sprite (cacheada): destellos de golpe y tintes sin depender de ctx.filter,
     que Safari no soporta. */
  const sils = new Map();
  const robloxCombo = { start: -99, punch: false };   // V58.8.35: combo patada → puñetazo (Parafalls)
  function silhouette(im, color) {
    if (!ready(im)) return null;
    const key = im.src + '|' + color;
    let c = sils.get(key);
    if (!c) {
      c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
      const x = c.getContext('2d');
      x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
      while (sils.size > 160) sils.delete(sils.keys().next().value); // V115: fuera la mas vieja, no todo el cache
      sils.set(key, fija(c));
    }
    return c;
  }

  function init(el) {
    canvas = el;
    ctx = canvas.getContext('2d', { alpha: false });
    if (LZ) LZ.prepara(ctx);   // V116.4: copias a la medida (js/app/lienzo.js)
    resize();
  }
  function resize() {
    const touch = (root.navigator.maxTouchPoints || 0) > 0 || root.matchMedia('(pointer: coarse)').matches;
    const vw = Math.max(1, root.innerWidth || 1280), vh = Math.max(1, root.innerHeight || 720);
    const nativeDpr = root.devicePixelRatio || 1;
    if (LIGERO) {
      dpr = Math.max(.6, LZ.densidad(vw, vh, ropt.quality) * qRes);   // V116.4 · dibuja el procesador
    } else if (ropt.quality === '4k') {
      // Modo 4K ULTRA (V65): supersampling hasta ~8.29 MP (3840x2160) con límite seguro de 4096px por lado.
      const uhdDpr = Math.sqrt((3840 * 2160) / (vw * vh));
      const maxAxisScale = Math.min(4096 / vw, 4096 / vh);
      dpr = Math.max(touch ? 1.15 : 1.5, Math.min(3.0, maxAxisScale, Math.max(nativeDpr, uhdDpr)) * qScale);
    } else {
      // V67 (línea Sofevi): presupuesto de píxeles también en escritorio retina (antes sin tope: 2.5× en 4K).
      // MÁXIMA conserva el supersampling 1.5× de la V65 en escritorio, dentro de ese presupuesto.
      const mem = root.navigator.deviceMemory || 4;
      // V116.2 · Teléfono con la nitidez de la V67 (2,6 y 1,2 Mpx, tope 2,2): con 2 y 1 Mpx salía más borroso que el sitio.
      const pixels = touch ? (mem > 4 ? 2600000 : 1200000) : (mem > 4 ? 3500000 : 2000000);
      const density = Math.min(touch ? 2.2 : 2, Math.sqrt(pixels / (vw * vh)));
      const want = touch ? nativeDpr : Math.max(nativeDpr, ropt.quality === 'alta' ? 1.5 : 1);
      dpr = Math.max(touch ? .65 : .55, Math.min(want, density) * qScale); // V68: escritorio también reduce píxeles
    }
    cw = Math.max(1, Math.round(vw * dpr));
    ch = Math.max(1, Math.round(vh * dpr));
    // V67: sin reasignar el lienzo si el tamaño no cambia (reasignar borra y cuesta un fotograma entero).
    if (LIGERO && (canvas.width !== cw || canvas.height !== ch)) olvidaHechos();
    if (canvas.width !== cw) canvas.width = cw;
    if (canvas.height !== ch) canvas.height = ch;
    if (canvas.style.width !== '100%') canvas.style.width = '100%';
    if (canvas.style.height !== '100%') canvas.style.height = '100%';
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = touch && qScale < .9 ? 'medium' : 'high';
  }
  // Las imágenes se solicitan al dibujarse. Solo se adelantan la primera página y los protagonistas.
  let loadedWorld = null;
  function enterWorld(id) {
    if (loadedWorld === id) return;
    if (loadedWorld !== null) { if (LZ) for (const im of images.values()) LZ.suelta(im); images.clear(); tinted.clear(); sils.clear(); depthFxCache.clear(); fused.clear(); bgCache.clear(); patchedLayers.clear(); }
    if (loadedWorld !== null) olvidaHechos();
    loadedWorld = id; clearJumpTrail();
  }
  /** V116.4 · Al abrir Zona Cero o Puente Grande, que corren aparte: la memoria del mundo anterior les hace más falta a ellos. */
  function libera() { if (loadedWorld !== null) enterWorld('-'); if (LZ) LZ.vacia(); }
  function entryArt(G) {
    const sc = G.world.scenes[G.tramo], art = sc.map.worldArt;
    const first = sc.index === 0 && G.world.shore ? G.world.shore.file : art ? art.dir + art.pages[0] : sc.file;
    const skin = sc.skin && !sc.artPainted ? SKIN_DIR + sc.skin + '.png' : null;
    const look = outfitFor(sc.theme);
    const main = G.missionId === 'parafalls' ? PARAFALLS_ROBLOX_URLS :
      G.missionId === 'espacial' ? ['assets/production/sofia_astronauta/atlas.png','assets/production/luna_space/atlas.png','assets/production/morita_space/atlas.png'] :
      [ninaSrc('idle_01', look), ninaSrc('air_01', look), ninaSrc('land_01', look), ninaSrc('jump_01', look), ninaSrc('fall_01', look), ninaSrc('jump_00', look), ninaSrc('jump_02', look), ninaSrc('air_02', look), ninaSrc('fall_02', look), ninaSrc('land_00', look), ninaSrc('land_02', look), COMPANIONS.luna.idle[0], COMPANIONS.morita.idle[0]];
    const clouds = G.missionId === 'parafalls' ? [WATERFALL_DIR + 'depth/clouds_back.webp', WATERFALL_DIR + 'depth/clouds_front.webp'] : G.missionId === 'guadalajara' && sc.index === 0 ? [NUBES_SRC] : [];
    const next=[]; for(const j of [G.tramo+1,G.tramo+2]){const nsc=G.world.scenes[j]; if(!nsc)continue; const na=nsc.map&&nsc.map.worldArt; next.push(na?na.dir+na.pages[0]:nsc.file); if(G.missionId==='guadalajara'&&ARENA[nsc.id])next.push(ARENA[nsc.id].src); if(nsc.def&&nsc.def.overlay)next.push(nsc.def.overlay); if(nsc.skin&&!nsc.artPainted)next.push(SKIN_DIR+nsc.skin+'.png');}
    const fin = G.tramo >= G.world.scenes.length - 2 ? finalUrls(G.world) : [];   // V116.3: el piso pintado de la meta, un tramo antes
    return [...new Set([first, G.missionId === 'guadalajara' && ARENA[sc.id] ? ARENA[sc.id].src : null, skin, ...main, ...clouds, ...next, ...fin].filter(Boolean))];
  }
  let warmKey='',warmScheduled=false;
  function warmNextArt(G){
    if(!G||!G.world||warmScheduled)return; const key=G.missionId+':'+G.tramo; if(key===warmKey)return; warmKey=key; warmScheduled=true;
    const run=()=>{warmScheduled=false; const srcs=entryArt(G); preload(srcs,2).catch(()=>{});};
    if(root.requestIdleCallback) root.requestIdleCallback(run,{timeout:1200}); else setTimeout(run,250);
  }
  async function preload(srcs, concurrency = 4, onProgress) {
    const urls = [...new Set(srcs)], results = [];
    const batchSize = Math.max(1, Math.floor(Number(concurrency) || 3));
    let completed = 0;
    for (let i = 0; i < urls.length; i += batchSize) {
      const readyBatch = await Promise.all(urls.slice(i, i + batchSize).map(async src => {
        const im=image(src); const ready = await whenLoaded(im); if(ready&&im.decode&&!im.mapa){try{await im.decode();}catch(_){}} if(ready){try{tintedImage(src,0xffffff,0);}catch(_){}}
        completed++;
        if (typeof onProgress === 'function') onProgress(completed, urls.length);
        return ready;
      }));
      results.push(...readyBatch);
    }
    return results;
  }
  // Resolución adaptativa: el bucle baja la calidad si el dispositivo va lento y la sube si va sobrado.
  function setQuality(q) { q = Math.max(0.55, Math.min(1, q)); if (Math.abs(q - qRes) < 0.02) return false; qRes = q; if (!LIGERO) qScale = q; resize(); return true; }
  function metrics() { return { width: canvas ? canvas.width : cw, height: canvas ? canvas.height : ch, cssWidth: canvas ? canvas.clientWidth : 0, cssHeight: canvas ? canvas.clientHeight : 0, qScale: qRes, efectos: qScale, dibujo: LIGERO ? 'procesador' : 'grafica', dpr }; }

  /* ---------- Primitivas ---------- */
  function rr(x, y, w, h, r) {
    r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
  }
  function fillRR(x, y, w, h, r, color, a = 1) { ctx.globalAlpha = a; ctx.fillStyle = color; rr(x, y, w, h, r); ctx.fill(); ctx.globalAlpha = 1; }
  function fillRect(x, y, w, h, color, a = 1) { ctx.globalAlpha = a; ctx.fillStyle = color; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1; }
  /* V116.4 · Un punto chico (partícula, foco, burbuja) sale de una imagen ya hecha: trazar un círculo con el procesador
     cuesta diez veces más. Los grandes y los de la gráfica se siguen trazando. */
  const puntos = new Map();
  let escala = 1, MK = 1, MX = 0, MY = 0;   // px del lienzo por unidad del mundo y dónde cae el origen, en este cuadro
  function punto(x, y, r, color, a) {
    const q = Math.max(1, Math.round(r * escala * 2)), key = color + q;
    let c = puntos.get(key);
    if (!c) {
      const n = 2 * Math.ceil(q / 2) + 2;
      c = document.createElement('canvas'); c.width = c.height = n;
      const k = c.getContext('2d'); k.fillStyle = color; k.beginPath(); k.arc(n / 2, n / 2, q / 2, 0, Math.PI * 2); k.fill();
      if (puntos.size > 600) puntos.clear();
      puntos.set(key, c);
    }
    const n = c.width / escala;
    ctx.globalAlpha = a; LZ.dibuja.call(ctx, c, x - n / 2, y - n / 2, n, n); ctx.globalAlpha = 1;
  }
  function circle(x, y, r, color, a = 1) { if (LIGERO && ctx.lzListo && r * escala < 9 && r > 0) { punto(x, y, r, color, a); return; } ctx.globalAlpha = a; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
  function ellipse(x, y, rx, ry, color, a = 1) { ctx.globalAlpha = a; ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; }
  function ring(x, y, rx, ry, color, a, lw) { ctx.globalAlpha = a; ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; }
  function line(x1, y1, x2, y2, color, a, lw) { ctx.globalAlpha = a; ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.globalAlpha = 1; }
  function tri(x1, y1, x2, y2, x3, y3, color, a = 1) { ctx.globalAlpha = a; ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; }
  function text(s, x, y, size, color, align = 'center', weight = 900) {
    if (LIGERO && ctx.lzListo && letrero(s, x, y, size, color, align, weight, 0)) return;
    ctx.font = `${weight} ${size}px system-ui,-apple-system,Segoe UI,sans-serif`;
    ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = color; ctx.fillText(s, x, y);
  }

  /* V116.4 · DIBUJO HECHO. Un adorno de muchos trazos (la vía del Metro, una piñata, un puesto) se traza UNA vez en su
     propio lienzo y desde ahí sale de un golpe: había tramos con más de dos mil trazos por cuadro, y cada uno se paga dos
     veces (al pedirlo y al pintarlo). `pinta` lo dibuja alrededor del (0, 0); (x1, y1)–(x2, y2) es lo que ocupa, y `clave`
     lleva todo lo que cambia su aspecto. Lo que se mece o gira sale de unas cuantas posiciones ya hechas (`cuant`). Si a
     `pinta` le falta una imagen devuelve false, y entonces no se guarda. Con la gráfica se traza directo, como siempre. */
  const hechos = new Map(), HECHOS_TOPE = 9e6;   // px guardados como mucho (36 MB)
  let hechosPx = 0, lote = null;
  const cuant = LIGERO ? (v, paso) => Math.round(v / paso) * paso : (v) => v;
  function traza(clave, k, x1, y1, x2, y2, pinta) {
    const X = Math.floor(k * x1) - 1, Y = Math.floor(k * y1) - 1, c = document.createElement('canvas'), main = ctx, l0 = lote;
    c.width = Math.max(1, Math.ceil(k * x2) + 1 - X); c.height = Math.max(1, Math.ceil(k * y2) + 1 - Y);
    let falta = false;
    ctx = c.getContext('2d'); lote = null; ctx.setTransform(k, 0, 0, k, -X, -Y);
    try { falta = pinta() === false; } finally { ctx = main; lote = l0; }
    const p = LZ.recorta(c), e = { k, p, visto: frameNumber, px: 0 };
    for (const q of p) { q.x += X; q.y += Y; e.px += q.w * q.h; }
    if (falta) return e;
    const v = hechos.get(clave); if (v) hechosPx -= v.px;
    hechos.set(clave, e); hechosPx += e.px;
    if (hechosPx > HECHOS_TOPE) limpiaHechos(60);
    return e;
  }
  /** Cambió el mundo o el tamaño del lienzo: nada de lo guardado a la medida vuelve a servir. */
  function olvidaHechos() { if (!LZ) return; LZ.vacia(); hechos.clear(); hechosPx = 0; for (const p of selladas) p.lzSello = null; selladas.clear(); }
  function limpiaHechos(cuadros) { for (const [k, e] of hechos) if (e.visto < frameNumber - cuadros) { hechosPx -= e.px; hechos.delete(k); } }
  function hecho(clave, x, y, x1, y1, x2, y2, pinta) {
    const m = lote || (LIGERO && ctx.lzListo ? ctx.getTransform() : null);
    if (!m || m.b || m.c || !(m.a > 0)) { ctx.save(); ctx.translate(x, y); pinta(); ctx.restore(); return; }
    let e = hechos.get(clave);
    if (!e || e.k !== m.a) e = traza(clave, m.a, x1, y1, x2, y2, pinta);
    e.visto = frameNumber;
    const X = Math.round(m.a * x + m.e), Y = Math.round(m.d * y + m.f);
    if (!lote) ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const q of e.p) { const a = X + q.x, b = Y + q.y; if (a < cw && b < ch && a + q.w > 0 && b + q.h > 0) LZ.dibuja.call(ctx, q.c, a, b); }
    if (!lote) ctx.setTransform(m);
  }
  /** Muchos dibujos hechos seguidos (los banderines de una guirnalda): el lienzo se acomoda una sola vez para todos. Entre
      abrir y cerrar no se dibuja nada más. */
  function abreLote() {
    if (!LIGERO || !ctx.lzListo) return;
    const m = ctx.getTransform();
    if (!m.b && !m.c && m.a > 0) { lote = m; ctx.setTransform(1, 0, 0, 1, 0, 0); }
  }
  function cierraLote() { if (lote) { ctx.setTransform(lote); lote = null; } }
  /** Un letrero que se repite cuadro tras cuadro también sale ya hecho; el que va cambiando (un reloj) se escribe directo. */
  const letras = new Map();
  function letrero(s, x, y, size, color, align, weight, borde) {
    const key = 'T' + size + color + align + weight + '|' + borde + '|' + s, n = letras.get(key);
    if (typeof n !== 'object') {
      if (letras.size > 700) letras.clear();
      if (!(n >= 4)) { letras.set(key, (n || 0) + 1); return false; }
      ctx.font = `${weight} ${size}px system-ui,-apple-system,Segoe UI,sans-serif`;
      const w = ctx.measureText(s).width + size * 0.4 + borde * 2, h = size * 0.85 + borde;
      letras.set(key, align === 'center' ? [-w / 2, -h, w / 2, h] : align === 'right' || align === 'end' ? [-w, -h, size * 0.4 + borde, h] : [-size * 0.4 - borde, -h, w, h]);
      return false;
    }
    hecho(key, x, y, n[0], n[1], n[2], n[3], () => {
      ctx.font = `${weight} ${size}px system-ui,-apple-system,Segoe UI,sans-serif`;
      ctx.textAlign = align; ctx.textBaseline = 'middle';
      if (borde) { ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(10,20,32,0.82)'; ctx.lineWidth = borde * 2; ctx.strokeText(s, 0, 0); }
      ctx.fillStyle = color; ctx.fillText(s, 0, 0);
    });
    return true;
  }
  const hash = (a, b) => (((a * 73856093) ^ (b * 19349663)) >>> 0) % 997;
  const inView = (V, x1, y1, x2, y2) => x2 > V.x1 && x1 < V.x2 && y2 > V.y1 && y1 < V.y2;

  /* ---------- Fondo del mundo ---------- */
  /* V100: fuera drawBuildingFacade, capa de fachadas laterales antigua que ya no se dibujaba. */
  /* Los fondos V53 son imágenes compuestas; V54 las utiliza como capa profunda
     continua, con partículas intermedia y cercana a distinta velocidad. */

  /* ---------- V58 · Fondos del tamaño de todo el nivel ----------
     Cada tramo pinta su fondo de pared a pared del mundo (incluidos los sectores laterales) y en toda su altura.
     Las capas 16:9 aportadas (escuela y Guadalajara) se escalan a la altura de la franja y, si la franja es más ancha,
     se repiten en mosaico espejo (las uniones coinciden). Cada capa se desplaza a su propia velocidad.
     `top` es la mitad alta (trazado original), `bottom` la mitad nueva; null = el fondo propio del nivel. */
  const PXD = 'assets/parallax/';
  // Guadalajara V58.4.1: capas independientes del paquete adaptadas a la escala del renderer vigente.
  // Se usan solo cielo y ciudad lejana; los primeros planos incluyen repisas de otra versión y no coinciden con las colisiones V58.8.1.
  const GDL_V584 = PXD + 'guadalajara_v584/';
  /* V58.8.38: la «ciudad lejana» del paquete es una viñeta (ciudad dentro de una nube con sombra negra translúcida y un
     fleco magenta de recorte). Repetida en espejo dejaba columnas moradas y bordes rosas. Ahora es una franja limpia
     recortada de su interior (576 × 524 px, la ciudad en la mitad baja de la capa): al repetirse queda continua. */
  /* V59.1.0: el cielo de los lados va sin sol. Se repite en mosaico espejado y su sol estaba a 55–95 px de la orilla:
     cada repetición ponía otro sol junto al primero (dos soles a ~150 px en pantalla). En su lugar queda el resplandor
     detrás de las nubes. El cielo de una sola pieza (arriba del primer tramo, drawBackdrop) conserva su sol. */
  const GDL_SKY_TILE = GDL_V584 + '00_cielo_atardecer_sin_sol.webp';
  const GDL = () => [[[GDL_SKY_TILE], 0.16], [[GDL_V584 + '01_ciudad_lejana_franja.webp'], 0.08]];
  // El primer Guadalajara ya trae ciudad/plataformas en su arte central; conservar solo el cielo fuera del panel.
  const GDL_SKY = () => [[[GDL_SKY_TILE], 0.16]];
  const BACKDROPS = {
    // V58.8.30: también en la mitad alta (pintada): a los lados del panel quedaba un relleno gris plano.
    // V58.8.38: la mitad baja (arena del jefe, sin panel pintado) lleva además la ciudad lejana, como los demás tramos.
    // V59.1.0: los tramos con imagen propia y sin arte trazado (colonias de noche, Zapopan, mercado, parque, andén y
    // Jacarandas) ya no llevan aquí el cielo genérico: muestran su imagen completa (ver drawSceneBands).
    guadalajara: { top: GDL_SKY('barrios_inferiores'), bottom: GDL('barrios_inferiores') },
    azoteas: { top: GDL('azoteas'), bottom: GDL('azoteas') },
    centro_historico: { top: GDL('mercado_parque'), bottom: GDL('mercado_parque') },
    portales: { top: GDL('mercado_parque'), bottom: GDL('mercado_parque') }
  };
  /* SOFT_FX (V58.8.35): las capas de ambiente difusas (atmósfera y vegetación de las cascadas, plancton y burbujas
     del canal) se amplían ×3–6 desde lienzos a media resolución. Con suavizado bilineal cuestan la mitad que con el
     bicúbico y no se distinguen en pantalla (diferencia p99 = 2/255): cascadas medias 42–50 → 59 cuadros/s y el doble
     con CPU lenta. Las capas nítidas (estrellas, láminas pintadas, personajes) conservan el suavizado alto. */
  const WATERFALL_DIR = 'assets/scenes/waterfalls/parafalls_v2/';
  const waterfallDepth = (page) => ({
    dir: WATERFALL_DIR,
    // Cada página conserva sus dos planos RGBA originales: atmósfera lenta y vegetación frontal ligeramente cercana.
    fx: [
      { f: 0.18, zone: [0, 1], soft: true, layers: [[`depth/atmosphere_0${page}.webp`, 0.65]] },
      { f: 1.08, near: true, zone: [0, 1], soft: true, layers: [[`depth/foreground_0${page}.webp`, 0.82]] }
    ],
    above: '#2684d3', below: '#10384b',
    clouds: true,   // V60.1: banco de nubes en las uniones (ver cloudBank)
    topCap: true    // V60.1: cielo arriba de la primera lámina con el color de su borde alto (ver topCap)
  });
  /* ---------- V58.8.42 · El mar de tres láminas: la isla, la ciudad hundida y el abismo ----------
     Páginas completas fijas al mundo (abyss_v7) con el trazado original encima; las repisas pintadas son la ruta
     física. Ambiente: solo partículas transparentes (plancton y burbujas) y solo bajo el agua: cada tramo dice desde
     dónde (`worldArt.fxFrom`; la isla no lleva). La geometría (ancho, alto, px por unidad) viene del mapa (worldArt). */
  const DEPTH_ART = {
    submarino: {
      dir: PXD + 'marino/depth_v4/',
      fx: [
        { f: 0.24, zone: [0, 1], tile: 520, soft: true, layers: [['layers/05_plancton_flotante.png', 0.5]] },
        { f: 0.76, zone: [0, 1], tile: 680, soft: true, layers: [['layers/06_burbujas_ligeras.png', 0.42]] }
      ],
      above: '#438efa', below: '#093d7c'
    },
    // Luna V5: páginas de 1680 px (solo la franja central es nítida y es la que queda dentro del mundo; ver
    // LUNAR_ART.x0). Sus capas miden 1024 × 768 y están hechas para repetirse: van en mosaico y solo en su zona
    // (cielo arriba; polvo y luz de cristales en las cavernas). Planetas y naves no van como capa: el cielo pintado ya
    // los trae; el OVNI de la capa de naves se usa como plataforma (aspecto 'nave').
    espacial: {
      dir: PXD + 'espacial/depth_v5/',
      fx: [
        // V60.3: sin la capa de «basura y meteoritos» (polígonos grises translúcidos): los asteroides los dibuja depth_layers.js.
        { f: 0.12, zone: [0, 0.125], tile: 760, layers: [['layers/01_estrellas_lejanas.png', 0.61]] },
        { f: 0.4, zone: [0.3, 1], tile: 820, layers: [['layers/06_polvo_caverna.png', 0.45]] },
        { f: 0.62, near: true, zone: [0.33, 1], tile: 1500, layers: [['layers/07_luz_cristales.png', 0.3]] }
      ],
      above: '#1c2141', below: '#32455c'
    },
    cascadas_01: waterfallDepth(1), cascadas_02: waterfallDepth(2), cascadas_03: waterfallDepth(3),
    // Escuela Benito Juárez (misión 1): tres láminas apiladas, sin capas de ambiente (sus capas de árboles
    // translúcidos se encimaban sobre la fachada y no aportaban).
    // V116.3: `clouds`, el mismo banco de nubes de las Cascadas entre un patio y el cielo del siguiente (era un corte recto).
    escuela: { dir: '', fx: [], above: '#2181c7', below: '#353c42', ambient: 'escuela', clouds: true }   // V71: ambiente procedural cacheado (polvo/luciérnagas de noche)
  };
  // Sprites recortados de las capas V5 (px de la capa): OVNI de 04_naves_satelites.
  const UFO = { src: PXD + 'espacial/depth_v5/layers/04_naves_satelites.png', box: [590, 72, 289, 106], rim: 0.42 };
  const hexA = (h, a) => `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},${a})`;
  const depthCfg = (sc) => (sc && sc.map && sc.map.worldArt && DEPTH_ART[sc.theme]) || null;
  // Páginas de todos los mundos pintados (de los mapas) y capas de ambiente (de DEPTH_ART).
  function depthUrls() {
    const out = new Set(), L = NS.LEVELS || {};
    const maps = [L.SUBMARINO_MAP, L.ESPACIAL_MAP, ...(L.LEVEL_SEQUENCE || []).map((d) => d.map),
      ...(L.MISSIONS || []).flatMap((m) => m.levels.map((d) => d.map))];
    for (const m of maps) if (m && m.worldArt) for (const p of m.worldArt.pages) out.add(m.worldArt.dir + p);
    for (const c of Object.values(DEPTH_ART)) for (const g of c.fx) for (const [src] of g.layers) out.add(c.dir + src);
    return [...out];
  }
  // Planos de ambiente fundidos (por tema). Las capas originales se sueltan al terminar (memoria en Android).
  const depthFxCache = new Map();
  function depthFx(theme, cfg) {
    let st = depthFxCache.get(theme);
    if (st) return st.groups;
    st = { groups: null };
    depthFxCache.set(theme, st);
    if (typeof Image !== 'function' || typeof document === 'undefined') return null;
    const load = (src) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = cfg.dir + src; });
    Promise.all(cfg.fx.map((g) => Promise.all(g.layers.map(([src]) => load(src))))).then((sets) => {
      st.groups = sets.map((ims, gi) => {
        const g = cfg.fx[gi], first = ims.find(Boolean);
        if (!first) return null;
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(first.naturalWidth / 2)); c.height = Math.max(1, Math.round(first.naturalHeight / 2));
        const x = c.getContext('2d');
        ims.forEach((im, i) => { if (im) { x.globalAlpha = g.layers[i][1]; x.drawImage(im, 0, 0, c.width, c.height); } });
        return { canvas: fija(c), f: g.f, near: !!g.near, zone: g.zone || null, tile: g.tile || 0, soft: !!g.soft };
      }).filter(Boolean);
    });
    return null;
  }
  /* Plano de ambiente en mosaico, solo dentro de su zona (fracciones del alto del tramo), con paralaje propio. */
  // `c`: contexto donde se pinta (V58.8.42: el mar pinta sus capas suaves en la capa de luz a media resolución).
  function drawDepthTiles(g, G, sc, B, xx1, xx2, yy1, yy2, c = ctx) {
    const zy1 = sc.startY + sc.drawH * g.zone[0], zy2 = sc.startY + sc.drawH * g.zone[1];
    const y1 = Math.max(yy1, zy1), y2 = Math.min(yy2, zy2);
    if (y2 <= y1 || xx2 <= xx1) return;
    const tw = g.tile, th = tw * g.canvas.height / g.canvas.width;
    const ox = B.x1 + (G.cam.x - B.x1) * (1 - g.f), oy = zy1 + (G.cam.y - zy1) * (1 - g.f);
    const sx = xx1 - ((((xx1 - ox) % tw) + tw) % tw), sy = y1 - ((((y1 - oy) % th) + th) % th);
    c.save(); c.beginPath(); c.rect(xx1, y1, xx2 - xx1, y2 - y1); c.clip();
    if (g.soft) c.imageSmoothingQuality = 'low';   // V58.8.35: plancton/burbujas ampliados ×4 (ver SOFT_FX)
    for (let y = sy; y < y2; y += th) for (let x = sx; x < xx2; x += tw) c.drawImage(g.canvas, x, y, tw + 0.5, th + 0.5);
    c.restore();
  }
  /* Grietas en la roca pintada (luna): pozo oscuro con bordes quebrados, brillo de cristal y polvo que cae. */
  function drawCracks(G, V, T) {
    for (const c of G.world.cracks || []) {
      if (c.x2 < V.x1 || c.x1 > V.x2 || c.y2 < V.y1 || c.y1 > V.y2) continue;
      const w = c.x2 - c.x1, h = c.y2 - c.y1, n = 7;
      const edge = (k, side) => (side < 0 ? c.x1 : c.x2) - side * (((k * 7919) % 5) + (k % 2 ? 3 : 0));
      ctx.save(); ctx.beginPath();
      for (let k = 0; k <= n; k++) { const y = c.y1 + (h * k) / n; if (k) ctx.lineTo(edge(k, -1), y); else ctx.moveTo(edge(k, -1), y); }
      for (let k = n; k >= 0; k--) ctx.lineTo(edge(k + 2, 1), c.y1 + (h * k) / n);
      ctx.closePath();
      const g = ctx.createLinearGradient(c.x1, 0, c.x2, 0);
      g.addColorStop(0, 'rgba(10,6,24,0.97)'); g.addColorStop(0.5, 'rgba(26,14,52,0.93)'); g.addColorStop(1, 'rgba(10,6,24,0.97)');
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = 'rgba(176,132,255,0.55)'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.restore();
      // Bordes de roca quebrada a cada lado (no un puente encima) y luz de la ciudad que asoma abajo.
      for (const [ex, dir] of [[c.x1, 1], [c.x2, -1]]) tri(ex - dir * 7, c.y1 - 2, ex + dir * 6, c.y1 - 1, ex - dir * 4, c.y1 + 9, '#a9aec4', 0.9);
      const gl = ctx.createLinearGradient(0, c.y2 - 40, 0, c.y2);
      gl.addColorStop(0, 'rgba(150,110,255,0)'); gl.addColorStop(1, 'rgba(150,110,255,0.45)');
      ctx.fillStyle = gl; ctx.fillRect(c.x1 + 3, c.y2 - 40, w - 6, 40);
      for (let i = 0; i < 4; i++) {
        const k = ((T * 0.6 + i * 0.29) % 1), px = c.x1 + w * (0.2 + i * 0.2);
        circle(px, c.y1 + k * h, 1.6, '#d7c8ff', 0.7 * (1 - k));
      }
    }
  }
  /* V60.1 · Lados de una lámina más angosta que la vista. La cámara ya no pasa de los muros en los mundos pintados
     (game.js · cameraBounds), pero Parafalls mide 926 u y hay vistas más anchas: un teléfono acostado (844 × 390 ve
     ~1020 u) o una pantalla 21:9. Ahí se veía el muro: una franja oscura lisa a cada lado. Ahora la lámina sigue en
     espejo (la columna del borde queda junto al borde: no hay corte) y edgeShade la oscurece hacia afuera, para que se
     lea como el final del tramo y no como más camino. Solo el lado que de verdad asoma en pantalla. */
  const paintedWorld = (W) => !!(W.scenes && W.scenes.length && W.scenes.every((S) => depthCfg(S)));
  let enLosetas = false;   // V116.4: en este cuadro el mundo pintado salió por losetas (con sus velos ya puestos)
  let horno = false;   // V116.4: se está pintando una loseta (fija al mundo): los lados van siempre y nada late
  const sideOut = (G, l, r) => horno ? [true, true] : [l - G.cam.x > 0.5, G.cam.x + G.view.w - r > 0.5];
  function mirrorSides(G, im, A, dx, k, y1, sh, sy, V) {
    const ssx = im.naturalWidth / A.width, ssy = im.naturalHeight / A.pageH, dw = A.width * k, out = sideOut(G, dx, dx + dw);
    for (const side of [-1, 1]) {
      if (!out[side < 0 ? 0 : 1]) continue;
      const edge = side < 0 ? dx : dx + dw, w = Math.min(dw, side < 0 ? edge - V.x1 : V.x2 - edge);
      if (w <= 0) continue;
      const cols = w / k;
      ctx.save(); ctx.translate(edge, 0); ctx.scale(-1, 1);
      if (side < 0) ctx.drawImage(im, 0, sy * ssy, cols * ssx, sh * ssy, 0, y1, w, sh * k);
      else ctx.drawImage(im, (A.width - cols) * ssx, sy * ssy, cols * ssx, sh * ssy, -w, y1, w, sh * k);
      ctx.restore();
    }
  }
  /* V60.1 · Banco de nubes en las uniones de Parafalls. Cada cascada es una pintura aparte: la de arriba acaba en su
     poza y la siguiente empieza en cielo abierto; antes las unía una bruma azul al 62 % y se seguía viendo un corte
     recto a lo ancho. Ahora una capa de nubes tapa la unión: casi toda hacia abajo, en el cielo de la lámina siguiente,
     porque la salida del tramo está 11 u arriba de la unión y tiene que seguir viéndose. Se pinta una vez, a media
     resolución (las nubes son suaves), y se reutiliza: un drawImage por unión a la vista. */
  const CLOUD_UP = 40, CLOUD_DOWN = 110, CLOUD_RES = 0.5, CLOUD_PAD = 320;
  let cloudCv = null;
  const rnd = (k, s) => hash(k, s) / 997;
  function puff(x, cx, cy, r, a) {
    const rg = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    rg.addColorStop(0, `rgba(255,255,255,${a})`); rg.addColorStop(0.58, `rgba(246,251,255,${a * 0.86})`); rg.addColorStop(1, 'rgba(240,248,255,0)');
    x.fillStyle = rg; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
  }
  function cloudBank(B) {
    const x1 = B.x1 - CLOUD_PAD, x2 = B.x2 + CLOUD_PAD;
    if (cloudCv && cloudCv.x1 === x1 && cloudCv.x2 === x2) return cloudCv;
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas'), H = CLOUD_UP + CLOUD_DOWN;
    c.width = Math.ceil((x2 - x1) * CLOUD_RES); c.height = Math.ceil(H * CLOUD_RES);
    const x = c.getContext('2d');
    x.setTransform(CLOUD_RES, 0, 0, CLOUD_RES, -x1 * CLOUD_RES, CLOUD_UP * CLOUD_RES);   // y = 0 en la unión
    const st = (y) => (y + CLOUD_UP) / H;
    // Cuerpo de la banda: su borde alto (de -3 a +7 u) queda debajo de los bultos, así no se lee una línea recta.
    const g = x.createLinearGradient(0, -CLOUD_UP, 0, CLOUD_DOWN);
    g.addColorStop(0, 'rgba(236,246,255,0)'); g.addColorStop(st(-3), 'rgba(236,246,255,0)');
    g.addColorStop(st(7), 'rgba(236,246,255,0.72)'); g.addColorStop(st(20), 'rgba(232,243,255,0.42)');
    g.addColorStop(st(42), 'rgba(226,239,255,0.18)'); g.addColorStop(st(72), 'rgba(220,235,255,0.06)'); g.addColorStop(1, 'rgba(220,235,255,0)');
    x.fillStyle = g; x.fillRect(x1, -CLOUD_UP, x2 - x1, H);
    // Silueta de nube (V60.1, segunda pasada): bultos grandes que tapan la unión y, encima, bultos chicos de altura y
    // paso irregulares. La cresta sube como mucho ~20 u: el piso pintado de la salida del tramo 1 está a 11 u y sigue
    // viéndose a través del borde suave. Deterministas (hash), se pintan una vez.
    for (let k = 0, px = x1; px < x2; k++, px += 20 + rnd(k, 3) * 14) puff(x, px, 7 + rnd(k, 29) * 7, 17 + rnd(k, 7) * 12, 0.88);
    for (let k = 0, px = x1; px < x2; k++, px += 13 + rnd(k, 41) * 22) {
      if (rnd(k, 43) < 0.22) continue;   // huecos: la cresta baja ahí
      const r = 8 + rnd(k, 47) * 9;
      puff(x, px + rnd(k, 53) * 8, -3 - rnd(k, 59) * 7 + r * 0.35, r, 0.62 + rnd(k, 61) * 0.25);
    }
    /* V116.5 · Nubes sueltas de varios tamaños colgando de la unión: la banda pareja se leía como una franja blanca de lado a lado. */
    for (let k = 0, px = x1 - 40; px < x2; k++, px += 120 + rnd(k, 67) * 170) {
      const cx = px + 60, cy = 20 + rnd(k, 71) * 34, R = 24 + rnd(k, 73) * 20;
      for (let j = 0; j < 9; j++) { const u = j / 8 * 2 - 1, q = R * (1 - u * u * 0.62) * (0.8 + rnd(k * 9 + j, 79) * 0.4); puff(x, cx + u * R * 2.3, cy - q * 0.28, q, 0.6); }
    }
    cloudCv = { c: fija(c), x1, x2 };
    return cloudCv;
  }
  /* V60.1 · Cielo arriba de la primera lámina de Parafalls. Al empezar, la cámara se asoma ~56 u por encima del dibujo
     y ahí había un relleno azul liso (#2684d3) con un borde recto contra el cielo pintado, más claro (#429cfe de media
     en sus 4 filas de arriba). Ahora: el perfil de color del 2 % de arriba de la lámina, promediado en 8 tramos a lo
     ancho (sigue los cambios grandes del cielo pintado de izquierda a derecha; con 48 tramos se veían rayas verticales),
     estirado hacia arriba y oscureciéndose poco a poco hacia el color de borde; el borde alto del dibujo se funde hacia
     ese perfil en TOP_FADE u. No se usa espejo (el avión saldría de cabeza). Se compone una vez por lámina en un lienzo
     de 64 × 64; un drawImage (más los lados en espejo si la vista es más ancha que la lámina). Sin getImageData:
     funciona aunque el lienzo quede «manchado» (file://). Se pinta después de las capas de ambiente de la cascada, que
     solo cubren la lámina (si no, el escalón seguía ahí). */
  const TOP_UP = 260, TOP_FADE = 90, TOP_PROFILE = 8, TOP_COLS = 64, TOP_ROWS = 64;
  const topCapCache = new Map();
  function topCap(im, cfg) {
    let t = topCapCache.get(im);
    if (t) return t;
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = TOP_COLS; c.height = TOP_ROWS;
    const x = c.getContext('2d'), rows = Math.max(4, Math.round(im.naturalHeight * 0.02));
    // Perfil: primero a 256 × 4 (reducción suave) y luego a TOP_COLS × 1, estirado a todo el alto del lienzo.
    const m = document.createElement('canvas'); m.width = 256; m.height = 4;
    const mx = m.getContext('2d'); mx.imageSmoothingQuality = 'high';
    mx.drawImage(im, 0, 0, im.naturalWidth, rows, 0, 0, 256, 4);
    const pf = document.createElement('canvas'); pf.width = TOP_PROFILE; pf.height = 1;
    const px = pf.getContext('2d'); px.imageSmoothingQuality = 'high';
    px.drawImage(m, 0, 0, 256, 4, 0, 0, TOP_PROFILE, 1);
    // 8 tramos ampliados a 64 columnas con interpolación alta: con la lineal se veían bandas verticales tenues.
    x.imageSmoothingQuality = 'high';
    x.drawImage(pf, 0, 0, TOP_PROFILE, 1, 0, 0, TOP_COLS, 1);
    // Estirar la fila sin suavizado: con él, Chromium mezcla las filas transparentes y el borde de abajo quedaba con
    // alfa 0,8 (se seguía viendo el escalón contra el dibujo).
    x.imageSmoothingEnabled = false;
    x.drawImage(c, 0, 0, TOP_COLS, 1, 0, 0, TOP_COLS, TOP_ROWS);
    x.imageSmoothingEnabled = true;
    // Hacia arriba, el color de borde del mundo (cielo más profundo); abajo, transparente sobre el borde del dibujo.
    const H = TOP_UP + TOP_FADE, ys = (u) => u / H;
    const sky = x.createLinearGradient(0, 0, 0, TOP_ROWS);
    sky.addColorStop(0, hexA(cfg.above, 0.7)); sky.addColorStop(ys(TOP_UP * 0.7), hexA(cfg.above, 0)); sky.addColorStop(1, hexA(cfg.above, 0));
    x.fillStyle = sky; x.fillRect(0, 0, TOP_COLS, TOP_ROWS);
    x.globalCompositeOperation = 'destination-in';
    const fade = x.createLinearGradient(0, 0, 0, TOP_ROWS);
    fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(ys(TOP_UP), 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = fade; x.fillRect(0, 0, TOP_COLS, TOP_ROWS);
    t = fija(c); topCapCache.set(im, t);
    return t;
  }
  function drawTopCap(G, sc, cfg, V) {
    const A = sc.map.worldArt, k = sc.scale * A.px, y0 = sc.startY;
    if (V.y1 >= y0 + TOP_FADE || V.y2 < y0 - TOP_UP) return;
    const im = image(A.dir + A.pages[0]);
    if (!ready(im)) return;
    const cap = topCap(im, cfg);
    if (!cap) return;
    const dx = sc.x0 - (A.x0 || 0) * k, dw = A.width * k, y1 = y0 - TOP_UP, h = TOP_UP + TOP_FADE;
    const q0 = ctx.imageSmoothingQuality; ctx.imageSmoothingQuality = 'low';
    ctx.drawImage(cap, dx, y1, dw, h);
    const out = sideOut(G, dx, dx + dw);
    for (const side of [-1, 1]) {
      if (!out[side < 0 ? 0 : 1]) continue;
      const edge = side < 0 ? dx : dx + dw, w = Math.min(dw, side < 0 ? edge - V.x1 : V.x2 - edge);
      if (w <= 0) continue;
      const cols = TOP_COLS * w / dw;
      ctx.save(); ctx.translate(edge, 0); ctx.scale(-1, 1);
      if (side < 0) ctx.drawImage(cap, 0, 0, cols, TOP_ROWS, 0, y1, w, h);
      else ctx.drawImage(cap, TOP_COLS - cols, 0, cols, TOP_ROWS, -w, y1, w, h);
      ctx.restore();
    }
    ctx.imageSmoothingQuality = q0;
  }
  function drawCloudBank(B, y, V) {
    if (y + CLOUD_DOWN < V.y1 || y - CLOUD_UP > V.y2) return;
    const cb = cloudBank(B);
    if (cb) ctx.drawImage(cb.c, cb.x1, y - CLOUD_UP, cb.x2 - cb.x1, CLOUD_UP + CLOUD_DOWN);
  }
  const SIDE_IN = 30, SIDE_OUT = 120;
  const WALL_SHADE = 50;   // V60.1: muros de Guadalajara (la cámara se asoma 50 u; ver drawSolids)
  function edgeShade(G, l, r, y1, y2, V, sideOutU = SIDE_OUT) {
    if (y2 <= y1) return;
    const out = sideOut(G, l, r);
    for (const side of [-1, 1]) {
      if (!out[side < 0 ? 0 : 1]) continue;
      const edge = side < 0 ? l : r, a = edge - side * SIDE_IN, b = edge + side * sideOutU;
      const g = ctx.createLinearGradient(a, 0, b, 0);
      g.addColorStop(0, 'rgba(6,10,18,0)'); g.addColorStop(SIDE_IN / (SIDE_IN + sideOutU), 'rgba(6,10,18,0.12)'); g.addColorStop(1, 'rgba(6,10,18,0.85)');
      ctx.fillStyle = g;
      const x1 = side < 0 ? V.x1 : a, x2 = side < 0 ? a : V.x2;
      if (x2 > x1) ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
    }
  }
  const _depthGradCache = { ctx: null, map: new Map() };
  function cachedDepthGrad(key, mk) {
    if (_depthGradCache.ctx !== ctx) { _depthGradCache.ctx = ctx; _depthGradCache.map.clear(); }
    let g = _depthGradCache.map.get(key);
    if (!g) {
      g = mk();
      if (_depthGradCache.map.size > 48) _depthGradCache.map.clear();
      _depthGradCache.map.set(key, g);
    }
    return g;
  }

  /* Dibuja los tramos pintados de una pieza (mar, Luna, escuela). Devuelve true si TODOS los tramos lo son (entonces
     no hace falta el fondo por franjas); los tramos sin lámina los sigue dibujando drawSceneBands. */

  /* V71 · Suelo y ambiente texturizados para los mundos de lámina (escuela, espacio, Parafalls, mar):
     abajo/arriba de la lámina ya no hay banda plana de color; hay calle/cancha, suelo lunar con
     cristales, niebla con vegetación o fondo marino, en mosaico cacheado con paralaje. La escuela
     suma ambiente ligero (polvo y luciérnagas de la posada nocturna) sin tapar la fachada. */
  const depthGroundCache = new Map();
  function depthGroundSprite(theme) {
    if (depthGroundCache.has(theme)) return depthGroundCache.get(theme);
    let cv = null;
    if (typeof document !== 'undefined') {
      cv = document.createElement('canvas'); cv.width = 640; cv.height = 320;
      const x = cv.getContext('2d');
      let seed = 13; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      const ell = (cx, cy, rx, ry, c, a) => { x.globalAlpha = a; x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1; };
      if (theme === 'escuela') {
        x.fillStyle = '#2e3d4a'; x.fillRect(0, 0, 640, 320);
        for (let ry = 0; ry < 8; ry++) for (let rx = 0; rx < 11; rx++) ell(rx * 62 + (ry % 2) * 31, 20 + ry * 40, 30, 16, ry % 2 ? '#3a4c5c' : '#42566a', 0.9);
        x.fillStyle = '#c9d4dc'; x.globalAlpha = 0.5; x.fillRect(0, 148, 640, 6); x.globalAlpha = 1;   // línea de cancha
        x.strokeStyle = '#c9d4dc'; x.globalAlpha = 0.4; x.lineWidth = 5;
        x.beginPath(); x.arc(320, 151, 74, 0, Math.PI * 2); x.stroke(); x.globalAlpha = 1;
        for (let i = 0; i < 26; i++) ell(rnd() * 640, rnd() * 320, 16 + rnd() * 30, 5, '#5a6a72', 0.35);
        for (let i = 0; i < 40; i++) ell(rnd() * 640, rnd() * 320, 3, 2, '#8a9a6a', 0.6);               // hojas
      } else if (theme === 'espacial') {
        const g = x.createLinearGradient(0, 0, 0, 320); g.addColorStop(0, '#232a4a'); g.addColorStop(1, '#12162e');
        x.fillStyle = g; x.fillRect(0, 0, 640, 320);
        for (let i = 0; i < 170; i++) ell(rnd() * 640, rnd() * 320, 0.9 + rnd() * 1.8, 0.9 + rnd() * 1.8, i % 6 ? '#dfe8ff' : '#c9b8ff', 0.3 + rnd() * 0.6);
        for (let i = 0; i < 14; i++) { const cx = rnd() * 640, cy = 190 + rnd() * 120, h = 26 + rnd() * 54;   // cristales
          x.globalAlpha = 0.85; x.fillStyle = i % 2 ? '#8a6ae0' : '#5ec8d8';
          x.beginPath(); x.moveTo(cx - 9, cy); x.lineTo(cx, cy - h); x.lineTo(cx + 9, cy); x.closePath(); x.fill(); x.globalAlpha = 1;
          ell(cx, cy + 4, 26, 6, '#7a5ae0', 0.25); }
        for (let i = 0; i < 12; i++) ell(rnd() * 640, 240 + rnd() * 76, 30 + rnd() * 60, 10, '#3a4266', 0.7);  // roca lunar
      } else if (theme && theme.startsWith('cascadas')) {
        const g = x.createLinearGradient(0, 0, 0, 320); g.addColorStop(0, '#2a5a6e'); g.addColorStop(1, '#17384a');
        x.fillStyle = g; x.fillRect(0, 0, 640, 320);
        for (let i = 0; i < 26; i++) ell(rnd() * 640, rnd() * 200, 60 + rnd() * 90, 18 + rnd() * 22, '#d8f0f4', 0.10 + rnd() * 0.14); // niebla
        for (let i = 0; i < 30; i++) { const cx = rnd() * 640, cy = 210 + rnd() * 104;                        // vegetación
          ell(cx, cy, 34 + rnd() * 30, 16, i % 3 ? '#2e6e4a' : '#3d8a5c', 0.9);
          ell(cx - 14, cy - 12, 20, 11, '#4cae72', 0.8); }
        for (let i = 0; i < 36; i++) ell(rnd() * 640, 150 + rnd() * 160, 8 + rnd() * 18, 3, '#bfe8f0', 0.35); // espuma
      } else {
        const g = x.createLinearGradient(0, 0, 0, 320); g.addColorStop(0, '#0e3a5e'); g.addColorStop(1, '#071f3a');
        x.fillStyle = g; x.fillRect(0, 0, 640, 320);
        for (let i = 0; i < 90; i++) ell(rnd() * 640, rnd() * 320, 1.6, 1.6, '#bfe8f4', 0.25 + rnd() * 0.4);
        for (let i = 0; i < 16; i++) ell(rnd() * 640, 240 + rnd() * 76, 36 + rnd() * 40, 14, i % 3 ? '#1d5a6e' : '#2a7a72', 0.85);
      }
      const fade = x.createLinearGradient(0, 0, 0, 70);
      fade.addColorStop(0, 'rgba(6,10,20,0.75)'); fade.addColorStop(1, 'rgba(6,10,20,0)');
      x.fillStyle = fade; x.fillRect(0, 0, 640, 70);
    }
    depthGroundCache.set(theme, fija(cv));
    return cv;
  }
  function drawDepthGround(theme, G, x1, y1, x2, y2) {
    const spr = depthGroundSprite(theme);
    if (!spr || x2 <= x1 || y2 <= y1) return;
    ctx.save(); ctx.beginPath(); ctx.rect(x1, y1, x2 - x1, y2 - y1); ctx.clip();
    const ox = horno ? -(((x1 % 640) + 640) % 640) + 640 : -(((G.cam.x * 0.55) % 640) + 640) % 640;   // V116.4: en loseta, fijo al mundo
    for (let y = y1; y < y2; y += 320) for (let x = x1 + ox - 640; x < x2; x += 640) ctx.drawImage(spr, x, y);
    ctx.restore();
  }
  function drawDepthArt(G, V) {
    const W = G.world, list = W.scenes.filter((sc) => depthCfg(sc));
    if (!list.length) return false;
    const last = W.scenes[W.scenes.length - 1];
    bajoListo = !!depthCfg(last) && !W.schoolMission && !!bajoDe(last) && ropt.depthPages !== false && ready(image(last.map.worldArt.dir + last.map.worldArt.pages[last.map.worldArt.pages.length - 1]));
    if (mundoPorLosetas(G, V, list)) return true;
    pintaMundo(G, V, list);
    /* V100: fuera la capa de ambiente en mosaico (polvo/luciérnagas/plancton) sobre la lámina verdadera; quedan depthFx y DepthLayers. */
    if (schoolAtNight(W)) gradeNight(V);
    drawPatioVivo(G, V);   // V96: luz de posada del patio, tras plataformas y personajes
    return list.length === W.scenes.length;
  }
  /* V116.4 · Un mundo pintado (escuela, Submarino, Luna, Cascadas) no cambia mientras se juega: láminas, lados en espejo,
     sombras, uniones, la noche y las luces del patio van pegados al mundo. Se guarda ya terminado, por losetas, y en cada
     cuadro solo se copian las que se ven (antes se reescalaba y se volvía a teñir la pantalla entera cada vez: hasta 12 ms). */
  function mundoPorLosetas(G, V, list) {
    const W = G.world, m = ctx.getTransform();
    enLosetas = false;
    if (!LIGERO || list.length !== W.scenes.length || ropt.depthPages === false || m.b || m.c || !(m.a > 0)) return false;
    let listas = 0;
    for (const sc of list) {   // las láminas a la vista (y la que sigue) se piden aquí: así no se sueltan de la memoria
      if (sc.endY < V.y1 - 2 || sc.startY > V.y2 + 140) continue;
      const A = sc.map.worldArt, alto = A.pageH * sc.scale * A.px, de = (y) => Math.max(0, Math.min(A.pages.length - 1, Math.floor((y - sc.startY) / alto)));
      let falta = false;
      for (let i = de(V.y1); i <= de(V.y2 + 140); i++) if (ready(image(A.dir + A.pages[i]))) listas++; else if (i <= de(V.y2)) falta = true;
      if (sc.startY <= V.y2 + 2) sc.missingArt = falta;
    }
    const k = m.a, clave = 'mundo|' + G.missionId + '|' + W.scenes.map((s) => s.id + s.startY).join() + '|' + k.toFixed(6) + (schoolAtNight(W) ? '|n' : '');
    LZ.pon(ctx, LZ.capa(clave, 256, 256, true), Math.round(m.e), Math.round(m.f), 0, 0, cw, ch, (x, X, Y, w, h) => {
      const main = ctx, M = 3; ctx = x; horno = true; faltaLamina = false;
      try {
        x.setTransform(k, 0, 0, k, -X, -Y);
        const v = { x1: (X - M) / k, y1: (Y - M) / k, x2: (X + w + M) / k, y2: (Y + h + M) / k };
        pintaMundo(G, v, list);
        if (schoolAtNight(W)) gradeNight(v);
        drawPatioVivo(G, v);
        for (const z of W.waters || []) if (z.breach || z.painted) { veloDelMar(z); if (z.sea) hondura(z); }
      } finally { ctx = main; horno = false; }
      return !faltaLamina;
    });
    enLosetas = true;
    if (schoolAtNight(W)) LZ.franjas(ctx, 'rgb(4,8,26)', NIGHT_GRADE.sky, 0, 0, m.d * V.y1 + m.f, cw, m.d * (V.y1 + (V.y2 - V.y1) * 0.6) + m.f);
    return true;
  }
  /** El tinte de estar sumergida, según lo hondo (antes teñía la pantalla entera en cada cuadro). */
  function hondura(z) {
    const g = ctx.createLinearGradient(0, z.y, 0, z.y + 260);
    g.addColorStop(0, 'rgba(11,93,120,0.05)'); g.addColorStop(1, 'rgba(11,93,120,0.13)');
    ctx.fillStyle = g; ctx.fillRect(z.x1, z.y, z.x2 - z.x1, z.y2 - z.y);
  }
  let faltaLamina = false;   // a la loseta que se pinta le faltó una lámina: se rehace en el cuadro siguiente
  function pintaMundo(G, V, list) {
    const W = G.world;
    const first = W.scenes[0], last = W.scenes[W.scenes.length - 1], B = W.bounds;
    if (horno) for (const [sc, n, cerca] of [[first, 0, V.y1 < first.startY + 160], [last, -1, V.y2 > last.endY - 160]]) {   // el remate de arriba y lo de abajo salen de la primera y la última lámina
      const A = cerca && sc.map.worldArt; if (A && !ready(image(A.dir + A.pages[n < 0 ? A.pages.length - 1 : n]))) faltaLamina = true;
    }
    const c0 = depthCfg(first), c1 = depthCfg(last);
    // Arriba y abajo de las láminas: su propio color de borde (la cámara puede asomarse por encima del inicio).
    // V60.1: con topCap (Parafalls) el remate tapa TOP_UP u arriba de la lámina: el relleno solo hace falta más arriba.
    const capTop = c0 && c0.topCap && ropt.depthPages !== false && ready(image(first.map.worldArt.dir + first.map.worldArt.pages[0])) ? first.startY - TOP_UP + 1 : first.startY;
    if (c0 && V.y1 < capTop) {
      const colTop = first.theme === 'escuela' ? '#22538a' : c0.above;
      const sky = cachedDepthGrad('sky|' + first.startY + '|' + colTop + '|' + c0.above, () => {
        const g = ctx.createLinearGradient(0, first.startY - 350, 0, first.startY);
        g.addColorStop(0, colTop); g.addColorStop(1, c0.above);
        return g;
      });
      ctx.fillStyle = sky; ctx.fillRect(V.x1, V.y1, V.x2 - V.x1, capTop - V.y1 + 1);
      if(W.schoolMission){const A=first.map.worldArt,im=image(A.dir+A.pages[0]),k=first.scale*A.px,dx=first.x0-(A.x0||0)*k;if(ready(im))ctx.drawImage(im,0,0,im.naturalWidth,Math.max(1,im.naturalHeight/A.pageH),dx,V.y1,A.width*k,first.startY-V.y1+1);}
    }
    if (c1 && V.y2 > last.endY && !bajoListo) { drawDepthGround(last.theme, G, V.x1, last.endY - 1, V.x2, V.y2); }   // V71: suelo texturizado, no banda plana
    for (const sc of list) {
      if (sc.endY < V.y1 - 2 || sc.startY > V.y2 + 2) continue;
      const cfg = depthCfg(sc), A = sc.map.worldArt, k = sc.scale * A.px;
      const dhPage = A.pageH * k;
      const pageAt = (y) => Math.max(0, Math.min(A.pages.length - 1, Math.floor((y - sc.startY) / dhPage)));
      const from = pageAt(V.y1), to = pageAt(V.y2), preloadTo = pageAt(V.y2 + 140);
      if (preloadTo > to) image(A.dir + A.pages[preloadTo]);
      sc.missingArt = false;
      if (ropt.depthPages !== false) for (let i = from; i <= to; i++) {
        const im = image(A.dir + A.pages[i]);
        if (!ready(im)) {
          sc.missingArt = faltaLamina = true;
          const top = Math.max(V.y1, sc.startY + i * dhPage);
          const bottom = Math.min(V.y2, sc.startY + (i + 1) * dhPage);
          if (bottom > top) { drawDepthGround(sc.theme, G, V.x1, top, V.x2, bottom); }   // V71: respaldo texturizado si la lámina no cargó
          continue;
        }
        const dy = sc.startY + i * A.pageH * k, dh = A.pageH * k, dx = sc.x0 - (A.x0 || 0) * k, dw = A.width * k;
        const x1 = Math.max(V.x1, dx), x2 = Math.min(V.x2, dx + dw), y1 = Math.max(V.y1, dy), y2 = Math.min(V.y2, dy + dh);
        if (x2 <= x1 || y2 <= y1) continue;
        // Medio px de solape con la página siguiente (sin costura por redondeo), sin salirse de la imagen.
        const sy = (y1 - dy) / k, sh = Math.min(A.pageH - sy, (y2 - y1) / k + 0.5);
        const sourceScaleX = im.naturalWidth / A.width, sourceScaleY = im.naturalHeight / A.pageH;
        if (sh > 0) ctx.drawImage(im, (x1 - dx) / k * sourceScaleX, sy * sourceScaleY,
          (x2 - x1) / k * sourceScaleX, sh * sourceScaleY, x1, y1, x2 - x1, sh * k);
        if (sh > 0) mirrorSides(G, im, A, dx, k, y1, sh, sy, V);   // V60.1: solo si la vista es más ancha que la lámina
        // V116.3: la última fila sigue 2 u bajo la lámina siguiente (que se pinta encima): al ras, el suavizado de los dos
        // bordes dejaba ver el fondo oscuro como una rayita negra de lado a lado (se notaba en el Submarino).
        if (y2 >= dy + dh - 0.5 && (i + 1 < A.pages.length || sc !== last))
          ctx.drawImage(im, (x1 - dx) / k * sourceScaleX, im.naturalHeight - 1, (x2 - x1) / k * sourceScaleX, 1, x1, dy + dh - 0.6, x2 - x1, 2.6);
      }
      if (sc === last && bajoListo) bajoLamina(G, sc, V);   // V116.3: la pintura sigue hacia abajo, sin corte
      // Fundido del pie de la última lámina hacia su color de borde (sin corte recto sobre la salida).
      if (sc === last && !W.schoolMission && !bajoListo && V.y2 > sc.endY - 90) {
        const g = cachedDepthGrad('foot|' + sc.endY + '|' + cfg.below, () => {
          const gr = ctx.createLinearGradient(0, sc.endY - 90, 0, sc.endY);
          gr.addColorStop(0, hexA(cfg.below, 0)); gr.addColorStop(1, hexA(cfg.below, 1));
          return gr;
        });
        ctx.fillStyle = g; ctx.fillRect(V.x1, sc.endY - 90, V.x2 - V.x1, 90);
      }
      // V58.8.42: unión entre dos láminas del mismo tramo que no continúan (el abismo y el santuario): bruma oscura.
      for (const sm of A.seams || []) {
        const yb = sc.startY + sm.page * dhPage;
        if (yb < V.y1 - 160 || yb > V.y2 + 160) continue;
        const g = cachedDepthGrad('seam|' + yb + '|' + sm.color, () => {
          const gr = ctx.createLinearGradient(0, yb - 120, 0, yb + 150);
          gr.addColorStop(0, hexA(sm.color, 0)); gr.addColorStop(0.45, hexA(sm.color, 0.9)); gr.addColorStop(1, hexA(sm.color, 0));
          return gr;
        });
        ctx.fillStyle = g; ctx.fillRect(V.x1, yb - 120, V.x2 - V.x1, 270);
      }
      const groups = LIGERO || ropt.depthFx === false || !cfg.fx.length || A.fxZone === null ? null : depthFx(sc.theme, cfg);
      if (groups && groups.length && qScale >= 0.78 && !horno) {   // modo ligero: el arte solo (las capas de ambiente cuestan dibujo)
        // V58.8.42: `fxZone` (fracciones del alto del tramo) limita el ambiente; en el mar, la franja clara bajo la superficie.
        const fz = A.fxZone || [0, 1], v = G.view, xx1 = Math.max(V.x1, B.x1), xx2 = Math.min(V.x2, B.x2);
        const yy1 = Math.max(V.y1, sc.startY + sc.drawH * fz[0]), yy2 = Math.min(V.y2, sc.startY + sc.drawH * fz[1]);
        const width = B.x2 - B.x1, vw = Math.min(width, v.w), vh = Math.min(sc.drawH, v.h);
        const xTravel = Math.max(0, width - vw), yTravel = Math.max(0, sc.drawH - vh);
        const xP = Math.max(0, Math.min(xTravel, G.cam.x - B.x1)), yP = Math.max(0, Math.min(yTravel, G.cam.y - sc.startY));
        // V58.8.42: en el mar, plancton y burbujas (suaves) van a la capa de luz a media resolución y se componen una vez
        // (pintados directo costaban 7–10 ms por cuadro en un teléfono sin aceleración; así, una cuarta parte).
        let lx = null;
        for (const g of groups) {
          if (g.tile && g.soft && sc.theme === 'submarino') { if (!lx) lx = lightLayer(); drawDepthTiles(g, G, sc, B, xx1, xx2, yy1, yy2, lx); continue; }
          if (g.tile) { drawDepthTiles(g, G, sc, B, xx1, xx2, yy1, yy2); continue; }
          const dw = xTravel * g.f + vw + 220, dh = yTravel * g.f + vh + 180;
          const dx = B.x1 + xP * (1 - g.f) - 110, dy = sc.startY + yP * (1 - g.f) - 90;
          const x1 = Math.max(xx1, dx), y1 = Math.max(yy1, dy), x2 = Math.min(xx2, dx + dw), y2 = Math.min(yy2, dy + dh);
          if (x2 <= x1 || y2 <= y1) continue;
          const iw = g.canvas.width, ih = g.canvas.height, q0 = ctx.imageSmoothingQuality;
          if (g.soft) ctx.imageSmoothingQuality = 'low';   // V58.8.35: ver SOFT_FX
          ctx.drawImage(g.canvas, (x1 - dx) * iw / dw, (y1 - dy) * ih / dh, (x2 - x1) * iw / dw, (y2 - y1) * ih / dh, x1, y1, x2 - x1, y2 - y1);
          ctx.imageSmoothingQuality = q0;
        }
        if (lx) blitLightRows(yy1, yy2);
      }
      // V60.1: Parafalls, cielo arriba de la primera lámina; después de las capas de ambiente, que solo cubren la lámina.
      if (sc === first && cfg.topCap && ropt.depthPages !== false) drawTopCap(G, sc, cfg, V);
    }
    // Unión entre dos láminas apiladas (misión 1): bruma corta del color del cielo de la siguiente, sin corte seco.
    for (let i = 0; i + 1 < W.scenes.length; i++) {
      const a = W.scenes[i], b = W.scenes[i + 1], cb = depthCfg(b);
      if (!depthCfg(a) || !cb || Math.abs(a.endY - b.startY) > 1 || a.endY < V.y1 - 90 || a.endY > V.y2 + 60) continue;
      if (a.map.worldArt.joinNext) continue;   // V58.8.42: el mar es una sola ilustración: sus láminas se unen sin corte
      if (cb.clouds && ropt.depthPages !== false) { drawCloudBank(B, b.startY, V); continue; }   // V60.1: Parafalls
      const g = cachedDepthGrad('band|' + a.endY + '|' + cb.above, () => {
        const gr = ctx.createLinearGradient(0, a.endY - 90, 0, a.endY + 50);
        gr.addColorStop(0, hexA(cb.above, 0)); gr.addColorStop(0.64, hexA(cb.above, 0.62)); gr.addColorStop(1, hexA(cb.above, 0));
        return gr;
      });
      ctx.fillStyle = g; ctx.fillRect(V.x1, a.endY - 90, V.x2 - V.x1, 140);
    }
    if (ropt.depthPages !== false) {
      // V60.1: la sombra de los lados de las láminas más angostas que la vista (también arriba y abajo de las
      // láminas: las esquinas quedan parejas).
      for (const sc of list) {
        const A = sc.map.worldArt, k = sc.scale * A.px, l = sc.x0 - (A.x0 || 0) * k;
        edgeShade(G, l, l + A.width * k, sc === first ? V.y1 : Math.max(V.y1, sc.startY), sc === last ? V.y2 : Math.min(V.y2, sc.endY), V);
      }
    }
  }
  /* V61 · Horario canónico (posada larga): la escuela se juega de noche, pero sus láminas están pintadas de día. Se
     gradúan aquí («noche americana»: multiplicar por azul y un velo marino), después de las láminas y antes de
     plataformas, objetos y personajes, que conservan su color y se despegan del fondo. Una sola graduación para los
     tres tramos: así las uniones entre láminas no muestran un corte de color. */
  const NIGHT_GRADE = { mul: '#aab8e2', wash: '#0b1532', a: 0.06, sky: 0.16 };   // V96 velos suavizados; V111 noche de escuela un punto mas legible (ruinas sat 29, lo mas gris de la mision; sigue noche)
  const schoolAtNight = (W) => !!(W && W.schoolMission && W.scenes.some((s) => s.def && s.def.night));
  function gradeNight(V) {
    const w = V.x2 - V.x1, h = V.y2 - V.y1;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = NIGHT_GRADE.mul; ctx.fillRect(V.x1, V.y1, w, h);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = NIGHT_GRADE.a; ctx.fillStyle = NIGHT_GRADE.wash; ctx.fillRect(V.x1, V.y1, w, h);
    // Cielo más oscuro arriba del cuadro que abajo: se lee como noche y el piso donde se juega sigue legible.
    if (horno) { ctx.restore(); return; }   // V116.4: esa parte va con la pantalla, no con el mundo (mundoPorLosetas)
    const gh = Math.max(10, Math.round(h * 0.6));
    const g = cachedDepthGrad('night|' + gh, () => {
      const gr = ctx.createLinearGradient(0, 0, 0, gh);
      gr.addColorStop(0, `rgba(4,8,26,${NIGHT_GRADE.sky})`); gr.addColorStop(1, 'rgba(4,8,26,0)');
      return gr;
    });
    ctx.translate(0, V.y1);
    ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(V.x1, 0, w, gh);
    ctx.restore();
  }
  /* V96 · Patio de la secundaria vivo de noche (solo escuela_vecina): la lamina
     pintada de dia, graduada a noche, quedaba como lo peor del juego (entrada
     lum 66,0, centro jugable 78,0, el mas bajo). Sin regenerar la escena ni
     romper la alineacion de capas: reflectores calidos del patio (pozos de luz
     de posada sobre la fachada) y guirnalda de focos cruzando el patio, todo
     detras de plataformas, Sofía, enemigos y cristales, sin piso falso. */
  const PATIO_VIVO = { scene: 'escuela_vecina', poolAlpha: 0.17, bulbAlpha: 0.85 };
  function drawPatioVivo(G, V) {
    if (!G.world || !G.world.schoolMission || G.room) return;
    const sc = G.world.scenes.find((s) => s.id === PATIO_VIVO.scene);
    if (!sc) return;
    const y1 = Math.max(V.y1, sc.startY), y2 = Math.min(V.y2, sc.endY);
    if (y2 <= y1) return;
    const calm = !!ropt.calm || horno;
    const T = calm ? 0 : (G.world.t || 0);
    ctx.save(); ctx.beginPath(); ctx.rect(V.x1, y1, V.x2 - V.x1, y2 - y1); ctx.clip();
    // reflectores calidos del patio: pozos de luz sobre la fachada, tras la ruta
    ctx.globalCompositeOperation = 'screen';
    const bay = 380, row = 500;
    const r0 = Math.floor((y1 - sc.startY) / row), r1 = Math.floor((y2 - sc.startY) / row);
    for (let r = r0; r <= r1; r++) {
      const cy = sc.startY + r * row + 250, off = (r % 2) ? bay / 2 : 0;
      for (let cx = Math.floor((V.x1 - off) / bay) * bay + off; cx < V.x2 + bay; cx += bay) {
        const pulse = 0.9 + 0.1 * Math.sin(T * 1.7 + cx * 0.01 + r);
        const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 300);
        g.addColorStop(0, 'rgba(255,190,120,' + (PATIO_VIVO.poolAlpha * pulse).toFixed(3) + ')');
        g.addColorStop(0.55, 'rgba(255,170,105,0.07)');
        g.addColorStop(1, 'rgba(255,170,105,0)');
        ctx.fillStyle = g; ctx.fillRect(cx - 300, cy - 300, 600, 600);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    if (qScale >= 0.62 || horno) {
      // guirnalda de focos de la posada cruzando el patio, tras la ruta
      const cols = ['#ffd98a', '#ff9d7a', '#9fe8d8', '#f2b8e6'];
      for (let r = r0; r <= r1; r++) {
        const gy = sc.startY + r * row + 86;
        if (gy < y1 - 40 || gy > y2 + 40) continue;
        for (let ax = Math.floor(V.x1 / 260) * 260; ax < V.x2 + 260; ax += 260) {
          ctx.strokeStyle = 'rgba(20,26,38,0.55)'; ctx.lineWidth = 1.6; ctx.beginPath();
          for (let k = 0; k <= 12; k++) { const x = ax + 260 * k / 12, y = gy + Math.sin(k / 12 * Math.PI) * 26; if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
          ctx.stroke();
          for (let k = 1; k < 8; k++) {
            const x = ax + 260 * k / 8, y = gy + Math.sin(k / 8 * Math.PI) * 26 + 5;
            const tw = calm ? 0.85 : 0.7 + 0.3 * Math.sin(T * 2.4 + k * 1.7 + ax * 0.02 + r);
            circle(x, y, 7, cols[((k + r) % 4 + 4) % 4], 0.18 * tw);
            circle(x, y, 2.6, cols[((k + r) % 4 + 4) % 4], PATIO_VIVO.bulbAlpha * tw);
          }
        }
      }
    }
    ctx.restore();
  }
  function backdropUrls() {
    const out = new Set();
    for (const b of Object.values(BACKDROPS)) for (const part of [b.top, b.bottom]) for (const [srcs] of part || []) for (const src of srcs) out.add(src);
    for (const src of depthUrls()) if (!/\/layers\//.test(src)) out.add(src);   // V58.1: páginas de los mundos pintados
    out.add(UFO.src);
    return [...out];
  }

  /* Planos fundidos (cielo + nubes, arquitectura + vegetación): se componen una vez y se guardan (máx. 6). */
  const fused = new Map();
  function planeImage(srcs) {
    if (srcs.length === 1) return layerImage(srcs[0]);
    const key = srcs.join('|');
    if (fused.has(key)) { const c = fused.get(key); fused.delete(key); fused.set(key, c); return c; }
    const ims = srcs.map(layerImage);
    if (!ims.every(Boolean)) return ims[0] || null;
    const c = document.createElement('canvas');
    c.width = ims[0].naturalWidth || ims[0].width; c.height = ims[0].naturalHeight || ims[0].height;
    const x = c.getContext('2d');
    for (const im of ims) x.drawImage(im, 0, 0, c.width, c.height);
    fused.set(key, fija(c));
    if (fused.size > 8) fused.delete(fused.keys().next().value);
    return c;
  }

  /** Dibuja la parte visible (clip) de una imagen colocada en (dx, dy, dw, dh); `flip` la refleja en horizontal. */
  function blitCrop(im, dx, dy, dw, dh, flip, clip, sx0 = 0, sy0 = 0, sw0 = 0, sh0 = 0) {
    const x1 = Math.max(dx, clip.x1), y1 = Math.max(dy, clip.y1), x2 = Math.min(dx + dw, clip.x2), y2 = Math.min(dy + dh, clip.y2);
    if (x2 <= x1 || y2 <= y1) return;
    const iw = sw0 || im.naturalWidth || im.width, ih = sh0 || im.naturalHeight || im.height, kx = iw / dw, ky = ih / dh;
    if (LIGERO && ctx.lzListo) {   // V116.4: la imagen ya a su medida, por tiras; el recorte solo dice qué parte se copia
      const m = ctx.getTransform();
      if (!m.b && !m.c && m.a > 0) {
        LZ.imagen(ctx, im, sx0, sy0, iw, ih, Math.round(m.a * dx + m.e), Math.round(m.d * dy + m.f), Math.round(m.a * dw), Math.round(m.d * dh),
          { x0: Math.round(m.a * x1 + m.e), y0: Math.round(m.d * y1 + m.f), x1: Math.round(m.a * x2 + m.e), y1: Math.round(m.d * y2 + m.f) }, null, 1, null, !!flip);
        return;
      }
    }
    const sy = sy0 + Math.max(0, (y1 - dy) * ky), sh = Math.min(ih - (sy - sy0), (y2 - y1) * ky);
    const sx = flip ? (dx + dw - x2) * kx : (x1 - dx) * kx, sw = Math.min(iw - sx, (x2 - x1) * kx);
    if (sw <= 0 || sh <= 0) return;
    // V58.8.39: cerca de 1:1 (0,7–1,6 px de pantalla por px de imagen) el suavizado bilineal se ve igual que el alto, y
    // evita que el navegador recalcule las reducciones del lienzo entero en cada cuadro (Centro Histórico: el panel
    // pintado de 824 × 1343 costaba ~14 ms por cuadro en un equipo sin aceleración).
    const r = Math.abs(ctx.getTransform().a) / kx, q0 = ctx.imageSmoothingQuality, near1 = r > 0.7 && r < 1.6;
    if (near1) ctx.imageSmoothingQuality = 'low';
    if (!flip) ctx.drawImage(im, sx0 + Math.max(0, sx), sy, sw, sh, x1, y1, x2 - x1, y2 - y1);
    else {
      ctx.save(); ctx.translate(x1 + x2, 0); ctx.scale(-1, 1);
      ctx.drawImage(im, sx0 + Math.max(0, sx), sy, sw, sh, x1, y1, x2 - x1, y2 - y1);
      ctx.restore();
    }
    if (near1) ctx.imageSmoothingQuality = q0;
  }

  /** Capa escalada a la altura de la franja (+8 % de margen) con paralaje; mosaico espejo si no cubre el ancho. */
  function drawBandLayer(im, band, speed, camCx, camCy, clip) {
    const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
    if (!iw || !ih) return;
    // V58.8.35 (ver SOFT_FX): a escala ≥ 0,8 el bilineal se ve igual y no recalcula reducciones de la capa en cada cuadro.
    const m = ctx.getTransform(), q0 = ctx.imageSmoothingQuality;
    if (Math.hypot(m.a, m.b) * (band.y2 - band.y1) / ih * 1.08 >= 0.8) ctx.imageSmoothingQuality = 'low';
    drawBandTiles(im, iw, ih, band, speed, camCx, camCy, clip);
    ctx.imageSmoothingQuality = q0;
  }
  /* Colocación de una capa en su franja (la usan drawBandTiles y el horizonte tapatío de V68.1, que se para sobre ella).
     V68.1 · El paralaje iba al revés: el desplazamiento llevaba el signo contrario y la capa se ADELANTABA a la cámara
     (medido en Azoteas: 194 px de fondo por 153 px de mundo, 1,27 veces más rápido que las plataformas, como si el fondo
     estuviera más cerca que el juego). Ahora la capa sigue a la cámara en parte: avanza 0,72–0,75 veces lo que el mundo
     (medido) y se lee lejana. Los topes (±3,5 % del alto, holgura horizontal) no cambian: la capa sigue cubriendo toda
     la franja. */
  function bandPlace(iw, ih, band, speed, camCx, camCy) {
    const bw = band.x2 - band.x1, bh = band.y2 - band.y1;
    const s = (bh / ih) * 1.08, tw = iw * s, th = ih * s, k = 1 - speed;
    const oy = Math.max(-0.035 * th, Math.min(0.035 * th, (camCy - (band.y1 + band.y2) / 2) * k * 0.08));
    const top = band.y1 + (bh - th) / 2 + oy;
    let ox = (camCx - (band.x1 + band.x2) / 2) * k * 0.3;
    const single = tw >= bw;
    if (single) { const slack = (tw - bw) / 2; ox = Math.max(-slack, Math.min(slack, ox)); }
    return { s, tw, th, top, ox, single, bw, bh };
  }
  function drawBandTiles(im, iw, ih, band, speed, camCx, camCy, clip) {
    const p = bandPlace(iw, ih, band, speed, camCx, camCy), { tw, th, top, ox } = p;
    if (p.single) {
      blitCrop(im, (band.x1 + band.x2) / 2 - tw / 2 + ox, top, tw, th, false, clip);
      return;
    }
    const period = 2 * tw, start = band.x1 + (((ox % period) + period) % period) - period;
    for (let j = 0, x = start; x < band.x2; j++, x += tw) {
      if (x + tw < clip.x1 || x > clip.x2) continue;
      blitCrop(im, x, top, tw + 0.5, th, !im._noMirror && j % 2 === 1, clip);
    }
  }

  /** Contenido de una franja del fondo (sin el velo): las capas del paquete de Guadalajara o la imagen propia del
      tramo; `k` multiplica la opacidad del relleno de respaldo (para el fundido). La imagen se pide al pintar. */
  /* V71 · Respaldo de fondo con textura cacheada (estrellas/polvo o ladrillo según el tema):
     si una imagen falla, el tramo se ve pobre pero completo, y la prueba de cobertura lo detecta
     por declaración, no por un rectángulo plano en pantalla. */
  const fallbackCache = new Map();
  function fallbackSprite(theme) {
    if (fallbackCache.has(theme)) return fallbackCache.get(theme);
    let cv = null;
    if (typeof document !== 'undefined') {
      cv = document.createElement('canvas'); cv.width = 512; cv.height = 320;
      const x = cv.getContext('2d');
      const base = theme === 'escuela' ? ['#1d3247', '#2c4a5e'] : theme === 'espacial' ? ['#141a38', '#2a2a52'] : ['#2e2a3a', '#453a44'];
      const g = x.createLinearGradient(0, 0, 0, 320); g.addColorStop(0, base[0]); g.addColorStop(1, base[1]);
      x.fillStyle = g; x.fillRect(0, 0, 512, 320);
      let seed = 7; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      for (let i = 0; i < 220; i++) { x.globalAlpha = 0.12 + rnd() * 0.5; x.fillStyle = i % 6 ? '#dfe8ff' : '#ffe9bc';
        x.beginPath(); x.arc(rnd() * 512, rnd() * 320, 0.8 + rnd() * 1.8, 0, Math.PI * 2); x.fill(); }
      x.globalAlpha = 0.16; x.fillStyle = '#0c0e1c';
      for (let i = 0; i < 9; i++) { const bw = 40 + rnd() * 70, bh = 70 + rnd() * 150; x.fillRect(i * 60 + rnd() * 18, 320 - bh, bw, bh); }
      x.globalAlpha = 1;
    }
    fallbackCache.set(theme, fija(cv));
    return cv;
  }
  function drawFallbackBand(sc, c, k) {
    const spr = fallbackSprite(sc.theme);
    if (!spr) { fillRect(c.x1, c.y1, c.x2 - c.x1, c.y2 - c.y1, '#2c2a3c', k); return; }
    ctx.save(); ctx.globalAlpha = k; ctx.beginPath(); ctx.rect(c.x1, c.y1, c.x2 - c.x1, c.y2 - c.y1); ctx.clip();
    for (let y = c.y1; y < c.y2; y += 320) for (let x = c.x1; x < c.x2; x += 512) ctx.drawImage(spr, x, y);
    ctx.restore();
  }
  /* V116.2 · Tramos que llevan su dibujo pintado al centro (y el andén): a los lados y en la arena iba el fondo calmado de
     la V67. La V116 ponía detrás la misma pintura ampliada, con repisas y balcones del tamaño de las de verdad.
     V116.3 · Aquel fondo calmado era un cielo morado liso y el dibujo flotaba en la nada. Ahora la pintura sigue a los
     lados en espejo, como la otra cuadra de la misma calle (el arte ya venía espejado al centro), con una penumbra que la
     manda atrás de las plataformas; y abajo, en la arena, va otra pintura nítida del juego a pantalla completa:
     el tramo siguiente en Los Portales, la Terminal al atardecer en el primero y Tlaquepaque en Centro Histórico. */
  const FONDO_CALMO = { guadalajara: 1, centro_historico: 1, portales: 1, anden_tren_ligero: 1 };
  const GEN = 'assets/scenes/generated/', ARENA = {
    guadalajara: { src: GEN + 'terminal_guadalajara_amanecer.webp', zona: 'arcadas' },
    centro_historico: { src: GEN + 'tlaquepaque_callejon.webp', zona: 'tlaquepaque' },
    portales: { src: GEN + 'zapopan_basilica_noche.webp', zona: 'zapopan' }
  };
  const conArena = (sc) => !ropt.adornos && !!ARENA[sc.id];
  /** ¿La franja de este tramo es una imagen a pantalla completa, anclada a la cámara? Entonces sigue hacia abajo tal cual: en la unión no hace falta espejo ni sombra. */
  const sinEspejo = (prev) => !!prev.gdl && (ropt.adornos || !FONDO_CALMO[prev.sc.id] || conArena(prev.sc));
  /** Penumbra de los lados (se pinta una vez): crece hacia afuera y entra poco a poco por arriba, para no cortar el cielo. */
  let penumbraCv = null;
  function penumbra() {
    if (penumbraCv) return penumbraCv;
    const W = 96, H = 48, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d'), im = x.createImageData(W, H), s = (v) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = (j * W + i) * 4; im.data[k] = 24; im.data[k + 1] = 18; im.data[k + 2] = 52;
      im.data[k + 3] = 255 * 0.44 * s(i / W / 0.42) * s(j / H / 0.2);
    }
    x.putImageData(im, 0, 0);
    return (penumbraCv = fija(cv));
  }
  /** La pintura del tramo sigue a los lados en espejo, a la misma escala y sin corte, con la penumbra encima. */
  function drawPanelSides(sc, own, cs) {
    const r = sc.map.art[0], dw = r.w * sc.scale, dh = r.h * sc.scale, y = sc.startY + r.y * sc.scale, l = sc.x0, d = sc.x0 + sc.drawW, ancho = 1000;
    for (const c of cs) {
      for (let j = Math.floor((c.x1 - l) / dw); l + j * dw < c.x2; j++) blitCrop(own, l + j * dw, y, dw, dh, ((j % 2) + 2) % 2 === 1, c);
      ctx.save(); ctx.beginPath(); ctx.rect(c.x1, c.y1, c.x2 - c.x1, c.y2 - c.y1); ctx.clip();
      if (c.x2 <= l + 3) { ctx.translate(l, y); ctx.scale(-1, 1); } else ctx.translate(d, y);
      ctx.drawImage(penumbra(), 0, 0, ancho, dh);
      ctx.restore();
    }
  }
  function bandArt(sc, band, layers, camCx, camCy, gdl) {
    // V116.1: `art.byScene` queda en true si la escena de Guadalajara (GdlScene) dibujó la franja; entonces no hay
    // capas del paquete debajo y el horizonte de la V68.1 (medido sobre esas capas) no se dibuja.
    const pintura = () => {   // V116.4: la pintura del tramo, dónde va y su velo, para ponerla por tiras o por rebanadas
      const calmo = !!FONDO_CALMO[sc.id] && !ropt.adornos, ar = calmo ? ARENA[sc.id] : null, src = calmo ? ar && ar.src : sc.file, im = src ? image(src) : null;
      if (!gdl || ropt.adornos || !ready(im) || !NS.GdlScene || !NS.GdlScene.pintura) return null;
      return NS.GdlScene.pintura({ sc: ar ? { id: ar.zona, startY: band.y1, drawH: band.y2 - band.y1 } : sc, camCx, camCy, view: gdl.view, zoneId: gdl.zoneId, focus: ar ? 0 : null, image: im, imageSrc: src });
    };
    const ponPintura = LIGERO && gdl && !ropt.adornos ? (P, clips, alfa) => {
      if (!P) return false;
      const vl = [hex(sc.wash), veloDe(sc, gdl)];
      for (const c of clips) if (!ponTira(P, c, vl, alfa)) return false;
      art.velo = true; return true;
    } : null;
    const art = (cs, k = 1) => {
      art.byScene = false; art.velo = false;
      /* V66 · Guadalajara a la hora dorada: solo en esa misión (no por tema: metro/barranca se reusan en
         especiales) la escena procedural sustituye la imagen única oscura. El panel pintado y su overlay
         de los 3 PRO se siguen dibujando encima en drawSceneBands; el metro devuelve false y conserva su
         arte. `ctx` se lee al invocar: en el fundido de unión es el lienzo del reflejo, como antes. */
      const calmo = gdl && !!FONDO_CALMO[sc.id] && !ropt.adornos, ar = calmo ? ARENA[sc.id] : null, src = calmo ? ar && ar.src : sc.file, im = src ? image(src) : null;
      if (gdl && (!calmo || ready(im)) && NS.GdlScene && NS.GdlScene.drawBand(ctx, { sc: ar ? { id: ar.zona, startY: band.y1, drawH: band.y2 - band.y1 } : sc, band, clips: cs, camCx, camCy, view: gdl.view, t: gdl.t, q: qScale, alpha: k, calm: !!ropt.calm, adornos: !!ropt.adornos, zoneId: gdl.zoneId, focus: ar ? 0 : null, image: ready(im) ? im : null, imageSrc: src, pon: ponPintura })) { art.byScene = true; return; }   // V90 calm
      let drawn = false;
      if (layers) {
        // Modo ligero: si el bucle ya bajó la resolución (equipo lento), todo el fondo es un solo plano fundido.
        const lite = qScale < 0.7 && layers.length > 1;
        const planes = lite ? [[planeImage(layers.flatMap(([srcs]) => srcs)), layers[layers.length - 1][1]]] : layers.map(([srcs, sp]) => [planeImage(srcs), sp]);
        if (planes[0][0]) { for (const [im, sp] of planes) if (im) for (const c of cs) drawBandLayer(im, band, sp, camCx, camCy, c); drawn = true; }
      }
      // Un arte pintado con regiones `map.art` cubre el panel central. Si falla su capa parallax externa, no repetir
      // la ilustración panorámica como arquitectura lateral: se deja el relleno neutro de abajo como respaldo.
      const own = drawn ? null : sceneSource(sc);
      if (!drawn && own && !(sc.artPainted && sc.map.art && sc.map.art.length)) { for (const c of cs) drawBandLayer(own, band, 0.12, camCx, camCy, c); drawn = true; }
      if (!drawn) for (const c of cs) drawFallbackBand(sc, c, k);   // V71: respaldo con textura, nunca color plano silencioso
    };
    art.pintura = pintura;
    /* La franja (sus capas, o la imagen propia del tramo) en un solo plano, para reflejarla en la unión sin lienzo aparte (null: no aplica). */
    art.plano = () => {
      if (gdl && (!FONDO_CALMO[sc.id] || ropt.adornos || ARENA[sc.id])) return null;
      const im = layers ? planeImage(layers.flatMap(([srcs]) => srcs)) : sc.artPainted && sc.map.art && sc.map.art.length ? null : sceneSource(sc);
      const iw = im && (im.naturalWidth || im.width), ih = im && (im.naturalHeight || im.height);
      return iw && ih ? { im, iw, ih, band, p: bandPlace(iw, ih, band, layers ? layers[layers.length - 1][1] : 0.12, camCx, camCy) } : null;
    };
    return art;
  }
  /** Velo del tramo: separa la acción del fondo sin apagar el arte (`k` multiplica su opacidad).
      V66: en la misión Guadalajara el velo baja a un tinte cálido mínimo (antes azul 0,28 + shade);
      el metro conserva el suyo. Fuera de esa misión, idéntico a antes. */
  function veloDe(sc, gdl) {
    const a = sc.id === 'metro' ? Math.min(0.07, sc.shade * 0.35) : gdl ? Math.min(0.07, sc.shade * 0.8) : sc.theme === 'escuela' ? Math.min(0.12, sc.shade * 0.55) : Math.min(0.42, sc.shade * 0.9 + 0.1);   // V84: la escuela ya trae grado nocturno propio; no apilar otro velo
    return ropt.contrast ? a * 0.55 : a;   // V100: estaba comido por el comentario; contraste reduce el velo
  }
  function bandVeil(sc, cs, k = 1, gdl) {
    const a = veloDe(sc, gdl);
    for (const c of cs) fillRect(c.x1, c.y1, c.x2 - c.x1, c.y2 - c.y1, hex(sc.wash), a * k);
  }
  /* V59.1.0 · Fundido en la unión de dos franjas (entre dos tramos). Antes, una imagen terminaba en línea recta y la
     siguiente empezaba debajo con una sombra. Ahora la parte de abajo de la franja de arriba se refleja bajo la unión y
     se desvanece: en la línea de unión el reflejo coincide con el dibujo de arriba (no queda corte) y a `F` unidades
     ya solo se ve la franja de abajo. Se pinta una vez en un lienzo aparte a media resolución (el reflejo se desvanece:
     no se nota y cuesta la cuarta parte), se recorta con un degradado de opacidad y se compone de un golpe, ampliado al
     píxel más cercano (con tiras eran ~120 llamadas y escalones de brillo). Solo con calidad alta. */
  let fadeCv = null, fadeCx = null;
  /** V116.4 · Una pintura de la ciudad, por tiras ya reveladas (con su velo puesto), en píxeles enteros. */
  function ponTira(P, c, velo, alfa = 1) {
    const m = ctx.getTransform(); if (m.b || m.c) return false;
    const X = Math.round(m.a * P.E.x + m.e), Y = Math.round(m.d * P.E.y + m.f), iw = P.im.naturalWidth, ih = P.im.naturalHeight;
    const r = { x0: Math.floor(m.a * c.x1 + m.e), y0: Math.round(m.d * c.y1 + m.f), x1: Math.ceil(m.a * c.x2 + m.e), y1: Math.round(m.d * c.y2 + m.f) };
    return LZ.imagen(ctx, P.im, 0, 0, iw, ih, X, Y, Math.round(m.a * P.E.w), Math.round(m.d * P.E.h), r, velo, alfa, P.revela);
  }
  /** V116.4 · El fundido entre dos pinturas de la ciudad, por rebanadas: la de arriba sigue hacia abajo perdiendo opacidad de
      5 en 5 px. Antes se pintaba en un lienzo aparte, se recortaba con un degradado y se ponía encima: 3 ms por cuadro y tres
      pasadas más para la gráfica. Aquí son puras copias. */
  function fundido(prev, a, F, clip) {
    const P = prev.art.pintura && prev.art.pintura();
    if (!P) return false;
    const m = ctx.getTransform(); if (m.b || m.c) return false;
    const ya = m.d * a + m.f, alto = m.d * F, y0 = Math.max(0, Math.round(m.d * Math.max(a, clip.y1) + m.f)), y1 = Math.min(ch, Math.round(m.d * Math.min(a + F, clip.y2) + m.f)), vl = [hex(prev.sc.wash), veloDe(prev.sc, prev.gdl)];
    const paso = Math.max(4, Math.round(alto / 30)), x0 = Math.max(0, Math.floor(m.a * clip.x1 + m.e)), x1 = Math.min(cw, Math.ceil(m.a * clip.x2 + m.e));
    if (y1 <= y0 || x1 <= x0) return true;
    const X = Math.round(m.a * P.E.x + m.e), Y = Math.round(m.d * P.E.y + m.f), c = LZ.tiras(P.im, 0, 0, P.im.naturalWidth, P.im.naturalHeight, Math.round(m.a * P.E.w), Math.round(m.d * P.E.h), vl, P.revela);
    for (let y = y0; y < y1; y += paso) {
      const t = Math.max(0, Math.min(1, (y + paso / 2 - ya) / alto)), al = 1 - t * t * (3 - 2 * t);
      if (al > 0.012) LZ.pon(ctx, c, X, Y, x0, y, x1, Math.min(y1, y + paso), c.pinta, al);
    }
    return true;
  }
  /** V116.4 · Lo mismo cuando arriba hay una franja en espejo: su reflejo bajo la unión, por rebanadas de la franja puesta de cabeza. */
  function reflejo(prev, a, F, clip) {
    const P = prev.art.plano && prev.art.plano(), m = ctx.getTransform();
    if (!P || m.b || m.c) return false;
    const { tw, th, top, ox, single } = P.p, B = P.band, ya = m.d * a + m.f, alto = m.d * F, y0 = Math.max(0, Math.round(m.d * Math.max(a, clip.y1) + m.f)), y1 = Math.min(ch, Math.round(m.d * Math.min(a + F, clip.y2) + m.f));
    const paso = Math.max(4, Math.round(alto / 30)), x0 = Math.max(0, Math.floor(m.a * clip.x1 + m.e)), x1 = Math.min(cw, Math.ceil(m.a * clip.x2 + m.e)), vl = [hex(prev.sc.wash), veloDe(prev.sc, prev.gdl)];
    if (y1 <= y0 || x1 <= x0) return true;
    const W = Math.round(m.a * (single ? tw : tw + 0.5)), H = Math.round(m.d * th), Y = Math.round(m.d * (2 * a - top - th) + m.f), T = [1, 0.65, 0.35, 0.125, 0];
    const ini = single ? (B.x1 + B.x2) / 2 - tw / 2 + ox : B.x1 + (((ox % (2 * tw)) + 2 * tw) % (2 * tw)) - 2 * tw;
    for (let j = 0, x = ini; x < B.x2; j++, x += tw) {
      const X = Math.round(m.a * x + m.e);
      if (X + W > x0 && X < x1) {
        const c = LZ.tiras(P.im, 0, 0, P.iw, P.ih, W, H, vl, null, !single && !P.im._noMirror && j % 2 === 1 ? 3 : 2);
        for (let y = y0; y < y1; y += paso) {
          const t = Math.max(0, Math.min(0.9999, (y + paso / 2 - ya) / alto)) * 4, i = Math.floor(t), al = T[i] + (T[i + 1] - T[i]) * (t - i);
          if (al > 0.012) LZ.pon(ctx, c, X, Y, Math.max(x0, X), y, Math.min(x1, X + W), Math.min(y1, y + paso), c.pinta, al);
        }
      }
      if (single) break;
    }
    return true;
  }
  function bandCrossfade(prev, a, F, clip) {
    if (LIGERO && (sinEspejo(prev) ? fundido(prev, a, Math.min(F, 150), clip) : reflejo(prev, a, F, clip))) return;
    const y1 = Math.max(a, clip.y1), y2 = Math.min(a + F, clip.y2), x1 = clip.x1, x2 = clip.x2;
    if (y2 - y1 < 1 || x2 - x1 < 1 || typeof document === 'undefined') return;
    const m = ctx.getTransform();
    const dx1 = Math.floor(m.a * x1 + m.e), dx2 = Math.ceil(m.a * x2 + m.e), dy1 = Math.floor(m.d * y1 + m.f), dy2 = Math.ceil(m.d * y2 + m.f);
    const w = dx2 - dx1, h = dy2 - dy1, R = 0.5, w2 = Math.ceil(w * R), h2 = Math.ceil(h * R), recto = sinEspejo(prev);
    if (w < 2 || h < 2) return;
    if (!fadeCv) { fadeCv = document.createElement('canvas'); fadeCx = fadeCv.getContext('2d'); }
    if (fadeCv.width < w2 || fadeCv.height < h2) { fadeCv.width = Math.max(fadeCv.width, w2); fadeCv.height = Math.max(fadeCv.height, h2); }
    const fc = fadeCx, toFade = () => fc.setTransform(m.a * R, m.b * R, m.c * R, m.d * R, (m.e - dx1) * R, (m.f - dy1) * R);
    fc.setTransform(1, 0, 0, 1, 0, 0); fc.globalCompositeOperation = 'source-over'; fc.globalAlpha = 1; fc.clearRect(0, 0, w2, h2);
    toFade();
    fc.imageSmoothingEnabled = true; fc.imageSmoothingQuality = 'low';
    // V116.2: los fondos de la ciudad van anclados a la pantalla y simplemente siguen hacia abajo, sin espejo.
    if (!recto) fc.transform(1, 0, 0, -1, 0, 2 * a);   // espejo sobre la línea de unión: lo de arriba aparece abajo
    const alto = 2 / m.d;   // V116.4: entra 2 px antes; cortado al ras, su primer renglón quedaba a medias y se veía una rayita de lado a lado entre los dos tramos
    const src = [recto ? { x1, x2, y1: y1 - alto, y2 } : { x1, x2, y1: 2 * a - y2, y2: 2 * a - y1 + alto }];
    const main = ctx; ctx = fc;
    try { prev.art(src); bandVeil(prev.sc, src, 1, prev.gdl); } finally { ctx = main; }
    toFade();
    // Opacidad ≈ (1 − t)^1,5: casi opaca en la unión y cae rápido (no parece un espejo).
    const g = fc.createLinearGradient(0, a, 0, a + F);
    if (recto) { for (let i = 0; i <= 8; i++) { const t = i / 8; g.addColorStop(t, 'rgba(0,0,0,' + (1 - t * t * (3 - 2 * t)).toFixed(3) + ')'); } }
    else {
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.25, 'rgba(0,0,0,0.65)'); g.addColorStop(0.5, 'rgba(0,0,0,0.35)');
      g.addColorStop(0.75, 'rgba(0,0,0,0.125)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    }
    fc.globalCompositeOperation = 'destination-in'; fc.fillStyle = g; fc.fillRect(x1, y1 - alto, x2 - x1, y2 - y1 + alto);
    fc.globalCompositeOperation = 'source-over';
    // V59.2.0: se amplía al píxel más cercano (entre save y restore). Con el bilineal costaba el doble en un equipo sin
    // aceleración (+5 ms contra +2,5 ms por cuadro con la unión a la vista) y en el reflejo que se desvanece no se nota.
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = recto; ctx.imageSmoothingQuality = 'low';
    ctx.drawImage(fadeCv, 0, 0, w2, h2, dx1, dy1, w, h);
    ctx.restore();
  }

  /* ---------- V68.1 · Guadalajara reconocible (los dibujos están en gdl_paisaje.js) ----------
     1) La «ciudad lejana» del paquete (Centro Histórico, Los Portales y la arena del primer tramo) se usa SIN la catedral
        y el medio sol que traía pintados en una orilla: repetida en espejo ponía pares de catedrales espalda con espalda
        y un sol entero en cada unión. El parche se hace una vez por mundo; si el navegador no deja leer los píxeles
        (página abierta como archivo), se usa la capa original y el horizonte no añade otra Catedral.
     2) Horizonte (GDL_HORIZON): los monumentos reales del Centro se paran sobre la ciudad lejana de cada franja, con su
        mismo paralaje (se mueven pegados a la capa) y bajo el velo del tramo. Del oriente (izquierda) al poniente
        (derecha, donde se pone el sol en las láminas): Hospicio Cabañas, Teatro Degollado, Catedral, Templo Expiatorio,
        La Minerva y las torres del poniente. En Azoteas pasa además el tren de la Línea 3 por su viaducto.
     3) Letreros del tramo (GDL_SIGNS): Tlaquepaque y la Barranca de Huentitán, en px del mapa.
     V116.1: en Guadalajara (y en Huentitán y la Línea 3) la escena de la línea 116 (GdlScene) dibuja cada franja con su
     imagen y sus hitos; ahí el horizonte (2) no se dibuja: se midió sobre las capas del paquete, que ya no salen. Queda
     de respaldo, para cuando guadalajara_scene.js falte. */
  const GDL_STRIP = GDL_V584 + '01_ciudad_lejana_franja.webp';
  const patchedLayers = new Map();   // src → lienzo parcheado, o null si no se pudo (se usa la original)
  function layerImage(src) {
    const done = patchedLayers.get(src);
    if (done) return done;   // la original ya no hace falta (puede salir de la caché de imágenes)
    const im = image(src);
    if (!ready(im)) return null;
    if (src !== GDL_STRIP || !NS.GdlPaisaje || patchedLayers.has(src)) return im;
    patchedLayers.set(src, fija(NS.GdlPaisaje.stripSinCatedral(im)));
    return patchedLayers.get(src) || im;
  }
  const stripPatched = () => !!patchedLayers.get(GDL_STRIP);
  /* Por tramo, una entrada por franja (0 = la de arriba, 1 = la de abajo; null = sin horizonte). `layer`: 'own' = la
     lámina del tramo (velocidad 0,12) o 'strip' = la ciudad lejana (0,08). `base`: fracción del alto de la capa donde se
     paran (la línea de su ciudad lejana, medida en cada lámina). `at`: [monumento, x con la cámara al centro, espejo];
     las x esquivan los postes pintados de la capa y, en la mitad de arriba, el dibujo del centro (solo los lados). */
  const GDL_SKYLINE = [['cabanas', -300], ['degollado', -60], ['catedral', 90], ['expiatorio', 260], ['minerva', 380], ['torres', 470]];
  const GDL_SIDES = [['cabanas', -760], ['degollado', -560], ['expiatorio', 620], ['minerva', 760], ['torres', 950]];
  const GDL_STRIP_HZ = (at) => ({ layer: 'strip', speed: 0.08, base: 0.62, scale: 0.7, tone: 'malva', alpha: 0.88, at });
  const GDL_HORIZON = {
    azoteas: [{ layer: 'own', speed: 0.12, base: 0.418, scale: 0.77, tone: 'atardecer', alpha: 0.92,
      at: [['cabanas', -60], ['degollado', 50], ['catedral', 150], ['expiatorio', 270], ['minerva', 350], ['torres', 470]],
      viaduct: [-110, 600, 0.418] }],
    centro_historico: [GDL_STRIP_HZ(GDL_SIDES), GDL_STRIP_HZ(GDL_SKYLINE)],
    portales: [GDL_STRIP_HZ(GDL_SIDES), GDL_STRIP_HZ(GDL_SKYLINE)],
    guadalajara: [null, GDL_STRIP_HZ(GDL_SKYLINE)]
  };
  function drawGdlHorizon(sc, H, band, cs, camCx, camCy, T) {
    const GP = NS.GdlPaisaje, src = H.layer === 'own' ? sceneSource(sc) : layerImage(GDL_STRIP);
    if (!GP || !src || !cs.length) return;
    const iw = src.naturalWidth || src.width, ih = src.naturalHeight || src.height;
    if (!iw || !ih) return;
    const p = bandPlace(iw, ih, band, H.speed, camCx, camCy), cx = (band.x1 + band.x2) / 2 + p.ox, base = p.top + H.base * p.th;
    let lo = Infinity, hi = -Infinity, top = Infinity, bot = -Infinity;
    for (const c of cs) { lo = Math.min(lo, c.x1); hi = Math.max(hi, c.x2); top = Math.min(top, c.y1); bot = Math.max(bot, c.y2); }
    if (base < top || base - 200 > bot) return;   // ningún monumento llega a 200 u de alto
    const a0 = ctx.globalAlpha;
    ctx.globalAlpha = a0 * H.alpha;
    for (const [kind, dx, flip] of H.at) {
      if (kind === 'catedral' && H.layer === 'strip' && !stripPatched()) continue;   // la capa original ya trae la suya
      const L = GP.LANDMARKS[kind];
      if (!L) continue;
      const w = L.w * H.scale, h = L.h * H.scale, x = cx + dx - w / 2;
      if (x + w < lo || x > hi || base - h > bot) continue;
      const im = GP.landmark(kind, H.tone);
      if (im) for (const c of cs) blitCrop(im, x, base - h, w, h, !!flip, c);
    }
    ctx.globalAlpha = a0;
    if (H.viaduct) {
      const [v1, v2, vb] = H.viaduct, y = p.top + vb * p.th;
      if (cx + v2 > lo && cx + v1 < hi && y > top - 20 && y - 20 < bot) {
        ctx.save(); ctx.beginPath();
        for (const c of cs) ctx.rect(c.x1, c.y1, c.x2 - c.x1, c.y2 - c.y1);
        ctx.clip();
        GP.viaduct(ctx, cx + v1, cx + v2, y, H.scale, H.tone, GP.reduced() ? 0 : T, H.alpha);
        ctx.restore();
      }
    }
  }
  /* Letreros: [letrero, x, y del centro (px del mapa), escala, y del piso para su poste (de madera si el letrero no trae
     el suyo), y del techo para colgarlo de sus tirantes]. Van detrás de las plataformas, los trenes y los personajes (se
     pintan justo después de las capas lejanas), así que el poste baja hasta detrás del piso y los tirantes suben hasta
     detrás de la plataforma de arriba: ninguno queda flotando. Los que no llevan ni poste ni tirantes están sobre un muro
     del fondo (diagrama, sentido de las vías). */
  /* Cada lugar esquiva lo que ya ocupa el tramo (medido en el juego): la placa con el nombre de la zona (y 51–88 del
     mapa, junto al inicio), la parada de la Ruta 6 y su letrero, las escaleras que bajan del tramo de arriba, los «!»,
     los cristales y los objetos de los minijuegos. */
  const GDL_SIGNS = {
    /* V116.1 · Con el arte de la línea 116 quedan dos, los que se revisaron en captura sin encimarse con nada:
       · Tlaquepaque: la flecha a El Parián, en su poste sobre la repisa de x 800–1100;
       · Barranca: el mirador, en la primera repisa (entre sus dos cristales).
       Se quitaron, porque el arte nuevo ya los trae o porque chocaban con él:
       · Línea 3 (estación, transbordo, diagrama y las dos direcciones): el Metro subterráneo de la V116 trae su propia
         señalización de la Línea 3, y los nuestros salían junto a sus tableros, repetidos;
       · la bienvenida de Tlaquepaque se encimaba con el letrero «ARTESANÍAS» de un puesto, y la placa del andador
         quedaba flotando detrás de una pared;
       · «RÍO SANTIAGO» señalaba un río donde la V116 pone un lago.
       Sus dibujos siguen en gdl_paisaje.js. */
    tlaquepaque: [['parian', 1040, 100, 0.8, 160]],
    barranca_verde: [['mirador', 610, 150, 0.8, 250]]
  };
  function drawGdlSigns(G, V) {
    const GP = NS.GdlPaisaje, W = G.world;
    if (!GP || G.room || !W || !W.scenes) return;
    const m = ctx.getTransform(), a = Math.hypot(m.a, m.b);
    for (const sc of W.scenes) {
      const list = GDL_SIGNS[sc.id];
      if (!list || sc.endY < V.y1 - 60 || sc.startY > V.y2 + 60) continue;
      for (const [kind, mx, my, k, floor, ceil] of list) {
        const S = GP.SIGNS[kind];
        if (!S) continue;
        const w = S.w * k, h = S.h * k, X = sc.x0 + mx * sc.scale, x = X - w / 2, y = sc.startY + my * sc.scale - h / 2;
        const fy = floor != null ? sc.startY + floor * sc.scale : y + h;
        // Techo: detrás de la plataforma del tramo de arriba. Si no hay tramo arriba (misión especial «Metro Línea 3»), los
        // tirantes suben hasta salir de la pantalla: la cámara nunca pasa de bounds.y1.
        const cy = ceil == null || !S.cords ? y : sc === W.scenes[0] ? W.bounds.y1 - 4 : sc.startY + ceil * sc.scale;
        if (!inView(V, x, Math.min(cy, y), x + w, Math.max(fy, y + h))) continue;
        const im = GP.sign(kind, a * k);
        if (!im) continue;
        if (floor != null && fy > y + h) {   // poste hasta el piso (de madera, o el que traiga el letrero)
          const [pc, pl] = S.post || ['#3f2c1d', '#6b4a30'];
          fillRect(X - 1.8, y + h - 3, 3.6, fy - y - h + 3, pc);
          fillRect(X - 1.8, y + h - 3, 1.2, fy - y - h + 3, pl);
        }
        const top = S.cords ? y + S.cords.y * k : y;
        if (ceil != null && S.cords && cy < top) for (const u of S.cords.at) fillRect(x + (u - S.cords.w / 2) * k, cy, S.cords.w * k, top - cy + 0.5, S.cords.color);
        ctx.drawImage(im, x, y, w, h);
      }
    }
  }

  /** El dibujo exacto de la mitad alta de un tramo trazado (y su espejo), con su cornisa, sus rótulos y su sombra. */
  function pintaPanel(sc, own, V) {
    for (const r of sc.map.art) {
      const dx = sc.x0 + r.x * sc.scale, dy = sc.startY + r.y * sc.scale, dw = r.w * sc.scale, dh = r.h * sc.scale;
      if (!inView(V, dx, dy, dx + dw, dy + dh)) continue;
      blitCrop(own, dx, dy, dw, dh, r.flip, V);
      // V58.1 · Capa de cornisas del arte PRO (Guadalajara): pintada en las colisiones reales de este mapa, con el
      // mismo tinte del fondo. Donde el doble de V58 abrió un corte al centro, la cornisa no se pinta (sería piso falso).
      const ov = sc.def.overlay ? tintedImage(sc.def.overlay, sc.tint, sceneArtW(sc)) : null;
      if (ov) {
        const gaps = (sc.map.seamGaps || []).map((g) => ({ x1: sc.x0 + g.x1 * sc.scale, x2: sc.x0 + g.x2 * sc.scale, y: sc.startY + g.y * sc.scale }))
          .filter((g) => g.x2 > dx && g.x1 < dx + dw && g.y > dy && g.y < dy + dh);
        if (gaps.length) {
          ctx.save(); ctx.beginPath(); ctx.rect(dx, dy, dw, dh);
          for (const g of gaps) ctx.rect(g.x2, g.y - 40, g.x1 - g.x2, 80);   // sentido contrario: agujero (regla nonzero)
          ctx.clip();
        }
        blitCrop(ov, dx, dy, dw, dh, r.flip, V);
        if (gaps.length) ctx.restore();
      }
      // Rótulos: en la copia espejo se vuelven a pintar al derecho (si no, se leerían al revés).
      if (r.flip && r.text) {
        // Los rectángulos están en px del arte original (1 px por unidad de mapa); el lienzo puede estar reducido.
        const iw = own.naturalWidth || own.width, k = dw / iw, q = iw / r.w;
        for (const [tx0, ty0, tw0, th0] of r.text) {
          const tx = tx0 * q, ty = ty0 * q, tw = tw0 * q, th = th0 * q;
          blitCrop(own, dx + (iw - tx - tw) * k, dy + ty * k, tw * k, th * k, false, V, tx, ty, tw, th);
        }
      }
      if (sc.shade > 0) fillRect(Math.max(dx, V.x1), Math.max(dy, V.y1), Math.min(dx + dw, V.x2) - Math.max(dx, V.x1), Math.min(dy + dh, V.y2) - Math.max(dy, V.y1), hex(sc.wash), sc.shade);
    }
  }
  /* V116.4 · La mitad alta de un tramo trazado, ya terminada: el dibujo, su espejo a los lados con la penumbra, la cornisa,
     la sombra y —en el primer tramo— el azul del cielo. No cambia mientras se juega y va pegada al mundo, así que se guarda
     por losetas. El borde de abajo, que se funde con la pintura de la arena, va en una tira aparte con transparencia. */
  function panelPorLosetas(G, sc, own, split, arriba, V) {
    const m = ctx.getTransform(), k = m.a, ox = Math.round(m.e), oy = Math.round(m.f), corte = Math.round(k * (split - PIE_FEATHER)), fondo = Math.ceil(k * (split + 2));
    const clave = 'panel|' + sc.id + '|' + k.toFixed(6) + '|' + sc.x0 + '|' + sc.startY + '|' + arriba, conCielo = arriba < sc.startY, inicio = Math.round(k * sc.startY);
    const dibujo = (v) => {
      const r = sc.map.art[0], cy1 = Math.max(v.y1, sc.startY + r.y * sc.scale), cy2 = Math.min(v.y2, split + 2), xl = sc.x0 + 2, xr = sc.x0 + sc.drawW - 2;
      if (cy2 <= cy1) return;
      const cs = [];
      if (v.x1 < xl) cs.push({ x1: v.x1, x2: Math.min(xl, v.x2), y1: cy1, y2: cy2 });
      if (v.x2 > xr) cs.push({ x1: Math.max(xr, v.x1), x2: v.x2, y1: cy1, y2: cy2 });
      if (cs.length) drawPanelSides(sc, own, cs);
      pintaPanel(sc, own, v);
    };
    const completo = !sc.def.overlay || !!tintedImage(sc.def.overlay, sc.tint, sceneArtW(sc));   // sin la cornisa aún: se rehace al llegar
    const pinta = (dy, pie) => (x, X, Y, w, h) => {
      const main = ctx, y0 = Y + dy, M = 6; ctx = x;
      try {
        x.setTransform(k, 0, 0, k, -X, -y0);
        const v = { x1: (X - M) / k, y1: (y0 - M) / k, x2: (X + w + M) / k, y2: (y0 + h + M) / k };
        if (conCielo) { if (v.y1 < sc.startY + 20) cieloLiso(sc.startY, v); }
        else if (inicio >= y0 && inicio < y0 + h) {   // la primera fila, entera: a medio píxel dejaba una rayita de lado a lado
          x.save(); x.beginPath(); x.rect(v.x1, inicio / k, v.x2 - v.x1, 2 / k); x.clip(); x.translate(0, -1 / k); dibujo({ x1: v.x1, x2: v.x2, y1: v.y1, y2: (inicio + 6) / k }); x.restore();
        }
        dibujo(v);
        if (conCielo && v.y1 < sc.startY + 20 && v.y2 > sc.startY - 2) entradaDelCielo(sc.startY, v);
        if (pie) {
          x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-in';
          const g = x.createLinearGradient(0, k * (split + 2) - y0, 0, corte - y0);
          for (let i = 0; i <= 8; i++) { const t = i / 8; g.addColorStop(t, 'rgba(0,0,0,' + (t * t * (3 - 2 * t)).toFixed(3) + ')'); }
          x.fillStyle = g; x.fillRect(0, 0, w, h);
        }
      } finally { ctx = main; }
      return completo;
    };
    const y0 = (conCielo ? Math.floor(k * Math.max(arriba, V.y1)) : inicio) + oy;
    LZ.pon(ctx, LZ.capa(clave, 256, 256, true), ox, oy, 0, y0, cw, corte + oy, pinta(0, false));
    if (corte + oy < ch) LZ.pon(ctx, LZ.capa(clave + '|pie', 256, Math.max(2, fondo - corte), false), ox, corte + oy, 0, corte + oy, cw, fondo + oy, pinta(corte, true));
  }

  /** ¿El dibujo trazado de este tramo se pone por losetas? (con la cámara derecha y la imagen ya cargada) */
  function porLosetas(sc) {
    if (!LIGERO || !sc.artPainted || !sc.map.art || !sc.map.art.length || !conArena(sc) || !sceneSource(sc)) return false;
    const m = ctx.getTransform(); return !m.b && !m.c && m.a > 0;
  }
  function drawSceneBands(G, V) {
    const W = G.world, B = W.bounds, v = G.view, camCx = G.cam.x + v.w / 2, camCy = G.cam.y + v.h / 2, T = W.t || 0;
    const n = W.scenes.length;
    const gdl = ['guadalajara', 'huentitan', 'metro_l3'].includes(G.missionId) ? { view: v, t: W.t, zoneId: G.missionId === 'huentitan' ? 'huentitan' : null } : null;   // V71: especiales con la misma escena completa
    let above = null;   // V59.1.0: la franja de justo arriba (para fundir la unión), aunque su tramo no se vea
    for (let i = 0; i < n; i++) {
      const sc = W.scenes[i];
      if (depthCfg(sc)) { above = null; continue; }   // mundo pintado: lo dibuja drawDepthArt
      const y1 = i === 0 ? Math.min(sc.startY, B.y1) - 80 : sc.startY, y2 = i === n - 1 ? B.y2 + 240 : sc.endY;
      /* V59.1.0 · Solo el arte trazado (`artPainted`, la colisión se dibujó encima) parte el tramo en dos franjas: arriba
         el dibujo exacto, abajo la arena. Los demás tramos son UNA franja de arriba abajo con su imagen propia: antes se
         partían a la mitad (una mitad con su imagen, la otra con el cielo genérico del atardecer) y quedaba un corte
         recto de lado a lado; en los tramos de noche, además, la mitad de abajo cambiaba a atardecer. La imagen se ve
         ahora completa mientras se baja: el cielo arriba y la calle, el mercado o el andén abajo. */
      const traced = !!(sc.artPainted && sc.map.art && sc.map.art.length);
      const split = traced ? sc.startY + sc.map.art[0].h * sc.scale : sc.endY;
      const bd = !sc.artPainted && sc.file ? {} : (BACKDROPS[sc.id] || {});
      const bands = [[y1, split, bd.top], [split, y2, bd.bottom]].filter(([a, b]) => b > a);
      if (y2 < V.y1 || y1 > V.y2) {
        // Fuera de la vista: solo se recuerda su última franja, cuya unión con el tramo de abajo sí puede verse.
        const [a, b, layers] = bands[bands.length - 1];
        above = { art: bandArt(sc, { x1: B.x1 - 80, x2: B.x2 + 80, y1: a, y2: b }, layers, camCx, camCy, gdl), sc, y2: b, painted: traced && a < split, gdl };
        continue;
      }
      const own = sceneSource(sc);
      sc.missingArt = !own;
      let featherBand = null;   // V58.8.39: la franja de la mitad pintada, para fundir después los bordes del panel
      let pie = null;           // V116.3: la pintura de la arena, para fundir el borde de abajo del dibujo
      let topJoin = null;       // V60: la unión con el tramo de arriba, para fundir también el borde alto del dibujo
      const losa = porLosetas(sc);   // V116.4: el dibujo ya terminado, por losetas
      const hzs = GDL_HORIZON[sc.id];
      for (const [bi, [a, b, layers]] of bands.entries()) {
        const band = { x1: B.x1 - 80, x2: B.x2 + 80, y1: a, y2: b };
        // En la mitad pintada el dibujo del nivel tapa el centro: el fondo solo se pinta a los lados (menos sobredibujo).
        const painted = traced && !!own && a < split;
        const art = bandArt(sc, band, layers, camCx, camCy, gdl);
        const prev = above; above = { art, sc, y2: b, painted, gdl };
        const lados = painted && conArena(sc);
        if (losa && lados) { pie = null; if (i > 0 && a === y1) topJoin = { prev, a, fade: Math.min(110, (b - a) * 0.2), gdl }; continue; }   // V116.4: panelPorLosetas
        if (traced && bi > 0 && conArena(sc) && !losa) pie = (cs) => { art(cs); bandVeil(sc, cs, 1, gdl); };
        if (i > 0 && a === y1) topJoin = { prev, a, fade: Math.min(110, (b - a) * 0.2), gdl };
        if (b < V.y1 || (losa && bi > 0 ? a - PIE_FEATHER - 1 : a) > V.y2) continue;
        // V116.3: cada franja sigue 2 u bajo la siguiente (que se pinta encima); al ras, el suavizado de los dos bordes dejaba una rayita de lado a lado.
        const clip = { x1: Math.max(V.x1, band.x1), y1: Math.max(V.y1, losa && bi > 0 ? a - PIE_FEATHER - 1 : a), x2: Math.min(V.x2, band.x2), y2: Math.min(V.y2, b + (bi < bands.length - 1 || G.world.scenes[i + 1] ? 2 : 0)) };
        if (clip.x2 <= clip.x1 || clip.y2 <= clip.y1) continue;
        const clips = painted
          ? [{ x1: clip.x1, y1: clip.y1, x2: Math.min(clip.x2, sc.x0 + 2), y2: clip.y2 }, { x1: Math.max(clip.x1, sc.x0 + sc.drawW - 2), y1: clip.y1, x2: clip.x2, y2: clip.y2 }].filter((c) => c.x2 > c.x1)   // V116.3: 2 u bajo la lámina; al ras quedaba una rayita vertical
          : [clip];
        // V68.1: el horizonte tapatío va entre el arte y el velo (también en las orillas fundidas del panel).
        // V116.1: solo si la franja salió de las capas del paquete. Con la escena de Guadalajara de la línea 116 (cada
        // tramo con su imagen y sus hitos) los monumentos caían encima de fachadas y de la catedral pintada.
        const hz = hzs && hzs[bi];
        const paint = lados ? (cs) => drawPanelSides(sc, own, cs) : hz ? (cs) => { art(cs); if (!art.byScene) drawGdlHorizon(sc, hz, band, cs, camCx, camCy, T); if (!art.velo) bandVeil(sc, cs, 1, gdl); } : (cs) => { art(cs); if (!art.velo) bandVeil(sc, cs, 1, gdl); };
        paint(clips);
        if (painted && !lados) featherBand = { paint, y1: clip.y1, y2: clip.y2 };   // V116.3: con la pintura seguida a los lados no hay borde que fundir
        // Unión con la franja de arriba (cambio de arte entre tramos o entre mitades).
        if (!conArena(sc) && (a > y1 || i > 0)) {   // V116.3: con arena pintada, la unión de arriba la hace joinOverPanel de lado a lado y la de abajo, `pie`
          const fade = gdl ? Math.min(240, (b - a) * 0.35) : Math.min(110, (b - a) * 0.2);
          if (a + fade > V.y1 && a < V.y2) {
            // V59.1.0: fundido con la de arriba, salvo bajo el dibujo trazado (su borde lo suaviza la sombra).
            // V71 lo quitó en Guadalajara porque el espejo sangraba el tramo vecino, y quedó un corte recto de lado a lado;
            // V116.2: ahí va sin espejo, más largo y también con la calidad baja del teléfono.
            const blend = !!(prev && !prev.painted && Math.abs(prev.y2 - a) < 0.5 && (gdl || qScale >= 0.85));
            if (blend) bandCrossfade(prev, a, fade, clip);
            if (blend && sinEspejo(prev)) continue;   // V116.3: el fundido solo ya es continuo; la sombra dejaba una raya de lado a lado
            const g = ctx.createLinearGradient(0, a, 0, a + fade);
            // V66: en Guadalajara la sombra de unión es cálida y ligera (la hora dorada no se apaga al cambiar de tramo).
            if (gdl && sc.id !== 'metro') { g.addColorStop(0, blend ? 'rgba(74,36,32,0.16)' : 'rgba(74,36,32,0.3)'); g.addColorStop(1, 'rgba(74,36,32,0)'); }
            else { g.addColorStop(0, 'rgba(6,10,18,0.3)'); g.addColorStop(1, 'rgba(6,10,18,0)'); }
            ctx.fillStyle = g; ctx.fillRect(clip.x1, a, clip.x2 - clip.x1, fade);
          }
        }
      }
      // Niveles con arte pintado: la mitad alta muestra el dibujo exacto (y su espejo), porque la colisión se trazó encima.
      if (sc.artPainted && own && sc.map.art) {
        if (losa) panelPorLosetas(G, sc, own, split, i === 0 ? y1 : sc.startY, V);
        else pintaPanel(sc, own, V);
        // V58.8.39: el fondo de los lados entra unos px en el panel con un degradado (antes, un corte recto y duro).
        // Cuesta ~3 ms por cuadro en un equipo sin aceleración: si el bucle bajó la calidad (equipo lento), se omite.
        if (featherBand) {   // V71: costura del panel fundida también en calidad baja
          const F = PANEL_FEATHER, xl = sc.x0, xr = sc.x0 + sc.drawW, fy1 = Math.max(featherBand.y1, V.y1), fy2 = Math.min(featherBand.y2, V.y2);
          if (xl > V.x1 - F && xl < V.x2) featherStrip(xl, Math.min(xl + F, V.x2), fy1, fy2, true, featherBand.paint);
          if (xr < V.x2 + F && xr > V.x1) featherStrip(Math.max(xr - F, V.x1), xr, fy1, fy2, false, featherBand.paint);
        }
        // V116.3: el borde de abajo (terminaba en un corte recto), de lado a lado. Los pisos de verdad se dibujan después, enteros.
        if (pie && split - PIE_FEATHER < V.y2 && split > V.y1) featherStrip(Math.max(B.x1 - 80, V.x1), Math.min(B.x2 + 80, V.x2), Math.max(split - PIE_FEATHER, V.y1), split + 2, true, pie, PIE_FEATHER);
        // V60: el borde de arriba del primer tramo de Guadalajara también se funde con el cielo (antes, una línea recta
        // entre el atardecer morado de drawBackdrop y el cielo azul del dibujo, a la vista al empezar el mundo).
        if (i === 0 && losa && V.y1 < sc.startY) nubesDeDia(sc.startY, V, T);
        if (i === 0 && conArena(sc)) bancoDeNubes(sc.startY, V, T, losa);   // V116.3: cielo de día y nubes pintadas en lugar de la bruma morada
        else if (i === 0 && sc.theme === 'guadalajara') topHaze(sc.startY + sc.map.art[0].y * sc.scale, V, gdl);
        // V60: en los demás tramos de Guadalajara con dibujo trazado (Centro Histórico, Los Portales), el dibujo se pinta
        // después de las franjas y tapaba el fundido con el tramo de arriba: quedaba un corte recto a lo ancho del
        // panel. Se repite aquí el mismo fundido (y la misma sombra de unión) sobre el ancho del panel.
        if (topJoin && sc.theme === 'guadalajara') joinOverPanel(sc, topJoin, V);   // V71: unión fundida siempre
      }
    }
  }

  /* V60 · Fundido de la unión entre tramos sobre el panel dibujado (ver drawSceneBands). */
  function joinOverPanel(sc, J, V) {
    // Más corto que a los lados (64 u contra hasta 110): el dibujo es el arte principal y Sofía empieza ahí arriba.
    const { prev, a } = J, fade = Math.min(J.fade, 64), top = sc.startY + sc.map.art[0].y * sc.scale;
    if (Math.abs(top - a) > 1 || a + fade <= V.y1 || a >= V.y2) return;
    const todo = conArena(sc), x1 = todo ? V.x1 : Math.max(V.x1, sc.x0), x2 = todo ? V.x2 : Math.min(V.x2, sc.x0 + sc.drawW);   // V116.3: la pintura sigue a los lados; el mismo fundido para todo el ancho
    if (x2 <= x1) return;
    const blend = !!(prev && !prev.painted && Math.abs(prev.y2 - a) < 0.5);   // V116.2: en la ciudad, fundido sin espejo
    if (blend) bandCrossfade(prev, a, fade, { x1, x2, y1: Math.max(V.y1, a), y2: Math.min(V.y2, a + fade) });
    if (blend && sinEspejo(prev)) return;   // V116.3
    const g = ctx.createLinearGradient(0, a, 0, a + fade);
    if (J.gdl) { g.addColorStop(0, blend ? 'rgba(74,36,32,0.16)' : 'rgba(74,36,32,0.3)'); g.addColorStop(1, 'rgba(74,36,32,0)'); }
    else { g.addColorStop(0, 'rgba(6,10,18,0.3)'); g.addColorStop(1, 'rgba(6,10,18,0)'); }
    ctx.fillStyle = g; ctx.fillRect(x1, a, x2 - x1, fade);
  }

  /* V116.3 · Cielo de día arriba del primer tramo de Guadalajara. La pintura abre con cielo azul y nubes blancas, pero arriba
     se veía el atardecer morado de drawBackdrop con una bruma tapando el salto. Ahora el azul de la pintura sigue hacia
     arriba con nubes pintadas del propio juego (las de las Cascadas, separadas una por una y con el tono de esta pintura),
     y un banco de nubes cubre la línea donde empieza el dibujo. */
  const NUBES_SRC = 'assets/scenes/guadalajara_pro_v2/nubes_guadalajara.webp';
  const NUBES = [[0, 604, 657, 224], [0, 331, 458, 269], [464, 331, 435, 226]], BANCO = [0, 0, 970, 327];   // [x, y, ancho, alto] en su hoja
  function cieloLiso(y0, V) {
    if (V.y1 >= y0 + 3) return;
    const g = ctx.createLinearGradient(0, y0 - 300, 0, y0);
    g.addColorStop(0, '#2f86d8'); g.addColorStop(0.6, '#55b0f0'); g.addColorStop(1, '#7fd0ff');
    ctx.fillStyle = g; ctx.fillRect(V.x1, V.y1, V.x2 - V.x1, y0 + 3 - V.y1);
  }
  /** La primera línea del dibujo entra desde el cielo, sin corte. */
  function entradaDelCielo(y0, V) {
    const g = ctx.createLinearGradient(0, y0, 0, y0 + 14);
    g.addColorStop(0, '#7fd0ff'); g.addColorStop(1, 'rgba(127,208,255,0)');
    ctx.fillStyle = g; ctx.fillRect(V.x1, y0 - 1, V.x2 - V.x1, 15);
  }
  function cieloDeDia(y0, V, T) { cieloLiso(y0, V); nubesDeDia(y0, V, T); }
  function nubesDeDia(y0, V, T) {
    const im = image(NUBES_SRC);
    if (!ready(im)) return;
    const cx = (V.x1 + V.x2) / 2, paso = 460, o = cx * 0.35 + (ropt.calm ? 0 : T * 5);   // más lejanas que el dibujo: siguen en parte a la cámara
    for (let k = Math.floor((V.x1 - o - 330) / paso); k * paso + o < V.x2 + 330; k++) {
      const n = NUBES[((k % 3) + 3) % 3], w = 180 + rnd(k, 5) * 130, h = w * n[3] / n[2];
      ctx.globalAlpha = 0.8 + rnd(k, 11) * 0.15;
      ctx.drawImage(im, n[0], n[1], n[2], n[3], k * paso + o + rnd(k, 7) * 140 - w / 2, y0 - 232 + rnd(k, 9) * 70 - h / 2, w, h);
    }
    ctx.globalAlpha = 1;
  }
  function bancoDeNubes(y0, V, T, listo) {
    if (V.y1 > y0 + 40) return;
    if (!listo) entradaDelCielo(y0, V);   // V116.4: `listo`, ya viene en las losetas del dibujo
    const im = image(NUBES_SRC);
    if (!ready(im)) return;
    const [bx, by, bw, bh] = BANCO, w = 540, h = w * bh / bw, paso = w * (1 - 118 / bw), o = ropt.calm ? 0 : Math.sin(T * 0.05) * 30;   // los lados de la hoja vienen fundidos en 118 px: ahí se enciman
    for (let k = Math.floor((V.x1 - o - w) / paso); k * paso + o < V.x2; k++) ctx.drawImage(im, bx, by, bw, bh, k * paso + o, y0 - h + 30, w, h);
  }

  /* V60 · Bruma en el borde de arriba del dibujo del primer tramo de Guadalajara. Arriba queda el atardecer de
     drawBackdrop, cuya base es un morado casi parejo (157–164, 117–124, 191–199 de lado a lado): un degradado de ese
     color tapa la unión (opaco justo en el borde) y se desvanece TOP_HAZE u hacia abajo, antes de la primera repisa.
     Es parte del fondo: plataformas, personajes y objetos se dibujan después, nítidos. */
  const TOP_HAZE = 70, HAZE_RGB = '160,120,195';
  function topHaze(y, V, gdl) {
    const a = y - 26, b = y + TOP_HAZE;
    if (b < V.y1 || a > V.y2) return;
    const rgb = gdl && ropt.adornos ? '247,196,137' : HAZE_RGB;   // V66: bruma dorada con la escena dibujada; V116.2: morada con el cielo morado, como en la V67 (dorada se veía como una raya naranja)
    const g = ctx.createLinearGradient(0, a, 0, b), k = 26 / (b - a);
    g.addColorStop(0, 'rgba(' + rgb + ',0)');
    g.addColorStop(k, 'rgba(' + rgb + ',1)');
    g.addColorStop(k + (1 - k) * 0.3, 'rgba(' + rgb + ',0.55)');
    g.addColorStop(k + (1 - k) * 0.65, 'rgba(' + rgb + ',0.18)');
    g.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.fillStyle = g; ctx.fillRect(V.x1, Math.max(a, V.y1), V.x2 - V.x1, Math.min(b, V.y2) - Math.max(a, V.y1));
  }

  /* V58.8.39 · Bordes suaves del panel pintado. La franja del fondo (cielo, ciudad lejana y velo) se pinta en un lienzo
     aparte sobre los PANEL_FEATHER u de borde del panel y se recorta con un degradado (opaco en el borde, transparente
     hacia adentro); luego se compone encima. No repite el arte del panel a los lados (eso dejaría cornisas pintadas que
     parecen pisos), solo suaviza la línea. */
  const PANEL_FEATHER = 64, PIE_FEATHER = 96;   // V116.5: el pie se funde en el doble de alto; con 46 se veía el corte entre la plaza y el cielo
 
  let featherCv = null, featherCx = null;
  /** `pie` > 0: el borde fundido es el de abajo (y2) y mide `pie` unidades; si no, el de un lado. */
  function featherStrip(x1, x2, y1, y2, fromLeft, paint, pie) {
    if (x2 - x1 < 1 || y2 - y1 < 1 || typeof document === 'undefined') return;
    const m = ctx.getTransform();
    const dx1 = Math.floor(m.a * x1 + m.e), dx2 = Math.ceil(m.a * x2 + m.e), dy1 = Math.floor(m.d * y1 + m.f), dy2 = Math.ceil(m.d * y2 + m.f);
    const w = dx2 - dx1, h = dy2 - dy1;
    if (w < 2 || h < 2) return;
    if (!featherCv) { featherCv = document.createElement('canvas'); featherCx = featherCv.getContext('2d'); }
    if (featherCv.width < w || featherCv.height < h) { featherCv.width = Math.max(featherCv.width, w); featherCv.height = Math.max(featherCv.height, h); }
    const fc = featherCx;
    fc.setTransform(1, 0, 0, 1, 0, 0); fc.globalCompositeOperation = 'source-over'; fc.globalAlpha = 1; fc.clearRect(0, 0, w, h);
    fc.setTransform(m.a, m.b, m.c, m.d, m.e - dx1, m.f - dy1);
    fc.imageSmoothingEnabled = true; fc.imageSmoothingQuality = ctx.imageSmoothingQuality;
    const main = ctx; ctx = fc;
    try { paint([{ x1, y1, x2, y2 }]); } finally { ctx = main; }
    // El borde del panel queda en x1 (izquierda) o x2 (derecha): ahí la franja es opaca y se desvanece hacia adentro.
    const edge = fromLeft ? x1 : x2, inner = fromLeft ? x1 + PANEL_FEATHER : x2 - PANEL_FEATHER;
    const g = pie ? fc.createLinearGradient(0, y2, 0, y2 - pie) : fc.createLinearGradient(edge, 0, inner, 0);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.4, 'rgba(0,0,0,0.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    fc.globalCompositeOperation = 'destination-in'; fc.fillStyle = g; fc.fillRect(x1, y1, x2 - x1, y2 - y1);
    fc.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
    ctx.drawImage(featherCv, 0, 0, w, h, dx1, dy1, w, h);
    ctx.restore();
  }

  /* ---------- V58 · Tirolesas ---------- */
  function poleBase(W, x, y) {
    let best = Infinity;
    for (const p of W.platforms) if (p.region === 'main' && x >= p.x1 - 2 && x <= p.x2 + 2 && p.y > y + 4 && p.y < y + 230 && p.y < best) best = p.y;
    return best === Infinity ? y + 38 : best;
  }
  const ZIP_COLORS = { cable: ['#1d1a17', '#c9d2d8'], tendedero: ['#efe6d2', '#ffffff'], alga: ['#2f8f63', '#8ff0b8'], anclaje: ['#355a7a', '#9ee7ff'],
    cuerda: ['#7a5432', '#d8b98a'], liana: ['#365d37', '#92bd67'] };
  function drawZips(G, V, T) {
    for (const z of G.world.zips || []) {
      const x1 = Math.min(z.ax, z.bx), x2 = Math.max(z.ax, z.bx);
      if (x2 < V.x1 - 30 || x1 > V.x2 + 30 || z.by < V.y1 - 30 || z.ay > V.y2 + 240) continue;
      // V58.1: la cadena del barco ya está pintada (y la cuerda se ata al mirador y a una palmera): sin postes de metal;
      // en la pintada solo se ven las señales de sentido, tenues.
      const painted = !!z.painted, liana = z.look === 'liana', rope = z.look === 'cuerda' || liana;
      if (!painted) {
        if (z.poleA === undefined) { z.poleA = poleBase(G.world, z.ax, z.ay); z.poleB = poleBase(G.world, z.bx, z.by); }
        const [c1, c2] = ZIP_COLORS[z.look] || ZIP_COLORS.cable;
        hecho('cable|' + z.ax + '|' + z.ay + '|' + z.bx + '|' + z.by, 0, 0, x1 - 10, Math.min(z.ay, z.by) - 11, x2 + 10, Math.max(z.ay, z.by, z.poleA || 0, z.poleB || 0) + 20, () => {
        if (rope) for (const [x, y] of [[z.ax, z.ay], [z.bx, z.by]]) { circle(x, y, 4.5, '#5a3b22'); circle(x, y, 2.2, '#c79a5e'); }
        else for (const [x, y, yb] of [[z.ax, z.ay, z.poleA], [z.bx, z.by, z.poleB]]) {
          fillRect(x - 3, y - 8, 6, yb - y + 8, '#2c3138'); fillRect(x - 1, y - 8, 2, yb - y + 8, '#8a929c', 0.55);
          fillRect(x - 9, y - 10, 18, 4, '#2c3138'); circle(x, y, 4.2, '#c9d2d8'); circle(x, y, 1.8, '#2c3138');
        }
        line(z.ax, z.ay, z.bx, z.by, c1, 1, rope ? 3.2 : 2.6);
        line(z.ax, z.ay - 1, z.bx, z.by - 1, c2, 0.55, 1);
        if (rope && !liana) for (let s = 8; s < z.len - 6; s += 9) { const px = z.ax + z.ux * s, py = z.ay + z.uy * s; line(px - 2, py - 1.5, px + 2, py + 1.5, '#4a2f1b', 0.6, 1); }
        if (z.look === 'tendedero') for (let s = 30, k = 0; s < z.len - 24; s += 34, k++) {   // la ropa tendida
          const px = z.ax + z.ux * s, py = z.ay + z.uy * s;
          fillRect(px - 6, py + 1, 12, 13 + (k % 3) * 3, ['#ff5d8f', '#ffd166', '#06d6a0', '#4cc9f0'][k % 4], 0.85);
        }
        });
      }
      // Señales de sentido que avanzan por el cable.
      const seña = 'seña|' + z.ux.toFixed(3) + '|' + z.uy.toFixed(3) + painted;
      abreLote();
      for (let s = ((T * 70) % 80) + 20; s < z.len - 20; s += 80) {
        const px = z.ax + z.ux * s, py = z.ay + z.uy * s;
        if (px < V.x1 - 10 || px > V.x2 + 10 || py < V.y1 - 10 || py > V.y2 + 10) continue;
        hecho(seña, px, py, -10, -13, 10, 9, () => tri(z.ux * 5, z.uy * 5 - 3, -z.ux * 4, -z.uy * 4 - 7, -z.ux * 4, -z.uy * 4 + 1, '#d9ff65', painted ? 0.32 : 0.55));
      }
      cierraLote();
      if (z.look === 'alga') for (let s = 26, k = 0; s < z.len - 20; s += 30, k++) {
        const px = z.ax + z.ux * s, py = z.ay + z.uy * s, sw = cuant(Math.sin(T * 2 + k) * 3, 0.6);
        if (px < V.x1 - 10 || px > V.x2 + 10 || py < V.y1 - 20 || py > V.y2 + 10) continue;
        hecho('alga|' + sw.toFixed(1), px, py, -6, -2, 6, 15, () => line(0, 0, sw, 12, '#3fae7a', 0.8, 2.2));
      }
      if (liana) for (let s = 18, k = 0; s < z.len - 12; s += 28, k++) {
        const px = z.ax + z.ux * s, py = z.ay + z.uy * s, side = k % 2 ? 1 : -1, sway = cuant(Math.sin(T * 2 + k) * 2, 0.5);
        if (px < V.x1 - 12 || px > V.x2 + 12 || py < V.y1 - 12 || py > V.y2 + 10) continue;
        hecho('hojita|' + side + '|' + sway.toFixed(1), px, py, -12, -2, 12, 11, () => {
        line(0, 0, side * (5 + sway), 7, '#49783d', 0.9, 1.4);
        ellipse(side * (5 + sway), 7, 3.2, 1.8, '#92bd67', 0.9);
        });
      }
    }
  }

  /* ---------- V58.2 · Cuerdas para columpiarse ----------
     columpio: estructura de patio (dos postes en A y travesaño) con llanta; liana: rama y bejuco con hojas;
     cable: viga metálica y cable de acero. Si Sofía cuelga, la cuerda sigue su ángulo; suelta, oscila y se calma. */
  function drawRopes(G, V, T) {
    const P = G.P, R = NS.CONFIG.rope;
    for (const r of G.world.ropes || []) {
      if (r.ax < V.x1 - 220 || r.ax > V.x2 + 220 || r.ay > V.y2 + 20 || r.ay + r.len < V.y1 - 200) continue;
      const held = P.rope === r;
      let a = held ? P.ropeA : Math.sin(T * 1.3 + r.ax * 0.01) * 0.045;
      if (!held && r.relT !== undefined) { const dtR = G.world.t - r.relT; if (dtR < 4) a += r.relA * Math.exp(-1.2 * dtR) * Math.cos(dtR * 3.4); }
      const tipX = r.ax + Math.sin(a) * r.len, tipY = r.ay + Math.cos(a) * r.len;
      if (r.look === 'columpio') {
        const base = r.base || r.ay + 290, half = 150;
        hecho('columpio|' + r.ax + '|' + r.ay, 0, 0, r.ax - half - 40, r.ay - 8, r.ax + half + 40, base + 8, () => {
        for (const sx of [-1, 1]) { line(r.ax + sx * half, r.ay, r.ax + sx * (half + 26), base, '#2f6fae', 1, 6); line(r.ax + sx * half, r.ay, r.ax + sx * (half - 26), base, '#2f6fae', 1, 6);
          ellipse(r.ax + sx * (half + 26), base + 2, 12, 3.5, '#101820', 0.35); ellipse(r.ax + sx * (half - 26), base + 2, 12, 3.5, '#101820', 0.35); }
        fillRR(r.ax - half - 8, r.ay - 6, half * 2 + 16, 9, 3, '#e8453c'); fillRect(r.ax - half - 8, r.ay - 6, half * 2 + 16, 2.5, '#ffb0a0', 0.8);
        });
        for (const sx of [-1, 1]) { line(r.ax + sx * 13, r.ay + 3, tipX + sx * 13, tipY + 4, '#2c3138', 1, 3.4); line(r.ax + sx * 13, r.ay + 3, tipX + sx * 13, tipY + 4, '#c8d2da', 1, 1.6);
          circle(r.ax + sx * 13, r.ay + 4, 3.4, '#39424c'); circle(r.ax + sx * 13, r.ay + 4, 1.5, '#e8f0f4'); }
        const giro = cuant(-a, 0.02);
        hecho('asiento|' + giro.toFixed(2), tipX, tipY + 6, -22, -22, 22, 22, () => { ctx.rotate(giro);
        fillRR(-19, -3, 38, 10, 3, '#6b4423'); fillRR(-19, -3, 38, 4, 3, '#a9743f'); fillRect(-19, 3, 38, 2, '#3f2812');
        circle(-13, 1, 1.8, '#d8dde2'); circle(13, 1, 1.8, '#d8dde2'); });   // V67: asiento y anclajes visibles
      } else if (r.look === 'liana') {
        hecho('rama', r.ax, r.ay, -41, -27, 41, 5, () => { fillRR(-34, -9, 68, 12, 6, '#5a3b22'); circle(-30, -10, 9, '#2f8f3e', 0.9); circle(28, -12, 11, '#3fae4f', 0.9); circle(2, -15, 10, '#2f8f3e', 0.9); });
        line(r.ax, r.ay, tipX, tipY, '#3d7a2a', 1, 4); line(r.ax, r.ay, tipX, tipY, '#7fc95a', 0.7, 1.4);
        for (let k = 0.15; k < 1; k += 0.17) { const lx = r.ax + Math.sin(a) * r.len * k, ly = r.ay + Math.cos(a) * r.len * k; hecho('hojaLiana', lx + 5, ly, -6, -4, 6, 4, () => ellipse(0, 0, 5, 2.6, '#4fb85a', 0.9)); }
      } else {
        hecho('viga', r.ax, r.ay, -31, -9, 31, 3, () => { fillRR(-30, -8, 60, 10, 3, '#8a96a8'); fillRect(-30, -8, 60, 2, '#d7e3f2'); });
        line(r.ax, r.ay, tipX, tipY, '#c9d2d8', 1, 2.4); line(r.ax, r.ay, tipX, tipY, '#4a5664', 0.6, 0.8);
        ring(tipX, tipY + 3, 5, 5, '#9ee7ff', 0.9, 2);
      }
      if (!held && G.state === 'playing' && Math.hypot(P.x - r.ax, P.y - (r.ay + r.len)) < 260) {
        tri(tipX - 6, tipY + 18, tipX + 6, tipY + 18, tipX, tipY + 10, '#d9ff65', 0.45 + 0.35 * Math.sin(T * 6));   // aviso: se puede agarrar
      }
    }
  }

  /* Indicador discreto de bajada (p. ej. tras la barda del primer columpio) para guiar sin saturar la escena. */
  function drawDescentCues(G, V, T) {
    if (G.room || G.state === 'menu') return;
    const plList = G.world && G.world.platforms;
    if (!plList) return;
    for (const p of aLaVista(G.world, V)) {
      if (!p.descentCue) continue;
      if (p.x2 < V.x1 - 80 || p.x1 > V.x2 + 80 || p.y < V.y1 - 80 || p.y > V.y2 + 120) continue;
      const cx = (p.x1 + p.x2) * 0.5 + 8;
      const dropX = p.x2 + 22;
      const bob = Math.sin(T * 2.2) * 2.5;
      const alpha = 0.28 + 0.1 * Math.sin(T * 2.2);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Dos flechitas suaves y discretas en el borde de bajada hacia el balcón inferior
      for (let i = 0; i < 2; i++) {
        const yy = p.y + 16 + i * 13 + bob;
        ctx.strokeStyle = 'rgba(8, 16, 28, 0.35)';
        ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(dropX - 6, yy - 4); ctx.lineTo(dropX, yy + 2); ctx.lineTo(dropX + 6, yy - 4); ctx.stroke();
        ctx.strokeStyle = 'rgba(225, 242, 255, ' + (alpha * (1 - i * 0.22)).toFixed(3) + ')';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(dropX - 6, yy - 4); ctx.lineTo(dropX, yy + 2); ctx.lineTo(dropX + 6, yy - 4); ctx.stroke();
      }
      // Marca mínima sobre la cornisa atravesable
      const ly = p.y - 10 + bob * 0.5;
      ctx.strokeStyle = 'rgba(225, 242, 255, ' + (alpha * 0.8).toFixed(3) + ')';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cx - 4, ly - 3); ctx.lineTo(cx, ly + 1); ctx.lineTo(cx + 4, ly - 3); ctx.stroke();
      ctx.restore();
    }
  }

  /* ---------- V58 · Vehículos y trampolines con aspecto ---------- */
  function drawLookPlatform(p, T, G) {
    const x = p.x1, y = p.y, w = p.x2 - p.x1, look = p.look, mv = p.dx || 0;
    if (look === 'camion') {
      const bus = image(BUS_FRAMES[0]);
      if (ready(bus)) {
        const k = w / 490, dw = 512 * k, dh = 341 * k;
        ctx.save();
        if (mv < 0) { ctx.translate(x + w / 2, 0); ctx.scale(-1, 1); ctx.translate(-(x + w / 2), 0); }
        ctx.drawImage(bus, x - 14 * k, y - 70 * k + Math.sin(T * 30) * 0.4, dw, dh);
        ctx.restore();
        fillRect(x + 6, y - 1, w - 12, 3, '#d9ff65', 0.55);
        return;
      }
    }
    if (look === 'nave') {
      // V58.1: el OVNI de la capa de naves de la Luna V5; Sofía pisa el borde del platillo (la cúpula queda detrás).
      const sheet = image(UFO.src);
      if (ready(sheet)) {
        const r = UFO.box, dw = w * 1.18, dh = dw * r[3] / r[2], bob = Math.sin(T * 2.2 + x * 0.01) * 0.8;
        ellipse(x + w / 2, y + dh * 0.62, dw * 0.32, 5, '#b98cff', 0.25 + 0.12 * Math.sin(T * 5 + x));   // haz bajo el platillo
        ctx.drawImage(sheet, r[0], r[1], r[2], r[3], x + w / 2 - dw / 2, y - dh * UFO.rim + bob, dw, dh);
        fillRect(x + 8, y - 1, w - 16, 2, '#c9b5ff', 0.5);
        return;
      }
    }
    if (look === 'pez') {
      // V58.1: pez tropical dibujado (naranja con franjas, como los del arrecife del arte V4); el lomo es la plataforma.
      const bh = Math.max(14, w * 0.34), wag = Math.sin(T * 7 + x * 0.05) * 0.35;
      ctx.save(); ctx.translate(x + w / 2, y + bh * 0.52);
      if (mv < 0) ctx.scale(-1, 1);
      ctx.rotate(Math.sin(T * 3 + x) * 0.04);
      ctx.save(); ctx.translate(-w * 0.46, 0); ctx.rotate(wag);
      ctx.fillStyle = '#e8641f'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-w * 0.24, -bh * 0.55); ctx.quadraticCurveTo(-w * 0.17, 0, -w * 0.24, bh * 0.55); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#f08a2a'; ctx.beginPath(); ctx.moveTo(-w * 0.12, -bh * 0.46); ctx.quadraticCurveTo(w * 0.06, -bh * 0.95, w * 0.2, -bh * 0.44); ctx.closePath(); ctx.fill();
      ellipse(0, 0, w * 0.5, bh * 0.5, '#f58a24');
      ellipse(w * 0.05, -bh * 0.12, w * 0.4, bh * 0.28, '#ffb04a', 0.85);
      for (const sx of [-0.16, 0.18]) { ctx.fillStyle = '#fff6ea'; ctx.beginPath(); ctx.ellipse(w * sx, 0, w * 0.05, bh * 0.47, 0, 0, Math.PI * 2); ctx.fill(); }
      circle(w * 0.36, -bh * 0.1, Math.max(2, bh * 0.12), '#fffdf5'); circle(w * 0.37, -bh * 0.1, Math.max(1.2, bh * 0.07), '#1a1410');
      ctx.restore();
      tri(x + w / 2 - 6, y - 12, x + w / 2 + 6, y - 12, x + w / 2, y - 20, '#ffe27a', 0.45 + 0.3 * Math.sin(T * 6 + x));
      return;
    }
    if (look === 'bote') {
      // V58.1: barca de madera (misma madera que el puente de cuerda del arte) flotando en la superficie.
      const bob = Math.sin(T * 1.6 + x * 0.01) * 1.2;
      hecho('bote|' + w, x, y + bob, -12, -12, w + 25, 23, () => {
      const x = 0, y = 0;
      ctx.fillStyle = '#6b4226'; ctx.beginPath(); ctx.moveTo(x - 10, y - 2); ctx.lineTo(x + w + 10, y - 2);
      ctx.quadraticCurveTo(x + w + 2, y + 17, x + w - 14, y + 19); ctx.lineTo(x + 14, y + 19); ctx.quadraticCurveTo(x - 2, y + 17, x - 10, y - 2); ctx.fill();
      for (let i = 1; i <= 2; i++) line(x - 6 + i * 2, y + i * 6, x + w + 6 - i * 2, y + i * 6, '#4a2c18', 0.8, 1.2);
      fillRR(x - 10, y - 4, w + 20, 5, 2, '#c79a5e');
      fillRect(x + w * 0.3, y - 2, 4, 6, '#8a5a35'); fillRect(x + w * 0.66, y - 2, 4, 6, '#8a5a35');
      line(x + w * 0.62, y - 10, x + w + 22, y + 20, '#a07448', 0.95, 2.4);   // remo
      });
      return;
    }
    if (look === 'manta') {
      const flap = Math.sin(T * 3 + x * 0.01) * 6;
      ctx.save(); ctx.translate(x + w / 2, y + 7); if (mv < 0) ctx.scale(-1, 1);
      ctx.fillStyle = '#28546f'; ctx.beginPath(); ctx.moveTo(-w / 2, flap); ctx.quadraticCurveTo(-w * 0.2, -6, w * 0.32, -3); ctx.lineTo(w / 2, 2);
      ctx.quadraticCurveTo(w * 0.1, 10, -w / 2, flap); ctx.fill();
      ctx.fillStyle = '#3f7c99'; ctx.beginPath(); ctx.ellipse(w * 0.05, -1, w * 0.3, 5, 0, 0, Math.PI * 2); ctx.fill();
      line(-w / 2, flap, -w / 2 - 26, flap + 8, '#1c3d52', 1, 2);
      circle(w * 0.3, -2, 1.6, '#e8fbff'); ctx.restore();
      fillRect(x + 8, y - 1, w - 16, 2, '#9ff3ff', 0.5);
      return;
    }
    if (look === 'balsa') {
      hecho('balsa|' + w, x, y, -1, -3, w + 1, 16, () => {
      const x = 0, y = 0;
      for (let i = 0; i < 4; i++) { fillRR(x, y + i * 3.2 - 1, w, 6, 3, i % 2 ? '#8a5a35' : '#9b6a40'); }
      line(x + 10, y - 1, x + 10, y + 12, '#e8d7a8', 0.9, 1.5); line(x + w - 10, y - 1, x + w - 10, y + 12, '#e8d7a8', 0.9, 1.5);
      });
      return;
    }
    if (look === 'tren') {
      hecho('trenecito|' + w, x, y, -5, -2, w + 5, 40, () => {
      const x = 0, y = 0;
      fillRR(x - 4, y, w + 8, 32, 7, '#c9cfd3'); fillRect(x - 4, y + 22, w + 8, 6, '#7a1f3d');
      for (let wx = x + 8; wx < x + w - 18; wx += 26) { fillRR(wx, y + 6, 18, 12, 2, '#16303d'); fillRect(wx + 2, y + 8, 14, 8, '#ffe6a0', 0.35); }
      circle(x + 14, y + 33, 5, '#101418'); circle(x + w - 14, y + 33, 5, '#101418');
      fillRect(x, y - 1, w, 2.5, '#d9ff65', 0.6);
      });
      return;
    }
    if (look === 'carrito') {
      const c = p.theme === 'escuela' ? '#2f9a6a' : '#d6453b';
      hecho('carrito|' + w + c, x, y, -1, -1, w + 1, 35, () => {
      const x = 0, y = 0;
      fillRR(x + 2, y, w - 4, 20, 4, c); fillRect(x + 2, y, w - 4, 3, '#f4efe4');
      for (let sx = x + 10; sx < x + w - 10; sx += 18) fillRect(sx, y + 6, 8, 9, '#f6c344', 0.75);
      ellipse(x + w / 2, y + 29, w * 0.46, 4, '#0a0f14', 0.4);   // V67: sombra de contacto, ya no flota
      line(x + 14, y + 18, x + 14, y + 26, '#39424c', 1, 3); line(x + w - 14, y + 18, x + w - 14, y + 26, '#39424c', 1, 3);
      circle(x + 14, y + 23, 5, '#101418'); circle(x + w - 14, y + 23, 5, '#101418'); circle(x + 14, y + 23, 2, '#8b969c'); circle(x + w - 14, y + 23, 2, '#8b969c');
      });
      return;
    }
    // Sin aspecto propio o sin imagen: la tarima de siempre.
    if (!drawSkinned('hazard', x, x + w, y, SKIN_H.moving)) fillRR(x, y, w, 10, 3, '#8d5639');
  }

  function drawCoral(s, V) {
    const x1 = s.x1, w = s.x2 - s.x1, top = Math.max(s.y1, V.y1 - 10), bot = Math.min(s.y2, V.y2 + 10);
    if (bot <= top) return;
    const g = ctx.createLinearGradient(x1, 0, x1 + w, 0);
    g.addColorStop(0, '#9c3f7a'); g.addColorStop(0.5, '#ff7aa2'); g.addColorStop(1, '#b8487e');
    ctx.fillStyle = g; rr(x1, top, w, bot - top, 10); ctx.fill();
    for (let yy = Math.ceil(top / 26) * 26; yy < bot; yy += 26) {
      circle(x1 + 4, yy + 6, 6, '#ff9ab8', 0.8); circle(x1 + w - 4, yy + 18, 5, '#ffb07a', 0.75); circle(x1 + w / 2, yy + 12, 2.5, '#fff1f4', 0.6);
    }
    if (s.y1 >= V.y1 - 20) for (let i = 0; i < 4; i++) line(x1 + 6 + i * (w - 12) / 3, s.y1, x1 + 2 + i * (w - 8) / 3, s.y1 - 14 - (i % 2) * 6, '#ff9ab8', 0.9, 3);
  }

  function drawCascades(G, V, T) {
    for (const z of G.world.waters || []) {
      for (const d of z.drains || []) {
        if (d.x2 < V.x1 || d.x1 > V.x2 || z.y2 > V.y2) continue;
        // V58.1: bajo una brecha del mar pintado la cascada se deshace en el agua si no hay repisa cerca (sin salpicar el aire).
        if (d.fallTo === undefined) {
          const cx = (d.x1 + d.x2) / 2, pb = poleBase(G.world, cx, z.y2 + 12);
          const near = G.world.platforms.some((p) => p.region === 'main' && p.kind !== 'moving' && cx >= p.x1 - 2 && cx <= p.x2 + 2 && p.y > z.y2 + 16 && p.y < z.y2 + 200);
          d.splash = !z.breach || near; d.fallTo = d.splash ? pb : z.y2 + 240;
        }
        const y1 = z.y2, y2 = Math.min(d.fallTo, V.y2 + 20), w = d.x2 - d.x1;
        if (y2 <= V.y1) continue;
        const g = ctx.createLinearGradient(0, y1, 0, d.splash ? y2 : d.fallTo);
        g.addColorStop(0, 'rgba(120,220,255,0.55)'); g.addColorStop(1, d.splash ? 'rgba(120,220,255,0.12)' : 'rgba(120,220,255,0)');
        ctx.fillStyle = g; ctx.fillRect(d.x1 + 4, y1, w - 8, y2 - y1);
        for (let i = 0; i < 5; i++) {
          const sx = d.x1 + 8 + i * (w - 16) / 4, off = (T * 260 + i * 37) % 60;
          for (let yy = y1 + off; yy < y2; yy += 60) line(sx, yy, sx, Math.min(y2, yy + 22), '#e9fbff', 0.5, 1.6);
        }
        if (d.splash) ellipse((d.x1 + d.x2) / 2, d.fallTo, w * 0.6, 6, '#e9fbff', 0.35 + 0.15 * Math.sin(T * 8));
      }
    }
  }

  function drawBackdrop(G, V) {
    const top = G.world.scenes[0];
    if (conArena(top) && G.missionId === 'guadalajara') { if (V.y1 < top.startY && !porLosetas(top)) cieloDeDia(top.startY, V, G.world.t || 0); }
    else if (top.theme === 'guadalajara' && V.y1 < top.startY) {
      const sky = image('assets/parallax/guadalajara_v584/00_cielo_atardecer.webp');
      const h = top.startY - V.y1;
      if (ready(sky)) ctx.drawImage(sky, V.x1, V.y1, V.x2 - V.x1, h);
    }
    drawSceneBands(G, V);
  }

  /* V56 · Capa de atmósfera urbana. Decoración determinista sin colisiones y
     recortada al área visible; mantiene intactos fondos, parallax y plataformas. */
  function drawToxiAtmosphere(G, V, T) {
    const art = NS.TOXI_STYLE;
    if (!art || G.room) return;
    for (const sc of G.world.scenes) {
      if (!inView(V, sc.x0, sc.startY, sc.x0 + sc.drawW, sc.endY)) continue;
      const p = art.forScene(sc);
      const x1 = Math.max(V.x1, sc.x0), x2 = Math.min(V.x2, sc.x0 + sc.drawW);
      const y1 = Math.max(V.y1, sc.startY), y2 = Math.min(V.y2, sc.endY);
      if (x2 <= x1 || y2 <= y1) continue;
      const iw = x2 - x1, ih = y2 - y1;
      /* V100: fuera el velo y los motivos flotantes antiguos (V56) sobre el fondo verdadero; queda solo la placa del tramo. */
      // Identidad independiente por tramo: señal que aparece solo cerca del inicio.
      const plaqueY = sc.startY + 57;
      if (ropt.adornos && plaqueY >= y1 - 32 && plaqueY <= y2 + 32) {   // V116.5: el nombre ya va en el marcador; la placa tapaba enemigos y fondo
        const w = Math.min(218, sc.drawW - 24);
        // V58.8.39: si el poste de la parada (inicio del tramo) cae bajo el letrero, el letrero se recorre a su derecha
        // (antes, el icono verde del camión tapaba el nombre: «ECOS DEL C…»).
        let x = sc.x0 + 12;
        for (const cp of G.world.checkpoints || []) {
          const cx = cp.x + (G.world.schoolMission ? -32 : 30);
          if (cp.scene === sc.index && cx + 20 > x && cx - 20 < x + w && cp.y - 78 < plaqueY + 15 && cp.y > plaqueY - 15) x = Math.min(cx + 26, sc.x0 + sc.drawW - w - 12);
        }
        hecho('placaTramo|' + p.tag + '|' + w, x, plaqueY, -1, -16, w + 1, 16, () => {
        fillRR(0, -15, w, 30, 6, '#09111d', 0.64);
        fillRect(2, -11, 3, 22, p.accent, 0.9);
        text(p.tag, 12, 0, 9, p.accent, 'left', 850);
        line(12, 9, w - 9, 9, p.edge, 0.58, 1);
        });
      }
    }
  }

  /* El indicador de amenaza no cambia hitboxes ni timings de ataque.
     Prioriza leer el amago, dirección de carga y momento de contraatacar. */
  function drawToxiThreat(f, T) {
    if (f.dead || !NS.TOXI_STYLE) return;
    const p = NS.TOXI_STYLE.forEnemy(f.kind);
    const flyer = !!(NS.Enemies.TYPES[f.kind] && NS.Enemies.TYPES[f.kind].flyer);
    const fy = flyer ? f.y : f.y - f.h * 0.55;
    const pulse = 0.5 + 0.5 * Math.sin(T * 10 + f.phase);
    if (f.isBoss && f.enraged) {
      ring(f.x, fy, f.w * 0.78 + pulse * 4, f.h * 0.85 + pulse * 4, p.color, 0.2 + pulse * 0.18, 2.1);
      for (let i = 0; i < 3; i++) {
        const a = T * 1.8 + i * 2.094;
        circle(f.x + Math.cos(a) * (f.w * 0.65), fy + Math.sin(a) * (f.h * 0.6), 2.6, p.color, 0.75);
      }
    }
    if (['windup', 'aim', 'telegraph', 'alert'].includes(f.state)) {
      const tipX = f.x + (f.dir || 1) * Math.max(20, f.w * 0.7);
      ring(f.x, fy, Math.max(18, f.w * 0.63) + 3 * pulse, Math.max(16, f.h * 0.7) + 2 * pulse, p.color, 0.32 + 0.2 * pulse, 2.2);
      line(f.x, fy, tipX, fy - 5, p.color, 0.55 + pulse * 0.26, 2.6);
      tri(tipX, fy - 10, tipX + (f.dir || 1) * 11, fy - 5, tipX, fy, p.color, 0.75);
      if (f.state === 'aim' || f.state === 'telegraph') {
        ring(tipX + (f.dir || 1) * 14, fy - 5, 9, 9, p.color, 0.35 + 0.18 * pulse, 1.6);
      }
    } else if (f.state === 'charge') {
      const d = f.dir || 1;
      for (let i = 0; i < 3; i++) {
        line(f.x - d * (12 + i * 9), fy - 10 + i * 6, f.x - d * (29 + i * 9), fy - 10 + i * 6, p.color, 0.42 - i * 0.11, 2);
      }
    } else if (f.state === 'dizzy') {
      ring(f.x, flyer ? f.y + 12 : f.y + 2, Math.max(16, f.w * 0.55), 6, '#dbff7a', 0.45 + pulse * 0.2, 2.3);
    }
  }

  /* Fuente del fondo de cada tramo (la pinta drawSceneBands):
     - Con archivo: la imagen del tramo, teñida con su tinte; si aún no carga, usa el fondo procedural como respaldo.
     - Sin archivo: fondo procedural (azoteas, metro, Tlaquepaque, Barranca) pintado una vez en un lienzo.
     V59.1.0: se quitó drawScenes, el dibujo anterior del panel central: ya no se llamaba desde ningún lado. */
  const bgCache = new Map();
  function sceneSource(sc) {
    if (sc.file) {
      const source = tintedImage(sc.file, sc.tint, sceneArtW(sc));
      if (source) return source;
    }
    if (!sc.bg) return null;
    if (bgCache.has(sc.bg)) return bgCache.get(sc.bg);
    const painter = PAINTERS[sc.bg];
    if (!painter) return null;
    const c = document.createElement('canvas');
    c.width = sc.map.width; c.height = sc.map.height;
    const ok = painter(c.getContext('2d'), c.width, c.height);
    if (ok === false) return null; // depende de una imagen que aún no carga: se reintenta
    c._noMirror = sc.bg === 'metro';
    bgCache.set(sc.bg, fija(c));
    return c;
  }
  /* ---------- Fondos procedurales de los niveles nuevos ---------- */
  function rngOf(seed) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
  function skyGradient(x, w, h, stops) {
    const g = x.createLinearGradient(0, 0, 0, h);
    for (const [o, c] of stops) g.addColorStop(o, c);
    x.fillStyle = g; x.fillRect(0, 0, w, h);
  }
  function skyline(x, w, base, minH, maxH, color, lit, r, winColor) {
    let px = -10;
    while (px < w + 10) {
      const bw = 26 + r() * 60, bh = minH + r() * (maxH - minH);
      x.fillStyle = color; x.fillRect(px, base - bh, bw, bh + 2);
      if (r() < 0.3) { x.fillRect(px + bw * 0.4, base - bh - 14, 3, 14); } // antena
      if (lit) {
        for (let wy = base - bh + 8; wy < base - 8; wy += 11) for (let wx = px + 5; wx < px + bw - 6; wx += 9) {
          if (r() < lit) { x.fillStyle = winColor; x.fillRect(wx, wy, 4, 5); }
        }
      }
      px += bw + 2 + r() * 8;
    }
  }
  /* V51 · Ayudas para los fondos procedurales (se pintan una sola vez y quedan en caché: no cuestan por fotograma). */
  function glow(x, cx, cy, rad, rgb, a) {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  // Grano: motas claras y oscuras de 1–2 px que quitan lo "plano" de los rellenos lisos.
  function grain(x, x0, y0, w, h, r, density, alpha) {
    const n = Math.round(w * h * density);
    for (let i = 0; i < n; i++) {
      x.globalAlpha = alpha * (0.35 + r() * 0.65); x.fillStyle = r() < 0.5 ? '#000000' : '#ffffff';
      x.fillRect(x0 + ((r() * w) | 0), y0 + ((r() * h) | 0), 1 + ((r() * 2) | 0), 1);
    }
    x.globalAlpha = 1;
  }
  // Guirnalda de foquitos: cable colgado (curva) y focos con halo.
  function bulbs(x, x1, y1, x2, y2, sag, step, colors, r) {
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 + sag * 2;
    x.strokeStyle = 'rgba(25,18,24,0.8)'; x.lineWidth = 1.2;
    x.beginPath(); x.moveTo(x1, y1); x.quadraticCurveTo(mx, my, x2, y2); x.stroke();
    const n = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / step));
    for (let i = 1; i < n; i++) {
      const t = i / n, u = 1 - t;
      const bx = u * u * x1 + 2 * u * t * mx + t * t * x2, by = u * u * y1 + 2 * u * t * my + t * t * y2 + 4;
      const c = colors[(i + ((r() * 3) | 0)) % colors.length];
      glow(x, bx, by, 11, c, 0.35);
      x.fillStyle = `rgb(${c})`; x.beginPath(); x.arc(bx, by, 2.4, 0, Math.PI * 2); x.fill();
    }
  }
  const PAINTERS = {
    /* Azoteas de la colonia al anochecer: cielo, ciudad lejana (capas del atlas de paralaje pixel-art del
       proyecto, sin las tiendas), azoteas vecinas con tinacos y antenas, y tendederos con papel picado. */
    azoteas(x, w, h) {
      const atlas = image('assets/backgrounds/atlas_parallax_city.webp');
      if (!ready(atlas)) return false;
      const r = rngOf(4417);
      skyGradient(x, w, h, [[0, '#14173c'], [0.35, '#3a2c63'], [0.58, '#8c4a6e'], [0.74, '#f08a4b'], [0.86, '#ffb86b'], [1, '#3b2a4a']]);
      for (let i = 0; i < 70; i++) { x.globalAlpha = 0.4 + r() * 0.5; x.fillStyle = '#fff6d8'; x.fillRect(r() * w, r() * h * 0.42, 1.6, 1.6); }
      x.globalAlpha = 1;
      glow(x, w * 0.72, h * 0.13, 70, '255,217,160', 0.16);
      x.fillStyle = '#ffd9a0'; x.beginPath(); x.arc(w * 0.72, h * 0.13, 22, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#14173c'; x.beginPath(); x.arc(w * 0.72 + 9, h * 0.13 - 5, 19, 0, Math.PI * 2); x.fill();
      // Nubes tenues del atardecer.
      for (let i = 0; i < 6; i++) {
        const cx = r() * w, cy = h * (0.16 + r() * 0.16), cw = 60 + r() * 90;
        x.globalAlpha = 0.07 + r() * 0.07; x.fillStyle = '#ffd2c2';
        for (let k = 0; k < 4; k++) { x.beginPath(); x.ellipse(cx + (k - 1.5) * cw * 0.28, cy + Math.sin(k * 1.7) * 5, cw * 0.32, 9 + r() * 6, 0, 0, Math.PI * 2); x.fill(); }
      }
      x.globalAlpha = 1;
      x.imageSmoothingEnabled = false;
      // Capa lejana: nubes y siluetas (franja 300–600 del atlas).
      x.globalAlpha = 0.9; x.drawImage(atlas, 330, 300, w, 300, 0, h * 0.40, w, 300); x.globalAlpha = 1;
      x.imageSmoothingEnabled = true;
      // V51: azoteas vecinas en silueta; los tinacos y antenas se apoyan en ellas (antes flotaban en el cielo).
      const roofs = [];
      for (let rx = -10; rx < w;) { const rw = 46 + r() * 74, top = h * 0.365 - r() * 26; roofs.push({ x1: rx, x2: rx + rw, top }); rx += rw; }
      for (const f of roofs) {
        x.fillStyle = '#141428'; x.fillRect(f.x1, f.top, f.x2 - f.x1, h * 0.405 - f.top);
        x.fillStyle = '#2b2846'; x.fillRect(f.x1, f.top, f.x2 - f.x1, 2);                     // pretil
        if (r() < 0.45) { // cuarto de azotea con ventanita encendida
          const cx = f.x1 + 8 + r() * Math.max(4, f.x2 - f.x1 - 40);
          x.fillStyle = '#141428'; x.fillRect(cx, f.top - 18, 26, 18);
          x.fillStyle = '#ffcf7a'; x.fillRect(cx + 8, f.top - 12, 7, 6); glow(x, cx + 11, f.top - 9, 16, '255,200,110', 0.25);
        }
      }
      // Las azoteas se desvanecen hacia las nubes (sin un borde recto que corte el cielo).
      for (let fy = 0; fy < 24; fy++) { x.globalAlpha = 1 - (fy + 1) / 25; x.fillStyle = '#141428'; x.fillRect(0, h * 0.405 + fy * 2, w, 2); }
      x.globalAlpha = 1;
      for (let i = 0; i < 5; i++) { // tinacos sobre las azoteas
        const f = roofs[1 + Math.floor(r() * (roofs.length - 2))], tx = f.x1 + 14 + r() * Math.max(2, f.x2 - f.x1 - 28), base = f.top;
        x.fillStyle = '#0f1020';
        x.fillRect(tx - 9, base - 12, 3, 12); x.fillRect(tx + 6, base - 12, 3, 12);           // base metálica
        x.beginPath(); x.ellipse(tx, base - 26, 13, 16, 0, 0, Math.PI * 2); x.fill();          // tinaco
        x.fillRect(tx - 7, base - 45, 14, 5);                                                  // tapa
        x.fillStyle = '#25264a'; x.fillRect(tx - 10, base - 32, 2, 12);                        // brillo
      }
      x.strokeStyle = '#0f1020'; x.lineWidth = 1.4;                                            // antenas
      for (let i = 0; i < 6; i++) {
        const f = roofs[Math.floor(r() * roofs.length)], ax = f.x1 + r() * (f.x2 - f.x1), top = f.top - 24 - r() * 22;
        x.beginPath(); x.moveTo(ax, f.top); x.lineTo(ax, top); x.moveTo(ax - 8, top + 6); x.lineTo(ax + 8, top + 6); x.moveTo(ax - 5, top + 12); x.lineTo(ax + 5, top + 12); x.stroke();
      }
      x.imageSmoothingEnabled = false;
      x.drawImage(atlas, 420, 0, w, 300, 0, h * 0.55, w, 300);                                   // capa cercana con postes
      x.drawImage(atlas, 460, 600, w, 258, 0, h - 258, w, 258);                                  // departamentos (sin tiendas)
      x.imageSmoothingEnabled = true;
      const flags = ['#ff5d8f', '#ffd166', '#06d6a0', '#4cc9f0', '#f77f00', '#b5179e'];
      for (let row = 0; row < 3; row++) {
        const y0 = 70 + row * 210 + r() * 30, sag = 18 + r() * 10;
        x.strokeStyle = 'rgba(30,20,30,0.7)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(0, y0); x.quadraticCurveTo(w / 2, y0 + sag * 2, w, y0); x.stroke();
        for (let fx = 10; fx < w; fx += 22) {
          const t = fx / w, fy = y0 + 4 * sag * t * (1 - t);
          x.globalAlpha = 0.85; x.fillStyle = flags[(fx / 22 + row) % flags.length | 0];
          x.beginPath(); x.moveTo(fx, fy); x.lineTo(fx + 14, fy); x.lineTo(fx + 14, fy + 15); x.lineTo(fx + 7, fy + 19); x.lineTo(fx, fy + 15); x.closePath(); x.fill();
        }
        x.globalAlpha = 1;
      }
      grain(x, 0, 0, w, h * 0.45, r, 0.025, 0.06);
      return true;
    },
    /* Estación subterránea de la Línea 3: azulejo, columnas, letreros colgantes, carteles enmarcados,
       lámparas con halo, reloj y un tren detenido con pasajeros. */
    metro(x, w, h) {
      const r = rngOf(3303);
      skyGradient(x, w, h, [[0, '#0d1b25'], [0.5, '#132a36'], [1, '#0a141b']]);
      for (let ty = 0; ty < h; ty += 16) for (let tx = (ty / 16) % 2 ? -12 : 0; tx < w; tx += 24) {     // azulejo
        const v = 0.05 + r() * 0.07;
        x.fillStyle = `rgba(170,215,220,${v})`; x.fillRect(tx + 1, ty + 1, 22, 14);
      }
      for (const by of [120, 470, 820]) {                                                    // franja de la línea
        x.fillStyle = '#7a1f3d'; x.fillRect(0, by, w, 14); x.fillStyle = '#d9d1c4'; x.fillRect(0, by + 14, w, 3);
        x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, by + 17, w, 6);
      }
      for (let cx = 70; cx < w; cx += 160) {                                                 // columnas
        x.fillStyle = '#26343d'; x.fillRect(cx, 0, 34, h); x.fillStyle = '#31414b'; x.fillRect(cx + 4, 0, 6, h);
        x.fillStyle = 'rgba(0,0,0,0.22)'; x.fillRect(cx + 34, 0, 8, h);
        for (let sy = 0; sy < h; sy += 340) for (let k = 0; k < 6; k++) { x.fillStyle = k % 2 ? '#111' : '#f2c230'; x.fillRect(cx, sy + 300 + k * 6, 34, 6); }
      }
      for (let ly = 40; ly < h; ly += 175) for (let lx = 30; lx < w; lx += 140) {           // lámparas con halo
        glow(x, lx + 30, ly + 3, 70, '230,250,255', 0.32);
        x.fillStyle = '#e8fbff'; x.fillRect(lx, ly, 60, 5);
      }
      // V51: carteles enmarcados entre columnas (antes rectángulos translúcidos que parecían fallas de dibujo).
      const poster = (px, py, kind) => {
        const pw = 84, ph = 108;
        x.fillStyle = '#0b1218'; x.fillRect(px - 3, py - 3, pw + 6, ph + 6);
        x.fillStyle = '#d8d2c0'; x.fillRect(px, py, pw, ph);
        const ix = px + 5, iy = py + 5, iw = pw - 10, ih = ph - 26;
        x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '900 10px system-ui,sans-serif';
        if (kind === 'bus') {
          x.fillStyle = '#f6c344'; x.fillRect(ix, iy, iw, ih);
          x.fillStyle = '#2f9a6a'; x.fillRect(ix + 8, iy + 26, iw - 16, 30); x.fillStyle = '#e8453c'; x.fillRect(ix + 8, iy + 48, iw - 16, 6);
          x.fillStyle = '#cfe9f2'; for (let k = 0; k < 4; k++) x.fillRect(ix + 12 + k * 13, iy + 30, 9, 9);
          x.fillStyle = '#101418'; x.beginPath(); x.arc(ix + 20, iy + 58, 5, 0, Math.PI * 2); x.arc(ix + iw - 20, iy + 58, 5, 0, Math.PI * 2); x.fill();
          x.fillStyle = '#1a1a1a'; x.fillText('RUTA 6', px + pw / 2, py + ph - 10);
        } else if (kind === 'cat') {
          x.fillStyle = '#3fb5a3'; x.fillRect(ix, iy, iw, ih);
          x.fillStyle = '#12302c';
          x.beginPath(); x.ellipse(ix + iw / 2, iy + 56, 18, 14, 0, 0, Math.PI * 2); x.fill();
          x.beginPath(); x.arc(ix + iw / 2, iy + 34, 11, 0, Math.PI * 2); x.fill();
          x.beginPath(); x.moveTo(ix + iw / 2 - 10, iy + 30); x.lineTo(ix + iw / 2 - 7, iy + 18); x.lineTo(ix + iw / 2 - 2, iy + 26); x.fill();
          x.beginPath(); x.moveTo(ix + iw / 2 + 10, iy + 30); x.lineTo(ix + iw / 2 + 7, iy + 18); x.lineTo(ix + iw / 2 + 2, iy + 26); x.fill();
          x.lineWidth = 4; x.strokeStyle = '#12302c'; x.beginPath(); x.moveTo(ix + iw / 2 + 16, iy + 62); x.quadraticCurveTo(ix + iw - 6, iy + 60, ix + iw - 10, iy + 40); x.stroke();
          x.fillStyle = '#1a1a1a'; x.fillText('ADOPTA', px + pw / 2, py + ph - 10);
        } else if (kind === 'agave') {
          const g = x.createLinearGradient(0, iy, 0, iy + ih); g.addColorStop(0, '#5a7be0'); g.addColorStop(0.7, '#f7a35c'); g.addColorStop(1, '#e8845c');
          x.fillStyle = g; x.fillRect(ix, iy, iw, ih);
          x.fillStyle = '#6b4c7a'; x.beginPath(); x.moveTo(ix, iy + ih); x.lineTo(ix + iw * 0.35, iy + ih * 0.55); x.lineTo(ix + iw * 0.7, iy + ih * 0.8); x.lineTo(ix + iw, iy + ih * 0.5); x.lineTo(ix + iw, iy + ih); x.fill();
          x.fillStyle = '#2f6b5a';
          for (let k = 0; k < 4; k++) { const ax = ix + 10 + k * 18; for (let l = -2; l <= 2; l++) { x.beginPath(); x.moveTo(ax - 3, iy + ih); x.lineTo(ax + l * 5, iy + ih - 16 + Math.abs(l) * 3); x.lineTo(ax + 3, iy + ih); x.fill(); } }
          x.fillStyle = '#1a1a1a'; x.fillText('JALISCO', px + pw / 2, py + ph - 10);
        } else {
          x.fillStyle = '#e86aa6'; x.fillRect(ix, iy, iw, ih);
          x.fillStyle = '#2a1424'; x.beginPath(); x.ellipse(ix + iw / 2, iy + 46, 32, 9, 0, 0, Math.PI * 2); x.fill();
          x.beginPath(); x.ellipse(ix + iw / 2, iy + 36, 13, 14, 0, Math.PI, 0); x.fill();
          x.fillStyle = '#f6c344'; x.fillRect(ix + iw / 2 - 13, iy + 38, 26, 3);
          x.fillStyle = '#1a1a1a'; x.fillText('MARIACHI', px + pw / 2, py + ph - 10);
        }
        x.fillStyle = 'rgba(255,255,255,0.10)'; x.fillRect(px, py, pw * 0.45, ph);              // reflejo del vidrio
      };
      poster(125, 185, 'bus'); poster(445, 230, 'cat'); poster(285, 270, 'agave'); poster(125, 860, 'mariachi'); poster(445, 870, 'bus');
      // Reloj de andén.
      x.fillStyle = '#0b1218'; x.fillRect(318, 52, 4, 20);
      x.fillStyle = '#f4f1e8'; x.beginPath(); x.arc(320, 86, 17, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#1b2b38'; x.lineWidth = 3; x.stroke();
      x.lineWidth = 2; x.beginPath(); x.moveTo(320, 86); x.lineTo(320, 75); x.moveTo(320, 86); x.lineTo(328, 90); x.stroke();
      // Letreros colgantes: se dibujan DESPUÉS de las columnas (antes las columnas tapaban parte del texto).
      const sign = (sx, sy, sw, txt, bg, fg) => {
        x.strokeStyle = '#0b1218'; x.lineWidth = 2;
        x.beginPath(); x.moveTo(sx + 14, sy - 16); x.lineTo(sx + 14, sy); x.moveTo(sx + sw - 14, sy - 16); x.lineTo(sx + sw - 14, sy); x.stroke();
        x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(sx + 3, sy + 4, sw, 30);
        x.fillStyle = bg; x.fillRect(sx, sy, sw, 30); x.fillStyle = '#ffffff22'; x.fillRect(sx, sy, sw, 3);
        x.fillStyle = fg; x.font = '900 15px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, sx + sw / 2, sy + 16);
      };
      sign(110, 70, 170, 'LÍNEA 3', '#1d4e89', '#ffffff');
      sign(w - 290, 420, 190, '→ ANDÉN CENTRO', '#1b2b38', '#ffcf3a');
      sign(120, 770, 200, 'SALIDA · RUTA 6 ↓', '#1b2b38', '#d9ff65');
      // Tren detenido: vagón con puertas, letrero de destino y pasajeros en las ventanas.
      const trY = 600;
      x.fillStyle = '#0a1118'; x.fillRect(0, trY + 120, w, 8);
      x.fillStyle = '#c9cfd3'; x.fillRect(-20, trY, w + 40, 118); x.fillStyle = '#7a1f3d'; x.fillRect(-20, trY + 86, w + 40, 14);
      x.fillStyle = '#9aa3a9'; x.fillRect(-20, trY, w + 40, 4);
      for (let wx = 10; wx < w; wx += 74) {
        x.fillStyle = '#16303d'; x.fillRect(wx, trY + 18, 56, 52); x.fillStyle = 'rgba(255,230,160,0.28)'; x.fillRect(wx + 3, trY + 21, 50, 46);
        if (r() < 0.6) { // pasajero en silueta
          const px = wx + 12 + r() * 30;
          x.fillStyle = 'rgba(14,26,34,0.75)'; x.beginPath(); x.arc(px, trY + 44, 7, 0, Math.PI * 2); x.fill(); x.fillRect(px - 11, trY + 52, 22, 15);
        }
      }
      for (const dx of [158, 380]) {
        x.fillStyle = '#b4bcc1'; x.fillRect(dx, trY + 10, 44, 94); x.fillStyle = '#16303d'; x.fillRect(dx + 5, trY + 18, 15, 50); x.fillRect(dx + 24, trY + 18, 15, 50);
        x.fillStyle = '#f2c230'; x.fillRect(dx - 3, trY + 10, 3, 94); x.fillRect(dx + 44, trY + 10, 3, 94);
      }
      x.fillStyle = '#0b1218'; x.fillRect(w / 2 - 70, trY + 4, 140, 12);
      x.fillStyle = '#ffb547'; x.font = '900 9px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('L3 → ZAPOPAN', w / 2, trY + 10.5);
      x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(0, trY + 104, w, 14);
      grain(x, 0, 0, w, h, r, 0.03, 0.08);
      return true;
    },
    /* Barranca verde: paredes de roca en capas, cauce angosto, bruma y árboles que enmarcan el descenso. */
    barranca(x, w, h) {
      const r = rngOf(7864), cliffs = ['#4e7662', '#416c59', '#365f50', '#2e5749'];
      skyGradient(x, w, h, [[0, '#92c8b6'], [0.18, '#78ad91'], [0.55, '#477a62'], [1, '#244b40']]);
      glow(x, w * 0.52, h * 0.14, w * 0.48, '255,220,155', 0.13);
      for (let y0 = -120, band = 0; y0 < h; y0 += 390, band++) {
        const gap = w * (0.29 + r() * 0.09), shift = (r() - 0.5) * w * 0.06, y1 = y0 + 420;
        x.fillStyle = cliffs[band % cliffs.length];
        x.beginPath(); x.moveTo(0, y0); x.lineTo(gap * 0.58 + shift, y0 + 26); x.lineTo(gap + shift, y0 + 126);
        x.lineTo(gap * 0.82 + shift, y0 + 228); x.lineTo(gap * 1.15 + shift, y1); x.lineTo(0, y1); x.closePath(); x.fill();
        x.fillStyle = cliffs[(band + 2) % cliffs.length];
        x.beginPath(); x.moveTo(w, y0); x.lineTo(w - gap * 0.55 + shift, y0 + 44); x.lineTo(w - gap + shift, y0 + 152);
        x.lineTo(w - gap * 0.76 + shift, y0 + 272); x.lineTo(w - gap * 1.12 + shift, y1); x.lineTo(w, y1); x.closePath(); x.fill();
        for (let k = 0; k < 5; k++) {
          const yy = y0 + 55 + r() * 285;
          x.strokeStyle = 'rgba(190,205,145,0.13)'; x.lineWidth = 2 + r() * 3; x.beginPath();
          x.moveTo(r() * w * 0.12, yy); x.lineTo(gap * (0.55 + r() * 0.5), yy + 22 + r() * 18); x.stroke();
          x.beginPath(); x.moveTo(w - r() * w * 0.12, yy + 18); x.lineTo(w - gap * (0.55 + r() * 0.5), yy + 45 + r() * 18); x.stroke();
        }
      }
      // Cauce serpenteante, tenue para quedarse detrás de las plataformas y los personajes.
      for (let y = -80; y < h; y += 170) {
        const a = w * 0.5 + Math.sin(y * 0.009) * w * 0.08, b = w * 0.5 + Math.sin((y + 170) * 0.009) * w * 0.08;
        x.beginPath(); x.moveTo(a, y); x.quadraticCurveTo((a + b) / 2 + Math.sin(y * 0.02) * w * 0.08, y + 85, b, y + 170);
        x.strokeStyle = 'rgba(118,211,174,0.16)'; x.lineWidth = w * 0.12; x.lineCap = 'round'; x.stroke();
        x.strokeStyle = 'rgba(202,239,190,0.20)'; x.lineWidth = 2; x.stroke();
      }
      // Árboles, raíces y matorrales en las orillas: semilla fija para que el fondo no cambie entre partidas.
      for (let y = 40; y < h; y += 148) for (const side of [-1, 1]) {
        const tx = side < 0 ? w * (0.07 + r() * 0.17) : w * (0.76 + r() * 0.17), top = y - 34 - r() * 28;
        x.strokeStyle = '#314b35'; x.lineWidth = 4 + r() * 3; x.beginPath(); x.moveTo(tx, y + 28); x.lineTo(tx, top + 25); x.stroke();
        for (let k = 0; k < 3; k++) {
          const yy = top + k * 15, half = 16 + r() * 11;
          x.fillStyle = ['#2b583e', '#39714a', '#4c8152'][k]; x.beginPath();
          x.moveTo(tx, yy - 14); x.lineTo(tx - half, yy + 14); x.lineTo(tx + half, yy + 14); x.closePath(); x.fill();
        }
        x.fillStyle = '#477449';
        for (let k = 0; k < 7; k++) { x.beginPath(); x.ellipse(tx + (r() - 0.5) * 50, y + 22 + r() * 12, 7 + r() * 8, 3 + r() * 4, r(), 0, Math.PI * 2); x.fill(); }
      }
      for (let y = 120; y < h; y += 260) { x.fillStyle = 'rgba(209,235,190,0.08)'; x.fillRect(0, y, w, 26 + r() * 22); }
      grain(x, 0, 0, w, h, r, 0.001, 0.035);
      return true;
    },
    /* Tlaquepaque al atardecer: fachadas coloniales de colores con buganvilias, balcones y faroles, la parroquia
       al fondo, guirnaldas de foquitos, sombrillas colgantes y la banqueta empedrada. */
    tlaquepaque(x, w, h) {
      const r = rngOf(7731);
      skyGradient(x, w, h, [[0, '#2a1c4f'], [0.45, '#b84d6a'], [0.75, '#f7a35c'], [1, '#ffd08a']]);
      for (let i = 0; i < 9; i++) {                                                             // nubes
        const cx = r() * w, cy = h * (0.08 + r() * 0.22), cw = 70 + r() * 120;
        x.globalAlpha = 0.08 + r() * 0.08; x.fillStyle = '#ffe0c8';
        for (let k = 0; k < 4; k++) { x.beginPath(); x.ellipse(cx + (k - 1.5) * cw * 0.27, cy + Math.sin(k * 2.1) * 4, cw * 0.3, 7 + r() * 6, 0, 0, Math.PI * 2); x.fill(); }
      }
      x.globalAlpha = 1;
      const pc = w * 0.62;                                                                    // parroquia de San Pedro
      glow(x, pc, h * 0.3, 190, '255,190,140', 0.18);
      x.fillStyle = 'rgba(70,40,70,0.75)';
      x.fillRect(pc - 90, h * 0.32, 180, h * 0.5); x.fillRect(pc - 110, h * 0.12, 40, h * 0.7); x.fillRect(pc + 70, h * 0.12, 40, h * 0.7);
      for (const tx of [pc - 90, pc + 90]) { x.beginPath(); x.moveTo(tx - 22, h * 0.12); x.lineTo(tx, h * 0.02); x.lineTo(tx + 22, h * 0.12); x.fill(); }
      x.beginPath(); x.arc(pc, h * 0.32, 52, Math.PI, 0); x.fill();
      const cols = ['#e8a0a8', '#f2d06b', '#6cc4b8', '#e98a5c', '#b79ad8', '#f4f0e0', '#e86a6a'];
      const joints = [];
      let fx = -20;
      while (fx < w) {
        const fw = 120 + r() * 110, fh = h * (0.42 + r() * 0.12), c = cols[Math.floor(r() * cols.length)], top = h - fh;
        x.fillStyle = c; x.fillRect(fx, top, fw, fh);
        grain(x, fx, top, fw, fh, r, 0.02, 0.08);
        x.fillStyle = 'rgba(0,0,0,0.16)'; x.fillRect(fx, h - fh * 0.16, fw, fh * 0.16);            // zócalo
        x.fillStyle = 'rgba(0,0,0,0.12)'; x.fillRect(fx, top, fw, 10); x.fillStyle = 'rgba(255,255,255,0.25)'; x.fillRect(fx, top + 10, fw, 3);
        x.fillStyle = 'rgba(0,0,0,0.10)'; x.fillRect(fx + fw - 4, top, 4, fh);                     // junta entre casas
        const door = fw * 0.32;
        x.fillStyle = '#3a2418'; x.beginPath(); x.moveTo(fx + fw / 2 - door / 2, h); x.lineTo(fx + fw / 2 - door / 2, h - fh * 0.42);
        x.arc(fx + fw / 2, h - fh * 0.42, door / 2, Math.PI, 0); x.lineTo(fx + fw / 2 + door / 2, h); x.fill();
        x.strokeStyle = 'rgba(255,220,170,0.25)'; x.lineWidth = 2; x.beginPath(); x.arc(fx + fw / 2, h - fh * 0.42, door / 2 + 3, Math.PI, 0); x.stroke();
        for (const wx of [fx + fw * 0.12, fx + fw * 0.72]) {
          const wy = top + fh * 0.25, ww = fw * 0.16, wh = fh * 0.26;
          glow(x, wx + ww / 2, wy + wh / 2, 36, '255,200,120', 0.22);
          x.fillStyle = '#2b1c16'; x.fillRect(wx, wy, ww, wh);
          x.fillStyle = 'rgba(255,214,140,0.55)'; x.fillRect(wx + 3, wy + 3, ww - 6, wh - 6);
          x.strokeStyle = '#1a1210'; x.lineWidth = 1.4; for (let b = 1; b < 4; b++) { x.beginPath(); x.moveTo(wx + b * fw * 0.04, wy); x.lineTo(wx + b * fw * 0.04, wy + wh); x.stroke(); }
          if (r() < 0.5) { // balcón de herrería
            x.fillStyle = '#1a1210'; x.fillRect(wx - 4, wy + wh, ww + 8, 3);
            for (let b = 0; b <= 5; b++) x.fillRect(wx - 4 + b * (ww + 5) / 5, wy + wh - 10, 1.5, 10);
            x.fillRect(wx - 4, wy + wh - 11, ww + 8, 2);
          }
        }
        if (r() < 0.45) { // buganvilia que cuelga de la cornisa
          const bx = r() < 0.5 ? fx + 4 : fx + fw - fw * 0.38;
          for (let k = 0; k < 70; k++) {
            const px = bx + r() * fw * 0.34, py = top + 6 + Math.pow(r(), 1.6) * fh * 0.42;
            x.fillStyle = k % 5 === 0 ? '#3f7d4a' : ['#d6247a', '#f05aa6', '#b0185f'][k % 3];
            x.beginPath(); x.arc(px, py, 1.6 + r() * 2.2, 0, Math.PI * 2); x.fill();
          }
        }
        joints.push({ x: fx + fw, top });
        fx += fw;
      }
      for (const j of joints) {                                                                // faroles
        if (r() < 0.35) continue;
        const lx = j.x, ly = j.top + 38;
        glow(x, lx, ly, 44, '255,196,110', 0.38);
        x.fillStyle = '#1a1210'; x.fillRect(lx - 1, ly - 14, 2, 8); x.fillRect(lx - 7, ly - 6, 14, 3);
        x.fillStyle = '#ffd98a'; x.fillRect(lx - 5, ly - 3, 10, 12); x.fillStyle = '#1a1210'; x.fillRect(lx - 6, ly + 9, 12, 2);
      }
      const bulbCols = ['255,214,120', '255,140,90', '150,230,255', '255,120,180'];               // guirnaldas
      for (let k = 0; k < 4; k++) bulbs(x, k * w / 4 - 10, h * 0.26, (k + 1) * w / 4 + 10, h * 0.26, 9, 24, bulbCols, r);
      const uc = ['#e8453c', '#f6c344', '#3fb5a3', '#e86aa6', '#5a7be0', '#f08a3c'];             // sombrillas colgantes
      for (let row = 0; row < 2; row++) for (let ux = 20 + row * 40; ux < w; ux += 80) {
        const uy = 22 + row * 34 + Math.sin(ux * 0.05) * 6, rad = 20;
        x.strokeStyle = 'rgba(40,24,30,0.45)'; x.lineWidth = 1; x.beginPath(); x.moveTo(ux, uy - rad - 6); x.lineTo(ux, uy + 7); x.stroke();
        x.globalAlpha = 0.6; x.fillStyle = uc[(ux / 80 + row) % uc.length | 0]; x.beginPath(); x.arc(ux, uy, rad, Math.PI, 0); x.fill();
        x.fillStyle = 'rgba(0,0,0,0.2)'; x.fillRect(ux - rad, uy - 1, rad * 2, 2); x.globalAlpha = 1;
      }
      const pf = ['#ff5d8f', '#ffd166', '#06d6a0', '#4cc9f0', '#f77f00'];                          // papel picado
      for (let fxp = 0; fxp < w; fxp += 18) { const yy = h * 0.47 + Math.sin(fxp / 80) * 8; x.globalAlpha = 0.7; x.fillStyle = pf[(fxp / 18) % pf.length | 0]; x.fillRect(fxp, yy, 13, 12); }
      x.globalAlpha = 1;
      x.fillStyle = '#5a4636'; x.fillRect(0, h - 10, w, 10);                                    // banqueta empedrada
      for (let sx = 0; sx < w; sx += 9) { x.fillStyle = (sx / 9) % 2 ? '#6d5643' : '#7a6150'; x.fillRect(sx + (r() * 2 | 0), h - 9 + (r() * 2 | 0), 7, 3); x.fillRect(sx + 4, h - 5, 7, 3); }
      return true;
    }
  };

  /* V100: fuera drawNeighborhood, fachadas laterales antiguas que ya no se dibujaban. */
  const ABYSS_OBJECTS = 'assets/parallax/marino/abyss_v7/marine_objects.png';
  function drawAbyssObject(frame,x,y,size,base=false) {
    const im=image(ABYSS_OBJECTS); if(!ready(im)) return false;
    ctx.drawImage(im,frame*256,0,256,256,x-size/2,y-size*(base?224/256:0.5),size,size);
    return true;
  }
  function seaZone(G){return (G.world.waters||[]).find(z=>z.sea&&z.toStreet&&!G.room);}
  // Navigation beacons are attached to actual mapped ledges, not arbitrary floating arrows.
  function drawAbyssRoute(G,V,T){
    const z=seaZone(G); if(!z)return;
    const sc=G.world.scenes[G.tramo];if(!sc||sc.theme!=='submarino')return;
    for(const b of G.world.abyssBeacons||[]){
      const {x,y,index:i}=b;
      if(x<V.x1-50||x>V.x2+50||y<V.y1-40||y>V.y2+80)continue;
      const pulse=.5+.5*Math.sin(T*2.2+i*.9),size=50;
      const gl=ctx.createRadialGradient(x,y-26,1,x,y-26,28);
      gl.addColorStop(0,`rgba(152,240,219,${.18+.12*pulse})`);gl.addColorStop(1,'rgba(49,183,190,0)');ctx.fillStyle=gl;ctx.fillRect(x-28,y-54,56,56);
      drawAbyssObject(1,x,y,size,true);
      if(Math.hypot(G.P.x-x,G.P.y-y)<120)text(b.active?'RESCATE ACTIVO':'BALIZA '+String(i+1).padStart(2,'0'),x,y-50,9,'#d9f2e8','center',800);
    }
  }
  // Sparse suspended matter travels in world space; no full-screen strip overlay.
  function drawAbyssMatter(G,V,T,front){
    const z=seaZone(G);if(!z)return;
    const x1=Math.max(V.x1,z.x1),x2=Math.min(V.x2,z.x2),y1=Math.max(V.y1,z.y+4),y2=Math.min(V.y2,z.y2);
    if(x1>=x2||y1>=y2)return;
    ctx.save();ctx.beginPath();ctx.rect(x1,y1,x2-x1,y2-y1);ctx.clip();
    const step=front?(LIGERO?130:96):LIGERO?98:62;   // V116.4: con el procesador, menos motas
    for(let iy=Math.floor(y1/step)-1;iy<=Math.ceil(y2/step)+1;iy++)for(let ix=Math.floor(x1/step)-1;ix<=Math.ceil(x2/step)+1;ix++){
      const q=(Math.sin(ix*127.1+iy*311.7)*43758.5453)%1,seed=q<0?q+1:q;
      if(seed<(front?.76:.22))continue;
      const x=ix*step+seed*step+Math.sin(T*.47+seed*31)*9,y=iy*step+((seed*step-T*(front?6:3))%step+step)%step;
      if(front){circle(x,y,1.5+seed*1.7,'#85bcca',.09+seed*.08);}else circle(x,y,.6+seed*.7,'#b7dcd9',.15+seed*.12);
    }
    ctx.restore();
  }
  const SCHOOL_FURNITURE = 'assets/scenes/school_pro/school_furniture.png';
  const SCHOOL_FURNITURE_RECTS = {"wood_shelf":[12,112,232,32],"lab_top":[268,112,232,32],"locker_top":[524,112,232,32],"wood_upright":[882,12,28,232],"steel_upright":[114,268,28,232],"hatch":[268,339,232,90],"exit_door":[562,268,156,232],"crate":[792,280,208,208],"archive_books":[12,590,232,100],"lab_bottles":[268,590,232,100],"locker_panel":[524,524,232,232],"supply_boxes":[780,595,232,90]};
  function schoolMaterial(name,x,y,w,h){const im=image(SCHOOL_FURNITURE),r=SCHOOL_FURNITURE_RECTS[name];if(!ready(im)||!r)return false;ctx.drawImage(im,...r,x,y,w,h);return true;}
  const SCHOOL_FURNITURE_LOWER_CACHE = new WeakMap();
  function schoolFurnitureLowerByPlatform(room){
    let lookup=SCHOOL_FURNITURE_LOWER_CACHE.get(room);if(lookup)return lookup;
    const ps=room.schoolFurniture||[];lookup=new Map();
    for(const p of ps){let lower=null;const minOverlap=(p.x2-p.x1)*.45;
      for(const q of ps){if(q.y<=p.y+30)continue;if(Math.min(q.x2,p.x2)-Math.max(q.x1,p.x1)<=minOverlap)continue;if(!lower||q.y<lower.y)lower=q;}
      lookup.set(p,lower);
    }
    SCHOOL_FURNITURE_LOWER_CACHE.set(room,lookup);return lookup;
  }
  function drawSchoolFurniture(room,V){
    const ps=room.schoolFurniture||[];if(!ps.length)return;
    const lowerByPlatform=schoolFurnitureLowerByPlatform(room);
    const wood=room.schoolArt==='archivo', upright=wood?'wood_upright':'steel_upright';
    for(const p of ps){if(!inView(V,p.x1,p.y,p.x2,room.y2))continue;
      // Decorative supports are behind the actors; collision remains the exact existing shelf.
      const h=room.y2-p.y; if(h<12)continue;
      fillRect(p.x1+5,p.y+12,p.x2-p.x1-10,h-12,wood?'#40392e':'#263d40',.22);
      // Decoración de fondo dentro del mueble: no es una superficie ni una caja de colisión.
      const lower=lowerByPlatform.get(p);
      const base=lower?lower.y:room.y2, span=base-p.y-18, inside=p.x2-p.x1-28;
      if(span>35){const label=wood?'archive_books':room.schoolArt==='laboratorio'?'lab_bottles':span>115?'locker_panel':'supply_boxes';const hh=label==='locker_panel'?Math.min(span-6,135):Math.min(span-6,38);if(hh>0)schoolMaterial(label,p.x1+14,base-hh-3,inside,hh);}

      for(const x of [p.x1+3,p.x2-12])schoolMaterial(upright,x,p.y+10,9,h-10);
      if(p.x2-p.x1>140)schoolMaterial(upright,(p.x1+p.x2)/2-3,p.y+10,6,h-10);
      // Single cross-brace below the usable surface, intentionally not a standable ledge.
      line(p.x1+12,p.y+20,p.x2-12,Math.min(room.y2-8,p.y+58),'#293b3b',.38,3);
      line(p.x2-12,p.y+20,p.x1+12,Math.min(room.y2-8,p.y+58),'#293b3b',.38,3);
    }
  }
  const SCHOOL_SIGNS='assets/scenes/school_pro/school_signs.png';
  function schoolSign(i,x,y,size=92){const im=image(SCHOOL_SIGNS);if(!ready(im))return false;ctx.drawImage(im,i%4*256,Math.floor(i/4)*256,256,256,x-size/2,y-size*238/256,size,size);return true;}
  function drawSchoolStreet(G,V,T){
    const W=G.world,y=W.street.y1;
    if(V.y2<y-390||V.y1>y+260)return;
    const sc=W.scenes[2],facade=image('assets/scenes/school_pro/school_exit_facade.webp'),im=image('assets/scenes/school_pro/street_material.webp');
    if(ready(facade))ctx.drawImage(facade,sc.x0,y-390,sc.drawW,390);
    fillRect(V.x1,y-12,V.x2-V.x1,12,'#b2a69b');
    if(ready(im)){for(let x=Math.floor(V.x1/384)*384;x<V.x2;x+=384)ctx.drawImage(im,x,y,384,220);}else fillRect(V.x1,y,V.x2-V.x1,220,'#353c42');
    const bus=W.bus,b=image('assets/scenes/school_pro/school_bus.png'),off=bus.state==='boarding'?Math.max(0,G.timers.victory-1)**2*260:0;
    if(ready(b)){const bw=bus.x2-bus.x1,bh=bw*b.naturalHeight/b.naturalWidth;ellipse(bus.x1+bw/2+off,y+2,bw*.46,7,'#141c22',.42);ctx.drawImage(b,bus.x1+off,y-bh,bw,bh);}else drawBus(G,bus,T);
    if(W.schoolFinal){const lock=W.foes.some(f=>f.id===W.schoolFinal.bossId&&!f.dead);schoolSign(lock?5:4,bus.x2+36,y,98);const cp=W.schoolFinalCheckpoint;if(cp)schoolSign(cp.active?1:0,cp.x,y,98);}
  }
  /* ============ V58.8.41 · La Escuela en 2.5D (misión 1: sus tres tramos y sus cuartos) ============
     Profundidad visual sin tocar el juego: física, colisiones, controles y arte son los mismos.
     · Cámara: se acerca despacio cuando Sofía se queda quieta y se abre al correr, caer o pelear con un jefe;
       empujón breve al patear o recibir daño e inclinación de un instante al impulsarse (dash) o caer fuerte.
       Respeta la opción SACUDIDA y «reducir movimiento» del sistema (sin acercamientos ni inclinación).
     · Primer plano: follaje, columnas y barandales cercanos, desenfocados, que pasan delante con más paralaje y se
       aclaran al cruzar a Sofía o a un enemigo (nunca esconden el juego).
     · Volumen: sombra de Sofía y las gatas sobre la pared (no en el cielo), rayos de sol con polvo, bruma de
       distancia y, en el tramo con lluvia, bancos de neblina. En los cuartos, luz por las ventanas.
     · Modo ligero (la calidad automática baja en equipos lentos): sin capa de luz, sombras ni recortes. */
  const REDUCED = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const CAM25 = { G: null, t: 0, z: 1, punch: 0, roll: 0, rollV: 0, still: 0, vyMax: 0, air: false, st: '', wall: 1 };
  let SHADOW25 = null;   // pasada de sombras sobre la pared: drawPlayer/drawCompanion dibujan solo su silueta desplazada
  const school25 = (G) => !!(G.world && G.world.schoolMission && G.P && G.state !== 'menu');
  const rnd25 = (i, j = 0) => hash(i * 7 + 3, j * 13 + 5) / 997;
  function cam25(G, T) {
    const C = CAM25, P = G.P;
    let dt = T - C.t; C.t = T;
    if (C.G !== G || !(dt >= 0) || dt > 0.5) {
      Object.assign(C, { G, z: 1, punch: 0, roll: 0, rollV: 0, still: 0, vyMax: 0, air: !P.ground, st: P.state, wall: 1 }); dt = 0;
    }
    dt = Math.min(dt, 0.05);
    const calm = !!(REDUCED && REDUCED.matches), sh = calm ? 0 : ropt.shake, face = P.face || 1;
    // Eventos por cambio de estado: dash → se inclina hacia donde va; patada o daño → empujón de cámara.
    if (P.state !== C.st) {
      if (P.state === 'dash') { C.rollV += face * 0.12 * sh; C.punch = Math.max(C.punch, 0.016 * sh); }
      else if (P.state === 'kick') C.punch = Math.max(C.punch, 0.013 * sh);
      else if (P.state === 'hurt') { C.punch = Math.max(C.punch, 0.02 * sh); C.rollV -= face * 0.07 * sh; }
      C.st = P.state;
    }
    // Caída fuerte: al tocar suelo, empujón e inclinación según cuánto cayó.
    if (!P.ground) { C.air = true; C.vyMax = Math.max(C.vyMax, P.vy || 0); }
    else if (C.air) {
      if (C.vyMax > 640) { const f = Math.min(1, (C.vyMax - 640) / 340); C.punch = Math.max(C.punch, 0.015 * f * sh); C.rollV -= Math.sign(P.vx || face) * 0.09 * f * sh; }
      C.air = false; C.vyMax = 0;
    }
    // Acercamiento: quieta un momento → hasta +4 %; corriendo rápido, cayendo o con un jefe cerca → plano abierto.
    const speed = Math.abs(P.vx || 0) / NS.CONFIG.phys.move;
    if (P.ground && speed < 0.15 && P.state !== 'kick' && P.state !== 'hurt' && P.state !== 'dash') C.still += dt;
    else C.still = Math.max(0, C.still - dt * 3);
    let zt = 1 + 0.04 * Math.min(1, Math.max(0, C.still - 0.6) / 1.4);
    if ((!P.ground && P.vy > 300) || speed > 0.8 || calm) zt = 1;
    else if (G.world.foes.some((f) => f.isBoss && !f.dead && Math.abs(f.x - P.x) < 760 && Math.abs(f.y - P.y) < 420)) zt = 1;
    C.z += (zt - C.z) * (1 - Math.exp(-dt * (zt > C.z ? 1.1 : 2.6)));   // se acerca despacio y se abre más rápido
    C.punch *= Math.exp(-dt * 6.5);
    // Inclinación: resorte amortiguado (se asienta en ~0,4 s); nunca queda torcida.
    C.rollV += (-C.roll * 130 - C.rollV * 15) * dt; C.roll += C.rollV * dt;
    if (Math.abs(C.roll) < 2e-5 && Math.abs(C.rollV) < 2e-4) { C.roll = 0; C.rollV = 0; }
    // ¿Hay pared detrás de Sofía? (en la azotea, contra el cielo, su sombra no tiene dónde caer)
    C.wall += (wallAt(G, P.x + 8, P.y - 6) - C.wall) * (1 - Math.exp(-dt * 7));
    return C;
  }
  // Mapa grueso pared/cielo de cada lámina de la escuela (48×80 celdas, ~36 u): cielo = azul claro o nube.
  const wallMaps = new WeakMap();
  function wallAt(G, x, y) {
    if (G.room) return 1;
    const sc = G.world.scenes.find((s) => y >= s.startY && y < s.endY), A = sc && sc.map.worldArt;
    if (!A) return 1;
    let m = wallMaps.get(sc);
    if (m === undefined) {
      const im = image(A.dir + A.pages[0]);
      if (!ready(im)) return 1;
      m = null;
      try {
        const GW = 48, GH = 80, c = document.createElement('canvas'); c.width = GW; c.height = GH;
        const x2 = c.getContext('2d', { willReadFrequently: true }); x2.drawImage(im, 0, 0, GW, GH);
        const d = x2.getImageData(0, 0, GW, GH).data; m = new Uint8Array(GW * GH);
        for (let i = 0; i < GW * GH; i++) {
          const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
          m[i] = (b > 200 && b >= r + 15) || (r > 225 && g > 225 && b > 225 && b >= r) ? 0 : 1;
        }
        m.GW = GW; m.GH = GH;
      } catch (e) { m = null; }   // lienzo protegido: siempre hay pared
      wallMaps.set(sc, m);
    }
    if (!m) return 1;
    const k = sc.scale * A.px, dx = sc.x0 - (A.x0 || 0) * k;
    const i = Math.max(0, Math.min(m.GW - 1, Math.floor((x - dx) / (A.width * k) * m.GW)));
    const j = Math.max(0, Math.min(m.GH - 1, Math.floor((y - sc.startY) / (A.pageH * k) * m.GH)));
    return m[j * m.GW + i];
  }
  // Silueta difusa para la sombra en la pared: 1/8 de resolución (al ampliarse queda suave). Cacheada por imagen.
  const wallSils = new Map();
  function wallSil(im) {
    if (!ready(im)) return null;
    let c = wallSils.get(im.src);
    if (!c) {
      const f = 8, w = Math.ceil(im.naturalWidth / f) + 2, h = Math.ceil(im.naturalHeight / f) + 2;
      c = document.createElement('canvas'); c.width = w; c.height = h;
      const x = c.getContext('2d');
      x.drawImage(im, 1, 1, im.naturalWidth / f, im.naturalHeight / f);
      x.globalCompositeOperation = 'source-in'; x.fillStyle = '#1c1220'; x.fillRect(0, 0, w, h);
      c.f = f;
      while (wallSils.size > 140) wallSils.delete(wallSils.keys().next().value);
      wallSils.set(im.src, fija(c));
    }
    return c;
  }
  // Dibuja la silueta difusa donde iría la imagen (dx, dy, w, h en el espacio local del sprite).
  function drawWallSil(im, dx, dy, w, h) {
    const c = wallSil(im); if (!c) return;
    const sx = w / im.naturalWidth, sy = h / im.naturalHeight, f = c.f;
    ctx.drawImage(c, dx - f * sx, dy - f * sy, c.width * f * sx, c.height * f * sy);
  }
  function shadowCfg(G, C) {
    const sc = G.world.scenes[G.tramo], rain = !G.room && sc && sc.index === 2;
    const a = (G.room ? 0.22 : rain ? 0.13 : 0.26) * (G.room ? 1 : C.wall);
    if (a < 0.02) return null;
    return G.room ? { dx: 4, dy: 3, a } : rain ? { dx: 3, dy: 3, a } : { dx: 6, dy: 4, a };
  }
  /* Capa de luz a media resolución: bruma, rayos y neblina son suaves, así que se pintan con 1/4 de los píxeles y se
     componen una vez, sin suavizado (escalar con suavizado cuesta ~5× más en equipos sin aceleración y en algo
     difuso no se nota la diferencia: cada bloque de 2×2 cambia menos de 0,2 % entre vecinos). */
  let lightCv = null;
  function lightLayer() {
    if (!lightCv) lightCv = document.createElement('canvas');
    const w = Math.max(1, Math.ceil(cw / 2)), h = Math.max(1, Math.ceil(ch / 2));
    if (lightCv.width !== w || lightCv.height !== h) { lightCv.width = w; lightCv.height = h; }
    const lx = lightCv.getContext('2d');
    lx.setTransform(1, 0, 0, 1, 0, 0); lx.clearRect(0, 0, w, h); lx.imageSmoothingQuality = 'low';
    const M = ctx.getTransform(); lx.setTransform(M.a / 2, M.b / 2, M.c / 2, M.d / 2, M.e / 2, M.f / 2);
    return lx;
  }
  // Compone solo las filas de la capa que cubren la franja de mundo [y1, y2] (sin giro de cámara: el mar no se inclina).
  function blitLightRows(y1, y2) {
    const M = ctx.getTransform(), h = lightCv.height, w = lightCv.width;
    let r0 = Math.floor((M.d * y1 + M.f) / 2) - 2, r1 = Math.ceil((M.d * y2 + M.f) / 2) + 2;
    r0 = Math.max(0, Math.min(h, r0)); r1 = Math.max(0, Math.min(h, r1));
    if (r1 <= r0) return;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(lightCv, 0, r0, w, r1 - r0, 0, r0 * 2, w * 2, (r1 - r0) * 2); ctx.restore();
  }
  // frac: parte de arriba del cuadro que tiene luz (la composición cuesta por píxel: no se compone lo vacío).
  function blitLight(frac = 1) {
    const w = lightCv.width, h = Math.min(lightCv.height, Math.ceil(lightCv.height * frac) + 4);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(lightCv, 0, 0, w, h, 0, 0, w * 2, h * 2); ctx.restore();
  }
  /* Fondo (antes del juego): bruma de distancia, rayos de sol o neblina, y polvo en el aire. */
  function drawSchoolDepth(G, V, T) {
    const W = G.world, sc = W.scenes[G.tramo];
    if (!sc) return;
    const rain = sc.index === 2, night = schoolAtNight(W), cx = G.cam.x + G.view.w / 2, hgt = V.y2 - V.y1;
    if (qScale >= 0.8) {   // modo ligero (equipo lento): sin capa de luz; quedan la cámara, las cornisas y el primer plano
      const lx = lightLayer();
      // Bruma de distancia: más aire arriba del cuadro (perspectiva aérea) y un velo parejo con la lluvia. Va antes
      // de los personajes: Sofía, las gatas y los enemigos conservan su color y se despegan del fondo.
      const hz = lx.createLinearGradient(0, V.y1, 0, V.y1 + hgt * 0.62);
      // V61: de noche, bruma azul fría y tenue (de día era un velo claro).
      const haze = rain ? '140,156,178' : night ? '96,124,190' : '214,230,248', ha = rain ? 0.2 : night ? 0.12 : 0.16;
      hz.addColorStop(0, `rgba(${haze},${ha})`); hz.addColorStop(1, `rgba(${haze},0)`);
      lx.fillStyle = hz; lx.fillRect(V.x1, V.y1, V.x2 - V.x1, hgt * 0.62);
      if (rain) {
        lx.fillStyle = 'rgba(126,143,165,0.06)'; lx.fillRect(V.x1, V.y1, V.x2 - V.x1, hgt);
        mistBands(lx, V, T, 0.92, 0.2, 760, 1);   // lluvia: bancos de neblina detrás de la acción
      } else if (!night) {   // V61: de noche no hay rayos de sol
        // Rayos de sol desde arriba a la izquierda, un poco más cerca que la fachada (paralaje 1,12): bajan hasta el
        // 80 % del cuadro y se desvanecen; brillan y se apagan según la altura, así cada piso tiene su luz.
        const par = 1.12, span = 540, slope = 0.34, base = cx * (1 - par), len = hgt * 0.8, yb = V.y1 + len;
        const i0 = Math.floor((V.x1 - base - slope * len - 260) / span), i1 = Math.ceil((V.x2 - base + 60) / span);
        for (let i = i0; i <= i1; i++) {
          const r = rnd25(i), w = 60 + r * 90, x = base + i * span + r * 160;
          const lift = (y) => Math.max(0, Math.sin(y / 640 + i * 2.1 + T * 0.12)) * (0.6 + 0.4 * Math.sin(T * 0.5 + i));
          const a0 = 0.17 * lift(V.y1), a1 = 0.17 * lift(V.y1 + len * 0.5);
          if (a0 + a1 < 0.01) continue;
          const xb = x + slope * len, g = lx.createLinearGradient(0, V.y1, 0, yb);
          g.addColorStop(0, `rgba(255,238,196,${a0.toFixed(3)})`); g.addColorStop(0.5, `rgba(255,238,196,${a1.toFixed(3)})`); g.addColorStop(1, 'rgba(255,238,196,0)');
          lx.fillStyle = g; lx.beginPath();
          lx.moveTo(x, V.y1); lx.lineTo(x + w, V.y1); lx.lineTo(xb + w * 1.5, yb); lx.lineTo(xb, yb); lx.closePath(); lx.fill();
        }
      }
      blitLight(rain ? 1 : 0.8);
    }
    // (Las losas no se repintan: el arte ya trae su grosor y una franja trazada encima rayaba los arbustos pintados
    // delante de algunas orillas. El volumen lo dan las sombras en la pared y el paralaje.)
    if (rain || night || qScale < 0.8) return;   // V61: las motas doradas son luz de día
    // Polvo en el aire (celdas de 240 u fijas al mundo, dos motas cada una, con deriva lenta).
    const S = 240, gx0 = Math.floor(V.x1 / S), gx1 = Math.floor(V.x2 / S), gy0 = Math.floor(V.y1 / S), gy1 = Math.floor(V.y2 / S);
    ctx.fillStyle = '#fff4d6';
    for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) for (let m = 0; m < 2; m++) {
      const r1 = rnd25(gx * 5 + m, gy), r2 = rnd25(gy * 3 + m, gx + 11);
      const x = gx * S + r1 * S + Math.sin(T * 0.4 + r2 * 9) * 14, y = gy * S + r2 * S + Math.sin(T * 0.3 + r1 * 7) * 10;
      ctx.globalAlpha = 0.18 + 0.3 * Math.max(0, Math.sin(T * 1.3 + r1 * 20));
      ctx.fillRect(x, y, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
  }
  // Bancos de neblina: bocanadas difusas (sprite) en franjas fijas al mundo con paralaje `par`, en el contexto `c`.
  let mistSprite = null;
  function mistBands(c, V, T, par, alpha, period, seed) {
    if (!mistSprite) {
      mistSprite = document.createElement('canvas'); mistSprite.width = 128; mistSprite.height = 48;
      const x = mistSprite.getContext('2d'), g = x.createRadialGradient(64, 24, 2, 64, 24, 24);
      g.addColorStop(0, 'rgba(218,228,238,1)'); g.addColorStop(0.55, 'rgba(218,228,238,0.45)'); g.addColorStop(1, 'rgba(218,228,238,0)');
      x.setTransform(2.6, 0, 0, 1, -64 * 1.6, 0); x.fillStyle = g; x.fillRect(0, 0, 128, 48); fija(mistSprite);
    }
    const cy = (V.y1 + V.y2) / 2, cx = (V.x1 + V.x2) / 2;
    const j0 = Math.floor(((V.y1 - cy) / par + cy) / period) - 1, j1 = Math.ceil(((V.y2 - cy) / par + cy) / period) + 1;
    c.globalAlpha = alpha;
    for (let j = j0; j <= j1; j++) {
      const r = rnd25(j, seed), y = cy + (j * period + r * period * 0.5 - cy) * par;
      if (y < V.y1 - 120 || y > V.y2 + 120) continue;
      for (let i = 0; i < 3; i++) {
        const w = 520 + rnd25(j, i + 7) * 300, h = 110 + rnd25(i, j) * 60, sp = 9 + rnd25(i + 3, j) * 10;
        const range = V.x2 - V.x1 + w * 2, pos = (((rnd25(j + i, 2) * 1600 + T * sp - cx * par) % range) + range) % range;
        c.drawImage(mistSprite, V.x1 - w + pos, y - h / 2 + i * 26 - 26, w, h);   // deriva y se corre con paralaje `par`
      }
    }
    c.globalAlpha = 1;
  }
  /* Primer plano: piezas cercanas en un plano con paralaje 1,25 (se mueven más rápido que la fachada). Cada pieza
     se pinta una vez en un lienzo pequeño y se amplía al dibujarla: así queda desenfocada, como cerca de la cámara. */
  const NEAR_P = 1.25, NEAR_ART = {};
  function nearArt(kind) {
    if (NEAR_ART[kind]) return NEAR_ART[kind];
    const c = document.createElement('canvas'), x = c.getContext('2d');
    if (kind === 'follaje') {
      // Rama con hojas en punta, a 0,7 px por unidad (al ampliarse queda apenas desenfocada, no una mancha).
      c.width = 220; c.height = 180;
      const blobs = [[118, 92, 58], [78, 112, 40], [160, 104, 40], [112, 52, 40], [154, 60, 30], [70, 74, 30], [190, 132, 24], [40, 136, 18]];
      const inBlob = (px, py) => blobs.some(([bx, by, br]) => (px - bx) ** 2 + (py - by) ** 2 < br * br);
      // rama que se adelgaza hacia la punta (tres tramos), corteza oscura con un filo de luz arriba
      x.lineCap = 'round';
      for (const [w0, col, dy] of [[7, '#221a14', 0], [2, '#4a3a2a', -2.5]]) {
        x.strokeStyle = col;
        x.lineWidth = w0; x.beginPath(); x.moveTo(-4, 158 + dy); x.quadraticCurveTo(40, 140 + dy, 74, 118 + dy); x.stroke();
        x.lineWidth = w0 * 0.7; x.beginPath(); x.moveTo(72, 119 + dy); x.quadraticCurveTo(96, 104 + dy, 118, 94 + dy); x.stroke();
        x.lineWidth = w0 * 0.45; x.beginPath(); x.moveTo(70, 124 + dy); x.quadraticCurveTo(110, 146 + dy, 164, 128 + dy); x.stroke();
        x.beginPath(); x.moveTo(96, 106 + dy); x.quadraticCurveTo(104, 70 + dy, 136, 50 + dy); x.stroke();
      }
      const PAL = ['#132619', '#17301f', '#1c3925', '#21432b', '#284f31', '#2f5a35'];
      const leaf = (px, py, len, wid, ang, col) => {
        x.save(); x.translate(px, py); x.rotate(ang); x.fillStyle = col; x.beginPath();
        x.moveTo(-len / 2, 0); x.quadraticCurveTo(0, -wid, len / 2, 0); x.quadraticCurveTo(0, wid, -len / 2, 0); x.fill();
        x.restore();
      };
      for (let i = 0; i < 900; i++) {
        const px = 4 + rnd25(i, 1) * 212, py = 4 + rnd25(i, 2) * 172;
        if (!inBlob(px, py)) continue;
        const depth = Math.min(1, Math.hypot(px - 118, py - 92) / 70);          // centro oscuro, orilla más clara
        const lit = py < 92 - (px - 118) * 0.5 && rnd25(i, 3) < 0.5;             // arriba a la izquierda le da el sol
        const col = lit ? ['#46733a', '#5a8742', '#6e9a4a'][Math.floor(rnd25(i, 4) * 3)] : PAL[Math.min(PAL.length - 1, Math.floor(depth * 3 + rnd25(i, 5) * 3))];
        leaf(px, py, 13 + rnd25(i, 7) * 9, 3.4 + rnd25(i, 8) * 2.2, rnd25(i, 6) * Math.PI * 2, col);
      }
    } else if (kind === 'columna') {
      c.width = 30; c.height = 400;
      const g = x.createLinearGradient(0, 0, 30, 0);
      g.addColorStop(0, '#34508a'); g.addColorStop(0.28, '#243a68'); g.addColorStop(0.8, '#16264a'); g.addColorStop(1, '#0f1a35');
      x.fillStyle = g; x.fillRect(5, 18, 20, 364);
      x.fillStyle = '#1a2b52'; x.fillRect(1, 6, 28, 14); x.fillRect(1, 380, 28, 14);   // capitel y base
      x.fillStyle = '#4766a3'; x.fillRect(1, 6, 28, 3); x.fillRect(1, 380, 28, 3);
      x.fillStyle = 'rgba(255,240,205,0.22)'; x.fillRect(7, 20, 3, 360);              // brillo del lado del sol
    } else if (kind === 'barandal') {
      c.width = 200; c.height = 70;
      x.fillStyle = '#16264a';
      for (let i = 4; i < 200; i += 13) x.fillRect(i, 12, 4, 54);                       // barrotes
      x.fillRect(0, 60, 200, 7);                                                        // solera de abajo
      x.fillStyle = '#20345f'; x.fillRect(0, 6, 200, 9);                                // pasamanos
      x.fillStyle = '#5574b0'; x.fillRect(0, 6, 200, 2.5);                              // brillo del pasamanos
    }
    // Columna y barandal: media resolución (bordes suaves al ampliarse, como fuera de foco). El follaje ya está a
    // 0,7 px/u y conserva la forma de las hojas.
    let h = c;
    if (kind !== 'follaje') {
      h = document.createElement('canvas'); h.width = Math.ceil(c.width / 2); h.height = Math.ceil(c.height / 2);
      h.getContext('2d').drawImage(c, 0, 0, h.width, h.height);
    }
    NEAR_ART[kind] = fija(h);
    return h;
  }
  const nearSets = new WeakMap();
  function nearProps(W) {
    let L = nearSets.get(W);
    if (L) return L;
    L = [];
    const end = W.street ? W.street.y1 - 380 : W.scenes[W.scenes.length - 1].endY;
    let n = 0;
    for (const sc of W.scenes) {
      let side = sc.index % 2 ? 1 : -1;
      for (let y = sc.startY + (sc.index === 0 ? 720 : 320); y < Math.min(sc.endY - 120, end); y += 470 + rnd25(n, 9) * 330, n++) {   // la toma inicial (el letrero de la escuela) queda limpia
        const r = rnd25(n, 4), kind = r < 0.56 ? 'follaje' : r < 0.82 ? 'columna' : 'barandal';
        L.push({ kind, y, side, j: rnd25(n, 6) });
        side = -side;
      }
    }
    nearSets.set(W, L);
    return L;
  }
  // Pieza cercana con huecos suaves (círculos en unidades de mundo): se pinta en un lienzo auxiliar a la escala de la
  // pantalla, se le restan los círculos con un degradado y se copia casi 1:1 (barato).
  let cutCv = null;
  function drawNearCut(im, x, y, w, h, flip, holes, alpha) {
    const M = ctx.getTransform(), sk = Math.hypot(M.a, M.b);
    const pw = Math.max(1, Math.min(2048, Math.ceil(w * sk))), ph = Math.max(1, Math.min(2048, Math.ceil(h * sk)));
    if (!cutCv) cutCv = document.createElement('canvas');
    if (cutCv.width < pw || cutCv.height < ph) { cutCv.width = Math.max(cutCv.width, pw); cutCv.height = Math.max(cutCv.height, ph); }
    const c = cutCv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, pw, ph);
    c.imageSmoothingQuality = 'low';
    if (flip) c.setTransform(-1, 0, 0, 1, pw, 0);
    c.drawImage(im, 0, 0, pw, ph);
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'destination-out';
    const kx = pw / w, ky = ph / h;   // escala real del lienzo auxiliar (puede topar en 2048 px)
    for (const [hx, hy, hr] of holes) {
      const qx = (hx - x) * kx, qy = (hy - y) * ky, r = hr * (kx + ky) / 2, g = c.createRadialGradient(qx, qy, r * 0.3, qx, qy, r);
      g.addColorStop(0, 'rgba(0,0,0,0.88)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(qx - r, qy - r, r * 2, r * 2);
    }
    c.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    ctx.drawImage(cutCv, 0, 0, pw, ph, x, y, w, h);
    ctx.globalAlpha = 1;
  }
  function drawSchoolNear(G, V, T) {
    const W = G.world, P = G.P, v = G.view, B = W.bounds;
    const cx = G.cam.x + v.w / 2, cy = G.cam.y + v.h / 2, half = v.w / 2, s = Math.max(0.45, Math.min(1, v.w / 836));
    const ref = (B.x1 + B.x2) / 2, shift = (ref - cx) * NEAR_P;   // paralaje horizontal del plano cercano
    // Lo que nunca debe quedar escondido: Sofía y los enemigos vivos cercanos. Donde una pieza los cruza se abre un
    // hueco suave alrededor de ellos (la pieza sigue completa en lo demás, no se vuelve un fantasma entero).
    const keep = [[P.x, P.y - 6, 98]];   // V67: hueco mayor, el follaje no tapa a Sofía ni su plataforma
    for (const f of W.foes) if (!f.dead && inView(V, f.x - 60, f.y - 60, f.x + 60, f.y + 60)) keep.push([f.x, f.y, Math.max(46, (Math.max(f.w || 40, f.h || 40)) * 0.75)]);
    if (!ropt.adornos) return;   // V116.3: ramas, columnas y barandales borrosos dibujados con código cruzaban el patio pintado como manchas
    const narrow = v.w < 520, q0 = ctx.imageSmoothingQuality;
    ctx.imageSmoothingQuality = 'low';   // piezas desenfocadas: el bicúbico no aporta y cuesta el triple
    for (const it of nearProps(W)) {
      if (narrow && it.kind === 'barandal') continue;
      const im = nearArt(it.kind);
      let w, h, x, y = cy + (it.y - cy) * NEAR_P;
      if (it.kind === 'follaje') {
        w = 240 * s * NEAR_P * (0.85 + it.j * 0.3); h = w * im.height / im.width;
        x = cx + shift + it.side * (half + w * 0.12) - w / 2;   // la rama entra desde la orilla
      } else if (it.kind === 'columna') {
        w = 44 * s * NEAR_P; h = 1000 * NEAR_P;
        x = cx + shift + it.side * half * (0.8 + it.j * 0.16) - w / 2; y -= h / 2;
      } else {
        w = 400 * s * NEAR_P; h = w * im.height / im.width;
        x = cx + shift + it.side * (half - w * 0.32) - w / 2;
      }
      if (it.kind !== 'columna') y -= h / 2;
      if (!inView(V, x, y, x + w, y + h)) continue;
      const holes = keep.filter(([hx, hy, hr]) => hx + hr > x && hx - hr < x + w && hy + hr > y && hy - hr < y + h);
      const flip = it.kind !== 'columna' && it.side > 0;
      if (holes.length && it.kind !== 'columna' && qScale >= 0.8) drawNearCut(im, x, y, w, h, flip, holes, 0.78);
      else {
        ctx.globalAlpha = holes.length ? 0.34 : 0.78;   // V67: primer plano más ligero; la columna al cruzar, translúcida
        if (flip) { ctx.save(); ctx.translate(x + w, y); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0, w, h); ctx.restore(); }
        else ctx.drawImage(im, x, y, w, h);
      }
    }
    ctx.globalAlpha = 1; ctx.imageSmoothingQuality = q0;
    if (qScale < 0.8) return;
    const sc = W.scenes[G.tramo];
    if (sc && sc.index === 2) return;   // con lluvia, sin motas de polvo
    // Polvo cercano: motas grandes y desenfocadas que flotan delante (paralaje 1,35).
    const S = 330, par = 1.35, ox = cx * (1 - par), oy = cy * (1 - par);
    ctx.fillStyle = '#fff1cf';
    for (let gx = Math.floor((V.x1 - ox) / S); gx <= Math.floor((V.x2 - ox) / S); gx++) for (let gy = Math.floor((V.y1 - oy) / S); gy <= Math.floor((V.y2 - oy) / S); gy++) {
      const r1 = rnd25(gx, gy + 40), r2 = rnd25(gy, gx + 70);
      if (r1 > 0.55) continue;
      const x = ox + gx * S + r2 * S + Math.sin(T * 0.35 + r1 * 8) * 18, y = oy + gy * S + r1 * S + Math.sin(T * 0.27 + r2 * 6) * 12;
      ctx.globalAlpha = 0.08 + 0.1 * Math.max(0, Math.sin(T * 0.9 + r2 * 12));
      ctx.beginPath(); ctx.arc(x, y, 2.6 + r2 * 2.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  /* Cuartos de la escuela: luz por las ventanas (vidrio encendido, haz que baja hacia el frente y mancha en el piso). */
  const ROOM_WINDOWS = { archivo: [[1186, 130, 1417, 340]], conserjeria: [[1186, 130, 1417, 340]], laboratorio: [[92, 130, 323, 340], [1186, 130, 1417, 340]] };
  function drawRoomLight(r, T) {
    const wins = ROOM_WINDOWS[r.schoolArt];
    if (!wins) return;
    const sx = (r.x2 - r.x1) / 1520, sy = (r.y2 - r.y1) / 800, floor = r.y1 + 720 * sy;
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    for (const [a, b, c, d] of wins) {
      const x1 = r.x1 + a * sx, y1 = r.y1 + b * sy, x2 = r.x1 + c * sx, y2 = r.y1 + d * sy, w = x2 - x1;
      const breath = 0.85 + 0.15 * Math.sin(T * 0.6 + x1);
      fillRect(x1 + 3, y1 + 3, w - 6, y2 - y1 - 6, '#fff2cf', 0.24 * breath);                    // vidrio encendido
      const g = ctx.createLinearGradient(0, y1, 0, floor + 30);
      g.addColorStop(0, `rgba(255,236,190,${(0.3 * breath).toFixed(3)})`); g.addColorStop(1, 'rgba(255,236,190,0)');
      ctx.fillStyle = g; ctx.beginPath();                                                       // haz hacia el frente
      ctx.moveTo(x1 + 4, y2 - 6); ctx.lineTo(x2 - 4, y2 - 6); ctx.lineTo(x2 + w * 0.22, floor + 30); ctx.lineTo(x1 - w * 0.5, floor + 30); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 0.22 * breath; ctx.fillStyle = '#ffe9bf'; ctx.beginPath();              // mancha de sol en el piso
      ctx.moveTo(x1 - w * 0.36, floor - 4); ctx.lineTo(x2 + w * 0.12, floor - 4); ctx.lineTo(x2 + w * 0.3, floor + 22); ctx.lineTo(x1 - w * 0.6, floor + 22); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
      // motas en el haz
      for (let i = 0; i < 9; i++) {
        const k = (T * 0.05 + rnd25(i, a)) % 1, px = x1 + rnd25(i, 2) * w - k * w * 0.4 + Math.sin(T * 0.7 + i) * 6, py = y2 + k * (floor - y2);
        circle(px, py, 1.1, '#fff6dc', 0.5 * Math.sin(k * Math.PI));
      }
    }
    ctx.restore();
  }
  function drawSchoolAtmosphere(G,V,T){
    if(!G.world.schoolMission||G.room)return;
    const sc=G.world.scenes[G.tramo];if(!sc)return;
    if(sc.index===2){ // light rain, capped budget, not a gameplay hazard
      ctx.save();ctx.strokeStyle='#d6e7fa';ctx.globalAlpha=.22;ctx.lineWidth=.85;ctx.beginPath();
      for(let i=0;i<48;i++){const x=V.x1+((i*93.71+T*36)%(V.x2-V.x1)),y=V.y1+((i*73.41+T*275)%(V.y2-V.y1));ctx.moveTo(x,y);ctx.lineTo(x-5,y+18);}ctx.stroke();ctx.restore();
    }
    // A low-contrast near edge at the exact feet baseline on the currently occupied painted ledge.
    const p=G.P.ground;if(p&&p.hidden&&p.scene===sc.index&&p.kind==='floor'){
      const x1=Math.max(p.x1,V.x1),x2=Math.min(p.x2,V.x2);if(x2>x1){const g=ctx.createLinearGradient(0,p.y,0,p.y+12);g.addColorStop(0,'rgba(45,28,25,.26)');g.addColorStop(1,'rgba(45,28,25,0)');ctx.fillStyle=g;ctx.fillRect(x1,p.y+1,x2-x1,12);}
    }
  }
  /* V116.3 · Finales pintados (assets/scenes/finales/). La última pantalla de cada misión eran franjas lisas dibujadas con
     código: banqueta gris y asfalto negro en la ciudad, y en la Luna una barra gris con tres rectángulos que decían
     «MÓDULO DE REGRESO». Ahora son pinturas recortadas del propio juego: la calle mojada de transit_street, las losas
     lunares de espacial_oculto y la nave de la primera lámina, posada en su plataforma. Solo es imagen: la meta, la
     física y los límites de cámara son los de siempre. Mientras un dibujo carga se ve lo de antes. */
  const FIN = 'assets/scenes/finales/';
  const FINALES = {   // u de mundo: w × h del dibujo, `up` arriba de la línea que se pisa, x0 borde izquierdo
    calle: { src: FIN + 'ciudad_calle.webp', w: 720, h: 294.3, up: 8.8, x0: -394, bajo: '#0c0916' },
    luna: { src: FIN + 'espacial_piso.webp', w: 1342.9, h: 340, up: 126, x0: -671.4, bajo: '#120f2a' }
  };
  const NAVE = { src: FIN + 'espacial_nave.webp', w: 540, h: 209.7, cx: 186, pie: 168, half: 367 };   // hoja: arriba la nave, abajo la plataforma
  const finalUrls = (W) => W.scenes.length === 1 && W.scenes[0].theme === 'espacial' ? [FINALES.luna.src, NAVE.src]
    : W.portal || W.poseidonArena || W.schoolMission || W.scenes[0].theme === 'submarino' ? [] : [FINALES.calle.src];
  /* Piso a todo el ancho de la vista: el dibujo y, a sus lados, su espejo (la columna del borde queda junto a sí misma). */
  function pisoFinal(f, y, V) {
    const im = image(f.src);
    if (!ready(im)) return false;
    const y0 = y - f.up, y1 = Math.max(V.y1, y0), y2 = Math.min(V.y2, y0 + f.h), sx = im.naturalWidth / f.w, sy = im.naturalHeight / f.h;
    if (y2 > y1) for (let i = Math.floor((V.x1 - f.x0) / f.w); f.x0 + i * f.w < V.x2; i++) {
      const a = f.x0 + i * f.w, x1 = Math.max(V.x1, a), x2 = Math.min(V.x2, a + f.w), w = x2 - x1;
      if (w < 0.5) continue;
      if (!(i & 1)) { ctx.drawImage(im, (x1 - a) * sx, (y1 - y0) * sy, w * sx, (y2 - y1) * sy, x1, y1, w + 0.4, y2 - y1); continue; }
      ctx.save(); ctx.translate(2 * a + f.w, 0); ctx.scale(-1, 1);
      ctx.drawImage(im, (a + f.w - x2) * sx, (y1 - y0) * sy, w * sx, (y2 - y1) * sy, 2 * a + f.w - x2 - 0.2, y1, w + 0.4, y2 - y1);
      ctx.restore();
    }
    if (V.y2 > y0 + f.h - 1) fillRect(V.x1, y0 + f.h - 1, V.x2 - V.x1, V.y2 - y0 - f.h + 1, f.bajo);
    return true;
  }
  /* Brillo aplastado contra el piso (balizas, puerta del camión, motores). */
  function brilloPiso(x, y, rx, ry, rgb, a) {
    if (a <= 0.01) return;
    ctx.save(); ctx.globalAlpha = Math.min(1, a); ctx.drawImage(haloSprite(rgb), x - rx, y - ry, rx * 2, ry * 2); ctx.restore();
  }
  /* La Luna: losas, plataforma y nave. Con el jefe en pie las balizas laten en ámbar y la nave espera apagada; al
     vencerlo la plataforma se enciende en verde agua y los motores zumban; al subir, despega. */
  function finalLuna(G, gx, y, V, T) {
    const im = image(NAVE.src), W = G.world;
    if (!ready(im) || !pisoFinal(FINALES.luna, y, V)) return false;
    const x0 = gx - NAVE.cx, y0 = y - NAVE.pie, cerrado = W.foes.some((f) => f.isBoss && !f.secret && !f.dead);
    const sale = W.bus.state === 'boarding' ? Math.max(0, G.timers.victory - 0.9) : 0, sube = sale * sale * 170, pulso = 0.5 + 0.5 * Math.sin(T * 2.6);
    ctx.drawImage(im, 0, NAVE.half, im.naturalWidth, NAVE.half, x0, y0, NAVE.w, NAVE.h);
    brilloPiso(gx + 58, y - 21, 172, 40, cerrado ? '255,166,70' : '120,255,226', cerrado ? 0.10 + 0.08 * pulso : 0.26 + 0.16 * pulso);
    if (sale) brilloPiso(gx - 24, y - 22, 120, 30, '150,210,255', Math.max(0, 0.75 - sube / 260));
    const nx = x0 + sale * sale * 46, ny = y0 - sube + (sale ? Math.sin(T * 40) * 0.6 : 0);
    if (!cerrado) {   // motores: toberas en (−93, −66) y (−70, −68) respecto a la meta
      const f = sale ? 1 : 0.45 + 0.2 * pulso, r = sale ? 26 + 6 * Math.sin(T * 31) : 13;
      drawHalo(nx + 90, ny + 98, r, '120,205,255', f); drawHalo(nx + 112, ny + 101, r, '120,205,255', f);
      if (sale) for (const [px, w] of [[92, 12], [114, 12], [150, 9], [196, 9]]) {
        const h = 46 + 14 * Math.sin(T * 37 + px); ctx.save(); ctx.globalAlpha = 0.7; ctx.drawImage(haloSprite('150,220,255'), nx + px - w, ny + 104, w * 2, h * 2); ctx.restore();
      }
    }
    ctx.drawImage(im, 0, 0, im.naturalWidth, NAVE.half, nx, ny, NAVE.w, NAVE.h);
    return true;
  }
  /* Debajo de la última lámina (Luna, mar y cascadas) la pintura sigue en espejo, como un reflejo, y se va a oscuro. V71 ponía
     ahí un mosaico con su propio cielo: se veía un corte recto y, en las cascadas, óvalos grises. `pie`: filas finales
     de la lámina que ya vienen desvanecidas a negro (el santuario); el espejo arranca antes y las tapa. */
  const BAJO = { espacial: { alto: 120, col: '#15122f', a: 0.12 }, submarino: { alto: 300, col: '#04122a', a: 0.3, pie: 30 }, cascadas: { alto: 230, col: '#062a44', a: 0.08 } };
  const bajoDe = (sc) => BAJO[String(sc.theme).startsWith('cascadas') ? 'cascadas' : sc.theme] || null;
  function bajoLamina(G, sc, V) {
    const B = bajoDe(sc), A = sc.map.worldArt, n = A.pages.length - 1, im = B && image(A.dir + A.pages[n]);
    if (!B || ropt.depthPages === false || !ready(im)) return false;
    const k = sc.scale * A.px, y0 = sc.endY - (B.pie || 0) * k, dy = sc.startY + n * A.pageH * k, dx = sc.x0 - (A.x0 || 0) * k, h = Math.min(B.alto, y0 - dy);
    if (V.y2 <= y0 - 30) return true;
    const x1 = Math.max(V.x1, dx), x2 = Math.min(V.x2, dx + A.width * k), sy = (y0 - h - dy) / k, sh = h / k;
    const sX = im.naturalWidth / A.width, sY = im.naturalHeight / A.pageH;
    ctx.save(); ctx.beginPath(); ctx.rect(V.x1, y0 - 0.6, V.x2 - V.x1, V.y2 - y0 + 0.6); ctx.clip();
    ctx.translate(0, 2 * y0); ctx.scale(1, -1);
    if (x2 > x1) ctx.drawImage(im, (x1 - dx) / k * sX, sy * sY, (x2 - x1) / k * sX, sh * sY, x1, y0 - h, x2 - x1, h);
    mirrorSides(G, im, A, dx, k, y0 - h, sh, sy, V);
    ctx.restore();
    ctx.fillStyle = cachedDepthGrad('bajo|' + y0 + '|' + B.col, () => {
      const g = ctx.createLinearGradient(0, y0 - 30, 0, y0 + h);
      g.addColorStop(0, hexA(B.col, 0)); g.addColorStop(30 / (h + 30), hexA(B.col, B.a)); g.addColorStop(0.62, hexA(B.col, 0.72)); g.addColorStop(1, hexA(B.col, 1));
      return g;
    });
    ctx.fillRect(V.x1, y0 - 30, V.x2 - V.x1, V.y2 - y0 + 30);
    return true;
  }
  let bajoListo = false;   // la lámina de este cuadro ya cubrió lo de abajo: drawStreet no pone su franja lisa

  function drawStreet(G, V, T) {
    const W = G.world, s = W.street, y = s.y1;
    if (W.portal) {
      const gate = W.portal;
      if (inView(V, gate.x - 110, gate.y - 210, gate.x + 110, gate.y + 16)) {
        const rx = G.run && G.run.parafallsRoblox;
        const lit = rx ? rx.beacons.filter((b) => b.lit).length : 0;
        const tot = rx ? rx.beacons.length : 0;
        const charge = tot > 0 ? lit / tot : 0;
        const supercharged = tot > 0 && lit >= tot;
        // V63.7 · Mientras el Gran Guardián lo custodia, el portal está sellado: casi apagado y sin rótulo (su barra de
        // vida ocupa ese lugar). Al vencerlo se enciende.
        const sealed = W.foes.some((f) => f.kind === 'guardian_rey' && !f.dead);
        const pulse = (.58 + .22 * Math.sin(T * (3 + charge * 2))) * (sealed ? 0.4 : 1);
        // Columna de luz ascendente proporcional a las Balizas Blox encendidas.
        if (charge > 0 && !sealed) {
          const beamW = 28 + charge * 42;
          const bg = ctx.createLinearGradient(0, gate.y - 240, 0, gate.y);
          bg.addColorStop(0, 'rgba(118,246,255,0)');
          bg.addColorStop(1, supercharged ? 'rgba(255,228,112,0.34)' : 'rgba(118,246,255,' + (0.12 + charge * 0.18).toFixed(2) + ')');
          ctx.fillStyle = bg;
          ctx.fillRect(gate.x - beamW, gate.y - 240, beamW * 2, 240);
        }
        fillRR(gate.x - 48, gate.y - 108, 96, 107, 15, '#1b2c49', .9);
        fillRR(gate.x - 36, gate.y - 97, 72, 94, 12, supercharged ? '#5a3a8a' : '#3d3378', .9);
        for (let i = 0; i < 4; i++) {
          const col = supercharged ? (i % 2 === 0 ? '#ffe56e' : '#76f6ff') : (i === 1 ? '#f6b8ff' : '#76f6ff');
          ring(gate.x, gate.y - 48, 28 - i * 5 + Math.sin(T * 4 + i) * 2, 40 - i * 7, col, Math.max(0.18, pulse - i * .08), supercharged ? 3 : 2.5);
        }
        fillRect(gate.x - 52, gate.y - 5, 104, 5, supercharged ? '#ffe56e' : '#99f7e8');
        if (tot > 0 && !sealed) {
          const lbl = supercharged ? '★ PORTAL SOBRECARGADO ★' : 'PORTAL BLOX · ' + lit + '/' + tot + ' BALIZAS';
          fillRR(gate.x - 86, gate.y - 134, 172, 20, 7, 'rgba(12,20,36,0.85)');
          text(lbl, gate.x, gate.y - 124, 9.5, supercharged ? '#ffe56e' : '#8ef7ff', 'center', 900);
        }
      }
      if (V.y2 >= y - 28 && !bajoListo) {
        fillRect(V.x1, y, V.x2 - V.x1, 200, '#186c7a');
        line(V.x1, y, V.x2, y, '#8effef', .85, 3);
      }
      return;
    }
    if(W.poseidonArena){
      const a=W.poseidonArena,locked=W.foes.some(f=>f.id===a.bossId&&!f.dead),gx=a.x,gy=a.bottom;
      if(inView(V,gx-90,gy-170,gx+90,gy+10)){
        drawAbyssObject(2,gx,gy,154,true);
        const c=locked?'#ffbd75':'#79f5d0',pulse=.65+.2*Math.sin(T*3);
        ring(gx,gy-70,42,42,c,pulse,3);if(locked){line(gx-28,gy-70,gx+28,gy-70,c,.85,4);line(gx,gy-98,gx,gy-42,c,.85,4);}
        text(locked?'ESCOTILLA SELLADA':'ESCOTILLA ABIERTA',gx,gy-146,12,c,'center',900);
      }
      if(V.y2>=y&&!bajoListo)fillRect(V.x1,y,V.x2-V.x1,Math.max(200,V.y2-y),'#0a1a2b');
      return;
    }
    if(W.schoolMission){drawSchoolStreet(G,V,T);return;}
    if (y > V.y2 || y + 260 < V.y1) return;
    const special = W.scenes.length === 1 ? W.scenes[0].theme : null;
    if (special === 'submarino' || special === 'espacial') {
      const marine = special === 'submarino', gate = W.bus;
      const gx = (gate.doorX1 + gate.doorX2) * 0.5;
      if (!marine && finalLuna(G, gx, y, V, T)) return;
      fillRect(V.x1, y, V.x2 - V.x1, 18, marine ? '#41737a' : '#7f899d');
      fillRect(V.x1, y + 18, V.x2 - V.x1, 220, marine ? '#153644' : '#171a37');
      if(marine && drawAbyssObject(2,gx,y,144,true)){text('ESCOTILLA DE RESCATE',gx,y-132,11,'#e1f5ff');return;}
      fillRR(gx - 58, y - 99, 116, 93, 12, marine ? '#174b5d' : '#455371', 0.96);
      fillRR(gx - 41, y - 82, 82, 73, 9, marine ? '#2a808c' : '#263c64');
      fillRR(gx - 27, y - 65, 54, 56, 7, marine ? '#0a2f46' : '#09102b');
      ring(gx, y - 42, 22, 22, marine ? '#80ecf4' : '#a9ddff', 0.85, 3);
      text(marine ? 'ESCOTILLA DE RESCATE' : 'MÓDULO DE REGRESO', gx, y - 112, 12, '#e1f5ff');
      return;
    }
    /* V100: fuera la fachada terminal procedural antigua sobre la imagen verdadera de la Plaza; quedan banqueta, asfalto y camión. */
    if (!pisoFinal(FINALES.calle, y, V)) {
      fillRect(V.x1, y, V.x2 - V.x1, 16, '#9aa5a8');
      fillRect(V.x1, y + 16, V.x2 - V.x1, 220, '#262b30');
      for (let lx = Math.floor(V.x1 / 90) * 90; lx < V.x2; lx += 90) fillRect(lx, y + 80, 46, 5, '#e8d36a', 0.7);
    }
    drawBus(G, W.bus, T);
  }

  function drawBus(G, bus, T) {
    let off = 0;
    if (bus.state === 'boarding') off = Math.max(0, G.timers.victory - 1.0) ** 2 * 260;
    const x1 = bus.x1 + off, x2 = bus.x2 + off, y1 = bus.y1, y2 = bus.y2 - 14;
    // V50: los 4 "frames" del camión son 4 camiones distintos (otro color/ángulo); ciclarlos a 7 fps hacía
    // parpadear el vehículo. Se usa uno solo y el motor se anima con vibración y humo.
    const busFrame = image(BUS_FRAMES[0]);
    const open = bus.state === 'boarding' || Math.abs(G.P.x - (bus.doorX1 + bus.doorX2) / 2) < 140;
    if (ready(busFrame)) {
      const idle = bus.state === 'waiting' ? Math.sin(T * 38) * 0.6 : 0;
      // V116.3: el dibujo trae 20 u vacías abajo y además se ponía 14 u arriba: el camión flotaba. Ahora sus llantas
      // pisan la calle, un paso detrás de Sofía, con su sombra; el humo del escape es suave, no círculos.
      const piso = bus.y2 - 7, cx = (x1 + x2) / 2 + 4;
      brilloPiso(cx, piso + 1, (x2 - x1) * 0.56, 13, '4,3,10', 0.95);
      brilloPiso(cx, piso, (x2 - x1) * 0.47, 7, '4,3,10', 0.95);
      for (let i = 0; i < 3; i++) {
        const t = (T * 0.9 + i / 3) % 1;
        drawHalo(x1 + 2 - t * 40, piso - 16 - t * 20, 9 + t * 16, '214,206,224', 0.42 * (1 - t));
      }
      ctx.drawImage(busFrame, x1, piso - 121.6 + idle, x2 - x1, 142);
      if (open && bus.state === 'waiting') {
        const a = 0.5 + 0.18 * Math.sin(T * 5), dx = (bus.doorX1 + bus.doorX2) / 2;
        brilloPiso(dx, bus.y2 + 3, 62, 13, '255,226,140', a); drawHalo(dx, piso - 52, 44, '255,226,140', a * 0.55);
      }
      if (bus.state === 'boarding') {
        fillRect(bus.doorX1 + off, y1 + 34, bus.doorX2 - bus.doorX1, y2 - y1 - 38, '#ffe9a8', 0.16);
      }
      return;
    }
    if (G.state === 'playing' || bus.state === 'waiting') {
      for (let i = 0; i < 3; i++) {
        const t = (T * 0.8 + i / 3) % 1;
        circle(x2 + 10 + t * 30, y2 - 8 - t * 26, 6 + t * 10, '#c8d0d4', 0.35 * (1 - t));
      }
    }
    fillRR(x1, y1, x2 - x1, y2 - y1, 18, '#1d8a6b');
    fillRR(x1, y1, x2 - x1, 30, 14, '#f2f0e6');
    fillRect(x1, y2 - 30, x2 - x1, 10, '#f2c230');
    for (let wx = x1 + 96; wx < x2 - 40; wx += 52) fillRR(wx, y1 + 38, 42, 40, 6, '#0d2230', 0.95);
    fillRR(bus.doorX1 + off, y1 + 34, bus.doorX2 - bus.doorX1, y2 - y1 - 38, 6, open ? '#ffe9a8' : '#0d2230', open ? 0.85 : 0.95);
    if (open && bus.state === 'waiting') ring((bus.doorX1 + bus.doorX2) / 2, bus.y2 - 4, 40, 8, '#d9ff65', 0.6 + 0.3 * Math.sin(T * 6), 2);
    fillRR(x2 - 92, y1 + 6, 80, 18, 4, '#0a0f14');
    text('RUTA 6', x2 - 52, y1 + 15, 11, '#ffb547');
    for (const wx of [x1 + 70, x2 - 70]) { circle(wx, y2 + 2, 17, '#101418'); circle(wx, y2 + 2, 7, '#8b969c'); }
  }

  /* V58.7 · Zonas secretas: la ilustración panorámica del paquete, fija a la zona (se pisa lo que se ve). Alrededor,
     el color de su borde para que la cámara nunca muestre un hueco; en el santuario, la roca del techo de la cueva
     (sobre el borde de arriba del dibujo) y burbujas que suben; en la estación, estrellas que titilan. */
  function drawSecretRoom(r, V, T) {
    const bg = NS.ART && NS.ART.SECRET_BG && NS.ART.SECRET_BG[r.art], im = bg && image(bg.src);
    const marine = r.art === 'marino_oculto', school = r.art === 'aula_escolar_oculta', space = r.art === 'espacial_oculto';
    const ay1 = r.artY1 ?? r.y1, ay2 = r.artY2 ?? r.y2, w = r.x2 - r.x1;
    /* V76: bordes con luz del lugar (antes la mitad superior del santuario era casi negra). */
    const edge = marine ? '#0a3448' : school ? '#232e2a' : '#1c1a44';
    const fallback = marine ? '#14607e' : school ? '#46524a' : '#2a2670';
    fillRect(r.x1 - 900, r.y1 - 900, w + 1800, ay2 - r.y1 + 1800, edge);
    if (ready(im)) ctx.drawImage(im, r.x1, ay1, w, ay2 - ay1);
    else fillRect(r.x1, ay1, w, ay2 - ay1, fallback);
    if (marine) {
      // Techo de la cueva con roca legible y luz que entra por grietas (V76: fuera la mitad negra).
      const g = ctx.createLinearGradient(0, ay1 - 240, 0, ay1 + 16);
      g.addColorStop(0, '#0d4258'); g.addColorStop(0.75, '#0a3448'); g.addColorStop(1, 'rgba(10,52,72,0)');
      ctx.fillStyle = g; ctx.fillRect(r.x1 - 60, ay1 - 240, w + 120, 256);
      for (let x = r.x1 + 20; x < r.x2; x += 58) {
        const hgt = 16 + (hash(x | 0, 7) % 34);
        tri(x - 17, ay1 - 4, x + 17, ay1 - 4, x + ((hash(x | 0, 3) % 11) - 5), ay1 + hgt, '#124a5e', 0.95);
        line(x - 10, ay1 - 30, x + 8, ay1 + hgt - 8, '#2a7a8c', 0.5, 2.4);
      }
      for (const fx of [0.16, 0.5, 0.84]) {   // haces de luz desde la superficie
        const gx = r.x1 + w * fx, lg = ctx.createLinearGradient(0, ay1 - 120, 0, ay1 + 260);
        lg.addColorStop(0, 'rgba(190,250,255,0.42)'); lg.addColorStop(1, 'rgba(190,250,255,0)');
        ctx.fillStyle = lg; ctx.beginPath();
        ctx.moveTo(gx - 34, ay1 - 120); ctx.lineTo(gx + 34, ay1 - 120);
        ctx.lineTo(gx + 104, ay1 + 260); ctx.lineTo(gx - 104, ay1 + 260); ctx.closePath(); ctx.fill();
      }
      ellipse(r.x1 + 90, ay1 + 30, 150, 90, '#9ff0ff', 0.16);   // resplandor de la entrada
      for (let k = 0; k < 18; k++) {   // burbujas que suben por el santuario
        const bx = r.x1 + ((k * 211) % 1000) / 1000 * w, span = r.y2 - ay1 - 40;
        const by = r.y2 - ((T * (22 + (k % 5) * 6) + k * 97) % span);
        if (by < V.y1 - 10 || by > V.y2 + 10) continue;
        ring(bx + Math.sin(T * 2 + k) * 4, by, 2.2 + (k % 3), 2.2 + (k % 3), '#c9f6ff', 0.45, 1);
      }
    } else if (space) {
      /* V76: velo de nebulosa y luz de la estación para que las repisas se lean al entrar. */
      ctx.save(); ctx.globalCompositeOperation = 'screen';
      fillRect(r.x1, ay1, w, ay2 - ay1, '#3a3480', 0.16);
      ellipse(r.x1 + w * 0.22, ay1 + (ay2 - ay1) * 0.34, 300, 170, '#5a4ac8', 0.20);
      ellipse(r.x1 + w * 0.78, ay1 + (ay2 - ay1) * 0.26, 280, 150, '#2a7ac8', 0.18);
      ellipse(r.x1 + 90, r.y2 - 120, 170, 110, '#9ef7ff', 0.16);
      ctx.restore();
      for (let k = 0; k < 26; k++) {
        const sx = r.x1 + (hash(k, 11) / 997) * w, sy = ay1 + (hash(k, 29) / 997) * (r.y2 - ay1) * 0.8;
        const tw = 0.5 + 0.5 * Math.sin(T * (1.5 + (k % 4) * 0.6) + k);
        circle(sx, sy, 1 + (k % 2) * 0.6, '#ffffff', 0.25 + 0.55 * tw);
      }
    } else if (school) {
      const span = Math.max(1, r.y2 - ay1 - 16);
      for (let k = 0; k < 8; k++) {
        const sx = r.x1 + (hash(k, 41) / 997) * w;
        const sy = ay1 + ((hash(k, 83) / 997 * span + T * (2 + (k % 3))) % span);
        if (sx < V.x1 - 4 || sx > V.x2 + 4 || sy < V.y1 - 4 || sy > V.y2 + 4) continue;
        const tw = 0.5 + 0.5 * Math.sin(T * 0.7 + k);
        circle(sx, sy, 0.8 + (k % 2) * 0.5, '#efe5c3', 0.12 + 0.12 * tw);
      }
    }
  }

  /* V76 · Cuartos con identidad estructural por lugar (declaración ROOM_IDENTITIES en levels.js).
     Antes: la misma plantilla de alcantarilla con tinte+prop (6 cuartos literalmente iguales,
     tuberías en mercado/Tlaquepaque/Zapopan, alcantarilla seca bajo el mar y en la Luna, y el
     sprite de alcantarilla al 50 % fantasma sobre la gruta). Ahora cada cuarto dibuja su
     estructura: pared, aberturas, techo, prop, piso sólido y apoyos de plataforma según su
     identidad, cacheado por identidad (máx. 8 sprites vivos). Solo presentación: la geometría
     de colisión, las recompensas y los ids no se tocan. */
  const roomBgCache = new Map();
  const roomPlatsCache = new WeakMap();
  /* V116.5 · Cuartos escondidos con las pinturas de su propio lugar (recorte en píxeles de la imagen: x, y, ancho; el alto sale solo) y pisos
     de textura. Eran arcos y ladrillos lisos dibujados con código. Mientras la pintura carga se ve lo de antes. */
  const PV2 = 'assets/scenes/guadalajara_pro_v2/', GN = 'assets/scenes/generated/', CUARTO_PINTADO = {
    guadalajara: [GN + 'terminal_guadalajara_amanecer.webp', 330, 246, 940], gdl_noche: [GN + 'guadalajara_colonia_noche.webp', 330, 250, 980, 1.5],
    azoteas: [GN + 'azoteas_colonia.webp', 0, 1560, 1584], centro_historico: [PV2 + 'bg_centro_historico_pro_v2.webp', 0, 1690, 1450],
    portales: [PV2 + 'bg_portales_pro_v2.webp', 60, 1420, 1200], zapopan: [GN + 'zapopan_basilica_noche.webp', 380, 200, 860, 1.15],
    arcadas: [PV2 + 'bg_portales_pro_v2.webp', 90, 1880, 1300, 0.85], metro: [GN + 'metro_subterraneo_v116.webp', 90, 50, 1110],
    mercado_tapatio: [GN + 'mercado_tapatio_amanecer.webp', 250, 300, 720], parque_metropolitano: [GN + 'parque_metropolitano_atardecer.webp', 420, 270, 900],
    tlaquepaque: [GN + 'tlaquepaque_callejon.webp', 380, 280, 820], anden_tren_ligero: [GN + 'metro_linea3.webp', 0, 1930, 1584],
    barranca_verde: [GN + 'barranca_verde.webp', 0, 1000, 1824], plaza_jacarandas: [GN + 'plaza_jacarandas_noche.webp', 330, 210, 960, 1.35],
    submarino_isla: ['assets/parallax/marino/abyss_v7/03_marino_base_abismo.webp', 0, 150, 960], submarino_bosque: ['assets/parallax/marino/abyss_v7/02_marino_base_ciudad.webp', 0, 440, 960],
    espacial: ['assets/parallax/espacial/depth_v5/background/page_03.webp', 340, 330, 1000]
  };
  const cuartoPintado = (id) => { const q = CUARTO_PINTADO[id], im = q && image(q[0]); return im && ready(im) ? q : null; };
  const PISO_CUARTO = { roca: 'stone_moss', tierra: 'stone_rocks', madera: 'wood_table', barro: 'brick', metal: 'scaffold', azulejo: 'concrete', cantera: 'stone_long', concreto: 'concrete' };
  const pisoCuarto = (idn) => PISO_CUARTO[idn && idn.plat] || 'concrete';
  /** Apoyos delgados con volumen, iguales para todos los cuartos pintados. */
  function posteCuarto(x, y1, y2, idn) {
    const m = /madera|barro|tierra/.test(idn.plat) ? ['#2c1c12', '#7a5638', '#b98d5e'] : ['#14191f', '#56626e', '#9fb0bc'];
    fillRect(x - 5, y1, 10, y2 - y1, m[0]); fillRect(x - 3.6, y1, 7.2, y2 - y1, m[1]); fillRect(x - 3.6, y1, 2, y2 - y1, m[2], 0.7);
    fillRect(x - 8, y2 - 6, 16, 6, m[0]); fillRect(x - 7, y2 - 5, 14, 4, m[1]);
  }
  function marcoPintado(r, G, idn) {
    const piso = pisoCuarto(idn);
    let plats = roomPlatsCache.get(r);
    if (!plats) { plats = G.world.platforms.filter((p) => p.region === r.id); roomPlatsCache.set(r, plats); }
    for (const p of plats) for (const sx of [p.x1 + 16, p.x2 - 16]) if (sx < r.x2 - 104 && !(sx > r.x1 + 360 && sx < r.x1 + 440) && r.y2 - p.y > 40) posteCuarto(sx, p.y + 6, r.y2, idn);
    fillRect(r.x1 - 60, r.y2 + 6, r.x2 - r.x1 + 120, 60, idn.deep); drawSkinned(piso, r.x1 - 60, r.x2 + 60, r.y2, 30);
  }
  function sombraCuarto(r) {   // orilla oscura: se lee como un escondite, no como otro tramo al aire libre
    const w = r.x2 - r.x1, h = r.y2 - r.y1, cx = (r.x1 + r.x2) / 2, cy = r.y1 + h * 0.58;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(1, h / w * 1.12);
    const g = ctx.createRadialGradient(0, 0, w * 0.2, 0, 0, w * 0.62);
    g.addColorStop(0, 'rgba(8,8,20,0.10)'); g.addColorStop(0.6, 'rgba(8,8,20,0.34)'); g.addColorStop(1, 'rgba(6,6,16,0.82)');
    ctx.fillStyle = g; ctx.fillRect(-w, -w, 2 * w, 2 * w); ctx.restore();
  }
  function cuartoCompleto(r, G, idn) {
    const q = cuartoPintado(r.identity); if (!q) return false;
    const k = 1216 / 880, key = 'p|' + r.identity + '|' + r.id;
    let cv = roomCombinedCache.get(key);
    if (cv) { roomCombinedCache.delete(key); roomCombinedCache.set(key, cv); }
    else {
      cv = document.createElement('canvas'); cv.width = 1216; cv.height = Math.round((r.y2 - r.y1 + 114) * k);
      const x = cv.getContext('2d'), main = ctx, im = image(q[0]), w = r.x2 - r.x1 + 120, h = r.y2 - r.y1 + 66;
      ctx = x; faltaPiel = false;
      try {
        x.setTransform(k, 0, 0, k, -k * (r.x1 - 60), -k * (r.y1 - 60)); x.fillStyle = idn.deep; x.fillRect(r.x1 - 60, r.y1 - 60, w, h + 60);
        x.imageSmoothingQuality = 'high'; if (q[4]) x.filter = 'brightness(' + q[4] + ')';
        x.drawImage(im, q[1], q[2], q[3], q[3] * h / w, r.x1 - 60, r.y1 - 60, w, h); x.filter = 'none';
        sombraCuarto(r); marcoPintado(r, G, idn);
      } finally { ctx = main; }
      if (!faltaPiel) { roomCombinedCache.set(key, fija(cv)); while (roomCombinedCache.size > 3) roomCombinedCache.delete(roomCombinedCache.keys().next().value); }
    }
    ctx.drawImage(cv, r.x1 - 60, r.y1 - 60, r.x2 - r.x1 + 120, cv.height / k);
    return true;
  }
  const roomIdentity = (id) => (NS.LEVELS && NS.LEVELS.ROOM_IDENTITIES && NS.LEVELS.ROOM_IDENTITIES[id]) || null;
  const ROOM_NATURAL = new Set(['parque_metropolitano', 'barranca_verde', 'plaza_jacarandas',
    'submarino_isla', 'submarino_bosque', 'parafalls_1', 'parafalls_2', 'parafalls_3']);

  function roomSprite(identityId) {
    if (roomBgCache.has(identityId)) {
      const hit = roomBgCache.get(identityId);
      roomBgCache.delete(identityId); roomBgCache.set(identityId, hit);   // LRU: el cuarto actual no se libera
      return hit;
    }
    const idn = roomIdentity(identityId);
    let cv = null;
    if (idn && typeof document !== 'undefined') {
      const W2 = 1024, H2 = 640;
      cv = document.createElement('canvas'); cv.width = W2; cv.height = H2;
      const x = cv.getContext('2d');
      let seed = 17; for (const ch of identityId) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) >>> 0;
      const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      const kind = idn.kind, accent = idn.accent;
      const parafalls = identityId.startsWith('parafalls_');
      const poly = (pts, fill, alpha = 1) => { x.globalAlpha = alpha; x.fillStyle = fill; x.beginPath();
        x.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) x.lineTo(pts[i][0], pts[i][1]);
        x.closePath(); x.fill(); x.globalAlpha = 1; };
      const arch = (cx, top, w, bottom, pointed) => { x.beginPath();
        x.moveTo(cx - w / 2, bottom); x.lineTo(cx - w / 2, top + w / 2);
        if (pointed) { x.quadraticCurveTo(cx - w / 2, top + 6, cx, top); x.quadraticCurveTo(cx + w / 2, top + 6, cx + w / 2, top + w / 2); }
        else x.arc(cx, top + w / 2, w / 2, Math.PI, 0);
        x.lineTo(cx + w / 2, bottom); x.closePath(); };
      const mouth = (cx, top, w, bottom) => {   // boca irregular de cueva/gruta
        const pts = []; const n = 9;
        for (let i = 0; i <= n; i++) { const t = i / n, a = Math.PI * (1 - t);
          pts.push([cx + Math.cos(a) * w / 2 * (0.92 + rnd() * 0.14), bottom - Math.sin(a) * (bottom - top) * (0.9 + rnd() * 0.16)]); }
        poly([[cx - w / 2, bottom], ...pts, [cx + w / 2, bottom]], '#1a2a2c', 0.94);
        glow(cx, bottom - 110, 190, 'rgba(190,240,220,0.36)', 0.65);
        x.strokeStyle = accent; x.globalAlpha = 0.4; x.lineWidth = 5; x.beginPath();
        pts.forEach(([px, py], i) => i ? x.lineTo(px, py) : x.moveTo(px, py)); x.stroke(); x.globalAlpha = 1;
      };
      const glow = (cx, cy, r, color, a) => { const g = x.createRadialGradient(cx, cy, 8, cx, cy, r);
        g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
        x.globalAlpha = a; x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); x.globalAlpha = 1; };

      if (parafalls) {
        /* Marco de roca transparente sobre la imagen de la cascada: sin fantasma de alcantarilla. */
        const rock = '#2c4a4c', rockD = '#1b3236';
        poly([[0, 0], [W2, 0], [W2, 54], [820, 92], [610, 46], [420, 104], [210, 58], [0, 96]], rockD, 0.96);
        for (let i = 0; i < 16; i++) { const sx = 30 + rnd() * 960, len = 34 + rnd() * 78;
          poly([[sx - 15, 30], [sx + 15, 30], [sx + (rnd() * 12 - 6), 30 + len]], i % 2 ? rock : rockD, 0.95); }
        poly([[0, 0], [86, 0], [58, 300], [92, 640], [0, 640]], rockD, 0.94);
        poly([[W2, 0], [938, 0], [966, 300], [932, 640], [W2, 640]], rockD, 0.94);
        for (let i = 0; i < 26; i++) { x.globalAlpha = 0.25 + rnd() * 0.3; x.fillStyle = i % 2 ? '#4a7a72' : '#16282c';
          x.beginPath(); x.ellipse(rnd() * W2, rnd() * 120, 22 + rnd() * 42, 8 + rnd() * 14, rnd() * 0.6 - 0.3, 0, Math.PI * 2); x.fill(); }
        x.globalAlpha = 1;
        if (identityId === 'parafalls_1') {          // descenso: caída lateral y repisas de roca
          x.strokeStyle = 'rgba(190,240,255,0.5)'; x.lineWidth = 13; x.beginPath();
          x.moveTo(150, 60); x.quadraticCurveTo(126, 330, 168, 620); x.stroke();
          poly([[0, 430], [210, 392], [250, 452], [0, 500]], rock, 0.9);
        } else if (identityId === 'parafalls_2') {   // cascadas medias: dos caídas
          x.strokeStyle = 'rgba(190,240,255,0.45)'; x.lineWidth = 11;
          for (const fx of [300, 724]) { x.beginPath(); x.moveTo(fx, 54); x.quadraticCurveTo(fx - 18, 330, fx + 12, 620); x.stroke(); }
        } else {                                     // portal: resplandor y aro al fondo
          glow(690, 300, 250, 'rgba(150,120,255,0.55)', 0.8);
          x.strokeStyle = accent; x.globalAlpha = 0.75; x.lineWidth = 7;
          x.beginPath(); x.ellipse(690, 300, 92, 138, 0, 0, Math.PI * 2); x.stroke();
          x.globalAlpha = 0.45; x.lineWidth = 3;
          x.beginPath(); x.ellipse(690, 300, 70, 112, 0, 0, Math.PI * 2); x.stroke(); x.globalAlpha = 1;
        }
        for (let i = 0; i < 7; i++) {                // niebla baja sobre la poza
          x.globalAlpha = 0.10 + rnd() * 0.08; x.fillStyle = '#e8fbff';
          x.beginPath(); x.ellipse(90 + rnd() * 840, 540 + rnd() * 76, 130 + rnd() * 150, 17 + rnd() * 13, 0, 0, Math.PI * 2); x.fill(); }
        x.globalAlpha = 1;
        roomBgCache.set(identityId, cv);
        while (roomBgCache.size > 8) roomBgCache.delete(roomBgCache.keys().next().value);
        return cv;
      }

      /* Pared según material del lugar. */
      const g = x.createLinearGradient(0, 0, 0, H2);
      g.addColorStop(0, idn.wall); g.addColorStop(1, idn.deep);
      x.fillStyle = g; x.fillRect(0, 0, W2, H2);
      const azulejo = kind === 'servicio-metro-l3' || kind === 'tecnico-tren-ligero';
      const panel = kind === 'bodega-terminal' || kind === 'camara-nave';
      const tierra = kind === 'gruta-parque' || kind === 'sotano-jacarandas';
      const roca = kind === 'cueva-barranca' || kind.startsWith('gruta-marina') || kind.startsWith('camara-marina');
      const cantera = ['cantera-arcos', 'cripta-catedral', 'cripta-basilica', 'bodega-portales'].includes(kind);
      if (azulejo) {
        for (let ty = 0; ty < H2; ty += 64) for (let tx = 0; tx < W2; tx += 64) {
          x.globalAlpha = 0.5 + rnd() * 0.42; x.fillStyle = (tx / 64 + ty / 64) % 2 ? idn.wall : idn.deep;
          x.fillRect(tx + 2, ty + 2, 60, 60);
        }
        x.globalAlpha = 1; x.fillStyle = kind === 'servicio-metro-l3' ? '#7a1f3d' : '#1f4a7a';
        x.fillRect(0, 148, W2, 34); x.fillStyle = accent; x.globalAlpha = 0.75; x.fillRect(0, 182, W2, 5); x.globalAlpha = 1;
      } else if (panel) {
        for (let ty = 0; ty < H2; ty += 160) for (let tx = 0; tx < W2; tx += 170) {
          x.globalAlpha = 0.45 + rnd() * 0.4; x.fillStyle = (tx / 170 + ty / 160) % 2 ? idn.wall : idn.deep;
          x.fillRect(tx + 3, ty + 3, 164, 154);
          x.globalAlpha = 0.8; x.fillStyle = '#c8d4dc';
          for (const [rx2, ry2] of [[14, 14], [156, 14], [14, 146], [156, 146]]) { x.beginPath(); x.arc(tx + rx2, ty + ry2, 3.4, 0, Math.PI * 2); x.fill(); }
        }
        x.globalAlpha = 1;
      } else if (tierra) {
        for (let i = 0; i < 9; i++) { const y0 = i * 76;
          x.globalAlpha = 0.4 + rnd() * 0.3; x.fillStyle = i % 2 ? idn.wall : idn.deep;
          x.beginPath(); x.moveTo(0, y0);
          for (let px = 0; px <= W2; px += 128) x.quadraticCurveTo(px + 64, y0 + 16 + rnd() * 22, px + 128, y0 + rnd() * 10);
          x.lineTo(W2, y0 + 84); x.lineTo(0, y0 + 84); x.closePath(); x.fill(); }
        x.globalAlpha = 1;
        for (let i = 0; i < 130; i++) { x.globalAlpha = 0.3 + rnd() * 0.4; x.fillStyle = i % 3 ? '#8a7a5c' : accent;
          x.beginPath(); x.ellipse(rnd() * W2, rnd() * H2, 3 + rnd() * 7, 2 + rnd() * 4, rnd() * 3, 0, Math.PI * 2); x.fill(); }
        x.globalAlpha = 1;
      } else if (roca) {
        for (let i = 0; i < 64; i++) { const cx = rnd() * W2, cy = rnd() * H2, r = 46 + rnd() * 96;
          const pts = []; for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2;
            pts.push([cx + Math.cos(a) * r * (0.7 + rnd() * 0.5), cy + Math.sin(a) * r * 0.62 * (0.7 + rnd() * 0.5)]); }
          poly(pts, i % 2 ? idn.wall : idn.deep, 0.5 + rnd() * 0.42); }
        x.strokeStyle = 'rgba(10,18,20,0.5)'; x.lineWidth = 3;
        for (let i = 0; i < 12; i++) { x.beginPath(); let px = rnd() * W2, py = 0; x.moveTo(px, py);
          while (py < H2) { px += rnd() * 70 - 35; py += 60 + rnd() * 70; x.lineTo(px, py); } x.stroke(); }
      } else {
        const bw = cantera ? 146 : 92, bh = cantera ? 66 : 40;
        for (let by = 0; by < H2; by += bh) { const row = by / bh;
          for (let bx = -bw + (row % 2) * bw / 2; bx < W2; bx += bw) {
            x.globalAlpha = 0.5 + rnd() * 0.44; x.fillStyle = rnd() < 0.5 ? idn.wall : idn.deep;
            x.fillRect(bx + 3, by + 3, bw - 6, bh - 6);
            if (rnd() < 0.14) { x.globalAlpha = 0.3; x.fillStyle = '#10161a'; x.fillRect(bx + 10 + rnd() * bw * 0.5, by + 6, 14 + rnd() * 30, bh - 14); }
          } }
        x.globalAlpha = 1;
      }

      /* Aberturas con la forma del lugar (no tres túneles iguales en todo). */
      const opening = (draw, cx, cy) => {
        const ig = x.createLinearGradient(0, cy - 260, 0, H2);
        ig.addColorStop(0, idn.deep); ig.addColorStop(0.65, '#1c262c'); ig.addColorStop(1, '#141c20');
        x.fillStyle = ig; draw(); x.fill();
        x.save(); draw(); x.clip();
        glow(cx, cy + 60, 230, 'rgba(255,220,170,0.42)', 0.7);
        x.strokeStyle = 'rgba(255,240,210,0.13)'; x.lineWidth = 4;
        x.beginPath(); x.ellipse(cx, cy + 90, 92, 150, 0, Math.PI, 0); x.stroke();
        x.restore();
        x.strokeStyle = accent; x.globalAlpha = 0.5; x.lineWidth = 5; draw(); x.stroke(); x.globalAlpha = 1; };
      if (kind === 'cantera-arcos') { opening(() => arch(286, 150, 330, H2), 286, 430); opening(() => arch(738, 150, 330, H2), 738, 430); }
      else if (kind === 'cripta-catedral' || kind === 'cripta-basilica') {
        for (const cx of [196, 512, 828]) opening(() => arch(cx, 128, 196, H2, true), cx, 420);
      } else if (kind === 'bodega-portales') { for (const cx of [238, 512, 786]) opening(() => arch(cx, 238, 252, H2), cx, 470); }
      else if (kind.startsWith('bodega-')) { opening(() => { x.beginPath(); x.rect(330, 196, 364, H2 - 196); }, 512, 450);
        x.strokeStyle = 'rgba(200,212,220,0.5)'; x.lineWidth = 4;
        for (let ly = 214; ly < H2; ly += 26) { x.beginPath(); x.moveTo(338, ly); x.lineTo(686, ly); x.stroke(); } }
      else if (azulejo) { for (const cx of [252, 772]) opening(() => arch(cx, 216, 300, H2), cx, 460); }
      else if (kind === 'cuarto-azotea') { opening(() => { x.beginPath(); x.rect(660, 84, 272, 210); }, 796, 190);
        x.fillStyle = '#e8f2ff'; x.beginPath(); x.arc(856, 140, 24, 0, Math.PI * 2); x.fill();
        for (let i = 0; i < 26; i++) { x.globalAlpha = 0.5 + rnd() * 0.5; x.fillStyle = '#ffffff';
          x.fillRect(672 + rnd() * 248, 94 + rnd() * 190, 2.4, 2.4); } x.globalAlpha = 1;
        x.strokeStyle = '#2c343c'; x.lineWidth = 8; x.strokeRect(660, 84, 272, 210);
        x.beginPath(); x.moveTo(796, 84); x.lineTo(796, 294); x.stroke(); }
      else if (kind === 'sotano-colonia') { opening(() => arch(512, 252, 330, H2), 512, 480);
        opening(() => { x.beginPath(); x.rect(96, 110, 150, 104); }, 171, 162); }
      else if (kind === 'taller-artesano') { opening(() => arch(512, 206, 320, H2), 512, 460); }
      else if (kind === 'camara-nave') {
        x.fillStyle = '#0a0e2e'; x.beginPath(); x.arc(512, 218, 128, 0, Math.PI * 2); x.fill();
        for (let i = 0; i < 70; i++) { const a = rnd() * Math.PI * 2, rr2 = rnd() * 118;
          x.globalAlpha = 0.4 + rnd() * 0.6; x.fillStyle = '#ffffff';
          x.fillRect(512 + Math.cos(a) * rr2, 218 + Math.sin(a) * rr2, 2.4, 2.4); } x.globalAlpha = 1;
        glow(448, 286, 92, 'rgba(90,160,255,0.8)', 0.75);
        x.fillStyle = '#3a7ac8'; x.beginPath(); x.arc(448, 292, 44, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#5ec88a'; x.beginPath(); x.ellipse(434, 278, 24, 13, 0.5, 0, Math.PI * 2); x.fill();
        x.strokeStyle = '#9fb4c4'; x.lineWidth = 13; x.beginPath(); x.arc(512, 218, 128, 0, Math.PI * 2); x.stroke();
        x.strokeStyle = accent; x.globalAlpha = 0.6; x.lineWidth = 3; x.beginPath(); x.arc(512, 218, 140, 0, Math.PI * 2); x.stroke(); x.globalAlpha = 1;
      } else if (roca || tierra) { mouth(272, 210, 340, H2); mouth(756, 250, 300, H2); }

      /* Techo: vigas, bóveda, losa con lámparas, tejas, estalactitas o raíces. */
      x.lineCap = 'round';
      if (kind.startsWith('bodega-') || kind === 'taller-artesano') {
        for (let bx = 40; bx < W2; bx += 148) { x.fillStyle = '#4a3423'; x.fillRect(bx, 0, 26, 86);
          x.fillStyle = '#6a4c30'; x.fillRect(bx + 3, 0, 7, 86); }
        x.fillStyle = '#3a281a'; x.fillRect(0, 0, W2, 24);
      } else if (cantera) {
        x.strokeStyle = 'rgba(20,16,12,0.55)'; x.lineWidth = 7;
        for (const cx of [170, 512, 854]) { x.beginPath(); x.arc(cx, 118, 238, Math.PI * 1.08, Math.PI * 1.92); x.stroke(); }
        x.fillStyle = 'rgba(16,12,10,0.5)'; x.fillRect(0, 0, W2, 20);
      } else if (kind === 'cuarto-azotea') {
        for (let tx = -30; tx < W2; tx += 62) { x.fillStyle = (tx / 62) % 2 ? '#8a4a3a' : '#a85a44';
          x.beginPath(); x.arc(tx + 31, 8, 31, 0, Math.PI); x.fill(); }
        x.fillStyle = '#5c3226'; x.fillRect(0, 0, W2, 12);
      } else if (roca || tierra) {
        for (let i = 0; i < 15; i++) { const sx = 24 + rnd() * 976, len = 36 + rnd() * 92;
          poly([[sx - 17, 0], [sx + 17, 0], [sx + (rnd() * 14 - 7), len]], idn.deep, 0.95); }
      } else {
        x.fillStyle = 'rgba(14,18,24,0.72)'; x.fillRect(0, 0, W2, 30);
        for (const lx of [212, 512, 812]) { x.strokeStyle = '#20262e'; x.lineWidth = 5;
          x.beginPath(); x.moveTo(lx, 30); x.lineTo(lx, 66); x.stroke();
          x.fillStyle = '#ffe9bc'; x.beginPath(); x.ellipse(lx, 74, 30, 10, 0, 0, Math.PI * 2); x.fill();
          glow(lx, 96, 150, 'rgba(255,233,188,0.5)', 0.5); }
      }

      /* Prop del lugar (al fondo, sin prometer piso: nada horizontal a altura de plataforma). */
      const crate = (cx, cy, s, col) => { x.fillStyle = col; x.fillRect(cx - s / 2, cy - s, s, s);
        x.strokeStyle = 'rgba(30,20,12,0.8)'; x.lineWidth = 4; x.strokeRect(cx - s / 2, cy - s, s, s);
        x.beginPath(); x.moveTo(cx - s / 2, cy - s); x.lineTo(cx + s / 2, cy);
        x.moveTo(cx + s / 2, cy - s); x.lineTo(cx - s / 2, cy); x.stroke(); };
      const pot = (cx, cy, s, col) => { x.fillStyle = col; x.beginPath();
        x.moveTo(cx - s * 0.32, cy - s); x.lineTo(cx + s * 0.32, cy - s);
        x.quadraticCurveTo(cx + s * 0.52, cy - s * 0.45, cx + s * 0.3, cy);
        x.lineTo(cx - s * 0.3, cy); x.quadraticCurveTo(cx - s * 0.52, cy - s * 0.45, cx - s * 0.32, cy - s); x.fill();
        x.fillStyle = 'rgba(255,240,220,0.75)'; x.fillRect(cx - s * 0.34, cy - s - 5, s * 0.68, 8); };
      const papel = (rows) => { const cols = ['#e86a92', '#f2c14e', '#4fb3a9', '#8ab4e4', '#c88ade'];
        for (let sIdx = 0; sIdx < rows; sIdx++) { const y0 = 96 + sIdx * 78;
          x.strokeStyle = '#4a3a32'; x.lineWidth = 2.6; x.beginPath(); x.moveTo(0, y0);
          x.quadraticCurveTo(512, y0 + 96, W2, y0 + 12); x.stroke();
          for (let i = 1; i < 13; i++) { const t = i / 13, px = t * W2, py = y0 + Math.sin(t * Math.PI) * 48;
            x.fillStyle = cols[(i + sIdx) % cols.length]; x.globalAlpha = 0.94;
            x.beginPath(); x.moveTo(px - 16, py); x.lineTo(px + 16, py); x.lineTo(px + 16, py + 28);
            x.lineTo(px, py + 38); x.lineTo(px - 16, py + 28); x.closePath(); x.fill(); } }
        x.globalAlpha = 1; };
      const raices = (n, col) => { x.strokeStyle = col;
        for (let i = 0; i < n; i++) { const rx2 = rnd() * W2; x.lineWidth = 5 + rnd() * 8; x.beginPath();
          x.moveTo(rx2, 0); x.quadraticCurveTo(rx2 + (rnd() * 100 - 50), 190, rx2 + (rnd() * 150 - 75), 340 + rnd() * 190); x.stroke(); }
        for (let i = 0; i < 34; i++) { x.globalAlpha = 0.8; x.fillStyle = i % 3 ? '#4a8a4e' : '#6ab86a';
          x.beginPath(); x.ellipse(rnd() * W2, rnd() * 360, 13 + rnd() * 16, 7, rnd() * 3, 0, Math.PI * 2); x.fill(); }
        x.globalAlpha = 1; };
      const coral = (n) => {   // coral ramificado, no triángulos que se leen como pinchos
        for (let i = 0; i < n; i++) { const cx = 46 + rnd() * 932, cy = H2 - 6, h = 52 + rnd() * 92;
          x.strokeStyle = i % 2 ? '#e08a9a' : '#f0a868'; x.lineCap = 'round';
          const branch = (bx, by, ang, len, wdt, depth) => { if (depth <= 0 || len < 9) return;
            const ex = bx + Math.cos(ang) * len, ey = by + Math.sin(ang) * len;
            x.lineWidth = wdt; x.beginPath(); x.moveTo(bx, by); x.lineTo(ex, ey); x.stroke();
            branch(ex, ey, ang - 0.42 - rnd() * 0.3, len * 0.72, wdt * 0.72, depth - 1);
            branch(ex, ey, ang + 0.42 + rnd() * 0.3, len * 0.72, wdt * 0.72, depth - 1); };
          branch(cx, cy, -Math.PI / 2, h * 0.52, 11, 4); }
        for (let i = 0; i < 40; i++) { x.globalAlpha = 0.35 + rnd() * 0.4; x.fillStyle = '#d8f4ff';
          x.beginPath(); x.arc(rnd() * W2, rnd() * 540, 1.8 + rnd() * 2.8, 0, Math.PI * 2); x.fill(); }
        x.globalAlpha = 1; };
      switch (idn.prop) {
        case 'tinacos-cables': {
          for (const [cx, s] of [[130, 118], [894, 96]]) { x.fillStyle = '#2c343c'; x.fillRect(cx - s / 2, 118, s, 132);
            x.fillStyle = '#46525e'; x.beginPath(); x.ellipse(cx, 118, s / 2, 17, 0, 0, Math.PI * 2); x.fill();
            x.fillStyle = 'rgba(255,255,255,0.16)'; x.fillRect(cx - s / 2 + 10, 128, 13, 112); }
          x.strokeStyle = '#181c22'; x.lineWidth = 4;
          for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(0, 66 + i * 26);
            x.quadraticCurveTo(512, 150 + i * 30, W2, 60 + i * 24); x.stroke(); }
          glow(512, 150, 170, 'rgba(255,200,130,0.65)', 0.75);
          x.fillStyle = '#ffd98a'; x.beginPath(); x.arc(512, 146, 13, 0, Math.PI * 2); x.fill();
          break; }
        case 'tinaco-tendedero': {
          x.fillStyle = '#22282e'; x.fillRect(66, 150, 150, 190);
          x.fillStyle = '#3a444e'; x.beginPath(); x.ellipse(141, 150, 75, 21, 0, 0, Math.PI * 2); x.fill();
          x.fillStyle = 'rgba(255,255,255,0.15)'; x.fillRect(82, 164, 16, 164);
          x.strokeStyle = '#e8e2d4'; x.lineWidth = 3; x.beginPath(); x.moveTo(250, 128);
          x.quadraticCurveTo(460, 176, 650, 122); x.stroke();
          const cloth = ['#f2f0e8', '#a8c8e8', '#f2c8d8', '#f2e2a8'];
          for (let i = 0; i < 4; i++) { const cx = 292 + i * 92, cy = 140 + Math.sin(i / 3 * Math.PI) * 18;
            x.fillStyle = cloth[i]; x.beginPath(); x.moveTo(cx - 34, cy); x.lineTo(cx + 34, cy);
            x.quadraticCurveTo(cx + 26, cy + 74, cx, cy + 62); x.quadraticCurveTo(cx - 26, cy + 74, cx - 34, cy); x.fill(); }
          break; }
        case 'vitral-columnas': {
          const cols = ['#7a5ac8', '#c85a7a', '#4a9ac8', '#e8c85a'];
          x.save(); arch(512, 96, 190, 430, true); x.clip();
          for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) { x.globalAlpha = 0.82;
            x.fillStyle = cols[(i + j) % 4]; x.fillRect(424 + i * 46, 96 + j * 68, 42, 64); }
          x.restore(); x.globalAlpha = 1;
          glow(512, 280, 240, 'rgba(170,140,255,0.5)', 0.6);
          break; }
        case 'velas-cripta': {
          for (let i = 0; i < 18; i++) { const cx = 54 + rnd() * 916, cy = 566 + rnd() * 62;
            glow(cx, cy - 26, 54, 'rgba(255,214,150,0.6)', 0.8);
            x.fillStyle = '#e8dcc4'; x.fillRect(cx - 6, cy - 20, 12, 30);
            x.fillStyle = '#ffb84e'; x.beginPath(); x.ellipse(cx, cy - 29, 5, 9, 0, 0, Math.PI * 2); x.fill(); }
          break; }
        case 'cajas-comercio': case 'puestos-cajas': {
          if (idn.prop === 'puestos-cajas') for (let i = 0; i < 8; i++) {
            x.fillStyle = i % 2 ? '#c85a4a' : '#f2e2c8';
            poly([[i * 128, 44], [i * 128 + 128, 44], [i * 128 + 108, 104], [i * 128 + 20, 104]], x.fillStyle, 0.92); }
          crate(118, H2 - 4, 104, '#7d5a38'); crate(226, H2 - 4, 76, '#6a4c30');
          crate(906, H2 - 4, 96, '#7d5a38'); crate(806, H2 - 4, 64, '#8a6844');
          if (idn.prop === 'puestos-cajas') for (let i = 0; i < 5; i++) {   // fruta sobre las cajas, no en el piso
            x.fillStyle = ['#e08a72', '#ecbc62', '#8abc92'][i % 3]; x.globalAlpha = 0.95;
            x.beginPath(); x.arc(84 + i * 34, H2 - 112, 14, Math.PI, 0); x.closePath(); x.fill(); }
          x.globalAlpha = 1; break; }
        case 'maletas-terminal': {
          const cols = ['#7a4a5a', '#4a6a8a', '#8a7a3a', '#5a7a5a'];
          [[120, 118], [248, 84], [884, 108], [772, 72]].forEach(([cx, s], i) => {
            x.fillStyle = cols[i % 4]; x.fillRect(cx - s / 2, H2 - s * 0.78, s, s * 0.78);
            x.strokeStyle = 'rgba(16,20,26,0.85)'; x.lineWidth = 5; x.strokeRect(cx - s / 2, H2 - s * 0.78, s, s * 0.78);
            x.beginPath(); x.moveTo(cx - s * 0.22, H2 - s * 0.78); x.lineTo(cx - s * 0.22, H2 - s * 0.98);
            x.lineTo(cx + s * 0.22, H2 - s * 0.98); x.lineTo(cx + s * 0.22, H2 - s * 0.78); x.stroke();
            x.fillStyle = 'rgba(255,255,255,0.75)'; x.fillRect(cx - 17, H2 - s * 0.55, 34, 20); });
          break; }
        case 'ceramica-papel': {
          papel(2);
          pot(116, H2 - 4, 118, '#b85a3a'); pot(228, H2 - 4, 82, '#3a7a8a');
          pot(906, H2 - 4, 104, '#8a4a7a'); pot(806, H2 - 4, 70, '#c87a3a');
          break; }
        case 'raices-lago': raices(13, '#3d2f22');
          x.fillStyle = 'rgba(90,180,200,0.35)'; x.fillRect(0, H2 - 44, W2, 44);
          for (let i = 0; i < 22; i++) { x.globalAlpha = 0.3 + rnd() * 0.35; x.fillStyle = '#c8f4ff';
            x.fillRect(rnd() * W2, H2 - 36 + rnd() * 28, 30 + rnd() * 70, 3); } x.globalAlpha = 1; break;
        case 'raices-petalos': raices(11, '#4a3a4e');
          for (let i = 0; i < 70; i++) { x.globalAlpha = 0.55; x.fillStyle = '#c9a0e0';
            x.beginPath(); x.ellipse(rnd() * W2, 400 + rnd() * 230, 7, 4, rnd() * 3, 0, Math.PI * 2); x.fill(); }
          x.globalAlpha = 1; break;
        case 'roca-cauce': raices(7, '#2e4034');
          x.fillStyle = 'rgba(90,190,220,0.4)'; x.fillRect(0, H2 - 38, W2, 38);
          for (let i = 0; i < 26; i++) { x.globalAlpha = 0.35 + rnd() * 0.35; x.fillStyle = '#d8fbff';
            x.fillRect(rnd() * W2, H2 - 30 + rnd() * 22, 26 + rnd() * 64, 3); } x.globalAlpha = 1; break;
        case 'coral-isla': coral(11);
          for (const gx of [300, 512, 724]) { const lg = x.createLinearGradient(0, 0, 0, 470);
            lg.addColorStop(0, 'rgba(190,250,255,0.34)'); lg.addColorStop(1, 'rgba(190,250,255,0)');
            x.fillStyle = lg; x.beginPath(); x.moveTo(gx - 42, 0); x.lineTo(gx + 42, 0);
            x.lineTo(gx + 118, 470); x.lineTo(gx - 118, 470); x.closePath(); x.fill(); }
          break;
        case 'coral-bosque': coral(13);
          x.strokeStyle = 'rgba(70,190,140,0.75)'; x.lineCap = 'round';
          for (let i = 0; i < 12; i++) { const gx = 40 + rnd() * 944; x.lineWidth = 7 + rnd() * 6;
            x.beginPath(); x.moveTo(gx, H2); x.quadraticCurveTo(gx + 34, H2 - 130, gx - 18, H2 - 230 - rnd() * 130); x.stroke(); }
          break;
        case 'ventana-estrellas': {
          for (let i = 0; i < 12; i++) { const cx = 56 + rnd() * 912, cy = 556 + rnd() * 66, h = 40 + rnd() * 76;
            x.globalAlpha = 0.92; x.fillStyle = i % 2 ? '#8a6ae0' : '#5ec8d8';
            poly([[cx - 15, cy], [cx, cy - h], [cx + 15, cy]], x.fillStyle, 0.92);
            x.globalAlpha = 0.5; x.fillStyle = '#ffffff';
            poly([[cx - 5, cy - h * 0.45], [cx, cy - h], [cx + 5, cy - h * 0.45]], '#ffffff', 0.5); }
          x.globalAlpha = 1; break; }
        case 'azulejo-linea3': case 'cables-senal': {
          x.strokeStyle = '#141a20'; x.lineWidth = 5;
          for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(0, 58 + i * 22);
            x.quadraticCurveTo(512, 118 + i * 26, W2, 52 + i * 20); x.stroke(); }
          if (idn.prop === 'cables-senal') for (const sx of [150, 874]) {
            x.fillStyle = '#1c242c'; x.fillRect(sx - 17, 196, 34, 92);
            for (let i = 0; i < 3; i++) { x.fillStyle = ['#e84a4a', '#f2c14e', '#4ae88a'][i];
              x.globalAlpha = i === 2 ? 1 : 0.35; x.beginPath(); x.arc(sx, 216 + i * 27, 9, 0, Math.PI * 2); x.fill(); }
            x.globalAlpha = 1; }
          break; }
        default: break;
      }

      /* Letrero del lugar y luz general legible (sin degradados por cuadro: va en el sprite). */
      if (idn.sign) {
        x.font = '900 27px system-ui,sans-serif';
        const tw = x.measureText(idn.sign).width + 44;
        x.fillStyle = 'rgba(12,18,24,0.88)';
        x.beginPath(); if (x.roundRect) x.roundRect(512 - tw / 2, 86, tw, 46, 10); else x.rect(512 - tw / 2, 86, tw, 46); x.fill();
        x.strokeStyle = accent; x.globalAlpha = 0.85; x.lineWidth = 3; x.stroke(); x.globalAlpha = 1;
        x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(idn.sign, 512, 110);
      }
      glow(512, 330, 560, ROOM_NATURAL.has(identityId) ? 'rgba(190,240,220,0.30)' : 'rgba(255,226,180,0.30)', 0.55);
      const vg = x.createLinearGradient(0, H2 - 110, 0, H2);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.42)');
      x.fillStyle = vg; x.fillRect(0, H2 - 110, W2, 110);
    }
    if (cv) {
      roomBgCache.set(identityId, cv);
      while (roomBgCache.size > 8) roomBgCache.delete(roomBgCache.keys().next().value);
    }
    return cv;
  }

  /* Apoyos y piso del cuarto: solo dibujo (sin sólidos nuevos). El apoyo llega al piso o a la
     pared y no se lee como plataforma pisable extra: pilares/postes/troncos verticales con
     travesaños diagonales, nunca una repisa horizontal libre. */
  function paintRoomFrame(r, G, idn) {
    if (!idn) return;
    const floorY = r.y2, accent = idn.accent;
    const wet = /poza|arena|cauce/.test(idn.floor);
    /* Piso sólido dibujado bajo los pies (antes el guardián caminaba sobre el agua del fondo). */
    const slabCol = wet ? '#1e5a66' : idn.plat === 'azulejo' ? '#33565e' : idn.plat === 'metal' ? '#3a4450'
      : idn.plat === 'tierra' ? '#4a3d2c' : idn.plat === 'roca' ? '#3d4c48' : idn.plat === 'barro' ? '#6a4636'
      : idn.plat === 'madera' ? '#5c4630' : idn.plat === 'cantera' ? '#6e5c46' : '#4c545c';
    fillRect(r.x1 - 60, floorY, r.x2 - r.x1 + 120, 46, slabCol);
    fillRect(r.x1 - 60, floorY, r.x2 - r.x1 + 120, 4, wet ? '#bff0ff' : '#e8dcc4', 0.9);
    if (wet) {
      for (let i = 0; i < 16; i++) { const sx = r.x1 + ((i * 173) % 720);
        fillRect(sx, floorY + 10 + (i % 3) * 10, 34 + (i % 4) * 16, 2.6, accent, 0.4); }
    } else {
      for (let sx = r.x1 - 40; sx < r.x2 + 60; sx += 76) line(sx, floorY + 5, sx - 8, floorY + 44, '#141a1e', 0.4, 2.4);
      if (idn.plat === 'metal') for (let sx = r.x1 - 20; sx < r.x2 + 60; sx += 38) circle(sx, floorY + 22, 2.6, '#c8d4dc', 0.7);
    }
    /* Marco del cuarto: jambas y dintel del material del lugar. */
    fillRect(r.x1 - 14, r.y1 - 14, 14, r.y2 - r.y1 + 14, idn.deep);
    fillRect(r.x2, r.y1 - 14, 14, r.y2 - r.y1 + 14, idn.deep);
    fillRect(r.x1 - 14, r.y1 - 14, r.x2 - r.x1 + 28, 14, idn.deep);
    fillRect(r.x1 - 14, r.y1 - 2, r.x2 - r.x1 + 28, 3, accent, 0.55);

    if (r.schoolArt || !G || !G.world) return;   // la Escuela ya apoya en sus muebles
    let plats = roomPlatsCache.get(r);
    if (!plats) { plats = G.world.platforms.filter((p) => p.region === r.id); roomPlatsCache.set(r, plats); }
    const sup = idn.support;
    const pillar = /pilar|columna/.test(sup), shelf = /estanteria|banco|mueble|casillero/.test(sup);
    const trunk = /tronco|raiz/.test(sup), rock = /roca/.test(sup);
    const col = trunk ? '#4a3826' : rock ? '#3d524c' : pillar ? '#7a6a52' : shelf ? '#5c4630' : '#46525e';
    const colD = trunk ? '#33261a' : rock ? '#2a3a36' : pillar ? '#5c4e3a' : shelf ? '#42301e' : '#303a44';
    for (const p of plats) {
      const top = p.y + (p.kind === 'thin' ? 8 : 13);
      const xs = [p.x1 + 24, p.x2 - 24].filter((sx) => sx < r.x2 - 104 && !(sx > r.x1 + 360 && sx < r.x1 + 440));
      for (const sx of xs) {
        if (floorY - top < 26) continue;
        if (rock || trunk) {
          ctx.fillStyle = col; ctx.beginPath();
          ctx.moveTo(sx - 11, top); ctx.lineTo(sx + 11, top);
          ctx.lineTo(sx + 19, floorY); ctx.lineTo(sx - 19, floorY); ctx.closePath();
          ctx.globalAlpha = 0.94; ctx.fill(); ctx.globalAlpha = 1;
          line(sx - 8, top + 26, sx + 12, Math.min(floorY - 8, top + 74), colD, 0.65, 3);
          line(sx + 9, top + 58, sx - 13, Math.min(floorY - 6, top + 112), colD, 0.5, 2.6);
          if (trunk) { line(sx, top + 16, p.x1 + 8, top + 2, col, 0.9, 5); line(sx, top + 16, p.x2 - 8, top + 2, col, 0.9, 5); }
        } else if (pillar) {
          fillRect(sx - 10, top, 20, floorY - top, col, 0.95);
          fillRect(sx - 15, top, 30, 9, colD, 0.95);
          fillRect(sx - 15, floorY - 12, 30, 12, colD, 0.95);
          line(sx - 4, top + 12, sx - 4, floorY - 14, '#e8dcc4', 0.35, 2.4);
        } else {
          fillRect(sx - 5, top, 10, floorY - top, col, 0.95);
          fillRect(sx - 5, top, 3, floorY - top, '#e8dcc4', 0.3);
          const braceY = Math.min(floorY - 10, top + 64);
          line(sx, braceY, sx + (sx < (p.x1 + p.x2) / 2 ? 30 : -30), top + 4, colD, 0.9, 4);
        }
      }
      if (shelf && xs.length === 2) {   // travesaño diagonal de estantería (no repisa)
        line(xs[0], Math.min(floorY - 8, top + 70), xs[1], top + 10, colD, 0.55, 3.4);
        line(xs[1], Math.min(floorY - 8, top + 70), xs[0], top + 10, colD, 0.55, 3.4);
      }
    }
  }

  /* Marco+piso+apoyos cacheados por cuarto (identidad+geometría): un drawImage por cuadro
     en vez de decenas de rects/líneas; LRU de 6 lienzos 900×500. */
  const roomFrameCache = new Map();
  function drawRoomFrame(r, G, idn) {
    if (!idn) return;
    let plats = (G && G.world) ? roomPlatsCache.get(r) : null;
    if (G && G.world && !plats) {
      plats = G.world.platforms.filter((p) => p.region === r.id);
      roomPlatsCache.set(r, plats);
    }
    const key = r.identity + '|' + (r.schoolArt ? 'art|' : '') +
      (plats ? plats.map((p) => Math.round(p.x1 - r.x1) + ',' + Math.round(p.y - r.y1)).join(';') : '');
    const x0 = r.x1 - 70, y0 = r.y1 - 24, w = 900, h = 500;
    let cv = roomFrameCache.get(key);
    if (cv) { roomFrameCache.delete(key); roomFrameCache.set(key, cv); }
    else {
      try {
        cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const fc = cv.getContext('2d');
        fc.setTransform(1, 0, 0, 1, -x0, -y0);
        const main = ctx; ctx = fc;
        try { paintRoomFrame(r, G, idn); } finally { ctx = main; }
        roomFrameCache.set(key, fija(cv));
        while (roomFrameCache.size > 6) roomFrameCache.delete(roomFrameCache.keys().next().value);
      } catch (e) { cv = null; }
    }
    if (cv) ctx.drawImage(cv, x0, y0, w, h);
    else paintRoomFrame(r, G, idn);
  }

  /* Fondo+marco horneados en un solo lienzo por cuarto (identidad+geometría): un blit
     por cuadro en vez de dos; en software cada blit grande cuesta milisegundos. */
  const roomCombinedCache = new Map();
  function roomCombined(r, G, idn, spr, cover) {
    let plats = (G && G.world) ? roomPlatsCache.get(r) : null;
    if (G && G.world && !plats) {
      plats = G.world.platforms.filter((p) => p.region === r.id);
      roomPlatsCache.set(r, plats);
    }
    const key = r.identity + '|' + (plats ? plats.map((p) => Math.round(p.x1 - r.x1) + ',' + Math.round(p.y - r.y1)).join(';') : '');
    let cv = roomCombinedCache.get(key);
    if (cv) { roomCombinedCache.delete(key); roomCombinedCache.set(key, cv); return cv; }
    if (cover && !ready(cover)) return null;   // no hornear la gruta sin su cascada
    try {
      const w = r.x2 - r.x1, h = r.y2 - r.y1, sc = 768 / w;
      cv = document.createElement('canvas'); cv.width = 768; cv.height = Math.round(h * sc);
      const fc = cv.getContext('2d');
      fc.fillStyle = idn ? idn.deep : '#10161a'; fc.fillRect(0, 0, cv.width, cv.height);   // opaco: un solo blit sin mezcla alfa
      if (cover) {   // cascada horneada con el foco de cada gruta
        const s = Math.max(w / cover.naturalWidth, h / cover.naturalHeight);
        const dw = cover.naturalWidth * s, dh = cover.naturalHeight * s;
        const focusY = r.identity === 'parafalls_1' ? 0.3 : r.identity === 'parafalls_2' ? 0.55 : 0.78;
        fc.drawImage(cover, ((w - dw) / 2) * sc, ((h - dh) * focusY) * sc, dw * sc, dh * sc);
      }
      if (spr) fc.drawImage(spr, 0, 0, cv.width, cv.height);
      fc.setTransform(sc, 0, 0, sc, -sc * r.x1, -sc * r.y1);
      const main = ctx; ctx = fc;
      try { paintRoomFrame(r, G, idn); } finally { ctx = main; }
      roomCombinedCache.set(key, fija(cv));
      while (roomCombinedCache.size > 6) roomCombinedCache.delete(roomCombinedCache.keys().next().value);
      return cv;
    } catch (e) { return null; }
  }
  function drawRoomCombined(r, G, idn, spr, cover) {
    const cv = roomCombined(r, G, idn, spr, cover);
    if (cv) {
      fillRect(r.x1 - 60, r.y1 - 60, r.x2 - r.x1 + 120, r.y2 - r.y1 + 120, idn ? idn.deep : '#10161a');
      ctx.drawImage(cv, r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1);
      /* Losa bajo los pies fuera de la caja: dos rects por cuadro. */
      const wet = idn && /poza|arena|cauce/.test(idn.floor);
      fillRect(r.x1 - 60, r.y2, r.x2 - r.x1 + 120, 46, wet ? '#1e5a66' : '#4c545c');
      fillRect(r.x1 - 60, r.y2, r.x2 - r.x1 + 120, 4, wet ? '#bff0ff' : '#e8dcc4', 0.9);
      return true;
    }
    if (spr) ctx.drawImage(spr, r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1);
    drawRoomFrame(r, G, idn);
    return false;
  }

  function drawRoomBackground(r, V, T, G) {
    if (!inView(V, r.x1 - 60, r.y1 - 60, r.x2 + 60, r.y2 + 60)) return;
    if (r.secret) { drawSecretRoom(r, V, T); return; }
    const idn = roomIdentity(r.identity);
    if (r.schoolArt) {
      const im = image('assets/scenes/school_pro/room_' + r.schoolArt + '.webp');
      if (ready(im)) {
        fillRect(r.x1 - 60, r.y1 - 60, r.x2 - r.x1 + 120, r.y2 - r.y1 + 120, '#263039');
        ctx.drawImage(im, r.x1, r.y1, r.x2 - r.x1, r.y2 - r.y1);
        drawSchoolFurniture(r, V); drawRoomLight(r, T); drawRoomFrame(r, G, idn); return;
      }
    }
    if (r.identity && r.identity.startsWith('parafalls_')) {
      const im = image('assets/cinematica/llegadas/gruta_cascada.webp');
      const spr = roomSprite(r.identity);   // marco de roca/poza/niebla, sin fantasma de alcantarilla
      drawRoomCombined(r, G, idn, spr, im);
      return;
    }
    const hecho5 = !!idn && cuartoCompleto(r, G, idn), spr = !hecho5 && r.identity ? roomSprite(r.identity) : null;
    if (hecho5 || spr) {
      if (!hecho5) drawRoomCombined(r, G, idn, spr);
      if (r.identity === 'submarino_isla' || r.identity === 'submarino_bosque') {
        for (let k = 0; k < 12; k++) {   // burbujas que suben en la gruta/cámara marina
          const bx = r.x1 + ((k * 173) % 700) + 30, span = r.y2 - r.y1 - 50;
          const by = r.y2 - ((T * (20 + (k % 4) * 7) + k * 83) % span);
          if (by < V.y1 - 8 || by > V.y2 + 8) continue;
          ring(bx + Math.sin(T * 2 + k) * 3, by, 2 + (k % 3), 2 + (k % 3), '#c9f6ff', 0.5, 1);
        }
      }
      return;
    }
    drawFallbackBand({ theme: r.theme }, { x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2 }, 1);
  }

  /* Plataforma de cuarto con el material de su identidad y filo claro pisable. */
  function drawRoomPlatform(p, idn) {
    const x = p.x1, y = p.y, w = p.x2 - p.x1, h = p.kind === 'thin' ? 9 : 15;
    if (drawSkinned(pisoCuarto(idn), x, x + w, y, p.kind === 'thin' ? 14 : 20)) { fillRect(x + 2, y - 1, w - 4, 1.6, '#fff2d8', 0.6); return; }
    const plat = idn ? idn.plat : 'concreto', accent = idn ? idn.accent : '#9ce9b0';
    fillRect(x + 3, y + h, w, 5, '#000000', 0.3);
    if (plat === 'roca' || plat === 'tierra') {
      ctx.fillStyle = plat === 'roca' ? '#4c6058' : '#5c4a34'; ctx.beginPath();
      ctx.moveTo(x, y + 2); ctx.lineTo(x + w, y + 2); ctx.lineTo(x + w - 9, y + h + 5);
      ctx.lineTo(x + w * 0.55, y + h + 9); ctx.lineTo(x + 11, y + h + 5); ctx.closePath(); ctx.fill();
      fillRect(x, y, w, 4, plat === 'roca' ? '#a8c8b8' : '#7ab86a', 0.95);
    } else if (plat === 'madera' || plat === 'barro') {
      fillRR(x, y, w, h, 3, plat === 'madera' ? '#7a5639' : '#9a5a40');
      fillRect(x, y, w, 3.4, plat === 'madera' ? '#d8b078' : '#e0a078', 0.95);
      for (let tx = x + 24; tx < x + w - 6; tx += 27) line(tx, y + 2, tx, y + h - 1, '#3b2a1d', 0.5, 1.2);
    } else if (plat === 'metal' || plat === 'azulejo') {
      fillRR(x, y, w, h, 2.5, plat === 'metal' ? '#46525e' : '#2c4c54');
      fillRect(x, y, w, 3.4, accent, 0.9);
      for (let tx = x + 18; tx < x + w - 6; tx += 34) circle(tx, y + h - 4, 2, '#d8e4ec', 0.8);
      if (plat === 'azulejo') for (let tx = x + 32; tx < x + w - 4; tx += 32) line(tx, y + 3, tx, y + h - 1, '#16262c', 0.6, 1.4);
    } else {   // cantera / concreto
      fillRR(x, y, w, h, 3, plat === 'cantera' ? '#8a7454' : '#6a747c');
      fillRect(x, y, w, 3.6, '#f0e2c4', 0.95);
      for (let tx = x + 42; tx < x + w - 8; tx += 52) line(tx, y + 4, tx - 3, y + h - 1, '#3a3226', 0.5, 1.6);
    }
    fillRect(x, y - 1, w, 2.4, '#fff6e0', 0.92);   // filo que se pisa, legible en teléfono
  }

  /* ---------- Plataformas y sólidos ---------- */
  /* V50 · Plataformas con textura (assets/platforms, recortadas de plataformas_referencia.png).
     Se dibujan en 3 partes (tapa izquierda, centro repetido, tapa derecha) y la fila superior de la
     textura coincide con la línea de colisión: lo que ves es exactamente donde pisas. */
  const SKIN_DIR = 'assets/platforms/';
  const SKIN_H = { floor: 24, side: 20, stair: 11, moving: 17, crumble: 17, room: 22, plank: 13 };
  const pieles = new Map();   // plataformas de textura ya armadas, por medida
  let sombraPisoCv = null;
  function sombraPiso() {
    if (sombraPisoCv || typeof document === 'undefined') return sombraPisoCv;
    const c = document.createElement('canvas'); c.width = 128; c.height = 24;
    const x = c.getContext('2d'), im = x.createImageData(128, 24);
    for (let j = 0; j < 24; j++) for (let i = 0; i < 128; i++) {
      const u = Math.min(1, Math.min(i, 127 - i) / 10), v = 1 - j / 23;
      im.data[(j * 128 + i) * 4 + 3] = Math.round(255 * u * u * (3 - 2 * u) * v * v);
    }
    x.putImageData(im, 0, 0);
    return (sombraPisoCv = c);
  }
  function drawSkinned(skin, x1, x2, y, H, alpha = 1, yJit = 0) {
    const meta = NS.ART && NS.ART.SKINS[skin], im = image(SKIN_DIR + skin + '.png');
    if (!meta || !ready(im)) { faltaPiel = true; return false; }
    if (LIGERO && ctx.lzListo && MK === escala) {   // V116.4: las que se mueven, tiemblan o se caen: armadas una vez y puestas de una pieza
      const M = 4, W = Math.round((x2 - x1) * MK), k = skin + '|' + W + '|' + H + '|' + MK; let c = pieles.get(k);
      if (!c) {
        if (pieles.size > 160) pieles.clear();
        const main = ctx, alto = Math.ceil((H * 1.1 + 12) * MK) + 2 * M; c = LZ.fija(document.createElement('canvas')); c.width = W + Math.ceil(4 * MK) + 2 * M; c.height = alto;
        c.sube = meta[2] * H / meta[1] * MK + M; ctx = c.getContext('2d');
        try { ctx.setTransform(MK, 0, 0, MK, M, Math.round(c.sube)); drawSkinned(skin, 0, W / MK, 0, H); } finally { ctx = main; }
        pieles.set(k, c);
      }
      LZ.clava(ctx, c, x1 - M / MK, y + yJit - Math.round(c.sube) / MK, alpha);
      return true;
    }
    const sw = meta[0], sh = meta[1], top = meta[2], s = H / sh, w = x2 - x1, dy = y - top * s + yJit;
    /* V116.5 · Sombra suave bajo el piso, metida en su ancho y sin orilla. Era un rectángulo translúcido corrido 3 u: se asomaba a la derecha
       y por abajo, y en las escaleras parecía otro escalón. */
    const so = sombraPiso(); if (so) { ctx.globalAlpha = 0.34 * alpha; ctx.drawImage(so, x1 + 2, y + H * 0.45 + yJit, w - 4, H * 0.95); }
    ctx.globalAlpha = alpha;
    const cap = Math.min(18, Math.floor(sw * 0.2)), capW = cap * s;
    if (w <= capW * 2 + 6) { ctx.drawImage(im, 0, 0, sw, sh, x1, dy, w, sh * s); ctx.globalAlpha = 1; return true; }
    ctx.drawImage(im, 0, 0, cap, sh, x1, dy, capW, sh * s);
    ctx.drawImage(im, sw - cap, 0, cap, sh, x2 - capW, dy, capW, sh * s);
    const midSrc = sw - cap * 2, tileW = midSrc * s;
    for (let x = x1 + capW; x < x2 - capW - 0.5; x += tileW) {
      const ww = Math.min(tileW, x2 - capW - x);
      ctx.drawImage(im, cap, 0, midSrc * (ww / tileW), sh, x, dy, ww + 0.6, sh * s);
    }
    ctx.globalAlpha = 1;
    return true;
  }

  function drawStep(p, skin) {
    if (!drawSkinned(skin === 'scaffold' ? 'stone_slim' : skin, p.x1, p.x2, p.y, SKIN_H.stair)) {
      fillRR(p.x1, p.y, p.x2 - p.x1, 7, 2, '#5a4a52'); fillRect(p.x1, p.y, p.x2 - p.x1, 2, '#e7c18c');
    }
  }

  function drawCrumble(p, t) {
    const w = p.x2 - p.x1;
    if (p.gone) {
      // Hueco con contorno punteado: aquí reaparecerá la teja.
      const k = Math.min(1, (p.crT || 0) / NS.CONFIG.crumble.respawn);
      ctx.globalAlpha = 0.18 + 0.3 * k;
      hecho('hueco|' + w, p.x1, p.y, -1, -4, w + 1, 9, () => { ctx.strokeStyle = '#ffd3a8'; ctx.lineWidth = 1.2; ctx.setLineDash([4, 4]); ctx.strokeRect(0, -2, w, 9); ctx.setLineDash([]); });
      ctx.globalAlpha = 1;
      if (k > 0.82) drawSkinned('tiles_b', p.x1, p.x2, p.y, SKIN_H.crumble, (k - 0.82) / 0.18 * 0.8);
      return;
    }
    const shaking = p.crState === 'shake';
    const jit = shaking ? Math.sin(t * 70 + p.x1) * 1.6 : 0;
    if (p.look === 'tierra') {
      // V116 · Plataforma de tierra de la Barranca: terrón con raíces y pasto; al
      // temblar se agrieta más y suelta tierra (aviso justo antes de caer).
      hecho('terrón|' + w + shaking, p.x1 + jit, p.y, -1, -8, w + 1, 18, () => {
      fillRR(0, 0, w, 15, 6, '#6e4f30');
      fillRR(0, 8, w, 8, 5, '#54391f');
      fillRect(0, 0, w, 4, '#7fae56');
      for (let gx = 8; gx < w - 4; gx += 18) line(gx, 1, gx + 3, -6, '#8fce6a', 0.9, 2);
      for (let cx = 12; cx < w - 8; cx += 26) {
        line(cx, 3, cx + 6, 10, '#2e1c0e', shaking ? 0.98 : 0.7, shaking ? 2.2 : 1.5);
        line(cx + 6, 10, cx + 2, 15, '#2e1c0e', shaking ? 0.9 : 0.55, 1.3);
      }
      });
      if (shaking) for (let i = 0; i < 5; i++) circle(p.x1 + w * (0.12 + i * 0.19), p.y + 16 + ((t * 70 + i * 9) % 14), 1.9, '#a97c50', 0.9);
      return;
    }
    if (p.look === 'coral') {
      fillRR(p.x1 + jit, p.y, w, 12, 5, '#d1527f'); fillRect(p.x1 + jit + 3, p.y, w - 6, 3, '#ffb3c8');
      if (shaking) for (let i = 0; i < 3; i++) circle(p.x1 + w * (0.2 + i * 0.3), p.y + 14 + ((t * 60 + i * 7) % 10), 1.6, '#ffd3e0', 0.8);
      return;
    }
    if (!drawSkinned('tiles_b', p.x1 + jit, p.x2 + jit, p.y, SKIN_H.crumble, 1, shaking ? Math.abs(jit) * 0.5 : 0)) {
      fillRR(p.x1 + jit, p.y, w, 9, 2, '#b8613e'); fillRect(p.x1 + jit, p.y, w, 2, '#f0a77a');
    }
    // Grietas: avisan que esta teja no aguanta.
    hecho('grietas|' + w + shaking, p.x1 + jit, p.y, 0, -1, w, 14, () => {
    for (let cx = 10; cx < w - 6; cx += 22) {
      line(cx, 1, cx + 5, 7, '#3a1a10', shaking ? 0.95 : 0.65, 1.3);
      line(cx + 5, 7, cx + 2, 12, '#3a1a10', shaking ? 0.95 : 0.55, 1.1);
    }
    });
    if (shaking) for (let i = 0; i < 3; i++) circle(p.x1 + w * (0.2 + i * 0.3), p.y + 12 + ((t * 60 + i * 7) % 10), 1.4, '#c98a64', 0.8);
  }

  function drawBelt(p, t) {
    const w = p.x2 - p.x1, h = 11, dir = Math.sign(p.belt) || 1, x = 0, y = 0;
    const off = cuant(((t * p.belt) % 22 + 22) % 22, 1) % 22;   // V116.4: 22 posiciones ya hechas
    hecho('banda|' + w + '|' + dir + '|' + off, p.x1, p.y, -1, -1, w + 3, h + 11, () => {
    fillRR(x + 2, y + 3, w, h, 5, '#000000', 0.25);
    fillRR(x, y, w, h, 5, '#23272d');
    fillRect(x + 4, y + 1, w - 8, 2.4, '#ffcf3a', 0.85);
    // Galones que avanzan en la dirección de la banda.
    ctx.save(); ctx.beginPath(); ctx.rect(x + 6, y + 3, w - 12, h - 4); ctx.clip();
    for (let cx = x - 22 + off; cx < x + w + 22; cx += 22) {
      ctx.globalAlpha = 0.85; ctx.strokeStyle = '#9fb3c2'; ctx.lineWidth = 2; ctx.beginPath();
      ctx.moveTo(cx - dir * 4, y + 4); ctx.lineTo(cx + dir * 3, y + 7); ctx.lineTo(cx - dir * 4, y + 10); ctx.stroke();
    }
    ctx.restore(); ctx.globalAlpha = 1;
    for (const rx of [x + 6, x + w - 6]) { circle(rx, y + h / 2 + 1, 6, '#5d6873'); circle(rx, y + h / 2 + 1, 2.2, '#c8d0d4'); }
    fillRect(x + 8, y + h, 4, 10, '#3b434b'); fillRect(x + w - 12, y + h, 4, 10, '#3b434b');
    });
  }

  function drawUmbrella(p, t, G) {
    const cx = (p.x1 + p.x2) / 2, w = p.x2 - p.x1, r = w / 2;
    const since = G.world.t - (p.bounceT ?? -9), squash = since < 0.3 ? cuant(Math.sin(since / 0.3 * Math.PI) * 0.35, 0.05) : 0;
    /* V72 · Rebote con identidad por lugar (misma física): hoja en la barranca, nenúfar en el
       parque, toldo en mercado/centro, tendedero en azoteas, fuente en la plaza. La sombrilla
       arcoíris queda en Tlaquepaque (y donde no hay look). */
    const look = p.look;
    if (look && look !== 'sombrilla') {
      hecho('rebote|' + look + '|' + w + '|' + squash.toFixed(2), cx, p.y + 4, -r * 1.12 - 3, -r * 0.6 - 6, r * 1.12 + 3, r * 0.62 + 4, () => {
      ctx.scale(1 + squash * 0.3, 1 - squash * 0.8);
      if (look === 'hoja' || look === 'nenufar') {
        const leaf = look === 'hoja' ? '#4c8a4c' : '#3f9a6a', leafD = look === 'hoja' ? '#35663a' : '#2c7a52';
        ctx.fillStyle = leaf; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.34, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = leafD; ctx.beginPath(); ctx.ellipse(0, r * 0.10, r * 0.92, r * 0.24, 0, 0, Math.PI); ctx.fill();
        ctx.strokeStyle = '#d9f0c8'; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.8; ctx.beginPath();
        ctx.moveTo(-r * 0.9, 0); ctx.quadraticCurveTo(0, -r * 0.18, r * 0.9, 0); ctx.stroke(); ctx.globalAlpha = 1;
        if (look === 'nenufar') { circle(-r * 0.35, -r * 0.16, 5, '#f2a8c8'); circle(-r * 0.35, -r * 0.16, 2.2, '#ffe9a8'); }
        else line(0, r * 0.1, 0, r * 0.55, '#35663a', 0.9, 3);
      } else if (look === 'fuente') {
        ctx.fillStyle = '#7a8a96'; ctx.beginPath(); ctx.ellipse(0, r * 0.18, r, r * 0.30, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#5ac8e8'; ctx.beginPath(); ctx.ellipse(0, r * 0.10, r * 0.9, r * 0.24, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#bff0ff'; ctx.lineWidth = 2.2; ctx.globalAlpha = 0.9; ctx.beginPath();
        for (let i = -2; i <= 2; i++) { ctx.moveTo(0, -r * 0.55); ctx.quadraticCurveTo(i * r * 0.34, -r * 0.30, i * r * 0.42, r * 0.08); }
        ctx.stroke(); ctx.globalAlpha = 1;
        circle(0, -r * 0.55, 3.4, '#e8fbff');
      } else if (look === 'tendedero') {
        line(-r, -r * 0.42, r, -r * 0.42, '#e8e2d4', 0.9, 1.6);
        const cloth = ['#f2f0e8', '#a8c8e8', '#f2c8d8'];
        for (let i = 0; i < 3; i++) {
          const x0 = -r + i * (2 * r / 3) + 3, cw2 = 2 * r / 3 - 6;
          ctx.fillStyle = cloth[i]; ctx.beginPath();
          ctx.moveTo(x0, -r * 0.42); ctx.lineTo(x0 + cw2, -r * 0.42);
          ctx.quadraticCurveTo(x0 + cw2 / 2, r * 0.30, x0, r * 0.12); ctx.closePath(); ctx.fill();
        }
      } else {   // toldo / toldo_mercado / toldo_noche / paraguas
        const cols = look === 'toldo_mercado' ? ['#e08a72', '#f2e2c8'] : look === 'toldo_noche' ? ['#5a6aa8', '#e8e2f2'] : look === 'paraguas' ? ['#8a5aa8', '#c8a8e8'] : ['#c96a72', '#f2e2c8'];
        const n = 6;
        /* V116.5 · Un toldo de lona: antes eran triángulos parados que se leían como picos, y es justo donde conviene caer. */
        for (const d of [-1, 1]) {
          line(d * r * 0.86, 0, d * r * 0.86, r * 0.58, '#2a1c16', 1, 4.4); line(d * r * 0.86, 0, d * r * 0.86, r * 0.56, '#7a5638', 1, 2.4);
          line(d * r * 0.86, r * 0.36, d * r * 0.62, 6, '#2a1c16', 1, 3.2); line(d * r * 0.86, r * 0.36, d * r * 0.62, 6, '#8a6442', 1, 1.6);
        }
        const nl = Math.max(6, Math.round(2 * r / 13)), arriba = r * 0.84, yA = -11, yB = 5, yC = 14;
        const lona = () => { ctx.beginPath(); ctx.moveTo(-arriba, yA); ctx.quadraticCurveTo(0, yA + 4, arriba, yA); ctx.lineTo(r, yB);
          for (let i = nl; i > 0; i--) { const xa = -r + i * 2 * r / nl, xb = xa - 2 * r / nl; ctx.lineTo(xa, yB + 3); ctx.quadraticCurveTo((xa + xb) / 2, yC + 4, xb, yB + 3); }
          ctx.closePath(); };
        ctx.save(); lona(); ctx.clip();
        for (let i = 0; i < nl; i++) {
          const u0 = i / nl * 2 - 1, u1 = (i + 1) / nl * 2 - 1;
          ctx.fillStyle = cols[i % 2]; ctx.beginPath(); ctx.moveTo(u0 * arriba, yA - 2); ctx.lineTo(u1 * arriba + 0.4, yA - 2); ctx.lineTo(u1 * r + 0.4, yB); ctx.lineTo(u1 * r + 0.4, yC + 4); ctx.lineTo(u0 * r, yC + 4); ctx.lineTo(u0 * r, yB); ctx.closePath(); ctx.fill();
        }
        const luz = ctx.createLinearGradient(0, yA, 0, yC + 2);
        luz.addColorStop(0, 'rgba(255,248,220,0.5)'); luz.addColorStop(0.35, 'rgba(255,240,210,0.08)'); luz.addColorStop(0.62, 'rgba(30,12,30,0.12)'); luz.addColorStop(0.66, 'rgba(30,12,30,0.36)'); luz.addColorStop(1, 'rgba(30,12,30,0.16)');
        ctx.fillStyle = luz; ctx.fillRect(-r - 2, yA - 3, 2 * r + 4, yC - yA + 9); ctx.restore();
        lona(); ctx.lineJoin = 'round'; ctx.strokeStyle = '#2a1c22'; ctx.lineWidth = 1.7; ctx.stroke();
      }
      });
      picoRebote(cx, p.y - r - 12, 0.45 + 0.35 * Math.sin(t * 6 + p.x1));
      return;
    }
    const colors = ['#e8453c', '#f6c344', '#3fb5a3', '#e86aa6', '#5a7be0', '#f08a3c'];
    const base = (Math.floor(p.x1 / 7) % colors.length + colors.length) % colors.length;   // V116.4: al oeste del cero salía negativo y los gajos quedaban negros
    hecho('sombrilla|' + base + '|' + w + '|' + squash.toFixed(2), cx, p.y + 6, -r * 1.1 - 3, -r - 8, r * 1.1 + 3, 30, () => {
    line(0, -6, 0, 28, '#3b2a20', 1, 2.4);
    ctx.scale(1 + squash * 0.25, 1 - squash);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const a0 = Math.PI + (i / n) * Math.PI, a1 = Math.PI + ((i + 1) / n) * Math.PI;
      ctx.fillStyle = colors[(base + i) % colors.length]; ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, a0, a1); ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 0.25; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(0, 0, r, 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
    for (let i = 0; i <= n; i++) { const a = Math.PI + (i / n) * Math.PI; line(0, 0, Math.cos(a) * r, Math.sin(a) * r, '#ffffff', 0.35, 0.8); }
    circle(0, -r - 2, 2.6, '#3b2a20');
    });
    picoRebote(cx, p.y - r - 12, 0.45 + 0.35 * Math.sin(t * 6 + p.x1));
  }

  /* V58.1 · Hongo gigante pintado en el arte: no se redibuja; solo brilla suave (se ve que rebota) y, al rebotar,
     lanza un destello y esporas. */
  function drawPaintedBounce(p, G) {
    const t = G.world.t, cx = (p.x1 + p.x2) / 2, w = p.x2 - p.x1, since = t - (p.bounceT ?? -9);
    ellipse(cx, p.y + 3, w * 0.5, 7, '#9ff8ff', 0.1 + 0.06 * Math.sin(t * 3 + p.x1));
    if (since < 0.45) {
      const k = since / 0.45;
      ring(cx, p.y + 2, w * (0.45 + k * 0.35), 7 + k * 10, '#d8fbff', 0.55 * (1 - k), 2.5);
      for (let i = 0; i < 6; i++) circle(cx + (i - 2.5) * w * 0.14, p.y - k * (26 + (i % 3) * 14), 2.2, '#e8d7ff', 0.7 * (1 - k));
    }
  }

  /** Una plataforma con todo lo suyo (ménsulas, piel, tablones, lona…). */
  function pintaPlataforma(p, sc, G, V, T) {
    if(G.world.schoolMission && p.hidden && p.scene===2 && p.y>G.world.street.y1-390 && p.region==='main'){if(!drawSkinned('concrete',p.x1,p.x2,p.y,20))fillRect(p.x1,p.y,p.x2-p.x1,15,'#817b73');return;}
    if (p.shore) {
      if (!drawSkinned('plank', p.x1, p.x2, p.y, 11)) fillRect(p.x1,p.y,p.w,9,'#957147');
      for (let x = p.x1 + 28; x < p.x2; x += 76) {
        fillRect(x, p.y + 9, 7, 32, '#735438'); line(x+3,p.y+30,x+24,p.y+9,'#856a46',.95,4);
      }
      return;
    }
    if (p.hidden && sc && sc.theme === 'guadalajara' && !sc.missingArt) {
      for (const br of p.brackets || []) {
        if (br.x < V.x1 - 25 || br.x > V.x2) continue;
        fillRect(br.x, p.y + 7, 6, br.low - p.y - 7, '#795f52', .94);
        fillRect(br.x, p.y + 7, 2, br.low - p.y - 7, '#d7b48a', .9);
        line(br.x + 4, Math.min(br.low - 2,p.y + 29), br.x + 24, p.y + 7,'#8c715b',.94,3);
      }
      const tile = sc.id === 'portales' ? 'stone_slim' : 'tiles_a';
      if (!drawSkinned(tile, p.x1, p.x2, p.y, p.kind === 'stair' ? 6 : 10)) fillRect(p.x1,p.y,p.w,7,'#ad7757');
      return;
    }
    /* V76: repisas pintadas de la estación orbital con filo claro pisable (como V72/V73). */
    if (p.secret && p.roomIdentity === 'estacion' && p.painted) {
      fillRect(p.x1, p.y - 1.5, p.x2 - p.x1, 3.4, '#d8fbff', 0.95);
      fillRect(p.x1, p.y + 2, p.x2 - p.x1, 2, '#5ec8d8', 0.55);
      line(p.x1 + 6, p.y + 4, p.x1 + 16, p.y + 17, '#9ef7ff', 0.6, 2.4);
      line(p.x2 - 6, p.y + 4, p.x2 - 16, p.y + 17, '#9ef7ff', 0.6, 2.4);
      return;
    }
    if (p.hidden && !(sc && sc.missingArt)) return; // cornisa pintada en el propio fondo
    const x = p.x1, y = p.y, w = p.x2 - p.x1, h = p.h || 12;
    if(p.schoolFurniture&&schoolMaterial(p.schoolFurniture==='archivo'?'wood_shelf':p.schoolFurniture==='laboratorio'?'lab_top':'locker_top',x,y,w,p.drop?9:15)){if(p.drop){line(x+3,y+2,x+w-3,y+2,'#f0d8a0',.6,1);}return;}
    /* V76: plataforma de cuarto con el material de su identidad (fuera tablón de madera en la Luna). */
    if (p.roomIdentity && !p.secret) { drawRoomPlatform(p, roomIdentity(p.roomIdentity)); return; }
    if (p.kind === 'bounce') { if (p.artPainted) drawPaintedBounce(p, G); else if (p.umbrella) drawUmbrella(p, T, G); else drawAwning(p, T); return; }
    if (p.kind === 'pigeon') { if (p.look) drawLookPlatform(p, T, G); else drawPigeon(p, T); return; }
    if (p.kind === 'crumble') { drawCrumble(p, T); return; }
    if (p.kind === 'belt') { drawBelt(p, T); return; }
    if (p.look === 'losa') { drawLosa(p, T); return; }   // V58.7: losas a flor de agua del santuario secreto
    if (p.kind === 'thin' && p.look === 'puente-cuerda') {
      // V116 · Puente de cuerdas de la Barranca: tablones colgando de dos cuerdas con
      // catenaria, postes en los extremos y balanceo suave (la colisión no se mueve).
      const sway = cuant(Math.sin(T * 1.3 + p.x1 * 0.01) * 2.2, 0.35);
      const sag = Math.min(26, w * 0.10);
      hecho('puente|' + w + '|' + sway.toFixed(2), x, y, -3, -40, w + 3, 40, () => {
      const x = 0, y = 0;
      for (const px of [x + 4, x + w - 4]) {
        fillRect(px - 3, y - 34, 6, 40, '#5c4028');
        fillRect(px - 5, y - 38, 10, 6, '#7a5639');
      }
      ctx.save(); ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 3;
      for (const dy of [-30, 2]) {
        ctx.beginPath(); ctx.moveTo(x + 4, y + dy);
        ctx.quadraticCurveTo(x + w / 2, y + dy + sag + sway, x + w - 4, y + dy); ctx.stroke();
      }
      ctx.restore();
      const nT = Math.max(4, Math.floor(w / 26));
      for (let i = 0; i < nT; i++) {
        const t = (i + 0.5) / nT, u = 1 - t;
        const px = u * u * (x + 4) + 2 * u * t * (x + w / 2) + t * t * (x + w - 4);
        const py = u * u * y + 2 * u * t * (y + sag + sway) + t * t * y;
        fillRR(px - 11, py, 22, 6, 2, i % 2 ? '#8a6238' : '#9a7040');
        line(px, py - 26 + (sag * 0.4) * Math.sin(t * Math.PI), px, py, '#c9a86a', 0.85, 2);
      }
      });
      return;
    }
    if (p.kind === 'thin') {
      // V51: tablón con la misma textura de madera que el resto del arte (tablas de wood_table) + ménsulas.
      line(x + 8, y + 6, x + 18, y + 22, '#3b2a1d', 0.9, 3);
      line(x + w - 8, y + 6, x + w - 18, y + 22, '#3b2a1d', 0.9, 3);
      if (drawSkinned('plank', x, x + w, y, SKIN_H.plank)) return;
      fillRR(x, y, w, h, 3, '#7a5639');
      fillRect(x, y, w, 3, '#c49a6c');
      for (let tx = x + 22; tx < x + w - 6; tx += 26) line(tx, y + 2, tx, y + h - 1, '#3b2a1d', 0.5, 1);
      return;
    }
    const room = p.region !== 'main';
    const skin = room ? (p.theme === 'alcantarilla' ? 'stone_moss' : 'concrete') : (p.skin || (sc && sc.skin) || (p.theme === 'escuela' ? 'concrete' : 'stone_rocks'));
    if (p.kind === 'stair') { drawStep(p, skin); return; }
    if (p.kind === 'moving' && p.look) { drawLookPlatform(p, T, G); drawMoverTelegraph(p, T, G); return; }
    if (p.kind === 'moving') {
      if (drawSkinned('hazard', x, x + w, y, SKIN_H.moving)) { line(x + 7, y + SKIN_H.moving + 1, x + w - 7, y + SKIN_H.moving + 1, '#9fffe8', 0.45, 1); drawMoverTelegraph(p, T, G); return; }
    } else if (drawSkinned(skin, x, x + w, y, room ? SKIN_H.room : p.sector ? SKIN_H.side : SKIN_H.floor)) return;
    // Respaldo si la textura aún no carga.
    const school = p.theme === 'escuela' || p.theme === 'sotano';
    const moving = p.kind === 'moving';
    const base = school ? (moving ? '#416d70' : '#466078') : (moving ? '#8d5639' : '#584652');
    const topc = school ? (moving ? '#9ce9b0' : '#d5e5cb') : (moving ? '#ffd38a' : '#e7c18c');
    fillRR(x + 3, y + h * 0.55, w, h * 0.9, 5, '#03080d', 0.42);
    fillRR(x, y, w, h, Math.min(5, h * 0.25), base);
    fillRR(x, y, w, Math.max(3, h * 0.24), 3, topc);
  }
  /* V116.4 · Una plataforma quieta es siempre el mismo dibujo: sombra, piel en tres o más pedazos, ménsulas, filo claro y
     brillo (hasta veinte trazos). Con el lienzo del procesador se guarda entera la primera vez que asoma y de ahí en
     adelante sale de un golpe. Las que se mueven, rebotan, se rompen o llevan algo animado se siguen dibujando aparte. */
  const TODO = { x1: -1e9, x2: 1e9, y1: -1e9, y2: 1e9 }, VIVAS = new Set(['bounce', 'pigeon', 'crumble', 'belt', 'moving']);
  let faltaPiel = false;
  const selladas = new Set();
  function plataformaSellada(p, sc, G) {
    if (debug || VIVAS.has(p.kind) || p.look || p.secret || p.roomIdentity || p.schoolFurniture) return false;
    if (p.hidden && !p.shore && !(sc && (sc.missingArt || sc.theme === 'guadalajara' || (G.world.schoolMission && p.scene === 2 && p.y > G.world.street.y1 - 390 && p.region === 'main')))) return false;
    let e = p.lzSello;
    if (!e || e.k !== MK || e.x1 !== p.x1 || e.x2 !== p.x2 || e.y !== p.y || e.falta !== !!(sc && sc.missingArt) || e.ad !== ropt.adornos) {
      let bajo = p.y + 48; for (const b of p.brackets || []) bajo = Math.max(bajo, b.low + 3);
      const X = Math.floor(MK * (p.x1 - 8)), Y = Math.floor(MK * (p.y - 16)), w = Math.ceil(MK * (p.x2 + 28)) - X, h = Math.ceil(MK * bajo) - Y;
      if (w > 4000 || h > 1600 || w * h > 3e6) return false;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const main = ctx, x = c.getContext('2d'); ctx = x; faltaPiel = false;
      try { x.setTransform(MK, 0, 0, MK, -X, -Y); pintaPlataforma(p, sc, G, TODO, 0); if (conFilo(p, G)) pintaFilo(p); if (conBrillo(p, G)) pintaBrillo(p, finishPalette(G), TODO); } finally { ctx = main; }
      if (faltaPiel) return false;   // la textura aún no llega: directo, y se guarda cuando esté
      const im = x.getImageData(0, 0, w, h).data; let a = 0, b = h - 1;   // solo los renglones con dibujo
      const vacio = (j) => { for (let i = j * w * 4 + 3, f = i + w * 4; i < f; i += 4) if (im[i]) return false; return true; };
      while (a < h && vacio(a)) a++; while (b > a && vacio(b)) b--;
      let r = null;
      if (a < h) { r = document.createElement('canvas'); r.width = w; r.height = b - a + 1; LZ.dibuja.call(r.getContext('2d'), c, 0, a, w, b - a + 1, 0, 0, w, b - a + 1); }
      e = p.lzSello = { k: MK, falta: !!(sc && sc.missingArt), ad: ropt.adornos, x1: p.x1, x2: p.x2, y: p.y, c: r, X, Y: Y + a, w, h: b - a + 1, visto: 0 }; selladas.add(p);
    }
    e.visto = frameNumber;
    if (e.c) LZ.dibuja.call(ctx, e.c, e.X / MK, e.Y / MK, e.w / MK, e.h / MK);
    return true;
  }
  /** Suelta las plataformas que llevan rato sin salir en pantalla. */
  function limpiaSelladas() { limpiaHechos(900); for (const p of selladas) if (!p.lzSello || p.lzSello.visto < frameNumber - 900) { p.lzSello = null; selladas.delete(p); } }
  const hecha = (p) => !!p.lzSello && p.lzSello.visto === frameNumber;   // en este cuadro ya salió con su filo y su brillo
  function conFilo(p, G) {
    // V73: filo también en cornisas pintadas y en andén-refugio/pasarela del Metro;
    // nunca sobre la vía (ahí el filo prometería piso seguro donde pasa el tren).
    return !G.room && ['guadalajara', 'metro_l3', 'huentitan'].includes(G.missionId) && !((p.metro && !['anden', 'ledge', 'catwalk'].includes(p.metro)) || p.region !== 'main' || p.kind === 'bounce' || p.kind === 'pigeon');
  }
  function pintaFilo(p) { fillRect(p.x1, p.y - 1, p.x2 - p.x1, ropt.adornos ? 3 : 2, '#fff2d8', ropt.adornos ? 0.92 : 0.5); }   // V116.2: brillo fino, no raya blanca
  /* V116.4 · Las ciudades tienen 2,003 plataformas y cada cuadro se recorrían completas cinco veces. Ahora se apartan una
     vez las que están a la vista (con margen) y todos los pases usan esa lista. */
  let vistas = [], vistasDe = -1, vistasW = null, vistasX = 0, vistasY = 0;
  function aLaVista(W, V) {
    if (vistasDe === frameNumber && vistasW === W && vistasX === V.x1 && vistasY === V.y1) return vistas;
    vistasDe = frameNumber; vistasW = W; vistasX = V.x1; vistasY = V.y1; vistas = [];
    const L = W.platforms, enOrden = W.platformsSorted, x1 = V.x1 - 80, x2 = V.x2 + 80, y1 = V.y1 - 80, y2 = V.y2 + 120;
    for (let i = desdeAltura(W, y1); i < L.length; i++) {
      const p = L[i]; if (enOrden && p.sortY > y2 + 40) break;
      if (p.y >= y1 && p.y <= y2 && p.x2 >= x1 && p.x1 <= x2) vistas.push(p);
    }
    return vistas;
  }
  /** Las plataformas vienen ordenadas por altura (buildWorld) y ninguna se aparta más de 40 u de la suya: la primera que puede quedar en `y` o más abajo. */
  function desdeAltura(W, y) {
    const L = W.platforms; let a = 0, b = W.platformsSorted ? L.length : 0;
    while (a < b) { const m = (a + b) >> 1; if (L[m].sortY < y - 40) a = m + 1; else b = m; }
    return a;
  }
  /** Premios que pueden estar a la vista: se toman de las franjas de altura que ya lleva el juego (game.js, pickupBands), con
      3 franjas de más porque el imán y Morita los sacan de la suya, y los que Morita viene trayendo. */
  let premiosV = [], premiosDe = -1, premiosW = null, premiosY = 0;
  function premiosCerca(W, V) {
    const B = W._pk;
    if (!B || W._pkN !== W.pickups.length) return W.pickups;
    if (premiosDe === frameNumber && premiosW === W && premiosY === V.y1) return premiosV;
    premiosDe = frameNumber; premiosW = W; premiosY = V.y1; premiosV = [];
    for (let b = Math.floor((V.y1 - 30) / 200) - 3, f = Math.floor((V.y2 + 30) / 200) + 3; b <= f; b++) { const l = B.get(b); if (l) for (const p of l) if (!p.got) premiosV.push(p); }
    if (W._chasing) for (const p of W._chasing) if (!p.got && premiosV.indexOf(p) < 0) premiosV.push(p);
    return premiosV;
  }
  function drawPlatforms(G, V) {
    const T = G.world.t, A_LA_VISTA = aLaVista(G.world, V);
    // V66 · Guadalajara: cuerpos de anclaje bajo cada plataforma (primera pasada, antes de las superficies).
    if (ropt.adornos && ['guadalajara', 'huentitan', 'metro_l3'].includes(G.missionId) && !G.room && NS.GdlScene) NS.GdlScene.drawPlatformBodies(ctx, G, V, qScale);   // V116.2: solo con «Adornos dibujados»
    for (const p of A_LA_VISTA) {
      if (p.y < V.y1 - 30 || p.y > V.y2 + 30 || p.x2 < V.x1 || p.x1 > V.x2) continue;
      const sc = p.scene >= 0 ? G.world.scenes[p.scene] : null;
      if (debug && (p.painted || p.hidden)) { line(p.x1, p.y, p.x2, p.y, p.drop ? '#ff44ed' : '#45ff9a', 0.95, 2); if (p.hidden) continue; }
      if (p.metro) continue;   // V64.2: vías, vía muerta, pasarela, andenes y techos de tren los dibuja drawMetro
      if (LIGERO && ctx.lzListo && plataformaSellada(p, sc, G)) continue;
      pintaPlataforma(p, sc, G, V, T);
    }
    /* V72 · Filo claro pisable de 3 px en Guadalajara: con el cuerpo a alfa 0,45, la línea que
       se pisa se lee de un vistazo en teléfono, también de noche. */
    if (['guadalajara', 'metro_l3', 'huentitan'].includes(G.missionId) && !G.room) {
      for (const p of A_LA_VISTA) {
        if (p.y < V.y1 - 10 || p.y > V.y2 + 10 || p.x2 < V.x1 || p.x1 > V.x2 || hecha(p) || !conFilo(p, G)) continue;
        pintaFilo(p);
      }
    }
    /* V84 · Filo claro pisable en la Escuela (como V72 en Guadalajara): las cornisas estan
       pintadas en la lamina oscurecida por la noche y sin filo la repisa se perdia contra
       la fachada. Solido = piso firme; segmentado verde = tablon que se atraviesa con BAJAR.
       Nunca sobre rebote/tirolesa ni en cuartos (ahi el mueble ya marca el apoyo). */
    if (G.world.schoolMission && !G.room) {
      for (const p of A_LA_VISTA) {
        if (p.region !== 'main' || !p.hidden || p.kind === 'bounce' || p.kind === 'pigeon' || p.kind === 'moving') continue;
        if (p.y < V.y1 - 10 || p.y > V.y2 + 10 || p.x2 < V.x1 || p.x1 > V.x2) continue;
        /* V116.2 · La raya clara de 3 px iba de lado a lado del patio ya pintado, como renglón de cuaderno. Ahora es un
           brillo fino que solo se enciende cerca de Sofía (donde hace falta saber qué se pisa) y se desvanece a los lados. */
        if (ropt.adornos) {
          if (p.drop) { for (let x = p.x1; x < p.x2 - 8; x += 26) fillRect(x, p.y - 1, Math.min(16, p.x2 - x), 3, '#bfe8d8', 0.85); }
          else fillRect(p.x1, p.y - 1, p.x2 - p.x1, 3, '#ffe9c4', 0.88);
        } else walkGlow(p, G.P);
      }
    }
  }

  /* V116.2 · Brillo de apoyo: tramo del borde que se pisa, centrado en Sofía. Mide 300 u a cada lado y se apaga con la
     distancia vertical (0 a 260 u). El segmentado verde sigue marcando el tablón que se atraviesa con BAJAR.
     V116.3 · En piso firme es un resplandor suave (sin orilla) en vez de una raya de 2 px, que cruzaba las jardineras
     pintadas como un hilo. Un solo drawImage por piso. */
  const WALK_R = 300, WALK_DY = 260;
  let walkCv = null;
  function walkSprite() {
    if (walkCv || typeof document === 'undefined') return walkCv;
    const c = document.createElement('canvas'); c.width = 128; c.height = 16;
    const x = c.getContext('2d'), im = x.createImageData(128, 16);
    for (let j = 0; j < 16; j++) for (let i = 0; i < 128; i++) {
      const u = 1 - Math.abs((i + 0.5) / 64 - 1), w = (j + 0.5 - 7) / 3.4, k = (j * 128 + i) * 4;
      im.data[k] = 255; im.data[k + 1] = 233; im.data[k + 2] = 196; im.data[k + 3] = Math.round(255 * Math.pow(u, 1.3) * Math.exp(-w * w));
    }
    x.putImageData(im, 0, 0);
    return (walkCv = fija(c));
  }
  function walkGlow(p, P) {
    if (!P) return;
    const dy = Math.abs(p.y - (P.y + (P.h || 54) / 2));
    if (dy > WALK_DY || P.x < p.x1 - WALK_R || P.x > p.x2 + WALK_R) return;
    const a = 0.62 * (1 - dy / WALK_DY), x1 = Math.max(p.x1, P.x - WALK_R), x2 = Math.min(p.x2, P.x + WALK_R);
    if (x2 - x1 < 2) return;
    if (!p.drop) {
      const im = walkSprite(), k = 128 / (WALK_R * 2);
      if (!im) return;
      const a0 = ctx.globalAlpha; ctx.globalAlpha = a0 * a * 0.62;
      ctx.drawImage(im, (x1 - P.x + WALK_R) * k, 0, (x2 - x1) * k, 16, x1, p.y - 5, x2 - x1, 11);
      ctx.globalAlpha = a0; return;
    }
    for (let x = p.x1 + Math.floor((x1 - p.x1) / 26) * 26; x < x2; x += 26) {
      const e = 1 - Math.abs(x + 8 - P.x) / WALK_R;
      if (e > 0.02) fillRect(x, p.y - 1, Math.min(16, p.x2 - x), 2, '#bfe8d8', a * e * 0.8);
    }
  }

  /* V70 · Telégrafo de fase de plataforma móvil: flecha en el sentido del viaje y ritmo de puntos
     según la fase (sin tocar geometría). Espera máxima = medio periodo = π/speed. */
  function drawMoverTelegraph(p, T, G) {
    const phase = (G && G.world ? G.world.t : T) * (p.speed || 1) + (p.phase || 0);
    const dir = Math.cos(phase) >= 0 ? 1 : -1;
    const cx = (p.x1 + p.x2) / 2, cy = p.y - 12;
    const a = cuant(0.55 + 0.35 * Math.abs(Math.cos(phase)), 0.05);
    hecho('rumbo|' + dir + a.toFixed(2), cx, cy, -16, -7, 16, 7, () => {
    line(-dir * 14, 0, dir * 14, 0, '#9fffe8', a, 2.5);
    line(dir * 14, 0, dir * 6, -5, '#9fffe8', a, 2.5);
    line(dir * 14, 0, dir * 6, 5, '#9fffe8', a, 2.5);
    });
    const frac = ((phase / (Math.PI * 2)) % 1 + 1) % 1, nk = 1 + Math.floor(frac * 4);
    hecho('ritmo|' + nk, cx, p.y + (p.h || 11) + 8, -21, -3, 21, 3, () => { for (let k = 0; k < 4; k++) circle(-18 + k * 12, 0, 2.2, '#9fffe8', k < nk ? 0.85 : 0.25); });
  }

  function drawParafallsWorkshop(G, V, T) {
    const B = G.run && G.run.parafallsBuild;
    if (G.missionId !== 'parafalls' || !B) return;
    const region = G.room ? G.room.id : 'main';
    for (const m of B.materials) {
      if (m.got || m.region !== region || (m.requiresBuilt && !B.built.has(m.requiresBuilt))) continue;
      if (m.x < V.x1 - 30 || m.x > V.x2 + 30 || m.y < V.y1 - 30 || m.y > V.y2 + 30) continue;
      const bob = Math.sin(T * 3.2 + m.x * 0.03) * 3;
      circle(m.x, m.y + bob, 18, '#60ffc2', 0.12);
      ring(m.x, m.y + bob, 10, 9, '#a8ffdb', 0.7, 1.5);
      fillRR(m.x - 8, m.y - 7 + bob, 16, 14, 3, '#2d9468');
      fillRect(m.x - 6, m.y - 7 + bob, 12, 3, '#b8ffdc');
      line(m.x, m.y - 4 + bob, m.x, m.y + 6 + bob, '#14553e', 0.8, 1.5);
    }
    for (const s of B.sites) {
      if (s.region !== region || s.x < V.x1 - 45 || s.x > V.x2 + 45 || s.y < V.y1 - 60 || s.y > V.y2 + 30) continue;
      if (B.built.has(s.id)) {
        if (s.type === 'passage') {
          const x1 = s.room.x1 + 390, x2 = s.room.x1 + 540, y = s.room.y1 + 272;
          for (const x of [x1, x2 - 8]) {
            fillRR(x, y - 36, 8, 38, 2, '#72523a');
            fillRect(x + 1, y - 36, 3, 34, '#b58b58', 0.8);
          }
          fillRR(x1 - 3, y - 42, x2 - x1 + 6, 8, 3, '#8b6947');
          fillRect(x1 + 7, y - 40, x2 - x1 - 14, 2, '#b8ffd9', 0.75);
          const x3 = s.room.x1 + 530, y3 = s.room.y1 + 332;
          fillRR(x3, y3 - 27, 7, 29, 2, '#72523a');
          fillRR(x3 + 144, y3 - 27, 7, 29, 2, '#72523a');
          fillRect(x3 + 5, y3 - 29, 141, 5, '#8b6947');
        }
        continue;
      }
      const pulse = 0.55 + 0.25 * Math.sin(T * 4 + s.scene);
      const sx = s.x + 38, sy = s.y;
      circle(sx, sy - 18, 25, '#58edb4', 0.11);
      ring(sx, sy - 19, 17, 13, '#9dffd6', pulse, 2);
      fillRR(sx - 12, sy - 39, 24, 20, 3, '#275d50');
      fillRect(sx - 9, sy - 36, 18, 5, '#c5ffe1');
      fillRect(sx - 7, sy - 28, 14, 5, '#79eeb8');
      for (let k = 0; k < 3; k++) fillRect(sx - 9 + k * 8, sy - 10, 6, 5, k % 2 ? '#8effc8' : '#d2ff8b');
    }
  }

  /* V60.8 · Dinámicas Roblox Obby de Parafalls: bloques fase, balizas Blox, aros del cielo,
     resortes Blox y cajas de suministros con paracaídas. */
  function drawParafallsDynamics(G, V, T) {
    const RX = G.run && G.run.parafallsRoblox;
    if (G.missionId !== 'parafalls' || !RX || G.room) return;

    // 1. Bloques Fase Obby (plataformas neón temporizadas con tacos tipo bloque).
    for (const pb of RX.phaseBlocks) {
      if (pb.x2 < V.x1 - 20 || pb.x1 > V.x2 + 20 || pb.y < V.y1 - 25 || pb.y > V.y2 + 25) continue;
      const w = pb.x2 - pb.x1;
      if (pb.phaseState === 'gone') {
        ctx.save();
        ctx.strokeStyle = 'rgba(110,242,255,0.45)'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 5]);
        ctx.strokeRect(pb.x1, pb.y, w, 12);
        ctx.restore();
        continue;
      }
      // Bloques fase con contorno oscuro para destacar sobre cascadas claras y roca verde.
      const blink = pb.phaseState === 'warn' ? (0.45 + 0.55 * Math.abs(Math.sin(T * 18))) : 1;
      const bodyCol = pb.phaseState === 'warn' ? '#ff9648' : '#1fa3c9';
      const topCol = pb.phaseState === 'warn' ? '#ffe08a' : '#8ef7ff';
      fillRR(pb.x1 - 1, pb.y - 1, w + 2, 15, 4, '#0c1c2e', 0.72 * blink);
      fillRR(pb.x1, pb.y, w, 13, 3, bodyCol, 0.94 * blink);
      fillRect(pb.x1 + 2, pb.y + 1, w - 4, 3, topCol, 0.92 * blink);
      // Tacos superiores estilo bloque Roblox.
      for (let sx = pb.x1 + 8; sx < pb.x2 - 12; sx += 18) {
        fillRR(sx - 1, pb.y - 4, 12, 5, 2, '#0c1c2e', 0.65 * blink);
        fillRR(sx, pb.y - 3, 10, 4, 1.5, topCol, 0.9 * blink);
      }
    }

    // 2. Resortes Blox (Jump Pads Obby con bobina luminosa).
    for (const pd of RX.pads) {
      if (pd.x < V.x1 - 40 || pd.x > V.x2 + 40 || pd.y < V.y1 - 40 || pd.y > V.y2 + 40) continue;
      const ext = pd.springT * 12;
      const hw = pd.w * 0.5;
      // Base metálica fija en la repisa.
      fillRR(pd.x - hw, pd.y - 5, pd.w, 7, 2, '#152230');
      // Bobina en zigzag animada.
      const topY = pd.y - 13 - ext;
      line(pd.x - hw + 8, pd.y - 5, pd.x + hw - 8, (pd.y - 5 + topY) * 0.5, '#c7ff6b', 0.95, 2.4);
      line(pd.x + hw - 8, (pd.y - 5 + topY) * 0.5, pd.x - hw + 8, topY + 2, '#c7ff6b', 0.95, 2.4);
      // Tapa neón superior con flecha hacia arriba.
      circle(pd.x, topY, 22, '#85ff5c', 0.16 + 0.08 * Math.sin(T * 5 + pd.x));
      fillRR(pd.x - hw - 3, topY - 5, pd.w + 6, 10, 4, '#0c1e16', 0.8);
      fillRR(pd.x - hw - 2, topY - 4, pd.w + 4, 8, 3, '#33b84c');
      fillRect(pd.x - hw + 2, topY - 4, pd.w - 4, 2.6, '#d9ff7a');
      tri(pd.x - 8, topY - 7, pd.x + 8, topY - 7, pd.x, topY - 18 - ext * 0.3, '#0c1e16', 0.72);
      tri(pd.x - 7, topY - 8, pd.x + 7, topY - 8, pd.x, topY - 17 - ext * 0.3, '#d9ff7a', 0.92);
    }

    // 3. Balizas Blox del Portal (pedestal cúbico + cubo rotatorio + rayo vertical al activarse).
    for (const b of RX.beacons) {
      if (b.x < V.x1 - 60 || b.x > V.x2 + 60 || b.y < V.y1 - 240 || b.y > V.y2 + 60) continue;
      const bob = Math.sin(T * 3.6 + b.phase) * 3.5;
      if (b.lit) {
        // Rayo vertical hacia el cielo cuando está encendida.
        const g = ctx.createLinearGradient(0, b.y - 260, 0, b.y - 16);
        g.addColorStop(0, 'rgba(118,255,198,0)');
        g.addColorStop(1, 'rgba(118,255,198,0.42)');
        ctx.fillStyle = g;
        ctx.fillRect(b.x - 13, b.y - 260, 26, 244);
        line(b.x, b.y - 24, b.x, b.y - 250, '#e8fff2', 0.65, 2.4);
      }
      // Pedestal cúbico.
      fillRR(b.x - 17, b.y - 15, 34, 15, 4, '#0c1724', 0.85);
      fillRR(b.x - 16, b.y - 14, 32, 14, 3, '#1e3046');
      fillRect(b.x - 14, b.y - 14, 28, 3, b.lit ? '#85ffba' : '#65dfff');
      // Cubo núcleo flotante.
      const cy = b.y - 30 + bob;
      circle(b.x, cy, b.lit ? 24 : 18, b.lit ? '#75ffbd' : '#58e3ff', b.lit ? 0.26 : 0.18);
      ctx.save();
      ctx.translate(b.x, cy);
      ctx.rotate(T * (b.lit ? 2.8 : 1.3) + b.phase);
      fillRR(-10, -10, 20, 20, 3.5, '#0c1926', 0.8);
      fillRR(-9, -9, 18, 18, 3, b.lit ? '#42e096' : '#1b88ba');
      fillRR(-5, -5, 10, 10, 2, b.lit ? '#eaffc4' : '#aef7ff');
      ctx.restore();
      if (!b.lit) {
        ring(b.x, cy, 18 + Math.sin(T * 5 + b.phase) * 3, 18 + Math.sin(T * 5 + b.phase) * 3, '#7ef5ff', 0.65, 1.8);
        fillRR(b.x - 28, b.y - 61, 56, 13, 6, 'rgba(9,20,34,0.78)');
        text('◈ BALIZA', b.x, b.y - 54.5, 8.2, '#aef7ff', 'center', 900);
      }
    }

    // 4. Aros del Cielo (Obby Sky Rings holográficos).
    for (const r of RX.rings) {
      if (r.x < V.x1 - 50 || r.x > V.x2 + 50 || r.y < V.y1 - 50 || r.y > V.y2 + 50) continue;
      if (r.got) {
        if (r.gotT < 1) {
          const rad = r.r + r.gotT * 36;
          ring(r.x, r.y, rad, rad * 0.72, '#ffe875', (1 - r.gotT) * 0.85, 3);
        }
        continue;
      }
      const bob = Math.sin(T * 3.2 + r.phase) * 4;
      const rx = r.r * (0.86 + 0.14 * Math.cos(T * 2.6 + r.phase));
      const ry = r.r * 0.72;
      circle(r.x, r.y + bob, r.r * 1.15, '#68ecff', 0.13);
      ring(r.x, r.y + bob, rx, ry, '#102032', 0.62, 7.2);
      ring(r.x, r.y + bob, rx, ry, '#ffe066', 0.94, 4.2);
      ring(r.x, r.y + bob, rx * 0.82, ry * 0.82, '#7ef6ff', 0.9, 2.1);
      // Destello estelar en el centro del aro.
      const sp = 5 + Math.sin(T * 6 + r.phase) * 2;
      line(r.x - sp, r.y + bob, r.x + sp, r.y + bob, '#ffffff', 0.9, 1.7);
      line(r.x, r.y + bob - sp, r.x, r.y + bob + sp, '#ffffff', 0.9, 1.7);
    }

    // 5. Cajas de Suministros en Paracaídas (Airdrops Roblox).
    for (const ad of RX.airdrops) {
      if (ad.state === 'broken') continue;
      if (ad.x < V.x1 - 60 || ad.x > V.x2 + 60 || ad.y < V.y1 - 95 || ad.y > V.y2 + 40) continue;
      const bx = ad.x, by = ad.y;
      // Cúpula del paracaídas mientras desciende.
      if (ad.state === 'falling' || ad.state === 'waiting') {
        const canopyY = by - 64;
        line(bx - 13, by - 32, bx - 22, canopyY + 6, '#eef7ff', 0.85, 1.4);
        line(bx + 13, by - 32, bx + 22, canopyY + 6, '#eef7ff', 0.85, 1.4);
        line(bx, by - 32, bx, canopyY + 4, '#eef7ff', 0.65, 1.1);
        ctx.save();
        ctx.beginPath(); ctx.arc(bx, canopyY + 8, 24, Math.PI, 0); ctx.closePath();
        ctx.fillStyle = '#e84158'; ctx.fill();
        ctx.beginPath(); ctx.arc(bx, canopyY + 8, 24, Math.PI * 1.28, Math.PI * 1.72); ctx.lineTo(bx, canopyY + 8); ctx.closePath();
        ctx.fillStyle = '#fff5d6'; ctx.fill();
        ctx.strokeStyle = '#182436'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(bx, canopyY + 8, 24, Math.PI, 0); ctx.stroke();
        ctx.restore();
      }
      // Caja cúbica Roblox con cintas doradas y brillo.
      circle(bx, by - 18, 25, '#ffbe55', 0.18 + 0.08 * Math.sin(T * 5 + ad.sway));
      fillRR(bx - 17, by - 35, 34, 34, 5, '#1b1410', 0.78);
      fillRR(bx - 16, by - 34, 32, 32, 4, '#b8682b');
      fillRect(bx - 14, by - 32, 28, 28, '#d98338');
      fillRect(bx - 16, by - 21, 32, 6, '#ffdc6b');
      fillRect(bx - 3, by - 34, 6, 32, '#ffdc6b');
      const icon = ad.reward === 'shield' ? '◈' : ad.reward === 'heart' ? '♥' : '⚒';
      text(icon, bx, by - 18, 11, '#1a2330', 'center', 900);
      if (ad.state === 'landed') {
        fillRR(bx - 34, by - 51, 68, 13, 6, 'rgba(18,14,10,0.8)');
        text('PATEA / SALTA', bx, by - 44.5, 7.6, '#ffe694', 'center', 900);
      }
    }

    // 6. Estrellas Obby de Velocidad
    if (RX.stars) {
      for (const st of RX.stars) {
        if (st.got || st.x < V.x1 - 40 || st.x > V.x2 + 40 || st.y < V.y1 - 40 || st.y > V.y2 + 40) continue;
        const bob = Math.sin(T * 4.2 + st.phase) * 4;
        const sx = st.x, sy = st.y + bob;
        circle(sx, sy, 20, '#fde047', 0.2 + 0.08 * Math.sin(T * 6 + st.phase));
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(T * 1.9 + st.phase);
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const rad = i % 2 === 0 ? 14 : 6.2;
          const ang = -Math.PI / 2 + (i * Math.PI) / 5;
          if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
          else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        }
        ctx.closePath();
        ctx.strokeStyle = '#1b1408'; ctx.lineWidth = 3.2; ctx.stroke();
        ctx.fillStyle = '#fde047'; ctx.fill();
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
    if (G.P && G.P.obbyStarT > 0) {
      const r = 27 + Math.sin(T * 14) * 3.5;
      ring(G.P.x, G.P.y, r, r, '#fde047', 0.78, 2.4);
      ring(G.P.x, G.P.y, r + 6, r + 6, '#38bdf8', 0.45, 1.5);
    }
  }

  /* V60.8 · HUD compacto de Parafalls Roblox Obby en pantalla (balizas, aros, cajas, Hyper Blox y aviso de paracaídas). */
  function drawParafallsHud(G, T) {
    const RX = G.run && G.run.parafallsRoblox;
    const PRX = NS.ParafallsRoblox;
    if (G.missionId !== 'parafalls' || !RX || !PRX || G.state !== 'playing' || G.room) return;
    const W = cw / dpr, H = ch / dpr;
    if (W < 340) return;
    const sc = PRX.sceneCounts(RX, G.tramo);
    const mult = PRX.multOf(RX);
    const hyper = RX.hyperT > 0;
    const compact = W < 740;
    const caja = topBox(W, compact, compact ? Math.min(W - 28, 260) : 318), bw = caja.bw;
    const bh = compact ? 42 : 46;
    const bx = caja.bx;
    const by = caja.by;   // V64.2: en vertical, debajo de las tarjetas del HUD
    const bannerEl = typeof document !== 'undefined' && document.getElementById ? document.getElementById('banner') : null;
    const bannerOn = typeof document !== 'undefined' && ((document.body && document.body.classList && document.body.classList.contains('bannerOn')) || !!(bannerEl && !bannerEl.hidden));

    ctx.save();
    placa(bx, bw, by);
    if (!bannerOn) {
      // Panel principal Obby + barra de energía Hyper Blox (cede el espacio superior mientras el letrero de tramo está visible).
      fillRR(bx, by, bw, bh, 11, hyper ? 'rgba(42,26,8,0.88)' : 'rgba(11,22,38,0.84)');
      ctx.strokeStyle = hyper ? '#ffe36e' : 'rgba(110,242,255,0.56)';
      ctx.lineWidth = hyper ? 2 : 1.3;
      rr(bx, by, bw, bh, 11); ctx.stroke();

      const rowY = by + (compact ? 14 : 16);
      const summary = '◈ ' + sc.beaconsLit + '/' + sc.beaconsTotal + '   ◎ ' + sc.ringsGot + '/' + sc.ringsTotal + '   ▣ ' + sc.dropsOpen + '/' + sc.dropsTotal + (mult > 1 ? '   ×' + mult : '');
      renglonPlaca(RX, summary, bx + bw / 2, rowY, bw - 20, compact ? 10 : 11.5, hyper ? '#fff2a8' : '#e6fbff');

      // Barra HYPER BLOX con contraste adaptable al relleno.
      const gx = bx + 12, gy = by + (compact ? 25 : 28), gw = bw - 24, gh = 9;
      fillRR(gx, gy, gw, gh, 4.5, 'rgba(255,255,255,0.16)');
      const frac = Math.max(0, Math.min(1, RX.energy / PRX.TUNE.hyperMax));
      if (frac > 0.01) {
        fillRR(gx, gy, Math.max(6, gw * frac), gh, 4.5, hyper ? '#ffe052' : '#52ebff');
      }
      const lbl = hyper ? '★ HYPER BLOX ×2 ★' : 'HYPER BLOX';
      const darkLabel = hyper || frac > 0.68;
      if (!darkLabel) {
        ctx.font = '900 7.6px system-ui,-apple-system,Segoe UI,sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(7,15,26,0.92)';
        ctx.strokeText(lbl, bx + bw / 2, gy + 5);
      }
      text(lbl, bx + bw / 2, gy + 5, 7.6, darkLabel ? '#111d2c' : '#eefbff', 'center', 900);

    }

    // Indicación breve de paracaídas la primera vez que Sofía cae en Parafalls.
    if (RX.glideHintT > 0.25 && RX.glideTime < 0.35 && !G.P.parachute) {
      const tw = Math.min(W - 32, 310), ty = H - 36;
      ctx.globalAlpha = Math.min(0.92, RX.glideHintT);
      fillRR(W / 2 - tw / 2, ty - 13, tw, 24, 8, 'rgba(10,20,34,0.86)');
      text('☂ MANTÉN SALTAR AL CAER · PARACAÍDAS', W / 2, ty, 10, '#9ef7ff', 'center', 900);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  const _espCache = { beamActive: null, beamIdle: null, beamCtx: null };
  function espBeamGrad(active, y0, y1) {
    // Draw beam relative to pedestal top (0..-h) using translate or cheap solid/cached gradient
    if (_espCache.beamCtx !== ctx) {
      _espCache.beamCtx = ctx;
      const gA = ctx.createLinearGradient(0, 0, 0, -83);
      gA.addColorStop(0, 'rgba(78,247,184,0.34)');
      gA.addColorStop(1, 'rgba(78,247,184,0)');
      _espCache.beamActive = gA;
      const gI = ctx.createLinearGradient(0, 0, 0, -35);
      gI.addColorStop(0, 'rgba(78,247,184,0.28)');
      gI.addColorStop(1, 'rgba(78,247,184,0)');
      _espCache.beamIdle = gI;
    }
    return active ? _espCache.beamActive : _espCache.beamIdle;
  }

  /* V60.10 · Dinámicas espaciales de Luna Hueca: Células Solares, Aros Gravitacionales, Pozos Gravedad Cero, Antenas, Drones y Meteoritos. */
  function drawEspacialDynamics(G, V, T) {
    const E = G.run && G.run.espacialOrbital;
    if (G.missionId !== 'espacial' || !E || G.room) return;
    const yMin = V.y1 - 140, yMax = V.y2 + 140;

    // 0) Pozos de Gravedad Cero (Zero-G Gravity Wells)
    if (E.gravWells) {
      for (let i = 0; i < E.gravWells.length; i++) {
        const w = E.gravWells[i];
        if (w.y < yMin - 60 || w.y > yMax + 60) continue;
        const ready = w.cd <= 0;
        const spin = T * 1.4 + w.phase;
        ctx.save();
        ctx.translate(w.x, w.y);
        circle(0, 0, w.r, ready ? '#38e8ff' : '#64748b', ready ? 0.11 : 0.05);
        ctx.rotate(spin);
        ctx.strokeStyle = ready ? 'rgba(90,235,255,0.45)' : 'rgba(148,163,184,0.25)';
        ctx.lineWidth = 2;
        ctx.setLineDash([10, 8]);
        ctx.beginPath(); ctx.ellipse(0, 0, w.r * 0.86, w.r * 0.56, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.rotate(-spin * 2);
        ctx.strokeStyle = ready ? 'rgba(192,132,255,0.42)' : 'rgba(148,163,184,0.2)';
        ctx.beginPath(); ctx.ellipse(0, 0, w.r * 0.56, w.r * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }

    // 1) Aros de Impulso Gravitacional
    for (const r of E.boostRings) {
      if (r.y < yMin || r.y > yMax) continue;
      const pulse = Math.sin(T * 5 + r.phase) * 3;
      const used = r.used;
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.strokeStyle = 'rgba(7,12,26,0.75)';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.ellipse(0, 0, r.r + pulse, r.r * 0.58 + pulse * 0.5, Math.sin(T * 1.4 + r.phase) * 0.16, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = used ? '#9ef7c7' : '#4cecff';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(0, 0, r.r + pulse, r.r * 0.58 + pulse * 0.5, Math.sin(T * 1.4 + r.phase) * 0.16, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = used ? '#ffffff' : '#c084ff';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(0, 0, r.r * 0.72, r.r * 0.38, Math.sin(T * 1.4 + r.phase) * 0.16, 0, Math.PI * 2); ctx.stroke();
      // Flecha ascendente de impulso
      ctx.fillStyle = used ? 'rgba(158,247,199,0.55)' : 'rgba(92,240,255,0.88)';
      ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(8, 3); ctx.lineTo(-8, 3); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    // 2) Células Solares en pedestales holográficos
    for (const c of E.cells) {
      if (c.y < yMin || c.y > yMax) continue;
      const bob = Math.sin(T * 4 + c.pulse) * 4;
      // Base del pedestal
      fillRR(c.x - 16, c.y - 7, 32, 7, 2.5, '#1e2c48');
      ctx.strokeStyle = c.collected ? '#4ef7b8' : '#56e6ff';
      ctx.lineWidth = 1.5;
      rr(c.x - 16, c.y - 7, 32, 7, 2.5); ctx.stroke();
      if (!c.collected) {
        // Haz vertical suave (cacheado)
        ctx.save();
        ctx.translate(c.x, c.y - 7);
        ctx.fillStyle = espBeamGrad(true);
        ctx.fillRect(-11, -83, 22, 83);
        ctx.restore();
        // Núcleo cristalino
        ctx.save();
        ctx.translate(c.x, c.y - 28 + bob);
        ctx.strokeStyle = '#091322';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(12, 0); ctx.lineTo(0, 15); ctx.lineTo(-12, 0); ctx.closePath(); ctx.stroke();
        ctx.fillStyle = '#4ef7b8';
        ctx.beginPath(); ctx.moveTo(0, -15); ctx.lineTo(12, 0); ctx.lineTo(0, 15); ctx.lineTo(-12, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#eafff8';
        ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 0); ctx.lineTo(0, 8); ctx.lineTo(-6, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
        ring(c.x, c.y - 28 + bob, 18 + Math.sin(T * 6) * 2, 18 + Math.sin(T * 6) * 2, '#4ef7b8', 0.45, 1.4);
      } else {
        // Pedestal energizado (haz verde tenue cacheado)
        ctx.save();
        ctx.translate(c.x, c.y - 7);
        ctx.fillStyle = espBeamGrad(false);
        ctx.fillRect(-6, -35, 12, 35);
        ctx.restore();
      }
    }

    // 3) Antenas Satelitales
    for (const s of E.satellites) {
      if (s.y < yMin || s.y > yMax) continue;
      const col = s.active ? '#b78bff' : '#6ae0ff';
      // Mástil y base
      fillRR(s.x - 14, s.y - 6, 28, 6, 2, '#222b44');
      line(s.x, s.y - 6, s.x, s.y - 42, '#cfd8f0', 0.95, 3.2);
      // Parábola del radar
      ctx.save();
      ctx.translate(s.x, s.y - 44);
      ctx.rotate(Math.sin(T * 2 + s.pulse) * 0.25);
      ctx.strokeStyle = '#091124'; ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(0, 0, 13, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(0, 0, 13, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
      ctx.fillStyle = s.active ? '#ffd84d' : '#ff6b8b';
      ctx.beginPath(); ctx.arc(0, -4, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // Ondas de transmisión
      const wave = (T * 1.6 + s.pulse) % 1;
      ring(s.x, s.y - 48, 8 + wave * 28, 8 + wave * 28, col, (1 - wave) * (s.active ? 0.65 : 0.35), 1.6);
    }

    // 4) Meteoritos Estelares (aviso luminoso + bola ígnea desviable)
    for (const m of E.meteors) {
      if (m.warnT > 0) {
        const blink = 0.4 + 0.45 * Math.abs(Math.sin(T * 14));
        ctx.save();
        ctx.setLineDash([7, 6]);
        line(m.startX, m.startY, m.targetX, m.targetY, '#ffae42', blink, 2.2);
        ctx.restore();
        ring(m.targetX, m.targetY, 16 + m.warnT * 10, 16 + m.warnT * 10, '#ff6842', blink, 2);
      } else {
        // Estela
        const tx = m.x - m.vx * 0.11, ty = m.y - m.vy * 0.11;
        line(tx, ty, m.x, m.y, m.parried ? '#56f2ff' : '#ff8c38', 0.85, 11);
        line(tx, ty, m.x, m.y, '#fff5c2', 0.9, 5);
        // Núcleo rocoso luminoso
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.fillStyle = '#0c1020';
        ctx.beginPath(); ctx.arc(0, 0, m.r + 2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = m.parried ? '#4cecff' : '#ff6a33';
        ctx.beginPath(); ctx.arc(0, 0, m.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff0a8';
        ctx.beginPath(); ctx.arc(-3, -3, m.r * 0.48, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    // 4b) Ondas de choque de desvío de meteorito
    if (E.shockwaves && E.shockwaves.length) {
      for (let i = 0; i < E.shockwaves.length; i++) {
        const sw = E.shockwaves[i];
        const p = sw.t / sw.life, rad = sw.r * (0.2 + 0.8 * p);
        ring(sw.x, sw.y, rad, rad, sw.color || '#56f2ff', (1 - p) * 0.78, 3.2 * (1 - p * 0.6));
      }
    }

    // 5) Plataformas de Impulso Lunar (Zero-G Jump Pads)
    if (E.lunarPads) {
      for (const lp of E.lunarPads) {
        if (lp.y < yMin || lp.y > yMax) continue;
        const active = lp.cd <= 0;
        const pulse = Math.sin(T * 5 + lp.pulse) * 2.5;
        ctx.save();
        ctx.translate(lp.x, lp.y);
        circle(0, -10, 26 + pulse, active ? '#56e6ff' : '#64748b', active ? 0.22 : 0.08);
        fillRR(-22, -7, 44, 8, 3, '#0b1428');
        ctx.fillStyle = active ? '#56e6ff' : '#475569';
        ctx.beginPath(); ctx.moveTo(-18, -6); ctx.lineTo(-10, -13); ctx.lineTo(10, -13); ctx.lineTo(18, -6); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = active ? '#c084ff' : '#334155'; ctx.lineWidth = 1.8; ctx.stroke();
        if (active) {
          tri(-7, -17 - pulse * 0.5, 7, -17 - pulse * 0.5, 0, -28 - pulse * 0.5, '#aef7ff', 0.9);
        }
        ctx.restore();
      }
    }

    // 6) Drones Orbitales de Defensa y disparos de plasma
    if (E.zapLines && E.zapLines.length) {
      for (let i = 0; i < E.zapLines.length; i++) {
        const z = E.zapLines[i], a = 1 - z.t / z.life;
        line(z.x1, z.y1, z.x2, z.y2, '#56f2ff', a * 0.9, 4.5);
        line(z.x1, z.y1, z.x2, z.y2, '#ffffff', a, 1.8);
      }
    }
    if (E.droneCount > 0 && G.P) {
      for (let di = 0; di < E.droneCount; di++) {
        const ang = (E.dronePhase || T * 3) + (di * Math.PI * 2) / E.droneCount;
        const dx = G.P.x + Math.cos(ang) * 34;
        const dy = G.P.y - 8 + Math.sin(ang * 1.15) * 18;
        circle(dx, dy, 10, E.supernovaT > 0 ? '#ffd84d' : '#56e6ff', 0.26);
        circle(dx, dy, 5, E.supernovaT > 0 ? '#ffd84d' : '#4cecff', 0.95);
        circle(dx, dy, 2.3, '#ffffff', 0.95);
      }
    }

    // Pulsos de aura Supernova en Sofía
    if (E.supernovaT > 0 && G.P) {
      const wave = (T * 2.4) % 1;
      ring(G.P.x, G.P.y, 24 + wave * 34, 24 + wave * 34, '#ffd84d', (1 - wave) * 0.72, 2.5);
      ring(G.P.x, G.P.y, 20, 20, '#c06bff', 0.65, 2.0);
    }
  }

  /* V60.10 · HUD compacto Orbital de El Espacio (Jetpack, Células, Aros, Meteoritos, Drones y barra Supernova). */
  function drawEspacialHud(G, T) {
    const E = G.run && G.run.espacialOrbital;
    if (G.missionId !== 'espacial' || !E || G.state !== 'playing' || G.room) return;
    const W = cw / dpr, H = ch / dpr;
    if (W < 340) return;
    const superOn = E.supernovaT > 0;
    const compact = W < 740;
    const caja = topBox(W, compact, compact ? Math.min(W - 28, 272) : 352), bw = caja.bw;
    const bh = compact ? 52 : 56;
    const bx = caja.bx;
    const by = caja.by;   // V64.2: en vertical, debajo de las tarjetas del HUD
    const bannerEl = typeof document !== 'undefined' && document.getElementById ? document.getElementById('banner') : null;
    const bannerOn = typeof document !== 'undefined' && ((document.body && document.body.classList && document.body.classList.contains('bannerOn')) || !!(bannerEl && !bannerEl.hidden));

    ctx.save();
    placa(bx, bw, by);
    if (!bannerOn) {
      fillRR(bx, by, bw, bh, 11, superOn ? 'rgba(42,18,52,0.9)' : 'rgba(10,16,36,0.86)');
      ctx.strokeStyle = superOn ? '#ffd84d' : 'rgba(92,232,255,0.58)';
      ctx.lineWidth = superOn ? 2 : 1.3;
      rr(bx, by, bw, bh, 11); ctx.stroke();

      const rowY = by + (compact ? 14 : 15);
      const summary = '⚡ ' + E.cellsGot + '/' + E.cells.length + '   ◎ ' + E.ringsHit + '/' + E.boostRings.length + '   📡 ' + E.satsActive + '/' + E.satellites.length + (E.meteorsParried ? '   ☄ ' + E.meteorsParried : '') + (E.droneCount ? '   ✦' + E.droneCount : '') + (E.streak > 1 ? '   ×' + E.streak : '');
      text(summary, bx + bw / 2, rowY, compact ? 9.6 : 11, superOn ? '#fff2a8' : '#e6fbff', 'center', 900);

      // Dos barras en paralelo: JETPACK (izq) + SUPERNOVA (der)
      const pad = 12, gap = 8, gy = by + (compact ? 27 : 30), gh = 11;
      const halfW = Math.floor((bw - pad * 2 - gap) / 2);

      // Barra JETPACK
      const fx = bx + pad;
      fillRR(fx, gy, halfW, gh, 5, 'rgba(255,255,255,0.14)');
      const fFrac = Math.max(0, Math.min(1, E.fuel / (E.fuelMax || 100)));
      if (fFrac > 0.01) fillRR(fx, gy, Math.max(6, halfW * fFrac), gh, 5, superOn ? '#ffd84d' : E.jetpackOn ? '#6ef7ff' : '#32c8ff');
      const fLbl = superOn ? '🚀 JETPACK ∞' : '🚀 JETPACK';
      const fDark = superOn || fFrac > 0.65;
      if (!fDark) {
        ctx.font = '900 7.5px system-ui,-apple-system,Segoe UI,sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 2.4; ctx.strokeStyle = 'rgba(7,12,26,0.92)';
        ctx.strokeText(fLbl, fx + halfW / 2, gy + 5.8);
      }
      text(fLbl, fx + halfW / 2, gy + 5.8, 7.5, fDark ? '#0e1828' : '#eefbff', 'center', 900);

      // Barra SUPERNOVA
      const sx = fx + halfW + gap;
      fillRR(sx, gy, halfW, gh, 5, 'rgba(255,255,255,0.14)');
      const sFrac = superOn ? Math.max(0, Math.min(1, E.supernovaT / 9)) : Math.max(0, Math.min(1, E.supernova / (E.supernovaMax || 100)));
      if (sFrac > 0.01) fillRR(sx, gy, Math.max(6, halfW * sFrac), gh, 5, superOn ? '#ffd84d' : '#c06bff');
      const sLbl = superOn ? '★ SUPERNOVA ×2 ★' : 'SUPERNOVA';
      const sDark = superOn || sFrac > 0.68;
      if (!sDark) {
        ctx.font = '900 7.5px system-ui,-apple-system,Segoe UI,sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 2.4; ctx.strokeStyle = 'rgba(7,12,26,0.92)';
        ctx.strokeText(sLbl, sx + halfW / 2, gy + 5.8);
      }
      text(sLbl, sx + halfW / 2, gy + 5.8, 7.5, sDark ? '#1a0c26' : '#f5ecff', 'center', 900);

      // Aviso flotante orbital
      if (E.bannerMsg && E.bannerT > 0) {
        const a = Math.min(1, E.bannerT / 0.45);
        const cy = by + bh + (bajito() ? 13 : 22);
        ctx.globalAlpha = a;
        ctx.font = '900 ' + (compact ? 11.5 : 13.5) + 'px system-ui,-apple-system,Segoe UI,sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(8,14,24,0.88)';
        ctx.strokeText(E.bannerMsg, W / 2, cy);
        ctx.fillStyle = E.bannerColor || '#56e6ff';
        ctx.fillText(E.bannerMsg, W / 2, cy);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }

  /* V60.11 · Posada Escolar Interactiva (Misión 1 · La Escuela): papel picado, aviones de papel,
     casilleros, timbres, colchonetas, piñatas mexicanas de 7 picos, pelotas y confeti. */
  function drawEscuelaPosada(G, V, T) {
    const S = G.run && G.run.escuelaPosada;
    if (G.missionId !== 'escuela' || !S || G.room) return;
    const yMin = V.y1 - 180, yMax = V.y2 + 180;

    // 1) Guirnaldas de Papel Picado de la Posada (mecidas con el viento)
    const paperCols = ['#ff3d7f', '#22d3ee', '#ffd84d', '#22c55e', '#fb923c', '#a855f7'];
    for (const g of S.garlands) {
      if (g.y + g.sag < yMin || g.y - 40 > yMax) continue;
      const span = g.x2 - g.x1;
      const steps = 14;
      ctx.save();
      // Cuerda catenaria
      ctx.strokeStyle = 'rgba(30,22,18,0.65)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = g.x1 + span * u;
        const sway = Math.sin(T * 2.1 + g.seed + u * 4) * 3.5;
        const y = g.y + Math.sin(u * Math.PI) * g.sag + sway;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      // Banderines troquelados (V116.4: cada color e inclinación, un dibujo hecho)
      abreLote();
      for (let i = 1; i < steps; i++) {
        const u = i / steps;
        const x = g.x1 + span * u;
        const sway = Math.sin(T * 2.1 + g.seed + u * 4) * 3.5;
        const y = g.y + Math.sin(u * Math.PI) * g.sag + sway;
        const tilt = cuant(Math.sin(T * 3.2 + g.seed + i * 0.9) * 0.14, 0.035);
        const col = paperCols[(g.seed + i) % paperCols.length];
        hecho('picado|' + col + '|' + tilt.toFixed(3), x, y, -17, -5, 17, 25, () => {
        ctx.rotate(tilt);
        ctx.fillStyle = col;
        ctx.strokeStyle = 'rgba(18,14,22,0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-12, 0); ctx.lineTo(12, 0); ctx.lineTo(11, 20);
        ctx.lineTo(6, 16); ctx.lineTo(0, 21); ctx.lineTo(-6, 16); ctx.lineTo(-11, 20);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        // Calado central (rombo de papel picado)
        ctx.fillStyle = 'rgba(255,255,255,0.62)';
        ctx.beginPath();
        ctx.moveTo(0, 5); ctx.lineTo(4, 10); ctx.lineTo(0, 15); ctx.lineTo(-4, 10);
        ctx.closePath(); ctx.fill();
        });
      }
      cierraLote();
      ctx.restore();
    }

    // 2) Aviones de papel planeando por los pasillos
    for (const pl of S.planes) {
      if (pl.y < yMin || pl.y > yMax) continue;
      const giro = cuant(Math.cos(T * 1.9 + pl.phase) * 0.12, 0.03);
      hecho('avion|' + pl.dir + '|' + giro.toFixed(3), pl.x, pl.y, -49, -17, 49, 17, () => {
      ctx.scale(pl.dir, 1);
      ctx.rotate(giro);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.setLineDash([4, 5]);
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(-12, 2); ctx.lineTo(-44, 6); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-11, -7); ctx.lineTo(-7, 1); ctx.lineTo(-11, 7); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-7, 1); ctx.lineTo(-9, 5); ctx.closePath(); ctx.fill();
      });
    }

    // 3) Casilleros Escolares
    for (const loc of S.lockers) {
      if (loc.y < yMin || loc.y > yMax) continue;
      const x = -18, y = -54, w = 36, h = 54, abre = loc.opened ? cuant(loc.openAnim, 0.125) : -1;
      hecho('casillero|' + loc.color + '|' + abre, loc.x, loc.y, -25, -58, 45, 9, () => {
      ellipse(0, 3, 22, 4, '#0a0f14', 0.35);   // V67: sombra y patas, deja de ser un rectángulo plano
      fillRect(x + 3, y + h - 2, 5, 5, '#1c2733'); fillRect(x + w - 8, y + h - 2, 5, 5, '#1c2733');
      // Cuerpo metálico con contorno oscuro
      fillRR(x - 2, y - 2, w + 4, h + 2, 4, '#0f172a');
      fillRR(x, y, w, h, 3, loc.opened ? '#1e293b' : loc.color);
      if (loc.opened) {
        // Interior con repisa y cuadernos de colores
        fillRect(x + 3, y + 26, w - 6, 3, '#64748b');
        fillRect(x + 5, y + 14, 7, 12, '#ff5983');
        fillRect(x + 13, y + 16, 6, 10, '#ffd84d');
        fillRect(x + 20, y + 13, 8, 13, '#38bdf8');
        // Puerta abierta hacia un lado
        const dw = Math.max(8, 22 * abre);
        fillRR(x + w - 2, y + 2, dw, h - 4, 2, loc.color);
        ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 1.6;
        rr(x + w - 2, y + 2, dw, h - 4, 2); ctx.stroke();
      } else {
        // Rejillas de ventilación, manija y etiqueta
        for (let r = 0; r < 3; r++) fillRect(x + 8, y + 7 + r * 4, w - 16, 2, 'rgba(15,23,42,0.55)');
        fillRR(x + 11, y + 22, 14, 7, 1.5, '#f8fafc');
        fillRR(x + w - 9, y + 28, 4, 9, 1.5, '#e2e8f0');
        // Brillo lateral
        fillRect(x + 3, y + 3, 3, h - 6, 'rgba(255,255,255,0.22)');
      }
      });
    }

    // 4) Colchonetas de Educación Física
    for (const mat of S.mats) {
      if (mat.y < yMin || mat.y > yMax) continue;
      const sq = cuant(mat.squish, 0.1) * 5;
      const mw = mat.w, mh = 15 - sq;
      const mx = -mw / 2, my = -mh;
      hecho('colchoneta|' + mw + '|' + sq.toFixed(1), mat.x, mat.y, mx - 3, -32, -mx + 3, 5, () => {
      fillRR(mx - 2, my - 2, mw + 4, mh + 3, 6, '#0f172a');
      fillRR(mx, my, mw, mh, 5, '#1d4ed8');
      fillRect(mx + 4, my + mh * 0.45, mw - 8, 3.5, '#facc15');
      // Flechita de salto
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath(); ctx.moveTo(0, my - 8); ctx.lineTo(6, my - 2); ctx.lineTo(-6, my - 2); ctx.closePath(); ctx.fill();
      });
    }

    // 5) Timbres Escolares
    for (const bell of S.bells) {
      if (bell.y < yMin || bell.y > yMax) continue;
      const vib = cuant(bell.ringT > 0 ? Math.sin(T * 65) * 2.6 : 0, 0.65);
      ctx.save();
      hecho('timbre|' + !!bell.rung + '|' + vib.toFixed(2), bell.x, bell.y, -18, -16, 18, 18, () => {
      // Placa de pared
      fillRR(-14, -14, 28, 28, 5, '#1e293b');
      // Campana roja clásica
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(vib, 0, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = bell.rung ? '#f59e0b' : '#ef4444';
      ctx.beginPath(); ctx.arc(vib, 0, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fca5a5';
      ctx.beginPath(); ctx.arc(vib - 3, -3, 3.5, 0, Math.PI * 2); ctx.fill();
      // Martillo inferior
      fillRR(-3, 9, 6, 7, 2, '#cbd5e1');
      });
      // Ondas acústicas al sonar
      if (bell.ringT > 0) {
        const a = Math.min(0.85, bell.ringT);
        ring(bell.x, bell.y, bell.waveR, bell.waveR, '#ffe052', a, 2.5);
        ring(bell.x, bell.y, Math.max(8, bell.waveR - 22), Math.max(8, bell.waveR - 22), '#fff7cc', a * 0.7, 1.6);
      }
      ctx.restore();
    }

    // 6) Piñatas de la Posada (estrellas mexicanas de 7 picos)
    for (const pin of S.pinatas) {
      if (pin.broken || pin.y < yMin || pin.y > yMax) continue;
      const sway = pin.swing + Math.sin(T * 2.2 + pin.phase) * 0.08;
      const curX = pin.x + Math.sin(sway) * 42;
      const curY = pin.y + (1 - Math.cos(sway)) * 12;
      ctx.save();
      // Cuerda colgante
      line(pin.x, pin.anchorY, curX, curY - 14, '#fef3c7', 0.9, 2);
      const [c1, c2, c3] = pin.palette, giro = cuant(sway * 0.7, Math.abs(pin.swing) > 0.1 ? 0.06 : 0.02);
      hecho('pinata|' + c1 + c2 + c3 + '|' + giro.toFixed(2), curX, curY, -36, -36, 36, 36, () => {
      ctx.rotate(giro);
      // 7 picos cónicos con flecos
      for (let k = 0; k < 7; k++) {
        const ang = (Math.PI * 2 * k) / 7 - Math.PI / 2;
        const pcol = k % 3 === 0 ? c1 : k % 3 === 1 ? c2 : c3;
        ctx.save();
        ctx.rotate(ang);
        ctx.fillStyle = pcol;
        ctx.strokeStyle = '#140c1c';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-6, -10); ctx.lineTo(0, -28); ctx.lineTo(6, -10); ctx.closePath();
        ctx.fill(); ctx.stroke();
        // Fleco en la punta
        ctx.strokeStyle = '#fff9db';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(-3, -33); ctx.moveTo(0, -28); ctx.lineTo(3, -33); ctx.stroke();
        ctx.restore();
      }
      // Cuerpo central
      ctx.fillStyle = '#140c1c';
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c2;
      ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c1;
      ctx.beginPath(); ctx.arc(0, 0, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(-3, -3, 2.6, 0, Math.PI * 2); ctx.fill();
      });
      ctx.restore();
    }

    // 7) Pelotas Escolares (fútbol / básquet)
    for (const b of S.balls) {
      if (b.y < yMin || b.y > yMax) continue;
      const giro = cuant(b.rot % (Math.PI * 2), Math.PI / 12);
      hecho('pelota|' + b.kind + '|' + giro.toFixed(2), b.x, b.y, -15, -15, 15, 15, () => {
      ctx.rotate(giro);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(0, 0, 13.5, 0, Math.PI * 2); ctx.fill();
      if (b.kind === 'soccer') {
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath(); ctx.arc(0, 0, 11.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1e293b';
        ctx.beginPath(); ctx.arc(0, 0, 4.2, 0, Math.PI * 2); ctx.fill();
        for (let k = 0; k < 5; k++) {
          const a = (Math.PI * 2 * k) / 5;
          ctx.beginPath(); ctx.arc(Math.cos(a) * 9.5, Math.sin(a) * 9.5, 2.8, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        ctx.fillStyle = '#f97316';
        ctx.beginPath(); ctx.arc(0, 0, 11.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(11, 0); ctx.moveTo(0, -11); ctx.lineTo(0, 11); ctx.stroke();
      }
      });
    }

    // 8) Pizarrones de Materia (clases escolares interactivas)
    for (const brd of (S.boards || [])) {
      if (brd.y < yMin || brd.y > yMax) continue;
      const bw = 96, bh = 54, bx = -bw / 2, by = -bh / 2;
      hecho('pizarron|' + brd.bg + '|' + brd.subject + '|' + brd.prompt + '|' + !!brd.solved, brd.x, brd.y, bx - 14, by - 10, bx + bw + 14, by + bh + 7, () => {
      // Marco de madera y bandeja de gis
      fillRR(bx - 4, by - 4, bw + 8, bh + 8, 5, '#6b3e1e');
      fillRR(bx, by, bw, bh, 3, brd.bg);
      fillRR(bx + 10, by + bh + 1, bw - 20, 4, 2, '#a16207');
      fillRect(bx + 16, by + bh - 2, 10, 3, '#f8fafc');
      fillRect(bx + 32, by + bh - 3, 12, 4, '#f59e0b');
      // Materia y apunte en gis
      text(brd.subject, 0, by + 13, 8.2, '#fde047', 'center', 900);
      text(brd.prompt, 0, by + 31, 10.5, '#f8fafc', 'center', 800);
      if (brd.solved) {
        fillRR(bx + bw - 30, by - 8, 32, 15, 4, '#16a34a');
        text('✓ 10', bx + bw - 14, by - 0.5, 8.5, '#ffffff', 'center', 900);
      } else {
        text('CLASE', 0, by + 45, 7.2, '#bbf7d0', 'center', 800);
      }
      });
    }

    // 9) Pupitres con Tareas / Exámenes A+
    for (const dsk of (S.desks || [])) {
      if (dsk.y < yMin || dsk.y > yMax) continue;
      const dx = dsk.x, dy = dsk.y;
      // Patas metálicas + tabla de madera
      hecho('pupitre', dx, dy, -21, -27, 21, 1, () => {
      fillRect(-16, -22, 4, 22, '#64748b');
      fillRect(12, -22, 4, 22, '#64748b');
      fillRR(-20, -26, 40, 7, 2, '#d97706');
      });
      if (!dsk.done) {
        const bob = Math.sin(T * 4 + dx * 0.03) * 3;
        hecho('tarea', dx, dy + bob, -13, -44, 13, -25, () => {
        fillRR(-11, -42, 22, 15, 2, '#f8fafc');
        ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1.4;
        rr(-11, -42, 22, 15, 2); ctx.stroke();
        text('A+', 0, -34, 9.2, '#dc2626', 'center', 900);
        });
      } else {
        text('✓', dx, dy - 33, 9.5, '#4ade80', 'center', 900);
      }
    }

    // 10) Mesas de Laboratorio / Química
    for (const lab of (S.labs || [])) {
      if (lab.y < yMin || lab.y > yMax) continue;
      const lx = lab.x, ly = lab.y;
      ctx.save();
      fillRR(lx - 28, ly - 32, 56, 32, 3, '#1e293b');
      fillRR(lx - 32, ly - 36, 64, 6, 2, '#94a3b8');
      if (!lab.used) {
        const glow = 0.65 + 0.35 * Math.sin(T * 6);
        ctx.fillStyle = 'rgba(45,212,191,' + (glow * 0.25).toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(lx, ly - 48, 22, 0, Math.PI * 2); ctx.fill();
        // Matraz verde y probeta azul
        ctx.fillStyle = '#2dd4bf';
        ctx.beginPath(); ctx.moveTo(lx - 14, ly - 36); ctx.lineTo(lx - 8, ly - 52); ctx.lineTo(lx - 4, ly - 52); ctx.lineTo(lx + 2, ly - 36); ctx.closePath(); ctx.fill();
        fillRR(lx + 8, ly - 54, 7, 18, 2, '#38bdf8');
        text('LAB', lx, ly - 18, 8.2, '#5eead4', 'center', 900);
      } else {
        text('✓ LAB', lx, ly - 18, 8.2, '#94a3b8', 'center', 900);
      }
      if (lab.waveT > 0) {
        ring(lx, ly - 30, lab.waveR, lab.waveR, '#5eead4', Math.min(0.85, lab.waveT), 2.6);
      }
      ctx.restore();
    }

    // 11) Confeti festivo
    for (const cf of S.confetti) {
      if (cf.y < yMin || cf.y > yMax) continue;
      ctx.save();
      ctx.translate(cf.x, cf.y);
      ctx.rotate(cf.rot);
      ctx.globalAlpha = Math.min(1, cf.life * 1.4);
      ctx.fillStyle = cf.col;
      ctx.fillRect(-3.5, -2, 7, 4);
      ctx.restore();
    }
  }

  /* V60.11 · HUD compacto de Posada Escolar (piñatas, casilleros, timbres, goles y barra ¡HORA DEL RECREO!). */
  function drawEscuelaHud(G, T) {
    const S = G.run && G.run.escuelaPosada;
    if (G.missionId !== 'escuela' || !S || G.state !== 'playing' || G.room) return;
    const W = cw / dpr;
    if (W < 340) return;
    const recOn = S.recreoT > 0;
    const compact = W < 740;
    const caja = topBox(W, compact, compact ? Math.min(W - 28, 266) : 326), bw = caja.bw;
    const bh = compact ? 44 : 48;
    const bx = caja.bx;
    const by = caja.by;   // V64.2: en vertical, debajo de las tarjetas del HUD
    const bannerEl = typeof document !== 'undefined' && document.getElementById ? document.getElementById('banner') : null;
    const bannerOn = typeof document !== 'undefined' && ((document.body && document.body.classList && document.body.classList.contains('bannerOn')) || !!(bannerEl && !bannerEl.hidden));

    ctx.save();
    placa(bx, bw, by);
    if (!bannerOn) {
      fillRR(bx, by, bw, bh, 11, recOn ? 'rgba(54,22,42,0.9)' : 'rgba(15,24,42,0.86)');
      ctx.strokeStyle = recOn ? '#ffd84d' : 'rgba(255,148,194,0.6)';
      ctx.lineWidth = recOn ? 2 : 1.3;
      rr(bx, by, bw, bh, 11); ctx.stroke();

      const rowY = by + (compact ? 14 : 16);
      const summary = '📚 ' + (S.classesDone | 0) + '/' + ((S.boards && S.boards.length) || 6) + ' · NOTA ' + (S.gradeLabel || 'B') + '   🪅 ' + S.pinatasBroken + '/' + S.pinatas.length + '   🗄 ' + S.lockersOpened + '/' + S.lockers.length + (S.streak > 1 ? '   ×' + S.streak : '');
      renglonPlaca(S, summary, bx + bw / 2, rowY, bw - 20, compact ? 9.2 : 10.6, recOn ? '#fff2a8' : '#fff5f9');

      // Barra ¡HORA DEL RECREO!
      const gx = bx + 12, gy = by + (compact ? 26 : 29), gw = bw - 24, gh = 10;
      fillRR(gx, gy, gw, gh, 5, 'rgba(255,255,255,0.16)');
      const frac = recOn ? Math.max(0, Math.min(1, S.recreoT / 9)) : Math.max(0, Math.min(1, S.recreo / (S.recreoMax || 100)));
      if (frac > 0.01) fillRR(gx, gy, Math.max(6, gw * frac), gh, 5, recOn ? '#ffd84d' : '#ff5fa2');
      const lbl = recOn ? '★ ¡HORA DEL RECREO ×2! ★' : '🔔 HORA DEL RECREO';
      const darkLabel = recOn || frac > 0.68;
      if (!darkLabel) {
        ctx.font = '900 7.6px system-ui,-apple-system,Segoe UI,sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(12,14,24,0.92)';
        ctx.strokeText(lbl, bx + bw / 2, gy + 5.2);
      }
      text(lbl, bx + bw / 2, gy + 5.2, 7.6, darkLabel ? '#1b0f1e' : '#fff7fb', 'center', 900);

    }
    ctx.restore();
  }

  /* V60.12 · Vida Tapatía Interactiva (Misión 2 · Guadalajara): guirnaldas de focos/sombrillas,
     carritos de tejuino/tortas ahogadas, bocinas de mariachi, paradas Ruta 6, huacales y toldos. */
  function drawGuadalajaraTapatio(G, V, T) {
    const D = G.run && G.run.guadalajaraTapatio;
    if (G.missionId !== 'guadalajara' || !D || G.room) return;
    const yMin = V.y1 - 180, yMax = V.y2 + 180;

    // 1) Guirnaldas de focos cálidos y sombrillas tapatías
    const umbCols = ['#ec4899', '#f59e0b', '#06b6d4', '#a855f7', '#22c55e', '#f43f5e'];
    for (const lg of D.lights) {
      if (lg.y + lg.sag < yMin || lg.y - 40 > yMax) continue;
      if (lg.kind === 'luciernagas') {   // V72 barranca: luciérnagas, no guirnalda urbana
        for (let i = 0; i < 14; i++) {
          const fx = lg.x1 + ((i * 67 + lg.seed * 31) % Math.max(60, lg.x2 - lg.x1)) + Math.sin(T * 0.9 + i * 2.1) * 16;
          const fy = lg.y + ((i * 41) % 90) + Math.cos(T * 1.2 + i * 1.7) * 10;
          const glow = 0.35 + 0.65 * Math.abs(Math.sin(T * 2 + i * 1.3));
          circle(fx, fy, 7, '#c8f0a8', 0.16 * glow);
          circle(fx, fy, 2.2, '#eaffc8', 0.9 * glow);
        }
        continue;
      }
      const span = lg.x2 - lg.x1, steps = 12;
      ctx.save();
      // V73 postes de anclaje hasta la plataforma real de la que cuelga la guirnalda.
      if (lg.platY) for (const px of [lg.x1, lg.x2]) {
        line(px, lg.y, px, lg.platY, '#4a3a30', 0.9, 3);
        circle(px, lg.y, 3, '#6e584c');
      }
      ctx.strokeStyle = 'rgba(20,16,28,0.58)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = lg.x1 + span * u;
        const y = lg.y + Math.sin(u * Math.PI) * lg.sag + Math.sin(T * 1.8 + lg.seed + u * 3) * 2.5;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      abreLote();   // V116.4: focos y sombrillas ya hechos
      for (let i = 1; i < steps; i++) {
        const u = i / steps;
        const x = lg.x1 + span * u;
        const y = lg.y + Math.sin(u * Math.PI) * lg.sag + Math.sin(T * 1.8 + lg.seed + u * 3) * 2.5;
        if (lg.umbrellas) {
          const col = umbCols[(lg.seed + i) % umbCols.length];
          hecho('sombrilla|' + col, x, y, -15, -3, 15, 17, () => {
          ctx.fillStyle = col;
          ctx.strokeStyle = 'rgba(15,12,24,0.6)';
          ctx.lineWidth = 1.1;
          ctx.beginPath(); ctx.arc(0, 12, 13, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
          line(0, 0, 0, 15, '#fef3c7', 0.85, 1.4);
          });
        } else {
          const glow = cuant(0.65 + 0.35 * Math.sin(T * 4 + lg.seed + i), 0.1);
          hecho('foco|' + glow.toFixed(1), x, y, -10, -5, 10, 15, () => {
          ctx.fillStyle = 'rgba(255,216,102,' + (0.25 * glow) + ')';
          ctx.beginPath(); ctx.arc(0, 5, 9, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff5cc';
          ctx.beginPath(); ctx.arc(0, 5, 3.2, 0, Math.PI * 2); ctx.fill();
          });
        }
      }
      cierraLote();
      ctx.restore();
    }

    // 2) Toldos Tapatíos saltarines
    for (const aw of D.awnings) {
      if (aw.y < yMin || aw.y > yMax) continue;
      if (aw.look === 'hoja') {   // V73 barranca: hoja grande, no toldo urbano
        const sq = cuant(aw.squish, 0.1) * 5;
        hecho('hoja|' + aw.w + '|' + sq.toFixed(1), aw.x, aw.y, -aw.w / 2 - 2, -22, aw.w / 2 + 2, 11, () => {
        ctx.fillStyle = '#4c8a4c'; ctx.beginPath();
        ctx.ellipse(0, -8 + sq, aw.w / 2, 11 - sq, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#6fa85e'; ctx.beginPath();
        ctx.ellipse(-6, -11 + sq, aw.w / 3, 7 - sq, -0.2, 0, Math.PI * 2); ctx.fill();
        line(-aw.w / 2 + 4, -8 + sq, aw.w / 2 - 4, -9 + sq, '#38663a', 0.9, 2);
        line(0, -2 + sq, 4, 8, '#38663a', 0.9, 2.5);
        }); continue;
      }
      const sq = cuant(aw.squish, 0.1) * 5, mw = aw.w, mh = 15 - sq;
      const mx = -mw / 2, my = -mh;
      hecho('toldo|' + mw + '|' + aw.color + '|' + sq.toFixed(1), aw.x, aw.y, mx - 3, -32, -mx + 3, 5, () => {
      fillRR(mx - 2, my - 2, mw + 4, mh + 3, 6, '#120f1e');
      fillRR(mx, my, mw, mh, 5, aw.color);
      for (let k = 0; k < 4; k++) fillRect(mx + 6 + k * 15, my + 2, 6, mh - 4, 'rgba(255,255,255,0.34)');
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath(); ctx.moveTo(0, my - 8); ctx.lineTo(6, my - 2); ctx.lineTo(-6, my - 2); ctx.closePath(); ctx.fill();
      });
    }

    // 3) Carritos de Tejuino y Tortas Ahogadas
    for (const st of D.stalls) {
      if (st.y < yMin || st.y > yMax) continue;
      if (st.look === 'mirador') {   // V73 barranca: mirador de madera con barandal y letrero
        hecho('mirador|' + !!st.used, st.x, st.y, -32, -58, 32, 1, () => {
        for (const px of [-24, 24]) fillRect(px - 3, -34, 6, 34, '#6e4a32');
        fillRect(-30, -38, 60, 6, '#8a5f42');
        for (let bx = -26; bx <= 26; bx += 9) line(bx, -38, bx, -24, '#8a5f42', 0.95, 2.4);
        line(-28, -24, 28, -24, '#a87a52', 0.95, 3);
        fillRR(-26, -56, 52, 15, 3, st.used ? '#475569' : '#2c7a52');
        text('MIRADOR', 0, -48.5, 8, '#eaffea', 'center', 900);
        }); continue;
      }
      hecho('puesto|' + st.stripe + st.accent + !!st.used, st.x, st.y, -31, -58, 31, 3, () => {
      const x = -24, y = -46;
      // Rueditas
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(-14, -5, 6, 0, Math.PI * 2); ctx.arc(14, -5, 6, 0, Math.PI * 2); ctx.fill();
      // Mostrador metálico
      fillRR(x - 2, y + 16, 52, 26, 4, '#111827');
      fillRR(x, y + 18, 48, 22, 3, st.used ? '#475569' : '#f8fafc');
      fillRect(x + 2, y + 24, 44, 8, st.used ? '#64748b' : st.stripe);
      // Postes y toldo a rayas
      line(x + 3, y + 18, x + 3, y - 4, '#cbd5e1', 0.95, 2.4);
      line(x + 45, y + 18, x + 45, y - 4, '#cbd5e1', 0.95, 2.4);
      fillRR(x - 5, y - 10, 58, 12, 4, '#111827');
      fillRR(x - 3, y - 8, 54, 8, 3, st.stripe);
      for (let k = 0; k < 4; k++) fillRect(x + k * 14, y - 8, 7, 8, st.accent);
      if (!st.used) {
        // Olla de barro / tejuino + vaporcito
        ctx.fillStyle = '#b45309';
        ctx.beginPath(); ctx.arc(0, y + 14, 7.5, 0, Math.PI * 2); ctx.fill();
      }
      });
      if (!st.used) hecho('vaporcito', st.x + Math.sin(T * 4 + st.steamPhase) * 3, st.y - 45, -7, -5, 7, 5, () => ring(0, 0, 5, 3, '#fffbeb', 0.65, 1.4));
    }

    // 4) Bocinas de Mariachi con sombrero charro
    for (const m of D.mariachis) {
      if (m.y < yMin || m.y > yMax) continue;
      if (m.look === 'totem') {   // V73 barranca: tótem de madera que canta, no bocina charra
        hecho('totem|' + !!m.played, m.x, m.y, -23, -49, 23, 1, () => {
        fillRR(-11, -46, 22, 46, 4, '#6e4a32');
        fillRR(-11, -46, 22, 10, 4, m.played ? '#2c7a52' : '#8a5f42');
        circle(-4.5, -28, 2.6, m.played ? '#ffe14a' : '#2a1a10');
        circle(4.5, -28, 2.6, m.played ? '#ffe14a' : '#2a1a10');
        ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 2; ctx.beginPath();
        ctx.arc(0, -18, 6, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
        for (const sd of [-1, 1]) { ctx.fillStyle = '#5d8a4c'; ctx.beginPath(); ctx.ellipse(sd * 13, -42, 8, 4, sd * 0.5, 0, Math.PI * 2); ctx.fill(); }
        });
        if (m.waveT > 0) ring(m.x, m.y - 24, m.waveR, m.waveR, '#a8e6a0', Math.min(0.85, m.waveT), 2.5);
        continue;
      }
      ctx.save();
      hecho('bocina|' + !!m.played, m.x, m.y, -20, -47, 20, 1, () => {
      // Bocina sobre pedestal
      fillRR(-14, -34, 28, 34, 4, '#0f172a');
      fillRR(-12, -32, 24, 30, 3, m.played ? '#312e81' : '#1e293b');
      ctx.fillStyle = m.played ? '#fde047' : '#94a3b8';
      ctx.beginPath(); ctx.arc(0, -17, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.arc(0, -17, 3, 0, Math.PI * 2); ctx.fill();
      // Sombrero charro encima
      ctx.fillStyle = '#111827';
      ctx.beginPath(); ctx.ellipse(0, -35, 19, 5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.ellipse(0, -35, 17, 3.8, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#1f2937';
      ctx.beginPath(); ctx.arc(0, -37, 8, Math.PI, 0); ctx.closePath(); ctx.fill();
      });
      if (m.waveT > 0) {
        const a = Math.min(0.85, m.waveT);
        ring(m.x, m.y - 24, m.waveR, m.waveR, '#fde047', a, 2.5);
        ring(m.x, m.y - 24, Math.max(8, m.waveR - 24), Math.max(8, m.waveR - 24), '#c084fc', a * 0.75, 1.8);
      }
      ctx.restore();
    }

    // 5) Paradas Exprés Ruta 6
    for (const s of D.stops) {
      if (s.y < yMin || s.y > yMax) continue;
      if (s.look === 'senal-sendero') {   // V73 barranca: señal de sendero, no parada R6
        hecho('sendero|' + !!s.checked, s.x, s.y, -22, -64, 24, 2, () => {
        line(0, 0, 0, -48, '#6e4a32', 0.95, 4);
        ctx.fillStyle = s.checked ? '#2c7a52' : '#8a5f42'; ctx.beginPath();
        ctx.moveTo(-20, -62); ctx.lineTo(12, -62); ctx.lineTo(22, -54);
        ctx.lineTo(12, -46); ctx.lineTo(-20, -46); ctx.closePath(); ctx.fill();
        text('PLAZA →', -2, -54, 8, '#fff3d8', 'center', 900);
        }); continue;
      }
      hecho('paradaR6|' + !!s.checked, s.x, s.y, -18, -64, 18, 2, () => {
      line(0, 0, 0, -46, '#cbd5e1', 0.95, 3.5);
      fillRR(-16, -62, 32, 22, 5, '#0f172a');
      fillRR(-14, -60, 28, 18, 4, s.checked ? '#16a34a' : '#0284c7');
      text('R6', 0, -51, 9.5, '#fef08a', 'center', 900);
      });
      if (!s.checked) {
        const p = 0.5 + 0.5 * Math.sin(T * 5 + s.pulse);
        ring(s.x, s.y - 51, 18 + p * 5, 12 + p * 3, '#38bdf8', 0.55, 1.5);
      }
    }

    // 6) Huacales de Naranjas
    for (const cr of D.crates) {
      if (cr.smashed || cr.y < yMin || cr.y > yMax) continue;
      if (cr.look === 'tronco') {   // V73 barranca: tronco hueco con fruta del monte
        hecho('tronco', cr.x, cr.y, -22, -27, 23, 1, () => {
        fillRR(-18, -20, 36, 20, 8, '#6e4a32');
        ctx.fillStyle = '#a87a52'; ctx.beginPath(); ctx.ellipse(-14, -10, 6, 9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#8a5f42'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(-14, -10, 3.4, 5.4, 0, 0, Math.PI * 2); ctx.stroke();
        for (let f = 0; f < 4; f++) circle(-4 + f * 7, -22, 3.6, f % 2 ? '#e86a92' : '#f2c14e');
        }); continue;
      }
      hecho('huacal', cr.x, cr.y, -20, -33, 20, 2, () => {
      const x = -16, y = -24;
      fillRR(x - 2, y - 2, 36, 26, 3, '#1c1208');
      fillRR(x, y, 32, 24, 2, '#b45309');
      for (let r = 0; r < 3; r++) fillRect(x + 2, y + 3 + r * 7, 28, 3, '#d97706');
      // Naranjas asomando arriba
      for (let k = -1; k <= 1; k++) {
        ctx.fillStyle = '#fb923c';
        ctx.beginPath(); ctx.arc(k * 8, y - 2, 5.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fed7aa';
        ctx.beginPath(); ctx.arc(k * 8 - 1.5, y - 3.5, 1.8, 0, Math.PI * 2); ctx.fill();
      }
      });
    }

    // 7) Notas musicales y pétalos de jacaranda
    for (const n of D.notes) {
      if (n.y < yMin || n.y > yMax) continue;
      ctx.save();
      ctx.globalAlpha = Math.min(1, n.life);
      text(n.sym, n.x, n.y, 14, '#fde047', 'center', 900);
      ctx.restore();
    }
    for (const pt of D.petals) {
      if (pt.y < yMin || pt.y > yMax) continue;
      const giro = cuant(pt.rot % Math.PI, Math.PI / 8);
      ctx.globalAlpha = Math.min(1, pt.life * 1.4);
      hecho('petalo|' + pt.col + '|' + giro.toFixed(2), pt.x, pt.y, -6, -6, 6, 6, () => {
      ctx.rotate(giro);
      ctx.fillStyle = pt.col;
      ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 2.5, 0, 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;
    }

    // 8) Halo cálido de luminarias y aura Fiesta Tapatía
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const lg of D.lights) {
      if (lg.umbrellas || lg.y + lg.sag < yMin || lg.y - 40 > yMax) continue;
      const span = lg.x2 - lg.x1;
      for (let i = 2; i < 12; i += 2) {
        const u = i / 12;
        const lx = lg.x1 + span * u;
        const ly = lg.y + Math.sin(u * Math.PI) * lg.sag + 5;
        const al = cuant(0.11 + 0.05 * Math.sin(T * 4 + i + lg.seed), 0.02);
        hecho('halo18|' + al.toFixed(2), lx, ly, -19, -19, 19, 19, () => circle(0, 0, 18, '#ffcf6e', al));
      }
    }
    ctx.restore();
    if (D.fiestaT > 0 && G.P) {
      const r = 28 + Math.sin(T * 11) * 4;
      ring(G.P.x, G.P.y, r, r, '#ffd84d', 0.78, 2.5);
      ring(G.P.x, G.P.y, r + 7, r + 7, '#c084fc', 0.5, 1.6);
    }
  }

  /* V60.12 · HUD compacto Tapatío + V62.3 · objetivo narrativo de Ruta 6. */
  /* V64.2 · Alto de los recuadros de arriba al centro (px CSS). En vertical van debajo de las tarjetas del HUD (tramo y
     vida), que crecen a dos renglones con misiones largas: se mide su borde de abajo cada medio segundo. */
  let hudBotAt = -1e9, hudBotY = 0, hudIz = 0, hudDe = 0, hudJefeY = 0;   // borde de abajo y hueco entre las tarjetas (V116.2)
  function medirHud() {
    const now = root.performance && root.performance.now ? root.performance.now() : Date.now();
    if (now - hudBotAt < 500) return;
    hudBotAt = now; hudBotY = 0; hudIz = 0; hudDe = 0;
    const doc = root.document;
    if (!doc || !doc.querySelectorAll) return;
    for (const el of doc.querySelectorAll('#hud > .pill, #rightHud > .pill, #builderHud')) {   // builderHud: TABLONES, en Cascadas
      const r = el.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0)) continue;
      hudBotY = Math.max(hudBotY, r.bottom);
      if (el.id === 'builderHud' && r.top > 40) continue;   // V116.3: acostado va debajo de la vida, no quita ancho
      if (el.parentNode && el.parentNode.id === 'rightHud') hudDe = hudDe ? Math.min(hudDe, r.left) : r.left;
      else hudIz = Math.max(hudIz, r.right);
    }
    const jefe = doc.getElementById && doc.getElementById('bossBar'), rj = jefe && !jefe.hidden && jefe.getBoundingClientRect ? jefe.getBoundingClientRect() : null;
    hudJefeY = rj && rj.height > 0 ? rj.bottom : 0;
  }
  /** V116.3 · ¿Las tarjetas del HUD dejan menos de `bw` px en medio? En tableta parada la placa quedaba debajo de la izquierda. */
  function sinHueco(W, bw) {
    medirHud();
    return hudIz > 0 && (hudDe || W) - hudIz - 16 < bw;
  }
  function topBoxY(compact) {
    if (!compact) return 14;
    medirHud();
    return Math.max(90, Math.round(hudBotY) + 6);
  }
  /* V116.2 · Recuadro de la misión en teléfono acostado: arriba, en el hueco que de verdad dejan las tarjetas del HUD (se
     mide: en Cascadas hay una tarjeta más). De 740 a 800 px de ancho se metía debajo de la izquierda, y con menos de 740
     bajaba a media calle. Si no quedan 190 px libres, va debajo de las tarjetas, como en vertical. */
  function topBox(W, compact, bw) {
    const H = ch / dpr;
    if (W > H && H < 500) {
      medirHud();
      const a = hudIz + 8, b = (hudDe || W) - 8, w = Math.min(bw, Math.floor(b - a));
      if (hudIz && w >= 190) return { bw: w, bx: Math.round(Math.max(a, Math.min(b - w, (W - w) / 2))), by: 14 };
      compact = true;
    } else if (!compact) compact = sinHueco(W, bw);
    return { bw, bx: Math.round((W - bw) / 2), by: topBoxY(compact) };
  }
  /* V64.2 · Cartel grande del tramo (#banner) a la vista: los recuadros de arriba al centro se esconden para no taparlo. */
  function bannerShown() {
    if (typeof document === 'undefined') return false;
    const el = document.getElementById ? document.getElementById('banner') : null;
    return !!((document.body && document.body.classList && document.body.classList.contains('bannerOn')) || (el && !el.hidden));
  }
  /** Recuadro de Vida Tapatía (misión 2) en px CSS, o null si no se dibuja (lo usa el de Huentitán/Metro para ir debajo). */
  function gdlHudBox(G) {
    if (G.missionId !== 'guadalajara' || !(G.run && G.run.guadalajaraTapatio) || G.state !== 'playing' || G.room) return null;
    const W = cw / dpr;
    if (W < 340 || bannerShown()) return null;
    const compact = W < 740;
    return Object.assign({ compact, bh: compact ? 44 : 48 }, topBox(W, compact, compact ? Math.min(W - 28, 274) : 338));
  }
  /** ¿Se dibuja el recuadro de la Barranca de Huentitán o del Metro L3 en este tramo? */
  function hmHudOn(G) {
    const HM = G.run && G.run.huentitanMetro;
    return !!(HM && HM.active && !G.room && G.state !== 'menu' && (HM.barranca.scenes.includes(G.tramo) || HM.metro.scenes.includes(G.tramo)));
  }

  /* V116.3 · Placas de arriba al centro en teléfono acostado: al 82 % y colgadas del borde (ocupaban 62 de 412 px, y 92 en
     los tramos con dos). Con un jefe a la vista ceden su lugar a la barra de vida, que antes quedaba encima de su cara;
     en la Luna queda el combustible en una tirita, porque ahí sí hace falta para pelear. */
  const bajito = () => cw > ch && ch / dpr < 500, PLACA_K = 0.82;
  const jefeArriba = () => { const l = typeof document !== 'undefined' && document.body && document.body.classList; return !!l && (l.contains('bossBarOn') || l.contains('poseidonFight')); };
  function placa(bx, bw, by, y0) {
    if (!bajito()) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); return; }
    if (y0 == null) y0 = by > 14 ? by : 7;
    ctx.setTransform(dpr * PLACA_K, 0, 0, dpr * PLACA_K, dpr * (bx + bw / 2) * (1 - PLACA_K), dpr * (y0 - by * PLACA_K));
  }
  function combustibleMini(G) {
    const E = G.run && G.run.espacialOrbital;
    if (G.missionId !== 'espacial' || !E || G.state !== 'playing' || G.room) return;
    medirHud();
    const w = 132, x = (cw / dpr - w) / 2 + 8, y = bajito() ? 43 : Math.max(43, hudJefeY + 8), f = Math.max(0, Math.min(1, E.fuel / (E.fuelMax || 100))), sup = E.supernovaT > 0;
    ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fillRR(x - 20, y - 4, w + 25, 13, 6.5, 'rgba(8,12,26,0.72)');
    text('🚀', x - 9, y + 2.8, 8.5, '#ffffff', 'center', 900);
    fillRR(x, y, w, 5, 2.5, 'rgba(255,255,255,0.18)');
    if (f > 0.01) fillRR(x, y, Math.max(5, w * f), 5, 2.5, sup ? '#ffd84d' : E.jetpackOn ? '#6ef7ff' : '#32c8ff');
    ctx.restore();
  }
  /** Las seis placas de misión. Esperan a que se retiren las barras de cine del arranque (las tapaban a la mitad). */
  /* V116.4 · Con el procesador, las placas se trazan en su propio lienzo diez veces por segundo (son cuentas y barras) y en los
     demás cuadros solo se copian. */
  /** V116.5 · El aviso de un premio («ARO DEL CIELO», «ACTO II»…) ocupa unos instantes el primer renglón de la placa, del tamaño que quepa.
      Antes salía aparte, debajo, encima de lo que se estaba jugando (regla de la V105). */
  function renglonPlaca(R, resumen, x, y, ancho, tam, color) {
    if (!R.callout || !(R.calloutT > 0)) { text(resumen, x, y, tam, color, 'center', 900); return; }
    const t = String(R.callout.text || R.callout); ctx.font = '900 ' + tam + 'px system-ui,-apple-system,Segoe UI,sans-serif';
    text(t, x, y, Math.min(tam, tam * ancho / Math.max(1, ctx.measureText(t).width)), R.callout.color || R.calloutColor || '#ffe27a', 'center', 900);
  }
  let placasCv = null, placasCx = null, placasP = [], placasF = '', placasEn = 0;
  function drawPlacas(G, T) {
    if (ropt.cine !== false && G.run && G.state === 'playing' && G.run.t < 1.5) return;
    if (!LIGERO || !ctx.lzListo || !G.run) { trazaPlacas(G, T); return; }
    const f = [cw, ch, dpr, G.missionId, G.tramo, G.state, !!G.room, bannerShown(), jefeArriba()].join(), nueva = f !== placasF, alto = Math.ceil(ch * 0.55);
    if (nueva || frameNumber - placasEn >= 6 || frameNumber < placasEn) {
      if (!placasCv) { placasCv = document.createElement('canvas'); placasCx = placasCv.getContext('2d'); }
      if (placasCv.width !== cw || placasCv.height !== alto) { placasCv.width = cw; placasCv.height = alto; }
      placasCx.setTransform(1, 0, 0, 1, 0, 0); placasCx.clearRect(0, 0, cw, alto);
      const main = ctx; ctx = placasCx; try { trazaPlacas(G, T); } finally { ctx = main; }
      if (nueva || ++placasN % 12 === 0) placasP = LZ.recorta(placasCv).map((q) => [q.x, q.y, q.w, q.h]);
      placasF = f; placasEn = frameNumber;
    }
    if (!placasP.length) return;
    const m = ctx.getTransform(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const [x, y, w, h] of placasP) LZ.dibuja.call(ctx, placasCv, x, y, w, h, x, y, w, h);
    ctx.setTransform(m);
  }
  let placasN = 0;
  function trazaPlacas(G, T) {
    // Con jefe a la vista ceden su lugar, también en teléfono parado (ahí el nombre del jefe caía encima de la placa).
    if (jefeArriba() && (bajito() || cw / dpr < 740 || sinHueco(cw / dpr, 338))) { combustibleMini(G); return; }
    drawParafallsHud(G, T);
    drawEspacialHud(G, T);
    drawEscuelaHud(G, T);
    drawGuadalajaraHud(G, T);
    drawSubmarinoHud(G, T);
    drawHuentitanMetroHud(G, T);
  }

  function drawGuadalajaraHud(G, T) {
    const D = G.run && G.run.guadalajaraTapatio;
    if (G.missionId !== 'guadalajara' || !D || G.state !== 'playing' || G.room) return;
    const W = cw / dpr;
    if (W < 340) return;
    const fiestaOn = D.fiestaT > 0;
    const compact = W < 740;
    const caja = topBox(W, compact, compact ? Math.min(W - 28, 274) : 338), bw = caja.bw;
    const bh = compact ? 44 : 48;
    const bx = caja.bx;
    const by = caja.by;   // V64.2: en vertical, debajo de las tarjetas del HUD
    const bannerOn = bannerShown();

    ctx.save();
    placa(bx, bw, by);
    if (!bannerOn) {
      fillRR(bx, by, bw, bh, 11, fiestaOn ? 'rgba(54,20,72,0.9)' : 'rgba(18,16,38,0.86)');
      ctx.strokeStyle = fiestaOn ? '#ffd84d' : 'rgba(192,132,252,0.62)';
      ctx.lineWidth = fiestaOn ? 2 : 1.3;
      rr(bx, by, bw, bh, 11); ctx.stroke();

      const rowY = by + (compact ? 14 : 16);
      const summary = 'RUTA 6  ·  🥤 ' + D.stallsGot + '/' + D.stalls.length + '   🎺 ' + D.mariachisPlayed + '/' + D.mariachis.length + '   🚏 ' + D.stopsChecked + '/' + D.stops.length + (D.cratesSmashed ? '   🍊 ' + D.cratesSmashed : '') + (D.streak > 1 ? '   ×' + D.streak : '');
      renglonPlaca(D, summary, bx + bw / 2, rowY, bw - 20, compact ? 9.6 : 11, fiestaOn ? '#fff2a8' : '#f5edff');

      const gx = bx + 12, gy = by + (compact ? 26 : 29), gw = bw - 24, gh = 10;
      fillRR(gx, gy, gw, gh, 5, 'rgba(255,255,255,0.16)');
      const frac = fiestaOn ? Math.max(0, Math.min(1, D.fiestaT / 9)) : Math.max(0, Math.min(1, D.fiesta / (D.fiestaMax || 100)));
      if (frac > 0.01) fillRR(gx, gy, Math.max(6, gw * frac), gh, 5, fiestaOn ? '#ffd84d' : '#a855f7');
      const lbl = fiestaOn ? '★ ¡FIESTA TAPATÍA ×2! ★' : (D.routeGoal || '🎺 FIESTA TAPATÍA');   // V72 meta del tramo, no del acto
      const darkLabel = fiestaOn || frac > 0.68;
      if (!darkLabel) {
        ctx.font = '900 7.6px system-ui,-apple-system,Segoe UI,sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(12,10,24,0.92)';
        ctx.strokeText(lbl, bx + bw / 2, gy + 5.2);
      }
      text(lbl, bx + bw / 2, gy + 5.2, 7.6, darkLabel ? '#1b0d28' : '#faf5ff', 'center', 900);

    }
    ctx.restore();
  }

  /* V60.13 · Aventura Abisal Interactiva (Misión 3 · El Submarino): columnas de burbujas,
     ostras con perlas abisales, aros de corriente turbo, cofres hundidos y caracolas sónicas. */
  function drawSubmarinoAbisal(G, V, T) {
    const M = G.run && G.run.submarinoAbisal;
    if (G.missionId !== 'submarino' || !M || G.room) return;
    const yMin = V.y1 - 180, yMax = V.y2 + 180;

    // 1) Columnas de burbujas bioluminiscentes en zonas sumergidas
    for (const v of M.vents) {
      if (v.y < yMin || v.y - v.h > yMax || v.x < V.x1 - 40 || v.x > V.x2 + 40) continue;
      ctx.save();
      const grad = cachedDepthGrad('vent|' + Math.round(v.h), () => {
        const gr = ctx.createLinearGradient(0, 0, 0, -v.h);
        gr.addColorStop(0, 'rgba(34,211,238,0.22)');
        gr.addColorStop(1, 'rgba(34,211,238,0)');
        return gr;
      });
      ctx.save();
      ctx.translate(v.x, v.y);
      ctx.fillStyle = grad;
      ctx.fillRect(-16, -v.h, 32, v.h);
      ctx.restore();
      for (let i = 0; i < 6; i++) {
        const u = ((T * 0.45 + v.phase * 0.2 + i / 6) % 1);
        const bx = v.x + Math.sin(T * 3 + i + v.phase) * 9;
        const by = v.y - u * v.h;
        const rb = 3 + (i % 3) * 1.5, ab = cuant((1 - u) * 0.65, 0.05);
        hecho('aroB|' + rb + v.col + ab.toFixed(2), bx, by, -rb - 1, -rb - 1, rb + 1, rb + 1, () => ring(0, 0, rb, rb, v.col, ab, 1.3));
      }
      ctx.restore();
    }

    // 2) Aros de Corriente Turbo
    for (const r of M.rings) {
      if (r.y < yMin || r.y > yMax || r.x < V.x1 - 90 || r.x > V.x2 + 90) continue;
      const pulse = cuant(Math.sin(T * 4.5 + r.phase) * 2.6, 0.65), gira = cuant(Math.sin(T * 1.5 + r.phase) * 0.14, 0.035), rr0 = r.r + 8;
      hecho('aroTurbo|' + r.r + '|' + !!r.used + '|' + pulse.toFixed(2) + '|' + gira.toFixed(3), r.x, r.y, -rr0, -rr0 * 0.8, rr0, rr0 * 0.8, () => {
      ctx.strokeStyle = 'rgba(6,18,32,0.75)';
      ctx.lineWidth = 7.5;
      ctx.beginPath(); ctx.ellipse(0, 0, r.r + pulse, r.r * 0.62 + pulse * 0.4, Math.sin(T * 1.5 + r.phase) * 0.14, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = r.used ? '#6ee7b7' : '#38bdf8';
      ctx.lineWidth = 3.8;
      ctx.beginPath(); ctx.ellipse(0, 0, r.r + pulse, r.r * 0.62 + pulse * 0.4, Math.sin(T * 1.5 + r.phase) * 0.14, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.ellipse(0, 0, r.r * 0.7, r.r * 0.4, gira, 0, Math.PI * 2); ctx.stroke();
      });
    }

    // 3) Ostras con Perlas Abisales
    for (const pr of M.pearls) {
      if (pr.y < yMin || pr.y > yMax || pr.x < V.x1 - 30 || pr.x > V.x2 + 30) continue;
      ctx.save();
      hecho('ostra', pr.x, pr.y, -21, -28, 21, 4, () => {
      const pr = { x: 0, y: 0 };
      // Valva inferior
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.ellipse(pr.x, pr.y - 5, 20, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6366f1';
      ctx.beginPath(); ctx.ellipse(pr.x, pr.y - 6, 17, 6.5, 0, 0, Math.PI * 2); ctx.fill();
      // Valva superior abierta
      ctx.fillStyle = '#818cf8';
      ctx.beginPath(); ctx.ellipse(pr.x, pr.y - 16, 16, 7, -0.25, Math.PI, 0); ctx.closePath(); ctx.fill();
      });
      if (!pr.got) {
        const bob = Math.sin(T * 4 + pr.phase) * 2.5, ra = cuant(14 + Math.sin(T * 5) * 2, 0.5);
        hecho('perla|' + ra.toFixed(1), pr.x, pr.y + bob, -18, -32, 18, 4, () => {
        const pr = { x: 0, y: 0 }, bob = 0;
        ctx.fillStyle = '#0c1828';
        ctx.beginPath(); ctx.arc(pr.x, pr.y - 14 + bob, 9.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath(); ctx.arc(pr.x, pr.y - 14 + bob, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(pr.x - 2.5, pr.y - 16.5 + bob, 2.8, 0, Math.PI * 2); ctx.fill();
        ring(pr.x, pr.y - 14 + bob, ra, ra, '#7dd3fc', 0.55, 1.4);
        });
      }
      ctx.restore();
    }

    // 4) Cofres del Tesoro Hundido
    for (const ch of M.chests) {
      if (ch.y < yMin || ch.y > yMax || ch.x < V.x1 - 40 || ch.x > V.x2 + 40) continue;
      const abre = cuant(ch.opened ? ch.openAnim : 0, 0.125), x = -18, y = -26;
      hecho('cofre|' + !!ch.opened + abre.toFixed(3), ch.x, ch.y, -21, -38, 23, 3, () => {
      fillRR(x - 2, y - 2, 40, 28, 4, '#110d08');
      fillRR(x, y, 36, 24, 3, ch.opened ? '#451a03' : '#92400e');
      fillRect(x, y + 10, 36, 4, '#facc15');
      fillRR(-4, y + 8, 8, 8, 2, '#fde047');
      if (ch.opened) {
        fillRR(x - 2, y - 10 * abre, 40, 9, 3, '#b45309');
        fillRect(x + 4, y + 3, 28, 6, '#fde047');
      }
      });
    }

    // 5) Caracolas Sónicas
    for (const cn of M.conches) {
      if (cn.y < yMin || cn.y > yMax) continue;
      if (cn.x > V.x1 - 30 && cn.x < V.x2 + 30) hecho('caracola|' + !!cn.blown, cn.x, cn.y - 14, -18, -15, 18, 15, () => {
      ctx.fillStyle = '#181024';
      ctx.beginPath(); ctx.ellipse(0, 0, 16, 12, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = cn.blown ? '#f472b6' : '#fbcfe8';
      ctx.beginPath(); ctx.ellipse(0, 0, 14, 10, -0.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#db2777'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(2, 0, 6, 0, Math.PI * 1.6); ctx.stroke();
      });
      if (cn.waveT > 0) {
        const a = Math.min(0.85, cn.waveT);
        ring(cn.x, cn.y - 14, cn.waveR, cn.waveR, '#f472b6', a, 2.5);
        ring(cn.x, cn.y - 14, Math.max(8, cn.waveR - 22), Math.max(8, cn.waveR - 22), '#7dd3fc', a * 0.75, 1.8);
      }
    }

    // 6) Medusas Bioluminiscentes de Impulso
    if (M.jellyfish) {
      for (const jf of M.jellyfish) {
        if (jf.y < yMin || jf.y > yMax || jf.x < V.x1 - 40 || jf.x > V.x2 + 40) continue;
        const bob = Math.sin(T * 3 + jf.phase) * 5;
        const dim = jf.cd > 0 ? 0.38 : 1, onda = LIGERO ? Math.round((((T * 5 + jf.phase) / (Math.PI * 2)) % 1 + 1) * 16) % 16 * Math.PI / 8 : T * 5 + jf.phase;
        ctx.save();
        ctx.globalAlpha = dim;
        hecho('medusa|' + (LIGERO ? onda.toFixed(2) : ''), jf.x, jf.y + bob, -25, -25, 25, 25, () => {
        const jx = 0, jy = 0;
        circle(jx, jy, 24, '#22d3ee', 0.2);
        // Tentáculos ondulantes
        for (let k = -1; k <= 1; k++) {
          const sway = Math.sin(onda + k) * 4;
          line(jx + k * 6, jy + 2, jx + k * 7 + sway, jy + 20, '#a855f7', 0.78, 2);
        }
        // Campana bioluminiscente
        ctx.fillStyle = '#0f172a';
        ctx.beginPath(); ctx.arc(jx, jy + 2, 15, Math.PI, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath(); ctx.arc(jx, jy + 2, 13, Math.PI, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath(); ctx.arc(jx - 3, jy - 4, 4, 0, Math.PI * 2); ctx.fill();
        });
        ctx.restore();
      }
    }

    // 7) Burbujas de acción y pulsos de sonar bioluminiscente
    for (const b of M.bubbles) {
      if (b.y < yMin || b.y > yMax) continue;
      ring(b.x, b.y, b.r, b.r, b.col, Math.min(0.9, b.life), 1.5);
    }
    if (M.sonarWaves) {
      for (const sw of M.sonarWaves) {
        if (sw.y < yMin || sw.y > yMax) continue;
        const a = Math.max(0, 1 - sw.t / sw.life);
        ring(sw.x, sw.y, sw.r, sw.r, '#5eead4', a * 0.72, 2.6);
        if (sw.r > 24) ring(sw.x, sw.y, sw.r * 0.72, sw.r * 0.72, '#38bdf8', a * 0.48, 1.5);
      }
    }
  }

  /* V60.13 · HUD compacto Abisal (perlas, aros, cofres, caracolas y barra ¡MAREA DE POSEIDÓN!). */
  function drawSubmarinoHud(G, T) {
    const M = G.run && G.run.submarinoAbisal;
    if (G.missionId !== 'submarino' || !M || G.state !== 'playing' || G.room) return;
    const W = cw / dpr;
    if (W < 340) return;
    const mareaOn = M.mareaT > 0;
    const compact = W < 740;
    const caja = topBox(W, compact, compact ? Math.min(W - 28, 274) : 338), bw = caja.bw;
    const bh = compact ? 44 : 48;
    const bx = caja.bx;
    const by = caja.by;   // V64.2: en vertical, debajo de las tarjetas del HUD
    const bannerEl = typeof document !== 'undefined' && document.getElementById ? document.getElementById('banner') : null;
    const bannerOn = typeof document !== 'undefined' && ((document.body && document.body.classList && document.body.classList.contains('bannerOn')) || !!(bannerEl && !bannerEl.hidden));

    ctx.save();
    placa(bx, bw, by);
    if (!bannerOn) {
      fillRR(bx, by, bw, bh, 11, mareaOn ? 'rgba(8,46,66,0.92)' : 'rgba(8,22,42,0.86)');
      ctx.strokeStyle = mareaOn ? '#ffd84d' : 'rgba(56,189,248,0.62)';
      ctx.lineWidth = mareaOn ? 2 : 1.3;
      rr(bx, by, bw, bh, 11); ctx.stroke();

      const rowY = by + (compact ? 14 : 16);
      const summary = '🦪 ' + M.pearlsGot + '/' + M.pearls.length + '   🫧 ' + M.ringsHit + '/' + M.rings.length + '   💰 ' + M.chestsOpened + '/' + M.chests.length + (M.conchesBlown ? '   🐚 ' + M.conchesBlown : '') + (M.streak > 1 ? '   ×' + M.streak : '');
      renglonPlaca(M, summary, bx + bw / 2, rowY, bw - 20, compact ? 9.6 : 11, mareaOn ? '#fff2a8' : '#e0f2fe');

      const gx = bx + 12, gy = by + (compact ? 26 : 29), gw = bw - 24, gh = 10;
      fillRR(gx, gy, gw, gh, 5, 'rgba(255,255,255,0.16)');
      const frac = mareaOn ? Math.max(0, Math.min(1, M.mareaT / 9)) : Math.max(0, Math.min(1, M.marea / (M.mareaMax || 100)));
      if (frac > 0.01) fillRR(gx, gy, Math.max(6, gw * frac), gh, 5, mareaOn ? '#ffd84d' : '#22d3ee');
      const lbl = mareaOn ? '★ ¡MAREA DE POSEIDÓN ×2! ★' : '🔱 MAREA DE POSEIDÓN';
      const darkLabel = mareaOn || frac > 0.68;
      if (!darkLabel) {
        ctx.font = '900 7.6px system-ui,-apple-system,Segoe UI,sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(6,16,28,0.92)';
        ctx.strokeText(lbl, bx + bw / 2, gy + 5.2);
      }
      text(lbl, bx + bw / 2, gy + 5.2, 7.6, darkLabel ? '#082032' : '#f0f9ff', 'center', 900);

    }
    ctx.restore();
  }

  /* V60.16 · Barranca de Huentitán (miradores, pitayas, tótems de eco, térmicas y aves) +
     Metro Línea 3 (torniquetes Mi Movilidad, palancas de señal, boletos exprés y muelles). */
  function drawHuentitanMetro(G, V, T) {
    const HM = G.run && G.run.huentitanMetro;
    if (!HM || !HM.active || G.room) return;
    const si = G.tramo, P = G.P;

    // --- BARRANCA DE HUENTITÁN ---
    const B = HM.barranca;
    if (B && B.scenes.includes(si)) {
      // Aves planeando
      for (const b of B.birds) {
        if (b.scene !== si || !inView(V, b.x - 20, b.y - 20, b.x + 20, b.y + 20)) continue;
        const flap = Math.sin(b.phase) * 5;
        ctx.save(); ctx.strokeStyle = '#1b3828'; ctx.lineWidth = 2; ctx.beginPath();
        ctx.moveTo(b.x - 9, b.y + flap); ctx.quadraticCurveTo(b.x - 4, b.y - 4, b.x, b.y);
        ctx.quadraticCurveTo(b.x + 4, b.y - 4, b.x + 9, b.y + flap); ctx.stroke(); ctx.restore();
      }
      // V116 · Fauna del cañón: mariposas, ardillas y ranas del lago
      for (const f of B.fauna || []) {
        if (f.scene !== si || !inView(V, f.x - 24, f.y - 30, f.x + 24, f.y + 10)) continue;
        if (f.kind === 'mariposa') {
          const flap = Math.abs(Math.sin(f.phase)) * 6 + 2;
          const col = ['#f28ac2', '#ffd166', '#7dd3fc', '#c4b5fd'][f.hue || 0];
          ctx.save(); ctx.fillStyle = col; ctx.globalAlpha = 0.92;
          ctx.beginPath(); ctx.ellipse(f.x - flap * 0.7, f.y - 2, flap, 4.6, -0.5, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.ellipse(f.x + flap * 0.7, f.y - 2, flap, 4.6, 0.5, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1; ctx.fillStyle = '#2b2118'; ctx.fillRect(f.x - 1.2, f.y - 5, 2.4, 9); ctx.restore();
        } else if (f.kind === 'ardilla') {
          const hop = Math.abs(Math.sin(f.phase * 1.6)) * (f.flee > 0 ? 7 : 3);
          ctx.save(); ctx.translate(f.x, f.y - hop); ctx.scale(f.dir || 1, 1);
          ctx.strokeStyle = '#8a5a34'; ctx.lineWidth = 4.5; ctx.beginPath();
          ctx.moveTo(-8, -4); ctx.quadraticCurveTo(-20, -18, -13, -27); ctx.stroke();   // cola tupida
          ctx.fillStyle = '#a06a3c'; ctx.beginPath(); ctx.ellipse(0, -6, 10, 6.5, 0, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(10, -11, 5.2, 0, Math.PI * 2); ctx.fill();            // cabeza
          ctx.fillRect(7, -19, 3, 5); ctx.fillRect(12, -19, 3, 5);                        // orejas
          ctx.fillStyle = '#1c1410'; ctx.beginPath(); ctx.arc(12, -12, 1.4, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        } else if (f.kind === 'rana') {
          ctx.save(); ctx.fillStyle = '#3f9e57';
          ctx.beginPath(); ctx.ellipse(f.x, f.y - 5, 9, 6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#57c46e';
          ctx.beginPath(); ctx.arc(f.x - 5, f.y - 11, 3.4, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(f.x + 5, f.y - 11, 3.4, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#10240f';
          ctx.beginPath(); ctx.arc(f.x - 5, f.y - 12, 1.5, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(f.x + 5, f.y - 12, 1.5, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }
      // Corrientes térmicas ascendentes
      for (const th of B.thermals) {
        if (th.scene !== si || !inView(V, th.x - 30, th.y - th.h, th.x + 30, th.y + 10)) continue;
        for (let i = 0; i < 4; i++) {
          const prog = ((T * 0.9 + th.phase + i * 0.25) % 1);
          const yy = th.y - prog * th.h, xx = th.x + Math.sin(T * 5 + i * 2) * 9;
          fillRR(xx - 4, yy - 2, 8, 4, 2, '#9bf5a2', (1 - prog) * 0.65);
        }
        line(th.x - 10, th.y, th.x - 10, th.y - th.h * 0.85, '#86efac', 0.22, 2);
        line(th.x + 10, th.y, th.x + 10, th.y - th.h * 0.85, '#bef264', 0.22, 2);
      }
      // Miradores panorámicos
      for (const m of B.miradores) {
        if (m.scene !== si || !inView(V, m.x - 36, m.y - 60, m.x + 36, m.y + 10)) continue;
        fillRR(m.x - 16, m.y - 6, 32, 6, 2, '#5c4028');
        line(m.x - 8, m.y - 6, m.x - 8, m.y - 42, '#8b5e34', 1, 3.5);
        // Telescopio del mirador
        fillRR(m.x - 4, m.y - 26, 16, 6, 3, m.visited ? '#ffd86b' : '#94a3b8');
        // Banderín
        const wave = Math.sin(m.pulse) * 3;
        ctx.save(); ctx.fillStyle = m.visited ? '#4ade80' : '#f59e0b';
        ctx.beginPath(); ctx.moveTo(m.x - 6, m.y - 42); ctx.lineTo(m.x + 16, m.y - 36 + wave); ctx.lineTo(m.x - 6, m.y - 29); ctx.closePath(); ctx.fill(); ctx.restore();
        if (!m.visited) ring(m.x, m.y - 28, 18 + Math.sin(T * 4) * 3, 18 + Math.sin(T * 4) * 3, '#a7f3d0', 0.45, 1.8);
      }
      // Pitayas silvestres
      for (const pit of B.pitayas) {
        if (pit.scene !== si || pit.got || !inView(V, pit.x - 20, pit.y - 20, pit.x + 20, pit.y + 20)) continue;
        const bob = Math.sin(pit.phase) * 3.5;
        ring(pit.x, pit.y + bob, 11, 13, '#ff4d88', 0.35, 2);
        fillRR(pit.x - 7, pit.y - 9 + bob, 14, 18, 7, '#f43f5e');
        fillRR(pit.x - 3, pit.y - 5 + bob, 5, 5, 2, '#fda4af', 0.85);
        fillRR(pit.x - 4, pit.y - 12 + bob, 8, 4, 2, '#4ade80');
      }
      // Tótems de eco del cañón
      for (const t of B.totems) {
        if (t.scene !== si || !inView(V, t.x - 40, t.y - 56, t.x + 40, t.y + 10)) continue;
        fillRR(t.x - 10, t.y - 38, 20, 38, 4, '#6b4c32');
        fillRR(t.x - 7, t.y - 32, 14, 10, 3, t.cd > 0 ? '#4ade80' : '#fde047');
        fillRR(t.x - 6, t.y - 18, 12, 8, 2, '#34d399', 0.75);
        if (t.waveT > 0) {
          const r = (1 - t.waveT / 0.7) * 260;
          ring(t.x, t.y - 20, r, r, '#4ade80', Math.max(0, t.waveT), 3);
        }
      }
      // Aura Espíritu de la Barranca
      if (P && P.espirituBarranca) {
        const r = 28 + Math.sin(T * 10) * 4;
        ring(P.x, P.y - 18, r, r, '#4ade80', 0.75, 2.5);
        ring(P.x, P.y - 18, r + 6, r + 6, '#fde047', 0.45, 1.5);
      }
      // Cápsulas de aire ascendente
      if (B.airCapsules) {
        for (const ac of B.airCapsules) {
          if (ac.scene !== si || !inView(V, ac.x - 24, ac.y - 24, ac.x + 24, ac.y + 24)) continue;
          const bob = Math.sin(ac.phase) * 3;
          const active = ac.cd <= 0;
          ctx.save();
          ctx.globalAlpha = active ? 1 : 0.32;
          circle(ac.x, ac.y + bob, 16, '#4ade80', 0.22);
          ring(ac.x, ac.y + bob, 12, 12, '#86efac', 0.9, 2.2);
          tri(ac.x - 5, ac.y + 3 + bob, ac.x + 5, ac.y + 3 + bob, ac.x, ac.y - 6 + bob, '#ecfdf5', 0.9);
          ctx.restore();
        }
      }
    }

    // --- METRO LÍNEA 3 (MI TREN) ---
    const M = HM.metro;
    if (M && M.scenes.includes(si)) {
      // Torniquetes Mi Movilidad
      for (const trn of M.turnstiles) {
        if (trn.scene !== si || !inView(V, trn.x - 30, trn.y - 44, trn.x + 30, trn.y + 8)) continue;
        fillRR(trn.x - 12, trn.y - 28, 24, 28, 4, '#1e293b');
        fillRR(trn.x - 9, trn.y - 24, 18, 8, 2, trn.passed ? '#22c55e' : '#38bdf8');
        if (!trn.passed) line(trn.x - 10, trn.y - 12, trn.x + 12, trn.y - 12, '#facc15', 0.9, 3);
        else ring(trn.x, trn.y - 18, 18, 18, '#4ade80', 0.45, 2);
      }
      // Palancas de señal ferroviaria
      for (const sig of M.signals) {
        if (sig.scene !== si || !inView(V, sig.x - 36, sig.y - 54, sig.x + 36, sig.y + 8)) continue;
        line(sig.x, sig.y, sig.x, sig.y - 42, '#64748b', 1, 4);
        fillRR(sig.x - 8, sig.y - 44, 16, 24, 4, '#0f172a');
        fillRR(sig.x - 4, sig.y - 40, 8, 7, 3, sig.flipped ? '#334155' : '#ef4444');
        fillRR(sig.x - 4, sig.y - 30, 8, 7, 3, sig.flipped ? '#22c55e' : '#334155');
        if (sig.waveT > 0) {
          const r = (1 - sig.waveT / 0.7) * 280;
          ring(sig.x, sig.y - 24, r, r, '#38bdf8', Math.max(0, sig.waveT), 3);
        }
      }
      // Boletos dorados exprés
      for (const tkt of M.tickets) {
        if (tkt.scene !== si || tkt.got || !inView(V, tkt.x - 20, tkt.y - 20, tkt.x + 20, tkt.y + 20)) continue;
        const bob = Math.sin(tkt.phase) * 3.5;
        fillRR(tkt.x - 10, tkt.y - 6 + bob, 20, 12, 3, '#facc15');
        fillRR(tkt.x - 7, tkt.y - 3 + bob, 14, 3, 1, '#0f172a', 0.65);
        ring(tkt.x, tkt.y + bob, 13, 9, '#fef08a', 0.45, 1.5);
      }
      // Muelles de andén
      for (const spr of M.springs) {
        if (spr.scene !== si || !inView(V, spr.x - 24, spr.y - 24, spr.x + 24, spr.y + 8)) continue;
        const lift = spr.bounceT > 0 ? 6 : 0;
        fillRR(spr.x - 14, spr.y - 6, 28, 6, 2, '#334155');
        fillRR(spr.x - 12, spr.y - 13 - lift, 24, 6, 3, '#facc15');
        line(spr.x - 6, spr.y - 6, spr.x - 6, spr.y - 12 - lift, '#94a3b8', 1, 2);
        line(spr.x + 6, spr.y - 6, spr.x + 6, spr.y - 12 - lift, '#94a3b8', 1, 2);
      }
      // Aura Tren Exprés L3 + letrero neón en torniquetes activos
      if (P && P.trenExpres) {
        const r = 28 + Math.sin(T * 12) * 4;
        ring(P.x, P.y - 18, r, r, '#38bdf8', 0.8, 2.5);
        ring(P.x, P.y - 18, r + 6, r + 6, '#facc15', 0.5, 1.5);
        fillRR(P.x - 44, P.y - 62, 88, 15, 7, 'rgba(8,22,42,0.84)');
        text('🚇 MI TREN · L3', P.x, P.y - 54.5, 7.8, '#fde047', 'center', 900);
      }
    }
  }

  function drawHuentitanMetroHud(G, T) {
    const HM = G.run && G.run.huentitanMetro;
    if (!HM || !HM.active || G.room || G.state === 'menu') return;
    const si = G.tramo;
    const isB = HM.barranca.scenes.includes(si);
    const isM = HM.metro.scenes.includes(si);
    if (!isB && !isM) return;

    /* V64.2: en px CSS (antes en px del lienzo: en un teléfono con densidad 2 salía a la mitad de tamaño y encimado con
       los recuadros del HUD) y, en la misión 2, debajo del recuadro de Vida Tapatía (antes los dos ocupaban el mismo
       lugar). Con el cartel grande del tramo a la vista se esconde, como el de Vida Tapatía. */
    if (bannerShown()) return;
    const W = cw / dpr, Hcss = ch / dpr, compact = W < 740 || Hcss < 500, gdl = gdlHudBox(G); // V114 horizontal bajo: tira mini
    // En el teléfono, bajo el recuadro de Vida Tapatía va en una sola tira (conteo y barra delgada): ocupa menos pantalla.
    const mini = compact && !!gdl;
    const bw = compact ? Math.min(W - 28, 196) : 228, bh = mini ? 24 : compact ? 42 : 46; // V114
    const bx = Math.round((W - bw) / 2), by = gdl ? gdl.by + gdl.bh + 6 : compact && Hcss > W ? topBoxY(true) : 12;   // V116.2: acostado cabe arriba, entre los dos recuadros; abajo tapaba a Sofía
    ctx.save();
    placa(bx, bw, by, gdl && bajito() ? 7 + gdl.bh * PLACA_K + 4 : null);
    if (isB) {
      const B = HM.barranca, on = B.spiritT > 0;
      fillRR(bx, by, bw, bh, 11, 'rgba(10,28,18,0.82)');
      ctx.strokeStyle = on ? '#fde047' : 'rgba(110,231,183,0.45)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 11); ctx.stroke();
      const row = `🔭 ${B.miradoresFound}/${B.miradores.length}  🌵 ${B.pitayasGot}/${B.pitayas.length}  🔔 ${B.totemsRung}/${B.totems.length}${B.streak > 1 ? '  ×' + B.streak : ''}`;
      text(row, bx + bw / 2, by + (mini ? 10 : 13), compact ? 9.5 : 10.5, '#ecfdf5', 'center', 800);
      const gx = bx + 12, gy = by + (mini ? 19 : compact ? 25 : 28), gw = bw - 24, gh = mini ? 3.5 : 10;
      fillRR(gx, gy, gw, gh, 5, 'rgba(255,255,255,0.16)');
      const frac = on ? Math.max(0, Math.min(1, B.spiritT / 9)) : Math.max(0, Math.min(1, B.charge / 100));
      if (frac > 0.01) fillRR(gx, gy, Math.max(6, gw * frac), gh, 5, on ? '#fde047' : '#34d399');
      if (!mini) text(on ? '★ ¡ESPÍRITU BARRANCA ×2! ★' : '🌿 ESPÍRITU DE LA BARRANCA', bx + bw / 2, gy + 5.2, 7.5, on || frac > 0.68 ? '#062012' : '#ecfdf5', 'center', 900);
    } else if (isM) {
      const M = HM.metro, on = M.expressT > 0;
      fillRR(bx, by, bw, bh, 11, 'rgba(8,18,34,0.84)');
      ctx.strokeStyle = on ? '#facc15' : 'rgba(56,189,248,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 11); ctx.stroke();
      const row = `🎫 ${M.turnstilesPassed}/${M.turnstiles.length}  🚦 ${M.signalsFlipped}/${M.signals.length}  💳 ${M.ticketsGot}/${M.tickets.length}${M.streak > 1 ? '  ×' + M.streak : ''}`;
      text(row, bx + bw / 2, by + (mini ? 10 : 13), compact ? 9.5 : 10.5, '#e0f2fe', 'center', 800);
      const gx = bx + 12, gy = by + (mini ? 19 : compact ? 25 : 28), gw = bw - 24, gh = mini ? 3.5 : 10;
      fillRR(gx, gy, gw, gh, 5, 'rgba(255,255,255,0.16)');
      const frac = on ? Math.max(0, Math.min(1, M.expressT / 9)) : Math.max(0, Math.min(1, M.charge / 100));
      if (frac > 0.01) fillRR(gx, gy, Math.max(6, gw * frac), gh, 5, on ? '#facc15' : '#38bdf8');
      if (!mini) text(on ? '★ ¡TREN EXPRÉS L3 ×2! ★' : '🚇 TREN EXPRÉS LÍNEA 3', bx + bw / 2, gy + 5.2, 7.5, on || frac > 0.68 ? '#071829' : '#e0f2fe', 'center', 900);
    }
    ctx.restore();
  }

  /* V58.7 · Losa de piedra con musgo a flor de agua (orillas del santuario secreto) y su pilar hundido. */
  function drawLosa(p, t) {
    const x = p.x1, y = p.y, w = p.x2 - p.x1;
    hecho('losa|' + x + '|' + w, x, y, -3, -3, w + 3, 71, () => {
    const x0 = x; {
    const x = 0, y = 0;
    fillRect(x + w * 0.3, y + 10, w * 0.4, 60, '#123a4a', 0.55);
    fillRR(x - 2, y + 2, w + 4, 15, 4, '#02121c', 0.45);
    fillRR(x, y, w, 13, 4, '#5f7d86');
    fillRR(x, y, w, 4, 2, '#a8c7c4');
    for (let k = 0; k < Math.floor(w / 18); k++) fillRR(6 + k * 18 + (hash(k, x0 | 0) % 7), y - 2, 9, 4, 2, '#5fae5a', 0.9);
    for (let k = 1; k < 4; k++) line(x + w * k / 4, y + 4, x + w * k / 4 + 3, y + 12, '#33505a', 0.7, 1);
    }
    });
    abreLote();
    for (let k = 0; k < Math.floor(w / 18); k++) {
      const mx = x + 6 + k * 18 + (hash(k, x | 0) % 7), sw = cuant(Math.sin(t * 2 + k) * 2, 0.5);
      hecho('algaLosa|' + sw.toFixed(1), mx + 4, y, -4, 1, 4, 11, () => line(0, 2, sw, 9, '#3f8f45', 0.7, 1.4));
    }
    cierraLote();
  }

  /** Flechita amarilla que late sobre lo que rebota. */
  function picoRebote(cx, y, a) { a = cuant(a, 0.05); hecho('pico|' + a.toFixed(2), cx, y, -7, -9, 7, 1, () => tri(-6, 0, 6, 0, 0, -8, '#ffe27a', a)); }
  function drawAwning(p, t) {
    const x = p.x1, y = p.y, w = p.x2 - p.x1, n = Math.max(3, Math.round(w / 18)), sw = w / n;
    const gdl = p.theme === 'guadalajara';
    const squash = Math.max(0, Math.sin(t * 3 + p.x1)) * 0;
    hecho('toldo|' + w + gdl, x, y, -1, -1, w + 1, 33, () => {
    const x = 0, y = 0;
    line(x + 4, y + 4, x + 4, y + 30, '#2b2f33', 1, 3);
    line(x + w - 4, y + 4, x + w - 4, y + 30, '#2b2f33', 1, 3);
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? '#f4efe4' : gdl ? '#d6453b' : '#2f9a6a';
      ctx.beginPath();
      ctx.moveTo(x + i * sw, y + squash); ctx.lineTo(x + (i + 1) * sw, y + squash);
      ctx.lineTo(x + (i + 1) * sw, y + 12); ctx.quadraticCurveTo(x + (i + 0.5) * sw, y + 18, x + i * sw, y + 12);
      ctx.closePath(); ctx.fill();
    }
    });
    picoRebote(x + w / 2, y - 10, 0.55 + 0.35 * Math.sin(t * 6));
  }

  /* Paloma-trampolín en movimiento: se dibuja aleteando; al caer sobre ella impulsa hacia arriba. */
  function drawPigeon(p, t) {
    const cx = (p.x1 + p.x2) / 2, cy = p.y, w = p.x2 - p.x1;
    const up = cuant((Math.sin(t * 9 + p.x1) * 0.5 + 0.5) * 12, 1);
    fillRR(p.x1 + 5, cy - 4, w - 10, 3, 2, '#ffffff', 0.22 + 0.16 * Math.sin(t * 6 + p.x1)); // halo de impulso
    hecho('paloma|' + w + '|' + up, cx, cy, -w * 0.5 - 2, -15, w * 0.5 + 2, 16, () => {
    const cx = 0, cy = 0;
    tri(cx - 3, cy + 3, cx - w * 0.42, cy - up, cx - 6, cy + 9, '#5f6c84', 0.95);            // ala izquierda
    tri(cx + 3, cy + 3, cx + w * 0.42, cy - up, cx + 6, cy + 9, '#5f6c84', 0.95);            // ala derecha
    tri(cx - w * 0.3, cy + 4, cx - w * 0.5, cy + 2, cx - w * 0.3, cy + 9, '#7e8aa2', 0.95);  // cola
    ellipse(cx, cy + 6, w * 0.3, 8, '#8f9bb0');                                              // cuerpo
    ellipse(cx - w * 0.04, cy + 4, w * 0.26, 6, '#aab5c8');
    circle(cx + w * 0.26, cy + 2, 5, '#9aa6ba');                                             // cabeza
    tri(cx + w * 0.33, cy + 1, cx + w * 0.44, cy + 2.5, cx + w * 0.33, cy + 4, '#e0a24a');   // pico
    circle(cx + w * 0.28, cy + 1, 1.3, '#201a16');                                           // ojo
    });
  }

  function drawSolids(G, V) {
    for (const s of G.world.solids) {
      if (!inView(V, s.x1, s.y1, s.x2, s.y2)) continue;
      const x1 = Math.max(s.x1, V.x1 - 10), x2 = Math.min(s.x2, V.x2 + 10), y1 = Math.max(s.y1, V.y1 - 10), y2 = Math.min(s.y2, V.y2 + 10);
      // `draw: false`: sólido que ya pinta otra capa (orillas de las pozas, roca y meseta del mar pintado).
      if (s.kind === 'street' || s.draw === false) continue;
      if (s.kind === 'metro') continue;   // V64.2: fosos, bocas del túnel y vagones los dibuja drawMetro
      if (s.kind === 'wall') {
        if (!G.room && paintedWorld(G.world)) continue;   // V60.1: ahí el borde lo dibuja drawDepthArt (espejo y sombra)
        /* V60.1 · Guadalajara (mundos por franjas): la cámara se asoma 50 u más allá de los muros y ahí se veía esta
           losa lisa: 77 px a 1280 × 720 en los dos extremos de los 13 tramos. Detrás, el fondo ya está pintado: ahora
           sigue a la vista y se oscurece hacia afuera (0,85 al límite de la cámara). Solo dibujo: el muro sigue igual y
           la cámara también (acercarla al muro cambia qué está «en pantalla» y desvía la partida grabada de la
           campaña, campaign_progress.test.js). */
        if (!G.room) { if (s.side < 0) edgeShade(G, s.x2, Infinity, y1, y2, V, WALL_SHADE); else edgeShade(G, -Infinity, s.x1, y1, y2, V, WALL_SHADE); continue; }
        fillRect(x1, y1, x2 - x1, y2 - y1, '#0c151d');
        fillRect(s.side < 0 ? s.x2 - 8 : s.x1, y1, 8, y2 - y1, '#22323e');
      } else if (s.kind === 'roomwall') {
        /* V76: el marco y el piso sólido del cuarto los dibuja drawRoomFrame con su identidad;
           la losa genérica de antes tapaba ese piso. Solo colisión, sin dibujo. */
        continue;
      } else if (s.kind === 'crate') {
        if (s.broken) continue;
        const w = s.x2 - s.x1, h = s.y2 - s.y1;
        if(G.world.schoolMission&&schoolMaterial('crate',s.x1,s.y1,w,h))continue;
        fillRR(s.x1, s.y1, w, h, 3, '#9b6a3f');
        ctx.strokeStyle = '#5a3a20'; ctx.lineWidth = 3; ctx.beginPath(); ctx.rect(s.x1 + 2, s.y1 + 2, w - 4, h - 4);
        ctx.moveTo(s.x1 + 3, s.y1 + 3); ctx.lineTo(s.x2 - 3, s.y2 - 3); ctx.moveTo(s.x2 - 3, s.y1 + 3); ctx.lineTo(s.x1 + 3, s.y2 - 3); ctx.stroke();
        circle((s.x1 + s.x2) / 2, s.y1 + h / 2, 4, '#d9ff65', 0.5 + 0.3 * Math.sin(G.world.t * 5 + s.x1));
      } else if (s.kind === 'coral') {
        drawCoral(s, V);
      } else if (s.kind === 'barda') {
        if (LIGERO && (s.x2 - s.x1) * (s.y2 - s.y1) < 400000) hecho('barda|' + s.x1 + '|' + s.y1 + '|' + s.y2, 0, 0, s.x1 - 5, s.y1 - 1, s.x2 + 5, s.y2 + 1, () => drawBarda(s, s.x1, s.y1, s.x2, s.y2));
        else drawBarda(s, x1, y1, x2, y2);
      } else if (s.kind === 'arenaGate') {   // V69 rejas de arena de jefe: caen al entrar, suben al vencer
        if (s.openT >= 1) continue;
        const lift = (s.openT || 0) * (s.y2 - s.y1);
        const horiz = (s.x2 - s.x1) > (s.y2 - s.y1) * 3;
        hecho('reja|' + s.x1 + '|' + s.y1 + '|' + Math.round(lift), 0, 0, s.x1 - 3, s.y1 - 3, s.x2 + 3, s.y2 + 3, () => {
        if (horiz) { for (let bx = s.x1 + 4; bx <= s.x2 - 4; bx += 26) line(bx, s.y1 + lift * 0.2, bx, s.y2, '#9fb4c0', 1, 3); line(s.x1, s.y2 - 3, s.x2, s.y2 - 3, '#5d6a72', 1, 4); }
        else { for (let bx = s.x1 + 2; bx <= s.x2 - 2; bx += 5) line(bx, s.y1, bx, s.y2 - lift, '#9fb4c0', 1, 2.4); line(s.x1, s.y1 + 8, s.x2, s.y1 + 8, '#ffd35a', 1, 3); line(s.x1, s.y2 - lift - 6, s.x2, s.y2 - lift - 6, '#5d6a72', 1, 3); }
        });
      } else if (s.kind === 'gate') {
        const h = s.y2 - s.y1, lift = (s.openT || 0) * (h - 6);
        if (s.openT >= 1) continue;
        hecho('porton|' + s.x1 + '|' + s.y1 + '|' + Math.round(lift) + !!s.open, 0, 0, s.x1 - 3, s.y1 - 3, s.x2 + 3, s.y2 + 3, () => {
        for (let bx = s.x1 + 2; bx <= s.x2 - 2; bx += 5) line(bx, s.y1, bx, s.y2 - lift, '#8a97a0', 1, 2.2);
        line(s.x1, s.y1 + 8, s.x2, s.y1 + 8, '#5d6a72', 1, 3);
        line(s.x1, s.y2 - lift - 6, s.x2, s.y2 - lift - 6, '#5d6a72', 1, 3);
        if (!s.open) { fillRR((s.x1 + s.x2) / 2 - 7, s.y1 + h * 0.5 - 6, 14, 12, 3, '#ffd35a'); circle((s.x1 + s.x2) / 2, s.y1 + h * 0.5 - 1, 2, '#3a2a0a'); }
        });
      } else {
        const school = s.theme === 'escuela';
        const losa = (x1, y1, x2, y2, orilla) => {
        fillRect(x1, y1, x2 - x1, y2 - y1, school ? '#3e5566' : '#5a4650');
        fillRect(x1, s.y1, x2 - x1, Math.min(4, s.y2 - s.y1), school ? '#d5e5cb' : '#e7c18c', orilla ? 0.85 : 0);
        for (let bx = s.x1 + 28; bx < s.x2; bx += 28) line(bx, y1 + 4, bx, y2, '#101923', 0.3, 1);
        };
        if (LIGERO && (s.x2 - s.x1) * (s.y2 - s.y1) < 500000) hecho('bloque|' + s.x1 + '|' + s.y1 + '|' + s.x2 + '|' + s.y2, 0, 0, s.x1 - 1, s.y1 - 1, s.x2 + 1, s.y2 + 1, () => losa(s.x1, s.y1, s.x2, s.y2, true));
        else losa(x1, y1, x2, y2, s.y1 >= V.y1 - 10);
      }
    }
  }

  /* V58.6 · Barda de azotea: muro de block aplanado y pintado, con remate de concreto (los vidrios van aparte, en
     drawHazards, porque son el peligro). */
  function drawBarda(s, x1, y1, x2, y2) {
    const w = x2 - x1;
    fillRect(x1, y1, w, y2 - y1, '#d9c7a6');
    fillRect(x1, Math.max(y1, s.y2 - 46), w, s.y2 - Math.max(y1, s.y2 - 46), '#b9554a');   // guardapolvo rojo de la escuela
    fillRect(x1, y1, 4, y2 - y1, '#f1e4cb', 0.75);
    fillRect(x2 - 5, y1, 5, y2 - y1, '#9c8a6c', 0.8);
    for (let by = s.y1 + 22; by < s.y2 - 46; by += 22) line(x1 + 2, by, x2 - 2, by, '#b9a582', 0.45, 1);   // juntas del block
    // V67: juntas verticales alternas, sombra bajo el remate y filo del guardapolvo (deja de leerse como losa plana)
    for (let row = 0, by = s.y1; by < s.y2 - 46; by += 22, row++) for (let bx = x1 + (row % 2 ? 26 : 8); bx < x2 - 4; bx += 36) line(bx, by + 2, bx, Math.min(by + 22, s.y2 - 46), '#b9a582', 0.4, 1);
    if (s.y1 >= y1 - 1) fillRect(x1, s.y1 + 7, w, 9, '#6e5a42', 0.35);
    fillRect(x1, Math.max(y1, s.y2 - 46), w, 3, '#e8a090', 0.85);
    line(x1 + w * 0.3, s.y1 + 30, x1 + w * 0.26, s.y1 + 74, '#9c8a6c', 0.5, 1.4);
    if (s.y1 >= y1 - 1) { fillRect(s.x1 - 4, s.y1, s.x2 - s.x1 + 8, 7, '#8f8578'); fillRect(s.x1 - 4, s.y1, s.x2 - s.x1 + 8, 2, '#cfc6b8'); }
    for (const [fx, fy, r] of [[0.3, 0.42, 9], [0.62, 0.6, 7], [0.45, 0.25, 6]]) circle(s.x1 + (s.x2 - s.x1) * fx, s.y1 + (s.y2 - s.y1) * fy, r, '#c4ae88', 0.35);   // manchas de humedad
  }

  /* ---------- Elementos del mundo ---------- */
  /* V76 · Puertas con sentido por lugar: trampilla, puerta de bodega/caseta/taller, cortina
     metálica, boca de gruta, grieta de roca marina o escotilla de nave, según la identidad
     declarada del cuarto (antes: tapa de alcantarilla en la isla, la Luna y las cascadas).
     La salida va enmarcada con luz y letrero SALIDA desplazado a la izquierda de la puerta,
     para que no quede cortada en el borde ni tras los botones táctiles. */
  const doorPillW = new Map();
  function doorPill(label, cx, y, accent) {
    let w = doorPillW.get(label);
    if (!w) {
      ctx.font = '900 10px system-ui,-apple-system,Segoe UI,sans-serif';
      w = Math.min(230, ctx.measureText(label).width + 26);
      doorPillW.set(label, w);
    }
    fillRR(cx - w / 2, y - 11, w, 22, 7, '#101c24', 0.94);
    ctx.strokeStyle = accent; ctx.globalAlpha = 0.9; ctx.lineWidth = 1.8;
    rr(cx - w / 2, y - 11, w, 22, 7); ctx.stroke(); ctx.globalAlpha = 1;
    text(label, cx, y + 1, 10, '#fff6e0');
    return w;
  }
  function drawRoomDoor(d, G, T, isExit) {
    const idn = roomIdentity(d.identity);
    const style = d.doorStyle || (d.kind === 'trampilla' ? 'trampilla-madera' : 'puerta-bodega-madera');
    const accent = idn ? idn.accent : '#69d7d2';
    const pulse = 0.72 + 0.28 * Math.sin(T * 4 + d.phase);
    const near = G.region === d.region && Math.abs(G.P.x - d.x) < 96 && Math.abs(G.P.y + G.P.h / 2 - d.y) < 80;
    const flat = style.startsWith('trampilla');
    const mouthDoor = style.startsWith('boca-') || style.startsWith('grieta-');
    const hatch = style.startsWith('escotilla');
    const curtain = style.startsWith('cortina');
    ellipse(d.x, d.y - (flat ? 8 : 34), flat ? 30 : 40, flat ? 12 : 42, accent, 0.10 * pulse);
    if (flat) {
      const jardin = style === 'trampilla-jardin';
      fillRR(d.x - 25, d.y - 6, 50, 8, 2.5, jardin ? '#4a6a3e' : style.includes('metal') ? '#54626c' : '#6b4a2e');
      if (jardin) { for (let i = -3; i <= 3; i++) tri(d.x + i * 7 - 3, d.y - 5, d.x + i * 7 + 3, d.y - 5, d.x + i * 7, d.y - 13, '#6ab86a', 0.95);
        circle(d.x - 14, d.y - 9, 3.4, '#c9a0e0'); circle(d.x + 16, d.y - 9, 3.4, '#e8b8f0'); }
      else for (let i = -2; i <= 2; i++) line(d.x + i * 10, d.y - 5, d.x + i * 10, d.y + 1, '#241a10', 0.75, 1.6);
      ring(d.x + 14, d.y - 3, 3.6, 2.4, '#e8dcc4', 0.95, 1.6);
    } else if (mouthDoor) {
      const marina = style.includes('marina') || style.includes('bosque');
      ctx.fillStyle = '#0c1418'; ctx.beginPath();
      ctx.moveTo(d.x - 27, d.y); ctx.lineTo(d.x - 27, d.y - 34);
      ctx.quadraticCurveTo(d.x - 24, d.y - 62, d.x, d.y - 64);
      ctx.quadraticCurveTo(d.x + 24, d.y - 62, d.x + 27, d.y - 34);
      ctx.lineTo(d.x + 27, d.y); ctx.closePath(); ctx.fill();
      ellipse(d.x, d.y - 26, 17, 24, accent, 0.16 + 0.1 * pulse);
      ctx.strokeStyle = marina ? '#3d6a72' : '#4c6058'; ctx.lineWidth = 7; ctx.beginPath();
      ctx.moveTo(d.x - 29, d.y); ctx.lineTo(d.x - 29, d.y - 34);
      ctx.quadraticCurveTo(d.x - 26, d.y - 66, d.x, d.y - 68);
      ctx.quadraticCurveTo(d.x + 26, d.y - 66, d.x + 29, d.y - 34);
      ctx.lineTo(d.x + 29, d.y); ctx.stroke();
      tri(d.x - 34, d.y, d.x - 18, d.y, d.x - 27, d.y - 20, marina ? '#2c545e' : '#3d524c', 0.95);
      tri(d.x + 18, d.y, d.x + 34, d.y, d.x + 27, d.y - 16, marina ? '#2c545e' : '#3d524c', 0.95);
      if (marina) for (let i = 0; i < 3; i++) { const q = (T * 0.55 + i / 3) % 1;
        ring(d.x - 9 + i * 9 + Math.sin(T * 3 + i) * 2, d.y - 8 - q * 42, 1.8 + i * 0.6, 1.8 + i * 0.6, '#dffcff', (1 - q) * 0.85, 1); }
    } else {
      const w = 48, h = 66, x0 = d.x - w / 2, y0 = d.y - h;
      const metal = hatch || style.includes('metal') || style.includes('servicio') || style.includes('tecnica');
      const stone = style.includes('cantera') || style.includes('cripta');
      fillRR(x0 - 5, y0 - 6, w + 10, h + 6, 7, stone ? '#7a6a52' : metal ? '#5c6a76' : '#4a3423');
      fillRR(x0, y0, w, h, 5, curtain ? '#6a767e' : metal ? '#33424e' : stone ? '#4e4438' : '#6b4a2e');
      if (curtain) { for (let ly = y0 + 7; ly < d.y - 4; ly += 8) line(x0 + 3, ly, x0 + w - 3, ly, '#2c343a', 0.75, 2.4);
        fillRect(x0, d.y - 7, w, 5, '#3a444c'); }
      else if (hatch) {
        ring(d.x, d.y - 40, 15, 15, '#9fb4c4', 0.95, 4);
        circle(d.x, d.y - 40, 11, '#101c2c');
        circle(d.x - 4, d.y - 44, 2, '#ffffff', 0.9); circle(d.x + 6, d.y - 36, 1.5, '#ffffff', 0.8);
        ring(d.x, d.y - 15, 8, 8, accent, 0.95, 2.6);
        line(d.x - 8, d.y - 15, d.x + 8, d.y - 15, accent, 0.9, 2.2);
        line(d.x, d.y - 23, d.x, d.y - 7, accent, 0.9, 2.2);
      } else {
        line(d.x, y0 + 4, d.x, d.y - 3, 'rgba(16,12,8,0.8)', 1, 2.6);
        for (const px of [x0 + 7, d.x + 6]) fillRR(px, y0 + 8, w / 2 - 13, 22, 3, 'rgba(255,240,210,0.14)');
        circle(d.x - 6, d.y - 30, 3.2, '#e8dcc4'); circle(d.x + 6, d.y - 30, 3.2, '#e8dcc4');
        if (style === 'puerta-taller') { circle(d.x - 13, y0 + 18, 6, '#c85a7a'); circle(d.x + 13, y0 + 18, 6, '#4fb3a9'); }
        if (style === 'puerta-caseta') { fillRect(x0 + 8, y0 + 8, w - 16, 16, '#bfe0f4', 0.85);
          line(d.x, y0 + 8, d.x, y0 + 24, '#4a3423', 0.9, 2.4); }
      }
      fillRect(x0 + 3, d.y - 3, w - 6, 3, '#ffe9bc', 0.35 + 0.3 * pulse);   // luz bajo la puerta
      ctx.strokeStyle = accent; ctx.globalAlpha = 0.55 + 0.3 * pulse; ctx.lineWidth = 2.2;
      rr(x0 - 5, y0 - 6, w + 10, h + 6, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
    const arrowY = d.y - (flat ? 34 : 84) - pulse * 3;
    tri(d.x - 7, arrowY, d.x + 7, arrowY, d.x, arrowY + 10, accent, 0.92 * pulse);
    if (isExit) doorPill('↓ SALIDA', d.x - 126, d.y - (flat ? 62 : 104), accent);
    else if (near && idn) doorPill('↓ ' + idn.label, d.x, d.y - (flat ? 58 : 100), accent);
  }
  function drawDoors(G, V, T) {
    for (const d of G.world.doors) {
      if (d.x < V.x1 - 60 || d.x > V.x2 + 60 || d.y < V.y1 - 130 || d.y > V.y2 + 30) continue;
      if (d.kind === 'secreto') { drawSecretDoor(d, G, T); continue; }
      if (G.world.schoolMission && (d.schoolEntrance || d.kind === 'salida' && G.room?.schoolArt)) {
        const near = G.region === d.region && Math.abs(G.P.x - d.x) < 80 && Math.abs(G.P.y + G.P.h / 2 - d.y) < 65;
        if (schoolMaterial(d.schoolEntrance ? 'hatch' : 'exit_door', d.x - (d.schoolEntrance ? 34 : 29),
          d.y - (d.schoolEntrance ? 22 : 86), d.schoolEntrance ? 68 : 58, d.schoolEntrance ? 25 : 87)) {
          /* V76: salida escolar enmarcada con luz y letrero que no queda tras los botones. */
          if (!d.schoolEntrance) {
            ellipse(d.x, d.y - 42, 42, 48, '#ffe9bc', 0.14 + 0.06 * Math.sin(T * 4 + d.phase));
            doorPill('↓ SALIDA', d.x - 126, d.y - 104, '#f0d8a0');
          } else if (near) doorPill('↓ ENTRAR', d.x, d.y - 52, '#f0d8a0');
          continue;
        }
      }
      drawRoomDoor(d, G, T, d.kind === 'salida');
    }
  }

  /* V58.7 · Grieta escondida hacia una zona secreta. V76: cada grieta es de su lugar — escolar
     (luz cálida y estrella de gis, no escotilla morada), marina (burbujas) u orbital (escotilla). */
  function drawSecretDoor(d, G, T) {
    const P = G.P, near = P ? Math.max(0, 1 - Math.hypot(P.x - d.x, P.y - d.y) / 200) : 0;
    const k = 0.22 + 0.78 * near, glowA = 0.5 + 0.5 * Math.sin(T * 2.4 + d.phase);
    const sea = d.identity === 'santuario' || d.look === 'submarino';
    const school = d.identity === 'aula_escolar' || d.look === 'escuela';
    const col = sea ? '#7ff6ff' : school ? '#ffd98a' : '#c48bff';
    ellipse(d.x, d.y - 2, 28, 7, col, (0.10 + 0.12 * glowA) * k);
    if (sea) {
      ctx.globalAlpha = (0.45 + 0.45 * glowA) * k; ctx.strokeStyle = col; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(d.x - 17, d.y - 1); ctx.lineTo(d.x - 7, d.y - 5); ctx.lineTo(d.x, d.y);
      ctx.lineTo(d.x + 8, d.y - 5); ctx.lineTo(d.x + 18, d.y - 1); ctx.stroke();
      ctx.globalAlpha = 1;
      for (let i = 0; i < 3; i++) {
        const q = (T * 0.6 + i / 3) % 1;
        ring(d.x - 8 + i * 8 + Math.sin(T * 3 + i) * 2, d.y - 6 - q * 36, 1.6 + i * 0.5, 1.6 + i * 0.5, '#dffcff', (1 - q) * 0.85 * k, 1);
      }
    } else if (school) {
      /* Grieta en el piso de la escuela: luz cálida, estrella de gis y hojas sueltas. */
      ctx.globalAlpha = (0.5 + 0.45 * glowA) * k; ctx.strokeStyle = col; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(d.x - 20, d.y - 1); ctx.lineTo(d.x - 9, d.y - 4); ctx.lineTo(d.x - 2, d.y);
      ctx.lineTo(d.x + 7, d.y - 4); ctx.lineTo(d.x + 20, d.y - 1); ctx.stroke();
      ctx.globalAlpha = 1;
      const sx = d.x + 24, sy = d.y - 16 - glowA * 3;
      ctx.globalAlpha = 0.9 * k; ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = 1.8; ctx.beginPath();
      for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * Math.PI * 4 / 5;
        const px = sx + Math.cos(a) * 7, py = sy + Math.sin(a) * 7;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.closePath(); ctx.stroke(); ctx.globalAlpha = 1;
      fillRR(d.x - 30, d.y - 8, 15, 10, 1.5, '#f2ead8', 0.9 * k);
      fillRR(d.x + 17, d.y - 7, 13, 9, 1.5, '#e8dcc4', 0.85 * k);
      for (let i = 0; i < 3; i++) circle(d.x - 10 + i * 10, d.y - 10 - ((T * 9 + i * 13) % 26), 1.5, '#ffe9bc', 0.7 * k);
    } else {
      ring(d.x, d.y - 2, 19, 5, col, (0.5 + 0.4 * glowA) * k, 1.8);
      ctx.globalAlpha = (0.55 + 0.4 * glowA) * k; ctx.strokeStyle = '#f0dcff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(d.x - 5, d.y - 2); ctx.lineTo(d.x, d.y - 6); ctx.lineTo(d.x + 5, d.y - 2);
      ctx.moveTo(d.x, d.y - 6); ctx.lineTo(d.x, d.y + 1); ctx.stroke();
      ctx.globalAlpha = 1;
      for (let i = 0; i < 2; i++) { const q = (T * 0.9 + i * 0.5) % 1; circle(d.x + (i ? 9 : -9), d.y - 4 - q * 26, 1.6, '#e7c9ff', (1 - q) * k); }
    }
    if (near > 0.55) {
      tri(d.x - 6, d.y - 32 - glowA * 3, d.x + 6, d.y - 32 - glowA * 3, d.x, d.y - 23 - glowA * 3, col, 0.9 * (near - 0.55) / 0.45);
    }
  }

  function drawCheckpoints(G, V, T) {
    for (const cp of G.world.checkpoints) {
      const x = cp.x + (G.world.schoolMission?-32:30), y = cp.y;
      if (x < V.x1 - 30 || x > V.x2 + 30 || y < V.y1 - 80 || y > V.y2 + 10) continue;
      if(G.world.schoolMission&&schoolSign(cp.active?1:0,x,y,78))continue;
      const c = cp.active ? '#d9ff65' : '#5d7f8c';
      if (cp.active) circle(x, y - 60, 18, '#d9ff65', 0.15 + 0.1 * Math.sin(T * 4));
      hecho('parada|' + !!cp.active, x, y, -14, -73, 14, 1, () => {
      line(0, 0, 0, -56, '#9aa5a8', 1, 3);
      fillRR(-13, -72, 26, 22, 5, c);
      fillRR(-8, -68, 16, 10, 2, '#0d2230');
      circle(-5, -55, 2, '#0d2230'); circle(5, -55, 2, '#0d2230');
      });
    }
  }

  function drawMidpoints(G, V, T) {
    for (const cp of G.world.midpoints || []) {
      const x = cp.x, y = cp.y;
      if (x < V.x1 - 30 || x > V.x2 + 30 || y < V.y1 - 90 || y > V.y2 + 10) continue;
      if(G.world.schoolMission&&schoolSign(cp.active?1:0,x,y,96))continue;
      line(x, y, x, y - 62, '#cfd8dc', 1, 3);
      const wave = Math.sin(T * 4 + x) * 3, c = cp.active ? '#69d7d2' : '#5d7f8c';
      ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x + 1, y - 62); ctx.lineTo(x + 30, y - 55 + wave); ctx.lineTo(x + 1, y - 46); ctx.closePath(); ctx.fill();
      if (cp.active) circle(x, y - 64, 12, '#69d7d2', 0.15 + 0.1 * Math.sin(T * 4));
      text('½', x + 13, y - 54 + wave * 0.5, 8, '#062028');
    }
  }

  function drawSigns(G, V) {
    for (const s of G.world.signs) {
      if (s.x < V.x1 - 30 || s.x > V.x2 + 30 || s.y < V.y1 - 60 || s.y > V.y2 + 10) continue;
      if(G.world.schoolMission && (s.busStop||s.id==='school:final:hint'))continue;
      if(G.world.schoolMission && Number.isInteger(s.schoolSign) && schoolSign(s.schoolSign,s.x,s.y,102))continue;
      if (s.busStop) {
        const plz = G.missionId === 'guadalajara';
        hecho('paradaBus|' + plz, s.x, s.y, -43, -120, 43, 1, () => {
        const s = { x: 0, y: 0 };
        line(s.x, s.y, s.x, s.y - 90, '#9aa5a8', 1, 4);
        fillRR(s.x - 26, s.y - 118, 52, 32, 6, '#1d8a6b');
        text('RUTA 6', s.x, s.y - 102, 11, '#ffffff');
        /* V116.3 · El nombre de la plaza flotaba sobre la plataforma de arriba, con un cristal encima, y salía también en la
           Barranca y en la Línea 3. Ahora es una placa en el poste de la parada, y solo donde de verdad es la plaza. */
        if (plz) {
          const plaza = 'PLAZA DE LAS JACARANDAS';
          fillRR(s.x - 41, s.y - 84, 82, 28, 5, '#4a2f6b'); fillRR(s.x - 39.5, s.y - 82.5, 79, 25, 4, '#f4ecdc');
          text(plaza.slice(0, 12), s.x, s.y - 75.5, 7.5, '#4a2f6b'); text(plaza.slice(13), s.x, s.y - 64.5, 10, '#4a2f6b');
        }
        });
        continue;
      }
      hecho('avisoPoste|' + !!s.near, s.x, s.y, -15, -43, 15, 1, () => {
      line(0, 0, 0, -26, '#4a3626', 1, 3);
      fillRR(-14, -42, 28, 20, 3, s.near ? '#d9b27a' : '#a98352');
      text('!', 0, -32, 13, '#2a1a0a');
      });
    }
  }

  /* V58.3 · Corriente marina: en calma casi no se nota; en aviso parpadean flechas en el sentido del arrastre; fuerte,
     estelas blancas veloces y burbujas arrastradas. */
  function drawCurrent(h,V,T){
    const x1=Math.max(h.x1,V.x1),x2=Math.min(h.x2,V.x2),y1=Math.max(h.y1,V.y1),y2=Math.min(h.y2,V.y2);
    if(x2<=x1||y2<=y1)return;
    const k=Math.max(0,h.k||0),warn=h.state==='warn',dir=h.dir||1;
    if(!warn&&k<.06)return;
    ctx.save();ctx.beginPath();ctx.rect(x1,y1,x2-x1,y2-y1);ctx.clip();
    // Advected bubbles at different elevations make the flow direction legible.
    const span=h.x2-h.x1,band=h.y2-h.y1;
    for(let i=0;i<32;i+=LIGERO?2:1){
      const seed=(i*.61803398875)%1,offset=(T*(25+(h.speed||0)*k)*dir+i*span/32);
      const x=h.x1+((offset%span)+span)%span,y=h.y1+band*(.12+.76*seed)+Math.sin(T*2+i)*4;
      if(x<x1-15||x>x2+15||y<y1-10||y>y2+10)continue;
      const alpha=(warn?.36:.14+.48*k)*Math.sin(Math.PI*(y-h.y1)/band),r=cuant(1.4+seed*2.2,.4);
      ctx.globalAlpha=alpha;hecho('burbujita|'+r.toFixed(1),x,y,-r-1,-r-1,r+1,r+1,()=>{ring(0,0,r,r,'#b4edf2',LIGERO?1:alpha,1);circle(-r*.35,-r*.35,.6,'#fff',LIGERO?1:alpha);});ctx.globalAlpha=1;
      if(k>.35){const len=7+11*k;line(x-dir*len,y+1,x-dir*4,y,'#a3dfe8',alpha*.5,1);}
    }
    ctx.restore();
    if(warn||k>.65){const cx=Math.max(x1+18,Math.min(x2-18,(h.x1+h.x2)/2)),cy=(h.y1+h.y2)/2;
      if(cy>=y1&&cy<=y2){ctx.save();ctx.globalAlpha=warn?.88:.52;ctx.fillStyle=warn?'#f5d68b':'#c1f3ef';ctx.beginPath();ctx.moveTo(cx+dir*10,cy);ctx.lineTo(cx-dir*5,cy-6);ctx.lineTo(cx-dir*5,cy+6);ctx.closePath();ctx.fill();ctx.restore();}}
  }
  /* V58.3 · Asteroide: mira roja de aviso con su trayectoria, roca encendida que cae en diagonal y polvo al chocar. */
  function drawAsteroid(h, V, T) {
    const A = NS.Obstacles.ASTEROID;
    if (h.state === 'idle') return;
    if (!inView(V, h.tx - A.run - 40, h.y - A.rise - 60, h.tx + A.run + 40, h.y + 20)) return;
    const sx = h.tx - h.dir * A.run, sy = h.y - 12 - A.rise;
    if (h.state === 'warn') {
      const p = h.t / A.warn, pulse = 0.5 + 0.5 * Math.sin(T * 16);
      // Columna roja sobre la mira y «!»: se ve aunque Sofía esté parada encima.
      fillRect(h.tx - 18, h.y - 140, 36, 140, '#ff3b3b', 0.16 + 0.16 * pulse);
      line(h.tx - 18, h.y - 140, h.tx - 18, h.y, '#ff7a6a', 0.7, 2); line(h.tx + 18, h.y - 140, h.tx + 18, h.y, '#ff7a6a', 0.7, 2);
      circle(h.tx, h.y - 112, 13, '#ff3b3b', 0.95); ring(h.tx, h.y - 112, 13, 13, '#ffffff', 0.9, 2); text('!', h.tx, h.y - 106, 17, '#ffffff');
      ellipse(h.tx, h.y, 26 - 8 * p, 6.5 - 2 * p, '#ff3b3b', 0.18 + 0.2 * pulse);
      ring(h.tx, h.y - 1, 26 - 8 * p, 6.5 - 2 * p, '#ff5a4a', 0.75 + 0.25 * pulse, 2);
      line(h.tx - 34, h.y - 1, h.tx - 14, h.y - 1, '#ff5a4a', 0.8, 2); line(h.tx + 14, h.y - 1, h.tx + 34, h.y - 1, '#ff5a4a', 0.8, 2);
      for (let s = 0; s < 9; s++) { const q = s / 9; if (q < p * 1.2) circle(sx + (h.tx - sx) * q, sy + (h.y - 12 - sy) * q, 1.8, '#ffb08a', 0.5); }
      circle(sx, sy, 7 + 3 * pulse, '#ff9a4a', 0.35); circle(sx, sy, 4, '#ffe3b0', 0.9);
      return;
    }
    if (h.state === 'fall') {
      const p = Math.min(1, h.t / A.fall), r = A.r, ang = T * 5 * h.dir;
      ellipse(h.tx, h.y, 10 + 14 * p, 3 + 2.5 * p, '#000000', 0.15 + 0.25 * p);
      ring(h.tx, h.y - 1, 22, 5.5, '#ff5a4a', 0.6, 1.5);
      // Estela encendida detrás de la roca.
      for (let s = 1; s <= 6; s++) {
        const b = s * 0.05;
        circle(h.rx - h.dir * A.run * b, h.ry - A.rise * b, r * (1 - s * 0.12), s < 3 ? '#ffd27a' : '#ff7a3a', 0.42 - s * 0.06);
      }
      ctx.save(); ctx.translate(h.rx, h.ry); ctx.rotate(ang);
      ctx.beginPath();
      for (let s = 0; s < 9; s++) { const a = s / 9 * Math.PI * 2, rr = r * (0.82 + 0.18 * ((s * 37 + h.seed * 13) % 7) / 6); if (s) ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.moveTo(rr, 0); }
      ctx.closePath(); ctx.fillStyle = '#7a6a5c'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#3a2f28'; ctx.stroke();
      circle(-5, -4, 4, '#5a4c42', 0.9); circle(6, 3, 3, '#5a4c42', 0.9); circle(-1, 7, 2.2, '#5a4c42', 0.9);
      circle(-6, -8, 3, '#c9b49a', 0.6);
      ctx.restore();
      return;
    }
    // Impacto: onda y polvo que se apagan.
    const q = Math.min(1, h.t / A.impact);
    ring(h.tx, h.y - 2, 14 + 46 * q, 4 + 10 * q, '#ffb07a', 0.8 * (1 - q), 3);
    for (let s = 0; s < 6; s++) circle(h.tx + (s - 2.5) * 12 * (0.6 + q), h.y - 6 - 18 * q * ((s % 3) + 1) / 3, 6 + 5 * q, '#b9a58e', 0.45 * (1 - q));
  }

  /* ---------- V64.2 · Metro L3 · Hora pico ----------
     Todo lo del metro se dibuja aquí (drawPlatforms y drawSolids lo saltan: llevan `metro`): el piso de cada vía
     (losa, durmientes, riel y una tira de LEDs del color de su semáforo), los fosos de seguridad (verdes), los huecos de
     bajada (flechas del color de la vía de abajo), las bocas del túnel con su semáforo y cuenta atrás, la vía muerta y
     sus vagones estacionados, la pasarela, los andenes de la cochera y la palanca de maniobra. Los trenes pasan en
     drawHazards (delante de todo esto) y sus luces atraviesan la noche del contrato (drawContractFx). */
  const TREN_LIVERY = {
    ride: { body: '#cfdbe1', light: '#f1f7fa', dark: '#8a9ea8', band: '#1f9cb0', band2: '#ff7340', roof: '#5d6d75' },
    express: { body: '#e2e5e8', light: '#ffffff', dark: '#9aa2a9', band: '#d8283c', band2: '#ffb020', roof: '#7c2a36' },
    maint: { body: '#f2c230', light: '#ffe48a', dark: '#b88c12', band: '#1c1c1c', band2: '#ff7a1a', roof: '#8d6d12' },
    parked: { body: '#8d9ba1', light: '#b3c0c5', dark: '#5f6d73', band: '#3a6a72', band2: '#9c5a3c', roof: '#4c585e' },
    ligero: { body: '#f0e6d4', light: '#fffaf0', dark: '#b8a888', band: '#a8325a', band2: '#e8b84e', roof: '#6e4453' },   // V72 tren ligero tapatío
    ligeroExpress: { body: '#f4ece0', light: '#ffffff', dark: '#a89880', band: '#c2183a', band2: '#ffb020', roof: '#7c2a36' }
  };
  const TREN_GREEN = '#3ee07a', TREN_AMBER = '#ffb020', TREN_RED = '#ff3b3b', TREN_BLUE = '#38bdf8', TREN_GRAY = '#7d8b95';
  /** Luz de una vía según su reloj: [color, encendida]. Verde: libre. Ámbar: aviso (parpadea, más rápido en el último
      segundo). Rojo: pasa el tren. Palanca de la cochera: azul lista, gris enfriándose. */
  function trenLight(h, T) {
    if (h.state === 'pass') return [TREN_RED, true];
    if (h.state === 'warn') return [TREN_AMBER, Math.floor(T * (h.warnT - h.t < 1 ? 12 : 6)) % 2 === 0];
    if (h.state === 'cool') return [TREN_GRAY, true];
    return [h.manual ? TREN_BLUE : TREN_GREEN, true];
  }
  // Pisos y tablones del metro agrupados (el mundo no cambia: se arma una vez por mundo).
  const metroCache = new WeakMap();
  function metroParts(W, M) {
    M = M || W.metro;
    let c = metroCache.get(M);
    if (c) return c;
    const sc = W.scenes[M.scene];
    c = { k: sc.scale || 1, tracks: M.trains.map(() => []), siding: [], catwalks: [], ledges: [], andenes: [], land: new Map() };
    for (const p of W.platforms) {
      if (p.scene !== M.scene || p.region !== 'main' || !p.metro) continue;
      if (p.metro === 'track' && c.tracks[p.track]) c.tracks[p.track].push(p);
      else if (p.metro === 'siding') c.siding.push(p);
      else if (p.metro === 'catwalk') c.catwalks.push(p);
      else if (p.metro === 'ledge') c.ledges.push(p);
      else if (p.metro === 'anden') c.andenes.push(p);
    }
    // Dónde cae Sofía al bajar por cada hueco: el piso o tablón más alto debajo (si es una vía, su tren pinta las flechas).
    for (const sh of M.shafts) {
      let best = null;
      for (const p of W.platforms) {
        if (p.scene !== M.scene || p.region !== 'main' || p.kind === 'train' || p.y <= sh.y + 10 || p.x1 >= sh.x2 || p.x2 <= sh.x1) continue;
        if (!best || p.y < best.y) best = p;
      }
      const train = best && best.metro === 'track' ? M.trains[best.track] : null;
      c.land.set(sh, { train, label: train ? train.label.split(' ·')[0] : best && best.metro === 'siding' ? 'VÍA MUERTA' : best && best.metro === 'ledge' ? 'ANDÉN' : 'ABAJO' });
    }
    metroCache.set(M, c);
    return c;
  }
  /** Franjas de peligro (amarillo y negro) en un rectángulo. */
  function hazardStripes(x, y, w, h, a = 1) {
    if (w <= 0 || h <= 0) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    fillRect(x, y, w, h, '#f2c230', a);
    ctx.globalAlpha = a; ctx.fillStyle = '#16181a';
    for (let sx = x - h; sx < x + w + h; sx += 12) { ctx.beginPath(); ctx.moveTo(sx, y + h); ctx.lineTo(sx + 6, y + h); ctx.lineTo(sx + 6 + h, y); ctx.lineTo(sx + h, y); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  /** Piso de vía: riel a ras del piso (los pies de Sofía y las ruedas quedan encima), durmientes, losa y LEDs de borde. */
  function drawRailBed(x1, x2, y, V, led, ledOn, rust) {
    const a = Math.max(x1, V.x1 - 12), b = Math.min(x2, V.x2 + 12), w = b - a;
    if (w <= 0) return;
    fillRect(a, y + 10, w, 5, '#03070a', 0.55);                                  // sombra bajo la losa
    fillRect(a, y + 2, w, 9, '#46545e');                                          // losa V93 legible
    fillRect(a, y + 3.5, w, 1.2, '#71818c', 0.95);
    for (let x = Math.ceil(a / 16) * 16; x < b - 2; x += 16) fillRect(x, y + 0.6, 8, 3.4, rust ? '#4c3626' : '#40392f');   // durmientes
    fillRect(a, y - 0.4, w, 2.6, rust ? '#7d5f4c' : '#93a5ad');                   // riel
    fillRect(a, y - 0.6, w, 0.9, rust ? '#b08b70' : '#eef6f9', rust ? 0.45 : 0.8);
    if (!led) return;
    for (let x = Math.ceil((a - 8) / 28) * 28 + 8; x < b - 2; x += 28) {
      circle(x, y + 7, 1.8, ledOn ? led : '#2a2f33', ledOn ? 1 : 0.9);
      if (ledOn) circle(x, y + 7, 4.2, led, 0.22);
    }
  }
  /** Semáforo de vía: caja con rojo, ámbar y verde (se enciende el de la vía); `cnt` = cuenta atrás a su lado. */
  function drawSignalHead(x, y, light, on, cnt, T) {
    hecho('semaforo|' + light + on, x, y, -9, -18, 9, 20, () => {
    fillRR(-6.5, -16, 13, 34, 3, '#0c1216');
    fillRR(-5, -14.5, 10, 31, 2.5, '#1b2328');
    const lamps = [[TREN_RED, -9], [TREN_AMBER, 1], [TREN_GREEN, 11]];
    for (const [c, ly] of lamps) {
      const lit = on && c === (light === TREN_BLUE || light === TREN_GRAY ? null : light);
      circle(0, ly, 3.6, lit ? c : '#2c3236', 1);
      if (lit) { circle(0, ly, 7.5, c, 0.28); circle(-1, ly - 1, 1.2, '#ffffff', 0.85); }
    }
    });
    if (cnt != null) {
      fillRR(x - 13, y - 33, 26, 13, 3, '#160b04', 0.92);
      text(cnt, x, y - 26.3, 9, TREN_AMBER, 'center', 900);
    }
  }

  function drawMetro(G, V, T) {
    const W = G.world;
    if (G.room) return;
    const entries = W.rail ? Object.values(W.rail.byScene) : (W.metro ? [W.metro] : []);
    for (const M of entries) drawMetroEntry(G, V, T, M);
  }
  function drawMetroEntry(G, V, T, M) {
    const W = G.world;
    const sc = W.scenes[M.scene];
    if (!sc || sc.endY < V.y1 - 220 || sc.startY > V.y2 + 220) return;
    const C = metroParts(W, M), k = C.k, TR = NS.Obstacles.TREN, P = G.P;
    // V116.4: la vía, los fosos, los andenes y los vagones quietos salen ya hechos, uno por cada estado de su luz.
    const VT = LIGERO ? TODO : V, via = (p, led, on, rust) => hecho('via|' + p.x1 + '|' + p.x2 + '|' + p.y + '|' + (rust ? 'x' : led + on), 0, 0, p.x1 - 2, p.y - 2, p.x2 + 2, p.y + 16, () => drawRailBed(p.x1, p.x2, p.y, VT, led, on, rust));
    // 1) Vías: losa y riel con LEDs del color del semáforo; fosos y huecos de bajada.
    M.trains.forEach((h, ti) => {
      if (h.y < V.y1 - 120 || h.y > V.y2 + 120) return;
      const [lc, lon] = trenLight(h, T);
      for (const p of C.tracks[ti]) if (p.x2 > V.x1 && p.x1 < V.x2) via(p, lc, lon, false);
    });
    for (const p of C.siding) if (p.y > V.y1 - 40 && p.y < V.y2 + 40) {
      via(p, null, false, true);
      // Tope de vía al final de la vía muerta.
      if (p.x1 > V.x1 - 30 && p.x1 < V.x2 + 30) {
        hecho('tope', p.x1, p.y, -3, -31, 18, 1, () => {
        fillRR(-2, -30, 14, 30, 2, '#5a2b25');
        hazardStripes(0, -26, 10, 12, 0.95);
        fillRR(10, -24, 7, 9, 2, '#1d2226');
        });
        circle(p.x1 + 5, p.y - 36, 3, TREN_RED, 0.6 + 0.4 * Math.sin(T * 3));
      }
    }
    for (const pit of M.pits) {
      if (pit.x2 < V.x1 - 20 || pit.x1 > V.x2 + 20 || pit.floorY < V.y1 - 20 || pit.y > V.y2 + 20) continue;
      const h = M.trains[pit.track], warn = h.state === 'warn', wallW = 8 * k, slab = 8 * k, w = pit.x2 - pit.x1, d = pit.floorY - pit.y;
      const ga = warn ? cuant(0.42 + 0.16 * Math.sin(T * 9), 0.04) : 0.24;   // V72 foso, no cartel verde; V93 refugio legible
      hecho('foso|' + pit.x1 + '|' + pit.y + '|' + ga.toFixed(2), 0, 0, pit.x1 - wallW - 1, pit.y - 1, pit.x2 + wallW + 1, pit.floorY + slab + 1, () => {
      fillRect(pit.x1, pit.y, w, d, '#173a30');   // V93 foso-refugio legible, no hueco negro
      fillRect(pit.x1 + 6, pit.y + 6, Math.max(0, w - 12), Math.max(0, d - 12), '#1d463a', 0.85);
      for (let ty = pit.y + 26; ty < pit.floorY - 8; ty += 26) fillRect(pit.x1 + 6, ty, Math.max(0, w - 12), 1.6, '#2c5a4c', 0.7);
      const g = ctx.createLinearGradient(0, pit.floorY, 0, pit.y);
      g.addColorStop(0, `rgba(62,224,122,${ga.toFixed(3)})`); g.addColorStop(1, 'rgba(62,224,122,0)');
      ctx.fillStyle = g; ctx.fillRect(pit.x1, pit.y, w, d);
      for (const [wx, side] of [[pit.x1 - wallW, -1], [pit.x2, 1]]) {
        fillRect(wx, pit.y + 2, wallW, d + slab - 2, '#4a5a60');
        fillRect(side < 0 ? wx + wallW - 1.5 : wx, pit.y + 2, 1.5, d + slab - 2, '#6b7880');
        for (let ly = pit.y + 14; ly < pit.floorY - 4; ly += 18) circle(wx + wallW / 2, ly, 1.4, TREN_GREEN, 0.85);
      }
      fillRect(pit.x1 - wallW, pit.floorY, w + 2 * wallW, slab, '#42525a');
      fillRect(pit.x1, pit.floorY, w, 1.6, TREN_GREEN, 0.85);
      // Peldaños de bajada en la pared del foso.
      for (let ry = pit.y + 14; ry < pit.floorY - 6; ry += 15) fillRect(pit.x1 + 7, ry, 16, 3, '#8a9a92', 0.8);
      // Señal de refugio en el fondo: figura agachada en verde.
      const cx = (pit.x1 + pit.x2) / 2, sy = pit.y + d * 0.62;
      fillRR(cx - 15, sy - 10, 30, 20, 4, '#128a46', 0.95);
      circle(cx - 3, sy - 3.5, 3.2, '#e9fff1');
      fillRR(cx - 7, sy + 0.5, 12, 6.5, 3, '#e9fff1');
      tri(cx + 6, sy - 6, cx + 11, sy - 1, cx + 6, sy + 4, '#e9fff1', 0.9);
      });
      if (warn) {
        const cx = (pit.x1 + pit.x2) / 2;   // ¡aquí! — flecha que rebota sobre el foso mientras dura el aviso (más alta que el cristal del salto)
        const ay = pit.y - 76 - Math.abs(Math.sin(T * 7)) * 8;
        tri(cx - 9, ay, cx + 9, ay, cx, ay + 11, TREN_GREEN, 0.95);
        fillRect(cx - 3.5, ay - 9, 7, 9, TREN_GREEN, 0.95);
      }
    }
    for (const sh of M.shafts) {
      if (sh.x2 < V.x1 - 30 || sh.x1 > V.x2 + 30 || sh.y < V.y1 - 140 || sh.y > V.y2 + 60) continue;
      const land = C.land.get(sh) || { train: null, label: 'ABAJO' }, w = sh.x2 - sh.x1, cx = (sh.x1 + sh.x2) / 2;
      const [ac, aon] = land.train ? trenLight(land.train, T) : [TREN_GREEN, true];
      for (const sx of [sh.x1 - 16, sh.x2]) hecho('rayas16', sx, sh.y + 2, -1, -1, 17, 10, () => hazardStripes(0, 0, 16, 9, 0.95));
      // Flechas hacia abajo del color de la vía donde se cae (ámbar o rojo: ¡ahí viene un tren!).
      for (let i = 0; i < 3; i++) {
        const q = (T * 0.9 + i / 3) % 1, ay = sh.y - 8 + q * 46, aa = (aon ? 0.85 : 0.35) * Math.sin(q * Math.PI);
        ctx.globalAlpha = aa; ctx.strokeStyle = ac; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath(); ctx.moveTo(cx - 13, ay); ctx.lineTo(cx, ay + 10); ctx.lineTo(cx + 13, ay); ctx.stroke();
        ctx.globalAlpha = 1; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
      }
      // Letrero colgante: a qué vía se baja.
      const py = sh.y - (land.train ? land.train.height : TR.height) - 34;
      const lw = Math.min(48, w / 2);
      hecho('bajada|' + land.label + '|' + lw + ac + aon, cx, py, -lw - 2, -27, lw + 2, 16, () => {
      line(-22, -26, -22, 0, '#46525a', 0.9, 1.5); line(22, -26, 22, 0, '#46525a', 0.9, 1.5);
      fillRR(-lw, 0, lw * 2, 15, 3, '#10202b', 0.95);
      fillRect(-lw + 2, 12.5, lw * 2 - 4, 1.5, ac, aon ? 0.95 : 0.4);
      text('↓ ' + land.label, 0, 7.2, 8.5, '#f2f7fa', 'center', 900);
      });
    }
    // 1b) Andenes-refugio y vestíbulo (V72): losa con franja amarilla parpadeante si la vía de
    // abajo avisa, pilares de cantera y letrero de refugio. La franja es el color=estado.
    for (const p of C.andenes) {
      if (p.x2 < V.x1 || p.x1 > V.x2 || p.y < V.y1 - 30 || p.y > V.y2 + 190) continue;
      const x = p.x1, y = p.y, w = p.x2 - p.x1;
      const below = M.trains.filter((h) => h.y > y + 40).sort((a, b) => a.y - b.y)[0];
      const fy = below ? below.y : y + 150, warnBelow = below && below.state === 'warn', blink = warnBelow ? (Math.floor(T * 6) % 2 === 0) : true;
      hecho('anden|' + x + '|' + y + '|' + (warnBelow ? (blink ? 'a' : 'b') : 'c'), 0, 0, x - 1, y - 31, x + w + 1, Math.max(y + 16, fy + 1), () => {
      for (const cx of [x + 26, x + w / 2, x + w - 26]) {
        if (w < 200 && cx === x + w / 2) continue;
        fillRect(cx - 9, y + 12, 18, Math.max(0, fy - y - 12), '#8a7466');
        fillRect(cx - 9, y + 12, 4, Math.max(0, fy - y - 12), '#c9a888', 0.8);
        fillRect(cx - 14, y + 12, 28, 7, '#6e584c');
      }
      fillRect(x, y + 10, w, 5, '#03070a', 0.45);
      fillRR(x, y, w, 13, 2, '#6d7f89');   // V93 andén legible, filo claro pisable
      fillRect(x, y, w, 3, '#d7dee2', 0.95);                       // filo claro pisable
      fillRect(x, y + 4.5, w, 4.5, warnBelow ? (blink ? '#ffb020' : '#7a5a10') : '#f2c230', 0.98);
      for (let dx = x + 5; dx < x + w - 3; dx += 9) circle(dx, y + 6.7, 1.1, '#8a6a10', 0.9);
      fillRect(x, y + 9, w, 4, '#525f68');
      if (w >= 220) {   // letrero de refugio
        const cx = x + w / 2;
        fillRR(cx - 52, y - 30, 104, 17, 3, '#0f5a32', 0.95);
        text('ANDÉN SEGURO', cx, y - 21.5, 9, '#e9fff1', 'center', 900);
        line(cx - 40, y - 13, cx - 40, y, '#46525a', 0.9, 1.5); line(cx + 40, y - 13, cx + 40, y, '#46525a', 0.9, 1.5);
      }
      });
    }
    // 2) Pasarela (rejilla colgada sobre la vía 2) y andenes de la cochera.
    for (const p of C.catwalks) {
      if (p.x2 < V.x1 || p.x1 > V.x2 || p.y < V.y1 - 90 || p.y > V.y2 + 20) continue;
      const x = p.x1, y = p.y, w = p.x2 - p.x1;
      hecho('pasarela|' + x + '|' + y, 0, 0, x - 15, y - 152, x + w + 15, y + 8, () => {
      // V73: viga superior corrida con montantes a la bóveda; los tirantes cuelgan de ella.
      fillRect(x - 14, y - 96, w + 28, 9, '#4d5d66');
      fillRect(x - 14, y - 96, w + 28, 2.5, '#7d99a4', 0.8);
      for (const hx of [x + 8, x + w / 2, x + w - 8]) {
        line(hx, y, hx, y - 87, '#4f5b63', 0.9, 2.5);
        line(hx, y - 96, hx, y - 150, '#46565f', 0.7, 3);
      }
      fillRect(x, y, w, 7, '#5d6d76');
      ctx.save(); ctx.beginPath(); ctx.rect(x, y + 1.5, w, 4.5); ctx.clip();
      ctx.globalAlpha = 0.75; ctx.strokeStyle = '#8d9ba3'; ctx.lineWidth = 1; ctx.beginPath();
      for (let gx = x - 6; gx < x + w; gx += 5) { ctx.moveTo(gx, y + 6); ctx.lineTo(gx + 5, y + 1.5); }
      ctx.stroke(); ctx.restore();
      fillRect(x, y - 0.5, w, 2, '#ffd23f');
      // Barandal bajo del lado de la vía (no estorba: solo dibujo).
      line(x + 2, y - 16, x + w - 2, y - 16, '#7d8b93', 0.75, 1.5);
      for (let bx = x + 4; bx <= x + w - 3; bx += (w - 7) / 4) line(bx, y, bx, y - 16, '#7d8b93', 0.75, 1.5);
      });
    }
    for (const p of C.ledges) {
      if (p.x2 < V.x1 || p.x1 > V.x2 || p.y < V.y1 - 20 || p.y > V.y2 + 130) continue;
      const x = p.x1, y = p.y, w = p.x2 - p.x1, floor = M.trains.filter((h) => h.y > y + 40).sort((a, b) => a.y - b.y)[0] || M.trains.find((h) => h.manual), fy = floor ? floor.y : y + 100;
      hecho('repisa|' + x + '|' + y, 0, 0, x - 1, y - 1, x + w + 1, Math.max(y + 11, fy + 1), () => {
      for (const cx of [x + 16, x + w - 16]) { fillRect(cx - 5, y + 8, 10, fy - y - 8, '#3a434a'); fillRect(cx - 5, y + 8, 2, fy - y - 8, '#5d6a72'); }
      fillRR(x, y, w, 10, 2, '#6a7880');
      fillRect(x, y, w, 2.2, '#c9d2d7', 0.9);
      fillRect(x, y + 2.2, w, 3, '#f2c230');
      for (let dx = x + 3; dx < x + w - 2; dx += 6) circle(dx, y + 3.7, 0.9, '#8a6a10', 0.9);
      });
    }
    // 3) Vagones estacionados de la vía muerta (macizos o con puertas) y su catenaria rota (va en drawHazards).
    for (const car of M.cars) {
      if (car.x2 < V.x1 - 10 || car.x1 > V.x2 + 10 || car.y < V.y1 - 10 || car.top > V.y2 + 10) continue;
      if (car.door) drawDoorCar(car, k, T, P);
      else hecho('vagonQuieto|' + car.x1 + '|' + car.top, 0, 0, car.x1 - 3, car.top - 13, car.x2 + 3, car.y + 2, () => drawTrenCar(car.x1, car.x2, car.top, car.y, TREN_LIVERY.parked, { parked: true, dir: 1, T, seed: 7 }));
    }
    // 4) Bocas del túnel con semáforo (las de la cochera no tienen muro: dintel con boca oscura afuera de la vía).
    for (const s of M.portals) {
      if (!inView(V, s.x1 - 20, s.y1, s.x2 + 20, s.y2)) continue;
      const h = M.trains.find((t) => t.track === s.track);
      if (h) drawPortal(s, h, T);
    }
    for (const h of M.trains) {
      if (!h.lintel || h.y < V.y1 - 160 || h.y > V.y2 + 40) continue;
      for (const side of [-1, 1]) drawLintelMouth(h, side, T);
      if (h.lever) drawLever(h, T, P);
    }
  }

  function drawPortal(s, h, T) {
    const TR = NS.Obstacles.TREN, w = s.x2 - s.x1, y = h.y, inner = s.side < 0 ? s.x2 : s.x1, inw = s.side < 0 ? 1 : -1;
    const mouth = y - h.height - 7, entry = (h.dir > 0) === (s.side < 0);
    hecho('boca|' + s.x1 + '|' + s.y1 + '|' + mouth, 0, 0, s.x1 - 1, Math.min(s.y1, mouth - 10), s.x2 + 1, Math.max(s.y2, y + 3), () => {
    fillRect(s.x1, s.y1, w, s.y2 - s.y1, '#46545e');
    fillRect(s.side < 0 ? s.x2 - 3 : s.x1, s.y1, 3, s.y2 - s.y1, '#66737b');
    fillRect(s.side < 0 ? s.x1 : s.x2 - 4, s.y1, 4, s.y2 - s.y1, '#1d2328', 0.8);
    fillRect(s.x1, mouth, w, y - mouth + 2, '#071216');   // V93 boca oscura legible (peligro)
    hazardStripes(s.x1, mouth - 9, w, 9, 0.95);
    });
    const [lc, lon] = trenLight(h, T);
    // Faros que se acercan por el túnel durante el aviso (solo en la boca por donde entra el tren).
    if (entry && h.state === 'warn') {
      const q = Math.min(1, h.t / Math.max(0.01, h.warnT)), cy = y - h.height * 0.42;
      const g = ctx.createRadialGradient(inner, cy, 2, inner, cy, 26 + 46 * q);
      g.addColorStop(0, `rgba(255,246,200,${(0.25 + 0.6 * q).toFixed(3)})`); g.addColorStop(1, 'rgba(255,246,200,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(inner, cy, 26 + 46 * q, 0, Math.PI * 2); ctx.fill();
      for (const dy of [-8, 8]) circle(inner - inw * 4, cy + dy + 10, 1.5 + 2.2 * q, '#fff6c8', 0.5 + 0.5 * q);
    }
    const hx = inner + inw * 11, hy = mouth - 34;
    line(inner, hy - 10, hx, hy - 10, '#59656d', 1, 3);
    const eta = NS.Obstacles.trainEta(h);
    drawSignalHead(hx, hy, lc, lon, entry && h.state === 'warn' && eta != null ? eta.toFixed(1) : null, T);
  }

  function drawLintelMouth(h, side, T) {
    const TR = NS.Obstacles.TREN, y = h.y, x = side < 0 ? h.x1 : h.x2, out = side, top = y - TR.height - 10;
    hecho('dintel|' + side + '|' + h.height + '|' + Math.round(y - top), x, y, -60, top - y - 17, 60, 11, () => {
    const g = ctx.createLinearGradient(0, 0, out * 46, 0), t0 = top - y;
    g.addColorStop(0, 'rgba(2,4,6,0.96)'); g.addColorStop(1, 'rgba(2,4,6,0)');
    ctx.fillStyle = g; ctx.fillRect(Math.min(0, out * 46), t0, 46, 10 - t0);
    fillRect(Math.min(0, out * 4), t0, 4, 10 - t0, '#2a3237');
    fillRect(Math.min(-out * 8, out * 50), t0 - 16, 58, 16, '#3b454c');
    hazardStripes(Math.min(-out * 8, out * 50), t0 - 6, 58, 6, 0.95);
    });
    const entry = (h.dir > 0) === (side < 0);
    if (entry && h.state === 'warn') {
      const q = Math.min(1, h.t / Math.max(0.01, h.warnT)), cy = y - h.height * 0.42;
      const rg = ctx.createRadialGradient(x, cy, 2, x, cy, 24 + 44 * q);
      rg.addColorStop(0, `rgba(255,220,120,${(0.3 + 0.55 * q).toFixed(3)})`); rg.addColorStop(1, 'rgba(255,220,120,0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(x, cy, 24 + 44 * q, 0, Math.PI * 2); ctx.fill();
    }
    // Sin tren a la vista la vía está libre (verde) aunque la palanca se esté enfriando.
    const [lc, lon] = h.state === 'pass' || h.state === 'warn' ? trenLight(h, T) : [TREN_GREEN, true], eta = NS.Obstacles.trainEta(h);
    drawSignalHead(x - out * 16, top - 34, lc, lon, entry && h.state === 'warn' && eta != null ? eta.toFixed(1) : null, T);
  }

  /** Palanca de maniobra: lista (azul, inclinada a la izquierda), jalada (gira a la derecha), en aviso o paso (rojo
      intermitente) y enfriándose (vuelve sola a su lugar con un anillo de progreso). */
  function drawLever(h, T, P) {
    const L = h.lever, x = L.x, y = L.y;
    let ang;
    if (h.state === 'ready' || h.state === 'idle') ang = -0.72 + 0.05 * Math.sin(T * 4);
    else if (h.state === 'cool') ang = 0.72 - 1.44 * Math.min(1, h.t / Math.max(0.01, h.dur));
    else ang = -0.72 + 1.44 * Math.min(1, L.pullT / 0.16);
    fillRect(x - 30, y - 60, 60, 13, '#122028', 0.92);
    fillRect(x - 30, y - 47.5, 60, 1.5, '#f2c230', 0.9);
    text('MANIOBRAS', x, y - 53.2, 8, '#f2c230', 'center', 900);
    const px = x, py = y - 20, ex = px + Math.sin(ang) * 30, ey = py - Math.cos(ang) * 30;
    line(px, py, ex, ey, '#c7d0d5', 1, 4.5);
    line(px, py, ex, ey, '#7e8a91', 1, 1.5);
    circle(ex, ey, 6, '#e5483a'); circle(ex - 1.8, ey - 1.8, 1.8, '#ffd0c8', 0.9);
    fillRR(x - 15, y - 24, 30, 24, 4, '#262e34');
    fillRect(x - 15, y - 24, 30, 3, '#56616a');
    hazardStripes(x - 13, y - 9, 26, 6, 0.95);
    circle(px, py, 4, '#4d5960');
    const [lc] = trenLight(h, T);
    const lit = h.state === 'warn' || h.state === 'pass' ? Math.floor(T * 8) % 2 === 0 : true;
    const lamp = h.state === 'warn' || h.state === 'pass' ? TREN_RED : lc;
    circle(x + 9, y - 16, 3, lit ? lamp : '#30363a');
    if (lit) circle(x + 9, y - 16, 7, lamp, 0.3);
    if (h.state === 'cool') {
      const q = Math.min(1, h.t / Math.max(0.01, h.dur));
      ctx.globalAlpha = 0.9; ctx.strokeStyle = TREN_BLUE; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(x, y - 20, 22, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * q); ctx.stroke(); ctx.globalAlpha = 1;
    }
    // Invitación a patearla cuando está lista y Sofía anda cerca.
    if ((h.state === 'ready') && P && !P.dead && Math.abs(P.x - x) < 190 && Math.abs(P.y + P.h / 2 - y) < 120) {
      const b = Math.abs(Math.sin(T * 5)) * 5, ty = y - 82 - b;
      fillRR(x - 34, ty - 9, 68, 18, 9, '#0b2433', 0.94);
      ctx.globalAlpha = 0.95; ctx.strokeStyle = TREN_BLUE; ctx.lineWidth = 1.5; rr(x - 34, ty - 9, 68, 18, 9); ctx.stroke(); ctx.globalAlpha = 1;
      text('¡PATÉALA!', x, ty + 0.5, 9, '#e8f7ff', 'center', 900);
      tri(x - 5, ty + 9, x + 5, ty + 9, x, ty + 15, '#0b2433', 0.94);
      ring(x, y - 20, 26 + b * 0.6, 26 + b * 0.6, TREN_BLUE, 0.35, 2);
    }
  }

  /** Un vagón visto de lado, de x1 a x2, techo en `top` y rieles en `bot`. o: { head, tail, dir, ride, express, manual,
      parked, T, seed, roll } — `head`: lleva cabina al frente (lado `dir`); `roll`: giro de las ruedas (rad). */
  function drawTrenCar(x1, x2, top, bot, L, o) {
    const w = x2 - x1, H = bot - top, T = o.T, dir = o.dir || 1, seed = o.seed || 0;
    const bodyTop = top + 6, bodyBot = bot - 15;
    // Bogies y ruedas (giran con el avance).
    for (const bc of [x1 + w * 0.18, x2 - w * 0.18]) {
      fillRR(bc - 19, bot - 15, 38, 8, 3, '#1b2328');
      for (const wx of [bc - 11, bc + 11]) {
        circle(wx, bot - 6.2, 6.2, '#11171b'); circle(wx, bot - 6.2, 3.2, '#77878f');
        const a = o.roll || 0;
        if (!o.hecho) line(wx, bot - 6.2, wx + Math.cos(a) * 5.5, bot - 6.2 + Math.sin(a) * 5.5, '#3c474d', 1, 1.4);
      }
      if (!o.hecho && o.express && Math.sin(T * 47 + bc) > 0.55) circle(bc - dir * 18, bot - 2, 2.2, '#ffd670', 0.9);
    }
    fillRect(x1 + 6, bodyBot - 2, w - 12, 8, '#202a30');                       // bajos
    // Caja: cuerpo, brillo de techo y sombra inferior.
    fillRR(x1, bodyTop, w, bodyBot - bodyTop, 7, '#11191e');
    fillRR(x1 + 1.5, bodyTop + 1.5, w - 3, bodyBot - bodyTop - 3, 6, L.body);
    fillRR(x1 + 2, bodyTop + 2, w - 4, 7, 4, L.light, 0.9);
    fillRect(x1 + 2, bodyBot - 9, w - 4, 6, L.dark, 0.85);
    // Techo: plataforma de rejilla con orilla amarilla (se puede pisar) / exprés con franjas rojas (no) / mantenimiento.
    if (o.ride) {
      fillRect(x1 + 4, top, w - 8, 6.5, L.roof);
      for (let rx = x1 + 8; rx < x2 - 8; rx += 7) fillRect(rx, top + 1.8, 3.5, 2.2, '#8fa1aa', 0.8);
      for (let rx = x1 + 6; rx < x2 - 10; rx += 14) fillRect(rx, top - 0.6, 7, 1.6, '#ffd23f', 0.95);
    } else if (o.express) {
      fillRR(x1 + 6, top + 1, w - 12, 6, 3, L.roof);
      for (let rx = x1 + 10; rx < x2 - 14; rx += 16) tri(rx, top + 6.5, rx + 6, top + 1.2, rx + 12, top + 6.5, '#ffffff', 0.85);
    } else {
      fillRR(x1 + 6, top + 1, w - 12, 6, 3, L.roof);
      if (o.manual) {
        const bx = x1 + w / 2, rot = T * 9;
        fillRR(bx - 5, top - 5, 10, 7, 2, '#3b2a0a');
        circle(bx, top - 6, 4, '#ff8a1a', 0.95);
        if (!o.hecho) { ctx.globalAlpha = 0.35; ctx.fillStyle = '#ffb347'; ctx.beginPath();
        ctx.moveTo(bx, top - 6); ctx.arc(bx, top - 6, 26, rot, rot + 0.7); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; }
      }
    }
    // Ventanas: en hora pico van llenas (siluetas); el vagón estacionado, oscuro.
    const d1 = x1 + w * 0.27, d2 = x1 + w * 0.73, dw = 17, wy = bodyTop + 9, wh = Math.round(H * 0.27);   // V72 vagón alto: ventana a escala
    const panes = [[x1 + 9, d1 - dw / 2 - 4], [d1 + dw / 2 + 4, d2 - dw / 2 - 4], [d2 + dw / 2 + 4, x2 - 9]];
    if (o.head) { if (dir > 0) panes[2][1] -= 16; else panes[0][0] += 16; }
    panes.forEach(([a, b], pi) => {
      if (b - a < 6) return;
      fillRR(a, wy, b - a, wh, 3, '#13242d');
      fillRR(a + 1.5, wy + 1.5, b - a - 3, wh - 3, 2, o.parked ? '#24343c' : '#cde9ef', o.parked ? 1 : 0.9);
      if (!o.parked) {
        for (let px = a + 5, n = 0; px < b - 4; px += 9 + (hash(seed * 7 + pi, n) % 5), n++) {
          if (hash(seed + pi * 3, n) % 4 === 0) continue;
          const hh = 4 + (hash(n, seed + pi) % 3), shirt = ['#2b4a5a', '#5a2b3a', '#2d3d2a', '#4b3a63', '#5e4a2b'][hash(pi, n + seed) % 5];
          circle(px, wy + wh - 11 - hh * 0.4, 3.4, '#1d2a31', 0.92);
          fillRR(px - 4.5, wy + wh - 8 - hh * 0.2, 9, 9, 3, shirt, 0.92);
        }
        line(a + 2, wy + 4, b - 2, wy + 4, '#ffffff', 0.35, 1.2);                     // reflejo
        for (let sx = a + 6; sx < b - 3; sx += 12) line(sx, wy + 1.5, sx, wy + 5, '#5b6c74', 0.6, 1);   // agarraderas
      } else {
        line(a + 3, wy + wh - 4, b - 6, wy + 4, '#3c4e57', 0.8, 1.2);
      }
    });
    // Puertas.
    for (const dx of [d1, d2]) {
      fillRR(dx - dw / 2, bodyTop + 5, dw, bodyBot - bodyTop - 6, 2, '#11191e');
      fillRR(dx - dw / 2 + 1.5, bodyTop + 6.5, dw - 3, bodyBot - bodyTop - 9, 1.5, L.dark);
      fillRect(dx - 0.6, bodyTop + 6.5, 1.2, bodyBot - bodyTop - 9, '#11191e', 0.7);
      fillRR(dx - dw / 2 + 3, wy + 1, 4.5, 14, 1.5, o.parked ? '#24343c' : '#bfe2ea');
      fillRR(dx + 1.5, wy + 1, 4.5, 14, 1.5, o.parked ? '#24343c' : '#bfe2ea');
      fillRect(dx - dw / 2 + 1, bodyTop + 5, 1.5, bodyBot - bodyTop - 6, '#ffd23f', o.parked ? 0.35 : 0.85);
    }
    // Franjas de la librea y letrero.
    fillRect(x1 + 2, wy + wh + 3, w - 4, 6, L.band);
    fillRect(x1 + 2, wy + wh + 9.5, w - 4, 2.4, L.band2);
    for (const dx of [d1, d2]) fillRect(dx - dw / 2, wy + wh + 3, dw, 9, L.dark);
    const mid = (d1 + d2) / 2;
    if (o.express) text('EXPRÉS', mid, wy + wh + 6.2, 6, '#ffffff', 'center', 900);
    else if (o.manual) text('MANTENIMIENTO', mid, wy + wh + 6.2, 5.6, '#ffe48a', 'center', 900);
    else if (o.parked) { fillRR(mid - 30, bodyTop + 1.5, 60, 7, 2, '#0d0f10'); text('FUERA DE SERVICIO', mid, bodyTop + 5.2, 5, '#ffb547', 'center', 900); }
    else text(o.livery === 'ligero' ? 'TREN LIGERO' : 'L3', mid, wy + wh + 6.2, o.livery === 'ligero' ? 7.5 : 6.5, '#ffffff', 'center', 900);
    if (o.parked) {   // grafiti y óxido del vagón olvidado
      ctx.globalAlpha = 0.75; ctx.strokeStyle = '#ff5fa8'; ctx.lineWidth = 2.2; ctx.beginPath();
      ctx.moveTo(x1 + w * 0.36, bodyBot - 6); ctx.quadraticCurveTo(x1 + w * 0.42, bodyBot - 18, x1 + w * 0.47, bodyBot - 8); ctx.quadraticCurveTo(x1 + w * 0.52, bodyBot - 1, x1 + w * 0.6, bodyBot - 13); ctx.stroke();
      ctx.strokeStyle = '#7dfc9a'; ctx.beginPath(); ctx.moveTo(x1 + w * 0.62, bodyBot - 5); ctx.lineTo(x1 + w * 0.66, bodyBot - 15); ctx.lineTo(x1 + w * 0.7, bodyBot - 5); ctx.stroke();
      ctx.globalAlpha = 1;
      for (let i = 0; i < 5; i++) circle(x1 + w * (0.1 + 0.19 * i), bodyBot - 3 - (i % 2) * 3, 2 + (i % 3), '#7a4a2c', 0.45);
    }
    // Cabina al frente: parabrisas inclinado, faros y letrero de destino.
    if (o.head) {
      const fx = dir > 0 ? x2 : x1, s = -dir;   // s: hacia adentro del vagón
      ctx.fillStyle = '#11191e'; ctx.beginPath();
      ctx.moveTo(fx, bodyTop + 14); ctx.lineTo(fx + s * 4, bodyTop + 3); ctx.lineTo(fx + s * 20, bodyTop + 3); ctx.lineTo(fx + s * 20, wy + wh); ctx.lineTo(fx, wy + wh); ctx.closePath(); ctx.fill();
      ctx.fillStyle = o.manual ? '#3a3a2a' : '#7fd3e0'; ctx.beginPath();
      ctx.moveTo(fx + s * 1.8, bodyTop + 14); ctx.lineTo(fx + s * 5, bodyTop + 5); ctx.lineTo(fx + s * 18, bodyTop + 5); ctx.lineTo(fx + s * 18, wy + wh - 2); ctx.lineTo(fx + s * 1.8, wy + wh - 2); ctx.closePath(); ctx.fill();
      line(fx + s * 6, bodyTop + 8, fx + s * 15, bodyTop + 8, '#ffffff', 0.55, 1.2);
      fillRR(Math.min(fx + s * 6, fx + s * 18), bodyTop - 1, 12, 5, 1.5, '#0d0f10');
      text(o.manual ? '⚠' : o.livery === 'ligero' ? 'TL' : 'L3', fx + s * 12, bodyTop + 1.6, 4.6, TREN_AMBER, 'center', 900);
      if (o.manual) hazardStripes(Math.min(fx, fx + s * 12), bodyBot - 14, 12, 12, 0.95);
      for (const ly of [bodyBot - 7, bodyBot - 13]) {
        circle(fx + s * 3.5, ly, ly === bodyBot - 7 ? 3.4 : 2.4, '#fff6c2');
        circle(fx + s * 3.5, ly, 7, '#fff6c2', 0.28);
      }
      // Pantógrafo sobre la cabina, con chispa de vez en cuando.
      const pxx = fx + s * w * 0.3;
      line(pxx - 9, top + 1, pxx + 2, top - 10, '#7f98a3', 0.95, 1.8);
      line(pxx + 9, top + 1, pxx - 2, top - 10, '#7f98a3', 0.95, 1.8);
      line(pxx - 9, top - 10, pxx + 9, top - 10, '#cde2eb', 0.95, 2);
      if (!o.parked && !o.hecho && Math.sin(T * 43 + x1 * 0.08) > 0.8) circle(pxx, top - 11, 3.8, '#aef5ff', 0.95);
    }
    if (o.tail) {
      const rx = dir > 0 ? x1 : x2, s = dir;   // s: hacia adentro desde la cola
      for (const ly of [bodyBot - 8, bodyBot - 14]) { circle(rx + s * 3.5, ly, 2.4, '#ff4545'); circle(rx + s * 3.5, ly, 6, '#ff4545', 0.25); }
    }
  }

  /** Vagón estacionado con puertas: se cruza por dentro (interior detrás de Sofía), techo macizo y una puerta en cada
      punta que abre y cierra (luz verde abierta, ámbar con la campanita, roja cerrada). */
  function drawDoorCar(car, k, T, P) {
    const TR = NS.Obstacles.TREN, L = TREN_LIVERY.parked, x1 = car.x1, x2 = car.x2, top = car.top, fy = car.y, w = x2 - x1;
    const roofH = 10 * k, doorW = 10 * k, d = car.door;
    const open = d ? d.open : true, t = d ? d.t : 9;
    const q = cuant(open ? Math.min(1, t / 0.25) : 1 - Math.min(1, t / 0.25), 0.25);   // 1 = abierta del todo
    const chime = d && open && t >= TR.doorOpen - TR.chime, lc = chime ? (Math.floor(T * 10) % 2 === 0 ? TREN_AMBER : '#3a2a0a') : open ? TREN_GREEN : TREN_RED;
    hecho('vagon07|' + x1 + '|' + top + '|' + q + lc, 0, 0, x1 - 6, top - 1, x2 + 6, fy + 1, () => {
    // Interior: pared del fondo, ventanas al túnel, asientos, tubos y luz de techo.
    fillRect(x1 + doorW, top + roofH, w - 2 * doorW, fy - top - roofH, '#8fa4ae');
    fillRect(x1 + doorW, top + roofH, w - 2 * doorW, 8, '#e9f6fb', 0.95);
    for (let lx = x1 + doorW + 10; lx < x2 - doorW - 16; lx += 34) fillRect(lx, top + roofH + 2, 22, 3, '#ffffff');
    const wy = top + roofH + 14, wh = 24;
    for (let wx = x1 + doorW + 8; wx < x2 - doorW - 20; wx += 38) {
      fillRR(wx, wy, 28, wh, 3, '#0f1c22');
      fillRR(wx + 2, wy + 2, 24, wh - 4, 2, '#1d3540');
      line(wx + 4, wy + wh - 4, wx + 20, wy + 4, '#3d6878', 0.7, 1.2);
    }
    fillRect(x1 + doorW + 2, wy + wh + 4, w - 2 * doorW - 4, 5, '#2b2f63', 0.9);              // mapa de la línea
    for (let mx = x1 + doorW + 12; mx < x2 - doorW - 8; mx += 22) circle(mx, wy + wh + 6.5, 1.8, '#ffd23f');
    fillRect(x1 + doorW + 4, fy - 20, w - 2 * doorW - 8, 9, '#1f5fa0');                      // asientos
    fillRect(x1 + doorW + 4, fy - 20, w - 2 * doorW - 8, 2.2, '#4f8fd0');
    for (let sx = x1 + doorW + 10; sx < x2 - doorW - 6; sx += 26) fillRect(sx, fy - 11, 3, 11, '#26343b');
    for (let px = x1 + doorW + 22; px < x2 - doorW - 14; px += 46) line(px, top + roofH + 9, px, fy - 20, '#f2c230', 0.95, 2.4);
    fillRect(x1 + doorW, fy - 3, w - 2 * doorW, 3, '#2b3136');                                // piso de hule
    // Techo del vagón (macizo).
    fillRR(x1, top, w, roofH + 2, 4, '#11191e');
    fillRR(x1 + 1.5, top + 1.5, w - 3, roofH - 1, 3, L.body);
    fillRect(x1 + 2, top + 1.5, w - 4, 2.5, L.light, 0.9);
    text('VAGÓN 07', (x1 + x2) / 2, top + roofH / 2 + 1, 5.4, '#2b1a08', 'center', 900);   // V73 rótulo sin recorte
    // Puertas: se pliegan hacia la orilla al abrir (animación de 0,25 s); luz sobre cada una.
    for (const side of [-1, 1]) {
      const ox = side < 0 ? x1 : x2 - doorW, dh = fy - top - roofH;
      fillRect(ox, top + roofH, doorW, dh, '#0f171b', 0.35 + 0.65 * (1 - q));
      const pw = doorW * (1 - 0.7 * q), px = side < 0 ? ox : ox + doorW - pw;
      fillRR(px, top + roofH, pw, dh, 1.5, L.dark);
      fillRect(px + pw * 0.2, top + roofH + 10, pw * 0.6, 18, '#24343c', 0.9 * (1 - q * 0.6));
      fillRect(side < 0 ? ox + doorW - 1.5 : ox, top + roofH, 1.5, dh, '#ffd23f', 0.9);
      circle(ox + doorW / 2, top + roofH + 4, 2.6, lc);
      if (lc !== '#3a2a0a') circle(ox + doorW / 2, top + roofH + 4, 6, lc, 0.3);
      // Ruedas a los extremos (el piso del vagón es el de la vía muerta).
      circle(ox + doorW / 2 + side * 8, fy - 5, 5, '#11171b'); circle(ox + doorW / 2 + side * 8, fy - 5, 2.4, '#6b7a82');
    }
    });
    // Cuenta de la campanita sobre la puerta más cercana a Sofía (aviso de cierre).
    if (chime && P && Math.abs(P.y + P.h / 2 - fy) < 80 && P.x > x1 - 120 && P.x < x2 + 120) {
      const cx = Math.abs(P.x - x1) < Math.abs(P.x - x2) ? x1 + doorW / 2 : x2 - doorW / 2;
      text('¡CIERRAN!', cx, top - 8, 8, TREN_AMBER, 'center', 900);
    }
  }

  /** El tren que pasa: vagones de la trompa a la cola, recortados a las bocas del túnel; haz de faros adelante. */
  function drawTren(h, V, T) {
    const span = NS.Obstacles.trainSpan(h);
    if (!span) return;
    const TR = NS.Obstacles.TREN, top = h.y - h.height, bot = h.y;
    if (!inView(V, span.x1 - 160, top - 40, span.x2 + 160, bot + 8)) return;
    const L = h.manual ? TREN_LIVERY.maint : h.livery === 'ligero' ? (h.express ? TREN_LIVERY.ligeroExpress : TREN_LIVERY.ligero) : h.express ? TREN_LIVERY.express : TREN_LIVERY.ride, dir = h.dir;
    ctx.save();
    ctx.beginPath(); ctx.rect(h.x1, top - 44, h.x2 - h.x1, h.height + 56); ctx.clip();
    // Haz de los faros por delante de la trompa (dentro del túnel).
    const front = h.x;
    if (front > V.x1 - 220 && front < V.x2 + 220) {
      const g = ctx.createLinearGradient(front, 0, front + dir * 150, 0);
      g.addColorStop(0, 'rgba(255,248,205,0.28)'); g.addColorStop(1, 'rgba(255,248,205,0)');
      ctx.fillStyle = g; ctx.beginPath();
      ctx.moveTo(front, bot - 24); ctx.lineTo(front + dir * 150, bot - 54); ctx.lineTo(front + dir * 150, bot + 2); ctx.lineTo(front, bot - 6);
      ctx.closePath(); ctx.fill();
    }
    const roll = h.x / 6.2;   // las ruedas ruedan: ángulo = avance / radio
    const carLen = h.car || TR.car;
    for (let i = 0; i < h.cars; i++) {
      const off = i * (carLen + TR.gap), c1 = dir > 0 ? front - off - carLen : front + off, c2 = c1 + carLen;
      if (c2 < V.x1 - 20 || c1 > V.x2 + 20 || c2 < h.x1 || c1 > h.x2) continue;
      const o = { head: i === 0, tail: i === h.cars - 1, dir, ride: h.ride, express: h.express, manual: h.manual, livery: h.livery, T, seed: i + h.track * 5, roll };
      if (!LIGERO) drawTrenCar(c1, c2, top, bot, L, o);
      else {   // V116.4: cada vagón ya hecho; lo que gira y chispea va encima
        o.hecho = true;
        hecho('vagon|' + L.body + L.band + dir + (o.head ? 'c' : '') + (o.tail ? 'f' : '') + o.seed + '|' + carLen + '|' + h.height, c1, bot, -10, -h.height - 13, carLen + 10, 2, () => drawTrenCar(0, carLen, -h.height, 0, L, o));
        for (const bc of [c1 + carLen * 0.18, c2 - carLen * 0.18]) {
          for (const wx of [bc - 11, bc + 11]) line(wx, bot - 6.2, wx + Math.cos(roll) * 5.5, bot - 6.2 + Math.sin(roll) * 5.5, '#3c474d', 1, 1.4);
          if (o.express && Math.sin(T * 47 + bc) > 0.55) circle(bc - dir * 18, bot - 2, 2.2, '#ffd670', 0.9);
        }
        if (o.manual) { const bx = c1 + carLen / 2, rot = T * 9; ctx.globalAlpha = 0.35; ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.moveTo(bx, top - 6); ctx.arc(bx, top - 6, 26, rot, rot + 0.7); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1; }
      }
      if (i < h.cars - 1) {   // fuelle entre vagones
        const gx = dir > 0 ? c1 - TR.gap : c2;
        hecho('fuelle|' + h.height, gx, bot, -1, 11 - h.height, TR.gap + 1, -17, () => {
        fillRect(-1, 12 - h.height, TR.gap + 2, h.height - 30, '#141c21');
        for (let fy2 = 15 - h.height; fy2 < -20; fy2 += 5) line(0, fy2, TR.gap, fy2, '#2c373e', 1, 1);
        });
      }
    }
    // Estela de aire detrás de la cola (el exprés deja más).
    const tail = dir > 0 ? span.a : span.b, n = h.express ? 9 : h.livery === 'ligero' ? 6 : 3;   // V72 viento/estela
    for (let i = 1; i <= n; i++) {
      const ly = top + 10 + i * (h.height - 24) / (n + 1), len = 26 + ((i * 37) % 30);
      line(tail - dir * (6 + i * 3), ly, tail - dir * (6 + i * 3 + len), ly, '#bfe9f5', 0.42 - i * 0.05, 2);
    }
    ctx.restore();
  }

  /** Catenaria rota sobre el vagón estacionado (peligro 'spark', aspecto 'catenaria'): el hilo de contacto se cortó y
      sus dos puntas cuelgan sobre el techo. Apagado chisporrotea poco; en aviso saltan chispas; con corriente, arcos
      eléctricos de punta a punta (la zona que lastima: de x1 a x2 y 26 u sobre el techo). */
  function drawCatenaria(h, T) {
    const on = h.state === 'on', warn = h.state === 'warn', y = h.y, wy = y - 68, my = y - 88;
    const Lx = h.x1 - 150, Rx = h.x2 + 150, bl = h.x1 + 6, br = h.x2 - 6;
    line(Lx, my, Rx, my, '#56626a', 0.85, 1.5);                                    // cable mensajero
    for (let x = Lx + 18; x < Rx; x += 36) if (x < bl - 20 || x > br + 20) line(x, my, x, wy, '#56626a', 0.75, 1);
    ctx.globalAlpha = 1; ctx.strokeStyle = '#1f262b'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(Lx, wy); ctx.lineTo(bl - 24, wy); ctx.quadraticCurveTo(bl + 2, wy + 6, bl + 2, y - 6); ctx.lineTo(bl + 16, y - 1.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(Rx, wy); ctx.lineTo(br + 24, wy); ctx.quadraticCurveTo(br - 2, wy + 6, br - 2, y - 6); ctx.lineTo(br - 16, y - 1.5); ctx.stroke();
    ctx.lineCap = 'butt';
    // Letrero de alta tensión colgado del mensajero.
    const sx = (h.x1 + h.x2) / 2;
    line(sx - 8, my, sx - 8, my + 12, '#56626a', 0.9, 1); line(sx + 8, my, sx + 8, my + 12, '#56626a', 0.9, 1);
    tri(sx - 11, my + 30, sx + 11, my + 30, sx, my + 11, '#f2c230');
    tri(sx - 8, my + 28, sx + 8, my + 28, sx, my + 14.5, '#1b1b1b');
    ctx.globalAlpha = 1; ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 1.4; ctx.beginPath();
    ctx.moveTo(sx + 1.5, my + 17); ctx.lineTo(sx - 2, my + 22); ctx.lineTo(sx + 1.5, my + 22); ctx.lineTo(sx - 1.5, my + 27); ctx.stroke();
    // Puntas: chispean siempre un poco; en aviso, mucho.
    for (const ex of [bl + 16, br - 16]) {
      const n = warn ? 4 : on ? 2 : (Math.sin(T * 7 + ex) > 0.85 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const a = hash(i + Math.floor(T * 24), ex | 0) / 997 * Math.PI * 2, r = 3 + (hash(i, Math.floor(T * 30)) % 9);
        line(ex, y - 2, ex + Math.cos(a) * r, y - 2 - Math.abs(Math.sin(a)) * r, '#fff3a8', 0.95, 1.3);
      }
      circle(ex, y - 2, warn || on ? 3.2 : 1.8, '#bff3ff', warn || on ? 0.95 : 0.5);
    }
    if (warn && Math.floor(T * 10) % 2 === 0) fillRect(h.x1, y - 26, h.x2 - h.x1, 26, '#ffe14a', 0.1);
    if (on) {
      fillRect(h.x1, y - 26, h.x2 - h.x1, 26, '#7ad7ff', 0.14 + 0.08 * Math.sin(T * 40));
      for (let k2 = 0; k2 < 2; k2++) {
        ctx.globalAlpha = 0.95 - k2 * 0.35; ctx.strokeStyle = k2 ? '#7ad7ff' : '#e8fbff'; ctx.lineWidth = k2 ? 3.5 : 1.8; ctx.beginPath();
        for (let i = 0; i <= 10; i++) {
          const x = bl + 16 + (br - bl - 32) * i / 10, yy = y - 4 - (hash(i + k2 * 11, Math.floor(T * 30)) % 20);
          if (i === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
  }

  /** Lámpara floja colgada bajo la vía 1 (peligro 'pot', aspecto 'lampara'): su cono de luz marca dónde caerá. */
  function drawLampara(h, T) {
    fillRect(h.x - 9, h.hangY - 9, 18, 4, '#2b3238');
    if (h.state === 'broken') {
      line(h.x, h.hangY - 5, h.x + 2, h.hangY + 6, '#1d2226', 1, 1.5);             // cable cortado
      if (h.t < 0.5) circle(h.x + 2, h.hangY + 7, 2 + 6 * (0.5 - h.t), '#fff3a8', 0.9);
      if (h.t < 5) {
        const f = Math.max(0, 1 - h.t / 5);
        for (let i = 0; i < 6; i++) tri(h.x - 16 + i * 6, h.floorY, h.x - 13 + i * 6, h.floorY - 3 - (i % 3), h.x - 10 + i * 6, h.floorY, i % 2 ? '#cfe9ef' : '#8a979f', f);
        fillRR(h.x - 9, h.floorY - 5, 18, 5, 2, '#3d474e', f);
      }
      return;
    }
    const shake = h.state === 'shake' ? Math.sin(h.t * 60) * 2.5 : 0, x = h.x + shake, y = h.y, fall = h.state === 'fall';
    const flick = h.state === 'shake' ? (Math.floor(h.t * 30) % 2 ? 0.25 : 1) : fall ? 0.55 : 0.9 + 0.1 * Math.sin(T * 13);
    if (!fall) {
      line(h.x, h.hangY - 5, x, y - 9, '#1d2226', 1, 1.6);
      const g = ctx.createLinearGradient(0, y, 0, h.floorY);
      g.addColorStop(0, `rgba(255,236,170,${(0.3 * flick).toFixed(3)})`); g.addColorStop(1, 'rgba(255,236,170,0.04)');
      ctx.fillStyle = g; ctx.beginPath();
      ctx.moveTo(x - 7, y + 4); ctx.lineTo(x + 7, y + 4); ctx.lineTo(h.x + 30, h.floorY); ctx.lineTo(h.x - 30, h.floorY); ctx.closePath(); ctx.fill();
      ellipse(h.x, h.floorY, 30, 4, '#ffe9a8', 0.22 * flick);
    } else ellipse(h.x, h.floorY, 10 + (y - h.hangY) / 30, 3, '#000000', 0.25);
    if (h.state === 'shake') ellipse(h.x, h.floorY, 16, 4, '#ff6b69', 0.5);
    ctx.fillStyle = '#3d474e'; ctx.beginPath();
    ctx.moveTo(x - 6, y - 10); ctx.lineTo(x + 6, y - 10); ctx.lineTo(x + 13, y + 4); ctx.lineTo(x - 13, y + 4); ctx.closePath(); ctx.fill();
    fillRect(x - 13, y + 3, 26, 2, '#7d8b93');
    circle(x, y + 5.5, 4.2, '#fff1b8', flick);
    circle(x, y + 5.5, 9, '#fff1b8', 0.25 * flick);
  }

  /** Noche del contrato en el metro: lo que hace falta para jugar brilla en la oscuridad (modo de mezcla 'lighter'):
      tiras de LEDs y semáforos de cada vía, faros que se acercan por el túnel, el tren que pasa, los fosos verdes, las
      flechas de los huecos, la palanca, la lámpara, la catenaria con corriente y el vagón con puertas.
      at(x, y): mundo → pantalla (px del lienzo); k: px del lienzo por unidad de mundo. */
  const hexRgb=(h)=>{const n=parseInt(String(h).replace('#',''),16);return ((n>>16)&255)+','+((n>>8)&255)+','+(n&255);};
  const haloCache=new Map();
  function haloSprite(rgb){
    let c=haloCache.get(rgb); if(c)return c;
    c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');
    const g=x.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,`rgba(${rgb},1)`);g.addColorStop(.45,`rgba(${rgb},.42)`);g.addColorStop(1,`rgba(${rgb},0)`);
    x.fillStyle=g;x.fillRect(0,0,128,128); while(haloCache.size>24)haloCache.delete(haloCache.keys().next().value); haloCache.set(rgb,fija(c));return c;
  }
  function drawHalo(x,y,r,rgb,a){ if(r<=0||a<=0)return; if(LIGERO&&ctx.lzListo){LZ.sello(ctx,haloSprite(rgb),x-r,y-r,r*2,r*2,Math.min(1,a));return;} ctx.save();ctx.globalAlpha=Math.min(1,a);ctx.drawImage(haloSprite(rgb),x-r,y-r,r*2,r*2);ctx.restore(); }
  function drawMetroLights(G, T, at, k, alpha=1, M) {
    const W = G.world; M = M || W.metro; if (!M) return;
    const C = metroParts(W, M), TR = NS.Obstacles.TREN;
    const vis = (x, y, m) => x > -m && x < cw + m && y > -m && y < ch + m;
const glowAt = (x, y, r, rgb, a) => drawHalo(x,y,r,rgb,a*alpha);
    const RGB = { [TREN_GREEN]: '62,224,122', [TREN_AMBER]: '255,176,32', [TREN_RED]: '255,59,59', [TREN_BLUE]: '56,189,248', [TREN_GRAY]: '125,139,149' };
    M.trains.forEach((h, ti) => {
      const [, hy] = at(0, h.y);
      if (hy < -260 || hy > ch + 260) return;
      const [lc, lon] = trenLight(h, T), rgb = RGB[lc] || '62,224,122';
      // Tira de LEDs de la vía (una línea suave del color del semáforo).
      if (lon) for (const p of C.tracks[ti]) {
        const [ax, ay] = at(p.x1, p.y + 7), [bx] = at(p.x2, p.y + 7);
        if (bx < 0 || ax > cw) continue;
        ctx.globalAlpha = 0.34; ctx.strokeStyle = lc; ctx.lineWidth = 3.2 * k; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, ay); ctx.stroke(); ctx.globalAlpha = 1;
      }
      // Semáforos en las bocas del túnel (o en el dintel de la cochera) y faros que se acercan.
      const heads = [];
      if (h.lintel) for (const side of [-1, 1]) heads.push([side < 0 ? h.x1 + 16 : h.x2 - 16, side < 0 ? h.x1 : h.x2, side]);
      else for (const s of M.portals) if (s.track === h.track) heads.push([s.side < 0 ? s.x2 + 11 : s.x1 - 11, s.side < 0 ? s.x2 : s.x1, s.side]);
      for (const [hx, mx, side] of heads) {
        const sy = h.y - h.height - 7 - 34 - (h.lintel ? 3 : 0), [px, py] = at(hx, sy);
        if (vis(px, py, 80) && lon) glowAt(px, py, 24 * k, h.lintel && (lc === TREN_BLUE || lc === TREN_GRAY) ? RGB[TREN_GREEN] : rgb, 0.55);
        const entry = (h.dir > 0) === (side < 0);
        if (entry && h.state === 'warn') {
          const q = Math.min(1, h.t / Math.max(0.01, h.warnT)), [ex, ey] = at(mx, h.y - h.height * 0.42);
          if (vis(ex, ey, 200)) {
            glowAt(ex, ey, (40 + 70 * q) * k, '255,236,170', 0.2 + 0.5 * q);
            if (q > 0.5) {   // haz que asoma por la boca en la segunda mitad del aviso
              const bl = (60 + 160 * (q - 0.5) * 2) * k, dir = h.dir, g = ctx.createLinearGradient(ex, ey, ex + dir * bl, ey);
              g.addColorStop(0, `rgba(255,244,185,${(0.5 * q).toFixed(3)})`); g.addColorStop(1, 'rgba(255,244,185,0)');
              ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(ex, ey - 10 * k); ctx.lineTo(ex + dir * bl, ey - 34 * k); ctx.lineTo(ex + dir * bl, ey + 30 * k); ctx.lineTo(ex, ey + 14 * k); ctx.closePath(); ctx.fill();
            }
          }
        }
      }
      // El tren que pasa: faros, ventanas encendidas y luces traseras.
      const span = h.state === 'pass' ? NS.Obstacles.trainSpan(h) : null;
      if (span) {
        const [fx, fy] = at(h.x, h.y - 20), bl = 200 * k;
        if (fx > -bl && fx < cw + bl) {
          const g = ctx.createLinearGradient(fx, fy, fx + h.dir * bl, fy);
          g.addColorStop(0, 'rgba(255,250,210,0.4)'); g.addColorStop(0.5, 'rgba(180,242,255,0.12)'); g.addColorStop(1, 'rgba(180,242,255,0)');
          const lx1 = h.dir > 0 ? Math.min(fx + bl, at(h.x2, 0)[0]) : Math.max(fx - bl, at(h.x1, 0)[0]);
          ctx.save(); ctx.beginPath(); ctx.rect(Math.min(fx, lx1), fy - 60 * k, Math.abs(lx1 - fx), 90 * k); ctx.clip();
          ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(fx, fy - 8 * k); ctx.lineTo(fx + h.dir * bl, fy - 46 * k); ctx.lineTo(fx + h.dir * bl, fy + 22 * k); ctx.lineTo(fx, fy + 10 * k); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
        const [wx1, wy] = at(span.x1, h.y - h.height + 25), [wx2] = at(span.x2, 0);
        if (wx2 > 0 && wx1 < cw) {
          ctx.globalAlpha = h.express ? 0.16 : 0.24; ctx.fillStyle = h.manual ? '#ffcf6a' : '#bff1ff';
          ctx.fillRect(wx1, wy - 12 * k, wx2 - wx1, 24 * k); ctx.globalAlpha = 1;
        }
        const tailX = h.dir > 0 ? span.a : span.b;
        if (tailX >= h.x1 && tailX <= h.x2) { const [tx, ty] = at(tailX, h.y - 26); if (vis(tx, ty, 60)) glowAt(tx, ty, 26 * k, '255,69,69', 0.5); }
        if (h.manual) { const [bx, by] = at(h.x - h.dir * (h.car || TR.car) / 2, h.y - h.height - 6); if (vis(bx, by, 80)) glowAt(bx, by, (30 + 10 * Math.sin(T * 9)) * k, '255,150,40', 0.6); }
      }
      if (h.lever) {
        const [lx, ly] = at(h.lever.x + 9, h.y - 16);
        const lamp = h.state === 'warn' || h.state === 'pass' ? (Math.floor(T * 8) % 2 === 0 ? RGB[TREN_RED] : null) : rgb;
        if (lamp && vis(lx, ly, 60)) glowAt(lx, ly, 22 * k, lamp, 0.6);
      }
    });
    // Fosos de seguridad: brillan verdes (más en el aviso de su vía).
    for (const pit of M.pits) {
      const [px, py] = at((pit.x1 + pit.x2) / 2, (pit.y + pit.floorY) / 2);
      if (!vis(px, py, 120)) continue;
      const warn = M.trains[pit.track].state === 'warn';
      glowAt(px, py, (warn ? 46 : 36) * k, '62,224,122', warn ? 0.3 + 0.12 * Math.sin(T * 9) : 0.17);   // V67: sin niebla verde sobre cristales y vías
    }
    // Flechas de los huecos: del color de la vía de abajo.
    for (const sh of M.shafts) {
      const [px, py] = at((sh.x1 + sh.x2) / 2, sh.y + 14);
      if (!vis(px, py, 100)) continue;
      const land = C.land.get(sh), [lc, lon] = land && land.train ? trenLight(land.train, T) : [TREN_GREEN, true];
      if (lon) glowAt(px, py, 26 * k, RGB[lc] || '62,224,122', 0.2);
    }
    // Vagón con puertas (luz de adentro), lámpara floja y catenaria.
    for (const car of M.cars) {
      if (!car.door) continue;
      const [cx, cy] = at((car.x1 + car.x2) / 2, (car.top + car.y) / 2);
      if (vis(cx, cy, 160)) glowAt(cx, cy, (car.x2 - car.x1) * 0.6 * k, '230,246,255', 0.22);
    }
    for (const hz of W.hazards) {
      if (hz.scene !== M.scene) continue;
      if (hz.type === 'pot' && hz.look === 'lampara' && hz.state !== 'broken' && hz.state !== 'fall') {
        const [lx, ly] = at(hz.x, hz.y + 6), [, fy] = at(hz.x, hz.floorY);
        if (!vis(lx, ly, 200)) continue;
        glowAt(lx, ly, 26 * k, '255,236,170', 0.55);
        glowAt(lx, fy, 34 * k, '255,236,170', 0.25);
      } else if (hz.type === 'spark' && hz.look === 'catenaria' && hz.state !== 'off') {
        const [cx, cy] = at((hz.x1 + hz.x2) / 2, hz.y - 12);
        if (vis(cx, cy, 160)) glowAt(cx, cy, (hz.x2 - hz.x1) * 0.7 * k, hz.state === 'on' ? '122,215,255' : '255,225,74', hz.state === 'on' ? 0.5 : 0.22);
      }
    }
  }

  /* Aviso en la orilla de la pantalla: si viene un tren por una vía cercana a Sofía y la boca del túnel queda fuera de
     cuadro (pasa mucho en el teléfono en vertical: la cámara ve 310 u de ancho), una flecha en esa orilla, a la altura
     de la vía, con los segundos que faltan. M: transformación mundo → pantalla del cuadro. */
  /* Borde de arriba de los controles táctiles (joystick y botones) en px CSS; se mide cada medio segundo. El aviso de la
     orilla no se mete debajo de ellos (en horizontal el botón SALTAR queda justo a la altura de las vías de abajo). */
  let ctlTopAt = -1e9, ctlTopY = Infinity;
  function touchTop() {
    const now = root.performance && root.performance.now ? root.performance.now() : Date.now();
    if (now - ctlTopAt < 500) return ctlTopY;
    ctlTopAt = now; ctlTopY = Infinity;
    const doc = root.document;
    if (!doc || !doc.querySelectorAll) return ctlTopY;
    for (const el of doc.querySelectorAll('#touch .cluster, #touch .actionCluster')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) ctlTopY = Math.min(ctlTopY, r.top);
    }
    return ctlTopY;
  }

  function drawTrenAlerts(G, T, M) {
    const W = G.world, MM = W && (W.rail ? W.rail.byScene[G.tramo] : W.metro);
    if (!MM || G.room || G.state === 'menu' || G.tramo !== MM.scene || !G.P || G.P.dead) return;
    const at = (x, y) => [(M.a * x + M.c * y + M.e) / dpr, (M.b * x + M.d * y + M.f) / dpr];
    const sw = cw / dpr, shh = ch / dpr, foot = G.P.y + G.P.h / 2;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const h of MM.trains) {
      if ((h.state !== 'warn' && h.state !== 'pass') || h.y < foot - 330 || h.y > foot + 330) continue;
      const cy = h.y - h.height / 2;
      let sx, sy, eta;
      if (h.state === 'warn') {
        [sx, sy] = at(h.dir > 0 ? h.x1 : h.x2, cy);
        eta = Math.max(0, h.warnT - h.t);
      } else {
        [sx, sy] = at(h.x, cy);
        eta = 0;
      }
      if (h.dir > 0 ? sx > -6 : sx < sw + 6) continue;   // la boca (o la trompa) se ve: ya hay semáforo y faros
      if (sy < -40 || sy > shh + 40) continue;
      const left = h.dir > 0, y = Math.max(122, Math.min(shh - 150, touchTop() - 20, sy)), x = left ? 8 : sw - 8;   // V67: bajo el HUD, sin corte
      const blink = eta < 1 ? Math.floor(T * 10) % 2 === 0 : true, col = h.state === 'pass' ? TREN_RED : TREN_AMBER;
      const bw = 62, bx = left ? x : x - bw;
      ctx.globalAlpha = blink ? 0.96 : 0.6;
      fillRR(bx, y - 14, bw, 28, 8, '#120a04', 0.9);
      ctx.globalAlpha = blink ? 0.96 : 0.6;
      ctx.strokeStyle = col; ctx.lineWidth = 2; rr(bx, y - 14, bw, 28, 8); ctx.stroke();
      // Flecha hacia la orilla (de ahí viene) y trompa del tren.
      const ax = left ? bx + 9 : bx + bw - 9;
      ctx.globalAlpha = 1;
      tri(ax - (left ? 5 : -5), y, ax + (left ? 4 : -4), y - 7, ax + (left ? 4 : -4), y + 7, col, blink ? 1 : 0.6);
      const tx = left ? bx + 24 : bx + bw - 24;
      fillRR(tx - 7, y - 9, 14, 17, 4, '#e2e5e8', blink ? 1 : 0.6);
      fillRect(tx - 5, y - 6, 10, 5, '#1b3440', blink ? 1 : 0.6);
      circle(tx - 3.5, y + 4, 1.6, '#fff6c2', blink ? 1 : 0.6); circle(tx + 3.5, y + 4, 1.6, '#fff6c2', blink ? 1 : 0.6);
      ctx.globalAlpha = blink ? 1 : 0.6;
      text(h.state === 'pass' ? '¡YA!' : eta.toFixed(1), left ? bx + 46 : bx + 16, y + 0.5, 11, '#fff5d6', 'center', 900);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawHazards(G, V, T) {
    for (const h of G.world.hazards) {
      if (h.type === 'current') { drawCurrent(h, V, T); continue; }
      if (h.type === 'asteroid') { drawAsteroid(h, V, T); continue; }
      if (h.type === 'tren') { drawTren(h, V, T); continue; }   // V64.2
      const x1 = h.type === 'pot' ? h.x - 14 : h.x1, x2 = h.type === 'pot' ? h.x + 14 : h.x2;
      const y1 = h.type === 'pot' ? h.hangY - 10 : h.y - 30, y2 = h.type === 'pot' ? h.floorY + 4 : h.y + 6;
      if (h.type === 'spark' && h.look === 'catenaria') { if (inView(V, h.x1 - 160, h.y - 100, h.x2 + 160, h.y + 6)) drawCatenaria(h, T); continue; }
      if (!inView(V, x1, y1, x2, y2)) continue;
      if (h.type === 'pot' && h.look === 'lampara') { drawLampara(h, T); continue; }
      if (h.type === 'spikes' && h.look === 'vidrios') {
        // V58.6 · Vidrios de botella rotos sobre la barda: verdes, ámbar y claros, con brillo que parpadea.
        const n = Math.max(3, Math.round((h.x2 - h.x1) / 5.5));
        const COLORS = ['#58b07a', '#c98a3c', '#cfeffc', '#3f8f5f', '#e0a85a'];
        for (let i = 0; i < n; i++) {
          const k = (i * 37 + 11) % 17, hh = 13 + (k % 5) * 4, bx = h.x1 + 2 + (h.x2 - h.x1 - 4) * (i + 0.5) / n, lean = ((k % 3) - 1) * 4;
          tri(bx - 4.6, h.y + 1, bx + lean, h.y - hh - 1.5, bx + 4.6, h.y + 1, '#0b1a14', 0.55);   // contorno: se lee sobre cielo y sobre muro
          tri(bx - 3.6, h.y + 1, bx + lean, h.y - hh, bx + 3.6, h.y + 1, COLORS[k % COLORS.length], 0.95);
          line(bx - 1.2, h.y - 1, bx + lean * 0.6, h.y - hh + 4, '#ffffff', 0.65, 1.2);
        }
        const tw = (Math.sin(T * 5 + h.x1) + 1) / 2;
        circle(h.x1 + (h.x2 - h.x1) * 0.3, h.y - 10, 2.2 + tw, '#ffffff', 0.35 + 0.4 * tw);
        circle(h.x1 + (h.x2 - h.x1) * 0.72, h.y - 7, 1.6 + (1 - tw), '#ffffff', 0.3 + 0.4 * (1 - tw));
      } else if (h.type === 'spikes') {
        /* V116.5 · Picos de fierro con la punta al rojo: eran triángulos lisos. Mismo ancho y alto, que es lo que lastima. */
        const w = h.x2 - h.x1, n = Math.max(2, Math.round(w / 13)), sw = w / n, H = h.h;
        hecho('picos|' + w.toFixed(1) + '|' + H, h.x1, h.y, -6, -H - 3, w + 6, 6, () => {
          ellipse(w / 2, 1, w / 2 + 4, 4, '#06111b', 0.5);
          for (let i = 0; i < n; i++) {
            const a = i * sw, m = a + sw / 2, b = a + sw;
            tri(a - 0.6, 0, m, -H - 1.6, b + 0.6, 0, '#1a1018'); tri(a + 1, 0, m, -H, m, 0, '#d9dfe8'); tri(m, 0, m, -H, b - 1, 0, '#7d8798');
            const u = 0.46, y = -H * (1 - u); tri(m - sw / 2 * u + 0.5, y, m, -H, m, y, '#ff8a78'); tri(m, y, m, -H, m + sw / 2 * u - 0.5, y, '#d8323c');
          }
          fillRR(-3, -3.4, w + 6, 5.4, 2, '#241c26'); fillRect(-2, -3, w + 4, 1.4, '#8c93a6', 0.9);
        });
      } else if (h.type === 'spark') {
        const on = h.state === 'on', warn = h.state === 'warn';
        // Postes claros, placa de aviso amarilla y cable con contorno: legible sobre el arte oscuro.
        line(h.x1 - 6, h.y - 34, h.x1, h.y - 1, '#8a96a0', 1, 3);
        line(h.x2 + 6, h.y - 34, h.x2, h.y - 1, '#8a96a0', 1, 3);
        tri(h.x1 - 15, h.y - 24, h.x1 + 3, h.y - 24, h.x1 - 6, h.y - 40, '#ffd35a');
        text('!', h.x1 - 6, h.y - 29, 9, '#1a1a1a');
        if (h.x2 - h.x1 > 64 && Math.abs(G.P.x - (h.x1 + h.x2) / 2) > 95) {   // V72 cable de noche: se lee el peligro antes de tocarlo
          fillRR((h.x1 + h.x2) / 2 - 34, h.y - 44, 68, 13, 3, warn && Math.floor(T * 8) % 2 ? '#c2183a' : '#7a1f3d', 0.95);
          text('⚡ ALTA TENSIÓN', (h.x1 + h.x2) / 2, h.y - 37.5, 7.5, '#fff2d8', 'center', 900);
        }
        for (const [c, w] of [['#c8d0d4', 5], ['#20262b', 2.5]]) {
          ctx.globalAlpha = c === '#c8d0d4' ? 0.55 : 1; ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(h.x1 - 6, h.y - 32);
          ctx.quadraticCurveTo((h.x1 + h.x2) / 2, h.y + 6, h.x2 + 6, h.y - 32); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        if (warn && Math.floor(T * 10) % 2 === 0) { circle(h.x1 - 6, h.y - 32, 5, '#ffe14a', 0.9); circle(h.x2 + 6, h.y - 32, 5, '#ffe14a', 0.9); circle((h.x1 + h.x2) / 2, h.y - 7, 4, '#ffe14a', 0.8); }
        if (on) {
          fillRect(h.x1, h.y - 26, h.x2 - h.x1, 26, '#7ad7ff', 0.12 + 0.08 * Math.sin(T * 40));
          ctx.globalAlpha = 0.95; ctx.strokeStyle = '#bff3ff'; ctx.lineWidth = 2; ctx.beginPath();
          for (let i = 0; i <= 8; i++) { const x = h.x1 + ((h.x2 - h.x1) * i) / 8, y = h.y - 4 - ((hash(i, Math.floor(T * 30)) % 20)); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
          ctx.stroke(); ctx.globalAlpha = 1;
        }
      } else if (h.type === 'puddle') {
        ellipse((h.x1 + h.x2) / 2, h.y + 1, (h.x2 - h.x1) / 2, 4.5, '#4f8fb5', 0.55);
        ellipse((h.x1 + h.x2) / 2 - 10, h.y, (h.x2 - h.x1) / 5, 1.5, '#d8f3ff', 0.5 + 0.2 * Math.sin(T * 3 + h.x1));
      } else if (h.type === 'pot') {
        if (h.state === 'broken') {
          if (h.t < 5) for (let i = 0; i < 4; i++) fillRect(h.x - 12 + i * 7, h.floorY - 4, 5, 4, '#b5643f', Math.max(0, 1 - h.t / 5));
          continue;
        }
        const shake = h.state === 'shake' ? Math.sin(h.t * 60) * 2 : 0;
        if (h.state !== 'fall') line(h.x, h.hangY - 4, h.x + shake, h.y - 10, '#2b2f33', 1, 1.5);
        else ellipse(h.x, h.floorY, 10 + (h.y - h.hangY) / 30, 3, '#000000', 0.25);
        if (h.state === 'shake') ellipse(h.x, h.floorY, 14, 3.5, '#ff6b69', 0.45);
        fillRR(h.x - 11 + shake, h.y - 6, 22, 16, 4, '#c0704a');
        fillRect(h.x - 13 + shake, h.y - 8, 26, 4, '#d98a5f');
        circle(h.x - 4 + shake, h.y - 12, 6, '#3f9a4f'); circle(h.x + 5 + shake, h.y - 13, 5, '#56b764');
      }
    }
  }

  const ITEM_COLORS = ['#69d7d2', '#ffb547', '#ff7ad9', '#d9ff65', '#ff6b69', '#ffd35a'];
  const PICKUP_SHEET = 'assets/ui/pickups_pro.png';
  const PICKUP_PRO = {"gem":[0,0,96,96],"shield":[96,0,96,96],"magnet":[192,0,96,96],"heart":[288,0,96,96],"key":[0,96,96,96],"credencial":[96,96,96,96],"bus_card":[192,96,96,96],"notebook":[288,96,96,96],"headphones":[0,192,96,96],"sweater":[96,192,96,96],"keyring":[192,192,96,96]};
  function drawPickupPro(name,x,y,size) {
    const r=PICKUP_PRO[name],im=image(PICKUP_SHEET);if(!r||!ready(im))return false;
    ctx.drawImage(im,...r,x-size/2,y-size/2,size,size);return true;
  }
  function drawItemIcon(i, x, y) {
    if(drawPickupPro(['credencial','bus_card','notebook','headphones','sweater','keyring'][i],x,y,34))return;
    const c = ITEM_COLORS[i % ITEM_COLORS.length];
    if (i === 0 || i === 1) { fillRR(x - 9, y - 6, 18, 12, 2, c); fillRect(x - 6, y - 2, 6, 6, '#0d2230', 0.7); }
    else if (i === 2) { fillRR(x - 7, y - 9, 14, 18, 2, c); line(x - 4, y - 5, x + 4, y - 5, '#0d2230', 0.7, 1.5); }
    else if (i === 3) { ring(x, y - 1, 8, 7, c, 1, 3); fillRect(x - 10, y, 5, 7, c); fillRect(x + 5, y, 5, 7, c); }
    else if (i === 4) { fillRR(x - 10, y - 7, 20, 15, 4, c); fillRect(x - 3, y - 7, 6, 4, '#ffffff', 0.8); }
    else { ring(x - 3, y - 2, 5, 5, c, 1, 2.5); fillRect(x + 1, y - 2, 10, 3, c); fillRect(x + 7, y, 3, 4, c); }
  }

  /* V67 · Halo cálido + anillo claro tras cada coleccionable: en mundos azules/oscuros (submarino, espacial,
     metro) el cristal ya no se confunde con el fondo ni con las luces del suelo. */
  /* V116.2 · Solo un resplandor suave (degradado), como en la V67. El aro blanco con disco oscuro de la V67.1 convertía
     cada cristal en un botón redondo y, con quince en pantalla, tapaba el dibujo. */
  function pickupHalo(x, y, r, T, phase) {
    const pulse = 0.5 + 0.5 * Math.sin(T * 4 + (phase || 0));
    drawHalo(x, y, r + 11 + pulse * 3, '255,233,168', 0.5 + pulse * 0.16);
  }
  /* V116.4 · El cristal late: 14 dibujos (cristal y resplandor juntos) alcanzan para todo su latido. Con el lienzo del
     procesador se pintan una vez y cada cristal es una sola copia; antes eran dos imágenes reescaladas por cristal, veinte
     cristales por pantalla. */
  const LATIDO = 14, cristales = new Map();
  function cristal(p, T, marino) {
    const key = (marino ? 'm' : 'c') + MK, f = (((T * 5 + p.phase) / (Math.PI * 2)) % 1 + 1) % 1, i = Math.floor(f * LATIDO);
    let l = cristales.get(key);
    if (!l) { if (cristales.size > 3) cristales.clear(); cristales.set(key, l = []); }
    let c = l[i];
    if (!c) {
      const R = Math.ceil(30 * MK), main = ctx, a = (i + 0.5) / LATIDO * Math.PI * 2, k = 1 + Math.sin(a) * 0.13;
      c = document.createElement('canvas'); c.width = c.height = 2 * R; ctx = c.getContext('2d'); let ok;
      try { ctx.setTransform(MK, 0, 0, MK, R, R); ctx.imageSmoothingQuality = 'high'; pickupHalo(0, 0, 13 * k, a / 4, 0); ok = marino ? drawAbyssObject(0, 0, 0, 27 * k) : drawPickupPro('gem', 0, 0, 29 * k);   /* si el dibujo del mar aún no llega, no se guarda el otro */ } finally { ctx = main; }
      if (!ok) return false;
      l[i] = c;
    }
    const R = c.width / 2;
    LZ.dibuja.call(ctx, c, (Math.round(p.x * MK) - R) / MK, (Math.round(p.y * MK) - R) / MK, c.width / MK, c.width / MK);
    return true;
  }
  function drawPickups(G, V, T) {
    for (const p of premiosCerca(G.world, V)) {
      if (p.got || p.x < V.x1 - 30 || p.x > V.x2 + 30 || p.y < V.y1 - 30 || p.y > V.y2 + 30) continue;
      if (p.type === 'gem') {
        const k = 1 + Math.sin(T * 5 + p.phase) * 0.13;
        const marine=G.world.scenes[G.tramo]?.theme==='submarino' && G.world.waters.some(z=>z.sea&&p.y>z.y&&p.y<z.y2&&p.x>=z.x1&&p.x<=z.x2);
        if (LIGERO && ctx.lzListo && cristal(p, T, marine)) continue;
        if (qScale < .75) pickupHalo(p.x, p.y, 13 * k, T, p.phase);   // con calidad normal el resplandor lo pone drawPickupFinish
        if(marine&&drawAbyssObject(0,p.x,p.y,27*k))continue;
        if(drawPickupPro('gem',p.x,p.y,29*k))continue;
        circle(p.x, p.y, 18 * k, '#d9ff65', 0.12);
        ctx.fillStyle = '#d9ff65'; ctx.strokeStyle = '#f4ffd0'; ctx.lineWidth = 2; ctx.beginPath();
        ctx.moveTo(p.x, p.y - 11 * k); ctx.lineTo(p.x + 8 * k, p.y); ctx.lineTo(p.x, p.y + 11 * k); ctx.lineTo(p.x - 8 * k, p.y); ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (p.type === 'power') {
        const c = p.power === 'shield' ? '#69d7d2' : p.power === 'magnet' ? '#ff7ad9' : '#ff6b69', bob = Math.sin(T * 3 + p.phase) * 3, y = p.y + bob;
        pickupHalo(p.x, y, 16, T, p.phase);
        if(drawPickupPro(p.power==='shield'?'shield':p.power==='magnet'?'magnet':'heart',p.x,y,31))continue;
        circle(p.x, y, 22, c, 0.2); circle(p.x, y, 12, c); ring(p.x, y, 12, 12, '#ffffff', 1, 2);
        if (p.power === 'shield') fillRect(p.x - 4, y - 6, 8, 12, '#ffffff');
        else if (p.power === 'magnet') { fillRect(p.x - 6, y - 5, 4, 10, '#ffffff'); fillRect(p.x + 2, y - 5, 4, 10, '#ffffff'); }
        else { fillRect(p.x - 6, y - 2, 12, 4, '#ffffff'); fillRect(p.x - 2, y - 6, 4, 12, '#ffffff'); }
      } else if (p.type === 'key') {
        const bob = Math.sin(T * 3 + p.x) * 3, y = p.y + bob;
        pickupHalo(p.x, y, 16, T, p.x);
        if(drawPickupPro('key',p.x,y,32))continue;
        circle(p.x, y, 20, '#ffd35a', 0.16);
        ring(p.x - 5, y, 6, 6, '#ffd35a', 1, 3.5);
        fillRect(p.x, y - 2, 13, 4, '#ffd35a'); fillRect(p.x + 8, y + 1, 3, 5, '#ffd35a'); fillRect(p.x + 12, y + 1, 2, 4, '#ffd35a');
      } else if (p.type === 'item') {
        const bob = Math.sin(T * 2.4) * 4, y = p.y + bob;
        circle(p.x, y, 28 + Math.sin(T * 4) * 3, '#ffe27a', 0.14);
        circle(p.x, y, 17, '#0d2230', 0.85); ring(p.x, y, 17, 17, '#ffe27a', 0.95, 2);
        drawItemIcon(p.itemIndex, p.x, y);
        for (let i = 0; i < 3; i++) { const a = T * 2 + i * 2.1; circle(p.x + Math.cos(a) * 24, y + Math.sin(a) * 24, 1.8, '#ffffff', 0.8); }
      }
    }
  }

  /* V67 · Etiqueta con fondo oscuro: LUNA/MORITA/¡CUIDADO! se leen sobre cualquier fondo y no se pisan. */
  function pillLabel(txt, x, y, color, size) {
    if (!ropt.adornos) return;   // V116.5: LUNA, MORITA y «¡CUIDADO!» se encimaban sobre Sofía; queda el «!» arriba de la gata que avisa, y su sonido
    if (LIGERO && ctx.lzListo && letrero(txt, x, y, size || 7, color, 'center', 900, (size || 7) * 0.21)) return;
    ctx.font = '900 ' + (size || 7) + 'px system-ui,-apple-system,Segoe UI,sans-serif';
    // V116.2: contorno oscuro en las letras en vez de una caja casi negra (se lee igual y no tapa el dibujo).
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(10,20,32,0.82)'; ctx.lineWidth = (size || 7) * 0.42; ctx.strokeText(txt, x, y); ctx.restore();
    text(txt, x, y, size || 7, color, 'center', 900);
  }
  function bang(x, y, T) {
    fillRR(x - 4, y - 14, 8, 11, 3, '#ffe14a', 0.85 + 0.15 * Math.sin(T * 20));
    fillRect(x - 3, y - 1, 6, 4, '#ffe14a');
  }

  const BOSS_GLOW = { dog: '#ff984f', kid: '#ff6868', chile: '#ff593f', bat: '#b48cff', pigeon: '#63d9ed', bravo: '#ff625b', rat: '#d9ff65', piranha: '#76ffca', shark: '#6cefff', drone: '#b69bff', pulpo: '#d58bff', poseidon: '#7ff0ff',
    maestro: '#ffd34a', pulpo_abismo: '#ff7ad9', marciano: '#b6ff5a',   // V58.7
    guardian_rey: '#7fe6ff' };   // V63.7
  function drawBossFX(f, T) {
    if (!f.isBoss) return;
    const color = BOSS_GLOW[f.kind] || '#ffd35a', cx = f.x;
    const cy = f.y - (NS.Enemies.TYPES[f.kind]?.flyer ? 0 : f.h * 0.54);
    const pulse = 0.5 + 0.5 * Math.sin(T * 4.5 + f.phase);
    ellipse(cx, f.y + 1, f.w * (0.66 + pulse * 0.12), 4, color, 0.22);
    ring(cx, cy, f.w * (0.56 + pulse * 0.08), f.h * 0.58, color, 0.18 + pulse * 0.1, 1.6);
    for (let i = 0; i < 3; i++) {
      const a = T * (2.2 + i * 0.16) + f.phase + i * Math.PI * 2 / 3;
      const r = f.w * 0.62 + Math.sin(T * 5 + i) * 3;
      circle(cx + Math.cos(a) * r, cy + Math.sin(a) * f.h * 0.62, i === 1 ? 2.5 : 1.8, color, 0.65 + pulse * 0.25);
    }
    const windup = T - (f.bossWindupStart ?? -999);
    if (windup >= 0 && windup < 0.48) {
      const p = windup / 0.48, r = 10 + p * (f.w + 32);
      ring(cx, cy, r, r * 0.72, '#fff1b8', (1 - p) * 0.9, 3 - p * 2);
    }
    if (['windup', 'aim', 'telegraph', 'alert'].includes(f.state)) {
      const q = 0.5 + 0.5 * Math.sin(T * 15 + f.phase);
      ring(cx, cy, f.w * (0.78 + q * 0.36), f.h * (0.78 + q * 0.4), '#ffe69a', 0.35 + q * 0.3, 2.2);
      for (let i = 0; i < 3; i++) line(cx - f.dir * (f.w * 0.55 + i * 7), f.y - f.h * 0.35 - i * 4, cx - f.dir * (f.w * 1.0 + i * 8), f.y - f.h * 0.35 - i * 4, color, 0.45 - i * 0.08, 2);
    }
    const intro = T - (f.bossIntroStart ?? -999);
    if (intro >= 0 && intro < 1.35) {
      const p = intro / 1.35, r = 12 + p * (f.w + 58);
      ring(cx, cy, r, r * 0.72, '#f7fbff', (1 - p) * 0.8, 2.5 - p);
      ring(cx, cy, r * 0.62, r * 0.9, color, (1 - p) * 0.62, 1.8);
      for (let i = 0; i < 7; i++) {
        const a = i * Math.PI * 2 / 7 + intro * 2.5, rr = r * 0.65;
        circle(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.72, 2.6, i % 2 ? '#ffe69a' : color, (1 - p) * 0.9);
      }
    }
    const hit = T - (f.bossHitStart ?? -999);
    if (hit >= 0 && hit < 0.34) {
      const p = hit / 0.34, r = f.w * 0.45 + p * 44;
      drawHdFx('energy_burst', cx, cy, p, Math.min(128, f.w + 70), 1, 0.66 * (1 - p));
      ring(cx, cy, r, r * 0.7, '#fff8c9', 1 - p, 3 - p * 2);
    }
    if (f.dead && f.deadT <= 0.45) {
      const p = Math.max(0, f.deadT / 0.45), r = 16 + p * 88;
      drawHdFx('shockwave', cx, cy, p, Math.min(150, f.w + 100), 1, 0.75 * (1 - p));
      ring(cx, cy, r, r * 0.72, color, 1 - p, 3 - p * 2);
      for (let i = 0; i < 9; i++) {
        const a = i * Math.PI * 2 / 9 + T * 1.8, rr = 12 + p * 56;
        const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr * 0.8;
        tri(px, py - 3, px + 3, py + 2, px - 3, py + 2, i % 2 ? '#fff2a0' : color, 1 - p);
      }
    }
  }

  /* ---- V50 · Enemigos con sprites revisados (assets/enemies/v50) ----
     Solo frames completos (fuera los recortados en el borde y la cola suelta de la rata), anclados por
     frame al centro del cuerpo y a la línea de las patas (NS.ART.ENEMY) para que no "brinquen".
     El perro bravo usa la lámina del perro pero más grande, más oscuro y con aura de armadura
     (que desaparece cuando está mareado = cuando el dash sí le hace daño). */
  const EDIR = 'assets/enemies/v50/';
  /* V73 · Tabla de escala visual (Sofía = 62 u): bravo ~74×60, perro ~62×51, niño ~44×56
     (más bajo que Sofía), rata ~38 de largo. Antes: bravo 100×82, perro 77×63, niño 49×63,
     rata 62 de largo — gigantes contra Sofía. Cajas físicas intactas; hitbox acorde en enemies.js. */
  const ESPR = {
    kid: { sc: 0.41, scBoss: 0.50 },
    kid_astronauta: { sc: 0.41, scBoss: 0.50, ext: '.webp' },   // V58.1 · atlas aportados del niño gordito
    kid_buzo: { sc: 0.41, scBoss: 0.50, ext: '.webp' },
    rat: { sc: 0.31, scBoss: 0.42 },
    dog: { sc: 0.42, scBoss: 0.54 }
  };
  const VISUAL_SCALE = { bravo: [74, 60], dog: [62, 51], kid: [44, 56], rat: [38, 22], batBoss: [71, 28], pigeonBoss: [66, 32], chileBoss: [30, 54] };
  const enemyFrames = (kind, state) => {
    const E = NS.ART && NS.ART.ENEMY[kind];
    return E && E.states[state] ? E.states[state] : null;
  };
  const espr = (kind) => EDIR + kind + '/';
  function enemyReady(kind) {
    const w = enemyFrames(kind, 'walk');
    return !!(w && ready(image(espr(kind) + w[0] + ((ESPR[kind] && ESPR[kind].ext) || '.png'))));
  }
  // V58.1 · Cuadros del niño con traje (lienzo 280 × 250, pies en 140, 242). Lanza piedra con su propia animación.
  const KID_SUIT = {
    states: { idle: ['idle_01', 'idle_02', 'idle_03', 'idle_04'], walk: ['walk_01', 'walk_02', 'walk_03', 'walk_04', 'walk_05'],
      alert: ['guard', 'throw_prepare'], aim: ['throw_prepare', 'throw_windup', 'throw_release', 'throw_projectile'],
      hurt: ['hurt'], dizzy: ['hurt'], dead: ['hurt', 'jump_air'] },
    frames: {}
  };
  for (const l of Object.values(KID_SUIT.states)) for (const n of l) KID_SUIT.frames[n] = [140, 242];
  if (NS.ART && NS.ART.ENEMY) { NS.ART.ENEMY.kid_astronauta = KID_SUIT; NS.ART.ENEMY.kid_buzo = KID_SUIT; }
  const KID_ROCK = EDIR + 'kid_piedra.webp';
  /** Archivos de los personajes con traje (V58.1), para precarga y caché sin conexión. */
  function castUrls() {
    const out = new Set([KID_ROCK]);
    for (const l of Object.values(ASTRO)) for (const n of l) out.add(ASTRO_DIR + n + '.webp');
    for (const c of Object.values(COMPANIONS_SPACE)) for (const f of [...c.idle, ...c.walk, c.shoulder]) out.add(f);
    for (const k of ['kid_astronauta', 'kid_buzo']) for (const n of Object.keys(KID_SUIT.frames)) out.add(EDIR + k + '/' + n + '.webp');
    return [...out];
  }
  const enemyExt = (kind) => (ESPR[kind] && ESPR[kind].ext) || '.png';
  function drawEnemySprite(f, T, kind) {
    const E = NS.ART.ENEMY[kind], def = ESPR[kind];
    const pick = (...names) => { for (const n of names) { const l = enemyFrames(kind, n); if (l && l.length) return l; } return E.states.walk; };
    let list, idx;
    if (f.dead) { list = pick('dead', 'hurt'); idx = Math.min(list.length - 1, Math.floor(f.deadT * 8)); }
    else if (f.flash > 0) { list = pick('hurt', 'alert'); idx = Math.min(list.length - 1, Math.floor(((0.2 - f.flash) / 0.2) * list.length)); }
    else {
      let fps = 9, nm = 'walk';
      const st = f.state;
      if (st === 'windup') { nm = 'alert'; fps = 7; }
      else if (st === 'aim') { nm = 'aim'; fps = 6; }
      else if (st === 'charge') { nm = 'walk'; fps = 16; }
      else if (st === 'dizzy') { nm = 'dizzy'; fps = 3; }
      else if (st === 'recoil') { nm = 'hurt'; fps = 8; }
      else if (st === 'alert') { nm = 'alert'; fps = 8; }
      else if (st === 'patrol') { nm = 'walk'; fps = 9; }
      else if (st === 'distracted') { nm = 'idle'; fps = 4; }
      else { nm = 'idle'; fps = 5; }
      list = pick(nm, nm === 'aim' ? 'alert' : 'idle', 'walk');
      idx = Math.floor(T * fps + f.x * 0.05) % list.length;
    }
    const name = list[Math.max(0, idx)];
    const img = image(espr(kind) + name + (def.ext || '.png'));
    if (!ready(img)) return;
    const anc = E.frames[name] || [img.naturalWidth / 2, img.naturalHeight];
    const bravo = f.kind === 'bravo';
    const sc = (f.isBoss ? def.scBoss : def.sc) * (bravo ? 1.18 : 1);   // V73 bravo grande sin ser 1,5× Sofía
    const dx = f.x - anc[0] * sc, dy = f.y - anc[1] * sc, dw = img.naturalWidth * sc, dh = img.naturalHeight * sc;
    ellipse(f.x, f.y + 1, Math.min(dw * 0.3, 40), 4, '#06111b', 0.4);
    if (bravo && !f.dead && f.state !== 'dizzy') {
      // Aura de "armadura": el dash rebota mientras se vea.
      const q = 0.5 + 0.5 * Math.sin(T * 5 + f.phase);
      ellipse(f.x, f.y - dh * 0.32, dw * 0.36, dh * 0.34, '#9fd8ff', 0.07 + 0.05 * q);
      ring(f.x, f.y - dh * 0.32, dw * 0.37, dh * 0.35, '#bfe6ff', 0.28 + 0.2 * q, 1.6);
    }
    ctx.save();
    if (f.dir < 0) { ctx.translate(f.x, 0); ctx.scale(-1, 1); ctx.translate(-f.x, 0); }
    // Sacudida corta al retroceder tras un golpe (jefes).
    const jit = f.state === 'recoil' ? Math.sin(T * 60) * 1.5 : 0;
    ctx.drawImage(img, dx + jit, dy, dw, dh);
    if (bravo) {
      const tint = silhouette(img, '#3a0d0a');
      if (tint) { ctx.globalAlpha = 0.34; ctx.drawImage(tint, dx + jit, dy, dw, dh); ctx.globalAlpha = 1; }
    }
    // Destello blanco al recibir un golpe: la silueta del sprite se ilumina un instante.
    if (f.flash > 0 && !f.dead) {
      const sil = silhouette(img, '#ffffff');
      if (sil) { ctx.globalAlpha = Math.min(1, f.flash / 0.2) * 0.75; ctx.drawImage(sil, dx + jit, dy, dw, dh); ctx.globalAlpha = 1; }
    }
    ctx.restore();
    if (f.state === 'dizzy' && !f.dead) {
      const hy = f.y - dh * 0.78;
      for (let i = 0; i < 3; i++) { const an = T * 6 + i * 2.1; circle(f.x + Math.cos(an) * dw * 0.18, hy + Math.sin(an) * 4, 2.4, '#ffe14a'); }
    }
    if ((f.state === 'windup' || f.state === 'aim') && !f.dead) bang(f.x, f.y - dh * 0.86, T);
  }

  /* ---------- V58.2 · Enemigos marinos con atlas (paquete «Sofía · enemigos marinos R1») ----------
     Cuadros recortados: [x, y, w, h, cx, cy] (cx, cy = posición del recorte dentro de su celda, para que no tiemble).
     El arte mira a la derecha. `hurt` es la caja del cuerpo dentro de la celda (guía del paquete) para escalar. */
  const MARINE_DIR = 'assets/enemies/marinos/';
  const MARINE_ART = {"shark":{"src":"tiburon","cell":[321,216],"frames":[[34,28,253,160,34,28],[372,36,218,143,51,36],[694,45,217,125,52,45],[1011,41,224,134,48,41],[1342,38,205,140,58,38],[1656,44,218,128,51,44],[58,261,204,126,58,45],[360,248,242,152,39,32],[691,246,222,156,49,30],[1018,246,211,156,55,30],[1335,242,219,163,51,26],[1659,233,212,182,54,17],[54,441,213,198,54,9],[377,468,209,144,56,36],[674,473,257,134,32,41],[979,474,289,132,16,42],[1296,475,296,130,12,43],[1614,472,303,135,9,40],[20,690,280,131,20,42],[362,686,239,140,41,38],[690,684,224,144,48,36],[1009,681,228,150,46,33],[1336,681,216,150,52,33],[1665,680,201,152,60,32],[63,906,195,132,63,42],[388,899,187,145,67,35],[690,891,224,161,48,27],[1017,890,212,163,54,26],[1336,890,216,164,52,26],[1659,895,213,153,54,31],[49,1112,222,151,49,32],[377,1115,208,146,56,35],[699,1121,206,133,57,41]],"anims":{"swim":[[0,1,2,3,4,5,6],100,1],"bite":[[7,8,9,10,11,12,13],91,0],"dash_bite":[[14,15,16,17,18],77,0],"hurt":[[19,20,21,22,23,24,25],111,0],"death":[[26,27,28,29,30,31,32],143,0]},"fx":[[9,9,137,107]]},"piranha":{"src":"pirana","cell":[289,180],"frames":[[35,11,218,157,35,11],[328,15,210,150,39,15],[619,20,206,140,41,20],[907,17,208,146,40,17],[1196,17,208,145,40,17],[1487,15,205,150,42,15],[42,200,205,140,42,20],[334,204,198,131,45,24],[618,207,209,126,40,27],[904,198,214,144,37,18],[1185,198,231,144,29,18],[1471,200,237,139,26,20],[9,372,271,156,9,12],[327,386,213,127,38,26],[626,380,193,140,48,20],[913,374,197,151,46,14],[1192,377,217,145,36,17],[1478,369,223,162,33,9],[31,551,227,157,31,11],[328,555,211,149,39,15],[622,555,200,150,44,15],[923,563,177,134,56,23],[1217,557,167,145,61,17],[1496,557,186,146,51,17],[59,730,171,160,59,10],[344,731,178,158,55,11],[630,732,184,156,52,12],[923,736,176,147,56,16],[1204,732,192,156,48,12],[1493,734,193,152,48,14],[44,920,201,139,44,20],[344,921,178,138,55,21],[626,923,193,133,48,23],[919,924,184,132,52,24],[1179,923,242,133,23,23]],"anims":{"swim":[[0,1,2,3,4,5,6],83,1],"bite":[[7,8,9,10,11,12,13],77,0],"hurt":[[14,15,16,17,18,19,20],111,0],"stun":[[21,22,23,24,25,26,27],167,1],"death":[[28,29,30,31,32,33,34],143,0]},"fx":[[25,9,199,142],[296,20,154,120],[535,20,175,119],[789,13,164,134],[1037,18,167,123],[61,186,126,108],[258,179,231,121],[521,194,202,92],[787,191,168,97],[1033,189,174,102]]},"pulpo":{"src":"pulpo","cell":[322,196],"frames":[[40,9,242,178,40,9],[368,9,229,177,46,9],[692,12,226,171,48,12],[1007,12,240,172,41,12],[1326,12,245,172,38,12],[1648,12,245,172,38,12],[55,231,212,125,55,35],[370,232,225,123,48,36],[691,233,228,122,47,37],[1006,229,242,129,40,33],[1328,229,242,129,40,33],[1646,231,250,125,36,35],[49,414,224,151,49,22],[366,411,233,157,44,19],[681,409,247,161,37,17],[1003,409,248,162,37,17],[1311,410,275,159,23,18],[1648,418,245,144,38,26],[53,620,215,131,53,32],[374,608,218,155,52,20],[676,608,257,155,32,20],[992,616,269,139,26,28],[1311,624,275,124,23,36],[1636,625,270,122,26,37],[62,807,197,150,62,23],[367,808,231,147,45,24],[690,808,229,147,46,24],[1005,807,244,150,39,23],[1323,807,251,150,35,23],[1619,815,304,134,9,31],[52,999,218,158,52,19],[375,998,215,159,53,18],[698,1001,213,154,54,21],[1020,1007,213,141,54,27],[1339,1010,220,135,51,30],[1663,1022,215,111,53,42],[48,1223,226,102,48,47]],"anims":{"idle":[[0,1,2,3,4,5],143,1],"swim":[[6,7,8,9,10,11],111,1],"bite":[[12,13,14,15,16,17],91,0],"tentacle_slam":[[18,19,20,21,22,23],111,0],"ink_attack":[[24,25,26,27,28,29],125,0],"hurt":[[30,31,32,33],111,0],"death":[[34,35,36],200,0]},"fx":null},"poseidon":{"src":"poseidon","cell":[323,267],"frames":[[34,9,254,249,34,9],[359,18,251,230,36,18],[676,32,263,202,30,32],[998,43,265,180,29,43],[1319,52,269,163,27,52],[1645,65,262,137,30,65],[67,279,188,242,67,12],[388,281,192,238,65,14],[683,286,248,228,37,19],[981,299,298,202,12,32],[1301,310,305,180,9,43],[1631,293,291,215,16,26],[58,547,206,241,58,13],[371,553,226,229,48,19],[682,553,251,229,36,19],[995,561,270,213,26,27],[1304,560,299,214,12,26],[1633,563,286,208,18,29],[56,818,211,232,56,17],[376,826,217,217,53,25],[699,821,216,226,53,20],[1009,845,243,179,40,44],[1330,866,246,137,38,65],[1633,867,287,135,18,66]],"anims":{"idle_swim":[[0,1,2,3,4,5],111,1],"trident_attack":[[6,7,8,9,10,11],100,0],"tidal_attack":[[12,13,14,15,16,17],125,0],"hurt":[[18,19,20],125,0],"death":[[21,22,23],167,0]},"fx":[[35,37,108,97],[187,19,160,133],[377,9,136,153]]}};
  const MARINE_BODY = { shark: 193, piranha: 173, pulpo: 193, poseidon: 194 };
  const marineReady = (kind) => !!MARINE_ART[kind] && ready(image(MARINE_DIR + MARINE_ART[kind].src + '.webp'));
  function marineAnim(f) {
    const k = f.kind, st = f.state;
    if (f.dead) return ['death', f.deadT];
    if (f.flash > 0) return ['hurt', 0.2 - f.flash];
    if (k === 'poseidon') return st === 'windup' || st === 'charge' ? ['trident_attack', f.stateT] : st === 'aim' ? ['tidal_attack', f.stateT] : st === 'dizzy' ? ['hurt', f.stateT % 0.4] : ['idle_swim', null];
    if (k === 'pulpo') return st === 'aim' ? ['ink_attack', f.stateT] : st === 'dizzy' ? ['hurt', f.stateT % 0.45] : [Math.abs(f.dir) ? 'swim' : 'idle', null];
    if (k === 'shark') return st === 'windup' ? ['bite', f.stateT] : st === 'charge' ? ['dash_bite', f.stateT] : st === 'dizzy' ? ['hurt', f.stateT % 0.8] : ['swim', null];
    return st === 'windup' || st === 'charge' ? ['bite', f.stateT] : st === 'dizzy' ? ['stun', null] : ['swim', null];   // piraña
  }
  function productionFrame(id, clipName, t, loop = false, ms = 0, progress = null) {
    const a = NS.ART && NS.ART.PRODUCTION && NS.ART.PRODUCTION[id];
    const c = a && a.clips[clipName];
    if (!c) return null;
    const im = image(a.sheet);
    if (!ready(im)) return null;
    const n = c.frames.length;
    const i = progress === null ? waterFrameIndex(t, ms || c.ms, n, loop) : Math.min(n-1,Math.floor(Math.max(0,Math.min(1,progress))*n));
    const f = c.frames[i];
    if (!f || f[0]+f[2]>im.naturalWidth || f[1]+f[3]>im.naturalHeight) return null;
    return {im, f, ref:a.ref};
  }
  function drawProductionFrame(p, x, y, sc, face, alpha = 1, rot = 0) {
    const [sx,sy,sw,sh,ax,ay,direction] = p.f;
    ctx.save(); ctx.globalAlpha *= alpha; ctx.translate(x,y); if(rot)ctx.rotate(rot);
    ctx.scale(((face<0)!==(direction==='left')?-1:1)*sc,sc);
    ctx.drawImage(p.im,sx,sy,sw,sh,-ax,-ay,sw,sh); ctx.restore();
  }
  function drawMarineFoe(f, T) {
    const A = MARINE_ART[f.kind], im = image(MARINE_DIR + A.src + '.webp');
    const [name, t] = marineAnim(f), an = A.anims[name] || A.anims.swim || A.anims.idle_swim;
    if (f.kind==='shark') {
      const clip = name==='swim'?'nadar_lento':name==='death'?'morir':name==='bite'||name==='dash_bite'?'morder':null;
      const q = clip && productionFrame('tiburon_feroz',clip,t===null?T:t,t===null,0,name==='death'?f.deadT/0.45:null);
      if(q){
        // Target body height matches the existing shark's painted swim silhouette.
        const scale=(f.w*1.25)/MARINE_BODY.shark * 143/q.ref;
        drawProductionFrame(q,f.x,f.y+(f.dead?0:Math.sin(T*2.2+f.phase)*1.5),scale,f.dir);
        if(f.state==='windup'&&!f.dead)bang(f.x,f.y-44,T);
        return;
      }
    }
    const [list, ms, loop] = an;
    const i = t === null || loop ? Math.floor((T * 1000 + f.phase * 400) / ms) % list.length : Math.min(list.length - 1, Math.floor(Math.max(0, t) * 1000 / ms));
    const fr = A.frames[list[i]], s = (f.w * 1.25) / MARINE_BODY[f.kind];
    const [cw, ch] = A.cell;
    ctx.save();
    ctx.translate(f.x, f.y + (f.dead ? 0 : Math.sin(T * 2.2 + f.phase) * 1.5));
    if (f.dir < 0) ctx.scale(-1, 1);
    ctx.drawImage(im, fr[0], fr[1], fr[2], fr[3], (-cw / 2 + fr[4]) * s, (-ch / 2 + fr[5]) * s, fr[2] * s, fr[3] * s);
    ctx.restore();
    if ((f.state === 'windup' || f.state === 'aim') && !f.dead) bang(f.x, f.y - ch * s * 0.42, T);
  }

  /* ---------- V58.7 · Enemigos secretos y jefes nuevos (NS.ART.ATLAS_FOES, js/app/art_secretos.js) ----------
     Cuadros [x, y, w, h, ox, oy] respecto a un ancla fija por personaje (los pies si camina, el centro si nada): así no
     tiemblan. Se escala por el alto: el cuerpo en reposo (`ref` px) mide f.h × ATLAS_VIS u. Solo se usaron los cuadros
     completos del paquete (ver tools/arte/secretos_pack.py); lo que el arte no trae (el golpe del Pulpo del Abismo, su
     tinta y su chorro, los mareos) se dibuja con efectos encima de esos cuadros. */
  const ATLAS_FOES = () => (NS.ART && NS.ART.ATLAS_FOES) || {};
  const ATLAS_VIS = { pulpito: 1.55, buzito: 1.35, marciano: 1.12, astronino: 1.14, maestro: 1.13, pulpo_abismo: 1.45 };
  const ATLAS_LIFE = { maestro: 1.5, pulpo_abismo: 1.2, marciano: 0.75, astronino: 0.7, pulpito: 0.7, buzito: 0.6 };
  const atlasReady = (kind) => { const A = ATLAS_FOES()[kind]; return !!A && ready(image(A.src)); };
  const atlasLife = (f) => ATLAS_LIFE[f.kind] || 0.45;
  /** Animación del enemigo según su estado: [nombre, tiempo (null = bucle), efectos]. */
  function atlasPick(f) {
    const k = f.kind, st = f.state, T = NS.Enemies.TYPES[k] || {};
    const fx = {};
    if (f.dead) {
      if (k === 'maestro') return f.deadT < 0.42 ? ['fall', f.deadT, fx] : ['ko', f.deadT - 0.42, fx];
      if (k === 'pulpo_abismo') { fx.dy = f.deadT * 30; return ['ko', f.deadT, fx]; }
      if (k === 'buzito' || k === 'pulpito') fx.dy = f.deadT * 26;   // se hunde
      return ['death', f.deadT, fx];
    }
    if (st === 'windup' || st === 'aim' || st === 'shout') fx.bang = true;
    if (st === 'dizzy') fx.stars = true;
    switch (k) {
      case 'pulpito':
        if (st === 'charge') return ['tentacle', f.stateT, fx];
        if (st === 'windup') { fx.shake = 1.4; return ['idle', null, fx]; }
        if (st === 'aim') { fx.scale = 1 + 0.12 * Math.min(1, f.stateT / ((T.windup || 0.5) * 1.1)); return ['idle', null, fx]; }
        return [st === 'dizzy' ? 'idle' : 'swim', null, fx];
      case 'buzito':
        if (st === 'aim') return ['throw', f.stateT, fx];
        if (f.flash > 0 || st === 'dizzy') return ['hurt', f.flash > 0 ? 0.2 - f.flash : f.stateT % 0.4, fx];
        return ['swim', null, fx];
      case 'marciano':
        if (f.flash > 0 || st === 'recoil') return ['hurt', f.flash > 0 ? 0.2 - f.flash : f.stateT, fx];
        if (st === 'aim') { fx.charge = Math.min(1, f.stateT / (T.windup || 0.6)); return ['shoot', Math.min(f.stateT, 0.279), fx]; }
        if (f.shotT > 0) return ['shoot', 0.29, fx];
        if (st === 'dizzy') return ['hurt', f.stateT % 0.4, fx];
        return ['walk', null, fx];
      case 'astronino':
        if (f.flash > 0 || st === 'recoil') return ['hurt', f.flash > 0 ? 0.2 - f.flash : f.stateT, fx];
        if (st === 'aim') return ['throw', f.stateT, fx];
        if (st === 'windup') { fx.shake = 1.2; return ['idle', null, fx]; }
        if (st === 'charge') { fx.fast = 2; fx.lines = true; return ['walk', null, fx]; }
        if (st === 'dizzy') return ['hurt', f.stateT % 0.4, fx];
        return ['walk', null, fx];
      case 'maestro':
        if (f.flash > 0 || st === 'recoil') return ['hurt', f.flash > 0 ? 0.2 - f.flash : f.stateT, fx];
        if (st === 'windup') return ['ruler', f.stateT, fx];
        if (st === 'charge') { fx.swoosh = true; fx.lines = true; return ['run', null, fx]; }
        if (st === 'aim') return [f.throwKind === 'borrador' ? 'eraser' : 'book', f.stateT, fx];
        if (st === 'shout') { fx.shout = Math.min(1, f.stateT / (T.shoutWindup || 0.75)); return ['shout', null, fx]; }
        if (st === 'dizzy') {
          const rec = T.recover || 1.1;
          if (f.stateT > rec - 0.34) { fx.stars = false; return ['getup', f.stateT - (rec - 0.34), fx]; }
          fx.stars = false;   // el cuadro de mareo ya trae sus estrellas
          return ['dizzy', null, fx];
        }
        return ['walk', null, fx];
      case 'pulpo_abismo':
        if (st === 'windup') { fx.shake = 1.6; fx.glow = '#ffd36a'; fx.glowK = Math.min(1, f.stateT / (T.windup || 0.8)); return ['windup', 0, fx]; }
        if (st === 'charge') { fx.lines = true; fx.fast = 2.4; return ['swim', null, fx]; }
        if (st === 'aim') {
          fx.glow = f.shotKind === 'chorro' ? '#8ff3ff' : '#9b4dd6'; fx.glowK = Math.min(1, f.stateT / ((T.windup || 0.8) * 1.1));
          fx.scale = 1 + 0.08 * fx.glowK; return ['idle', null, fx];
        }
        return [st === 'dizzy' ? 'idle' : 'swim', null, fx];
      default: return ['idle', null, fx];
    }
  }
  const PRODUCTION_FOE = {
    pulpito:['pulpo_marino',{idle:'idle',swim:'nadar',tentacle:'tentaculo',death:'morir'}],
    buzito:['nino_marino',{idle:'idle',swim:'nadar',throw:'arrojar_piedra',hurt:'recibir_dano',death:'morir'}],
    marciano:['marciano_espacial',{walk:'caminar',shoot:'disparo',hurt:'recibir_dano',death:'morir'}],
    astronino:['nino_espacial',{idle:'idle',walk:'caminar',throw:'arrojar_piedra',hurt:'recibir_dano',death:'morir'}],
    maestro:['maestro_enojon',{idle:'idle',walk:'walk',run:'run',ruler:'ruler_attack',fall:'fall',getup:'getup',ko:'ko'}],
    pulpo_abismo:['pulpo_abismo',{idle:'idle',swim:'swim',windup:'tentacle_strike',ko:'ko',hurt:'hurt',dizzy:'stunned',strike:'tentacle_strike',recover:'recover'}]
  };
  function drawAtlasFoe(f, T) {
    const A = ATLAS_FOES()[f.kind], im = image(A.src);
    const [name, t, fx] = atlasPick(f);
    const an = A.anims[name] || A.anims.idle || A.anims.swim || A.anims.walk;
    const [list, ms, loop] = an;
    const speed = fx.fast || 1;
    const i = t === null || loop ? Math.floor((T * 1000 * speed + f.phase * 400) / ms) % list.length : Math.min(list.length - 1, Math.floor(Math.max(0, t) * 1000 / ms));
    let fr = A.frames[list[i]], bodyIm = im, bodyRef = A.ref;
    const prod = PRODUCTION_FOE[f.kind];
    if (prod) {
      let clip = prod[1][name], time = t === null ? T*speed + (f.phase||0)*0.4 : t, cycle = t===null || !!loop, progress = null;
      if (f.kind==='pulpo_abismo' && !f.dead) {
        if(f.flash>0){clip='hurt';time=Math.max(0,0.2-f.flash);cycle=false;}
        else if(f.state==='charge'){clip='tentacle_strike';time=f.stateT;cycle=false;}
        else if(f.state==='windup'){clip='tentacle_strike';time=0;cycle=false;}
        else if(f.state==='dizzy'){clip='stunned';time=f.stateT;cycle=true;fx.stars=false;}
      }
      if(f.dead){progress=Math.min(1,f.deadT/Math.max(0.15,atlasLife(f)*0.65));if(f.kind==='maestro')progress=Math.min(1,t/(name==='fall'?0.42:1));}
      const q = clip && productionFrame(prod[0],clip,time,cycle,0,progress);
      if(q){const [x,y,w,h,ax,ay]=q.f;fr=[x,y,w,h,-ax,-ay];bodyIm=q.im;bodyRef=q.ref;}
    }
    const s = f.h * (ATLAS_VIS[f.kind] || 1.2) / bodyRef * (fx.scale || 1);
    const flyer = !!NS.Enemies.TYPES[f.kind].flyer;
    const bob = flyer && !f.dead ? Math.sin(T * 2.2 + f.phase) * 1.5 : 0;
    const jit = fx.shake ? Math.sin(T * 55 + f.phase) * fx.shake : 0;
    const bodyH = bodyRef * s, d = f.dir || 1;
    const cy = flyer ? f.y : f.y - bodyH * 0.5;
    if (!flyer && !f.dead) ellipse(f.x, f.y + 1, Math.min(f.w * 0.8, 42), 4, '#06111b', 0.4);
    if (fx.glow) {   // carga de tinta / chorro / tentáculo: un resplandor que crece frente a la boca
      const gx = f.x + d * f.w * 0.42, k = fx.glowK || 0;
      circle(gx, f.y + 2, 6 + k * 16, fx.glow, 0.12 + 0.2 * k);
      ring(gx, f.y + 2, 5 + k * 13, 5 + k * 13, fx.glow, 0.35 + 0.4 * k, 2);
    }
    if (fx.lines) for (let k = 1; k <= 3; k++) line(f.x - d * (f.w * 0.5 + k * 9), cy - 8 + k * 6, f.x - d * (f.w * 0.5 + 16 + k * 12), cy - 8 + k * 6, '#ffffff', 0.42 - k * 0.1, 1.6);
    ctx.save();
    ctx.translate(f.x + jit, f.y + bob + (fx.dy || 0));
    if (d < 0) ctx.scale(-1, 1);
    ctx.drawImage(bodyIm, fr[0], fr[1], fr[2], fr[3], fr[4] * s, fr[5] * s, fr[2] * s, fr[3] * s);
    if (f.flash > 0 && !f.dead) {
      const sil = silhouette(bodyIm, '#ffffff');
      if (sil) { ctx.globalAlpha = Math.min(1, f.flash / 0.2) * 0.75; ctx.drawImage(sil, fr[0], fr[1], fr[2], fr[3], fr[4] * s, fr[5] * s, fr[2] * s, fr[3] * s); ctx.globalAlpha = 1; }
    }
    if (fx.charge) {   // marciano: el orbe crece en su puño
      const k = fx.charge;
      circle(f.w * 0.75, -f.h * 0.6, 3 + k * 6, '#e9a6ff', 0.35 + 0.4 * k); circle(f.w * 0.75, -f.h * 0.6, 1.5 + k * 3, '#ffffff', 0.8);
    }
    if (fx.swoosh) {   // maestro: la regla barre el aire frente a él
      const a0 = -1.2 + ((T * 9) % 1) * 1.6;
      ctx.globalAlpha = 0.75; ctx.strokeStyle = '#ffd34a'; ctx.lineWidth = 4; ctx.beginPath();
      ctx.arc(f.w * 0.35, -f.h * 0.62, f.h * 0.55, a0, a0 + 0.9); ctx.stroke();
      ctx.globalAlpha = 0.35; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(f.w * 0.35, -f.h * 0.62, f.h * 0.55, a0 - 0.25, a0 + 0.6); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (fx.shout) {   // maestro: ondas del grito saliendo de la boca
      for (let k = 0; k < 3; k++) {
        const r = 8 + ((T * 2.2 + k / 3) % 1) * 26 * (0.4 + fx.shout);
        ctx.globalAlpha = 0.55 * (1 - ((T * 2.2 + k / 3) % 1)); ctx.strokeStyle = '#fff2a0'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.arc(f.w * 0.3, -f.h * 0.86, r, -0.7, 0.7); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    if (fx.stars && !f.dead) {
      // Los que nadan: girando abiertas alrededor de la cabeza (arriba va su barra) y claras (el pulpo jefe tiene corona amarilla).
      const hy = flyer ? f.y - bodyH * 0.3 : f.y - bodyH * 1.02, rx = bodyH * (flyer ? 0.42 : 0.22), col = flyer ? '#fffbe0' : '#ffe14a';
      for (let k = 0; k < 3; k++) { const a = T * 6 + k * 2.1; circle(f.x + Math.cos(a) * rx, hy + Math.sin(a) * (flyer ? 7 : 4), flyer ? 3 : 2.4, col); }
    }
    if (fx.bang && !f.dead) bang(f.x, (flyer ? f.y - bodyH * 0.62 : f.y - bodyH * 1.08), T);
  }
  /* ---------- V58.8.28 · Enemigos secretos extra (NS.ART.EXTRA_FOES, js/app/art_extra.js) ----------
     Mismo enemigo base (dron, murciélago, piraña, pulpo) con otro arte: la animación sale de su estado. */
  const EXTRA = () => (NS.ART && NS.ART.EXTRA_FOES) || {};
  const extraReady = (skin) => { const A = EXTRA()[skin]; return !!A && ready(image(A.src)); };
  const EXTRA_LIFE = 0.85;
  function extraPick(f) {
    const st = f.state, T = NS.Enemies.TYPES[f.kind] || {}, fx = {};
    const prog = (dur) => Math.max(0, Math.min(0.999, f.stateT / Math.max(0.05, dur)));
    if (f.dead) return ['derrota', Math.min(0.999, f.deadT / EXTRA_LIFE), fx];
    if (st === 'dizzy') fx.stars = true;
    switch (f.skin) {
      case 'robot_centinela':
        if (st === 'aim') { fx.bang = true; return ['disparo', prog((T.windup || 0.6) * (f.reaction || 1)), fx]; }
        return [f.cool > (T.cooldown || 2.4) * 0.8 ? 'embestida' : 'hover', null, fx];
      case 'murcielago_alienigena':
        if (st === 'sleep') return ['vuelo', null, Object.assign(fx, { slow: 0.35 })];
        if (st === 'alert') { fx.bang = true; return ['mordida', null, fx]; }
        if (st === 'swoop') return ['picada', null, fx];
        return ['vuelo', null, fx];
      case 'pirana_furiosa':
        if (st === 'windup') { fx.bang = true; return ['mordida', prog(T.windup || 0.46), fx]; }
        if (st === 'charge') return ['persecucion', null, Object.assign(fx, { lines: true })];
        return ['nado_lento', null, fx];
      case 'marciano_v2':
        if (f.flash > 0 || st === 'recoil') return ['hurt', 0, fx];
        if (st === 'aim') { fx.bang = true; return ['shoot', Math.min(0.74, prog((T.windup || 0.62) * (f.reaction || 1)) * 0.75), fx]; }
        if (f.shotT > 0) return ['shoot', 0.9, fx];
        if (st === 'dizzy') { fx.stars = false; return ['dizzy', null, fx]; }   // el cuadro ya trae los ojos cerrados
        return [Math.abs(f.vx || 0) > 4 || st === 'patrol' ? 'walk' : 'idle', null, fx];
      case 'medusa_electrica':
        if (st === 'aim') { fx.bang = true; return ['descarga', prog((T.windup || 0.62) * 1.1), fx]; }
        return [Math.abs(f.vx || 0) > 8 ? 'desplazamiento' : 'flotacion', null, fx];
      // V58.8.29 · Jefes del paquete «RECURSOS_CURADOS_V1» (misma conducta; la animación sale del estado).
      case 'poseidon_v2':
        if (f.flash > 0) return ['hurt', 0, fx];
        if (st === 'windup') { fx.bang = true; return ['impulso', prog((T.windup || 0.95) * (f.reaction || 1)), fx]; }
        if (st === 'charge') return ['tridente', null, Object.assign(fx, { lines: true })];
        if (st === 'aim') { fx.bang = true; return ['ola', prog((T.windup || 0.95) * 1.1 * (f.reaction || 1)), fx]; }
        if (st === 'dizzy') return ['hurt', 0, fx];
        return ['flota', null, fx];
      case 'pulpo_rey':
        if (f.flash > 0) return ['hurt', 0, fx];
        if (st === 'windup') { fx.bang = true; return ['tentaculo_carga', prog((T.windup || 0.8) * (f.reaction || 1)), fx]; }
        if (st === 'charge') return ['tentaculo', null, Object.assign(fx, { lines: true })];
        if (st === 'aim') { fx.bang = true; return ['tinta', prog((T.windup || 0.8) * 1.1 * (f.reaction || 1)), fx]; }
        if (st === 'dizzy') { fx.stars = false; return ['mareo', null, fx]; }   // el cuadro trae su mareo
        return [f.enraged ? 'nado' : 'flota', null, fx];
      case 'emperador_marciano': {
        if (f.flash > 0) return ['hurt', 0, fx];
        if (st === 'aim') { fx.bang = true; return ['carga', prog((T.windup || 0.64) * (f.reaction || 1)), fx]; }
        const cd = (T.cooldown || 2.4) * (f.reaction || 1), after = cd - (f.cool || 0);
        if (st === 'fly' && after >= 0 && after < 0.5) return ['disparo', after / 0.5, fx];
        if (st === 'dizzy') { fx.stars = false; return ['mareo', null, fx]; }
        return [f.enraged ? 'avance' : 'flota', null, fx];
      }
      default: return [Object.keys(EXTRA()[f.skin].anims)[0], null, fx];
    }
  }
  function drawExtraFoe(f, T) {
    const A = EXTRA()[f.skin], im = image(A.src);
    const [name, t, fx] = extraPick(f);
    const [list, ms, loop] = A.anims[name];
    const i = t === null ? Math.floor((T * 1000 * (fx.slow || 1) + f.phase * 400) / ms) % list.length : Math.min(list.length - 1, Math.floor(t * list.length));
    const fr = A.frames[list[i]];
    const s = f.h * A.vis / A.ref, d = f.dir || 1, feet = A.anchor === 'feet';
    const bob = !f.dead && !feet ? Math.sin(T * 2.2 + f.phase) * 1.5 : 0;
    if (feet && !f.dead) ellipse(f.x, f.y + 1, Math.min(f.w * 0.8, 42), 4, '#06111b', 0.4);
    if (fx.lines) for (let k = 1; k <= 3; k++) line(f.x - d * (f.w * 0.6 + k * 9), f.y - 8 + k * 5, f.x - d * (f.w * 0.6 + 18 + k * 12), f.y - 8 + k * 5, '#ffffff', 0.42 - k * 0.1, 1.6);
    ctx.save();
    ctx.translate(f.x, f.y + bob);
    if (d < 0) ctx.scale(-1, 1);
    ctx.drawImage(im, fr[0], fr[1], fr[2], fr[3], fr[4] * s, fr[5] * s, fr[2] * s, fr[3] * s);
    if (f.flash > 0 && !f.dead) {
      const sil = silhouette(im, '#ffffff');
      if (sil) { ctx.globalAlpha = Math.min(1, f.flash / 0.2) * 0.75; ctx.drawImage(sil, fr[0], fr[1], fr[2], fr[3], fr[4] * s, fr[5] * s, fr[2] * s, fr[3] * s); ctx.globalAlpha = 1; }
    }
    ctx.restore();
    const bodyH = A.ref * s, cy = feet ? f.y - bodyH * 0.5 : f.y;
    if (fx.stars && !f.dead) for (let k = 0; k < 3; k++) { const a = T * 6 + k * 2.1; circle(f.x + Math.cos(a) * bodyH * 0.4, cy - bodyH * 0.35 + Math.sin(a) * 6, 3, '#fffbe0'); }
    if (fx.bang && !f.dead) bang(f.x, cy - bodyH * 0.62, T);
  }

  /* Proyectiles con el arte del paquete (orbe, tinta, piedras, borrador): `scale` = alto en u por unidad de radio. */
  const ATLAS_SHOT = { orbe: ['marciano', 2.6, 'vel'], tinta: ['pulpito', 2.7, 'wobble'], piedra_mar: ['buzito', 2.3, 'vel'],
    roca: ['astronino', 2.4, 'vel'], borrador: ['maestro', 2.4, 'spin'] };
  function drawAtlasShot(s, T) {
    const def = ATLAS_SHOT[s.kind], A = def && ATLAS_FOES()[def[0]];
    if (!A || !A.anims.shot || !ready(image(A.src))) return false;
    const [list, ms] = A.anims.shot, fr = A.frames[list[Math.floor((T * 1000 + s.x) / ms) % list.length]];
    const k = (s.r * def[1]) / Math.max(4, fr[3]);
    ctx.save(); ctx.translate(s.x, s.y);
    if (def[2] === 'vel') ctx.rotate(Math.atan2(s.vy, s.vx));
    else if (def[2] === 'spin') ctx.rotate((T * 10 + s.x * 0.05) % (Math.PI * 2));
    else ctx.rotate(Math.sin(T * 6 + s.x * 0.03) * 0.15);
    ctx.drawImage(image(A.src), fr[0], fr[1], fr[2], fr[3], fr[4] * k, fr[5] * k, fr[2] * k, fr[3] * k);
    ctx.restore();
    return true;
  }

  /** V58.7 · Atlas de los enemigos secretos y jefes nuevos y fondos de las zonas secretas (precarga y sin conexión). */
  function secretUrls() {
    const B = (NS.ART && NS.ART.SECRET_BG) || {};
    return [...Object.values(ATLAS_FOES()).map((a) => a.src), ...Object.values(EXTRA()).map((a) => a.src), ...Object.values(B).map((b) => b.src)];
  }

  function drawSchoolBossWarning(G,V,T){
    if(!G.world.schoolFinal||G.room)return;
    const f=G.world.foes.find(q=>q.id===G.world.schoolFinal.bossId&&!q.dead);
    if(!f||f.y<V.y1||f.y>V.y2+50)return;
    const cfg=NS.Enemies.TYPES.maestro, d=f.dir||1;
    if(f.state==='windup'){
      // Ground marker predicts the actual maximum charge travel, limited by patrol edges.
      const end=Math.max(f.minX,Math.min(f.maxX,f.x+d*f.spd*cfg.chargeMul*cfg.charge));
      const x1=Math.min(f.x,end)-f.w/2,x2=Math.max(f.x,end)+f.w/2;
      const opacity=.28+.35*Math.min(1,f.stateT/(cfg.windup*f.reaction));
      fillRect(x1,f.y+2,x2-x1,5,'#f2aa66',opacity);
      for(let x=x1+9;x<x2-5;x+=16)line(x-4,f.y+7,x+3,f.y+2,'#ffe3aa',opacity,1.4);
    }else if(f.state==='shout'){
      const width=Math.min(145,35+110*f.stateT/(cfg.shoutWindup*f.reaction));
      line(f.x-width,f.y+3,f.x+width,f.y+3,'#f3b47e',.55,3);
    }else if(f.state==='dizzy'){
      const remain=Math.max(0,1-f.stateT/cfg.recover);
      fillRR(f.x-25,f.y+9,50,5,2,'#142927',.9);fillRR(f.x-24,f.y+10,48*remain,3,1,'#a9e3c2',.95);
    }
  }
  // Guardián de bloques. Cada extremidad gira en su articulación y la bota de apoyo queda en y=0.
  function drawGuardian(f, T) {
    const tell = f.state === 'windup', charge = f.state === 'charge', dazed = f.state === 'dizzy';
    const step = (f.state === 'patrol' || charge) && !f.dead ? Math.sin(T * (charge ? 13 : 5) + f.phase) : 0;
    const coat = ['#318e92', '#716ab5', '#3776a5'][f.scene % 3] || '#318e92';
    const skin = '#c98e65', light = '#e5ae87', hair = '#342b36';
    ctx.save(); ctx.translate(f.x, f.y); ctx.scale(f.dir, 1);
    if (f.dead) { ctx.rotate(Math.min(1.4, f.deadT * 5)); ctx.globalAlpha *= Math.max(0, 1 - f.deadT / .45); }
    else if (f.flash > 0) ctx.globalAlpha *= .65;
    ellipse(0, 0, 16, 3, '#182c39', .36);
    function leg(x, swing) {
      const lift = Math.max(0, swing) * 3;
      fillRect(x + swing * 3, -17 - lift, 9, 14, '#3b4765');
      fillRR(x + swing * 3 - 1, -5 - lift, 12, 5, 1, '#273248');
      fillRect(x + swing * 3, -2 - lift, 11, 2, '#eddfbb');
    }
    leg(-10, step); leg(2, -step);
    const lean = charge ? 2 : tell ? -2 : 0;
    ctx.translate(lean, dazed ? 2 : 0);
    fillRR(-12, -34, 25, 18, 2, coat);
    fillRect(-12, -34, 5, 18, '#304b64'); fillRect(-3, -34, 13, 3, '#dfc988');
    fillRect(-2, -30, 3, 11, '#a8ded1'); fillRect(5, -27, 5, 3, '#f1d56d');
    fillRect(-13, -32, 6, 13, coat); fillRR(-13, -21, 7, 7, 1, skin);
    ctx.save(); ctx.translate(11, -31);
    ctx.rotate(tell ? -1.95 : charge ? -1.45 : step * .38);
    fillRect(-3, 0, 7, 10, coat); fillRR(-3, 9, 7, 7, 1, light); ctx.restore();
    fillRR(-9, -52, 22, 18, 2, light);
    fillRect(-9, -49, 5, 14, skin); fillRect(-10,-53,22,5,hair);
    fillRect(-10,-50,5,10,hair); fillRect(4,-50,8,3,hair);
    fillRect(4,-45,3,dazed ? 1 : 3,'#322b38'); fillRect(10,-45,2,dazed ? 1 : 3,'#322b38');
    fillRect(6,-38,4,1.5,'#874e4c');
    if (tell) bang(0,-62,T);
    if (dazed) { for (let i = 0; i < 3; i++) circle(Math.cos(T * 7 + i * 2.1) * 13,-59 + Math.sin(T * 7 + i * 2.1) * 3,2,'#ffe68b'); }
    ctx.restore();
  }

  /* V63.7 · El Gran Guardián de la Cascada (jefe final de Parafalls). El mismo niño de bloques que los guardianes,
     más grande, con corona de bloques de agua y una capa de cascada. Poses con aviso claro: puño arriba = embestida;
     bloque sobre la cabeza = lanzamiento; dos brazos arriba = golpe con olas. Al vencerlo se encoge, la corona sale
     volando y vuelve a ser un niño (se esfuma en destellos). Los primitivos reinician globalAlpha: la opacidad se pasa
     a cada trazo (`A`). */
  function drawGuardianKing(f, T) {
    const dead = f.dead, dT = dead ? f.deadT : 0;
    if (dead && dT > 1.25) return;
    const A = dead ? Math.max(0, Math.min(1, (1.25 - dT) / 0.45)) : f.flash > 0 ? 0.72 : 1;
    const st = f.state, tell = st === 'windup', charge = st === 'charge', dazed = st === 'dizzy', aim = st === 'aim', slam = st === 'slam';
    const rage = !!f.enraged && !dead;
    if (!dead) drawBossFX(f, T);
    const k = dead ? 1.75 - Math.min(1, dT / 0.7) * 0.75 : 1.75;
    const step = (st === 'patrol' || charge) && !dead ? Math.sin(T * (charge ? 13 : 5) + f.phase) : 0;
    const coat = rage ? '#2b4f9f' : '#1f7590', trim = '#ffd76a', skin = '#c98e65', light = '#e5ae87', hair = '#342b36';
    ctx.save(); ctx.translate(f.x, f.y);
    if (f.flash > 0 && !dead) { const pu = Math.sin(Math.min(1, f.flash / 0.2) * Math.PI) * 0.1; ctx.scale(1 + pu, 1 - pu); }
    ctx.scale(f.dir * k, k);
    ellipse(0, 1, 19, 3.4, '#0d2533', 0.4 * A);
    // Capa de cascada: franjas de agua que caen detrás del cuerpo (más agitadas enojado).
    for (let i = 0; i < 5; i++) {
      const x = -16 + i * 3.2, w = 3.4, sway = Math.sin(T * (rage ? 7 : 4) + i * 1.3 + f.phase) * 1.6;
      fillRR(x + sway - 3, -33, w, 30 - (i % 2) * 4, 1.5, i % 2 ? '#7fdcff' : '#3fb6ea', 0.55 * A);
      circle(x + sway - 1.3, -3 - (i % 2) * 4 + Math.sin(T * 9 + i) * 1.2, 1.4, '#e8fbff', 0.7 * A);
    }
    function leg(x, swing) {
      const lift = Math.max(0, swing) * 3;
      fillRect(x + swing * 3, -17 - lift, 9, 14, '#2c3a5c', A);
      fillRR(x + swing * 3 - 1, -5 - lift, 12, 5, 1, '#1f2840', A);
      fillRect(x + swing * 3, -2 - lift, 11, 2, '#7fdcff', A);
    }
    leg(-10, step); leg(2, -step);
    const lean = charge ? 2.5 : tell ? -2 : slam ? -1 : 0;
    ctx.translate(lean, dazed ? 2 : 0);
    // Torso con faja dorada y la gema de agua.
    fillRR(-12, -34, 25, 18, 2, coat, A);
    fillRect(-12, -34, 5, 18, '#173d5a', A); fillRect(-12, -23, 25, 3, trim, A);
    fillRR(-1, -31, 7, 7, 1.5, '#7fe6ff', A); fillRect(0, -30, 2.5, 2.5, '#ffffff', 0.85 * A);
    function arm(px, py, ang, back) {
      ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
      fillRect(-3, 0, 7, 10, back ? '#1a5f78' : coat, A); fillRect(-3, 7, 7, 2, trim, A); fillRR(-3, 9, 7, 7, 1, back ? skin : light, A);
      ctx.restore();
    }
    const aF = aim || slam ? -2.85 : tell ? -1.95 : charge ? -1.45 : step * 0.38;
    const aB = slam ? -3.55 : aim ? -3.3 : step * -0.3;   // en V: el brazo de atrás se abre hacia atrás
    arm(-10, -32, aB, true);
    // Cabeza, pelo y ojos (enojado: brillan como el agua).
    fillRR(-9, -52, 22, 18, 2, light, A);
    fillRect(-9, -49, 5, 14, skin, A); fillRect(-10, -53, 22, 5, hair, A);
    fillRect(-10, -50, 5, 10, hair, A); fillRect(4, -50, 8, 3, hair, A);
    const eye = rage ? '#7ff6ff' : '#322b38';
    fillRect(4, -45, 3, dazed ? 1 : 3, eye, A); fillRect(10, -45, 2, dazed ? 1 : 3, eye, A);
    if (rage) { circle(5.5, -43.5, 3.2, '#7ff6ff', 0.25 * A); circle(11, -43.5, 3, '#7ff6ff', 0.25 * A); }
    fillRect(6, -38, 4, 1.5, '#874e4c', A);
    arm(11, -31, aF, false);
    // Corona de tres bloques de agua (sale volando al vencerlo).
    const cUp = dead ? dT * 46 : 0, cA = dead ? Math.max(0, 1 - dT / 0.8) : 1;
    for (let i = 0; i < 3; i++) {
      const bx = -8 + i * 7.5, by = -61 - (i === 1 ? 3 : 0) - cUp * (0.7 + i * 0.25) + Math.sin(T * 3 + i) * 0.8;
      fillRR(bx, by, 6.5, 6.5, 1, i === 1 ? '#57c8ff' : '#3a9fe0', cA * A);
      fillRect(bx + 1, by + 1, 2.5, 2, '#e8fbff', 0.8 * cA * A);
    }
    // Bloque que va a lanzar, sobre la cabeza.
    if (aim) {
      const lift = Math.min(1, f.stateT / 0.3);
      fillRR(-5, -80 - lift * 4, 16, 16, 2, '#3aa7e0', A); fillRect(-3, -78 - lift * 4, 6, 4, '#e8fbff', 0.75 * A);
      ring(3, -72 - lift * 4, 12 + Math.sin(T * 14) * 1.5, 12 + Math.sin(T * 14) * 1.5, '#bff3ff', 0.55 * A, 1.4);
    }
    if (slam) {
      const q = Math.min(1, f.stateT / 0.5);
      for (let i = 0; i < 4; i++) circle(-8 + i * 7, -72 - q * 6 + Math.sin(T * 12 + i) * 2, 2.2, '#bff3ff', 0.8 * A);
    }
    if (tell || aim || slam) bang(1, aim ? -94 : -70, T);
    if (dazed) { for (let i = 0; i < 3; i++) circle(Math.cos(T * 7 + i * 2.1) * 13, -64 + Math.sin(T * 7 + i * 2.1) * 3, 2, '#ffe68b', A); }
    ctx.restore();
    // Al vencerlo: destello blanco y chispas de agua mientras vuelve a ser niño.
    if (dead) {
      const p = Math.min(1, dT / 1.25);
      circle(f.x, f.y - 40, 26 + p * 30, '#ffffff', 0.4 * (1 - p));
      for (let i = 0; i < 10; i++) {
        const a = i * 0.628 + T * 2, r = 18 + p * 46;
        circle(f.x + Math.cos(a) * r, f.y - 40 + Math.sin(a) * r * 0.75, 2.2, i % 2 ? '#bff3ff' : '#ffe68b', 1 - p);
      }
      return;
    }
    // Barra de vida con el nombre (como los demás jefes; V64: salvo con la barra grande en pantalla).
    if (f.hudBar) return;
    const vis = f.h * 1.72;
    ctx.font = '900 7px system-ui,-apple-system,Segoe UI,sans-serif';
    const bw = Math.max(58, Math.min(104, f.w + 18), ctx.measureText(f.bossName).width + 12), by = f.y - vis - 7;
    fillRR(f.x - bw / 2, by - 17, bw, 14, 5, '#132330', 0.88);
    text(f.bossName, f.x, by - 10, 7, '#fff0bd');
    fillRR(f.x - bw / 2, by, bw, 5, 2, '#251c24', 0.95);
    fillRR(f.x - bw / 2, by, bw * Math.max(0, f.hp / f.maxHp), 5, 2, rage ? '#5fd6ff' : '#ff6868', 1);
  }

  function drawFoes(G, V, T) {
    const t9 = T * 9;
    for (const f of G.world.foes) {
      if (f.x < V.x1 - 50 || f.x > V.x2 + 50 || f.y < V.y1 - 60 || f.y > V.y2 + 50) continue;
      // V58.7: los del atlas nuevo terminan su animación de derrota (el maestro cae y queda noqueado) antes de esfumarse.
      if (f.region !== G.region) continue;
      if (f.kind === 'guardian') { if (!f.dead || f.deadT <= .45) drawGuardian(f, T); continue; }
      if (f.kind === 'guardian_rey') { drawGuardianKing(f, T); continue; }
      const extra = !!f.skin && extraReady(f.skin);   // V58.8.28: arte alterno
      const atlas = !extra && atlasReady(f.kind), life = extra ? EXTRA_LIFE : atlas ? atlasLife(f) : 0.45;
      if (f.dead && f.deadT > life) continue;
      const a = f.dead ? (atlas || extra ? Math.min(1, (life - f.deadT) / (life * 0.35)) : 1 - f.deadT / 0.45) : 1;
      // V58.1: en el mar y en la Luna el niño lleva traje de buzo o de astronauta (si sus cuadros cargaron).
      const fTheme = f.kind === 'kid' && f.scene >= 0 && G.world.scenes[f.scene] ? G.world.scenes[f.scene].theme : null;
      const suit = fTheme === 'submarino' && f.plat && f.plat.underwater ? 'kid_buzo' : fTheme === 'espacial' ? 'kid_astronauta' : null;
      const sk = f.kind === 'bravo' ? 'dog' : suit && enemyReady(suit) ? suit : f.kind;
      const useSprite = !atlas && !extra && !!ESPR[sk] && enemyReady(sk);
      const marine = !atlas && !extra && !useSprite && marineReady(f.kind);   // V58.2: piraña, tiburón, pulpo y Poseidón con su atlas
      drawToxiThreat(f, T);
      drawBossFX(f, T);
      ctx.save();
      if (f.isBoss && f.flash > 0 && !f.dead) {
        const punch = Math.sin(Math.min(1, f.flash / 0.2) * Math.PI) * 0.12;
        ctx.translate(f.x, f.y); ctx.scale(1 + punch, 1 - punch); ctx.translate(-f.x, -f.y);
      }
      if (f.dead && !useSprite && !marine && !atlas && !extra) { ctx.globalAlpha = a; ctx.translate(f.x, f.y); ctx.scale(1, -1); ctx.translate(-f.x, -f.y + 18); }
      else if (f.dead) ctx.globalAlpha = a;
      const b = Math.sin(t9 + f.x) * 1.5, d = f.dir, fl = f.flash > 0;
      if (extra) { drawExtraFoe(f, T); }
      else if (atlas) { drawAtlasFoe(f, T); }
      else if (useSprite) { drawEnemySprite(f, T, sk); }
      else if (marine) { drawMarineFoe(f, T); }
      else if (f.kind === 'piranha' || f.kind === 'shark') {
        // V57: siluetas acuáticas con hitbox próxima al cuerpo; giro horizontal,
        // cola y aletas animadas. No genera ni requiere sprites imaginarios.
        const shark = f.kind === 'shark', w = f.w, h = f.h;
        const tail = Math.sin(T * (shark ? 11 : 18) + f.phase) * h * 0.26;
        const body = fl ? '#ffffff' : shark ? '#4d8cab' : '#37cfa0';
        const dorsal = shark ? '#31556f' : '#178d7b';
        ctx.save();
        ctx.translate(f.x, f.y);
        if (d < 0) ctx.scale(-1, 1);
        // Cola que no sobrepasa más de media anchura total del box visible.
        tri(-w * 0.27, 0, -w * 0.49, -h * 0.38 + tail, -w * 0.49, h * 0.38 + tail, dorsal);
        ellipse(0, 0, w * 0.35, h * 0.4, body);
        tri(-w * 0.15, -h * 0.26, 0, -h * 0.56, w * 0.09, -h * 0.22, dorsal);
        tri(-w * 0.08, h * 0.24, -w * 0.2, h * 0.52, w * 0.1, h * 0.29, dorsal);
        // Hocico, ojo grande, boca reconocible y dientes del tiburón.
        ellipse(w * 0.23, -h * 0.03, w * 0.21, h * 0.22, body);
        line(w * 0.18, h * 0.17, w * 0.45, h * 0.18, '#072e39', 1, shark ? 3 : 1.6);
        if (shark) {
          for (let tooth = 0; tooth < 3; tooth++) {
            const tx = w * (0.23 + tooth * 0.085);
            tri(tx, h * 0.16, tx + w * 0.035, h * 0.3, tx + w * 0.065, h * 0.16, '#e9faff');
          }
        }
        circle(w * 0.22, -h * 0.12, Math.max(2.4, h * 0.09), '#061927');
        circle(w * 0.24, -h * 0.14, Math.max(1, h * 0.03), '#ffffff');
        if (f.state === 'windup') circle(w * 0.21, -h * 0.11, h * 0.16, '#ff6f83', 0.2);
        ctx.restore();
        if (f.state === 'windup') bang(f.x, f.y - h * 0.85, T);
      }
      else if (f.kind === 'drone') {
        // Antena, rotores y núcleo pulsante. Apuntado representado con
        // línea discontinua de advertencia (el disparo llegará después).
        const w = f.w, h = f.h, pulse = 0.55 + 0.45 * Math.sin(T * 9 + f.phase);
        if (f.state === 'aim') {
          const tx = Number.isFinite(f.targetX) ? f.targetX : f.x + d * 50;
          const ty = Number.isFinite(f.targetY) ? f.targetY : f.y;
          ctx.save();
          ctx.setLineDash([7, 7]);
          line(f.x, f.y, tx, ty, '#da9aff', 0.35 + pulse * 0.25, 1.8);
          ctx.setLineDash([]);
          ring(tx, ty, 12 + pulse * 3, 12 + pulse * 3, '#ff9be0', 0.45, 1.8);
          ctx.restore();
        }
        line(f.x - w * 0.35, f.y - h * 0.07, f.x - w * 0.66, f.y - h * 0.28, '#99d3e6', 0.9, 3);
        line(f.x + w * 0.35, f.y - h * 0.07, f.x + w * 0.66, f.y - h * 0.28, '#99d3e6', 0.9, 3);
        ellipse(f.x - w * 0.68, f.y - h * 0.33, w * 0.26, 2, '#d0acff', 0.7);
        ellipse(f.x + w * 0.68, f.y - h * 0.33, w * 0.26, 2, '#d0acff', 0.7);
        fillRR(f.x - w * 0.38, f.y - h * 0.4, w * 0.76, h * 0.79, 5,
          fl ? '#ffffff' : '#59658c', 1);
        fillRR(f.x - w * 0.25, f.y - h * 0.24, w * 0.5, h * 0.43, 4, '#18243d');
        circle(f.x, f.y - h * 0.04, h * 0.16 + pulse, f.state === 'aim' ? '#ff85d9' : '#8bf4f8');
        circle(f.x - 1, f.y - h * 0.09, 1.8, '#ffffff');
        line(f.x, f.y - h * 0.4, f.x, f.y - h * 0.64, '#9acbd1', 0.9, 2);
        circle(f.x, f.y - h * 0.7, 2.5, '#ffc4f0');
      }
      else if (f.kind === 'crab') {
        const walkA = Math.sin(T * 14 + f.x * 0.1), alert = f.state === 'alert', body = fl ? '#ffffff' : alert ? '#ff5a3c' : '#e0472f';
        ellipse(f.x, f.y + 1, 18, 4, '#06111b', 0.45);
        for (let i = -1; i <= 1; i++) for (const sd of [-1, 1]) line(f.x + sd * 9, f.y - 7 + i * 2, f.x + sd * (17 + walkA * 2 * sd), f.y, '#a8321f', 1, 2);
        ellipse(f.x, f.y - 9, 15, 8, body); ellipse(f.x - 3, f.y - 12, 8, 3, '#ff8a6a', 0.6);
        for (const sd of [-1, 1]) {
          line(f.x + sd * 4, f.y - 15, f.x + sd * 5, f.y - 22, '#a8321f', 1, 2); circle(f.x + sd * 5, f.y - 23, 2.6, '#fffdf3'); circle(f.x + sd * 5, f.y - 23, 1.2, '#1a1a1a');
          const cx = f.x + sd * 19, cy = f.y - 13 + (alert ? Math.sin(T * 20) * 2 : 0);
          line(f.x + sd * 12, f.y - 9, cx, cy, '#a8321f', 1, 3); circle(cx, cy, 5, body); tri(cx + sd * 2, cy - 4, cx + sd * 8, cy - 1, cx + sd * 2, cy, '#ffd0c4');
        }
        if (f.state === 'dizzy') for (let i = 0; i < 3; i++) { const an = T * 6 + i * 2.1; circle(f.x + Math.cos(an) * 12, f.y - 30 + Math.sin(an) * 3, 2.2, '#ffe14a'); }
      } else if (f.kind === 'robot') {
        const s = f.isBoss ? 1.25 : 1, wind = f.state === 'windup', chg = f.state === 'charge', dizzy = f.state === 'dizzy';
        ellipse(f.x, f.y + 1, 20 * s, 4, '#06111b', 0.45);
        fillRR(f.x - 17 * s, f.y - 9 * s, 34 * s, 9 * s, 4, '#2c3138');
        for (let i = 0; i < 4; i++) circle(f.x - 12 * s + i * 8 * s, f.y - 4.5 * s, 3 * s, '#5d6873');
        fillRR(f.x - 14 * s, f.y - 34 * s + b, 28 * s, 26 * s, 6, fl ? '#ffffff' : '#9aa6b8');
        fillRect(f.x - 14 * s, f.y - 22 * s + b, 28 * s, 3 * s, '#5d6873');
        fillRR(f.x - 10 * s + d * 2, f.y - 31 * s + b, 20 * s, 8 * s, 3, '#10202c');
        fillRect(f.x - 8 * s + d * 3, f.y - 29 * s + b, 16 * s, 4 * s, wind || chg ? '#ff4a5a' : dizzy ? '#ffe14a' : '#7fe9ff', 0.95);
        line(f.x, f.y - 34 * s + b, f.x, f.y - 42 * s + b, '#c9d2d8', 1, 2); circle(f.x, f.y - 43 * s + b, 2.6, wind ? '#ff4a5a' : '#d9ff65');
        line(f.x - d * 14 * s, f.y - 22 * s + b, f.x - d * 22 * s, f.y - (chg ? 20 : 14) * s + b, '#7a8796', 1, 4);
        line(f.x + d * 14 * s, f.y - 22 * s + b, f.x + d * (chg ? 26 : 21) * s, f.y - (chg ? 24 : 14) * s + b, '#7a8796', 1, 4);
        if (wind) bang(f.x, f.y - 52 * s, T);
        if (chg) for (let i = 1; i <= 3; i++) line(f.x - d * (18 * s + i * 7), f.y - 12 - i * 3, f.x - d * (28 * s + i * 7), f.y - 12 - i * 3, '#9ee7ff', 0.45, 1.5);
        if (dizzy) for (let i = 0; i < 3; i++) { const an = T * 6 + i * 2.1; circle(f.x + Math.cos(an) * 13, f.y - 50 * s + Math.sin(an) * 4, 2.2, '#ffe14a'); }
      } else if (f.kind === 'kid') {
        const s = f.isBoss ? 1.12 : 1, wind = f.state === 'windup', charge = f.state === 'charge', dizzy = f.state === 'dizzy';
        const torsoY = f.y - 30 * s + b;
        ellipse(f.x, f.y + 1, 18 * s, 4, '#06111b', 0.42);
        line(f.x - 7 * s, f.y - 12 * s, f.x - 9 * s, f.y - 1, '#28395a', 1, 5 * s);
        line(f.x + 7 * s, f.y - 12 * s, f.x + 9 * s, f.y - 1, '#28395a', 1, 5 * s);
        fillRR(f.x - 13 * s, torsoY, 26 * s, 23 * s, 7 * s, fl ? '#ffffff' : '#d94a43');
        line(f.x - d * 11 * s, torsoY + 5 * s, f.x - d * (wind ? 24 : 18) * s, torsoY + (wind ? -8 : 13) * s, '#d9a47e', 1, 5 * s);
        line(f.x + d * 11 * s, torsoY + 5 * s, f.x + d * (charge ? 24 : 17) * s, torsoY + (charge ? 1 : 14) * s, '#d9a47e', 1, 5 * s);
        circle(f.x, f.y - 47 * s + b, 12 * s, '#d9a47e');
        ellipse(f.x, f.y - 54 * s + b, 12 * s, 7 * s, '#30252b');
        fillRect(f.x - 10 * s, f.y - 51 * s + b, 20 * s, 4 * s, '#30252b');
        circle(f.x - d * 4 * s, f.y - 46 * s + b, 1.6 * s, '#fffdf3');
        circle(f.x + d * 4 * s, f.y - 46 * s + b, 1.6 * s, '#fffdf3');
        line(f.x - d * 7 * s, f.y - 50 * s + b, f.x - d * 2 * s, f.y - 48 * s + b, '#5a2426', 1, 2 * s);
        line(f.x + d * 2 * s, f.y - 48 * s + b, f.x + d * 7 * s, f.y - 50 * s + b, '#5a2426', 1, 2 * s);
        line(f.x - 3 * s, f.y - 40 * s + b, f.x + 3 * s, f.y - 40 * s + b, '#6d3531', 1, 1.5 * s);
        if (wind) bang(f.x, f.y - 62 * s, T);
        if (dizzy) for (let i = 0; i < 3; i++) { const an = T * 6 + i * 2.1; circle(f.x + Math.cos(an) * 14 * s, f.y - 60 * s + Math.sin(an) * 4, 2, '#ffe14a'); }
      } else if (f.kind === 'bat') {
        const bs = f.isBoss ? 1.55 : 1;   // V73 jefe murciélago dibujado mayor (antes mismo tamaño que el común)
        ctx.save(); ctx.translate(f.x, f.y); ctx.scale(bs, bs); ctx.translate(-f.x, -f.y);
        const sleeping = f.state === 'sleep';
        const wing = sleeping ? 0 : Math.sin(t9 * 1.6) * 9;
        ellipse(f.x, f.y, 10, 8, fl ? '#ffffff' : '#4a3a6e'); ring(f.x, f.y, 10, 8, '#b48cff', 0.55, 1.4);   // V67: contorno, se ve en la oscuridad
        if (sleeping) { tri(f.x - 9, f.y - 4, f.x + 9, f.y - 4, f.x, f.y + 9, '#5d4a86'); }
        else {
          tri(f.x - 4, f.y, f.x - 23, f.y - 9 + wing, f.x - 17, f.y + 6, '#5d4a86');
          tri(f.x + 4, f.y, f.x + 23, f.y - 9 + wing, f.x + 17, f.y + 6, '#5d4a86');
        }
        if (!sleeping) { circle(f.x - 3, f.y - 2, 2.1, '#ff5a5a'); circle(f.x + 3, f.y - 2, 2.1, '#ff5a5a'); circle(f.x - 3.6, f.y - 2.6, 0.7, '#fff'); circle(f.x + 2.4, f.y - 2.6, 0.7, '#fff'); }
        if (f.state === 'alert') bang(f.x, f.y - 14, T);
        ctx.restore();
      } else if (f.kind === 'pigeon') {
        const bs = f.isBoss ? 1.5 : 1;
        ctx.save(); ctx.translate(f.x, f.y); ctx.scale(bs, bs); ctx.translate(-f.x, -f.y);
        const wing = Math.sin(t9 * 1.4) * 6;
        ellipse(f.x, f.y, 13, 8, '#8a95a5');
        circle(f.x + d * 11, f.y - 5, 6, '#9aa6b6');
        tri(f.x + d * 16, f.y - 6, f.x + d * 22, f.y - 4, f.x + d * 16, f.y - 2, '#e0a050');
        circle(f.x + d * 13, f.y - 7, 1.4, '#1a1a1a');
        tri(f.x - 6, f.y - 2, f.x + 6, f.y - 2, f.x - d * 4, f.y - 16 + wing, '#6e7888');
        fillRect(f.x - 2, f.y - 1, 9, 2, '#6fbf8f', 0.7);
        if (f.state === 'telegraph') bang(f.x, f.y - 16, T);
        ctx.restore();
      } else if (f.kind === 'chile') {
        const bs = f.isBoss ? 1.5 : 1;
        ctx.save(); ctx.translate(f.x, f.y); ctx.scale(bs, bs); ctx.translate(-f.x, -f.y);
        const aim = f.state === 'aim', k = aim ? 1.12 : 1;
        ellipse(f.x, f.y + 1, 13, 3.5, '#06111b', 0.45);
        ellipse(f.x, f.y - 14, 10 * k, 15 * k, aim ? '#ff9a6a' : '#d63c2a');
        fillRect(f.x - 3, f.y - 32, 6, 6, '#2f8f3a'); fillRect(f.x - 1, f.y - 36, 3, 5, '#2f8f3a');
        circle(f.x + d * 4, f.y - 17, 5 * (aim ? 1.3 : 1), '#2a0d0a');
        circle(f.x - d * 3, f.y - 19, 2, '#ffffff');
        if (aim) bang(f.x, f.y - 40, T);
        ctx.restore();
      } else {
        const dog = f.kind === 'dog', bravo = f.kind === 'bravo';
        const wind = f.state === 'windup', chg = f.state === 'charge', dizzy = f.state === 'dizzy';
        const sx = bravo ? 1.6 : dog ? 1.25 : 1;
        const col = bravo ? '#3a2a24' : dog ? '#5a3d2e' : '#7a5a4a';
        ellipse(f.x, f.y + 1, 17 * sx, 4, '#06111b', 0.45);
        ellipse(f.x, f.y - 11 * sx + b, 16 * sx, 10 * sx, fl ? '#ffffff' : wind ? '#ff5a4a' : col);
        circle(f.x + d * 13 * sx, f.y - 13 * sx + b, (dog || bravo ? 8 : 7) * (bravo ? 1.25 : 1), bravo ? '#4a362e' : dog ? '#7a5640' : '#93705c');
        circle(f.x + d * 11 * sx, f.y - 21 * sx + b, 4, '#e0a090');
        circle(f.x + d * 16 * sx, f.y - 15 * sx + b, 2.2, chg || wind ? '#ffe14a' : '#ff4a4a');
        line(f.x - d * 15 * sx, f.y - 9 * sx, f.x - d * 27 * sx, f.y - 14 * sx + Math.sin(T * 12) * 4, '#c99a86', 1, 2);
        if (bravo) { for (let i = -2; i <= 2; i++) tri(f.x + d * 6 * sx + i * 4, f.y - 20 * sx, f.x + d * 6 * sx + i * 4 + 2, f.y - 26 * sx, f.x + d * 6 * sx + i * 4 + 4, f.y - 20 * sx, '#c8d0d4'); }
        if (wind) bang(f.x, f.y - 30 * sx - 6, T);
        if (dizzy) for (let i = 0; i < 3; i++) { const an = T * 6 + i * 2.1; circle(f.x + Math.cos(an) * 12, f.y - 26 * sx + Math.sin(an) * 4, 2.2, '#ffe14a'); }
        if (chg) for (let i = 1; i <= 3; i++) line(f.x - d * (14 * sx + i * 7), f.y - 8 - i * 3, f.x - d * (24 * sx + i * 7), f.y - 8 - i * 3, '#ffffff', 0.4, 1.5);
        if (bravo && f.hp < f.maxHp) fillRect(f.x - 10, f.y - 34 * sx, 20 * (f.hp / f.maxHp), 3, '#ff6b69');
      }
      if (f.state === 'dizzy' && !useSprite && !f.dead && (f.kind === 'bat' || f.kind === 'pigeon' || f.kind === 'chile')) {
        for (let i = 0; i < 3; i++) { const an = T * 6 + i * 2.1; circle(f.x + Math.cos(an) * 12, f.y - f.h - 6 + Math.sin(an) * 3, 2.2, '#ffe14a'); }
      }
      if (f.state === 'distracted') {
        for (let i = 0; i < 3; i++) { const a = T * 5 + i * 2.1; circle(f.x + Math.cos(a) * 10, f.y - f.h - 9 + Math.sin(a) * 3, 2.2, '#ffe27a'); }
        text('¿?', f.x, f.y - f.h - 20, 7, '#fff3a8');
      }
      if (f.isBoss && !f.hudBar) {   // V64: con la barra grande en pantalla no se repite sobre la cabeza
        // V58.7: con el atlas nuevo el cuerpo se ve más alto que su caja: la barra va sobre la cabeza que se ve.
        const vis = atlas ? f.h * (ATLAS_VIS[f.kind] || 1.2) : f.h, flyer = !!NS.Enemies.TYPES[f.kind].flyer;
        ctx.font = '900 7px system-ui,-apple-system,Segoe UI,sans-serif';
        const nameW = ctx.measureText(f.bossName).width + 12;   // V58.7: el nombre completo cabe en su caja
        const bw = Math.max(58, Math.min(104, f.w + 18), nameW), by = (atlas ? (flyer ? f.y - vis * 0.5 : f.y - vis) : f.y - f.h) - 7;
        fillRR(f.x - bw / 2, by - 17, bw, 14, 5, '#132330', 0.88);
        text(f.bossName, f.x, by - 10, 7, '#fff0bd');
        fillRR(f.x - bw / 2, by, bw, 5, 2, '#251c24', 0.95);
        fillRR(f.x - bw / 2, by, bw * Math.max(0, f.hp / f.maxHp), 5, 2, '#ff6868', 1);
      }
      ctx.restore();
    }
    for (const s of G.world.shots) {
      if (s.x < V.x1 || s.x > V.x2 || s.y < V.y1 || s.y > V.y2) continue;
      if (s.kind === 'poop') { circle(s.x, s.y, 7, '#ffffff', 0.25); circle(s.x, s.y, 4.5, '#f2f2ea'); }
      // V58.7: orbe del marciano, tinta del pulpito y del Pulpo del Abismo, piedras de los niños y borrador del maestro.
      else if (ATLAS_SHOT[s.kind] && drawAtlasShot(s, T)) { /* dibujado con el arte del paquete */ }
      else if (s.kind === 'libro') {
        // Libro de texto rojo girando (el paquete no lo trae suelto: lo tiene en la mano).
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate((T * 8 + s.x * 0.04) % (Math.PI * 2));
        fillRR(-11, -8, 22, 16, 2, '#b3262e'); fillRect(-9, -6, 18, 3, '#f6ecd2'); fillRect(-11, -8, 4, 16, '#7a1418');
        ctx.restore();
      }
      else if (s.kind === 'bloque') {
        // V63.7 · Bloque de agua del Gran Guardián: cubo azul con contorno oscuro (se lee sobre el piso cian de la
        // arena) y una sombra en el piso donde va a caer, que se oscurece al acercarse.
        if (s.floorY !== undefined && s.g > 0) {
          const dy = s.floorY - s.y, disc = s.vy * s.vy + 2 * s.g * dy;
          if (dy > 0 && disc >= 0) {
            const tl = (-s.vy + Math.sqrt(disc)) / s.g, lx = s.x + s.vx * tl, q = Math.max(0, Math.min(1, 1 - tl / 0.9));
            ellipse(lx, s.floorY - 1, 13 + q * 5, 3.5 + q, '#06213a', 0.25 + q * 0.4);
            ring(lx, s.floorY - 1, 15 + q * 6, 4.5 + q * 1.5, '#ffffff', 0.25 + q * 0.45, 1.4);
          }
        }
        for (let k = 1; k <= 3; k++) circle(s.x - s.vx * 0.022 * k, s.y - s.vy * 0.022 * k, 3.4 - k * 0.6, '#e8fbff', 0.75 - k * 0.15);
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate((T * 7 + s.x * 0.03) % (Math.PI * 2));
        fillRR(-12, -12, 24, 24, 3.5, '#0b2a4a'); fillRR(-10, -10, 20, 20, 2.5, '#1f7fd6');
        fillRect(-10, -10, 20, 5, '#5cc6ff'); fillRect(-7, -7, 6, 3, '#ffffff', 0.9);
        ctx.restore();
      }
      else if (s.kind === 'ola') {
        // V63.7 · Ola del golpe del Gran Guardián: cresta de agua con espuma que corre por la repisa (se salta).
        // Azul profundo con contorno marino: se distingue del piso cian brillante de la arena.
        const dd = Math.sign(s.vx) || 1, base = s.y + 13, top = s.y - 16 + Math.sin(T * 16 + s.x * 0.05) * 1.5;
        ellipse(s.x - dd * 8, base, 26, 4, '#06213a', 0.45);
        ctx.beginPath(); ctx.moveTo(s.x - dd * 34, base);
        ctx.quadraticCurveTo(s.x - dd * 12, top - 2, s.x + dd * 5, top);
        ctx.quadraticCurveTo(s.x + dd * 17, top + 5, s.x + dd * 12, base); ctx.closePath();
        ctx.globalAlpha = 0.95; ctx.fillStyle = '#1d6fd1'; ctx.fill();
        ctx.lineWidth = 2.5; ctx.strokeStyle = '#0b2a4a'; ctx.stroke();
        ctx.globalAlpha = 1;
        for (let k = 0; k < 4; k++) circle(s.x + dd * (4 - k * 6), top + 2 + k * 1.5, 3 - k * 0.4, '#f2fdff', 0.9 - k * 0.15);
        for (let k = 1; k <= 3; k++) circle(s.x - dd * (30 + k * 8), base - 3 - Math.abs(Math.sin(T * 10 + k)) * 6, 2, '#bff3ff', 0.6 - k * 0.15);
      }
      else if (s.kind === 'grito') {
        // Onda del grito del maestro corriendo por el piso: arcos amarillos (se saltan).
        const dd = Math.sign(s.vx) || 1;
        for (let k = 0; k < 3; k++) {
          ctx.globalAlpha = 0.8 - k * 0.22; ctx.strokeStyle = k ? '#ffe27a' : '#fff6c8'; ctx.lineWidth = 3 - k * 0.6;
          const a0 = dd > 0 ? 0 : Math.PI;   // «)» hacia la derecha, «(» hacia la izquierda
          ctx.beginPath(); ctx.arc(s.x - dd * k * 7, s.y + 4, s.r + k * 2, a0 - 1.1, a0 + 1.1); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      else if (s.kind === 'chorro') {
        // Chorro de agua del Pulpo del Abismo: núcleo blanco y estela de burbujas.
        const dd = Math.hypot(s.vx, s.vy) || 1, ux = s.vx / dd, uy = s.vy / dd;
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(uy, ux));
        ellipse(-14, 0, 26, s.r * 0.9, '#58d6ff', 0.45); ellipse(-6, 0, 16, s.r * 0.6, '#bff6ff', 0.8); ellipse(0, 0, 7, s.r * 0.45, '#ffffff', 0.95);
        ctx.restore();
        for (let k = 1; k <= 4; k++) circle(s.x - ux * (16 + k * 9) + Math.sin(T * 9 + k) * 3, s.y - uy * (16 + k * 9), 2.6 - k * 0.4, '#dff9ff', 0.7 - k * 0.12);
      }
      else if (s.kind === 'tinta' || s.kind === 'orbe' || s.kind === 'piedra_mar' || s.kind === 'roca' || s.kind === 'borrador') {
        // Respaldo si el atlas aún no carga.
        const col = { tinta: '#2a0f35', orbe: '#d59bff', piedra_mar: '#5d6d78', roca: '#9a7a52', borrador: '#3f7fd6' }[s.kind];
        circle(s.x, s.y, s.r, col); circle(s.x - s.r * 0.3, s.y - s.r * 0.3, s.r * 0.35, '#ffffff', 0.35);
      }
      else if (s.kind === 'ink' && s.skin === 'medusa_electrica') {
        // V58.8.28: la descarga de la medusa eléctrica (orbe que chisporrotea).
        const tt = G.world.t * 30;
        circle(s.x, s.y, s.r + 6, '#7ff6ff', 0.18); circle(s.x, s.y, s.r, '#b9f8ff', 0.85); circle(s.x, s.y, s.r * 0.45, '#ffffff', 0.95);
        for (let k = 0; k < 4; k++) { const a = tt * 0.3 + k * 1.57; line(s.x + Math.cos(a) * s.r * 0.6, s.y + Math.sin(a) * s.r * 0.6, s.x + Math.cos(a + 0.4) * (s.r + 7), s.y + Math.sin(a + 0.4) * (s.r + 7), '#e8a6ff', 0.85, 1.6); }
      }
      else if (s.kind === 'ink') {
        // V58.2: tinta del pulpo (mancha morada con gotas que se quedan atrás).
        for (let k = 1; k <= 3; k++) circle(s.x - s.vx * 0.02 * k, s.y - s.vy * 0.02 * k, s.r * (0.7 - k * 0.15), '#3b1747', 0.5 - k * 0.12);
        circle(s.x, s.y, s.r, '#2a0f35'); circle(s.x - s.r * 0.3, s.y - s.r * 0.35, s.r * 0.32, '#8d4fa8', 0.7);
      }
      else if (s.kind === 'tide') {
        // V58.2: ola de Poseidón (remolino del paquete, girando; si no cargó, anillos de agua).
        const fxIm = image(MARINE_DIR + 'poseidon_fx.webp'), fx = MARINE_ART.poseidon.fx;
        if (fx && ready(fxIm)) {
          const r = fx[2] || fx[0], d = s.r * 3.2;
          ctx.save(); ctx.translate(s.x, s.y); ctx.rotate((G.world.t * 6) % (Math.PI * 2));
          ctx.drawImage(fxIm, r[0], r[1], r[2], r[3], -d / 2, -d / 2 * r[3] / r[2], d, d * r[3] / r[2]); ctx.restore();
        } else { ring(s.x, s.y, s.r, s.r, '#9ff3ff', 0.85, 3); ring(s.x, s.y, s.r * 0.6, s.r * 0.6, '#e9fbff', 0.7, 2); }
      }
      else if (s.kind === 'plasma' && s.skin === 'robot_centinela') {
        // V58.8.28: láser rojo del robot centinela.
        const dd = Math.hypot(s.vx, s.vy) || 1;
        line(s.x - s.vx / dd * 22, s.y - s.vy / dd * 22, s.x, s.y, '#ff4a5a', 0.85, 4);
        circle(s.x, s.y, s.r + 5, '#ff3b4b', 0.2); circle(s.x, s.y, s.r, '#ff8a8a', 0.95); circle(s.x, s.y, 2.4, '#ffffff');
      }
      else if (s.kind === 'plasma' && s.skin === 'emperador_marciano') {
        // V58.8.29: orbe magenta del Emperador Marciano (como la de su bastón en el arte), con estela.
        const dd = Math.hypot(s.vx, s.vy) || 1, p = 0.5 + 0.5 * Math.sin(G.world.t * 14 + s.x * 0.05);
        for (let k = 1; k <= 3; k++) circle(s.x - s.vx / dd * k * 8, s.y - s.vy / dd * k * 8, s.r * (0.8 - k * 0.17), '#e04bff', 0.4 - k * 0.1);
        circle(s.x, s.y, s.r + 7 + p * 3, '#c93cff', 0.2); circle(s.x, s.y, s.r, '#ff5ce8', 0.95);
        circle(s.x, s.y, s.r * 0.5, '#ffd7fb', 0.95);
      }
      else if (s.kind === 'plasma') {
        const dd = Math.hypot(s.vx, s.vy) || 1;
        line(s.x - s.vx / dd * 14, s.y - s.vy / dd * 14,
          s.x, s.y, '#be8cff', 0.7, 3);
        circle(s.x, s.y, s.r + 5, '#9e79ff', 0.16);
        circle(s.x, s.y, s.r, '#d59bff', 0.92);
        circle(s.x, s.y, 2.4, '#ffffff');
      }
      else if (s.kind === 'stone' && ready(image(KID_ROCK))) {
        // V58.1: la piedra del atlas del niño (gira mientras vuela).
        const rk = image(KID_ROCK), d = s.r * 2.6;
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate((G.world.t * 9 + s.x * 0.05) % (Math.PI * 2));
        ctx.drawImage(rk, -d / 2, -d * rk.naturalHeight / rk.naturalWidth / 2, d, d * rk.naturalHeight / rk.naturalWidth); ctx.restore();
      }
      else if (s.kind === 'stone') {
        circle(s.x, s.y + 1, s.r + 2, '#0a0806', 0.3);          // sombra/contorno
        circle(s.x, s.y, s.r, '#6f655a');                        // piedra
        circle(s.x - s.r * 0.32, s.y - s.r * 0.32, s.r * 0.42, '#9b9084'); // brillo
        circle(s.x + s.r * 0.3, s.y + s.r * 0.25, s.r * 0.2, '#4b433b');    // grano oscuro
      }
      else { circle(s.x, s.y, 11, '#ff7a3a', 0.35); circle(s.x, s.y, 5.5, '#ffd35a'); }
      if (s.reflected) {
        const sr = (s.r || 6) + 5;
        ring(s.x, s.y, sr, sr, '#7ef5ff', 0.9, 2.1);
        ring(s.x, s.y, sr - 2, sr - 2, '#ffe46e', 0.65, 1.2);
      }
    }
  }

  /* ---------- Sofía, sus gatitas, sombra y anillo de aterrizaje ---------- */
  function landingBelow(G) {
    const P = G.P, foot = P.y + P.h / 2, W = G.world;
    let best = null, top = Infinity;
    const hw = P.w * 0.3;
    const L = W.platforms, enOrden = W.platformsSorted;
    for (let i = desdeAltura(W, foot - 2); i < L.length; i++) {   // V116.4: de los pies hacia abajo y hasta la primera; antes, las 2,003 en cada cuadro
      const pl = L[i]; if (enOrden && pl.sortY - 40 > top) break;
      if (pl.y < foot - 2 || pl.y >= top || P.x + hw <= pl.x1 || P.x - hw >= pl.x2) continue;
      if (P.dropT > 0 && pl.drop && pl.y < foot + 40) continue;
      best = pl; top = pl.y;
    }
    for (const s of W.solids) {
      if (s.broken || s.open || s.kind === 'wall' || s.y1 < foot - 2 || s.y1 >= top || P.x + hw <= s.x1 || P.x - hw >= s.x2) continue;
      best = s; top = s.y1;
    }
    return best ? top : null;
  }

  // Fila de contacto opaca medida en cada cuadro de tierra. El PNG original conserva su encuadre.
  const ROBLOX_SOLES = {"luna": {"idle_00": 235, "idle_01": 235, "idle_02": 235, "idle_03": 225, "idle_04": 221, "idle_05": 222, "walk_00": 234, "walk_01": 230, "walk_02": 240, "walk_03": 230, "run_00": 237, "run_01": 239, "run_02": 228, "run_03": 229, "crouch_00": 224, "crouch_01": 222, "jump_00": 199, "jump_01": 228, "jump_02": 213, "fall_00": 232, "fall_01": 224, "fall_02": 212, "land_00": 227, "land_01": 225, "climb_00": 224, "climb_01": 216, "climb_02": 228, "glide_00": 214, "glide_01": 220, "glide_02": 232, "hurt_00": 229, "hurt_01": 205, "hurt_02": 232, "ko_00": 206, "ko_01": 212, "ko_02": 214, "getup_00": 245, "getup_01": 226, "getup_02": 230, "celebrate_00": 233, "celebrate_01": 230, "celebrate_02": 234, "interact_00": 222, "interact_01": 233}, "morita": {"idle_00": 239, "idle_01": 240, "idle_02": 239, "idle_03": 231, "idle_04": 233, "idle_05": 228, "walk_00": 245, "walk_01": 222, "walk_02": 245, "walk_03": 228, "run_00": 235, "run_01": 245, "run_02": 234, "run_03": 237, "crouch_00": 235, "crouch_01": 234, "jump_00": 209, "jump_01": 233, "jump_02": 217, "fall_00": 234, "fall_01": 233, "fall_02": 233, "land_00": 236, "land_01": 231, "climb_00": 220, "climb_01": 218, "climb_02": 228, "glide_00": 226, "glide_01": 227, "glide_02": 215, "hurt_00": 234, "hurt_01": 233, "hurt_02": 233, "ko_00": 226, "ko_01": 245, "ko_02": 244, "getup_00": 224, "getup_01": 236, "getup_02": 237, "celebrate_00": 238, "celebrate_01": 236, "celebrate_02": 239, "interact_00": 233, "interact_01": 244}};
  const CAT_SOLES = {"luna_idle_v38_01.png": 211, "luna_idle_v38_02.png": 211, "luna_idle_v38_03.png": 211, "luna_idle_v38_04.png": 196, "luna_idle_v38_05.png": 195, "luna_idle_v38_06.png": 196, "luna_walk_v38_01.png": 214, "luna_walk_v38_02.png": 214, "luna_walk_v38_03.png": 203, "luna_walk_v38_04.png": 204, "morita_idle_v38_01.png": 216, "morita_idle_v38_02.png": 216, "morita_idle_v38_03.png": 216, "morita_idle_v38_04.png": 205, "morita_idle_v38_05.png": 204, "morita_idle_v38_06.png": 204, "morita_walk_v38_01.png": 213, "morita_walk_v38_02.png": 214, "morita_walk_v38_03.png": 212, "morita_walk_v38_04.png": 214};
  function drawParafallsRobloxCat(c, x, foot, T, bob, flip, shoulder, action, phase, moving, behavior, schoolMode, grounded) {
    const id = c.name.toLowerCase(), atlas = root.PARAFALLS_ROBLOX_COMPANIONS && root.PARAFALLS_ROBLOX_COMPANIONS[id];
    if (!atlas) return false;
    const clip = atlas.animation[moving ? 'walk' : 'idle'];
    const frames = clip && clip.frames;
    if (!frames || !frames.length) return false;
    const im = image(PARAFALLS_ROBLOX_CAT_DIR + id + '/atlas.png');
    if (!ready(im)) return false;
    const time = Math.max(0, T + (phase || 0) * 0.18), ix = clip.loop ? Math.floor(time * clip.fps) % frames.length : Math.min(frames.length - 1, Math.floor(time * clip.fps));
    const f = atlas.frames[frames[ix]], r = f && f.frame, s = f && f.spriteSourceSize, p = f && f.pivot;
    if (!f || !r || !s || !p || r.x + r.w > im.naturalWidth || r.y + r.h > im.naturalHeight) return false;
    const breath = shoulder ? Math.sin(T * 4.2 + phase) * 0.025 : Math.sin(T * (moving ? 5 : 2.2) + phase) * 0.01;
    const scale = c.scale * (schoolMode ? 1.45 : 1) * (shoulder ? 0.72 : 1) * (1 + breath);
    const idleBob = grounded ? 0 : moving ? Math.sin(T * 12 + phase) * 1.45 : Math.sin(T * 2.5 + phase) * 0.55;
    const hop = shoulder && (action === 'excited' || action === 'assist') ? -Math.abs(Math.sin(T * 11 + phase)) * (action === 'assist' ? 8 : 4) :
      !shoulder && behavior === 'assist' ? -Math.abs(Math.sin(T * 11 + phase)) * 2.5 : 0;
    ctx.save(); ctx.translate(x, foot + bob + idleBob + (shoulder ? -48 : 0) + hop); ctx.scale((flip ? -1 : 1) * scale, scale); ctx.globalAlpha = 0.98;
    ctx.drawImage(im, r.x, r.y, r.w, r.h, s.x - p.x * f.sourceSize.w, grounded ? -ROBLOX_SOLES[id][frames[ix]] : s.y - p.y * f.sourceSize.h, r.w, r.h);
    ctx.restore();
    if (!shoulder && (action === 'alert' || behavior === 'assist' || behavior === 'pounce')) pillLabel(c.name, x + (c.name === 'LUNA' ? -13 : 13), foot - 26 + bob, c.name === 'LUNA' ? '#ffffff' : '#ffd9e8', 7);
    return true;
  }

  function drawCompanion(c, x, foot, T, bob, flip, shoulder = false, action = 'idle', phase = 0, moving = false, behavior = 'follow', schoolMode=false, robloxMode=false, grounded=false) {
    const catId = c.name.toLowerCase() + (c===COMPANIONS_SUB.luna||c===COMPANIONS_SUB.morita?'_sub':c===COMPANIONS_SPACE.luna||c===COMPANIONS_SPACE.morita?'_space':'');
    const SH = SHADOW25;   // V58.8.41: pasada de sombra en la pared (solo los cuadros clásicos de la escuela)
    if (SH && (robloxMode || catId.includes('_'))) return;
    if (robloxMode && !catId.includes('_') && drawParafallsRobloxCat(c, x, foot, T, bob, flip, shoulder, action, phase, moving, behavior, schoolMode, grounded)) return;
    if (catId.includes('_')) {
      const sub=catId.endsWith('_sub');
      const clip=shoulder?(sub?'shoulder':'idle'):behavior==='pounce'&&!sub?'jump':moving?'walk':sub&&(behavior==='sniff'||behavior==='groom')?'sniff':sub&&(behavior==='alert'||behavior==='look'||action==='alert')?'alert':'idle';
      const q=productionFrame(catId,clip,T+(phase||0)*0.04,true);
      if(q){
        const hop=behavior==='pounce'?-Math.abs(Math.sin(T*11+phase))*2.5:0;
        const scale = 22 / Math.max(1,q.ref) * (shoulder?0.72:1);
        drawProductionFrame(q,x,foot+bob+(shoulder?-48:0)+hop,scale,flip?-1:1,0.98);
        if(!shoulder && (action==='alert'||behavior==='assist'||behavior==='pounce')) pillLabel(c.name,x+(c.name==='LUNA'?-13:13),foot-31+bob,'#ffffff',7);
        return;
      }
    }
    const frames = moving ? c.walk : c.idle;
    // V50: reposo = poses de pie (01–03); olfatear = cabeza abajo (05); mirar/alerta = cabeza alzada (04, 06).
    // Antes el reposo normal ciclaba también la pose de olfatear y "asearse" mostraba esa misma pose.
    let frameStart = 0, frameCount = moving ? frames.length : 3, fps = moving ? 9.5 : 3.6;
    if (!moving && (behavior === 'sniff' || behavior === 'groom')) { frameStart = 4; frameCount = 1; fps = 1; }
    else if (!moving && (behavior === 'alert' || behavior === 'look')) { frameStart = 3; frameCount = 1; fps = 1; }
    const framePos = (T * fps + phase * 0.42) % frameCount;
    const frameBase = Math.floor(framePos), frameIx = frameStart + frameBase;
    const nextIx = frameStart + (frameBase + 1) % frameCount;
    const frameMix = shoulder || grounded ? 0 : Math.max(0, Math.min(1, (framePos - frameBase - 0.68) / 0.32));
    const im = image(shoulder ? c.shoulder : frames[frameIx]);
    const imNext = image(shoulder ? c.shoulder : frames[nextIx]);
    const breath = shoulder ? Math.sin(T * 4.2 + phase) * 0.025 : Math.sin(T * (moving ? 5 : 2.2) + phase) * 0.01;
    const pulse = 1 + breath;
    const hop = shoulder && (action === 'excited' || action === 'assist') ? -Math.abs(Math.sin(T * 11 + phase)) * (action === 'assist' ? 8 : 4) :
      !shoulder && behavior === 'assist' ? -Math.abs(Math.sin(T * 11 + phase)) * 2.5 : 0;
    const sway = shoulder ? Math.sin(T * 2.7 + phase) * (action === 'alert' || action === 'assist' ? 0.08 : 0.035) :
      Math.sin(T * (moving ? 8 : 1.8) + phase) * (moving ? 0.025 : 0.01);
    const idleBob = grounded ? 0 : moving ? Math.sin(T * 12 + phase) * 1.45 : Math.sin(T * 2.5 + phase) * 0.55;
    if (SH && !(ready(im) || ready(imNext))) return;
    ctx.save();
    ctx.translate(x + (SH ? SH.dx * 0.8 : 0), foot + bob + idleBob + (shoulder ? -48 : 0) + hop + (SH ? SH.dy * 0.8 : 0));
    ctx.rotate(sway);
    ctx.globalAlpha = 0.98;
    if (ready(im) || ready(imNext)) {
      const base = ready(im) ? im : imNext;
      const scale = (schoolMode?1.45:1)*(shoulder ? c.scale * 0.72 * pulse : c.scale * pulse);
      ctx.scale((flip ? -1 : 1) * scale, scale * (action === 'cuddle' ? 1.04 : 1));
      const sa = SH ? SH.a : 1;
      if (ready(im)) {
        ctx.globalAlpha = 0.98 * (1 - frameMix) * sa;
        const sole = grounded && CAT_SOLES[frames[frameIx].split('/').pop()];
        if (SH) drawWallSil(im, -im.naturalWidth / 2, -(sole || im.naturalHeight * .92), im.naturalWidth, im.naturalHeight);
        else ctx.drawImage(im, -im.naturalWidth / 2, -(sole || im.naturalHeight * .92));
      }
      if (frameMix > 0 && ready(imNext)) {
        ctx.globalAlpha = 0.98 * frameMix * sa;
        if (SH) drawWallSil(imNext, -base.naturalWidth / 2, -base.naturalHeight * 0.92, imNext.naturalWidth, imNext.naturalHeight);
        else ctx.drawImage(imNext, -base.naturalWidth / 2, -base.naturalHeight * 0.92);
      }
      if (SH) { ctx.restore(); return; }
    } else {
      ellipse(0, -17, 15, 12, c.tint);
      tri(-12, -24, -5, -40, 0, -25, c.tint); tri(12, -24, 5, -40, 0, -25, c.tint);
      circle(-5, -18, 2, '#26313b'); circle(5, -18, 2, '#26313b');
      ellipse(0, -6, 11, 8, c.tint); line(10, -8, 20, -18, c.tint, 1, 4);
    }
    if (shoulder) {
      const blink = Math.sin(T * 1.7 + phase) > 0.96;
      line(-7, -30, -2, blink ? -30 : -32, c.tint, 0.65, 1.2);
      line(7, -30, 2, blink ? -30 : -32, c.tint, 0.65, 1.2);
      line(-13, -7, -21 - Math.sin(T * 5 + phase) * 3, -10, c.tint, 0.7, 1.5);
      if (action === 'alert') { tri(-15, -42, -9, -51, -4, -42, '#ffe27a', 0.9); tri(15, -42, 9, -51, 4, -42, '#ffe27a', 0.9); }
      if (action === 'excited') { circle(-18, -52, 2.2, '#ffe27a'); circle(18, -56, 1.8, '#d9ff65'); }
      if (action === 'cuddle' || (action === 'idle' && Math.sin(T * 2 + phase) > 0.2)) {
        line(21, -25, 26, -29, '#b9f7e6', 0.65, 1.2); line(25, -25, 30, -29, '#b9f7e6', 0.45, 1.2);
      }
    }
    ctx.restore();
    // Nombre justo encima de la gatita (antes flotaba 58 u arriba, a la altura de la cabeza de Sofía).
    if (!shoulder && (action === 'alert' || behavior === 'assist' || behavior === 'pounce')) pillLabel(c.name, x + (c.name === 'LUNA' ? -13 : 13), foot - 26 + bob, c.name === 'LUNA' ? '#ffffff' : '#ffd9e8', 7);
  }

  function drawCompanions(G, T) {
    const P = G.P, foot = P.y + P.h / 2, state = G.companions || {}, agents = state.agents || {};
    const stride = Math.sin(T * 8) * Math.min(3, Math.abs(P.vx) * 0.012);
    const playerMoving = Math.abs(P.vx) > 35 || !P.ground;
    const luna = agents.luna, morita = agents.morita;
    const lunaShoulder = P.dead ? false : luna ? luna.mode === 'shoulder' : Math.floor(T / 6.5) % 2 === 1;
    const moritaShoulder = P.dead ? false : morita ? morita.mode === 'shoulder' : Math.floor((T + 3.25) / 7.25) % 2 === 1;
    const warning = state.warningT > 0, warningCat = state.warningCat;
    const lunaWarn = warning && warningCat === 'luna', moritaWarn = warning && warningCat === 'morita';
    const action = G.state === 'victory' || G.state === 'won' ? 'cuddle' : (state.action || 'idle');
    const lunaX = lunaShoulder ? P.x - 12 : luna?.x ?? P.x - (playerMoving ? 56 : 46);
    const moritaX = moritaShoulder ? P.x + 12 : morita?.x ?? P.x + (playerMoving ? 56 : 46);
    const lunaY = luna?.y ?? foot, moritaY = morita?.y ?? foot;
    const lunaMoving = luna ? luna.moving : playerMoving, moritaMoving = morita ? morita.moving : playerMoving;
    const scNow = G.world && G.world.scenes[G.tramo], robloxCats = G.missionId === 'parafalls' && !!root.PARAFALLS_ROBLOX_COMPANIONS;
    const SET = scNow && scNow.theme === 'submarino' && (P.water || P.wade) ? COMPANIONS_SUB : scNow && scNow.theme === 'espacial' && ready(image(COMPANIONS_SPACE.luna.src)) ? COMPANIONS_SPACE : COMPANIONS;
    const onFeet = (a, riding) => !!P.ground && !P.water && !riding && !(a && ['pounce','fetch','assist'].includes(a.mode));
    const lunaGround = onFeet(luna, lunaShoulder), moritaGround = onFeet(morita, moritaShoulder);
    drawCompanion(SET.luna, lunaX, lunaY, T, lunaGround ? 0 : -2 + stride, luna ? luna.face < 0 : P.face < 0, lunaShoulder,
      lunaWarn ? 'alert' : action, luna?.phase ?? 0, lunaMoving, luna?.mode ?? 'follow',G.world.schoolMission,robloxCats,lunaGround);
    drawCompanion(SET.morita, moritaX, moritaY, T, moritaGround ? 0 : -1 - stride * 0.7, morita ? morita.face < 0 : P.face > 0, moritaShoulder,
      moritaWarn ? 'alert' : action, morita?.phase ?? 2.4, moritaMoving, morita?.mode ?? 'follow',G.world.schoolMission,robloxCats,moritaGround);
    if (SHADOW25) return;   // V58.8.41: en la pasada de sombras, solo las siluetas
    // V58.2: animaciones de ayuda. Salto de Luna (estela y arañazo) y carrera de Morita por los cristales.
    for (const [a, c] of [[luna, SET.luna], [morita, SET.morita]]) {
      if (!a) continue;
      if (a.mode === 'pounce' && a.pounce && a.pounce.t < 1) {
        for (let i = 1; i <= 4; i++) circle(a.x - a.face * i * 9, a.y - 14 + i * 2, 5 - i, c.tint, 0.32 - i * 0.06);
        line(a.x - a.face * 18, a.y - 22, a.x - a.face * 46, a.y - 10, '#fff3c4', 0.5, 2);
      }
      if (a.mode === 'fetch' && a.fetch) {
        for (let i = 0; i < 3; i++) { const k = (T * 3 + i * 0.33) % 1; circle(a.x - a.face * (10 + k * 26), a.y - 18 - k * 10, 2.4 * (1 - k), '#d9ff65', 0.8 * (1 - k)); }
      }
    }
    for (const fx of G.catFx || []) {
      const k = fx.t / 0.42;
      for (let i = -1; i <= 1; i++) {
        const ox = fx.x + i * 8, oy = fx.y + i * 3;
        line(ox - 14 * fx.dir, oy - 14 + k * 4, ox + 12 * fx.dir, oy + 12 + k * 4, '#ffffff', 0.9 * (1 - k), 3);
        line(ox - 14 * fx.dir, oy - 14 + k * 4, ox + 12 * fx.dir, oy + 12 + k * 4, '#ff7ab8', 0.7 * (1 - k), 1.4);
      }
      if (k < 0.5) text('¡MIAU!', fx.x, fx.y - 34 - k * 14, 9, '#fff3c4', 'center', 900);
    }
    if (state.hissT > 0 && !P.dead) {
      for (const [a, sh] of [[luna, lunaShoulder], [morita, moritaShoulder]]) {
        if (!a) continue;
        const cy = a.y - (sh ? 86 : 52);
        text('¡FSSS!', a.x, cy - Math.sin(T * 20) * 1.5, 7, '#ff9ab8', 'center', 900);
      }
    }
    if (lunaWarn || moritaWarn) {
      const a = lunaWarn ? luna : morita, shoulder = lunaWarn ? lunaShoulder : moritaShoulder;
      const cx = a ? a.x : lunaWarn ? lunaX : moritaX, cy = (a ? a.y : foot) - (shoulder ? 86 : 58);
      bang(cx, cy, T);
      pillLabel('¡CUIDADO!', cx, cy - 22, '#ffe27a', 8.5);   // V67: sobre el «!» y con fondo, lejos de las etiquetas de las gatas
    }
  }

  /* ---------- V52 · Agua y nado ----------
     El agua se dibuja en dos capas: cuerpo y fondo DETRÁS de Sofía; tinte translúcido y superficie con olas
     DELANTE, para que lo sumergido se vea bajo el agua. Sofía usa el atlas de nado (cuadros extraídos por contorno
     de los atlas originales): las animaciones de superficie alinean la línea del agua pintada con la del juego. */
  const SWIM_STATE = { swimFloat: 'float', swim: 'surf', swimUnder: 'under', swimDown: 'down', swimUp: 'up', swimUpDiag: 'upDiag',
    swimDash: 'dash', swimKick: 'dash', swimHurt: 'hurt', waterLeap: 'leap', wadeIdle: 'wade', wade: 'wade', wadeRun: 'wadeRun', diveIn: 'diveIn' };
  const waterGrad = new WeakMap();
  /* V58.1 · Brecha en el puente pintado del fondo del mar (desagüe): por ahí se baja buceando.
     V116.3: era una caja plana con contorno, triángulos y cuadritos grises. Ahora es una abertura de agua honda con el
     borde irregular y suave (se calcula una vez por tamaño y se reutiliza) y hebras de corriente que bajan por ella. */
  const brechas = new Map();
  function brechaSprite(w, h) {
    const key = Math.round(w) + 'x' + Math.round(h);
    if (brechas.has(key) || typeof document === 'undefined') return brechas.get(key) || null;
    const R = 1.5, M = 16, cv = document.createElement('canvas'), W = cv.width = Math.ceil((w + M * 2) * R), H = cv.height = Math.ceil(h * R);
    const x = cv.getContext('2d'), im = x.createImageData(W, H), D = im.data, sm = (a, b, v) => { v = Math.max(0, Math.min(1, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
    const wob = (y, s) => Math.sin(y * 0.075 + s) * 4.2 + Math.sin(y * 0.17 + s * 2.3) * 2.1 + Math.sin(y * 0.34 + s * 4.1) * 0.8;
    for (let j = 0; j < H; j++) {
      const y = (j + 0.5) / R, l = M + 5 + wob(y, 1.3), r = M + w - 5 - wob(y, 4.7), fade = sm(0, 12, y) * sm(0, 16, h - y), t = y / h;
      for (let i = 0; i < W; i++) {
        const px = (i + 0.5) / R, e = Math.min(px - l, r - px), k = (j * W + i) * 4;
        const dentro = sm(-2.5, 2.5, e), luz = Math.pow(Math.max(0, Math.sin(Math.PI * Math.max(0, Math.min(1, (px - l) / Math.max(1, r - l))))), 0.8) * (1 - 0.35 * t);
        const canto = 1 - 0.52 * (1 - sm(1, 9, e)), g = (1 - 0.22 * t) * canto;   // canto de roca en sombra
        D[k] = (12 + 16 * luz) * g; D[k + 1] = (78 + 62 * luz) * g; D[k + 2] = (132 + 58 * luz) * g;
        D[k + 3] = 255 * 0.93 * dentro * fade;
      }
    }
    x.putImageData(im, 0, 0);
    if (brechas.size > 24) brechas.delete(brechas.keys().next().value);
    brechas.set(key, fija(cv));
    return cv;
  }
  function drawBreach(d, T) {
    const w = d.x2 - d.x1, top = d.y1 - 24, h = d.y2 + 24 - top, im = brechaSprite(w, h);
    if (!im) return;
    ctx.drawImage(im, d.x1 - 16, top, w + 32, h);
    for (let i = 0; i < 4; i++) {   // corriente que baja: hebras claras, no flechas
      const t = (T * 0.55 + i * 0.27) % 1, px = d.x1 + w * (0.24 + 0.17 * i) + Math.sin(T * 1.7 + i * 2) * 3, a = Math.sin(Math.PI * t);
      ctx.save(); ctx.globalAlpha = 0.34 * a; ctx.drawImage(haloSprite('176,238,255'), px - 2.6, top + 6 + t * (h - 34), 5.2, 30); ctx.restore();
    }
    for (let i = 0; i < 3; i++) {
      const t = (T * 0.31 + i * 0.37) % 1, px = d.x1 + w * (0.3 + 0.2 * i) + Math.sin(T * 2.2 + i * 3) * 5;
      ring(px, d.y2 + 6 - t * (h - 16), 1.8 + i * 0.5, 1.8 + i * 0.5, '#d6f6ff', 0.6 * Math.sin(Math.PI * t), 0.9);
    }
  }

  function veloDelMar(z) {
    let g = waterGrad.get(z);
    if (!g) { g = ctx.createLinearGradient(0, z.y, 0, z.y2); g.addColorStop(0, 'rgba(120,225,240,0.05)'); g.addColorStop(1, 'rgba(6,42,74,0.16)'); waterGrad.set(z, g); }
    ctx.fillStyle = g; ctx.fillRect(z.x1, z.y, z.x2 - z.x1, z.y2 - z.y);
  }
  function drawWaters(G, V, front) {
    const W = G.world, T = W.t;
    for (const z of W.waters || []) {
      if (z.x2 + 14 < V.x1 || z.x1 - 14 > V.x2 || z.y2 + 16 < V.y1 || z.y - 10 > V.y2) continue;
      const w = z.x2 - z.x1, h = z.y2 - z.y, fountain = z.kind === 'fuente';
      if (!front && (z.breach || z.painted)) {
        // V58.1 · Mar pintado: el arte ya muestra el agua y el fondo (la meseta y sus puentes). Solo un velo tenue y
        // las brechas de los puentes por donde se baja.
        if (!enLosetas) veloDelMar(z);
        if (z.painted) continue;   // V58.7: el santuario secreto ya pinta su agua
        for (const d of z.drains || []) drawBreach({ x1: d.x1, x2: d.x2, y1: z.y2 - 30, y2: z.y2 }, T);
        for (const b of G.world.breaches || []) if (b.x2 > V.x1 && b.x1 < V.x2 && b.y2 > V.y1 - 40 && b.y1 < V.y2 + 40) drawBreach(b, T);
        continue;
      }
      if (!front) {
        // Fondo y paredes de la poza (piedra), luego el cuerpo del agua con degradado.
        const stone = fountain ? '#8f7f86' : z.sea ? '#2b5560' : '#3f4a3a', stoneTop = fountain ? '#d9cfd4' : '#6f7d5c';
        if (z.deep) {   // fondo sólido (mismo tamaño que en la física), con los huecos de los desagües
          let fx = z.x1 - 12;
          for (const d of (z.drains || []).slice().sort((a, b) => a.x1 - b.x1)) { if (d.x1 > fx) fillRect(fx, z.y2, d.x1 - fx, 10, stone); fx = d.x2; }
          if (z.x2 + 12 > fx) fillRect(fx, z.y2, z.x2 + 12 - fx, 10, stone);
        }
        for (const side of z.banks) {
          const bx = side === 'left' ? z.x1 - 12 : z.x2;
          fillRect(bx, z.y - 3, 12, h + 17, stone); fillRect(bx, z.y - 3, 12, 3, stoneTop);
        }
        let g = waterGrad.get(z);
        if (!g) {
          g = ctx.createLinearGradient(0, z.y, 0, z.y2);
          g.addColorStop(0, z.sea ? 'rgba(90,210,235,0.16)' : fountain ? 'rgba(96,190,214,0.55)' : 'rgba(58,150,178,0.62)');
          g.addColorStop(1, z.sea ? 'rgba(6,42,74,0.42)' : fountain ? 'rgba(40,110,150,0.78)' : 'rgba(10,46,72,0.9)');
          waterGrad.set(z, g);
        }
        ctx.fillStyle = g; ctx.fillRect(z.x1, z.y, w, h);
        // Destellos que se mueven en el fondo (cáusticas).
        for (let i = 0; i < Math.floor(w / 26); i++) {
          const cx = z.x1 + ((i * 26 + T * 9 * (i % 2 ? 1 : -1)) % w + w) % w, cy = z.y + 10 + ((i * 37) % Math.max(8, h - 16));
          if (cx > V.x1 - 12 && cx < V.x2 && cy > V.y1 - 4 && cy < V.y2 + 4) hecho('caustica', cx, cy, -1, -1, 10, 3, () => line(0, 0, 9, 2, '#bff3ff', 0.18, 1.5));
        }
        continue;
      }
      // Delante: tinte translúcido (lo sumergido se ve bajo el agua) y superficie con olas.
      // V58.1: en el mar pintado no hay velo delantero (el arte ya se ve bajo el agua): solo la superficie.
      if (!z.breach && !z.painted) fillRect(z.x1, z.y + 3, w, h - 3, fountain ? '#4fb3d1' : '#1f6f93', fountain ? 0.22 : z.sea ? 0.1 : 0.3);
      if (z.y > V.y2 + 8 || z.y < V.y1 - 8) continue;   // V116.4: solo el pedazo de superficie que se ve (el mar mide miles de unidades)
      const pasoOla = LIGERO ? 12 : 6, u1 = z.x1 + Math.max(0, Math.floor((V.x1 - z.x1) / pasoOla)) * pasoOla, u2 = Math.min(z.x2, V.x2 + 6);
      ctx.globalAlpha = 0.9; ctx.strokeStyle = '#d6f8ff'; ctx.lineWidth = 2; ctx.beginPath();
      for (let x = u1; x <= u2; x += pasoOla) {
        const yy = z.y + Math.sin(x * 0.07 + T * 2.4) * 1.6 + Math.sin(x * 0.023 - T * 1.3) * 1.2;
        if (x === u1) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke();
      ctx.globalAlpha = 0.35; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = u1; x <= u2; x += pasoOla) {
        const yy = z.y + 4 + Math.sin(x * 0.05 - T * 1.8) * 1.4;
        if (x === u1) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
      }
      ctx.stroke(); ctx.globalAlpha = 1;
    }
  }

  function swimAnimFor(P) {
    const S = NS.ART && NS.ART.SWIM;
    if (!S) return null;
    if (P.dead) return (P.water || P.wade) ? 'dead' : null;
    const a = SWIM_STATE[P.state];
    return a && S.anims[a] ? a : null;
  }

  function drawSwimPlayer(G, T, name, alpha) {
    const S = NS.ART.SWIM, A = S.anims[name], im = image(S.sheet);
    if (!ready(im)) return false;
    const P = G.P, n = A.frames.length;
    let ix;
    if (P.state === 'wadeIdle') ix = 0;
    else if (P.state === 'swimKick') ix = Math.min(n - 1, Math.floor(Math.max(0, 0.22 - P.kickT) / 0.22 * n));
    else ix = waterFrameIndex(name === 'dead' ? G.timers.dying : P.stateT, 1000 / A.fps, n, A.loop);
    const [sx, sy, sw, sh, ax, ay] = A.frames[ix];
    const sc = SOFIA_BASE * A.scale;
    let x = P.x, y = P.y, rot = 0;
    if (A.anchor === 'water') {
      const z = P.water || P.wade;
      y = z ? z.y : P.y;
      if (name === 'float' || name === 'surf') {
        y += Math.sin(T * 3.1 + P.x * 0.02) * 1.3;                        // vaivén
        ellipse(P.x - (P.face || 1) * 6, y + 20, 15, 21, '#06202e', 0.28); // cuerpo bajo el agua
      }
    } else if (name === 'under') rot = Math.max(-0.35, Math.min(0.35, P.vy / 700)) * (P.face || 1);
    if (name === 'dead') y += Math.min(70, G.timers.dying * 55);         // se hunde
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    const sxScale = (P.face < 0 ? -1 : 1) * sc;
    ctx.scale(sxScale, sc);
    ctx.drawImage(im, sx, sy, sw, sh, -ax, -ay, sw, sh);
    ctx.restore();
    if (!SHADOW25 && NS.NextGenFX) NS.NextGenFX.recordGhost(G, { im, sx, sy, sw, sh, ax, ay, x, y, rot, sxScale, syScale: sc });
    if (name === 'hurt' && P.hurtT > 0.25) ring(P.x, P.y, 26, 30, '#ff4040', 0.55, 2.5);
    return true;
  }

  function drawWaterFx(G, V) {
    const S = NS.ART && NS.ART.SWIM;
    if (!S || !G.waterFx || !G.waterFx.length) return;
    const im = image(S.sheet), ok = ready(im);
    const SIZE = { splashS: 34, splashM: 52, splashL: 74, ripple: 48, drop: 12, bubbles: 22, column: 28, whirl: 50 };
    for (const f of G.waterFx) {
      if (f.x < V.x1 - 60 || f.x > V.x2 + 60 || f.y < V.y1 - 80 || f.y > V.y2 + 40) continue;
      const k = Math.min(1, f.t / f.life);
      const hd = HD_WATER[f.kind];
      if (hd && drawHdFx(hd[0], f.x, f.y, f.kind === 'ripple' ? 0 : k, hd[1] * (f.kind === 'ripple' ? 0.65 + k * 0.7 : 1), 1, 1 - Math.pow(k, 3) * 0.95, f.kind === 'ripple' ? 0.72 : 1)) continue;
      if (f.kind === 'bubble') {
        const bx = f.x + Math.sin(f.t * 9 + f.seed * 6) * 3, r = 2 + f.seed * 1.6;
        circle(bx, f.y, r, '#d8f6ff', 0.55 * (1 - k)); ring(bx, f.y, r + 0.6, r + 0.6, '#ffffff', 0.6 * (1 - k), 0.8);
        continue;
      }
      const rec = S.fx[f.kind];
      if (!rec || !ok) continue;
      const [sx, sy, sw, sh, ax, ay] = rec;
      const grow = f.kind === 'ripple' ? 0.55 + k * 0.9 : 0.7 + k * 0.45;
      const sc = (SIZE[f.kind] || 40) / sw * grow;
      ctx.save();
      ctx.globalAlpha = (1 - k) * (f.kind === 'ripple' ? 0.7 : 0.9);
      ctx.translate(f.x, f.y);
      if (f.kind === 'ripple') { ctx.scale(sc, sc * 0.42); ctx.drawImage(im, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh); }
      else { ctx.scale(sc, sc); ctx.drawImage(im, sx, sy, sw, sh, -ax, -ay, sw, sh); }
      ctx.restore();
    }
  }


  /* Atlas submarino (traje de buzo turquesa y coral). V58.6: solo se usa dentro del agua del mar (drawDiveWater). */
  const DIVE_SHEET = 'assets/player/sofia/sofia_submarina_complementaria.png';
  /* V58.3 · Mundo marino: Sofía usa sus cuadros normales en tierra (la isla, los saltos) y, en el instante en que
     entra al agua (nada o vadea), cambia a los cuadros de buceo de sofia_submarina_complementaria.png; al salir
     vuelve a los normales. Cada estado del agua tiene su animación del atlas (tabla sacada de su JSON: primer
     cuadro, cuántos, ms por cuadro, pivote Y en la celda de 256 y si se repite). La patada nadando usa la de nado
     rápido: el atlas no trae una patada submarina dibujada. */
  const DIVE_WATER = {
    swimFloat: [61, 6, 210, 130, true],  swim: [35, 8, 110, 130, true],   swimUnder: [35, 8, 110, 130, true],
    swimDown: [55, 6, 108, 130, true],   swimUp: [49, 6, 108, 130, true], swimUpDiag: [49, 6, 108, 130, true],
    swimDash: [43, 6, 65, 130, true],    swimKick: [43, 6, 65, 130, true], swimHurt: [77, 4, 90, 130, false],
    wadeIdle: [0, 6, 210, 226, true],    wade: [6, 6, 115, 226, true],    wadeRun: [12, 6, 82, 226, true],
    dead: [85, 5, 145, 130, false],      cheer: [98, 5, 155, 226, false]
  };
  // Coordenadas y pivotes individuales, compilados del JSON original (índice -> [x,y,w,h,ax,ay]).
  // No se recortan ni se reescalan los PNG. El test de mapeo verifica la paridad con el JSON.
  const DIVE_RECTS = [[0,0,256,256,128,226],[256,0,256,256,128,226],[512,0,256,256,128,226],[768,0,256,256,128,226],[1024,0,256,256,128,226],[1280,0,256,256,128,226],[1536,0,256,256,128,226],[1792,0,256,256,128,226],[0,256,256,256,128,226],[256,256,256,256,128,226],[512,256,256,256,128,226],[768,256,256,256,128,226],[1024,256,256,256,128,226],[1280,256,256,256,128,226],[1536,256,256,256,128,226],[1792,256,256,256,128,226],[0,512,256,256,128,226],[256,512,256,256,128,226],[512,512,256,256,128,226],[768,512,256,256,128,226],[1024,512,256,256,128,226],[1280,512,256,256,128,226],[1536,512,256,256,128,226],[1792,512,256,256,128,226],[0,768,256,256,128,226],[256,768,256,256,128,226],[512,768,256,256,128,226],[768,768,256,256,128,130],[1024,768,256,256,128,130],[1280,768,256,256,128,130],[1536,768,256,256,128,130],[1792,768,256,256,128,226],[0,1024,256,256,128,226],[256,1024,256,256,128,226],[512,1024,256,256,128,226],[768,1024,256,256,128,130],[1024,1024,256,256,128,130],[1280,1024,256,256,128,130],[1536,1024,256,256,128,130],[1792,1024,256,256,128,130],[0,1280,256,256,128,130],[256,1280,256,256,128,130],[512,1280,256,256,128,130],[768,1280,256,256,128,130],[1024,1280,256,256,128,130],[1280,1280,256,256,128,130],[1536,1280,256,256,128,130],[1792,1280,256,256,128,130],[0,1536,256,256,128,130],[256,1536,256,256,128,130],[512,1536,256,256,128,130],[768,1536,256,256,128,130],[1024,1536,256,256,128,130],[1280,1536,256,256,128,130],[1536,1536,256,256,128,130],[1792,1536,256,256,128,130],[0,1792,256,256,128,130],[256,1792,256,256,128,130],[512,1792,256,256,128,130],[768,1792,256,256,128,130],[1024,1792,256,256,128,130],[1280,1792,256,256,128,130],[1536,1792,256,256,128,130],[1792,1792,256,256,128,130],[0,2048,256,256,128,130],[256,2048,256,256,128,130],[512,2048,256,256,128,130],[768,2048,256,256,128,130],[1024,2048,256,256,128,130],[1280,2048,256,256,128,130],[1536,2048,256,256,128,130],[1792,2048,256,256,128,130],[0,2304,256,256,128,130],[256,2304,256,256,128,130],[512,2304,256,256,128,130],[768,2304,256,256,128,130],[1024,2304,256,256,128,130],[1280,2304,256,256,128,130],[1536,2304,256,256,128,130],[1792,2304,256,256,128,130],[0,2560,256,256,128,130],[256,2560,256,256,128,130],[512,2560,256,256,128,130],[768,2560,256,256,128,130],[1024,2560,256,256,128,130],[1280,2560,256,256,128,130],[1536,2560,256,256,128,130],[1792,2560,256,256,128,130],[0,2816,256,256,128,130],[256,2816,256,256,128,130],[512,2816,256,256,128,226],[768,2816,256,256,128,226],[1024,2816,256,256,128,226],[1280,2816,256,256,128,226],[1536,2816,256,256,128,226],[1792,2816,256,256,128,226],[0,3072,256,256,128,226],[256,3072,256,256,128,226],[512,3072,256,256,128,226],[768,3072,256,256,128,226],[1024,3072,256,256,128,226],[1280,3072,256,256,128,226],[1536,3072,256,256,128,226]];
  function waterFrameIndex(t, ms, count, loop) {
    const i = Math.floor(Math.max(0, Number.isFinite(t) ? t : 0) * 1000 / ms);
    return loop ? i % count : Math.min(count - 1, i);
  }
  const inSeaWater = (P) => !!(P.water || P.wade);
  function drawProductionDive(G, alpha) {
    const A = NS.ART && NS.ART.PRODUCTION_DIVE, P = G.P;
    if (!A) return false;
    const im = image(A.sheet); if (!ready(im)) return false;
    const state = P.dead ? 'dead' : P.state;
    let name = A.states[state]; if (!name) return false;
    if(state==='swimFloat')name='idle';
    if(state==='swimUnder'&&Math.abs(P.vx)<20&&Math.abs(P.vy)<25)name='estabilizar_agua';
    if (name==='nadar_derecha' && P.face < 0) name = 'nadar_izquierda';
    const clip = A.clips[name]; if (!clip) return false;
    const count = clip.frames.length;
    const t = state === 'dead' ? G.timers.dying : P.stateT;
    const ix = state === 'swimKick' ? Math.min(count-1,Math.floor(Math.max(0,0.22-P.kickT)/0.22*count)) : waterFrameIndex(t,clip.ms,count,clip.loop && state !== 'dead');
    const [sx,sy,sw,sh,ax,ay]=clip.frames[ix];
    if (sx+sw>im.naturalWidth || sy+sh>im.naturalHeight) return false;
    const flip = (P.face<0) !== (clip.direction === 'left');
    const y = clip.anchor === 'feet' ? P.y+P.h/2 : P.y;
    const px = P.x, py = y + (state === 'dead' ? Math.min(70, G.timers.dying * 55) : 0);
    const sxScale = (flip ? -1 : 1) * A.scale;
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(px, py);
    ctx.scale(sxScale, A.scale); ctx.drawImage(im, sx, sy, sw, sh, -ax, -ay, sw, sh); ctx.restore();
    if (!SHADOW25 && NS.NextGenFX) NS.NextGenFX.recordGhost(G, { im, sx, sy, sw, sh, ax, ay, x: px, y: py, rot: 0, sxScale, syScale: A.scale });
    if (state==='swimHurt' && P.hurtT>0.25) ring(P.x,P.y,26,30,'#ff4040',0.55,2.5);
    if (state==='swimKick') drawHdFx('slash',P.x+P.face*26,P.y,1-P.kickT/0.22,60,P.face,0.7);
    if (state==='swimDash') drawHdFx('propulsion',P.x-P.face*22,P.y,Math.min(0.99,P.stateT/0.28),65,P.face,0.65);
    return true;
  }
  function drawDiveWater(G, alpha) {
    if (drawProductionDive(G, alpha)) return true;
    const P = G.P, im = image(DIVE_SHEET);
    if (!ready(im)) return false;
    const state = P.dead ? 'dead' : DIVE_WATER[P.state] ? P.state : P.wade ? 'wadeIdle' : 'swimFloat';
    const [first, count, ms, pivot, loop] = DIVE_WATER[state];
    const t = state === 'dead' ? G.timers.dying : P.stateT;
    const ix = state === 'swimKick'
      ? Math.min(count - 1, Math.floor(Math.max(0, 0.22 - P.kickT) / 0.22 * count))
      : waterFrameIndex(t, ms, count, loop);
    const [sx, sy, sw, sh, ax, ay] = DIVE_RECTS[first + ix];
    if (sx + sw > im.naturalWidth || sy + sh > im.naturalHeight) return false;
    let rot = 0;
    if (P.state === 'swim' || P.state === 'swimUnder') rot = Math.max(-0.35, Math.min(0.35, P.vy / 700)) * (P.face || 1);
    const py = pivot === 130 ? P.y + (P.state === 'dead' ? Math.min(70, G.timers.dying * 55) : 0) : P.y + P.h / 2;
    const sxScale = (P.face < 0 ? -1 : 1) * 0.4;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(P.x, py);
    if (rot) ctx.rotate(rot);
    ctx.scale(sxScale, 0.4);
    ctx.drawImage(im, sx, sy, sw, sh, -ax, -ay, sw, sh);
    ctx.restore();
    if (!SHADOW25 && NS.NextGenFX) NS.NextGenFX.recordGhost(G, { im, sx, sy, sw, sh, ax, ay, x: P.x, y: py, rot, sxScale, syScale: 0.4 });
    if (P.state === 'swimHurt' && P.hurtT > 0.25) ring(P.x, P.y, 26, 30, '#ff4040', 0.55, 2.5);
    return true;
  }
  /* Reserva visual para el traje astronauta, sin reemplazar los frames originales:
     cuando se incorpore el atlas espacial la capa se sustituye por frames reales. */
  function drawAstronautGear(P, alpha) {
    const foot = P.y + P.h / 2;
    ctx.save();
    ctx.translate(P.x, foot);
    ctx.scale(P.face < 0 ? -1 : 1, 1);
    fillRR(-16, -46, 32, 28, 8, '#ecf2fa', alpha * 0.87);
    fillRR(-19, -42, 7, 23, 3, '#7597ac', alpha * 0.95);
    fillRR(-10, -39, 20, 16, 4, '#acbed1', alpha * 0.9);
    fillRR(-4, -36, 8, 4, 2, '#4ce7ee', alpha * 0.9);
    circle(0, -56, 16.5, '#e0e8f5', alpha);
    circle(0, -56, 12.8, '#236177', alpha * 0.38);
    ring(0, -56, 13.2, 13.2, '#ffffff', alpha * 0.98, 2.2);
    circle(8, -63, 2.6, '#ffffff', alpha * 0.5);
    ctx.restore();
  }

  /* V60 · Polvo al aterrizar, solo en el dibujo (no toca las partículas de la simulación ni su azar). Cada aterrizaje
     (estado «land», que la física da a caídas de más de 60 px) deja dos nubecitas en el sitio donde cayó Sofía; duran
     0,35 s (0,5 s si fue un aterrizaje duro) aunque ella siga corriendo. El reloj es el del mundo: en pausa se detienen. */
  const landDust = { world: null, start: -9, list: [] };
  function drawLandDust(G, P, T, foot) {
    if (landDust.world !== G.world) { landDust.world = G.world; landDust.start = -9; landDust.list.length = 0; }
    if (P.state === 'land' && P.ground && !P.water && !P.dead) {
      const start = T - P.stateT;
      if (Math.abs(start - landDust.start) > 0.05) {
        landDust.start = start;
        landDust.list.push({ x: P.x, y: foot, t0: start, hard: P.stunT > 0 });
        if (landDust.list.length > 4) landDust.list.shift();
      }
    }
    for (let j = landDust.list.length - 1; j >= 0; j--) {
      const d = landDust.list[j], life = d.hard ? 0.5 : 0.35, k = (T - d.t0) / life;
      if (k >= 1 || k < 0) { landDust.list.splice(j, 1); continue; }
      const e = 1 - (1 - k) * (1 - k) * (1 - k), fade = Math.pow(1 - k, 1.4), spread = d.hard ? 44 : 30, big = d.hard ? 1.35 : 1;
      for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
        const r = (1 - i * 0.18) * big, out = e * (0.55 + i * 0.28);
        ellipse(d.x + side * (6 + spread * out), d.y - 3 - 9 * e * (0.6 + i * 0.35), (4.5 + 7 * e) * r, (2.8 + 3.6 * e) * r,
          i === 0 ? '#f6eedf' : '#e9dcc4', (d.hard ? 0.62 : 0.48) * fade * (1 - i * 0.2));
      }
    }
  }


  /* ---------- V115 · Sombras azuladas al saltar (estela de Sofía) ----------
     Siluetas azules translúcidas que Sofía deja en el aire (salto, caída rápida y dash): pool fijo de 28
     fantasmas reutilizados en anillo, sin asignaciones por fotograma; la silueta azul se cachea por sprite
     (silhouette). Con «reducir movimiento»/calma no se genera; en calidad baja nacen menos y viven menos.
     Se dibujan tras el mundo y antes de Sofía: nunca tapan HUD ni controles. */
  const TRAIL_N = 28, trailPool = [];
  for (let i = 0; i < TRAIL_N; i++) trailPool.push({ on: false, x: 0, foot: 0, face: 1, rot: 0, sc: 1, mx: 0, my: 0, im: null, prod: false, fx: 0, fy: 0, fw: 0, fh: 0, fax: 0, fay: 0, roblox: false, rState: '', rTime: 0, age: 0, life: 0.4, seq: 0 });
  let trailHead = 0, trailSeq = 0, trailSpawned = 0, trailLastT = -1, trailNextAt = 0, trailKey = '';
  function clearJumpTrail() { for (const g of trailPool) g.on = false; trailNextAt = 0; }
  function trailCalm() { return !!ropt.calm || !!(REDUCED && REDUCED.matches); }
  function captureJumpTrail(G, T, P, foot, yOff, im, meta, prodAstro, robloxImg, robloxState, robloxTime) {
    if (trailCalm() || P.dead || G.state === 'menu') return;
    const air = !P.ground && (P.state === 'jump' || P.state === 'fall' || P.state === 'dash' || P.jetpack || (P.vy || 0) > 620);
    if (!air && !(P.dashT > 0)) return;
    if (T < trailNextAt) return;
    const interval = qScale >= 0.85 ? 0.052 : qScale >= 0.62 ? 0.068 : 0.095;
    trailNextAt = T + interval;
    const g = trailPool[trailHead]; trailHead = (trailHead + 1) % TRAIL_N;
    g.on = true; g.x = P.x; g.foot = foot + yOff; g.face = P.face < 0 ? -1 : 1;
    g.rot = P.state === 'jump' ? -g.face * 0.06 : P.state === 'fall' ? g.face * Math.min(0.12, Math.max(0, P.vy || 0) / 4000) : 0;
    g.age = 0; g.life = qScale >= 0.85 ? 0.62 : qScale >= 0.62 ? 0.5 : 0.4; g.seq = ++trailSeq; trailSpawned++;
    g.roblox = !!(robloxImg && ready(robloxImg) && root.SofiaRobloxAtlas);
    if (g.roblox) { g.im = robloxImg; g.rState = robloxState; g.rTime = robloxTime; g.prod = false; return; }
    if (!ready(im)) { g.on = false; return; }
    g.im = im; g.sc = SOFIA_BASE / meta[0]; g.mx = meta[1]; g.my = meta[2]; g.prod = !!prodAstro;
    if (prodAstro) { const f = prodAstro.f; g.fx = f[0]; g.fy = f[1]; g.fw = f[2]; g.fh = f[3]; g.fax = f[4]; g.fay = f[5]; }
  }
  function drawJumpTrail(G, T) {
    const key = G.missionId + ':' + G.tramo + ':' + (G.room ? 'room' : '');
    if (key !== trailKey) { trailKey = key; clearJumpTrail(); }
    let dt = trailLastT < 0 ? 0 : T - trailLastT; trailLastT = T;
    if (!(dt >= 0) || dt > 0.5) { clearJumpTrail(); return; }
    dt = Math.min(dt, 0.05);
    // Del más viejo al más nuevo (seq creciente) sin ordenar ni asignar: dos pasadas sobre el pool fijo.
    let lastSeq = 0;
    for (let pass = 0; pass < TRAIL_N; pass++) {
      let g = null;
      for (const c of trailPool) if (c.on && c.seq > lastSeq && (!g || c.seq < g.seq)) g = c;
      if (!g) break;
      lastSeq = g.seq;
      g.age += dt;
      const k = 1 - g.age / g.life;
      if (k <= 0) { g.on = false; continue; }
      const sil = silhouette(g.im, '#1d6fff');
      if (!sil) continue;
      ctx.save();
      ctx.globalAlpha = 0.52 * k * k + 0.08 * k;
      if (g.roblox) {
        root.SofiaRobloxAtlas.draw(ctx, sil, root.SOFIA_ROBLOX_ATLAS, g.rState, g.rTime, g.x, g.foot, { scale: 0.29, facing: g.face, opacity: ctx.globalAlpha });
      } else {
        ctx.translate(g.x, g.foot); ctx.rotate(g.rot);
        const shrink = 0.94 + 0.06 * k;
        ctx.scale(g.face * g.sc * shrink, g.sc * shrink);
        if (g.prod) ctx.drawImage(sil, g.fx, g.fy, g.fw, g.fh, -g.fax, -g.fay, g.fw, g.fh);
        else ctx.drawImage(sil, -g.mx, -g.my);
      }
      ctx.restore();
    }
  }
  function jumpTrailStats() { let active = 0; for (const g of trailPool) if (g.on) active++; return { active, spawned: trailSpawned, pool: TRAIL_N, calm: trailCalm(), q: qScale }; }

  function drawPlayer(G, T) {
    const P = G.P, foot = P.y + P.h / 2, SH = SHADOW25;   // SH: pasada de sombra en la pared (V58.8.41)
    const top = SH ? null : landingBelow(G);
    if (top !== null && !P.dead && !P.water) {
      const dist = Math.max(0, top - foot), k = Math.max(0.3, Math.min(1, 1 - dist / 520));
      ellipse(P.x, top + 2, 22 * k, 5.5 * k, '#071421', 0.16 + 0.22 * k);
      if (P.ground) ellipse(P.x, top + 1, 13, 2.7, '#071421', .30);
      if (dist > 60 && !P.ground && ropt.landingRing) {
        const fall = top - P.airTopFoot, D = NS.CONFIG.difficulty[G.difficulty] || NS.CONFIG.difficulty.normal;
        const c = fall >= D.fallDamage ? '#ff5a4a' : fall >= NS.CONFIG.fall.hard ? '#ffb547' : '#d9ff65';
        ring(P.x, top + 2, 26 * k, 7 * k, c, 0.55 * k + 0.15, 1.8);
      }
    }
    if (!SH) drawLandDust(G, P, T, foot);
    if (P.shield && !SH) ring(P.x, P.y, 38, 40, '#69d7d2', 0.8, 2);
    if (P.magnetT > 0 && !SH) ring(P.x, P.y, NS.CONFIG.powers.magnetRadius * 0.4 + Math.sin(T * 6) * 4, NS.CONFIG.powers.magnetRadius * 0.4, '#ff7ad9', 0.25, 1.5);
    let alpha = 1;
    if (P.invuln > 0 && !P.cheer && Math.floor(T * 18) % 2 === 0) alpha = 0.45;
    if (G.state === 'victory' || G.state === 'won') alpha = Math.max(0, 1 - Math.max(0, G.timers.victory - 0.7) / 0.3);
    if (alpha <= 0) return;
    const currentScene = G.world && G.world.scenes[G.tramo];
    const suitTheme = currentScene && currentScene.theme;
    const sea = suitTheme === 'submarino';
    if (SH && sea) return;
    // V58.3: en el mar, dentro del agua = cuadros de buceo; fuera del agua = cuadros normales (sin atlas de nado).
    if (sea && inSeaWater(P) && drawDiveWater(G, alpha)) return;
    const swimA = sea ? null : swimAnimFor(P);
    if (SH && swimA) return;
    if (swimA && drawSwimPlayer(G, T, swimA, alpha)) return;
    const outfit = outfitFor(suitTheme);
    let yOff = 0;
    if (P.dead) { const t = Math.min(1, G.timers.dying / 0.9); yOff = -Math.sin(t * Math.PI) * 42; }
    const astro = outfit === 'astronauta' && ready(image(ASTRO_DIR + 'idle.webp'));
    const astroState = astro && P.jetpack ? 'jetpack' : P.state;
    const state = P.state, list = (astro ? ASTRO[astroState] || ASTRO.idle : NINA[state] || NINA.idle);
    let ix;
    // Estados de "una sola pasada" usan el tiempo dentro del estado; los ciclos, el reloj de animación.
    if (state === 'kick') ix = Math.min(list.length - 1, Math.floor((0.22 - P.kickT) / 0.22 * list.length));
    else if (state === 'land' || state === 'hurt' || state === 'dash' || state === 'jump' || state === 'fall' || state === 'zip' || astroState === 'jetpack') ix = 0;
    else if (state === 'dead') ix = 0;
    else ix = Math.floor(P.animT * 1000 / (FRAME_MS[state] || 100)) % list.length;
    let name = list[Math.max(0, Math.min(list.length - 1, ix))];
    // Frames intermedios de salto/caída (V83): despegue agachada → subida → estirada; ápice → caída → caída rápida
    // → pre-aterrizaje según vy; aterrizaje → recuperación. Solo Sofía de tierra (las 3 ropas comparten nombres).
    if (!astro && state === 'jump') name = P.stateT < 0.07 ? 'jump_00' : (P.vy < -260 ? 'jump_01' : 'jump_02');
    else if (!astro && state === 'fall') name = P.vy < 180 ? 'air_02' : P.vy < 620 ? 'fall_01' : P.vy < 950 ? 'fall_02' : 'land_00';
    else if (!astro && state === 'land') name = P.stateT < 0.09 ? 'land_01' : 'land_02';
    const astroCustom = astro && (astroState === 'jetpack' || state === 'climb' || state === 'zip' || state === 'swing' || state === 'dead');
    const astroClip = {idle:'idle',run:'walk',fastRun:'walk',jump:'jump',fall:'fall',land:'land',climb:'walk',dash:'dash',kick:'kick',hurt:'hurt',dead:'ko',cheer:'victory'}[state];
    const prodAstro = !astroCustom && outfit==='astronauta' && astroClip ? productionFrame('sofia_astronauta',astroClip,P.dead?G.timers.dying:P.stateT,['idle','run','fastRun','climb'].includes(state),state==='fastRun'?64:0,state==='kick'?1-P.kickT/0.22:null) : null;
    const im = prodAstro ? prodAstro.im : image(astro ? ASTRO_DIR + name + '.webp' : ninaSrc(name, outfit));
    const meta = astro ? ASTRO_META : (NS.ART && NS.ART.SOFIA[name]) || [1, 96, 218];
    if (SH && (astro || prodAstro)) return;
    const useRobloxSofia = !SH && G.missionId === 'parafalls' && !astro && root.SOFIA_ROBLOX_ATLAS && root.SofiaRobloxAtlas;
    const robloxImg = useRobloxSofia ? image(PARAFALLS_ROBLOX_SOFIA) : null;
    // V58.8.35: combo con la Sofía cúbica: un segundo ataque seguido (< 0,8 s tras el anterior) sale como puñetazo
    // (cuadros del paquete). Cada ataque se reconoce por su inicio en el reloj del juego (T − tiempo en el estado), así
    // no depende de dibujar todos los cuadros.
    if (useRobloxSofia && state === 'kick') {
      const start = T - P.stateT;
      if (Math.abs(start - robloxCombo.start) > 0.05) {
        // Solo encadena si esta patada empezó después de la anterior (el reloj del mundo vuelve a 0 al cambiar de nivel).
        robloxCombo.punch = start > robloxCombo.start && start - (robloxCombo.start + 0.22) < 0.8 && !robloxCombo.punch;
        robloxCombo.start = start;
      }
    }
    const robloxState = state === 'kick' && (P.robloxPunch || robloxCombo.punch) && root.SOFIA_ROBLOX_ATLAS && root.SOFIA_ROBLOX_ATLAS.animations.punch ? 'punch' : PARAFALLS_ROBLOX_PLAYER_STATE[state] || state;
    const robloxTime = ['idle','run','fastRun','climb','zip','swing','parachute'].includes(state) ? P.animT : (P.dead ? G.timers.dying : P.stateT);
    const robloxOpts = { scale: 0.29, facing: P.face || 1, opacity: alpha };
    // V60.8 · Aura dorada de cubos en MODO HYPER BLOX y cúpula del Paracaídas Roblox en Parafalls.
    if (!SH && P.hyperBlox && !P.dead) {
      ring(P.x, P.y, 34 + Math.sin(T * 9) * 4, 38 + Math.sin(T * 9) * 4, '#ffe566', 0.62, 2.4);
      for (let i = 0; i < 4; i++) {
        const ang = T * 4.2 + i * (Math.PI / 2);
        const cx = P.x + Math.cos(ang) * 32, cy = P.y + Math.sin(ang) * 26;
        fillRR(cx - 4, cy - 4, 8, 8, 1.5, i % 2 === 0 ? '#ffe566' : '#78f5ff', 0.85);
      }
    }
    if (!SH && P.supernova && !P.dead) {
      ring(P.x, P.y, 36 + Math.sin(T * 10) * 4, 40 + Math.sin(T * 10) * 4, '#ffd84d', 0.72, 2.6);
      ring(P.x, P.y, 26 + Math.cos(T * 8) * 3, 30 + Math.cos(T * 8) * 3, '#d97aff', 0.55, 1.6);
      for (let i = 0; i < 5; i++) {
        const ang = T * 4.8 + i * (Math.PI * 2 / 5);
        const sx = P.x + Math.cos(ang) * 34, sy = P.y + Math.sin(ang) * 28;
        ctx.fillStyle = i % 2 === 0 ? '#ffd84d' : '#56e6ff';
        ctx.beginPath(); ctx.arc(sx, sy, 3.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (!SH && P.recreo && !P.dead) {
      ring(P.x, P.y, 35 + Math.sin(T * 10) * 4, 39 + Math.sin(T * 10) * 4, '#ff5fa2', 0.68, 2.4);
      const rc = ['#ff3d7f', '#ffd84d', '#22d3ee', '#52f29c'];
      for (let i = 0; i < 4; i++) {
        const ang = T * 4.5 + i * (Math.PI / 2);
        fillRR(P.x + Math.cos(ang) * 33 - 3.5, P.y + Math.sin(ang) * 27 - 3.5, 7, 7, 1.5, rc[i], 0.9);
      }
    }
    if (!SH && P.fiestaTapatia && !P.dead) {
      ring(P.x, P.y, 36 + Math.sin(T * 9.5) * 4, 40 + Math.sin(T * 9.5) * 4, '#c084fc', 0.7, 2.5);
      for (let i = 0; i < 4; i++) {
        const ang = T * 4.4 + i * (Math.PI / 2);
        ctx.fillStyle = i % 2 === 0 ? '#ffd84d' : '#c084fc';
        ctx.beginPath(); ctx.ellipse(P.x + Math.cos(ang) * 33, P.y + Math.sin(ang) * 27, 4.5, 2.5, ang, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (!SH && P.mareaPoseidon && !P.dead) {
      ring(P.x, P.y, 36 + Math.sin(T * 9) * 4, 40 + Math.sin(T * 9) * 4, '#38bdf8', 0.72, 2.5);
      for (let i = 0; i < 4; i++) {
        const ang = T * 4.2 + i * (Math.PI / 2);
        ring(P.x + Math.cos(ang) * 33, P.y + Math.sin(ang) * 27, 4.5, 4.5, i % 2 === 0 ? '#ffd84d' : '#7dd3fc', 0.9, 1.8);
      }
    }
    if (!SH && P.jetpack && !P.dead) {
      const jx = P.x - (P.face || 1) * 11, jy = P.y + 10;
      const fl = 18 + Math.sin(T * 42) * 6;
      ctx.save();
      ctx.fillStyle = 'rgba(72,226,255,0.88)';
      ctx.beginPath(); ctx.moveTo(jx - 6, jy); ctx.lineTo(jx + 6, jy); ctx.lineTo(jx, jy + fl + 10); ctx.closePath(); ctx.fill();
      ctx.fillStyle = P.supernova ? '#ffe266' : '#ffffff';
      ctx.beginPath(); ctx.moveTo(jx - 3, jy); ctx.lineTo(jx + 3, jy); ctx.lineTo(jx, jy + fl); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    if (!SH && P.parachute && !P.dead) {
      const cy = P.y - P.h / 2 - 42;
      const sway = Math.sin(T * 6) * 4 + (P.vx || 0) * 0.015;
      line(P.x - 10, P.y - P.h * 0.35, P.x - 32 + sway, cy + 12, '#eef9ff', 0.88, 1.5);
      line(P.x + 10, P.y - P.h * 0.35, P.x + 32 + sway, cy + 12, '#eef9ff', 0.88, 1.5);
      line(P.x - 4, P.y - P.h * 0.38, P.x - 12 + sway, cy + 9, '#eef9ff', 0.65, 1.1);
      line(P.x + 4, P.y - P.h * 0.38, P.x + 12 + sway, cy + 9, '#eef9ff', 0.65, 1.1);
      ctx.save();
      ctx.translate(P.x + sway, cy + 12);
      ctx.beginPath(); ctx.ellipse(0, 0, 36, 20, 0, Math.PI, 0); ctx.closePath();
      ctx.fillStyle = '#25b8e8'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 0, 20, 20, 0, Math.PI, 0); ctx.closePath();
      ctx.fillStyle = '#fff9e6'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 0, 8, 20, 0, Math.PI, 0); ctx.closePath();
      ctx.fillStyle = '#ff5468'; ctx.fill();
      ctx.strokeStyle = '#14263d'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.ellipse(0, 0, 36, 20, 0, Math.PI, 0); ctx.stroke();
      ctx.restore();
    }
    if (!SH) captureJumpTrail(G, T, P, foot, yOff, im, meta, prodAstro, ready(robloxImg) ? robloxImg : null, robloxState, robloxTime);
    const robloxDrawn = !!(ready(robloxImg) && root.SofiaRobloxAtlas && root.SofiaRobloxAtlas.draw(ctx, robloxImg, root.SOFIA_ROBLOX_ATLAS, robloxState, robloxTime, P.x, foot + yOff, robloxOpts));
    // Onda expansiva del Puñetazo Blox en combo.
    if (!SH && P.robloxPunch && P.kickT > 0.04) {
      const k = 1 - P.kickT / 0.22;
      const px = P.x + (P.face || 1) * (34 + k * 28), py = P.y - 6;
      ring(px, py, 10 + k * 18, 14 + k * 14, '#7ef5ff', (1 - k) * 0.85, 2.8);
      ring(px, py, 6 + k * 12, 10 + k * 10, '#ffe36e', (1 - k) * 0.9, 2.0);
    }
    // Destello rojo al recibir daño, como la Sofía normal: la misma pose dibujada con su silueta en rojo.
    if (robloxDrawn && state === 'hurt' && P.hurtT > 0.25) {
      const sil = silhouette(robloxImg, '#ff4040');
      if (sil) root.SofiaRobloxAtlas.draw(ctx, sil, root.SOFIA_ROBLOX_ATLAS, robloxState, robloxTime, P.x, foot + yOff, Object.assign({}, robloxOpts, { opacity: alpha * 0.5 }));
    }
    if (!robloxDrawn) {
      ctx.save();
      ctx.globalAlpha = SH ? alpha * SH.a : alpha;
      const swingA = state === 'swing' && P.rope ? P.ropeA : null;
      const sdx = SH ? SH.dx : 0, sdy = SH ? SH.dy : 0;   // la sombra: el mismo cuadro, corrido sobre la pared
      if (swingA !== null) {
        // V58.2: gira alrededor de la mano (en la cuerda): los pies siguen el ángulo del columpio.
        const hang = NS.CONFIG.rope.hang, hy = P.y - P.h / 2 - hang;
        ctx.translate(P.x + sdx, hy + sdy); ctx.rotate(-swingA); ctx.translate(0, P.h + hang);
      } else ctx.translate(P.x + sdx, foot + yOff + sdy);
      let rot;
      if (P.dead) rot = (P.face || 1) * Math.min(1.35, G.timers.dying * 1.9);
      else if (state === 'dash') rot = 0;
      else if (state === 'hurt') rot = -(P.face || 1) * 0.22;
      else if (state === 'jump') rot = -(P.face || 1) * 0.06;
      else if (state === 'fall') rot = (P.face || 1) * Math.min(0.12, Math.max(0, P.vy) / 4000);
      else if (state === 'kick') rot = (P.face || 1) * -0.03;
      else if (state === 'zip') rot = Math.sin(T * 3.2) * 0.06 + (P.face || 1) * 0.08;
      else if (state === 'swing') rot = 0;
      else rot = Math.max(-1, Math.min(1, P.vx / NS.CONFIG.phys.move)) * 0.05;
      ctx.rotate(rot);
      if (ready(im)) {
        const sc = SOFIA_BASE / meta[0];
        // Respiración sutil en reposo y aplastado breve al aterrizar.
        const breathe = state === 'idle' ? Math.sin(T * 2.6) * 0.012 : 0;
        // V60: el aplastado es mayor en un aterrizaje duro, y al despegar Sofía se estira un instante.
        const hardLand = state === 'land' && P.stunT > 0;
        const land = state === 'land' ? (hardLand ? 0.085 : 0.055) * Math.max(0, 1 - P.stateT / (hardLand ? 0.24 : 0.16)) : 0;
        const pop = state === 'jump' ? 0.06 * Math.max(0, 1 - P.stateT / 0.14) : 0;
        const sxScale = (P.face < 0 ? -1 : 1) * sc * (1 + land - pop * 0.55 - breathe * 0.4);
        const syScale = sc * (1 - land + pop + breathe);
        ctx.scale(sxScale, syScale);
        if (SH) drawWallSil(im, -meta[1], -meta[2], im.naturalWidth, im.naturalHeight);
        else if (prodAstro) {
          const [x, y, w, h, ax, ay] = prodAstro.f;
          ctx.drawImage(im, x, y, w, h, -ax, -ay, w, h);
          if (NS.NextGenFX && swingA === null) NS.NextGenFX.recordGhost(G, { im, sx: x, sy: y, sw: w, sh: h, ax, ay, x: P.x, y: foot + yOff, rot, sxScale, syScale });
        } else {
          ctx.drawImage(im, -meta[1], -meta[2]);
          if (NS.NextGenFX && swingA === null) NS.NextGenFX.recordGhost(G, { im, sx: 0, sy: 0, sw: im.naturalWidth, sh: im.naturalHeight, ax: meta[1], ay: meta[2], x: P.x, y: foot + yOff, rot, sxScale, syScale });
        }
        if (!SH && state === 'hurt' && P.hurtT > 0.25) {
          // Destello rojo al recibir daño: solo la silueta de Sofía.
          const sil = silhouette(im, '#ff4040');
          if (sil) { ctx.globalAlpha = alpha * 0.5; if(prodAstro){const [x,y,w,h,ax,ay]=prodAstro.f;ctx.drawImage(sil,x,y,w,h,-ax,-ay,w,h);}else ctx.drawImage(sil, -meta[1], -meta[2]); }
        }
      } else if (!SH) {
        fillRR(-8, -39, 16, 23, 5, '#2aa6ae'); circle(0, -51, 7, '#e9b98d');
        fillRR(-7, -17, 5, 16, 2, '#172432'); fillRR(2, -17, 5, 16, 2, '#172432'); fillRect(-7, -35, 14, 3, '#d9ff65');
      }
      ctx.restore();
    } else if (!SH && NS.NextGenFX) {
      NS.NextGenFX.recordGhost(G, null);
    }
    if (SH) return;
    if (outfit === 'astronauta' && !astro && !prodAstro) drawAstronautGear(P, alpha);
    if (P.zip) {
      const hy = P.y - P.h / 2 - NS.CONFIG.zip.hang;
      fillRR(P.x - 8, hy - 10, 16, 8, 3, '#2c3138'); circle(P.x - 3, hy - 1, 2.6, '#c9d2d8'); circle(P.x + 4, hy - 1, 2.6, '#c9d2d8');
      line(P.x, hy - 2, P.x, hy + 6, '#2c3138', 1, 2.2);
      for (let i = 1; i <= 3; i++) line(P.x - P.zip.ux * (10 + i * 8), P.y - 8 + i * 6, P.x - P.zip.ux * (24 + i * 8), P.y - 8 + i * 6, '#cfe8ff', 0.35, 1.5);
    }
    if (P.dashT > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 1; i <= 4; i++) {
        const y0 = P.y - 16 + i * 8, x0 = P.x - P.face * (12 + i * 5), len = 28 + i * 8;
        ctx.globalAlpha = 0.65 - i * 0.1;
        ctx.fillStyle = i % 2 === 0 ? '#b8fbff' : '#4ce7ee';
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 - P.face * len, y0 - 1.5);
        ctx.lineTo(x0 - P.face * (len + 6), y0);
        ctx.lineTo(x0 - P.face * len, y0 + 1.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
    if (P.kickT > 0 && !drawHdFx('slash', P.x + P.face * 29, P.y - 9, 1 - P.kickT / 0.22, 85, P.face, 0.88)) { const k = P.kickT / 0.22; line(P.x + P.face * 16, P.y - 9, P.x + P.face * 58, P.y - 9, '#ffd35a', 0.35 * k, 3); ring(P.x + P.face * 58, P.y - 9, 9, 9, '#ffe9a8', 0.5 * k, 2); }
  }

  /* ---------- V63 · Cine y gradación por mundo ----------
     Todo en píxeles de pantalla, después del mundo y antes del HUD propio de cada misión. La viñeta y la luz de cada
     mundo se pintan UNA vez en un lienzo del tamaño de la pantalla (se rehace solo si cambia el tamaño o el mundo):
     cada fotograma cuesta un único drawImage. Calidad baja (< 0,62) o la opción «gradación» apagada lo omiten. */
  const GRADE = {
    escuela:     { vig: '#050c18', vigA: 0.30, top: '#ffe7ad', topA: 0.09, bot: '#0a1730', botA: 0.10 },   // V96: vineta/velo inferior suaves (0,42/0,18 eran los mas fuertes del juego y apagaban la fachada baja)
    guadalajara: { vig: '#2b1408', vigA: 0.13, top: '#ffd9a0', topA: 0.18, bot: '#4a2430', botA: 0.05 },   // V66.2: hora dorada más luminosa, viñeta suave
    submarino:   { vig: '#00121e', vigA: 0.48, top: '#8cecff', topA: 0.07, bot: '#000c18', botA: 0.24 },
    espacial:    { vig: '#04030d', vigA: 0.38, top: '#c6cbff', topA: 0.07, bot: '#0d0a26', botA: 0.12 },   // V89: viñeta/velo inferior suaves (apilados dejaban la superficie en lum 45)
    parafalls:   { vig: '#052022', vigA: 0.28, top: '#eafff6', topA: 0.09, bot: '#0b2f33', botA: 0.1 },
    huentitan:   { vig: '#07160d', vigA: 0.38, top: '#e7ffc4', topA: 0.07, bot: '#0f2416', botA: 0.16 },
    metro_l3:    { vig: '#05050c', vigA: 0.32, top: '#ffd38d', topA: 0.10, bot: '#090912', botA: 0.12 }
  };
  let gradeCache = null;
  function gradeLayer(key) {
    const g = GRADE[key] || GRADE.escuela, id = key + ':' + cw + 'x' + ch;
    if (gradeCache && gradeCache.id === id) return gradeCache.c;
    const c = document.createElement('canvas'); c.width = Math.max(1, cw); c.height = Math.max(1, ch);
    const x = c.getContext('2d'), cx = cw / 2, cy = ch * 0.46, R = Math.hypot(cw, ch) * 0.56;
    const v = x.createRadialGradient(cx, cy, Math.min(cw, ch) * 0.34, cx, cy, R);
    v.addColorStop(0, hexA(g.vig, 0)); v.addColorStop(0.62, hexA(g.vig, g.vigA * 0.35)); v.addColorStop(1, hexA(g.vig, g.vigA));
    x.fillStyle = v; x.fillRect(0, 0, cw, ch);
    const l = x.createLinearGradient(0, 0, 0, ch);
    l.addColorStop(0, hexA(g.top, g.topA)); l.addColorStop(0.32, hexA(g.top, 0)); l.addColorStop(0.7, hexA(g.bot, 0)); l.addColorStop(1, hexA(g.bot, g.botA));
    x.fillStyle = l; x.fillRect(0, 0, cw, ch);
    gradeCache = { id, c: fija(c) };
    return c;
  }

  /* ---------- V65 · Capa premium: ambiente con pool, líneas de velocidad y brillo de dash ----------
     Todo en píxeles de pantalla, con pool fijo (sin asignaciones por fotograma) y conteo según calidad.
     Las partículas ambientales dan profundidad (tres planos con parallax propio) sin tapar el juego:
     pétalos en Guadalajara/Escuela, polvo en el Metro, motas en el espacio y burbujas tenues bajo el agua.
     Con «reducir movimiento» se quedan casi quietas y sin líneas de velocidad. */
  const AMBIENT = {
    escuela:     { n: 42, col: '255,214,170', fall: 14, sway: 22, size: 2.4, alpha: 0.34 },
    guadalajara: { n: 64, col: '255,183,213', fall: 20, sway: 34, size: 3.0, alpha: 0.42 },
    huentitan:   { n: 52, col: '255,232,170', fall: 16, sway: 28, size: 2.6, alpha: 0.36 },
    metro_l3:    { n: 46, col: '255,220,170', fall: 9,  sway: 12, size: 2.0, alpha: 0.30 },
    submarino:   { n: 56, col: '190,240,255', fall: -18, sway: 16, size: 2.8, alpha: 0.34 },
    espacial:    { n: 70, col: '220,230,255', fall: 6,  sway: 10, size: 1.9, alpha: 0.5 },
    parafalls:   { n: 48, col: '220,255,240', fall: 12, sway: 26, size: 2.6, alpha: 0.36 }
  };
  const ambientPool = [];
  for (let i = 0; i < 90; i++) ambientPool.push({ x: (i * 0.61803) % 1, y: (i * 0.754877) % 1, z: 0.35 + (i % 3) * 0.32, ph: i * 1.37, r: 0.6 + ((i * 37) % 10) / 14 });
  let premiumT = -1, premiumZoom = 1, dashGlow = null;
  function drawPremiumAmbient(G, T, M) {
    if (G.room || G.state === 'menu' || ropt.grade === false) { premiumT = T; return; }
    const cfg = AMBIENT[G.missionId] || AMBIENT.escuela;
    const calm = !!ropt.calm || !!(REDUCED && REDUCED.matches);
    const dt = premiumT < 0 ? 0 : Math.max(0, Math.min(0.05, T - premiumT));
    premiumT = T;
    // V116.2: las 42–70 motas que volaban por toda la pantalla (también encima de Sofía) van solo con «Adornos dibujados».
    const count = ropt.adornos ? Math.round(cfg.n * (qScale < 0.7 ? 0.4 : qScale < 0.85 ? 0.7 : 1)) : 0;
    const P = G.P, camVx = P ? P.vx : 0;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (let i = 0; i < count; i++) {
      const a = ambientPool[i];
      if (!calm && dt > 0) {
        a.y += (cfg.fall * a.z * dt) / Math.max(1, ch);
        a.x += (-camVx * 0.045 * a.z * dt) / Math.max(1, cw);
        if (a.y > 1.03) { a.y = -0.03; a.x = (a.x + 0.381966) % 1; }
        if (a.y < -0.03) { a.y = 1.03; a.x = (a.x + 0.381966) % 1; }
        if (a.x > 1.03) a.x -= 1.06; else if (a.x < -0.03) a.x += 1.06;
      }
      const sway = calm ? 0 : Math.sin(T * (0.7 + a.z) + a.ph) * cfg.sway * a.z * dpr * 0.5;
      const x = a.x * cw + sway, y = a.y * ch, r = Math.max(0.8, cfg.size * a.r * a.z * dpr);
      if (!cfg._fills) cfg._fills = [0.35, 0.67, 0.99].map((z) => 'rgba(' + cfg.col + ',' + (cfg.alpha * z).toFixed(3) + ')');   // V115: sin cadenas por partícula
      ctx.fillStyle = cfg._fills[i % 3];
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.5, r * 0.72, a.ph + (calm ? 0 : T * 0.6 * a.z), 0, Math.PI * 2); ctx.fill();
    }
    // Líneas de velocidad: solo en dash o a velocidad alta, en los bordes (nunca sobre Sofía).
    const speed = P ? Math.abs(P.vx) : 0;
    const speedK = calm || qScale < 0.7 ? 0 : Math.max(0, Math.min(1, (speed - 430) / 330)) * (P && P.dashT > 0 ? 1 : 0.55);
    if (speedK > 0.03 && P) {
      const dir = P.vx >= 0 ? 1 : -1, n = Math.round(14 * speedK);
      ctx.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const lane = ((i * 0.61803 + Math.floor(T * 9) * 0.137) % 1);
        const y = (0.06 + lane * 0.88) * ch;
        const edge = lane < 0.5 ? lane * 2 : (1 - lane) * 2;         // más largas cerca de arriba/abajo
        const len = (46 + edge * 130) * speedK * dpr;
        const x0 = dir > 0 ? cw - ((i * 197.3 + T * 2600) % (cw * 0.55)) : ((i * 197.3 + T * 2600) % (cw * 0.55));
        ctx.strokeStyle = 'rgba(220,245,255,' + (0.05 + 0.16 * speedK * (0.4 + edge * 0.6)).toFixed(3) + ')';
        ctx.lineWidth = Math.max(1, 1.6 * dpr);
        ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 - dir * len, y); ctx.stroke();
      }
    }
    // Brillo aditivo breve alrededor de Sofía en dash (bloom barato y selectivo, sin postproceso completo).
    // V116.1: si el bloom HDR de NextGenFX corre este cuadro (opción HDR y calidad ≥ 0,72), ese ya ilumina a Sofía
    // en dash; este halo queda para cuando el bloom está apagado (antes salían los dos a la vez).
    const ngBloom = !!(NS.NextGenFX && NS.NextGenFX.drawScreenPost) && ropt.bloom !== false && qScale >= 0.72;
    if (P && P.dashT > 0 && qScale >= 0.7 && M && !ngBloom) {
      const px = M.a * P.x + M.c * P.y + M.e, py = M.b * P.x + M.d * P.y + M.f;
      const rad = 92 * dpr;   // V115: halo cacheado una vez, no un gradiente por fotograma
      if (!dashGlow) { dashGlow = document.createElement('canvas'); dashGlow.width = dashGlow.height = 128; const gx = dashGlow.getContext('2d'); const gg = gx.createRadialGradient(64, 64, 0, 64, 64, 64); gg.addColorStop(0, 'rgba(120,230,255,0.20)'); gg.addColorStop(0.55, 'rgba(120,230,255,0.07)'); gg.addColorStop(1, 'rgba(120,230,255,0)'); gx.fillStyle = gg; gx.fillRect(0, 0, 128, 128); fija(dashGlow); }
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(dashGlow, px - rad, py - rad, rad * 2, rad * 2);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }
  function drawCinemaGrade(G) {
    if (ropt.grade === false || qScale < 0.62 || G.room) return;
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(gradeLayer(G.missionId), 0, 0);
    ctx.restore();
  }
  /** Sumergida: velo verde azulado, rayos de luz que bajan desde la superficie y bordes más oscuros. */
  function drawUnderwaterScreen(G, T, M) {
    const P = G.P;
    if (!P || !P.water || !P.submerged || G.room || ropt.grade === false) return;
    const z = P.water, sea = !!z.sea;
    const depthU = Math.max(0, P.y - z.y), k = Math.min(1, depthU / 260);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!(sea && enLosetas && (z.breach || z.painted))) fillRect(0, 0, cw, ch, '#0b5d78', (sea ? 0.05 : 0.1) + k * 0.08);
    if (qScale >= 0.7) {
      // Rayos: franjas inclinadas desde la superficie (que se ve en pantalla en M.f) que se mecen despacio.
      const surfY = Math.max(-ch * 0.2, Math.min(ch, z.y * M.d + M.f));
      const calm = !!ropt.calm || !!(REDUCED && REDUCED.matches);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        const sway = calm ? 0 : Math.sin(T * (0.35 + i * 0.11) + i * 1.7) * cw * 0.05;
        const x0 = cw * (0.14 + i * 0.24) + sway, w0 = cw * (0.05 + (i % 2) * 0.03), len = ch * (0.55 + (i % 3) * 0.12);
        const gr = ctx.createLinearGradient(0, surfY, 0, surfY + len);
        gr.addColorStop(0, 'rgba(190,250,255,' + (0.11 - k * 0.06) + ')'); gr.addColorStop(1, 'rgba(190,250,255,0)');
        ctx.fillStyle = gr; ctx.beginPath();
        ctx.moveTo(x0, surfY); ctx.lineTo(x0 + w0, surfY); ctx.lineTo(x0 + w0 * 2.6 + len * 0.18, surfY + len); ctx.lineTo(x0 + w0 * 0.4 + len * 0.18, surfY + len);
        ctx.closePath(); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.restore();
  }
  /** Apertura de nivel: fundido desde negro y barras de cine que se retiran (1,9 s). */
  function drawLevelIntro(G) {
    if (ropt.cine === false) return;
    const t = G.run && G.state === 'playing' ? G.run.t : 99;
    if (t >= 1.9) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (t < 0.45) fillRect(0, 0, cw, ch, '#03060b', 1 - t / 0.45);
    const p = Math.max(0, Math.min(1, (t - 0.55) / 1.35)), e = 1 - (1 - p) * (1 - p) * (1 - p);
    const bar = Math.max(24, ch * 0.1) * (1 - e);
    if (bar > 0.5) { fillRect(0, 0, cw, bar, '#03060b', 0.95); fillRect(0, ch - bar, cw, bar, '#03060b', 0.95); }
  }
  /** Estirar y aplastar a Sofía (solo en el suelo: en el aire deformaría la marca de aterrizaje que se dibuja con ella). */
  function drawPlayerSquash(G, T) {
    drawJumpTrail(G, T);   // V115: sombras azuladas tras Sofía
    const P = G.P, calm = !!(REDUCED && REDUCED.matches);
    let sx = 1, sy = 1;
    if (!calm && !P.water && !P.dead && !P.zip && !P.rope) {
      if (P.ground && P.landT > 0) {   // V65: el aplastamiento escala con la velocidad real del impacto
        const k = Math.min(1, P.landT / 0.24) * (0.45 + 0.55 * (P.squashK || 0.6));
        sx = 1 + 0.14 * k; sy = 1 - 0.12 * k;
      }
      else if (P.stretchT > 0 && !P.ground) { const k = Math.min(1, P.stretchT / 0.14); sx = 1 - 0.06 * k; sy = 1 + 0.09 * k; }
      else if (P.ground && P.dashT > 0) { sx = 1.07; sy = 0.95; }
    }
    if (sx === 1 && sy === 1) { drawPlayer(G, T); return; }
    const foot = P.y + P.h / 2;
    ctx.save(); ctx.translate(P.x, foot); ctx.scale(sx, sy); ctx.translate(-P.x, -foot);
    try { drawPlayer(G, T); } finally { ctx.restore(); }
  }

  function drawCinematic(G, T) {
    if (G.state !== 'victory') return;
    const p = Math.max(0, Math.min(1, G.timers.victory / 2.4));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // V63: las barras entran con suavidad, una luz cálida acompaña la salida y al final la imagen se funde a negro.
    const bin = 1 - Math.pow(1 - Math.min(1, p / 0.16), 3), bh = Math.max(28, ch * 0.11) * bin;
    if (qScale >= 0.7) {
      const glowA = Math.sin(Math.min(1, p / 0.8) * Math.PI) * 0.22, gl = ctx.createRadialGradient(cw / 2, ch * 0.55, 0, cw / 2, ch * 0.55, Math.max(cw, ch) * 0.6);
      gl.addColorStop(0, 'rgba(255,214,140,' + glowA + ')'); gl.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = gl; ctx.fillRect(0, 0, cw, ch);
    }
    if (p > 0.82) fillRect(0, 0, cw, ch, '#03060b', Math.min(1, (p - 0.82) / 0.18) * 0.85);
    fillRect(0, 0, cw, bh, '#050a10', 0.94);
    fillRect(0, ch - bh, cw, bh, '#050a10', 0.94);
    const phrases = G.world.portal ? ['¡VENGAN, GATAS!', 'EL PORTAL SE ABRE…', 'LAS CASCADAS QUEDAN ATRÁS'] :
      G.missionId === 'submarino' ? ['¡A LA ESCOTILLA!', 'LA CÁMARA SE SELLA…', 'RUMBO A LA SUPERFICIE'] :
      G.missionId === 'espacial' ? ['¡TODAS AL MÓDULO!', 'DESPEGUE LUNAR…', 'REGRESO DE LA ÓRBITA'] :
      ['¡LUNA, MORITA, SUBAN!', 'EL MOTOR ARRANCA…', 'RUTA 6 · A CASA'];
    text(phrases[p < .38 ? 0 : p < .72 ? 1 : 2], cw / 2, ch * 0.14, Math.max(12, Math.min(22, cw * 0.035)), '#ffe9a8');
  }

  // Atlas RGBA original; un destello por evento, nunca un sprite por cada partícula.
  const RELEASE_FX_SHEET = 'assets/fx/release_fx_rgba.png';
  const RELEASE_FX_ROWS = {"impact":[0,62],"damage":[1,58],"collect":[2,52],"dash":[3,66],"dust":[4,52],"boss":[5,86]};
  const RELEASE_FX_COLOR = {
    0xff6b69:'damage',0xff755c:'boss',0xfff3c4:'impact',0xff9a5a:'impact',0xffd35a:'impact',
    0xff7a5a:'impact',0xffb07a:'impact',0xffa25a:'impact',0xffe27a:'collect',0xd9ff65:'collect',
    0xc9ff72:'collect',0x69d7d2:'dash',0x4ce7ee:'dash',0xbfe6ff:'dash',0xcfe8ff:'dash',
    0xc9774f:'dust',0xc89a62:'dust',0xcfd8dc:'dust',0xc0704a:'dust',0xffd38a:'dust'
  };
  // V58.7.3: HD atlases; fixed pivot, no per-frame resize, and original FX fallback.
  const HD_FX = {"impact":["assets/fx/combat_hd.png",0,40,76,120,120],"heavy":["assets/fx/combat_hd.png",1,48,98,120,120],"explosion":["assets/fx/combat_hd.png",2,75,130,120,120],"slash":["assets/fx/combat_hd.png",3,37,100,120,120],"dust":["assets/fx/combat_hd.png",4,65,100,120,187],"shockwave":["assets/fx/combat_hd.png",5,55,130,120,120],"splash_small":["assets/fx/water_energy_hd.png",0,75,78,120,181],"splash_large":["assets/fx/water_energy_hd.png",1,90,112,120,190],"bubbles":["assets/fx/water_energy_hd.png",2,90,64,120,120],"propulsion":["assets/fx/water_energy_hd.png",3,55,100,120,120],"charge":["assets/fx/water_energy_hd.png",4,65,90,120,120],"energy_burst":["assets/fx/water_energy_hd.png",5,65,128,120,120]};
  function drawHdFx(clip, x, y, progress, size, face = 1, opacity = 1, height = 1) {
    const m = HD_FX[clip];
    if (!m || !Number.isFinite(progress)) return false;
    const im = image(m[0]); if (!ready(im)) return false;
    const t = Math.max(0, Math.min(0.999999, progress));
    const k = Math.floor(t * 6), sc = (size || m[3]) / 240;
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
    ctx.translate(x, y); ctx.scale(face < 0 ? -1 : 1, height);
    ctx.drawImage(im, k * 240, m[1] * 240, 240, 240, -m[4] * sc, -m[5] * sc, 240 * sc, 240 * sc);
    ctx.restore(); return true;
  }
  const HD_WATER = { splashS:['splash_small',58], splashM:['splash_large',82], splashL:['splash_large',112], ripple:['splash_small',74], bubble:['bubbles',21], bubbles:['bubbles',55], column:['splash_large',88], whirl:['propulsion',82] };
  const HD_EVENT = { impact:'impact', damage:'heavy', collect:'charge', dash:'propulsion', dust:'dust', boss:'explosion' };
  function drawReleaseFx(G, V) {
    const im = image(RELEASE_FX_SHEET);
    let count = 0;
    for (const f of G.fx) {
      const cue = f.cue, kind = RELEASE_FX_COLOR[f.color];
      if (!cue || !kind || count >= 24) continue;
      const age = Math.max(0, cue.life - f.life);
      if (age >= 0.24 || cue.x < V.x1-50 || cue.x > V.x2+50 || cue.y < V.y1-50 || cue.y > V.y2+50) continue;
      const [row, size] = RELEASE_FX_ROWS[kind], frame = Math.min(5, Math.floor(age / 0.04));
      const clip = HD_EVENT[kind];
      if (!drawHdFx(clip, cue.x, cue.y, age / 0.24, size * 1.3, kind === 'dash' ? (G.P.face || 1) : 1, 1 - Math.pow(age / 0.24, 3) * 0.8) && ready(im))
        ctx.drawImage(im, frame*96,row*96,96,96,cue.x-size/2,cue.y-size/2,size,size);
      count++;
    }
  }
  function drawParticles(G, V) {
    drawReleaseFx(G, V);
    for (const f of G.fx) {
      if (f.x < V.x1 || f.x > V.x2 || f.y < V.y1 || f.y > V.y2) continue;
      circle(f.x, f.y, 2.5, hex(f.color), Math.max(0, Math.min(1, f.life / f.max)));
    }
  }

  function drawDebug(G) {
    const P = G.P, U = NS.util, C = NS.CONFIG;
    for (const s of G.world.solids) { if (s.broken || s.open) continue; ctx.strokeStyle = '#ff3b3b'; ctx.lineWidth = 1; ctx.strokeRect(s.x1, s.y1, s.x2 - s.x1, s.y2 - s.y1); }
    for (const p of G.world.platforms) line(p.x1, p.y, p.x2, p.y, p.drop ? '#ff44ed' : '#45ff9a', 0.9, 1.5);
    const hb = U.bodyRect(P, C.player.hurtScaleX, C.player.hurtScaleY, P.h * (1 - C.player.hurtScaleY) * 0.5);
    ctx.strokeStyle = '#ffe14a'; ctx.strokeRect(hb.x1, hb.y1, hb.x2 - hb.x1, hb.y2 - hb.y1);
    ctx.strokeStyle = '#4ce7ee'; ctx.strokeRect(P.x - P.w / 2, P.y - P.h / 2, P.w, P.h);
    for (const f of G.world.foes) { if (f.dead) continue; const b = NS.Enemies.box(f); ctx.strokeStyle = '#ff9a5a'; ctx.strokeRect(b.x1, b.y1, b.x2 - b.x1, b.y2 - b.y1); }
  }

  /** Dibuja un fotograma. T = tiempo de animación (s). */
  // V58.8.21: material identity, collection readability and depth. Pure render; no collision changes.
  const WORLD_FINISH = {
    escuela: ['#ffe7ad','#233b4c','#ffdf9e'], guadalajara: ['#ffd38d','#4f3032','#ffd38d'],
    submarino: ['#75e4e1','#123d52','#8cecff'], espacial: ['#c6cbff','#252946','#d6c5ff'],
    parafalls: ['#aef7c9','#16494c','#c8ffed']
  };
  /* V102 · Vida protagonista por nivel (orden de Viridiana: cambios REALES y VISIBLES en cada nivel).
     Un prop grande, animado y con identidad del lugar, anclado a las superficies anchas de la ruta
     (detrás de plataformas/enemigos/Sofía, nunca sobre controles ni HUD). Se dibuja en el camino de
     producción de draw(); si este llamado se pierde, la suite v102 y la QA lo cazan (lección V46). */
  const VIDA102 = {
    anclaje: 'superficie', dibujo: 'produccion',
    props: {
      escuela: 'bandera', escuela_vecina: 'canasta', escuela_ruinas: 'lampara',
      guadalajara: 'fuente', gdl_noche: 'tacos', azoteas: 'palomar', centro_historico: 'campana',
      portales: 'bolero', zapopan: 'veladoras', arcadas: 'reloj_terminal', metro: 'pantalla_l3',
      mercado_tapatio: 'fruta', parque_metropolitano: 'columpio', tlaquepaque: 'torno',
      anden_tren_ligero: 'boletos', barranca_verde: 'mirador', plaza_jacarandas: 'kiosco',
      submarino_isla: 'tortuga', submarino_bosque: 'estatua', submarino_fosa: 'pez_linterna',
      espacial: 'rover', parafalls_1: 'arcoiris', parafalls_2: 'molino_agua', parafalls_3: 'faro_cascada',
      huentitan: 'puente_colgante', metro_l3: 'pantalla_l3'
    }
  };
  function vidaSign(x, y, w, label, bg, fg) {
    fillRR(x - w / 2, y, w, 17, 4, bg, 0.96);
    text(label, x, y + 12.5, 10.5, fg, 'center', 900);
  }
  function vidaAwning(x, y, w, c1, c2) {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? c1 : c2; ctx.globalAlpha = 0.97;
      ctx.beginPath();
      ctx.moveTo(x - w / 2 + w * i / 8, y); ctx.lineTo(x - w / 2 + w * (i + 1) / 8, y);
      ctx.lineTo(x - w / 2 + w * (i + 1) / 8 + 5, y + 13); ctx.lineTo(x - w / 2 + w * i / 8 + 5, y + 13);
      ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function vidaSteam(x, y, T, seed) {
    for (let i = 0; i < 4; i++) {
      const p = ((T * 0.35 + i * 0.27 + seed) % 1);
      circle(x + Math.sin((p * 5 + i) * 2.1) * 7, y - p * 44, 4 + p * 8, '#ffffff', 0.30 * (1 - p));
    }
  }
  function drawVidaProp(kind, x, y, T, seed, calm) {
    const t = calm ? 0 : T;
    ctx.fillStyle = 'rgba(8,10,18,0.34)';
    ctx.beginPath(); ctx.ellipse(x, y + 3, 62, 8, 0, 0, Math.PI * 2); ctx.fill();
    if (kind === 'bandera') {
      line(x, y, x, y - 148, '#d8dee8', 1, 4); circle(x, y - 150, 5, '#e8b64c');
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = ['#1d7a4a', '#f4f1e6', '#c0392b'][i];
        ctx.beginPath(); ctx.moveTo(x + 2 + i * 24, y - 146);
        for (let k = 0; k <= 4; k++) ctx.lineTo(x + 2 + i * 24 + k * 6, y - 146 + Math.sin(t * 5 + k * 1.3 + i) * 3.5);
        for (let k = 4; k >= 0; k--) ctx.lineTo(x + 2 + i * 24 + k * 6, y - 104 + Math.sin(t * 5 + k * 1.3 + i) * 3.5);
        ctx.closePath(); ctx.fill();
      }
      circle(x + 38, y - 125 + Math.sin(t * 5 + 2) * 3, 7, '#8a6a3a');
      vidaSign(x, y - 34, 92, 'MIGUEL HIDALGO', '#173a5e', '#ffe9a8');
    } else if (kind === 'canasta') {
      line(x - 34, y, x - 34, y - 118, '#5a4632', 1, 6);
      fillRR(x - 34, y - 140, 62, 42, 3, '#f2ede0', 0.98);
      fillRR(x - 16, y - 126, 26, 24, 2, '#c0392b', 0.9);
      ring(x + 16, y - 100, 15, 4.5, '#e8722a', 1, 3.5);
      line(x + 3, y - 98, x + 8, y - 76, '#ffffff', 0.75, 1.6); line(x + 29, y - 98, x + 24, y - 76, '#ffffff', 0.75, 1.6);
      const by = y - 16 - Math.abs(Math.sin(t * 3.4 + seed)) * 52;
      circle(x + 52, by, 13, '#e8722a'); line(x + 40, by, x + 64, by, '#7a3a16', 0.9, 2); line(x + 52, by - 13, x + 52, by + 13, '#7a3a16', 0.9, 2);
    } else if (kind === 'lampara') {
      line(x - 46, y, x - 46, y - 128, '#2c3444', 1, 6);
      const ax = x - 46 + Math.sin(t * 1.8 + seed) * 16;
      line(x - 46, y - 128, ax, y - 92, '#2c3444', 1, 3);
      const g = ctx.createRadialGradient(ax, y - 82, 4, ax, y - 82, 74);
      g.addColorStop(0, 'rgba(255,205,120,0.55)'); g.addColorStop(1, 'rgba(255,205,120,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ax, y - 82, 74, 0, Math.PI * 2); ctx.fill();
      fillRR(ax - 13, y - 96, 26, 20, 5, '#ffd98a', 1); fillRR(ax - 16, y - 100, 32, 6, 3, '#2c3444', 1);
      for (let i = 0; i < 3; i++) { const p = ((t * 0.5 + i / 3) % 1); ring(x + 34, y - 2, 6 + p * 30, 2 + p * 6, '#9fd4ff', 0.55 * (1 - p), 2); }
      line(x + 34, y - 66, x + 34, y - 8 - ((t * 90) % 14), '#bfe4ff', 0.8, 2.4);
    } else if (kind === 'kiosco') {
      // Kiosco de plaza con musicos: silueta distinta del dosel morado que ya trae la lamina
      // (la jacaranda sola se fundia con el fondo, verificado en captura).
      fillRR(x - 64, y - 34, 128, 34, 5, '#7a5a40', 1);
      fillRR(x - 70, y - 42, 140, 10, 4, '#9a7a54', 1);
      for (const dx of [-56, -19, 19, 56]) line(x + dx, y - 42, x + dx, y - 104, '#3a4454', 1, 5);
      ctx.fillStyle = '#274b63'; ctx.beginPath();
      ctx.moveTo(x - 78, y - 104); ctx.lineTo(x, y - 152); ctx.lineTo(x + 78, y - 104); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c9962e'; ctx.beginPath();
      ctx.moveTo(x - 78, y - 104); ctx.lineTo(x + 78, y - 104); ctx.lineTo(x + 66, y - 94); ctx.lineTo(x - 66, y - 94); ctx.closePath(); ctx.fill();
      circle(x, y - 156, 6, '#e8b64c');
      for (let i = 0; i < 3; i++) {
        const mx = x - 34 + i * 34, bob = Math.sin(t * 4.4 + i * 2.1) * 3;
        circle(mx, y - 76 + bob, 8, '#e8b88a');
        fillRR(mx - 9, y - 68 + bob, 18, 26, 5, ['#c0392b', '#f6efe0', '#1d7a4a'][i], 1);
        if (i === 1) { circle(mx + 14, y - 58 + bob, 11, '#c9962e'); circle(mx + 14, y - 58 + bob, 5, '#8a6420'); }
        else line(mx + 8, y - 62 + bob, mx + 24, y - 78 + bob, '#e8b64c', 1, 4);
      }
      for (let i = 0; i < 10; i++) {
        const p = ((t * 0.16 + i * 0.1 + seed) % 1);
        ctx.save(); ctx.translate(x - 70 + ((i * 41) % 140) + Math.sin(t * 2 + i) * 6, y - 130 + p * 122);
        ctx.rotate(t * 3 + i); ctx.fillStyle = '#c4aef7'; ctx.globalAlpha = 0.9; ctx.fillRect(-4, -2, 8, 4); ctx.restore();
      }
      vidaSign(x, y - 24, 104, 'PLAZA · KIOSCO', '#173a5e', '#ffe9a8');
    } else if (kind === 'fuente') {
      {
        ctx.fillStyle = '#8a7a63'; ctx.beginPath(); ctx.ellipse(x, y - 18, 66, 17, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#57b8d8'; ctx.beginPath(); ctx.ellipse(x, y - 23, 58, 13, 0, 0, Math.PI * 2); ctx.fill();
        fillRR(x - 9, y - 78, 18, 58, 5, '#9a8a70', 1);
        ctx.fillStyle = '#8a7a63'; ctx.beginPath(); ctx.ellipse(x, y - 80, 34, 10, 0, 0, Math.PI * 2); ctx.fill();
        for (let i = -2; i <= 2; i++) {
          ctx.strokeStyle = 'rgba(170,230,255,0.9)'; ctx.lineWidth = 3; ctx.beginPath();
          ctx.moveTo(x, y - 104);
          ctx.quadraticCurveTo(x + i * 20, y - 124 + Math.sin(t * 7 + i) * 3, x + i * 27, y - 82);
          ctx.stroke();
        }
        for (let i = 0; i < 3; i++) {
          const px = x - 44 + i * 42 + Math.sin(t * 1.4 + i * 2) * 5, py = y - 34 + (i % 2) * 8;
          ctx.fillStyle = '#cfd6e2'; ctx.beginPath(); ctx.ellipse(px, py, 10, 7, 0, 0, Math.PI * 2); ctx.fill();
          circle(px + 9, py - 6, 4.5, '#aeb8c8'); line(px - 9, py - 2, px - 17, py - 7, '#8a94a8', 1, 3);
        }
      }
    } else if (kind === 'tacos' || kind === 'fruta' || kind === 'torno' || kind === 'bolero') {
      const label = kind === 'tacos' ? 'TACOS' : kind === 'fruta' ? 'FRUTA' : kind === 'torno' ? 'ARTESANÍAS' : 'BOLERO';
      const c1 = kind === 'tacos' ? '#c0392b' : kind === 'fruta' ? '#e8722a' : kind === 'torno' ? '#7a4a9e' : '#1d7a6a';
      line(x - 58, y, x - 58, y - 96, '#5a4632', 1, 5); line(x + 58, y, x + 58, y - 96, '#5a4632', 1, 5);
      vidaAwning(x, y - 118, 140, c1, '#f6efe0');
      vidaSign(x, y - 96, 104, label, '#241a12', '#ffd98a');
      fillRR(x - 62, y - 46, 124, 46, 4, kind === 'bolero' ? '#6a4a2e' : '#8a5a34', 1);
      fillRR(x - 62, y - 52, 124, 8, 3, '#d8c8a8', 1);
      // V111 frente de puesto vivo (antes caja cafe plana como el Mercado pre-V110, en Colonias lum 66,9):
      // paneles de madera, menu con precios como formas, papel picado bajo el toldo y bancos al frente.
      for (let i = 0; i < 5; i++) { fillRR(x - 56 + i * 24, y - 42, 19, 34, 3, i % 2 ? '#7a4e2e' : '#96683e', 0.9); }
      fillRR(x - 56, y - 42, 112, 3, 1, '#c89a68', 0.8);
      fillRR(x + 34, y - 88, 26, 30, 3, '#f2e6d0', 1);   // menu del puesto (formas, sin texto inventado)
      for (let i = 0; i < 4; i++) fillRR(x + 38, y - 82 + i * 6, 12 + (i % 2) * 5, 2.6, 1, i % 2 ? '#c0392b' : '#5a4632', 0.85);
      for (let i = 0; i < 7; i++) { const px2 = x - 54 + i * 18;   // papel picado bajo el toldo
        ctx.fillStyle = ['#e86a92', '#f2c14e', '#6d9a8a', '#e84c3d'][i % 4]; ctx.globalAlpha = 0.92;
        ctx.beginPath(); ctx.moveTo(px2, y - 108); ctx.lineTo(px2 + 13, y - 108); ctx.lineTo(px2 + 13, y - 96);
        ctx.lineTo(px2 + 6.5, y - 101); ctx.lineTo(px2, y - 96); ctx.closePath(); ctx.fill(); }
      ctx.globalAlpha = 1;
      for (const dx of [-38, 0, 38]) {   // bancos de plastico al frente
        fillRR(x + dx - 11, y - 14, 22, 6, 3, kind === 'tacos' ? '#c0392b' : '#2a7ab8', 1);
        line(x + dx - 8, y - 8, x + dx - 10, y, '#3a3f4a', 1, 3); line(x + dx + 8, y - 8, x + dx + 10, y, '#3a3f4a', 1, 3);
      }
      if (kind === 'tacos') {
        circle(x - 30, y - 60, 17, '#3a3f4a'); circle(x - 30, y - 63, 13, '#b85a34');
        vidaSteam(x - 30, y - 72, t, seed); vidaSteam(x + 26, y - 70, t, seed + 0.4);
        circle(x + 26, y - 58, 14, '#c8ccd4'); circle(x + 26, y - 61, 10, '#e8a04c');
        const tw = 0.75 + 0.25 * Math.sin(t * 6 + seed);
        circle(x, y - 84, 16, '#ffd98a', 0.35 * tw); circle(x, y - 84, 5, '#ffe9b0', tw);
      } else if (kind === 'fruta') {
        const cols = ['#e84c3d', '#f39c2c', '#f7d154', '#7ac74f', '#e86aa8'];
        for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++)
          circle(x - 34 + (i - r / 2) * 17, y - 58 - (3 - r) * 13, 8.5, cols[(i + r) % 5]);
        for (let i = 0; i < 5; i++) circle(x + 30 + (i % 3) * 15, y - 58 - Math.floor(i / 3) * 13, 8, cols[(i + 2) % 5]);
      } else if (kind === 'torno') {
        const spin = Math.sin(t * 9 + seed) * 3;
        ctx.fillStyle = '#b85a34'; ctx.beginPath();
        ctx.moveTo(x - 16 + spin * 0.3, y - 52); ctx.quadraticCurveTo(x - 24, y - 78, x - 9, y - 88);
        ctx.lineTo(x + 9, y - 88); ctx.quadraticCurveTo(x + 24, y - 78, x + 16 - spin * 0.3, y - 52); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#f2d8b0'; ctx.fillRect(x - 13, y - 74 + spin * 0.4, 26, 5); ctx.fillRect(x - 10, y - 62 - spin * 0.4, 20, 4);
        ring(x, y - 50, 30, 6, '#5a4632', 1, 4);
        circle(x + 42, y - 62, 11, '#2a7ab8'); circle(x - 44, y - 60, 9, '#e8b64c');
      } else {
        fillRR(x - 14, y - 92, 34, 44, 6, '#7a3a2e', 1);
        fillRR(x - 20, y - 52, 48, 10, 4, '#5a2c22', 1);
        ctx.fillStyle = '#2c2c34'; ctx.beginPath(); ctx.ellipse(x + 34, y - 56, 17, 7, 0, 0, Math.PI * 2); ctx.fill();
        circle(x + 34, y - 62, 4, '#ffd98a', 0.6 + 0.4 * Math.sin(t * 8));
      }
    } else if (kind === 'palomar') {
      line(x - 40, y, x - 40, y - 70, '#6a5138', 1, 6); line(x + 40, y, x + 40, y - 70, '#6a5138', 1, 6);
      fillRR(x - 58, y - 128, 116, 62, 5, '#c8a878', 1);
      ctx.fillStyle = '#a8542e'; ctx.beginPath(); ctx.moveTo(x - 66, y - 128); ctx.lineTo(x, y - 156); ctx.lineTo(x + 66, y - 128); ctx.closePath(); ctx.fill();
      for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) {
        fillRR(x - 48 + i * 27, y - 120 + r * 19, 18, 14, 6, '#4a3626', 1);
        if ((i + r) % 2 === 0) { circle(x - 39 + i * 27, y - 112 + r * 19, 5.5, '#e8ecf2'); circle(x - 34 + i * 27, y - 116 + r * 19, 3.4, '#b8c0cc'); }
      }
      for (let i = 0; i < 3; i++) {
        const a = t * 0.9 + i * 2.1, px = x + Math.cos(a) * 86, py = y - 138 + Math.sin(a) * 20;
        const flap = Math.sin(t * 14 + i * 3) * 6;
        ctx.fillStyle = '#dfe6f0'; ctx.beginPath(); ctx.ellipse(px, py, 11, 6, 0, 0, Math.PI * 2); ctx.fill();
        line(px - 2, py - 3, px - 13, py - 12 - flap, '#b8c4d4', 1, 4); line(px + 2, py - 3, px + 13, py - 12 + flap, '#b8c4d4', 1, 4);
      }
    } else if (kind === 'campana' || kind === 'veladoras') {
      if (kind === 'campana') {
        // V109 · Espadaña de cantera rosa con campana de bronce (antes trapecio amarillo gigante
        // repetido en cada superficie: leía como señal de obra, no como la Catedral).
        fillRR(x - 46, y - 122, 16, 122, 4, '#b07a52', 1); fillRR(x + 30, y - 122, 16, 122, 4, '#b07a52', 1);
        fillRR(x - 46, y - 122, 5, 122, 2, '#d9a878', 0.9); fillRR(x + 30, y - 122, 5, 122, 2, '#d9a878', 0.9);
        ctx.fillStyle = '#a06844'; ctx.beginPath();           // arco de medio punto entre pilares
        ctx.moveTo(x - 30, y - 78); ctx.lineTo(x - 30, y - 104); ctx.arc(x, y - 104, 30, Math.PI, 0);
        ctx.lineTo(x + 30, y - 78); ctx.lineTo(x + 20, y - 78); ctx.lineTo(x + 20, y - 100);
        ctx.arc(x, y - 100, 20, 0, Math.PI, true); ctx.lineTo(x - 20, y - 78); ctx.closePath(); ctx.fill();
        fillRR(x - 52, y - 136, 104, 15, 5, '#c08a5c', 1);    // cornisa
        fillRR(x - 52, y - 136, 104, 4, 2, '#e8c48f', 0.95);
        line(x, y - 152, x, y - 136, '#8a6420', 1, 3.4);      // cruz
        line(x - 7, y - 147, x + 7, y - 147, '#8a6420', 1, 3);
        ctx.save(); ctx.translate(x, y - 118); ctx.rotate(Math.sin(t * 2.6 + seed) * 0.30);
        const bg2 = ctx.createLinearGradient(-24, 0, 24, 0);  // bronce con luz de hora dorada
        bg2.addColorStop(0, '#8a6420'); bg2.addColorStop(0.38, '#e8b64c'); bg2.addColorStop(0.62, '#c9962e'); bg2.addColorStop(1, '#7a5518');
        ctx.fillStyle = bg2; ctx.beginPath();
        ctx.moveTo(-10, 0); ctx.quadraticCurveTo(-20, 24, -24, 42); ctx.lineTo(24, 42);
        ctx.quadraticCurveTo(20, 24, 10, 0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#6e4c14'; ctx.fillRect(-24, 39, 48, 6);
        ctx.fillStyle = 'rgba(255,240,200,0.55)'; ctx.fillRect(-13, 6, 5, 30);
        circle(0, 52, 6, '#5e4212'); ctx.restore();
        for (let i = 0; i < 3; i++) {                          // palomas de la plaza en la cornisa
          const px2 = x - 36 + i * 34 + Math.sin(t * 3 + i * 2.2) * 2, py2 = y - 140 + (i % 2) * 2;
          ctx.fillStyle = '#cfd6e2'; ctx.beginPath(); ctx.ellipse(px2, py2, 8, 5.5, 0, 0, Math.PI * 2); ctx.fill();
          circle(px2 + 7, py2 - 4, 3.6, '#aeb8c8');
        }
        vidaSign(x, y - 28, 84, 'CATEDRAL', '#4a3620', '#ffe9a8');
      } else {
        fillRR(x - 56, y - 58, 112, 58, 5, '#5e4632', 1);
        fillRR(x - 56, y - 92, 112, 10, 4, '#7a5a40', 1);
        for (let i = 0; i < 7; i++) {
          const cx = x - 45 + i * 15, ch = 20 + (i % 3) * 9;
          fillRR(cx - 5, y - 58 - ch, 10, ch, 2, ['#f2e6d0', '#e86a5a', '#f2c14e'][i % 3], 1);
          const fl = Math.sin(t * 11 + i * 2.4) * 2;
          circle(cx + fl * 0.4, y - 64 - ch, 7, '#ffb84c', 0.35);
          ctx.fillStyle = '#ffd98a'; ctx.beginPath();
          ctx.moveTo(cx - 3.4, y - 58 - ch); ctx.quadraticCurveTo(cx + fl, y - 72 - ch, cx + 3.4, y - 58 - ch); ctx.closePath(); ctx.fill();
        }
        vidaSign(x, y - 30, 96, 'ZAPOPAN', '#3a2a4a', '#ffe9a8');
      }
    } else if (kind === 'reloj_terminal' || kind === 'boletos' || kind === 'pantalla_l3') {
      if (kind === 'pantalla_l3') {
        line(x - 44, y, x - 44, y - 62, '#3a4454', 1, 6); line(x + 44, y, x + 44, y - 62, '#3a4454', 1, 6);
        fillRR(x - 72, y - 138, 144, 80, 8, '#101c2c', 1);
        fillRR(x - 66, y - 132, 132, 68, 6, '#173a4a', 1);
        vidaSign(x, y - 152, 110, 'LÍNEA 3', '#0d7a4a', '#ffffff');
        line(x - 56, y - 98, x + 56, y - 98, '#2ecc71', 1, 5);
        for (let i = 0; i < 6; i++) { circle(x - 56 + i * 22.4, y - 98, 5, '#ffffff'); circle(x - 56 + i * 22.4, y - 98, 2.6, '#0d7a4a'); }
        const tx = x - 56 + ((t * 26 + seed * 40) % 112);
        fillRR(tx - 13, y - 122, 26, 15, 4, '#f2c14e', 1); fillRR(tx - 9, y - 119, 18, 6, 2, '#274b63', 1);
        text('ZAPOPAN → TLAQUEPAQUE', x, y - 74, 9.5, '#bfe8ff', 'center', 800);
      } else if (kind === 'reloj_terminal') {
        fillRR(x - 26, y - 146, 52, 146, 6, '#a8886a', 1);
        ctx.fillStyle = '#8a6a4e'; ctx.beginPath(); ctx.moveTo(x - 34, y - 146); ctx.lineTo(x, y - 172); ctx.lineTo(x + 34, y - 146); ctx.closePath(); ctx.fill();
        circle(x, y - 118, 21, '#f6efe0'); ring(x, y - 118, 21, 21, '#4a3626', 1, 3.5);
        line(x, y - 118, x + Math.cos(t * 0.9 - 1.57) * 12, y - 118 + Math.sin(t * 0.9 - 1.57) * 12, '#2c2c34', 1, 3.4);
        line(x, y - 118, x + Math.cos(t * 5.4 - 1.57) * 17, y - 118 + Math.sin(t * 5.4 - 1.57) * 17, '#c0392b', 1, 2.2);
        vidaSign(x, y - 74, 104, 'TERMINAL', '#173a5e', '#ffe9a8');
        fillRR(x - 15, y - 48, 30, 48, 8, '#3a2c20', 1);
      } else {
        fillRR(x - 40, y - 118, 80, 118, 8, '#0d7a4a', 1);
        fillRR(x - 31, y - 108, 62, 42, 5, '#bfe8ff', 1);
        text('TREN', x, y - 90, 15, '#0d4a2e', 'center', 900);
        text('LIGERO', x, y - 72, 13, '#0d4a2e', 'center', 900);
        fillRR(x - 24, y - 58, 48, 12, 4, Math.sin(t * 4 + seed) > 0 ? '#f2c14e' : '#c9962e', 1);
        circle(x + 26, y - 34, 7, '#f6efe0'); fillRR(x - 26, y - 38, 34, 7, 3, '#173a2a', 1);
        vidaSign(x, y - 138, 104, 'BOLETOS', '#0d4a2e', '#ffffff');
      }
    } else if (kind === 'columpio' || kind === 'mirador' || kind === 'puente_colgante') {
      if (kind === 'columpio') {
        line(x - 58, y, x - 50, y - 92, '#4a5a34', 1, 11);
        for (const [cx, cy, r] of [[-58, -112, 36], [-24, -128, 32], [-84, -92, 26]]) circle(x + cx, y + cy, r, '#3f7a44', 0.96);
        line(x - 52, y - 104, x + 58, y - 116, '#4a5a34', 1, 7);
        const sa = Math.sin(t * 2.4 + seed) * 0.42, sx2 = x + 34 + Math.sin(sa) * 62, sy2 = y - 112 + Math.cos(sa) * 62;
        line(x + 20, y - 113, sx2 - 12, sy2, '#d8c8a8', 1, 2.4); line(x + 48, y - 115, sx2 + 12, sy2, '#d8c8a8', 1, 2.4);
        fillRR(sx2 - 17, sy2, 34, 7, 3, '#a8542e', 1);
      } else if (kind === 'mirador') {
        for (const dx of [-30, 0, 30]) line(x + dx, y, x + dx * 0.4, y - 52, '#5a4632', 1, 5);
        ctx.save(); ctx.translate(x, y - 62); ctx.rotate(-0.32 + Math.sin(t * 0.8 + seed) * 0.1);
        fillRR(-8, -11, 76, 22, 10, '#c9962e', 1); fillRR(56, -13, 16, 26, 6, '#8a6420', 1);
        circle(70, 0, 8, '#bfe8ff'); ctx.restore();
        const ex = x - 70 + ((t * 34 + seed * 90) % 150), ey = y - 138 + Math.sin(t * 2 + seed) * 8;
        const flap = Math.sin(t * 6) * 7;
        ctx.fillStyle = '#4a3626'; ctx.beginPath(); ctx.ellipse(ex, ey, 15, 6, 0, 0, Math.PI * 2); ctx.fill();
        line(ex - 4, ey - 2, ex - 30, ey - 14 - flap, '#4a3626', 1, 6); line(ex + 4, ey - 2, ex + 30, ey - 14 + flap, '#4a3626', 1, 6);
        circle(ex + 16, ey - 3, 4.5, '#f6efe0');
        vidaSign(x, y - 30, 92, 'MIRADOR', '#2e4a2e', '#eaffea');
      } else {
        const sag = 26 + Math.sin(t * 1.6 + seed) * 3;
        for (const dx of [-84, 84]) line(x + dx, y, x + dx, y - 96, '#5a4632', 1, 7);
        for (const dy of [0, 30]) {
          ctx.strokeStyle = dy ? '#8a6a44' : '#d8c8a8'; ctx.lineWidth = dy ? 5 : 2.6; ctx.beginPath();
          ctx.moveTo(x - 84, y - 92 + dy);
          ctx.quadraticCurveTo(x, y - 92 + dy + sag * 2, x + 84, y - 92 + dy); ctx.stroke();
        }
        for (let i = 0; i <= 8; i++) {
          const p = i / 8, bx = x - 84 + p * 168, by = y - 92 + Math.sin(p * Math.PI) * sag * 2;
          line(bx, by, bx, by + 30, '#d8c8a8', 0.85, 2);
          if (i < 8) fillRR(bx + 2, by + 28, 17, 5, 2, '#a87848', 1);
        }
        vidaSign(x, y - 24, 118, 'HUENTITÁN', '#2e4a2e', '#eaffea');
      }
    } else if (kind === 'tortuga' || kind === 'estatua' || kind === 'pez_linterna') {
      if (kind === 'tortuga') {
        const tx = x + Math.sin(t * 0.55 + seed) * 34, ty = y - 86 + Math.sin(t * 1.7 + seed) * 7;
        const flap = Math.sin(t * 3.2 + seed) * 12;
        ctx.fillStyle = '#3f8a6a';
        ctx.beginPath(); ctx.ellipse(tx - 30, ty + 12, 22, 8, 0.6 + flap * 0.02, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(tx + 34, ty + 14, 20, 8, -0.5 - flap * 0.02, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#2e6a4e'; ctx.beginPath(); ctx.ellipse(tx, ty, 52, 30, 0, Math.PI, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#57a87e'; ctx.beginPath(); ctx.ellipse(tx, ty + 2, 52, 12, 0, 0, Math.PI); ctx.fill();
        for (const dx of [-30, -8, 14]) ring(tx + dx, ty - 14, 13, 10, '#1e4a36', 0.8, 2.6);
        circle(tx + 58, ty - 4, 11, '#57a87e'); circle(tx + 62, ty - 7, 2.6, '#10241a');
        for (let i = 0; i < 5; i++) { const p = ((t * 0.3 + i * 0.2 + seed) % 1); ring(tx + 66, ty - 16 - p * 52, 3 + p * 5, 3 + p * 5, '#cfeeff', 0.6 * (1 - p), 1.8); }
      } else if (kind === 'estatua') {
        fillRR(x - 30, y - 26, 60, 26, 4, '#4a6a72', 1);
        fillRR(x - 12, y - 104, 24, 80, 8, '#5e8894', 1);
        circle(x, y - 118, 15, '#6e9aa6');
        for (let i = -2; i <= 2; i++) line(x + i * 6, y - 128, x + i * 9, y - 143 + Math.abs(i) * 3, '#c9962e', 1, 3.4);
        line(x + 34, y - 150, x + 34, y - 30, '#c9962e', 1, 5);
        for (const dx of [-11, 0, 11]) line(x + 34 + dx, y - 150, x + 34 + dx, y - 172, '#e8b64c', 1, 3.6);
        line(x + 23, y - 150, x + 45, y - 150, '#e8b64c', 1, 3.6);
        line(x + 10, y - 96, x + 34, y - 84, '#5e8894', 1, 9);
        for (let i = 0; i < 6; i++) { const p = ((t * 0.24 + i * 0.17 + seed) % 1); ring(x - 44 + (i % 3) * 8, y - 20 - p * 120, 3 + p * 5, 3 + p * 5, '#cfeeff', 0.55 * (1 - p), 1.8); }
      } else {
        const fx = x + Math.sin(t * 0.8 + seed) * 22, fy = y - 78 + Math.sin(t * 2 + seed) * 6;
        ctx.fillStyle = '#24304e'; ctx.beginPath();
        ctx.moveTo(fx - 62, fy); ctx.quadraticCurveTo(fx - 20, fy - 34, fx + 34, fy - 22);
        ctx.quadraticCurveTo(fx + 62, fy, fx + 34, fy + 24); ctx.quadraticCurveTo(fx - 20, fy + 34, fx - 62, fy); ctx.fill();
        ctx.fillStyle = '#1a2440'; ctx.beginPath();
        ctx.moveTo(fx - 58, fy); ctx.lineTo(fx - 86, fy - 24 + Math.sin(t * 5) * 6); ctx.lineTo(fx - 82, fy + 22 - Math.sin(t * 5) * 6); ctx.closePath(); ctx.fill();
        circle(fx + 38, fy - 8, 6, '#cfeeff'); circle(fx + 40, fy - 8, 3, '#0a1420');
        ctx.fillStyle = '#e8f4ff';
        for (let i = 0; i < 6; i++) { ctx.beginPath(); const tx2 = fx + 26 + i * 7; ctx.moveTo(tx2, fy + 12); ctx.lineTo(tx2 + 3, fy + 24); ctx.lineTo(tx2 + 6, fy + 12); ctx.fill(); }
        const lx = fx + 30, ly = fy - 62 + Math.sin(t * 3) * 5;
        ctx.strokeStyle = '#8aa8c8'; ctx.lineWidth = 3; ctx.beginPath();
        ctx.moveTo(fx + 6, fy - 26); ctx.quadraticCurveTo(fx + 30, fy - 66, lx, ly); ctx.stroke();
        const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, 58);
        g.addColorStop(0, 'rgba(170,240,255,0.85)'); g.addColorStop(1, 'rgba(170,240,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, ly, 58, 0, Math.PI * 2); ctx.fill();
        circle(lx, ly, 8, '#d8fbff');
      }
    } else if (kind === 'rover') {
      // V111 rover vivo: antes caja blanca plana; paneles con sombra, lamina dorada, luces y brazo.
      fillRR(x - 52, y - 58, 104, 34, 8, '#aeb6c4', 1);
      fillRR(x - 52, y - 58, 104, 10, 6, '#d8dee8', 1);
      for (let i = 0; i < 4; i++) fillRR(x - 46 + i * 26, y - 44, 20, 14, 3, i % 2 ? '#c9962e' : '#8a94a8', 0.95);   // lamina dorada y paneles
      fillRR(x - 40, y - 84, 62, 28, 6, '#dfe6f0', 1);
      fillRR(x - 40, y - 84, 62, 7, 4, '#ffffff', 0.9);
      circle(x + 44, y - 44, 5, '#ffeeb0', 0.7 + 0.3 * Math.sin(t * 5));   // faro
      line(x - 48, y - 30, x - 66, y - 12, '#8a94a8', 1, 5); circle(x - 68, y - 10, 6, '#c9962e');   // brazo robotico
      fillRR(x - 34, y - 79, 20, 14, 3, '#274b63', 1); fillRR(x - 8, y - 79, 20, 14, 3, '#274b63', 1);
      for (const dx of [-38, 0, 38]) {
        circle(x + dx, y - 16, 17, '#3a3f4a'); circle(x + dx, y - 16, 8, '#9aa4b4');
        for (let i = 0; i < 4; i++) { const a = t * 2.4 + i * 1.57; line(x + dx, y - 16, x + dx + Math.cos(a) * 15, y - 16 + Math.sin(a) * 15, '#6a7484', 1, 3); }
      }
      line(x + 34, y - 58, x + 52, y - 104, '#9aa4b4', 1, 5);
      ctx.save(); ctx.translate(x + 56, y - 112); ctx.rotate(-0.6 + Math.sin(t * 1.3 + seed) * 0.35);
      ctx.fillStyle = '#e8ecf2'; ctx.beginPath(); ctx.ellipse(0, 0, 26, 10, 0, 0, Math.PI * 2); ctx.fill();
      line(0, 0, 20, -14, '#9aa4b4', 1, 3); circle(20, -14, 4, '#e84c3d', 0.5 + 0.5 * Math.sin(t * 6));
      ctx.restore();
      vidaSign(x, y - 30, 76, 'LUNA', '#1c2440', '#cfe8ff');
    } else if (kind === 'arcoiris' || kind === 'molino_agua' || kind === 'faro_cascada') {
      if (kind === 'arcoiris') {
        const cols = ['#e84c3d', '#f39c2c', '#f7d154', '#7ac74f', '#4a9ad8', '#9d82e8'];
        // V111 arco de verdad: antes circulos completos opacos (alpha 0,75) tapando el juego; ahora
        // solo el arco superior translucido sobre la superficie, nada cubriendo la ruta ni los controles.
        cols.forEach((c, i) => { ctx.strokeStyle = c; ctx.globalAlpha = 0.55; ctx.lineWidth = 8;
          ctx.beginPath(); ctx.ellipse(x, y - 6, 86 - i * 9, 104 - i * 9, 0, Math.PI, Math.PI * 2); ctx.stroke(); });
        ctx.globalAlpha = 1;
        for (const dx of [-86, 86]) { circle(x + dx, y - 12, 20, '#ffffff', 0.95); circle(x + dx + 16, y - 6, 15, '#ffffff', 0.95); }
        const gx = x - 60 + ((t * 26 + seed * 70) % 130), gy = y - 118 + Math.sin(t * 2.4) * 7;
        const flap = Math.sin(t * 7) * 8;
        ctx.fillStyle = '#f4f8ff'; ctx.beginPath(); ctx.ellipse(gx, gy, 17, 7, 0, 0, Math.PI * 2); ctx.fill();
        line(gx - 4, gy - 3, gx - 26, gy - 16 - flap, '#d8e4f2', 1, 6); line(gx + 4, gy - 3, gx + 26, gy - 16 + flap, '#d8e4f2', 1, 6);
        line(gx + 16, gy - 3, gx + 34, gy - 1, '#f39c2c', 1, 3.4);
      } else if (kind === 'molino_agua') {
        fillRR(x - 46, y - 92, 92, 92, 6, '#a8886a', 1);
        ctx.fillStyle = '#7a4a2e'; ctx.beginPath(); ctx.moveTo(x - 56, y - 92); ctx.lineTo(x, y - 130); ctx.lineTo(x + 56, y - 92); ctx.closePath(); ctx.fill();
        fillRR(x - 14, y - 52, 28, 52, 10, '#4a3626', 1);
        circle(x + 26, y - 70, 10, '#ffe9a8');
        const wx = x - 62, wy = y - 52;
        ring(wx, wy, 40, 40, '#6a4a2e', 1, 7);
        for (let i = 0; i < 8; i++) {
          const a = t * 1.5 + i * Math.PI / 4;
          line(wx, wy, wx + Math.cos(a) * 40, wy + Math.sin(a) * 40, '#8a6238', 1, 5);
          fillRR(wx + Math.cos(a) * 36 - 7, wy + Math.sin(a) * 36 - 5, 14, 10, 3, '#a87848', 1);
        }
        circle(wx, wy, 8, '#4a3626');
        for (let i = 0; i < 5; i++) { const p = ((t * 0.7 + i * 0.2) % 1); circle(wx - 8 + p * 18, wy + 34 + p * 16, 3.4, '#bfe8ff', 0.8 * (1 - p)); }
      } else {
        for (let i = 0; i < 5; i++) fillRR(x - 24 + i * 3, y - 26 - i * 26, 48 - i * 6, 26, 4, i % 2 ? '#e84c3d' : '#f6efe0', 1);
        fillRR(x - 17, y - 168, 34, 20, 4, '#2c3444', 1);
        const la = t * 1.1 + seed;
        const g = ctx.createLinearGradient(x, y - 158, x + Math.cos(la) * 150, y - 158 + Math.sin(la) * 34);
        g.addColorStop(0, 'rgba(255,240,180,0.55)'); g.addColorStop(1, 'rgba(255,240,180,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x, y - 158);
        ctx.lineTo(x + Math.cos(la) * 155, y - 178 + Math.sin(la) * 34);
        ctx.lineTo(x + Math.cos(la) * 155, y - 138 + Math.sin(la) * 34); ctx.closePath(); ctx.fill();
        circle(x, y - 158, 9, '#ffeeb0');
        ctx.fillStyle = '#2c3444'; ctx.beginPath(); ctx.moveTo(x - 24, y - 168); ctx.lineTo(x, y - 190); ctx.lineTo(x + 24, y - 168); ctx.closePath(); ctx.fill();
      }
    }
  }
  function drawVida102(G, V, T) {
    if (!ropt.adornos || !G.world || G.room) return;   // V116.2: utilería dibujada con código, solo con «Adornos dibujados»
    const sc = G.world.scenes[G.tramo];
    if (!sc) return;
    const kind = (G.missionId === 'huentitan' && VIDA102.props.huentitan)
      || (G.missionId === 'metro_l3' && VIDA102.props.metro_l3)
      || VIDA102.props[sc.id];
    if (!kind) return;
    const calm = !!ropt.calm || !!(REDUCED && REDUCED.matches);
    const surfaces = (sc.surfaces || []).filter((p) => {
      const w = p.w || (p.x2 - p.x1);
      // w>=120: Plaza tiene plataformas de 131 u y con 150 quedaba sin prop en cuadro. Sin excluir hidden:
      // en mundos pintados TODAS las superficies van hidden y excluirlas dejaba 4 mundos sin prop (verificado en captura).
      return w >= 120 && p.y > V.y1 + 70 && p.y < V.y2 + 40
        && p.x2 > V.x1 - 90 && p.x1 < V.x2 + 90;
    });
    // Primero la superficie mas cercana a los pies de Sofia: si se elige por y ascendente,
    // la banda de arriba (fuera de cuadro o bajo el HUD) se come el prop y la ruta queda sin el
    // (Plaza: verificado en captura, 0,14 % de pixeles cambiados).
    const feetY = G.P ? G.P.y + G.P.h : (V.y1 + V.y2) / 2;
    surfaces.sort((a, b) => Math.abs(a.y - feetY) - Math.abs(b.y - feetY) || a.x1 - b.x1);
    const usedY = [];
    for (const p of surfaces) {
      if (usedY.some((uy) => Math.abs(p.y - uy) < (kind === 'campana' ? 205 : 118))) continue;   // V109 la espadaña no se repite pegada
      usedY.push(p.y);
      const seed = Math.abs(Math.sin(p.x1 * 0.37 + p.y * 0.11));
      const side = seed > 0.5 ? 1 : -1;
      const px = Math.max(V.x1 + 112, Math.min(V.x2 - 112, Math.max(p.x1 + 72, Math.min(p.x2 - 72, (p.x1 + p.x2) / 2 + side * Math.min(120, (p.x2 - p.x1) / 4)))));
      if (px < V.x1 - 110 || px > V.x2 + 110) continue;
      drawVidaProp(kind, px, p.y, T, seed, calm);
    }
  }
  function finishPalette(G) { return WORLD_FINISH[G.missionId] || WORLD_FINISH.escuela; }
  function drawWorldFinish(G,V) {
    // Single world-space tint, behind all collidable geometry and actors.
    if (G.room) return;
    const a=finishPalette(G), h=V.y2-V.y1, w=V.x2-V.x1;
    if (qScale < .70) return;
    const g=ctx.createLinearGradient(0,V.y1,0,V.y2);
    g.addColorStop(0,a[0]+'10'); g.addColorStop(.5,'#00000000'); g.addColorStop(1,a[1]+'30');
    ctx.fillStyle=g; ctx.fillRect(V.x1,V.y1,w,h);
  }
  function conBrillo(p,G){return p.region===(G.room?G.room.id:'main')&&!(p.hidden||p.painted||p.artPainted||p.shore||p.schoolFurniture||p.look)&&['normal','solid','floor','thin','stair'].includes(p.kind);}
  function pintaBrillo(p,a,V){
    const x=Math.max(p.x1,V.x1), e=Math.min(p.x2,V.x2), w=e-x;
    if(w<12)return false;
    fillRect(x,p.y+1,w,2,a[0],.52);
    if(qScale>=.78)fillRect(x,p.y+5,w,3,a[1],.26);
    return true;
  }
  function drawPlatformFinish(G,V) {
    // Only surfaces actually rendered, never hidden background ledges or moving/unstable props.
    const a=finishPalette(G); let n=0;
    for(const p of aLaVista(G.world,V)){
      if(n>=48)break;
      if(p.y<V.y1||p.y>V.y2||p.x2<V.x1||p.x1>V.x2||hecha(p)||!conBrillo(p,G))continue;
      if(pintaBrillo(p,a,V))n++;
    }
  }
  function drawPickupFinish(G,V,T){
    const a=finishPalette(G); let n=0;
    if(qScale<.75||LIGERO)return;   // V116.4: con el procesador, el resplandor ya va con el cristal
    for(const p of premiosCerca(G.world,V)){
      if(n>=24)break;
      if(p.got||p.type!=='gem'||p.x<V.x1||p.x>V.x2||p.y<V.y1||p.y>V.y2)continue;
      const pulse=.5+.5*Math.sin(T*3+p.x*.019+p.y*.011);
      const rad=(qScale<.9?19:25)+pulse*5;
      // V58.8.39: resplandor suave (degradado radial) en lugar de disco plano con aro fino, que se veía como un
      // círculo de depuración. Cada cristal titila a su ritmo con un destello de cuatro puntas.
drawHalo(p.x,p.y,rad,hexRgb(a[2]),.55+pulse*.18);
      const tw=Math.sin(T*1.9+p.x*.071+p.y*.053);
      if(tw>.78){
        const k=(tw-.78)/.22, L=5+k*7, sx=p.x+7, sy=p.y-9;
        ctx.save(); ctx.globalAlpha*=k; ctx.fillStyle='#ffffff';
        ctx.beginPath(); ctx.moveTo(sx,sy-L); ctx.lineTo(sx+1.4,sy-1.4); ctx.lineTo(sx+L,sy); ctx.lineTo(sx+1.4,sy+1.4);
        ctx.lineTo(sx,sy+L); ctx.lineTo(sx-1.4,sy+1.4); ctx.lineTo(sx-L,sy); ctx.lineTo(sx-1.4,sy-1.4); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      n++;
    }
  }

  function draw(G, T) {
    frameNumber++; warmNextArt(G);
    if (LZ) LZ.nuevoCuadro();
    if (LIGERO && frameNumber % 300 === 0) limpiaSelladas();
    if (frameNumber % 90 === 0) {
      for (const [src, im] of images) {
        if (im.scenery && im.naturalWidth * im.naturalHeight > 500000 && frameNumber - im.usedAt > 120) { images.delete(src); if (LZ) LZ.suelta(im); }
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#101725';
    ctx.fillRect(0, 0, cw, ch);
    if (!G.world || !G.P) return;
    const v = G.view, k0 = dpr * v.zoom;
    // V65 · Trauma de cámara: la amplitud crece con el cuadrado del trauma y el desplazamiento es ruido suave
    // en dos ejes (antes: un seno solo vertical). Mismas fuentes (G.shakeT), sensación más de consola.
    const trauma = G.shakeT > 0 && !ropt.calm && !(REDUCED&&REDUCED.matches) ? Math.min(1, G.shakeT * 2.4) * ropt.shake : 0;
    const shakeAmp = trauma * trauma * 15;
    const shakeX = shakeAmp ? (Math.sin(T * 91.7) + Math.sin(T * 47.3) * 0.6) * shakeAmp * 0.62 : 0;
    const shakeY = shakeAmp ? (Math.cos(T * 83.1) + Math.sin(T * 59.7) * 0.6) * shakeAmp * 0.62 : 0;
    // Redondeo a píxel físico de la cámara: evita el temblor de subpíxel en el fondo pintado.
    let k = k0, ox = Math.round(-G.cam.x * k0 + shakeX * dpr), oy = Math.round(-G.cam.y * k0 + shakeY * dpr), roll = 0;
    // V58.8.41: cámara 2.5D de La Escuela. El acercamiento (z ≥ 1) es alrededor de Sofía, así lo visible siempre
    // cabe en V (el recorte sigue valiendo); la inclinación gira alrededor del centro y exige el acercamiento justo
    // para que las esquinas no asomen fuera de la lámina.
    const s25 = school25(G), C25 = s25 ? cam25(G, T) : null;
    if (C25 && !LIGERO) {   // V116.4: con losetas la escala no cambia; acercar un 4 % obligaba a reescalar toda la pantalla en cada cuadro
      const P = G.P, px = P.x * k0 + ox, py = (P.y - 8) * k0 + oy;
      roll = qScale >= 0.8 ? C25.roll : 0;
      let need = 1;
      if (roll) {
        need = 1 + Math.abs(roll) * Math.max(ch / (2 * Math.max(1, Math.min(px, cw - px))), cw / (2 * Math.max(1, Math.min(py, ch - py))));
        if (need > 1.035) { roll *= 0.035 / (need - 1); need = 1.035; }
      }
      const z = Math.max(C25.z + C25.punch, need);
      if (z > 1.0005) { k = k0 * z; ox = Math.round(z * ox + (1 - z) * px); oy = Math.round(z * oy + (1 - z) * py); }
    }
    // V65 · Zoom de velocidad sutil (FOV): a alta velocidad la cámara se acerca un 3 % con suavizado; al frenar
    // vuelve. Acercar (no alejar) evita asomar fuera del arte pintado. Sin efecto con «reducir movimiento».
    {
      const calmZ = !!ropt.calm || !!(REDUCED && REDUCED.matches);
      const sp = G.P ? Math.abs(G.P.vx) : 0;
      const target = calmZ || LIGERO || qScale < 0.7 || G.room ? 1 : 1 + 0.03 * Math.max(0, Math.min(1, (sp - 380) / 360));
      premiumZoom += (target - premiumZoom) * 0.06;
      if (premiumZoom > 1.0015 && !C25) {
        const px = G.P.x * k0 + ox, py = (G.P.y - 8) * k0 + oy, z = premiumZoom;
        k = k0 * z; ox = Math.round(z * ox + (1 - z) * px); oy = Math.round(z * oy + (1 - z) * py);
      }
    }
    escala = k; MK = k; MX = ox; MY = oy;
    if (roll) { ctx.setTransform(1, 0, 0, 1, cw / 2, ch / 2); ctx.rotate(roll); ctx.transform(k, 0, 0, k, ox - cw / 2, oy - ch / 2); }
    else ctx.setTransform(k, 0, 0, k, ox, oy);
    const WM = ctx.getTransform();   // mundo → pantalla, para los efectos que se dibujan en píxeles de pantalla
    const V = { x1: G.cam.x - 40, x2: G.cam.x + v.w + 40, y1: G.cam.y - 60, y2: G.cam.y + v.h + 60 };
    const W = G.world;
    // V58.1: mar, Luna y escuela son mundos pintados fijos al mundo (DEPTH_ART); el resto, fondos del ancho del mundo.
    enLosetas = false;
    const depth = !G.room && drawDepthArt(G, V);
    if (!G.room && W.shore && V.y1 < W.scenes[0].startY) {
      const shore = W.shore, im = image(shore.file);
      if (ready(im)) ctx.drawImage(im, shore.x, shore.top, shore.width, shore.height);
    }
    if (!G.room) { if (depth) drawCracks(G, V, T); else drawBackdrop(G, V); drawStreet(G, V, T); drawToxiAtmosphere(G, V, T); }
    if (s25 && !G.room) drawSchoolDepth(G, V, T);
    // V60.3: capas de profundidad lejanas (planetas y asteroides, corrientes y peces, bruma, pájaros): depth_layers.js.
    const DL = NS.DepthLayers, dlo = { q: qScale, off: ropt.depthFx === false, calm: !!ropt.calm, adornos: !!ropt.adornos };   // V89: calma congela el pulso de balizas lunares
    if (DL) DL.draw(ctx, G, V, T, 'back', dlo);
    drawGdlSigns(G, V);   // V68.1: letreros de Tlaquepaque y la Barranca de Huentitán (V116.1: sin los de la Línea 3)
    drawWorldFinish(G,V);
    for (const r of W.rooms) drawRoomBackground(r, V, T, G);
    drawWaters(G, V, false);
    drawAbyssMatter(G,V,T,false);
    drawCascades(G, V, T);
    drawSolids(G, V);
    drawZips(G, V, T);
    drawRopes(G, V, T);
    drawPlatforms(G, V);
    drawVida102(G, V, T);   // V102: prop protagonista visible por nivel, sobre el cuerpo del edificio y tras enemigos/Sofia (antes de plataformas la lamina pintada lo tapaba: verificado en captura)
    drawMetro(G, V, T);   // V64.2
    drawParafallsWorkshop(G, V, T);
    drawParafallsDynamics(G, V, T);
    drawEspacialDynamics(G, V, T);
    drawEscuelaPosada(G, V, T);
    drawGuadalajaraTapatio(G, V, T);
    if (ropt.adornos && NS.GdlScene) NS.GdlScene.drawForeground(ctx, G, T, qScale);   // V71: papel/jacaranda también en Huentitán
    drawSubmarinoAbisal(G, V, T);
    drawHuentitanMetro(G, V, T);
    drawPlatformFinish(G,V);
    drawDoors(G, V, T);
    drawCheckpoints(G, V, T);
    drawMidpoints(G, V, T);
    drawSigns(G, V);
    drawDescentCues(G, V, T);
    // V58.8.41: sombras de Sofía y las gatas sobre la pared (detrás de todo lo que está en el plano del juego).
    if (C25 && qScale >= 0.7 && !G.P.dead) {
      SHADOW25 = shadowCfg(G, C25);
      if (SHADOW25) { const q0 = ctx.imageSmoothingQuality; ctx.imageSmoothingQuality = 'low'; drawCompanions(G, T); drawPlayer(G, T); ctx.imageSmoothingQuality = q0; }
      SHADOW25 = null;
    }
    drawHazards(G, V, T);
    drawAbyssRoute(G,V,T);
    drawPickupFinish(G,V,T);
    drawPickups(G, V, T);
    drawSchoolBossWarning(G,V,T);
    const arena=W.poseidonArena,boss=arena&&W.foes.find(f=>f.id===arena.bossId&&!f.dead);
    if(!G.room&&boss&&inView(V,arena.x1,arena.top,arena.x2,arena.bottom)){
      const c=boss.enraged?'#ffd080':'#82edff';
      for(const xx of [arena.x1,arena.x2]){line(xx,arena.top,xx,arena.bottom,c,.13,2);drawAbyssObject(1,xx,arena.bottom,72,true);}
      if(boss.state==='aim'||boss.state==='windup'){
        const tx=boss.targetX??boss.x,ty=boss.targetY??boss.y;
        ctx.save();ctx.setLineDash([8,9]);line(boss.x,boss.y,tx,ty,'#ffc66d',.8,2.5);ctx.restore();ring(tx,ty,16,16,'#ffc66d',.8,2);
      }
    }
    const FX = NS.NextGenFX;
    drawFoes(G, V, T);
    drawCompanions(G, T);
    if (FX && FX.drawGhosts) FX.drawGhosts(ctx, G, qScale);
    drawPlayerSquash(G, T);
    drawWaters(G, V, true);
    if (FX) FX.drawWaterCaustics(ctx, G, V, T, qScale);
    drawWaterFx(G, V);
    drawParticles(G, V);
    drawAbyssMatter(G,V,T,true);
    if (FX) FX.drawWorldOverlay(ctx, G, V, T, qScale);
    drawSchoolAtmosphere(G,V,T);
    if (s25 && !G.room) drawSchoolNear(G, V, T);
    if (DL) DL.draw(ctx, G, V, T, 'front', dlo);   // V60.3: primer plano (se apaga cerca del centro de la pantalla)
    drawPremiumAmbient(G, T, WM);     // V65 (Sofevi): ambiente con pool + velocidad + brillo de dash
    if (FX) FX.drawScreenPost(ctx, G, V, T, WM, cw, ch, dpr, qScale);   // V65 (AI Studio): rayos volumétricos + bloom HDR, al final
    drawUnderwaterScreen(G, T, WM);   // V63
    drawCinemaGrade(G);               // V63
    drawContractFx(G, T, WM);
    { const c=G.run&&G.run.contract, MM=G.world&&(G.world.rail?G.world.rail.byScene[G.tramo]:G.world.metro); if(MM&&MM.scene===G.tramo&&!G.room&&G.state!=='menu'&&!(c&&c.mod==='noche'&&c.scene===G.tramo)){ const k=Math.hypot(WM.a,WM.b), at=(x,y)=>[WM.a*x+WM.c*y+WM.e,WM.b*x+WM.d*y+WM.f]; ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='lighter';drawMetroLights(G,T,at,k,ropt.contrast?0.5:0.38,MM);ctx.restore(); } }
    drawTrenAlerts(G, T, WM);   // V64.2: trenes que vienen desde fuera de cuadro
    drawPlacas(G, T);
    if (debug) drawDebug(G);
    if (G.transition) {
      const tr = G.transition, a = 1 - Math.abs(tr.t / tr.dur - 0.45) / 0.45;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      fillRect(0, 0, cw, ch, '#050a10', Math.max(0, Math.min(1, a * 1.15)));
    }
    drawLevelIntro(G);   // V63
    drawCinematic(G, T);
  }

  /* V58.8.24 · Efectos del contrato del tramo (pantalla completa, sobre el mundo):
     noche → oscuridad con la linterna de Sofía; lluvia → gotas diagonales y velo frío;
     viento → rachas de hojas y polvo en la dirección de la ráfaga (y su aviso). */
  /** V116.4 · La oscuridad con la linterna, ya pintada: el círculo se copia y alrededor va el color parejo de afuera. */
  let nocheCv = null;
  function velaNoche(px, py, r) {
    const R = Math.ceil(r * 1.55), D = 2 * R;
    if (!nocheCv || nocheCv.r !== r) {
      nocheCv = document.createElement('canvas'); nocheCv.width = nocheCv.height = D; nocheCv.r = r;
      const x = nocheCv.getContext('2d'), g = x.createRadialGradient(R, R, r * 0.25, R, R, r * 1.55);
      g.addColorStop(0, 'rgba(4,6,18,0)'); g.addColorStop(0.55, 'rgba(8,11,30,0.14)'); g.addColorStop(1, 'rgba(8,10,28,0.42)');
      x.fillStyle = g; x.fillRect(0, 0, D, D);
    }
    const X = Math.round(px - R), Y = Math.round(py - R), y1 = Math.max(0, Y), y2 = Math.min(ch, Y + D);
    LZ.dibuja.call(ctx, nocheCv, X, Y);
    ctx.fillStyle = 'rgba(8,10,28,0.42)';
    if (y1 > 0) ctx.fillRect(0, 0, cw, y1);
    if (y2 < ch) ctx.fillRect(0, y2, cw, ch - y2);
    if (X > 0) ctx.fillRect(0, y1, X, y2 - y1);
    if (X + D < cw) ctx.fillRect(X + D, y1, cw - X - D, y2 - y1);
  }
  function drawContractFx(G, T, M) {
    const c = G.run && G.run.contract;
    if (!c || !c.mod || c.scene !== G.tramo || G.room || G.state === 'menu') return;
    // M: transformación mundo → pantalla del cuadro (V58.8.41: incluye el acercamiento e inclinación de la cámara).
    const k = Math.hypot(M.a, M.b), at = (x, y) => [M.a * x + M.c * y + M.e, M.b * x + M.d * y + M.f];
    const P = G.P, [px, py] = at(P.x, P.y - 10);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (c.mod === 'noche') {
      const r = Math.max(cw, ch) * 0.09 + 185 * k;   // V67: linterna más amplia y velo menos cerrado
      if (LIGERO) velaNoche(px, py, r); else {
      const g = ctx.createRadialGradient(px, py, r * 0.25, px, py, r * 1.55);
      g.addColorStop(0, 'rgba(4,6,18,0)'); g.addColorStop(0.55, 'rgba(8,11,30,0.14)'); g.addColorStop(1, 'rgba(8,10,28,0.42)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
      }
      // Ojos de Luna y Morita brillan en la oscuridad.
      const ag = G.companions && G.companions.agents;
      if (ag) for (const name of ['luna', 'morita']) {
        const a = ag[name]; if (!a) continue;
        const [ex, ey] = at(a.x, a.y - 20), blink = Math.sin(T * 1.7 + (name === 'luna' ? 0 : 2)) > -0.95;
        if (!blink) continue;
        ctx.fillStyle = name === 'luna' ? 'rgba(170,255,140,0.9)' : 'rgba(255,220,110,0.9)';
        for (const d of [-3, 3]) { ctx.beginPath(); ctx.arc(ex + d * k, ey, 1.8 * k, 0, 7); ctx.fill(); }
      }
      // V64.2 · Metro L3: en la oscuridad brilla lo que hace falta para jugar (semáforos, faros, fosos, LEDs…).
      const MM = G.world && (G.world.rail ? G.world.rail.byScene[G.tramo] : G.world.metro);
      if (MM && MM.scene === G.tramo) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        drawMetroLights(G, T, at, k, 1, MM);
        ctx.restore();
      }
    } else if (c.mod === 'lluvia') {
      ctx.fillStyle = 'rgba(30,50,85,0.24)'; ctx.fillRect(0, 0, cw, ch);
      // Gotas en dos tonos: claras sobre fondos oscuros y azul profundo sobre fondos claros.
      ctx.lineWidth = Math.max(1.2, k * 1.8);
      ctx.strokeStyle = 'rgba(40,70,120,0.45)'; ctx.beginPath();
      const paso = LIGERO ? 2 : 1;   // V116.4: con el procesador, la mitad de las gotas
      for (let i = 0; i < 70; i += paso) {
        const sx = ((i * 131.9 + T * 160) % (cw + 200)) - 100, sy = ((i * 77.1 + T * 980 * (0.8 + (i % 5) * 0.08)) % (ch + 120)) - 60;
        ctx.moveTo(sx, sy); ctx.lineTo(sx - 7 * k, sy + 26 * k);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(215,235,255,0.6)';
      ctx.beginPath();
      for (let i = 0; i < 90; i += paso) {
        const sx = ((i * 97.3 + T * 140) % (cw + 200)) - 100, sy = ((i * 53.7 + T * 900 * (0.8 + (i % 5) * 0.08)) % (ch + 120)) - 60;
        ctx.moveTo(sx, sy); ctx.lineTo(sx - 7 * k, sy + 26 * k);
      }
      ctx.stroke();
    } else if (c.mod === 'viento') {
      const g = c.gust || {}, on = g.phase === 'gust', warn = g.phase === 'warn';
      if (on || warn) {
        const dir = g.dir || 1, a = on ? 0.42 : 0.18 + 0.12 * Math.sin(T * 20);
        ctx.strokeStyle = 'rgba(245,248,235,' + Math.min(0.75, a * 1.6) + ')'; ctx.lineWidth = Math.max(1.5, k * 2.2);
        ctx.beginPath();
        for (let i = 0; i < (on ? 34 : 12); i++) {
          const sy = (i * 71.3) % ch, len = (40 + (i % 4) * 22) * k, sp = on ? 1500 : 500;
          const sx = dir > 0 ? ((i * 131 + T * sp) % (cw + 300)) - 150 : cw - (((i * 131 + T * sp) % (cw + 300)) - 150);
          ctx.moveTo(sx, sy); ctx.lineTo(sx - dir * len, sy + 3 * k);
        }
        ctx.stroke();
        // Flechas grandes de dirección: avisan (parpadeando) y marcan la ráfaga.
        const ax = dir > 0 ? cw * 0.86 : cw * 0.14, ay = ch * 0.5, sz = Math.min(cw, ch) * 0.05;   // al borde hacia donde sopla: no tapa a Sofía
        ctx.fillStyle = on ? 'rgba(255,240,200,0.55)' : 'rgba(255,220,120,' + (0.35 + 0.35 * Math.sin(T * 14)) + ')';
        for (let i = -1; i <= 1; i++) {
          const x = ax + i * sz * 1.6 * dir + (on ? ((T * 6) % 1) * sz * dir : 0);
          ctx.beginPath(); ctx.moveTo(x - dir * sz * 0.6, ay - sz); ctx.lineTo(x + dir * sz * 0.5, ay); ctx.lineTo(x - dir * sz * 0.6, ay + sz); ctx.lineTo(x - dir * sz * 0.2, ay); ctx.closePath(); ctx.fill();
        }
        if (on || warn) {   // V72: pétalos/hojas ya en el aviso, antes de la ráfaga
          const scId = G.world && G.world.scenes[G.tramo] && G.world.scenes[G.tramo].id;
          ctx.fillStyle = scId === 'parque_metropolitano' ? 'rgba(242,168,200,0.9)' : 'rgba(150,190,110,0.9)';
          for (let i = 0; i < (on ? 14 : 8); i++) {
            const sy = (i * 113.7 + Math.sin(T * 3 + i) * 30) % ch, sx = dir > 0 ? ((i * 211 + T * 1100) % (cw + 100)) - 50 : cw - (((i * 211 + T * 1100) % (cw + 100)) - 50);
            ctx.save(); ctx.translate(sx, sy); ctx.rotate(T * 8 + i); ctx.fillRect(-4 * k, -2 * k, 8 * k, 4 * k); ctx.restore();
          }
        }
      }
    }
    ctx.restore();
  }

  NS.Render = { init, resize, draw, preload, entryArt, enterWorld, libera, setQuality, metrics, setOptions, image, ready, outfitFor, NINA, NINA_DIR, NINA_VARIANT_DIR, COMPANIONS, COMPANIONS_SUB, PAINTERS,
    BACKDROPS, DEPTH_ART, backdropUrls, depthUrls, castUrls, secretUrls, enemyExt, COMPANIONS_SPACE, parafallsRobloxUrls: () => PARAFALLS_ROBLOX_URLS.slice(), toggleDebug: () => (debug = !debug), get debug() { return debug; },
    jumpTrailStats, patioVivo: PATIO_VIVO, vida102: VIDA102, nightGrade: NIGHT_GRADE,
    props25: (G) => (G && G.world ? nearProps(G.world).slice() : []) };   // V58.8.41: para QA del primer plano
})(typeof globalThis !== 'undefined' ? globalThis : window);

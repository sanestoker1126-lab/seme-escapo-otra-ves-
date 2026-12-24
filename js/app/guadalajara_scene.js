/* ¡Se me fue el camión! — V71 · GUADALAJARA CON FONDO COMPLETO POR TRAMO (sobre la hora dorada V66).
   Escena procedural por tramo para la misión `guadalajara` (render.js la invoca solo con ese missionId;
   las especiales que reusan metro/barranca no pasan por aquí). Sustituye la imagen única oscurecida por
   capas con paralaje: cielo cálido + sol bajo + nubes en el tercio superior, silueta lejana rosada y baja, hito tapatío del tramo (cantera rosa luminosa,
   desaturado, sin cornisas que parezcan pisables), capa cercana irregular y primer plano de papel picado
   / jacaranda solo en las esquinas. El metro no se toca: drawBand devuelve false y render usa su arte.
   Como chase_scene: lo caro (hitos, skyline, nubes, capa cercana, papel, ramas, halos) se pinta UNA vez
   en sprites cacheados; por cuadro solo se copian imágenes y dos degradados. Sin shadowBlur ni filter
   por cuadro. Azar determinista por posición (hash), nunca Math.random en el dibujo.
   Calidad q (la escala adaptativa de render, 0,55–1): q < 0,85 sin primer plano; q < 0,72 sin nubes ni
   capa cercana; q < 0,62 solo cielo, sol, skyline e hito. */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};
  const doc = root.document;
  const REDUCED = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  /* Azar fijo por posición: mismo resultado en cada cuadro y en cada partida. */
  const hash = (n) => { let h = (n | 0) ^ 0x9e3779b9; h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };
  const hs = (i, salt) => hash(Math.imul(i | 0, 7919) + Math.imul(salt | 0, 104729) + 13) / 4294967296;

  /* ---------- Zonas: luz dorada común, acento e hito por tramo ---------- */
  /* V74 · 7 tramos con fondo lateral 1600×900 nuevo (colonias, zapopan, arcadas, mercado,
     parque, tlaquepaque, plaza): focus 0,40–0,45, hito en la mitad superior y tercio bajo tranquilo.
     V71 · Cada tramo declara su luz real: gdl_noche, zapopan y plaza son NOCHE (antes luz dorada),
     el metro es túnel y huentitan comparte la barranca. `ground` = suelo procedural cacheado del pie
     de pantalla; `focus` = altura del hito dentro de su imagen propia (0 arriba, 1 abajo). */
  const ZONES = {
    guadalajara:        { hour: 'dorada', sky: ['#8fb4d6', '#f2c48d', '#ffb877', '#e58e7e'], sun: 1,    mark: 'arcos',    near: 'roofs',   side: -1, papel: 1, jacaranda: 1, ground: 'plaza', focus: 0.42 },
    gdl_noche:          { hour: 'noche', sky: ['#2e3a6e', '#4c548c', '#7d618f', '#b07a8a'], sun: 0,    mark: 'colonias', near: 'roofs',   side: 1,  papel: 0, jacaranda: 1, ground: 'calle_noche', focus: 0.40, night: 1, apagon: 1 },   // V73 apagón declarado; V90 cielo violeta vivo (sigue noche, sin lavar)
    azoteas:            { hour: 'dorada', sky: ['#93b6d4', '#f4c793', '#ffb877', '#dd8a7c'], sun: 0.95, mark: 'azoteas',  near: 'roofs',   side: 1,  papel: 1, jacaranda: 0, ground: 'azotea', focus: 0.45 },
    centro_historico:   { hour: 'dorada', sky: ['#7fa8d8', '#f2c184', '#ffab66', '#dd7f66'], sun: 1,    mark: 'catedral', near: 'arches',  side: -1, papel: 1, jacaranda: 1, ground: 'plaza', focus: 0.30, centroViva: 1 },   // V109 Centro vivo: foco en las torres amarillas de la Catedral, jacaranda en esquinas
    portales:           { hour: 'dorada', sky: ['#92b2d0', '#f4c48e', '#ffb877', '#df927e'], sun: 0.95, mark: 'portales', near: 'arches',  side: 1,  papel: 1, jacaranda: 0, ground: 'plaza', focus: 0.45 },
    zapopan:            { hour: 'anochecer', sky: ['#2c3468', '#4c447e', '#8a5578', '#d98a7e'], sun: 0.22,    mark: 'basilica', near: 'arches',  side: -1, papel: 1, jacaranda: 1, ground: 'zapopan', focus: 0.42, night: 1, zapopanViva: 1 },   // V92 anochecer violeta-rosa vivo (sigue anochecer, sin lavar)
    arcadas:            { hour: 'anochecer', sky: ['#5a6aa8', '#b07a8a', '#f2a07e', '#e58e7e'], sun: 0.55,    mark: 'terminal', near: 'arches',  side: 1,  papel: 0, jacaranda: 0, ground: 'calle', focus: 0.45 },
    metro:              { hour: 'tunel', sky: ['#3d5f6e', '#4d7282', '#5f8794', '#7ba3ae'], sun: 0,    mark: 'tunel',    near: 'columns', side: 1,  papel: 0, jacaranda: 0, ground: 'anden', focus: 0.45, night: 1, tunnel: 1, metroVivo: 1, metroSubterraneo: 1 },   // V116 background subterráneo creado (azulejo, bóveda, franja magenta); lo procedural queda de respaldo y overlay de luces
    mercado_tapatio:    { hour: 'anochecer', sky: ['#4a5a96', '#a86a86', '#f29a7e', '#dd8a76'], sun: 0.5,  mark: 'mercado',  near: 'awnings', side: -1, papel: 1, jacaranda: 0, ground: 'mercado', focus: 0.42 },
    parque_metropolitano:{ hour: 'anochecer', sky: ['#5a7aa8', '#c98a86', '#f2b07e', '#c99a76'], sun: 0.6,   mark: 'parque',   near: 'trees',   side: 1,  papel: 0, jacaranda: 1, ground: 'parque', focus: 0.40 },
    tlaquepaque:        { hour: 'anochecer', sky: ['#5a4a7a', '#a05a72', '#e08a72', '#f2b07e'], sun: 0.55, mark: 'tlaque',   near: 'awnings', side: -1, papel: 1, jacaranda: 0, ground: 'calle', focus: 0.42 },
    anden_tren_ligero:  { hour: 'noche', sky: ['#101a3e', '#2c2a5e', '#6a3a5e', '#a85a62'], sun: 0,  mark: 'tren',     near: 'columns', side: 1,  papel: 0, jacaranda: 0, ground: 'anden', focus: 0.36, night: 1, own: false },   // V72 elevación lateral, sin vías en perspectiva
    barranca_verde:     { hour: 'noche', sky: ['#16303e', '#214a4c', '#38665a', '#5d8066'], sun: 0,  mark: 'barranca', near: 'cliff',   side: -1, papel: 0, jacaranda: 0, ground: 'barranca', focus: 0.45, night: 1, barrancaViva: 1 },   // V116 background creado: bosque, cascada y lago; overlay de luciérnagas y brillo del lago
    huentitan:          { hour: 'noche', sky: ['#16303e', '#214a4c', '#38665a', '#5d8066'], sun: 0,  mark: 'barranca', near: 'cliff',   side: -1, papel: 0, jacaranda: 0, ground: 'barranca', focus: 0.45, night: 1, barrancaViva: 1 },
    plaza_jacarandas:   { hour: 'noche', sky: ['#33407a', '#4e5a9c', '#75609a', '#a8748c'], sun: 0,    mark: 'plaza',    near: 'trees',   side: 1,  papel: 1, jacaranda: 1, ground: 'plaza_noche', focus: 0.42, night: 1, plazaViva: 1 }   // V91 cielo violeta vivo de plaza (sigue noche, sin lavar)
  };

  /* ---------- Sprites cacheados ---------- */
  const cache = new Map();
  function sprite(key, w, h, paint) {
    let c = cache.get(key);
    if (c !== undefined) return c;
    c = null;
    if (doc && doc.createElement) {
      const cv = doc.createElement('canvas');
      cv.width = w; cv.height = h;
      const x = cv.getContext && cv.getContext('2d');
      if (x) { if(key==='skyline'||key.startsWith('near:')||key.startsWith('mid:')){ for(const ox of [-w,0,w]){x.save();x.translate(ox,0);paint(x,w,h);x.restore();} } else paint(x, w, h); c = cv; }
    }
    if (cache.size > 40) cache.clear();
    if (c) c.fija = true;   // V116.4: ya no cambia; js/app/lienzo.js puede guardar copias a la medida
    cache.set(key, c);
    return c;
  }
  /* Primitivas para pintar sprites (coordenadas del sprite). */
  const R = (x, a, b, w, h, c, al) => { x.globalAlpha = al == null ? 1 : al; x.fillStyle = c; x.fillRect(a, b, w, h); x.globalAlpha = 1; };
  const CIRC = (x, cx, cy, r, c, al) => { x.globalAlpha = al == null ? 1 : al; x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1; };
  const ELL = (x, cx, cy, rx, ry, c, al) => { x.globalAlpha = al == null ? 1 : al; x.fillStyle = c; x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1; };
  const TRI = (x, x1, y1, x2, y2, x3, y3, c, al) => { x.globalAlpha = al == null ? 1 : al; x.fillStyle = c; x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.lineTo(x3, y3); x.closePath(); x.fill(); x.globalAlpha = 1; };
  const LINE = (x, x1, y1, x2, y2, c, al, lw) => { x.globalAlpha = al == null ? 1 : al; x.strokeStyle = c; x.lineWidth = lw || 2; x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.stroke(); x.globalAlpha = 1; };
  /* Arco de medio punto: rectángulo con semicírculo arriba (ventanas, portales, arcadas). */
  function arch(x, a, b, w, h, c, al) {
    x.globalAlpha = al == null ? 1 : al; x.fillStyle = c; x.beginPath();
    x.moveTo(a, b + h); x.lineTo(a, b + w / 2); x.arc(a + w / 2, b + w / 2, w / 2, Math.PI, 0); x.lineTo(a + w, b + h); x.closePath(); x.fill();
    x.globalAlpha = 1;
  }
  function windows(x, a, b, w, h, seed, lit, colDark, colLit) {
    const cols = Math.max(1, Math.floor(w / 34)), rows = Math.max(1, Math.floor(h / 46));
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const wx = a + 8 + i * (w - 16) / cols, wy = b + 10 + j * (h - 18) / rows;
      const on = hs(seed + i * 17 + j * 131, 7) < lit;
      R(x, wx, wy, 11, 17, on ? colLit : colDark, on ? 0.42 : 0.55);
    }
  }
  function tree(x, cx, base, s, canopy, trunk) {
    R(x, cx - 4 * s, base - 62 * s, 8 * s, 62 * s, trunk || '#7d5a4c');
    ELL(x, cx, base - 92 * s, 52 * s, 34 * s, canopy, 0.88);
    ELL(x, cx - 34 * s, base - 72 * s, 34 * s, 24 * s, canopy, 0.85);
    ELL(x, cx + 36 * s, base - 74 * s, 36 * s, 25 * s, canopy, 0.85);
    ELL(x, cx - 12 * s, base - 108 * s, 30 * s, 20 * s, canopy, 0.8);
  }
  function lamp(x, cx, base, s) {
    R(x, cx - 2 * s, base - 92 * s, 4 * s, 92 * s, '#7a5560');
    LINE(x, cx, base - 92 * s, cx + 20 * s, base - 100 * s, '#7a5560', 1, 3 * s);
    CIRC(x, cx + 23 * s, base - 98 * s, 24 * s, '#ffd98a', 0.42);
    CIRC(x, cx + 23 * s, base - 98 * s, 7 * s, '#fff0bc', 0.98);
  }
  function tower(x, cx, base, w, h, body, cap) {
    R(x, cx - w / 2, base - h, w, h, body);
    R(x, cx - w / 2 - 5, base - h - 10, w + 10, 12, cap);
    arch(x, cx - w * 0.22, base - h + 26, w * 0.44, 62, '#8a5f66', 0.85);
    arch(x, cx - w * 0.18, base - h * 0.52, w * 0.36, 46, '#8a5f66', 0.7);
    CIRC(x, cx, base - h - 34, 11, '#e8d9b8', 0.9);
    LINE(x, cx, base - h - 34, cx, base - h - 42, '#8a5f66', 0.9, 2);
    LINE(x, cx, base - h - 34, cx + 7, base - h - 30, '#8a5f66', 0.9, 2);
  }
  function spire(x, cx, top, w, h, c) { TRI(x, cx - w / 2, top, cx + w / 2, top, cx, top - h, c); CIRC(x, cx, top - h - 6, 5, '#e8c476'); }
  function dome(x, cx, base, w, h, c, rib) {
    x.fillStyle = c; x.beginPath(); x.moveTo(cx - w / 2, base);
    x.quadraticCurveTo(cx - w / 2, base - h, cx, base - h); x.quadraticCurveTo(cx + w / 2, base - h, cx + w / 2, base); x.closePath(); x.fill();
    if (rib) for (let i = -2; i <= 2; i++) LINE(x, cx + i * w * 0.18, base, cx + i * w * 0.05, base - h + 8, rib, 0.5, 2);
    R(x, cx - 3, base - h - 22, 6, 24, c); CIRC(x, cx, base - h - 28, 6, '#e8c476');
  }
  function papelString(x, x1, y1, x2, y2, sag, seed, al) {
    const cols = ['#e86a92', '#f2c14e', '#4fb3a9', '#8ab4e4', '#e88a4e', '#c88ade'];
    x.globalAlpha = al; x.strokeStyle = '#7d554e'; x.lineWidth = 1.6; x.beginPath();
    x.moveTo(x1, y1); x.quadraticCurveTo((x1 + x2) / 2, (y1 + y2) / 2 + sag * 2, x2, y2); x.stroke(); x.globalAlpha = 1;
    const n = Math.max(4, Math.floor(Math.hypot(x2 - x1, y2 - y1) / 34));
    for (let i = 1; i < n; i++) {
      const t = i / n, u = 1 - t;
      const px = u * u * x1 + 2 * u * t * (x1 + x2) / 2 + t * t * x2;
      const py = u * u * y1 + 2 * u * t * ((y1 + y2) / 2 + sag * 2) + t * t * y2;
      x.globalAlpha = al; x.fillStyle = cols[(i + seed) % cols.length]; x.beginPath();
      x.moveTo(px - 11, py); x.lineTo(px + 11, py); x.lineTo(px + 11, py + 20); x.lineTo(px, py + 27); x.lineTo(px - 11, py + 20); x.closePath(); x.fill();
      x.globalAlpha = al * 0.55; x.fillStyle = '#fff3e0'; x.beginPath(); x.arc(px, py + 10, 4, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1;
    }
  }

  /* ---------- Hitos (sprite 760 × 600, base en y = 560; paleta velada) ---------- */
  const STONE = '#e6c49e', STONE_D = '#bd8f70', CANTERA = '#dfa186', CANTERA_D = '#c4826a', DARK = '#6e4c55',
    ROOF = '#ab6c54', GOLD = '#ecca84', GREEN = '#74a868', JAC = '#b58fd0', CREAM = '#f4e2bc';   // V67: fondo menos saturado, no compite con Sofía
  const MARKS = {
    arcos(x) { // Arcos de Guadalajara + La Minerva
      for (const cx of [300, 470]) {
        R(x, cx - 62, 210, 124, 350, CANTERA); R(x, cx - 72, 192, 144, 22, CANTERA_D);
        arch(x, cx - 34, 300, 68, 260, '#9a6a70', 0.92);
        arch(x, cx - 16, 232, 32, 52, DARK, 0.8);
        R(x, cx - 62, 210, 10, 350, '#f4c49c', 0.5);
      }
      R(x, 368, 250, 34, 310, CANTERA_D); arch(x, 374, 300, 22, 90, DARK, 0.75);
      R(x, 96, 470, 120, 90, STONE_D); R(x, 86, 452, 140, 20, STONE);       // pedestal de la Minerva
      R(x, 146, 330, 20, 124, '#a8b89e');                                     // columna
      ELL(x, 156, 300, 17, 34, '#b8c8ac'); CIRC(x, 156, 258, 12, '#b8c8ac');  // figura
      LINE(x, 172, 238, 196, 356, '#93a586', 1, 5);                           // lanza
      ELL(x, 132, 318, 15, 24, '#9cae90');                                    // escudo
      tree(x, 640, 560, 1.05, JAC); tree(x, 60, 560, 0.8, GREEN);
    },
    colonias(x) { // casas de colonia, faroles y jacarandas
      const cols = ['#e8bc94', '#dca284', '#eed2a4', '#d29a8e', '#e6b48c'];
      let px = 30;
      for (let i = 0; i < 5; i++) {
        const w = 118 + hs(i, 3) * 40, h = 190 + hs(i, 5) * 130;
        R(x, px, 560 - h, w, h, cols[i % cols.length]);
        TRI(x, px - 8, 560 - h, px + w + 8, 560 - h, px + w / 2, 560 - h - 44, ROOF);
        windows(x, px + 6, 560 - h + 26, w - 12, h - 60, i * 31, 0.62, DARK, '#ffd98a');
        arch(x, px + w / 2 - 17, 560 - 84, 34, 84, DARK, 0.85);
        px += w + 14;
      }
      lamp(x, 150, 560, 1.15); lamp(x, 470, 560, 1.15); lamp(x, 690, 560, 1.0);
      tree(x, 300, 560, 1.1, JAC); tree(x, 610, 560, 0.95, JAC);
    },
    azoteas(x) { // azoteas con tinacos, tendederos y antenas
      let px = 10;
      for (let i = 0; i < 4; i++) {
        const w = 150 + hs(i, 9) * 60, top = 330 + hs(i, 11) * 90;
        R(x, px, top, w, 560 - top, ['#dcb08a', '#d09c80', '#e8c096', '#cc9a86'][i]);
        R(x, px - 4, top - 12, w + 8, 14, STONE_D);                            // pretil
        windows(x, px + 8, top + 30, w - 16, 560 - top - 60, i * 47, 0.45, DARK, '#ffd98a');
        const tx = px + 34 + hs(i, 13) * (w - 70);                             // tinaco
        R(x, tx - 20, top - 52, 5, 40, DARK); R(x, tx + 15, top - 52, 5, 40, DARK);
        ELL(x, tx, top - 72, 27, 30, '#8a8694'); R(x, tx - 16, top - 106, 32, 9, '#7d7a8a');
        LINE(x, px + w - 26, top - 10, px + w - 26, top - 96, DARK, 0.9, 3);   // antena
        LINE(x, px + w - 46, top - 78, px + w - 6, top - 78, DARK, 0.8, 2);
        LINE(x, px + w - 40, top - 60, px + w - 12, top - 60, DARK, 0.8, 2);
        px += w + 18;
      }
      for (let r = 0; r < 2; r++) {                                            // tendederos
        const y0 = 190 + r * 92;
        LINE(x, 40, y0, 720, y0 + 26, '#8a6a5c', 0.85, 2);
        const cols = ['#e86a92', '#f2e3c8', '#7ab5c9', '#f2c14e', '#e88a4e', '#9fc98a'];
        for (let i = 0; i < 9; i++) {
          const cx = 80 + i * 74, cy = y0 + 8 + Math.sin(i / 8 * Math.PI) * 22;
          R(x, cx - 17, cy, 34, 42 + (i % 3) * 9, cols[(i + r * 2) % cols.length], 0.92);
        }
      }
    },
    catedral(x) { // torres de la Catedral + Hospicio Cabañas
      R(x, 150, 360, 330, 200, STONE);
      for (let i = 0; i < 4; i++) arch(x, 178 + i * 76, 430, 44, 130, DARK, 0.8);
      dome(x, 315, 362, 150, 96, '#a3b394', '#849874');
      for (const cx of [196, 434]) {
        tower(x, cx, 560, 92, 330, STONE, STONE_D);
        spire(x, cx, 220, 104, 128, '#eec25e');                               // chapitel de azulejo amarillo
        R(x, cx - 30, 196, 60, 10, '#d9ac54', 0.8);
      }
      R(x, 512, 420, 228, 140, '#dec09c');                                     // Hospicio Cabañas: arcada larga
      TRI(x, 502, 420, 750, 420, 626, 372, ROOF);
      for (let i = 0; i < 5; i++) arch(x, 532 + i * 42, 462, 28, 98, DARK, 0.8);
      dome(x, 626, 376, 74, 52, '#bfae94', null);
      tree(x, 84, 560, 0.95, GREEN); tree(x, 716, 560, 0.8, JAC);
    },
    portales(x) { // Los Portales: arcada de cantera rosa
      R(x, 60, 300, 640, 260, CANTERA);
      R(x, 44, 272, 672, 30, CANTERA_D); R(x, 44, 302, 672, 8, '#f4c49c', 0.55);
      for (let i = 0; i < 6; i++) {
        const ax = 92 + i * 104;
        arch(x, ax, 356, 72, 204, '#96686a', 0.94);
        arch(x, ax + 12, 384, 48, 176, '#b07a72', 0.8);
        R(x, ax + 84, 330, 12, 230, CANTERA_D, 0.7);
      }
      windows(x, 90, 312, 580, 34, 91, 0.5, DARK, '#ffd98a');
      lamp(x, 120, 560, 1.1); lamp(x, 620, 560, 1.1);
      tree(x, 716, 560, 0.85, JAC);
    },
    basilica(x) { // Basílica de Zapopan
      R(x, 190, 380, 380, 180, '#dec09c');
      for (let i = 0; i < 5; i++) arch(x, 222 + i * 66, 452, 40, 108, DARK, 0.82);
      dome(x, 380, 382, 170, 118, '#a3b394', '#849874');
      LINE(x, 380, 232, 380, 196, GOLD, 1, 5); LINE(x, 364, 212, 396, 212, GOLD, 1, 5);
      for (const cx of [228, 532]) {
        tower(x, cx, 560, 84, 300, '#dec09c', STONE_D);
        spire(x, cx, 250, 96, 104, '#b98a68');
      }
      arch(x, 348, 428, 64, 132, '#8a5f66', 0.92);
      CIRC(x, 380, 398, 20, CREAM, 0.9);
      tree(x, 96, 560, 1.0, GREEN); tree(x, 664, 560, 1.0, JAC);
      lamp(x, 150, 560, 1.0); lamp(x, 590, 560, 1.0);
    },
    terminal(x) { // terminal / arcadas con camión
      R(x, 70, 320, 620, 240, '#dec09c');
      x.fillStyle = ROOF; x.beginPath(); x.moveTo(50, 320); x.quadraticCurveTo(380, 236, 710, 320); x.closePath(); x.fill();
      for (let i = 0; i < 7; i++) arch(x, 104 + i * 84, 386, 56, 174, '#8f6268', 0.92);
      R(x, 270, 282, 220, 40, '#96686a', 0.95);
      x.fillStyle = '#ffd98a'; x.font = '900 25px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('TERMINAL', 380, 303);
      R(x, 96, 470, 250, 66, '#ecd6ac'); R(x, 96, 470, 250, 16, '#d97a62');   // camión
      for (let i = 0; i < 5; i++) R(x, 112 + i * 46, 492, 34, 22, '#8aa4ae', 0.9);
      CIRC(x, 140, 542, 17, DARK); CIRC(x, 300, 542, 17, DARK);
      tree(x, 700, 560, 0.8, GREEN);
    },
    mercado(x) { // Mercado San Juan de Dios
      R(x, 90, 350, 580, 210, '#dcb08a');
      TRI(x, 70, 350, 690, 350, 380, 262, ROOF);
      dome(x, 380, 300, 130, 84, '#bfae94', '#a8947c');
      arch(x, 316, 386, 128, 174, '#8f6268', 0.95);
      arch(x, 336, 410, 88, 150, '#b07a72', 0.85);
      for (const ax of [130, 216, 492, 578]) arch(x, ax, 420, 58, 140, DARK, 0.82);
      R(x, 286, 330, 188, 34, '#96686a', 0.95);
      x.fillStyle = '#ffd98a'; x.font = '900 19px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('MERCADO', 380, 348);
      const cols = ['#e88a72', '#f0bc5e', '#8abc92', '#e8aac6'];
      for (let i = 0; i < 6; i++) {                                            // toldos de puestos
        const ax = 70 + i * 108;
        x.fillStyle = cols[i % cols.length]; x.globalAlpha = 0.9; x.beginPath();
        x.moveTo(ax, 512); x.lineTo(ax + 92, 512); x.lineTo(ax + 80, 478); x.lineTo(ax + 12, 478); x.closePath(); x.fill(); x.globalAlpha = 1;
        R(x, ax + 8, 512, 76, 48, '#a87a64', 0.9);
      }
    },
    parque(x) { // Parque Metropolitano: lago, árboles y skyline
      ELL(x, 380, 512, 330, 52, '#9cc8d4', 0.9);
      ELL(x, 380, 504, 300, 40, '#c8e4e0', 0.75);
      for (let i = 0; i < 9; i++) LINE(x, 130 + i * 62, 500 + (i % 3) * 14, 176 + i * 62, 500 + (i % 3) * 14, '#ffe9b0', 0.5, 3);
      for (let i = 0; i < 7; i++) {
        const cx = 70 + i * 104, s = 0.85 + hs(i, 17) * 0.55;
        tree(x, cx, 486, s, i % 3 === 1 ? JAC : (i % 2 ? '#97bc7c' : GREEN));
      }
      x.fillStyle = '#eed2a4'; x.beginPath();                                  // andador curvo
      x.moveTo(300, 560); x.quadraticCurveTo(360, 500, 330, 462); x.lineTo(392, 462); x.quadraticCurveTo(430, 506, 486, 560); x.closePath(); x.fill();
      lamp(x, 180, 540, 0.95); lamp(x, 580, 540, 0.95);
    },
    tlaque(x) { // Tlaquepaque: fachadas de colores y papel picado
      const cols = ['#ea9a84', '#f0bc5e', '#96c8a4', '#e8aac6', '#aabce0', '#e88a72'];
      let px = 26;
      for (let i = 0; i < 6; i++) {
        const w = 104 + hs(i, 19) * 26, h = 220 + hs(i, 23) * 90;
        R(x, px, 560 - h, w, h, cols[i]);
        R(x, px - 5, 560 - h - 14, w + 10, 16, '#b07a62');
        arch(x, px + w / 2 - 20, 560 - 118, 40, 118, DARK, 0.85);
        windows(x, px + 8, 560 - h + 24, w - 16, 90, i * 61, 0.42, DARK, '#ffe9b0');
        px += w + 12;
      }
      papelString(x, 30, 150, 730, 118, 46, 1, 0.95);
      papelString(x, 60, 238, 700, 262, 40, 3, 0.9);
      for (const cx of [170, 400, 620]) {                                      // sombrillas del callejón
        LINE(x, cx, 560, cx, 486, DARK, 0.9, 4);
        x.fillStyle = cols[(cx / 10 | 0) % cols.length]; x.globalAlpha = 0.92; x.beginPath();
        x.arc(cx, 488, 56, Math.PI, 0); x.closePath(); x.fill(); x.globalAlpha = 1;
      }
    },
    tren(x) { // estación elevada del tren ligero (el tren pasa animado en drawBand)
      for (const px of [110, 330, 550]) { R(x, px, 330, 26, 230, '#ab9c90'); R(x, px - 14, 330, 54, 16, '#9a8d84'); }
      R(x, 30, 306, 700, 26, '#bfb0a2'); R(x, 30, 306, 700, 7, '#d3c4b4');
      R(x, 150, 196, 460, 18, '#a87f6e');                                      // marquesina
      for (const px of [176, 330, 484, 584]) R(x, px, 214, 10, 92, '#9a8d84');
      R(x, 292, 232, 176, 38, '#a8325a', 0.95);
      x.fillStyle = '#ffe9b0'; x.font = '900 21px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('TREN LIGERO', 380, 252);
      tree(x, 70, 560, 0.9, JAC); tree(x, 694, 560, 0.9, GREEN);
      lamp(x, 210, 560, 1.0); lamp(x, 530, 560, 1.0);
    },
    barranca(x) { // Barranca: capas verdes y río
      const layers = [['#a9c48e', 250], ['#93b982', 330], ['#7fae72', 420], ['#6f9a64', 500]];
      layers.forEach(([c, top], li) => {
        x.fillStyle = c; x.beginPath(); x.moveTo(0, 560); x.lineTo(0, top + 60);
        for (let px = 0; px <= 760; px += 76) x.lineTo(px, top + Math.sin(px * 0.011 + li * 2.1) * 42 + hs(px, li) * 26);
        x.lineTo(760, 560); x.closePath(); x.fill();
      });
      x.strokeStyle = '#c8e4e0'; x.lineWidth = 17; x.globalAlpha = 0.85; x.beginPath();  // río
      x.moveTo(120, 560); x.quadraticCurveTo(330, 470, 430, 402); x.quadraticCurveTo(520, 342, 640, 300); x.stroke(); x.globalAlpha = 1;
      for (let i = 0; i < 12; i++) {                                           // agaves
        const cx = 50 + i * 62, cy = 548 - (i % 3) * 16;
        for (let l = -2; l <= 2; l++) LINE(x, cx, cy, cx + l * 11, cy - 34 + Math.abs(l) * 7, '#7fb08a', 0.95, 4);
      }
      tree(x, 660, 470, 0.85, GREEN); tree(x, 96, 500, 0.75, GREEN);
    },
    plaza(x) { // Rotonda + Teatro Degollado + jacarandas doradas
      R(x, 330, 330, 340, 230, CREAM);                                         // Teatro Degollado
      TRI(x, 316, 330, 684, 330, 500, 238, '#ecd6ac');
      CIRC(x, 500, 300, 17, GOLD, 0.85);
      for (let i = 0; i < 8; i++) {
        const cx = 356 + i * 41;
        R(x, cx, 344, 15, 196, '#f6e8c4'); R(x, cx - 3, 336, 21, 12, STONE_D);
      }
      R(x, 330, 540, 340, 20, STONE_D);
      ELL(x, 168, 470, 118, 26, STONE_D, 0.9);                                 // Rotonda: anillo de columnas
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.08 + i * 0.105), cx = 168 + Math.cos(a) * 104, cy = 470 - Math.sin(a) * 22;
        R(x, cx - 6, cy - 118, 12, 118, CREAM); R(x, cx - 9, cy - 128, 18, 12, STONE_D);
      }
      ELL(x, 168, 336, 112, 20, '#ecd6ac', 0.95);
      dome(x, 168, 338, 84, 56, '#bfae94', null);
      tree(x, 716, 560, 1.15, JAC); tree(x, 52, 560, 0.95, JAC); tree(x, 286, 560, 0.8, JAC);
      papelString(x, 40, 130, 720, 104, 42, 2, 0.9);
    }
  };
  const markSprite = (kind) => sprite('mark:' + kind, 760, 600, (x) => { if (MARKS[kind]) MARKS[kind](x); });

  /* ---------- Capas repetibles (sin espejo: el borde derecho continúa en el izquierdo) ---------- */
  function skylineSprite() {
    return sprite('skyline', 1024, 280, (x, w, h) => {
      let px = -20, i = 0;
      while (px < w + 20) {
        const bw = 52 + hs(i, 29) * 84, bh = 90 + hs(i, 31) * 165;
        R(x, px, h - bh, bw, bh, i % 3 ? '#bd8a80' : '#ad7d8c', 0.92);
        if (hs(i, 37) < 0.4) R(x, px + bw * 0.42, h - bh - 26, 5, 26, '#c28d9c', 0.9);
        if (hs(i, 41) < 0.3) ELL(x, px + bw / 2, h - bh - 4, bw * 0.3, 17, '#c28d9c', 0.9);
        if (hs(i, 39) < 0.22) { // torre de iglesia con aguja entre los edificios
          const tx2 = px + bw * (0.25 + hs(i, 40) * 0.5);
          R(x, tx2 - 11, h - bh - 74, 22, 74, '#d8a08e', 0.95);
          TRI(x, tx2 - 15, h - bh - 74, tx2 + 15, h - bh - 74, tx2, h - bh - 116, '#b8766a', 0.95);
          CIRC(x, tx2, h - bh - 122, 4, '#f0cd7e', 0.95);
          arch(x, tx2 - 6, h - bh - 62, 12, 30, '#8a5f66', 0.85);
        }
        windows(x, px + 4, h - bh + 12, bw - 8, bh - 24, i * 83, 0.62, '#9a6a72', '#ffe2a0');
        px += bw + 6 + hs(i, 43) * 22; i++;
      }
    });
  }
  function nearSprite(kind) {
    return sprite('near:' + kind, 1024, 300, (x, w, h) => {
      if (kind === 'trees') {
        for (let i = 0; i < 11; i++) tree(x, 30 + i * 96, h, 0.95 + hs(i, 61) * 0.6, i % 3 === 1 ? JAC : (i % 2 ? '#84ac6e' : '#7ba468'));
        R(x, 0, h - 26, w, 26, '#6f9a64', 0.9);
      } else if (kind === 'cliff') {
        x.fillStyle = '#6f9a64'; x.beginPath(); x.moveTo(0, h);
        for (let px = 0; px <= w; px += 64) x.lineTo(px, 120 + Math.sin(px * 0.008) * 58 + hs(px, 67) * 34);
        x.lineTo(w, h); x.closePath(); x.fill();
        for (let i = 0; i < 16; i++) tree(x, 26 + i * 64, 190 + hs(i, 71) * 70, 0.55 + hs(i, 73) * 0.4, '#7ba468');
      } else if (kind === 'columns') { // andén del tren ligero: marquesina, pilares de cantera, letreros y bancas
        R(x, 0, 96, w, h - 96, '#b08a68', 0.9);                                   // muro del andén
        for (let i = 0; i < 16; i++) R(x, i * 64, 96, 2, h - 96, '#a87f66', 0.5); // juntas del muro
        for (let i = 0; i < 6; i++) {
          const px = 40 + i * 176;
          R(x, px - 6, 60, 36, h - 60, '#b98a6c', 0.98); R(x, px - 18, 44, 60, 18, '#9a6f58', 0.98);
          R(x, px - 6, 60, 7, h - 60, '#eec39c', 0.55);                            // luz dorada en el pilar
          arch(x, px + 2, 120, 20, 64, '#6e4453', 0.55);                           // nicho en el pilar
        }
        R(x, 0, 26, w, 20, '#8a5f58', 0.98); R(x, 0, 46, w, 6, '#f0cd7e', 0.85);   // marquesina con filo dorado
        for (let i = 0; i < 4; i++) {                                              // letreros de estación
          const sx2 = 90 + i * 256;
          R(x, sx2, 58, 104, 30, '#7a3b4a', 0.95); R(x, sx2 + 8, 68, 88, 4, '#ffe2a0', 0.9);
          R(x, sx2 + 8, 76, 56, 4, '#ffe2a0', 0.65);
        }
        for (let i = 0; i < 8; i++) lamp(x, 90 + i * 128, h, 0.8);
        for (let i = 0; i < 5; i++) { const bx2 = 60 + i * 205; R(x, bx2, h - 34, 76, 8, '#7d554e', 0.95); R(x, bx2 + 6, h - 26, 8, 26, '#6e4453', 0.95); R(x, bx2 + 62, h - 26, 8, 26, '#6e4453', 0.95); }
      } else if (kind === 'awnings') {
        const cols = ['#e08a72', '#ecbc62', '#8abc92', '#d99abe', '#9cadd4'];
        for (let i = 0; i < 8; i++) {
          const ax = i * 132 - 10;
          R(x, ax + 8, 150, 116, h - 150, '#a87a64', 0.95);
          x.fillStyle = cols[i % cols.length]; x.globalAlpha = 0.95; x.beginPath();
          x.moveTo(ax, 158); x.lineTo(ax + 132, 158); x.lineTo(ax + 116, 112); x.lineTo(ax + 16, 112); x.closePath(); x.fill(); x.globalAlpha = 1;
          for (let sIdx = 0; sIdx < 5; sIdx++) ELL(x, ax + 16 + sIdx * 26, 160, 13, 9, cols[i % cols.length], 0.95);
        }
      } else if (kind === 'arches') { // portales de cantera: arcos con columna soleada, sombra interior y macetas
        R(x, 0, 120, w, h - 120, '#c98a64', 0.97);
        for (let i = 0; i < 8; i++) {
          const ax = 26 + i * 128;
          arch(x, ax, 158, 76, h - 158, '#7a4a56', 0.95);
          arch(x, ax + 9, 172, 58, h - 172, '#5f3a48', 0.9);                       // fondo en sombra
          R(x, ax - 12, 150, 12, h - 150, '#e8b48c', 0.95);                        // columna con luz
          R(x, ax + 76, 150, 10, h - 150, '#b87a62', 0.95);                        // columna en sombra
          ELL(x, ax + 38, h - 12, 24, 13, '#6fa85e', 0.9);                         // maceta con planta
          CIRC(x, ax + 26, h - 22, 5, '#e86a92', 0.9); CIRC(x, ax + 50, h - 20, 5, '#f2c14e', 0.9);
        }
        R(x, 0, 104, w, 18, '#d69a6e', 0.97); R(x, 0, 104, w, 4, '#f6d9ae', 0.9);
        windows(x, 10, 128, w - 20, 26, 97, 0.6, DARK, '#ffe2a0');
      } else { // roofs: azoteas cercanas irregulares con tinacos
        let px = -16, i = 0;
        while (px < w + 16) {
          const bw = 120 + hs(i, 79) * 110, top = 96 + hs(i, 83) * 92;
          R(x, px, top, bw, h - top, i % 2 ? '#a8745c' : '#b98a6c', 0.96);
          TRI(x, px - 6, top, px + bw + 6, top, px + bw / 2, top - 30 - hs(i, 89) * 22, '#a85f4a', 0.97);
          R(x, px, top, bw, 7, '#eec39c', 0.8);                                    // parapeto soleado
          for (let tIdx = 0; tIdx < 4; tIdx++) ELL(x, px + 16 + hs(i * 7 + tIdx, 91) * (bw - 32), top - 4, 13, 8, tIdx % 2 ? '#6fa85e' : '#c084e0', 0.85);
          windows(x, px + 8, top + 22, bw - 16, h - top - 40, i * 101, 0.55, '#8a5f66', '#ffd98a');
          if (hs(i, 97) < 0.55) { const tx = px + 30 + hs(i, 103) * (bw - 60); ELL(x, tx, top - 26, 19, 22, '#7d7a8a', 0.95); R(x, tx - 12, top - 52, 24, 7, '#655f70', 0.95); }
          px += bw + 10; i++;
        }
      }
    });
  }
  /* V68.1 · Capa media rica (mosaico 1024 × 512, envuelto en x como skyline/near).
     Causa del defecto: en los tramos con panel pintado (centro, portales) el fondo procedural solo se
     ve en los sectores laterales jugables, y ahí era cielo beige casi vacío: skyline y capa cercana
     ocupaban solo el tercio bajo a alfa 0,62 y el hito quedaba tras el panel. Esta capa de fachadas
     coloniales densas (o ladera verde / andén según la zona) llena el alto con la misma riqueza que
     el panel, sin repetir el arte pintado — sus cornisas serían pisos falsos en el sector lateral —.
     Colores velados y sin bordes superiores claros largos: no compite con Sofía ni promete piso. */
  function glowSprite() {
    return sprite('glow', 256, 256, (x) => {
      const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.addColorStop(0, 'rgba(255,226,170,0.9)'); g.addColorStop(0.35, 'rgba(255,196,130,0.42)'); g.addColorStop(1, 'rgba(255,180,120,0)');
      x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    });
  }
  function shadowSprite() {
    return sprite('shadow', 128, 128, (x) => {
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(24,12,16,0.85)'); g.addColorStop(0.55, 'rgba(24,12,16,0.45)'); g.addColorStop(1, 'rgba(24,12,16,0)');
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    });
  }
  function papelSprite() {
    return sprite('papel', 640, 150, (x) => {
      papelString(x, 6, 16, 634, 34, 52, 0, 0.95);
      papelString(x, 40, 74, 600, 58, 40, 2, 0.8);
    });
  }
  function branchSprite() {
    return sprite('branch', 380, 260, (x) => {
      x.strokeStyle = '#7d554e'; x.lineCap = 'round';
      for (const [x2, y2, lw] of [[330, 120, 13], [290, 60, 9], [350, 190, 8], [220, 34, 6]]) {
        x.lineWidth = lw; x.beginPath(); x.moveTo(-6, 6); x.quadraticCurveTo(x2 * 0.45, y2 * 0.4, x2, y2); x.stroke();
      }
      for (let i = 0; i < 34; i++) {
        const cx = 40 + hs(i, 107) * 320, cy = 14 + hs(i, 109) * 190, r = 17 + hs(i, 113) * 30;
        ELL(x, cx, cy, r, r * 0.62, i % 3 ? JAC : '#b088d4', 0.72);
      }
      for (let i = 0; i < 22; i++) CIRC(x, 50 + hs(i, 127) * 310, 30 + hs(i, 131) * 190, 3.2, '#f4dcff', 0.8);
    });
  }

  /* ---------- Dibujo de la franja (fondo del tramo) ---------- */
  function drawTile(ctx, im, clip, top, h, offsetX, alpha) {
    if (!im || h <= 0) return;
    const tw = im.width * h / im.height;
    let start = clip.x1 + (((offsetX - clip.x1) % tw) + tw) % tw - tw;
    ctx.globalAlpha = alpha;
    for (let x = start; x < clip.x2; x += tw) ctx.drawImage(im, x, top, tw + 1, h);
    ctx.globalAlpha = 1;
  }
  /* V72: fuera el tren decorativo de fondo (alfa 0,42, ciclo 17 s): en la estación los únicos
     trenes son los de las vías, de frente y peligrosos. El fondo es la elevación lateral. */
  /* ---------- V71 · Imagen propia del tramo como capa principal ----------
     Cada tramo ya tenía su pintura (basílica, plaza de noche, parque, barranca…) y drawBand la
     sustituía por fachadas procedurales que tapaban cielo e hito y creaban pisos falsos. Ahora la
     imagen propia manda: se procesa UNA vez (desaturada y oscurecida hacia abajo para que Sofía y
     las plataformas se lean) y por cuadro es un solo drawImage con paralaje lento. Lo procedural
     queda como cielo de zona, suelo del pie, ambiente y respaldo completo si la imagen no cargó. */
  /** V116.4 · Revela la pintura de un tramo (color de su hora, luces y orillas) sobre un lienzo de W × H. Aparte de
      processedImage para poder hacerlo por tiras: revelar de un golpe 4,6 Mpx congelaba el teléfono al cambiar de tramo. */
  function revela(x, im, zone, W, H) {
    /* V90 Colonias: la foto del apagón era la más oscura del juego (entrada lum 51).
       Solo en este tramo se levanta más y se hornea el resplandor cálido de la colonia
       (ventanas/faroles sobre el horizonte); el resto de la noche conserva su 1.14. */
    // V91: la foto de la plaza era la más oscura tras Colonias (entrada lum 56, oscuro 42 %); solo este tramo se levanta.
    try { x.filter = zone.centroViva ? 'saturate(1.12) brightness(1.01) contrast(1.06)' : zone.apagon ? 'saturate(1.10) brightness(1.72) contrast(1.01)' : zone.plazaViva ? 'saturate(1.12) brightness(1.62) contrast(1.01)' : zone.zapopanViva ? 'saturate(1.10) brightness(1.40) contrast(1.01)' : zone.night ? 'saturate(1.06) brightness(1.22) contrast(1.02)' : 'saturate(1.08) brightness(1.00) contrast(1.04)'; } catch (e) { /* sin filter: el velo de abajo separa igual */ }
    x.drawImage(im, 0, 0, W, H);
    try { x.filter = 'none'; } catch (e) {}
    if (true) {   // V110 pulido total: lift de hora para TODOS los tramos, no solo los *Viva
      const lift = x.createLinearGradient(0, 0, 0, H);
      if (zone.centroViva) {                                 // V109 Centro vivo: cielo dorado, cantera rosa y plaza cálida (el panel ya era rico; lo lavaba el proceso de día y el cuerpo invasor)
        lift.addColorStop(0, 'rgba(110,160,220,0.10)');    // cielo azul de mañana sobre las torres
        lift.addColorStop(0.40, 'rgba(255,190,120,0.14)'); // hora dorada sobre la cantera rosa
        lift.addColorStop(0.70, 'rgba(230,130,100,0.12)'); // Degollado/Rotonda cálidos
        lift.addColorStop(1, 'rgba(160,90,70,0.10)');      // plaza sin velo menta
      } else if (zone.zapopanViva) {                               // V92 Zapopan vivo: índigo, rosa del anochecer y cálido de la Basílica iluminada
        lift.addColorStop(0, 'rgba(100,112,205,0.22)');    // cielo índigo vivo, no negro
        lift.addColorStop(0.42, 'rgba(205,130,150,0.18)'); // rosa del anochecer sobre las torres
        lift.addColorStop(0.66, 'rgba(255,196,130,0.28)'); // resplandor cálido de la Basílica y los faroles
        lift.addColorStop(1, 'rgba(165,110,130,0.22)');    // la masa de árboles deja de ser hueco negro
      } else if (zone.plazaViva) {                                 // V91 plaza viva: índigo, lila de jacaranda y cálido del Degollado/faroles
        lift.addColorStop(0, 'rgba(105,120,210,0.28)');    // V98 cielo índigo vivo, no negro
        lift.addColorStop(0.42, 'rgba(170,130,205,0.20)'); // copas de jacaranda en flor
        lift.addColorStop(0.66, 'rgba(255,190,125,0.33)'); // resplandor cálido de faroles y cantera
        lift.addColorStop(1, 'rgba(150,105,165,0.27)');    // V98 el tercio bajo deja de ser hueco negro (banda 80-90 % lum 70,2)
      } else if (zone.apagon) {
        lift.addColorStop(0, 'rgba(110,124,205,0.28)');    // cielo índigo vivo, no negro
        lift.addColorStop(0.45, 'rgba(165,125,185,0.16)');
        lift.addColorStop(0.68, 'rgba(255,182,116,0.34)'); // resplandor cálido de casas/faroles
        lift.addColorStop(1, 'rgba(150,105,135,0.24)');    // V97 el tercio bajo deja de ser hueco negro (era la banda 80-90 % más oscura tras el HUD)
      } else if (zone.night) {                               // V110 noche generica viva (barranca/anden): indigo y calido sin lavar la noche
        lift.addColorStop(0, 'rgba(90,110,190,0.20)');
        lift.addColorStop(0.55, 'rgba(150,120,170,0.12)');
        lift.addColorStop(1, 'rgba(255,190,130,0.16)');
      } else {                                               // V110 dia/anochecer vivo: el proceso viejo desaturaba a 0.78 y oscurecia a 0.92 (Tlaquepaque sat 24, lo mas gris)
        lift.addColorStop(0, 'rgba(120,170,225,0.10)');    // cielo de la hora
        lift.addColorStop(0.45, 'rgba(255,195,130,0.13)'); // hora dorada sobre cantera y teja
        lift.addColorStop(1, 'rgba(230,140,105,0.10)');    // suelo calido, sin velo gris
      }
      x.fillStyle = lift; x.fillRect(0, 0, W, H);
    }
    // Oscurecer hacia abajo y viñeta lateral: el fondo no compite con la ruta ni promete piso.
    const g = x.createLinearGradient(0, H * 0.35, 0, H);
    g.addColorStop(0, 'rgba(18,12,24,0)'); g.addColorStop(1, 'rgba(18,12,24,0.06)');   // V110 menos oscurecimiento al pie en todos los tramos
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const v = x.createLinearGradient(0, 0, W, 0);
    const va = (zone.apagon || zone.plazaViva || zone.zapopanViva || zone.centroViva) ? 'rgba(14,10,22,0.04)' : 'rgba(14,10,22,0.08)';
    v.addColorStop(0, va); v.addColorStop(0.18, 'rgba(14,10,22,0)');
    v.addColorStop(0.82, 'rgba(14,10,22,0)'); v.addColorStop(1, va);
    x.fillStyle = v; x.fillRect(0, 0, W, H);
  }
  const imgCache = new Map();
  function processedImage(im, src, zone) {
    if (!im || !im.naturalWidth) return null;
    const key = src + '|' + (zone.apagon ? 'a' : zone.plazaViva ? 'p' : zone.zapopanViva ? 'z' : zone.centroViva ? 'c' : zone.night ? 'n' : 'd');   // V90 apagón / V91 plaza / V92 Zapopan procesan aparte
    if (imgCache.has(key)) { const hit = imgCache.get(key); imgCache.delete(key); imgCache.set(key, hit); return hit; }
    let out = null;
    if (doc && doc.createElement) {
      // V116.2 · A su tamaño real (tope 4,6 Mpx). Antes se reducía a 900 px de ancho y luego se estiraba hasta 3,2 veces:
      // los fondos pintados de toda la ciudad salían borrosos.
      const scale = Math.min(1, Math.sqrt(4600000 / (im.naturalWidth * im.naturalHeight)));
      const cv = doc.createElement('canvas');
      cv.width = Math.max(2, Math.round(im.naturalWidth * scale));
      cv.height = Math.max(2, Math.round(im.naturalHeight * scale));
      const x = cv.getContext && cv.getContext('2d');
      if (x) {
        revela(x, im, zone, cv.width, cv.height);
        out = cv;
      }
    }
    // A lo más tres fondos procesados a la vez (el de aquí y los vecinos): a tamaño real pesan 6–18 MB cada uno.
    while (imgCache.size > 2) imgCache.delete(imgCache.keys().next().value);
    if (out) out.fija = true;   // V116.4
    imgCache.set(key, out);
    return out;
  }
  /* Suelo del pie de pantalla por zona (mosaico cacheado 512 × 160, envuelto en x): la salida nunca
     termina en calle negra ni en banda plana; es textura oscura, sin borde superior claro. */
  function groundSprite(kind) {
    return sprite('ground:' + kind, 512, 160, (x, w, h) => {
      const base = { plaza: '#6a5462', plaza_noche: '#94748c', zapopan: '#7d5f66', calle: '#33303a', calle_noche: '#716478', azotea: '#5a4038', mercado: '#5f4a40', parque: '#3d5a3a', anden: '#3a4148', barranca: '#40543a' }[kind] || '#403842';
      R(x, 0, 0, w, h, base);
      if (kind === 'plaza' || kind === 'plaza_noche' || kind === 'zapopan' || kind === 'mercado') {  // adoquín con reflejo de farol
        const pn = kind === 'plaza_noche', zp = kind === 'zapopan';   // V91 lila plaza; V92 cantera rosada de la Plaza de las Américas
        for (let ry = 0; ry < 6; ry++) for (let rx = 0; rx < 9; rx++) {
          const px = rx * 60 + (ry % 2) * 30 - 20, py = 12 + ry * 26;
          ELL(x, px + 26, py + 10, 27, 11, pn ? (ry % 2 ? '#a08098' : '#b294a8') : zp ? (ry % 2 ? '#9c7a7c' : '#ac8a88') : (ry % 2 ? '#7d6470' : '#8a707c'), 0.85);
          ELL(x, px + 20, py + 6, 12, 4, pn ? '#bc98ae' : zp ? '#c09a94' : '#8a6a72', 0.5);
        }
        for (let i = 0; i < 7; i++) ELL(x, 40 + i * 72, 34 + (i % 3) * 34, pn ? 38 : 26, pn ? 8 : 6, '#ffd98a', pn ? 0.38 : zp ? 0.26 : 0.16); // V95 reflejo de farol en el adoquin de la plaza
        if (kind === 'plaza' || pn || zp) for (let i = 0; i < (pn || zp ? 44 : 26); i++) CIRC(x, hs(i, 401) * w, 16 + hs(i, 403) * 120, pn ? 3.4 : 2.6, zp ? '#e8b8c8' : pn ? '#dcb8f2' : '#c9a0e0', (pn || zp) ? 0.8 : 0.55); // V95 alfombra de pétalos de jacaranda legible en el pie
      } else if (kind === 'calle' || kind === 'calle_noche') { // asfalto, guarnición y raya
        const noche = kind === 'calle_noche';                  // V90: calle de colonia viva de noche
        R(x, 0, 0, w, 16, noche ? '#9a8474' : '#6a5a52'); R(x, 0, 16, w, 5, '#c9a86a', 0.8);
        for (let i = 0; i < 130; i++) CIRC(x, hs(i, 405) * w, 26 + hs(i, 407) * 126, 1.8, i % 2 ? (noche ? '#655f74' : '#4a4652') : (noche ? '#3a3648' : '#26242e'), 0.7);
        for (let i = 0; i < 4; i++) R(x, 24 + i * 140, 92, 74, 7, '#d9c98a', noche ? 0.75 : 0.55);
        ELL(x, 150, 60, 70, 10, '#5a6a7a', 0.35); ELL(x, 400, 124, 84, 11, '#5a6a7a', 0.3);
        if (noche) {                                           // reflejo de farol y pétalos de jacaranda
          for (let i = 0; i < 5; i++) ELL(x, 50 + i * 104, 44 + (i % 3) * 38, 38, 8, '#ffd98a', 0.36); // V97 reflejo de farol legible en el asfalto
          for (let i = 0; i < 22; i++) CIRC(x, hs(i, 431) * w, 24 + hs(i, 433) * 124, 2.8, '#dcb8f2', 0.75);
          ELL(x, 270, 108, 72, 10, '#a8c8e8', 0.40);           // charco con luna
        }
      } else if (kind === 'anden') {                          // andén: azulejo, franja amarilla y vía
        for (let rx = 0; rx < 16; rx++) R(x, rx * 32 + 1, 4, 30, 62, rx % 2 ? '#4c565e' : '#454e56', 0.95);
        R(x, 0, 68, w, 12, '#d9b84a', 0.92);
        for (let rx = 0; rx < 32; rx++) CIRC(x, rx * 16 + 8, 74, 3.4, '#8a742e', 0.9);
        R(x, 0, 84, w, h - 84, '#22262c');
        for (let rx = 0; rx < 9; rx++) R(x, rx * 60 + 6, 96, 44, 10, '#4a3c30', 0.95);
        R(x, 0, 92, w, 5, '#9aa4ae', 0.95); R(x, 0, 122, w, 5, '#9aa4ae', 0.8);
      } else if (kind === 'parque' || kind === 'barranca') {  // pasto, andador y matas
        for (let i = 0; i < 60; i++) ELL(x, hs(i, 409) * w, 14 + hs(i, 411) * 136, 22 + hs(i, 413) * 26, 9, i % 3 ? '#4c6e44' : '#5d8452', 0.8);
        x.fillStyle = kind === 'parque' ? '#8a7a62' : '#6a5c4a'; x.beginPath();
        x.moveTo(196, h); x.quadraticCurveTo(240, 80, 228, 0); x.lineTo(292, 0); x.quadraticCurveTo(300, 84, 356, h); x.closePath(); x.fill();
        for (let i = 0; i < 34; i++) { const cx = hs(i, 415) * w, cy = 30 + hs(i, 417) * 118;
          for (let l = -2; l <= 2; l++) LINE(x, cx, cy, cx + l * 7, cy - 20 + Math.abs(l) * 4, '#6fa85e', 0.9, 3); }
        for (let i = 0; i < 18; i++) CIRC(x, hs(i, 419) * w, 22 + hs(i, 421) * 122, 3, i % 2 ? '#e86a92' : '#f2c14e', 0.8);
      } else {                                                // azotea: teja y pretil en sombra
        for (let ry = 0; ry < 6; ry++) for (let rx = 0; rx < 13; rx++) {
          x.fillStyle = (rx + ry) % 2 ? '#7a4c3e' : '#8a5846'; x.globalAlpha = 0.95; x.beginPath();
          x.arc(rx * 42 + (ry % 2) * 21, 18 + ry * 26, 21, 0, Math.PI); x.fill(); x.globalAlpha = 1;
        }
        R(x, 0, 0, w, 10, '#4c342c', 0.95);
      }
      const fade = x.createLinearGradient(0, 0, 0, 44);
      fade.addColorStop(0, kind === 'plaza_noche' ? 'rgba(10,8,18,0.24)' : kind === 'zapopan' ? 'rgba(10,8,18,0.30)' : kind === 'calle_noche' ? 'rgba(10,8,18,0.30)' : 'rgba(10,8,18,0.88)');   // V98 fade propio de la plaza
      fade.addColorStop(1, 'rgba(10,8,18,0)');   // V100: el fundido estaba comido por el comentario (banda sólida); el pie entra suave, sin borde duro
      x.fillStyle = fade; x.fillRect(0, 0, w, 44);
    });
  }
  function starSprite() {
    return sprite('stars', 512, 256, (x, w, h) => {
      for (let i = 0; i < 150; i++) {
        const cx = hs(i, 423) * w, cy = hs(i, 425) * h, r = 0.8 + hs(i, 427) * 1.7;
        CIRC(x, cx, cy, r, i % 5 ? '#e8ecff' : '#ffe9bc', 0.35 + hs(i, 429) * 0.6);
        if (i % 17 === 0) { LINE(x, cx - 6, cy, cx + 6, cy, '#e8ecff', 0.35, 1); LINE(x, cx, cy - 6, cx, cy + 6, '#e8ecff', 0.35, 1); }
      }
    });
  }
  /* Letrero de estación del metro (cacheado, texto al derecho siempre: nunca espejado). */
  function metroSignSprite() {
    return sprite('metro-sign', 360, 96, (x) => {
      R(x, 6, 10, 348, 66, '#8e2650', 0.98); R(x, 6, 10, 348, 8, '#f2c14e', 0.98);
      CIRC(x, 48, 48, 22, '#f8efdc', 1); CIRC(x, 48, 48, 17, '#8e2650', 1);
      x.fillStyle = '#ffffff'; x.font = '900 22px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('L3', 48, 49);
      x.textAlign = 'left'; x.font = '900 25px system-ui,sans-serif';
      x.fillText('LÍNEA 3 · GUADALAJARA', 84, 40);
      x.font = '700 15px system-ui,sans-serif'; x.fillStyle = '#ffd98a';
      x.fillText('CENTRO · ZAPOPAN · TLAQUEPAQUE', 84, 64);
      R(x, 168, 76, 8, 20, '#3a3f46'); R(x, 184, 76, 8, 20, '#3a3f46');
    });
  }
  /* V93 · Mapa de línea L3 (cacheado): panel claro con la línea magenta y sus
     estaciones como puntos, sin texto inventado que tape la ruta. */
  function metroMapSprite() {
    return sprite('metro-map', 360, 110, (x) => {
      R(x, 6, 8, 348, 84, '#f2ead8', 0.97); R(x, 6, 8, 348, 8, '#8e2650', 0.98);
      CIRC(x, 42, 50, 20, '#8e2650', 1);
      x.fillStyle = '#ffffff'; x.font = '900 19px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('L3', 42, 51);
      LINE(x, 78, 50, 336, 50, '#a02c5c', 1, 6);
      for (let i = 0; i < 9; i++) {
        const cx = 86 + i * 30;
        CIRC(x, cx, 50, i % 4 === 0 ? 9 : 7, '#f8efdc', 1);
        CIRC(x, cx, 50, i % 4 === 0 ? 9 : 7, '#8e2650', 0.0);
        x.strokeStyle = '#8e2650'; x.lineWidth = 3; x.beginPath(); x.arc(cx, 50, i % 4 === 0 ? 8 : 6, 0, Math.PI * 2); x.stroke();
        R(x, cx - 8, i % 2 ? 66 : 24, 16, 5, i % 2 ? '#7ba3ae' : '#e8b84e', 0.9);
      }
      R(x, 168, 92, 8, 18, '#3a3f46'); R(x, 184, 92, 8, 18, '#3a3f46');
    });
  }
  /* V93 · Cartel de estación abstracto: arcos de cantera, sol y jacaranda de
     Guadalajara como formas, sin texto legible inventado. */
  function metroPosterSprite() {
    return sprite('metro-poster', 220, 300, (x, w, h) => {
      R(x, 8, 8, w - 16, h - 16, '#f4e6cc', 0.96);
      const g = x.createLinearGradient(0, 16, 0, h - 40);
      g.addColorStop(0, '#a8c8d8'); g.addColorStop(0.55, '#f2c48d'); g.addColorStop(1, '#e58e7e');
      x.fillStyle = g; x.fillRect(18, 18, w - 36, h - 76);
      CIRC(x, w * 0.72, 74, 26, '#ffe9bc', 0.95);
      for (const cx of [66, 132]) {
        R(x, cx - 26, 96, 52, 150, '#dfa186'); R(x, cx - 30, 86, 60, 12, '#c4826a');
        arch(x, cx - 14, 130, 28, 116, '#9a6a70', 0.92);
      }
      ELL(x, 52, 96, 40, 24, '#b58fd0', 0.9); ELL(x, 168, 110, 34, 20, '#c9a0e0', 0.85);
      R(x, 18, h - 58, w - 36, 10, '#8e2650', 0.95);
      for (let i = 0; i < 5; i++) CIRC(x, 44 + i * 34, h - 34, 6, i % 2 ? '#e8b84e' : '#a02c5c', 0.95);
    });
  }
  /* V73 · METRO rehecho como la estación V72: elevación LATERAL del túnel (azulejo, columnas,
     bóveda, bandejas de cables, carteles) sin vías ni tren en perspectiva y sin diagonales que
     parezcan piso. V93 · ESTACIÓN VIVA LÍNEA 3 DE GUADALAJARA: azulejo claro de estación
     iluminada (no túnel genérico), franja magenta/dorada de la línea, letrero y mapa de línea
     alternando entre columnas, carteles abstractos tapatíos, banda táctil amarilla al pie de la
     pared y conos de luz de andén con pulso congelado en calma. Calidad baja: sin mapa, cartel
     ni banda táctil. Todo horizontal/vertical, en paralaje lento, tras la ruta. */
  /* V116 · Luces del Metro subterráneo sobre su background creado: tubos fluorescentes
     con halo y cono, un tubo con parpadeo sutil (congelado en calma), reflejo en el
     piso pulido y señalética L3 cada tanto (texto al derecho, sin tapar la ruta). */
  function drawMetroLights(ctx, o, clip, top, vw, vh, alpha, q) {
    if (o.adornos === false) return;   // V116.2: la estación pintada ya trae sus lámparas; tubos y letreros planos van solo si se piden
    const calm = !!o.calm || !!(REDUCED && REDUCED.matches);
    const T = calm ? 0 : (o.t || 0);
    const off = ((o.camCx * 0.5) % 300 + 300) % 300;
    let idx = Math.round((o.camCx * 0.5) / 300);
    for (let lx = clip.x1 - off - 80; lx < clip.x2 + 80; lx += 300, idx++) {
      const flick = (!calm && idx % 5 === 3) ? (Math.sin(T * 23 + idx) > 0.86 ? 0.35 : 1) : 1;   // un tubo parpadea de vez en cuando
      const pulse = calm ? 1 : 0.94 + 0.06 * Math.sin(T * 1.8 + idx);
      ctx.globalAlpha = alpha * 0.98 * flick; ctx.fillStyle = '#fff6dc';
      ctx.fillRect(lx, top + vh * 0.055, 150, 7);
      const glow = glowSprite();
      if (glow) { ctx.globalAlpha = alpha * 0.50 * pulse * flick; ctx.drawImage(glow, lx - 60, top - vh * 0.03, 270, 190); }
      const lg = ctx.createLinearGradient(0, top + vh * 0.07, 0, top + vh * 0.80);
      lg.addColorStop(0, 'rgba(255,240,195,0.20)'); lg.addColorStop(1, 'rgba(255,240,195,0)');
      ctx.globalAlpha = alpha * pulse * flick; ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(lx + 6, top + vh * 0.07); ctx.lineTo(lx + 144, top + vh * 0.07);
      ctx.lineTo(lx + 215, top + vh * 0.80); ctx.lineTo(lx - 65, top + vh * 0.80);
      ctx.closePath(); ctx.fill();
      if (q >= 0.62) {   // reflejo del tubo en el piso pulido del andén
        ctx.globalAlpha = alpha * 0.16 * flick; ctx.fillStyle = '#ffe9b0';
        ctx.beginPath(); ctx.ellipse(lx + 75, top + vh * 0.93, 95, 9, 0, 0, Math.PI * 2); ctx.fill();
      }
      if (idx % 4 === 0) {
        const sign = metroSignSprite();
        if (sign) { ctx.globalAlpha = alpha * 0.97; ctx.drawImage(sign, lx + 190, top + vh * 0.20, 216, 58); }
      } else if (idx % 4 === 2 && q >= 0.62) {
        const map = metroMapSprite();
        if (map) { ctx.globalAlpha = alpha * 0.97; ctx.drawImage(map, lx + 190, top + vh * 0.20, 216, 66); }
      }
    }
    ctx.globalAlpha = 1;
  }
  /* V116 · Barranca viva sobre su background creado (bosque, cascada y lago): luciérnagas
     entre los árboles y brillo ondulante del lago al pie. Determinista, sin tapar la ruta;
     en calma las luciérnagas quedan fijas y el lago no ondula. */
  function drawBarrancaViva(ctx, o, clip, top, vw, vh, alpha, q) {
    if (o.adornos === false) return;   // V116.2: con el fondo pintado a la vista, lo dibujado va solo si se pide en Opciones
    const calm = !!o.calm || !!(REDUCED && REDUCED.matches);
    const T = calm ? 0 : (o.t || 0);
    const n = q >= 0.72 ? 26 : q >= 0.62 ? 16 : 8;
    for (let i = 0; i < n; i++) {
      const bx = clip.x1 + ((hs(i, 701) * 1.2 - (o.camCx * 0.06) / Math.max(1, vw)) % 1 + 1) % 1 * vw;
      const by = top + vh * (0.30 + hs(i, 703) * 0.52) + (calm ? 0 : Math.sin(T * 0.9 + i * 1.7) * 9);
      const tw = calm ? 0.75 : 0.45 + 0.55 * Math.abs(Math.sin(T * 1.6 + i * 2.3));
      ctx.globalAlpha = alpha * 0.85 * tw; ctx.fillStyle = '#ffe98a';
      ctx.beginPath(); ctx.arc(bx, by, 2.1, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = alpha * 0.20 * tw;
      ctx.beginPath(); ctx.arc(bx, by, 6.5, 0, Math.PI * 2); ctx.fill();
    }
    if (q >= 0.62) {   // brillo del lago: vetas de luna que ondulan al pie
      for (let i = 0; i < 7; i++) {
        const ly = top + vh * (0.905 + i * 0.013);
        const lx = clip.x1 + ((hs(i, 707) * 1.1 - (o.camCx * 0.10) / Math.max(1, vw)) % 1 + 1) % 1 * vw;
        const wob = calm ? 0 : Math.sin(T * 1.4 + i * 1.9) * 14;
        ctx.globalAlpha = alpha * (0.30 - i * 0.03); ctx.fillStyle = '#bfe8ff';
        ctx.beginPath(); ctx.ellipse(lx + wob, ly, 46 - i * 4, 2.6, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
  function drawMetroTunnel(ctx, o, clip, top, vw, vh, alpha, q, hasOwn) {
    /* V116: con el background subterráneo creado, la pared procedural NO se pinta encima
       (solo capas verdaderas): quedan las luces fluorescentes con su cono, el parpadeo
       sutil de un tubo, los reflejos y la señalética L3. Sin imagen, respaldo completo. */
    if (hasOwn) { drawMetroLights(ctx, o, clip, top, vw, vh, alpha, q); return; }
    const W = clip.x2 - clip.x1, ceilH = vh * 0.12;
    const calm = !!o.calm || !!(REDUCED && REDUCED.matches);
    const T = calm ? 0 : (o.t || 0);
    const pulse = calm ? 1 : 0.94 + 0.06 * Math.sin(T * 1.8);
    // Pared de azulejo lateral clara de estación con hiladas y junta vertical alterna.
    const wall = ctx.createLinearGradient(0, top, 0, top + vh);
    wall.addColorStop(0, '#84adb9'); wall.addColorStop(0.55, '#739dab'); wall.addColorStop(1, '#648c9c'); // V114 estacion iluminada, no tunel oscuro
    ctx.globalAlpha = alpha; ctx.fillStyle = wall;
    ctx.fillRect(clip.x1, top, W, vh);
    const tileOff = ((o.camCx * 0.35) % 64 + 64) % 64;
    ctx.globalAlpha = alpha * 0.32; ctx.strokeStyle = '#40626e'; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let y = top + ceilH + 26; y < top + vh; y += 26) { ctx.moveTo(clip.x1, y); ctx.lineTo(clip.x2, y); }
    for (let x = clip.x1 - tileOff; x < clip.x2; x += 64) { ctx.moveTo(x, top + ceilH); ctx.lineTo(x, top + vh); }
    ctx.stroke();
    // Franja de la Línea 3 a media altura y zócalo solo al pie (no se juega ahí).
    ctx.globalAlpha = alpha * 0.95; ctx.fillStyle = '#a02c5c';
    ctx.fillRect(clip.x1, top + vh * 0.30, W, 22);
    ctx.globalAlpha = alpha * 0.95; ctx.fillStyle = '#f2c14e';
    ctx.fillRect(clip.x1, top + vh * 0.30, W, 3.5);
    ctx.fillRect(clip.x1, top + vh * 0.30 + 18.5, W, 3.5);
    ctx.globalAlpha = alpha * 0.5; ctx.fillStyle = '#2e4a54';
    ctx.fillRect(clip.x1, top + vh * 0.92, W, vh * 0.08);
    // Banda táctil amarilla al pie de la pared (identidad de andén, no es piso pisable).
    if (q >= 0.62) {
      ctx.globalAlpha = alpha * 0.55; ctx.fillStyle = '#f2c230';
      const tOff = ((o.camCx * 0.45) % 26 + 26) % 26;
      for (let x = clip.x1 - tOff; x < clip.x2; x += 26) {
        ctx.beginPath(); ctx.arc(x + 8, top + vh * 0.895, 4.2, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Bóveda: arcos laterales repetidos (semicírculos aplastados, sin fuga) + luminarias.
    ctx.globalAlpha = alpha * 0.97; ctx.fillStyle = '#2f4d59';
    ctx.fillRect(clip.x1, top, W, ceilH);
    const archOff = ((o.camCx * 0.45) % 340 + 340) % 340;
    ctx.globalAlpha = alpha * 0.85; ctx.strokeStyle = '#7fa5b2'; ctx.lineWidth = 7; ctx.beginPath();
    for (let x = clip.x1 - archOff - 170; x < clip.x2 + 170; x += 340) {
      ctx.moveTo(x, top + ceilH + 64);
      ctx.quadraticCurveTo(x + 170, top + ceilH - 58, x + 340, top + ceilH + 64);
    }
    ctx.stroke();
    const off = ((o.camCx * 0.5) % 230 + 230) % 230;
    for (let lx = clip.x1 - off - 60; lx < clip.x2 + 60; lx += 230) {
      ctx.globalAlpha = alpha * 0.98; ctx.fillStyle = '#f4fbff';
      ctx.fillRect(lx, top + ceilH * 0.42, 118, 7);
      const glow = glowSprite();
      if (glow) { ctx.globalAlpha = alpha * 0.48 * pulse; ctx.drawImage(glow, lx - 52, top + ceilH * 0.02, 224, 168); }
      // Cono de luz de andén: focos que aclaran la zona jugable, no la bóveda.
      const lg = ctx.createLinearGradient(0, top + ceilH, 0, top + vh * 0.82);
      lg.addColorStop(0, 'rgba(255,244,200,0.30)'); lg.addColorStop(1, 'rgba(255,244,200,0)');
      ctx.globalAlpha = alpha * pulse; ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(lx + 8, top + ceilH); ctx.lineTo(lx + 110, top + ceilH);
      ctx.lineTo(lx + 176, top + vh * 0.82); ctx.lineTo(lx - 58, top + vh * 0.82);
      ctx.closePath(); ctx.fill();
    }
    // Bandejas de cables horizontales bajo la bóveda (servicios, no piso).
    for (const fy of [0.17, 0.205]) {
      ctx.globalAlpha = alpha * 0.8; ctx.fillStyle = '#3d5f6c';
      ctx.fillRect(clip.x1, top + vh * fy, W, 5);
      ctx.globalAlpha = alpha * 0.6; ctx.fillStyle = '#9dbec9';
      ctx.fillRect(clip.x1, top + vh * fy, W, 1.6);
    }
    // Columnas de azulejo con franja y capitel, en paralaje medio: apoyos que se leen.
    const coff = ((o.camCx * 0.62) % 340 + 340) % 340;
    for (let lx = clip.x1 - coff - 80; lx < clip.x2 + 80; lx += 340) {
      ctx.globalAlpha = alpha * 0.95; ctx.fillStyle = '#7299a6';
      ctx.fillRect(lx, top + ceilH, 56, vh - ceilH);
      ctx.globalAlpha = alpha * 0.95; ctx.fillStyle = '#a02c5c';
      ctx.fillRect(lx, top + vh * 0.30, 56, 22);
      ctx.globalAlpha = alpha * 0.6; ctx.fillStyle = '#e2f0f4';
      ctx.fillRect(lx + 6, top + ceilH, 6, vh - ceilH);
      ctx.globalAlpha = alpha * 0.95; ctx.fillStyle = '#527b88';
      ctx.fillRect(lx - 6, top + ceilH, 68, 14);
      ctx.fillRect(lx - 6, top + vh * 0.88, 68, 14);
      // Entre columnas alternan letrero de estación y mapa de línea (texto al derecho);
      // el cartel abstracto va abajo solo con calidad suficiente.
      const idx = Math.round((lx + coff) / 340);
      const sign = metroSignSprite(), map = q >= 0.62 ? metroMapSprite() : null;
      // V114: letrero y mapa cada 4 columnas (antes cada columna: repetidos y cortados en la captura)
      if (idx % 4 === 0 && sign) {
        ctx.globalAlpha = alpha * 0.97;
        ctx.drawImage(sign, lx + 84, top + vh * 0.355, 216, 58);
      } else if (idx % 4 === 2 && map) {
        ctx.globalAlpha = alpha * 0.97;
        ctx.drawImage(map, lx + 84, top + vh * 0.345, 216, 66);
      }
      if (q >= 0.72) {
        const poster = metroPosterSprite();
        if (poster) {
          ctx.globalAlpha = alpha * 0.9;
          ctx.drawImage(poster, lx + 150, top + vh * 0.55, 92, 126);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  /* V90 · COLONIA VIVA EN EL APAGÓN (solo gdl_noche): el apagón se lee como colonia de
     noche habitada, no como hueco negro — ventanas cálidas escasas (veladora/foco), faroles
     de calle con halo, postes con cables cruzando el cielo y tinacos en el horizonte.
     Todo tras la ruta, en paralaje lento, sin prometer piso. Calidad baja: solo ventanas
     y faroles fijos; modo calma / reducir movimiento: pulso congelado. */
  function drawColoniasViva(ctx, o, clip, top, vw, vh, alpha, q) {
    if (o.adornos === false) return;   // V116.2: con el fondo pintado a la vista, lo dibujado va solo si se pide en Opciones
    const calm = !!o.calm || !!(REDUCED && REDUCED.matches);
    const T = calm ? 0 : (o.t || 0);
    const horizon = top + vh * 0.66;                            // banda de casas lejanas
    // Resplandor de la colonia sobre el horizonte y lavado índigo del cielo (noche viva).
    const hg = ctx.createLinearGradient(0, top, 0, horizon + vh * 0.18);
    hg.addColorStop(0, 'rgba(120,130,210,0.14)');
    hg.addColorStop(0.72, 'rgba(255,186,120,0.20)');
    hg.addColorStop(1, 'rgba(255,186,120,0)');
    ctx.globalAlpha = alpha; ctx.fillStyle = hg;
    ctx.fillRect(clip.x1, clip.y1, clip.x2 - clip.x1, horizon + vh * 0.18 - clip.y1);
    ctx.globalAlpha = 1;
    // Ventanas cálidas escasas en las casas del fondo (apagón: la mayoría apagadas).
    const wOff = ((o.camCx * 0.10) % 46 + 46) % 46;
    const col0 = Math.floor((o.camCx * 0.10) / 46);
    for (let i = -1; i < vw / 46 + 2; i++) {
      for (let j = 0; j < 3; j++) {
        const seed = col0 + i, lit = hs(seed * 3 + j, 503);
        if (lit > 0.40) continue;                              // V97 apagón habitado: ~2 de cada 5 con veladora/foco, la mayoría sigue apagada
        const wx = clip.x1 + i * 46 - wOff + 10 + hs(seed, 505 + j) * 18;
        const wy = horizon - 58 + j * 30 + hs(seed, 507 + j) * 10;
        const flick = (!calm && lit < 0.05) ? 0.72 + 0.28 * Math.sin(T * 9 + seed) : 1; // una veladora parpadea
        ctx.globalAlpha = alpha * 0.95 * flick; ctx.fillStyle = '#ffd9a0';
        ctx.fillRect(wx, wy, 11, 16);
        const glow = glowSprite();
        if (glow && q >= 0.72) { ctx.globalAlpha = alpha * 0.42 * flick; ctx.drawImage(glow, wx - 20, wy - 18, 52, 52); }
      }
    }
    ctx.globalAlpha = 1;
    if (q < 0.62) return;                                      // calidad baja: sin postes ni faroles
    // Postes de luz con cables en catenaria cruzando el cielo (identidad colonia; el cable
    // con corriente peligroso sigue siendo el obstáculo firmado en la ruta, no este fondo).
    const pOff = ((o.camCx * 0.22) % 380 + 380) % 380;
    const poleY = top + vh * 0.60, poleTop = top + vh * 0.20;
    ctx.strokeStyle = '#2c2840'; ctx.lineWidth = 3; ctx.globalAlpha = alpha * 0.85;
    for (let px = clip.x1 - pOff - 190; px < clip.x2 + 380; px += 380) {
      ctx.beginPath(); ctx.moveTo(px, poleY); ctx.lineTo(px, poleTop); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px - 26, poleTop + 12); ctx.lineTo(px + 26, poleTop + 12); ctx.stroke(); // cruceta
      ctx.strokeStyle = '#45406a'; ctx.lineWidth = 1.6;        // filo claro: el cable se lee contra el cielo
      for (const dy of [12, 30]) {
        ctx.beginPath(); ctx.moveTo(px - 26, poleTop + dy);
        ctx.quadraticCurveTo(px + 190, poleTop + dy + 46, px + 406, poleTop + dy); ctx.stroke();
      }
      ctx.strokeStyle = '#2c2840'; ctx.lineWidth = 3;
      /* V97 · Focos de la posada entre postes: la banda alta de la entrada (20-30 %)
         era masa oscura de fachada/cielo sin luz propia. Guirnalda cálida colgando del
         cable bajo, tras la ruta; titileo congelado en calma (T = 0). */
      for (let k = 1; k < 9; k++) {
        const t = k / 9, u = 1 - t;
        const fx = u * u * (px - 26) + 2 * u * t * (px + 190) + t * t * (px + 406);
        const fy = u * u * (poleTop + 30) + 2 * u * t * (poleTop + 76) + t * t * (poleTop + 30);
        const tw = calm ? 1 : 0.86 + 0.14 * Math.sin(T * 2.1 + k * 1.5 + px * 0.01);
        const fglow = glowSprite();
        if (fglow) { ctx.globalAlpha = alpha * 0.40 * tw; ctx.drawImage(fglow, fx - 19, fy - 15, 38, 38); }
        ctx.globalAlpha = alpha * 0.95 * tw; ctx.fillStyle = k % 3 ? '#ffd98a' : '#f2b8d8';
        ctx.beginPath(); ctx.arc(fx, fy + 5, 3.4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = alpha * 0.85;
      // Tinaco silueta sobre el horizonte entre postes.
      const tx = px + 190;
      ctx.globalAlpha = alpha * 0.55; ctx.fillStyle = '#3a3454';
      ctx.fillRect(tx - 17, horizon - 34, 34, 34);
      ctx.beginPath(); ctx.ellipse(tx, horizon - 34, 17, 6, 0, Math.PI, 0); ctx.fill();
      ctx.globalAlpha = alpha * 0.85;
    }
    // Faroles de calle en el horizonte con halo cálido (pulso suave, congelado en calma).
    const lOff = ((o.camCx * 0.30) % 260 + 260) % 260;
    for (let lx = clip.x1 - lOff - 130; lx < clip.x2 + 260; lx += 260) {   // V97 faroles más seguidos: la calle se lee habitada
      const ly = horizon + 6, pulse = calm ? 1 : 0.92 + 0.08 * Math.sin(T * 1.7 + lx * 0.01);
      ctx.strokeStyle = '#332e4c'; ctx.lineWidth = 3.4; ctx.globalAlpha = alpha * 0.9;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly - 74); ctx.lineTo(lx + 20, ly - 82); ctx.stroke();
      const glow = glowSprite();
      if (glow) { ctx.globalAlpha = alpha * 0.80 * pulse; ctx.drawImage(glow, lx + 20 - 64, ly - 82 - 64, 128, 128); }
      ctx.globalAlpha = alpha * 0.98; ctx.fillStyle = '#fff0bc';
      ctx.beginPath(); ctx.arc(lx + 20, ly - 82, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = alpha * 0.30 * pulse; ctx.fillStyle = '#ffd98a';   // charco de luz al pie
      ctx.beginPath(); ctx.ellipse(lx + 20, ly + 4, 64, 9, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }


  /* V91 · PLAZA VIVA DE NOCHE (solo plaza_jacarandas): la plaza final se lee como plaza
     tapatía habitada — faroles clásicos con halo y charco de luz, guirnalda de focos entre
     faroles, bancas en el horizonte y pétalos de jacaranda cayendo — sin lavar la noche ni
     prometer piso: todo tras la ruta, en paralaje lento. Calidad baja: solo faroles fijos;
     modo calma / reducir movimiento: pulso y pétalos congelados. */
  function drawPlazaViva(ctx, o, clip, top, vw, vh, alpha, q) {
    if (o.adornos === false) return;   // V116.2: con el fondo pintado a la vista, lo dibujado va solo si se pide en Opciones
    const calm = !!o.calm || !!(REDUCED && REDUCED.matches);
    const T = calm ? 0 : (o.t || 0);
    const horizon = top + vh * 0.84;                           // V95 pie de faroles/bancas tras la ruta
    // Resplandor cálido-lila sobre las copas y lavado índigo del cielo (noche viva).
    const hg = ctx.createLinearGradient(0, top, 0, horizon);
    hg.addColorStop(0, 'rgba(115,125,215,0.13)');   // V98 resplandor de plaza viva sobre las copas
    hg.addColorStop(0.62, 'rgba(190,140,215,0.15)');
    hg.addColorStop(0.88, 'rgba(255,190,125,0.19)');
    hg.addColorStop(1, 'rgba(255,190,125,0)');
    ctx.globalAlpha = alpha; ctx.fillStyle = hg;
    ctx.fillRect(clip.x1, clip.y1, clip.x2 - clip.x1, horizon - clip.y1);
    ctx.globalAlpha = 1;
    /* V95 · Copas de jacaranda con filo de luz: la banda de copas de la entrada era
       masa violeta oscura tras las torres. Fila de copas en flor con resplandor calido
       por debajo (faroles de la plaza), en paralaje lento y tras la ruta: se lee el
       arbolado de la plaza sin prometer piso ni tapar a Sofia/enemigos/cristales. */
    if (q >= 0.62) {
      const cOff = ((o.camCx * 0.22) % 170 + 170) % 170;
      for (let cx = clip.x1 - cOff - 170; cx < clip.x2 + 170; cx += 170) {
        const cy = top + vh * 0.60 + Math.sin(cx * 0.013) * vh * 0.018;
        ctx.globalAlpha = alpha * 0.20; ctx.fillStyle = '#ffd98a';   // resplandor de farol bajo la copa
        ctx.beginPath(); ctx.ellipse(cx, cy + vh * 0.055, 86, vh * 0.035, 0, 0, Math.PI * 2); ctx.fill();
        const cols = ['#9a7cc8', '#b08fd4', '#c4a4e2', '#8a6cb8'];
        for (let i = 0; i < 9; i++) {
          const ex = cx + (hs(i + Math.round(cx), 621) - 0.5) * 150;
          const ey = cy + (hs(i + Math.round(cx), 623) - 0.5) * vh * 0.07;
          ctx.globalAlpha = alpha * (0.34 + hs(i, 625) * 0.22); ctx.fillStyle = cols[i % 4];
          ctx.beginPath(); ctx.ellipse(ex, ey, 30 + hs(i, 627) * 26, 13 + hs(i, 629) * 9, hs(i, 631) * 0.6 - 0.3, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
    /* V95 · Guirnalda alta de la plaza: la losa superior de la entrada (fachada de la
       imagen propia) se leia grisacea y generica tras el HUD. Focos de fiesta colgando
       en paralaje lento sobre esa fachada, tras la ruta: identidad de plaza tapatia de
       noche sin tapar jugabilidad, objetivo ni aterrizaje. */
    if (q >= 0.62) {
      const gOff = ((o.camCx * 0.18) % 640 + 640) % 640, gy0 = top + vh * 0.24;
      for (let gx = clip.x1 - gOff - 640; gx < clip.x2 + 640; gx += 640) {
        ctx.strokeStyle = '#3a3352'; ctx.lineWidth = 1.8; ctx.globalAlpha = alpha * 0.8;
        ctx.beginPath(); ctx.moveTo(gx, gy0);
        ctx.quadraticCurveTo(gx + 320, gy0 + vh * 0.085, gx + 640, gy0); ctx.stroke();
        for (let k = 1; k < 14; k++) {
          const t = k / 14, u = 1 - t;
          const px = u * u * gx + 2 * u * t * (gx + 320) + t * t * (gx + 640);
          const py = u * u * gy0 + 2 * u * t * (gy0 + vh * 0.085) + t * t * gy0;
          const tw = calm ? 1 : 0.85 + 0.15 * Math.sin(T * 2 + k * 1.4 + gx * 0.01);
          const glow = glowSprite();
          if (glow) { ctx.globalAlpha = alpha * 0.42 * tw; ctx.drawImage(glow, px - 20, py - 16, 40, 40); }
          ctx.globalAlpha = alpha * 0.95 * tw; ctx.fillStyle = k % 3 ? '#ffd98a' : '#f2b8d8';
          ctx.beginPath(); ctx.arc(px, py + 5, 3.6, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }
    // Pétalos de jacaranda cayendo (deterministas; en calma quedan quietos).
    if (q >= 0.62) {
      for (let i = 0; i < 26; i++) {
        const fall = (hs(i, 601) + T * (0.016 + hs(i, 603) * 0.02)) % 1;
        const px = clip.x1 + ((hs(i, 605) * (vw + 120) - o.camCx * 0.12 + Math.sin(T * 0.9 + i * 1.7) * 14) % (vw + 120) + vw + 120) % (vw + 120) - 60;
        const py = top + fall * vh * 0.92;
        ctx.globalAlpha = alpha * (0.35 + hs(i, 607) * 0.4); ctx.fillStyle = i % 3 ? '#c9a0e0' : '#e2c2f2';
        ctx.beginPath(); ctx.ellipse(px, py, 4.2, 2.2, hs(i, 609) * 3 + T * 0.7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // Faroles clásicos de plaza con halo cálido y charco de luz (pulso congelado en calma).
    const lOff = ((o.camCx * 0.30) % 280 + 280) % 280;   // V98 faroles más seguidos: la plaza final se lee habitada
    const heads = [];
    for (let lx = clip.x1 - lOff - 140; lx < clip.x2 + 280; lx += 280) {
      const ly = horizon, pulse = calm ? 1 : 0.93 + 0.07 * Math.sin(T * 1.6 + lx * 0.01);
      heads.push([lx, ly - 118]);   // V95 farol mas alto: la guirnalda se ve en la entrada
      ctx.strokeStyle = '#2e2a44'; ctx.lineWidth = 4; ctx.globalAlpha = alpha * 0.92;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly - 104); ctx.stroke();
      ctx.lineWidth = 2.4;                                     // brazos laterales del farol de plaza
      ctx.beginPath(); ctx.moveTo(lx, ly - 92); ctx.quadraticCurveTo(lx - 18, ly - 100, lx - 20, ly - 110);
      ctx.moveTo(lx, ly - 92); ctx.quadraticCurveTo(lx + 18, ly - 100, lx + 20, ly - 110); ctx.stroke();
      const glow = glowSprite();
      if (glow) { ctx.globalAlpha = alpha * 0.88 * pulse; ctx.drawImage(glow, lx - 72, ly - 118 - 72, 144, 144); }   // V98 halo de farol legible
      ctx.globalAlpha = alpha * 0.98; ctx.fillStyle = '#fff0bc';
      for (const gx of [lx, lx - 20, lx + 20]) { ctx.beginPath(); ctx.arc(gx, gx === lx ? ly - 118 : ly - 114, gx === lx ? 6.4 : 4.6, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = alpha * 0.26 * pulse; ctx.fillStyle = '#ffd98a';   // charco de luz al pie
      ctx.beginPath(); ctx.ellipse(lx, ly + 5, 66, 10, 0, 0, Math.PI * 2); ctx.fill();
      /* V98 · Fuente de la plaza entre faroles: taza de cantera con chorro iluminado
         y reflejo en el adoquín, tras la ruta y sin prometer piso (identidad de plaza
         tapatía que la entrada no tenía; pulso congelado en calma). */
      if (q >= 0.72) {
        const fx = lx + 140, fy = horizon + 2, chorro = calm ? 1 : 0.92 + 0.08 * Math.sin(T * 2.4 + lx * 0.02);
        ctx.globalAlpha = alpha * 0.30 * chorro; ctx.fillStyle = '#a8d8f2';   // reflejo del agua en el adoquín
        ctx.beginPath(); ctx.ellipse(fx, fy + 6, 52, 8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = alpha * 0.75; ctx.fillStyle = '#8a6f96';           // taza de cantera lila
        ctx.beginPath(); ctx.ellipse(fx, fy - 16, 44, 11, 0, 0, Math.PI); ctx.fill();
        ctx.fillRect(fx - 5, fy - 16, 10, 16);
        ctx.globalAlpha = alpha * 0.85; ctx.fillStyle = '#c9b8d8';
        ctx.beginPath(); ctx.ellipse(fx, fy - 17, 44, 8, 0, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = alpha * 0.55; ctx.fillStyle = '#a8d8f2';           // agua de la taza
        ctx.beginPath(); ctx.ellipse(fx, fy - 17, 38, 6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#d8f0ff'; ctx.lineWidth = 2.2; ctx.globalAlpha = alpha * 0.8 * chorro;
        for (const dx of [-26, -13, 0, 13, 26]) {                            // chorros en arco
          ctx.beginPath(); ctx.moveTo(fx, fy - 44);
          ctx.quadraticCurveTo(fx + dx * 0.55, fy - 44 - 26 * chorro, fx + dx, fy - 18); ctx.stroke();
        }
        ctx.globalAlpha = alpha * 0.9; ctx.fillStyle = '#e8f6ff';
        ctx.beginPath(); ctx.arc(fx, fy - 46, 3.4, 0, Math.PI * 2); ctx.fill();
        const fglow = glowSprite();
        if (fglow) { ctx.globalAlpha = alpha * 0.38 * chorro; ctx.drawImage(fglow, fx - 46, fy - 92, 92, 92); }
        ctx.globalAlpha = 1;
      }
      // Banca de plaza en el horizonte entre faroles (silueta con filo cálido, no es piso).
      if (q >= 0.72) {
        const bx = lx + 210, by = horizon - 4;
        ctx.globalAlpha = alpha * 0.55; ctx.fillStyle = '#33283e';
        ctx.fillRect(bx - 42, by - 26, 84, 6); ctx.fillRect(bx - 42, by - 14, 84, 6);
        ctx.fillRect(bx - 38, by - 8, 7, 10); ctx.fillRect(bx + 31, by - 8, 7, 10);
        ctx.globalAlpha = alpha * 0.35; ctx.fillStyle = '#ffd98a'; ctx.fillRect(bx - 42, by - 27, 84, 1.6);
      }
    }
    ctx.globalAlpha = 1;
    if (q < 0.62) return;                                      // calidad baja: sin guirnalda
    // Guirnalda de focos entre faroles (plaza festiva tapatía, tras la ruta).
    for (let i = 0; i + 1 < heads.length; i++) {
      const [x1, y1] = heads[i], [x2, y2] = heads[i + 1];
      ctx.strokeStyle = '#3a3352'; ctx.lineWidth = 1.6; ctx.globalAlpha = alpha * 0.8;
      ctx.beginPath(); ctx.moveTo(x1, y1 + 4);
      ctx.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + 52, x2, y2 + 4); ctx.stroke();
      for (let k = 1; k < 10; k++) {
        const t = k / 10, u = 1 - t;
        const px = u * u * x1 + 2 * u * t * (x1 + x2) / 2 + t * t * x2;
        const py = u * u * (y1 + 4) + 2 * u * t * (Math.max(y1, y2) + 52) + t * t * (y2 + 4);
        const tw = calm ? 1 : 0.85 + 0.15 * Math.sin(T * 2.2 + i * 7 + k * 1.3);
        ctx.globalAlpha = alpha * 0.95 * tw; ctx.fillStyle = k % 3 ? '#ffd98a' : '#f2b8d8';
        ctx.beginPath(); ctx.arc(px, py + 4, 3.1, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }


  /* V92 · ZAPOPAN VIVO AL ANOCHECER (solo zapopan): la Plaza de las Américas se lee como
     plaza de fiesta frente a la Basílica — Arcos de Zapopan en el horizonte, faroles
     clásicos con halo y charco de luz, papel picado entre faroles y bancas — sin lavar
     el anochecer ni prometer piso: todo tras la ruta, en paralaje lento. Calidad baja:
     solo Arcos y faroles fijos; modo calma / reducir movimiento: pulso y papel quietos. */
  function drawZapopanViva(ctx, o, clip, top, vw, vh, alpha, q) {
    if (o.adornos === false) return;   // V116.2: con el fondo pintado a la vista, lo dibujado va solo si se pide en Opciones
    const calm = !!o.calm || !!(REDUCED && REDUCED.matches);
    const T = calm ? 0 : (o.t || 0);
    const horizon = top + vh * 0.82;                           // pie de Arcos/faroles/bancas tras la ruta
    // Resplandor rosa-cálido del anochecer y lavado índigo del cielo (anochecer vivo).
    const hg = ctx.createLinearGradient(0, top, 0, horizon);
    hg.addColorStop(0, 'rgba(110,120,210,0.10)');
    hg.addColorStop(0.58, 'rgba(215,140,155,0.13)');
    hg.addColorStop(0.88, 'rgba(255,196,130,0.16)');
    hg.addColorStop(1, 'rgba(255,196,130,0)');
    ctx.globalAlpha = alpha; ctx.fillStyle = hg;
    ctx.fillRect(clip.x1, clip.y1, clip.x2 - clip.x1, horizon - clip.y1);
    ctx.globalAlpha = 1;
    // Arcos de Zapopan: portal de doble arco de cantera en el horizonte (paralaje lento,
    // silueta con filo cálido y vanos oscuros; se lee como la entrada a Zapopan).
    const aOff = ((o.camCx * 0.18) % 980 + 980) % 980;
    for (let ax = clip.x1 - aOff - 490; ax < clip.x2 + 980; ax += 980) {
      const aw = clamp(vw * 0.30, 240, 400), ah = clamp(vh * 0.36, 170, 280), ay = horizon - ah;
      ctx.globalAlpha = alpha * 0.58; ctx.fillStyle = '#8a6874';
      ctx.fillRect(ax, ay, aw, ah);                            // macizo de cantera
      ctx.globalAlpha = alpha * 0.72; ctx.fillStyle = '#a87f88';
      ctx.fillRect(ax - 8, ay - 12, aw + 16, 14);              // cornisa
      ctx.fillRect(ax + aw * 0.42, ay - 34, aw * 0.16, 24);    // remate central
      ctx.globalAlpha = alpha * 0.9; ctx.fillStyle = '#ffd98a';
      ctx.fillRect(ax - 8, ay - 13, aw + 16, 2.4);             // filo cálido de la cornisa
      for (const fx of [0.10, 0.56]) {                         // los dos vanos de arco
        const vx = ax + aw * fx, vwid = aw * 0.34, vtop = ay + ah * 0.30;
        ctx.globalAlpha = alpha * 0.88; ctx.fillStyle = '#3a2c42';
        ctx.beginPath(); ctx.moveTo(vx, horizon); ctx.lineTo(vx, vtop + vwid / 2);
        ctx.arc(vx + vwid / 2, vtop + vwid / 2, vwid / 2, Math.PI, 0);
        ctx.lineTo(vx + vwid, horizon); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = alpha * 0.55; ctx.strokeStyle = '#e8c8a8'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(vx + vwid / 2, vtop + vwid / 2, vwid / 2 + 3, Math.PI, 0); ctx.stroke();
      }
      ctx.globalAlpha = alpha * 0.30; ctx.fillStyle = '#ffd98a';   // luz cálida al pie del portal
      ctx.beginPath(); ctx.ellipse(ax + aw / 2, horizon + 5, aw * 0.52, 9, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Faroles clásicos de plaza con halo cálido y charco de luz (pulso congelado en calma).
    const lOff = ((o.camCx * 0.30) % 320 + 320) % 320;
    const heads = [];
    for (let lx = clip.x1 - lOff - 160; lx < clip.x2 + 320; lx += 320) {
      const ly = horizon, pulse = calm ? 1 : 0.93 + 0.07 * Math.sin(T * 1.6 + lx * 0.01);
      heads.push([lx, ly - 96]);
      ctx.strokeStyle = '#33283e'; ctx.lineWidth = 4; ctx.globalAlpha = alpha * 0.92;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly - 84); ctx.stroke();
      ctx.lineWidth = 2.4;                                     // brazos laterales del farol de plaza
      ctx.beginPath(); ctx.moveTo(lx, ly - 74); ctx.quadraticCurveTo(lx - 18, ly - 80, lx - 20, ly - 88);
      ctx.moveTo(lx, ly - 74); ctx.quadraticCurveTo(lx + 18, ly - 80, lx + 20, ly - 88); ctx.stroke();
      const glow = glowSprite();
      if (glow) { ctx.globalAlpha = alpha * 0.78 * pulse; ctx.drawImage(glow, lx - 58, ly - 96 - 58, 116, 116); }
      ctx.globalAlpha = alpha * 0.98; ctx.fillStyle = '#fff0bc';
      for (const gx of [lx, lx - 20, lx + 20]) { ctx.beginPath(); ctx.arc(gx, gx === lx ? ly - 96 : ly - 92, gx === lx ? 6 : 4.2, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = alpha * 0.22 * pulse; ctx.fillStyle = '#ffd98a';   // charco de luz al pie
      ctx.beginPath(); ctx.ellipse(lx, ly + 5, 58, 9, 0, 0, Math.PI * 2); ctx.fill();
      // Banca de plaza en el horizonte entre faroles (silueta con filo cálido, no es piso).
      if (q >= 0.72) {
        const bx = lx + 160, by = horizon - 4;
        ctx.globalAlpha = alpha * 0.55; ctx.fillStyle = '#3a2c3a';
        ctx.fillRect(bx - 42, by - 26, 84, 6); ctx.fillRect(bx - 42, by - 14, 84, 6);
        ctx.fillRect(bx - 38, by - 8, 7, 10); ctx.fillRect(bx + 31, by - 8, 7, 10);
        ctx.globalAlpha = alpha * 0.35; ctx.fillStyle = '#ffd98a'; ctx.fillRect(bx - 42, by - 27, 84, 1.6);
      }
    }
    ctx.globalAlpha = 1;
    if (q < 0.62) return;                                      // calidad baja: sin papel picado
    // Papel picado de fiesta entre faroles (Romería / fiesta de la Virgen, tras la ruta;
    // el balanceo se congela en calma porque T = 0).
    const cols = ['#e86a92', '#f2c14e', '#4fb3a9', '#8ab4e4', '#e88a4e', '#c88ade'];
    for (let i = 0; i + 1 < heads.length; i++) {
      const [x1, y1] = heads[i], [x2, y2] = heads[i + 1];
      const sway = Math.sin(T * 0.9 + i * 1.7) * 5;
      ctx.strokeStyle = '#453a56'; ctx.lineWidth = 1.6; ctx.globalAlpha = alpha * 0.85;
      ctx.beginPath(); ctx.moveTo(x1, y1 + 4);
      ctx.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + 56 + sway, x2, y2 + 4); ctx.stroke();
      for (let k = 1; k < 9; k++) {
        const t = k / 9, u = 1 - t;
        const px = u * u * x1 + 2 * u * t * (x1 + x2) / 2 + t * t * x2;
        const py = u * u * (y1 + 4) + 2 * u * t * (Math.max(y1, y2) + 56 + sway) + t * t * (y2 + 4);
        ctx.globalAlpha = alpha * 0.94; ctx.fillStyle = cols[(k + i * 2) % cols.length];
        ctx.beginPath(); ctx.moveTo(px - 11, py); ctx.lineTo(px + 11, py); ctx.lineTo(px + 11, py + 20);
        ctx.lineTo(px, py + 27); ctx.lineTo(px - 11, py + 20); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = alpha * 0.5; ctx.fillStyle = '#fff3e0';
        ctx.beginPath(); ctx.arc(px, py + 10, 4, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Dónde cae la pintura de un tramo: cubre la vista con holgura, se mueve poco y con tope. */
  function encuadre(o, zone, iw, ih, vw, vh, top, prog) {
    const coverH = vh * 1.22, coverW = Math.max(vw * 1.16, coverH * iw / ih);
    const drawH = coverW * ih / iw;
    const slackX = Math.max(0, (coverW - vw) / 2), slackY = Math.max(0, drawH - vh);
    const focusY = clamp((o.focus == null ? zone.focus || 0.42 : o.focus) * drawH - vh * 0.42, 0, slackY);   // V116.3: `focus` 0 = la parte alta, sin el pie oscuro de la pintura
    const dy = top - focusY + (prog - 0.5) * slackY * 0.30;
    const dx = o.camCx - coverW / 2 + clamp(-o.camCx * 0.03, -slackX * 0.6, slackX * 0.6);
    return { x: dx, y: Math.min(top, Math.max(top - slackY, dy)), w: coverW, h: drawH };
  }
  /** V116.4 · La pintura de un tramo y dónde va, para quien la quiera poner por su cuenta (fundidos por rebanadas y tiras ya
      hechas). null si ese tramo no lleva pintura propia o aún no carga. `solo`: sin nada animado encima. */
  function pintura(o) {
    const zone = ZONES[o.sc.id] || (o.zoneId && ZONES[o.zoneId]), im = o.image;
    if (!zone || zone.own === false || !im || !im.naturalWidth) return null;
    const vw = Math.max(320, o.view.w), vh = Math.max(320, o.view.h), top = o.camCy - vh / 2, prog = clamp((o.camCy - o.sc.startY) / Math.max(1, o.sc.drawH || vh), 0, 1);
    return { im, zone, E: encuadre(o, zone, im.naturalWidth, im.naturalHeight, vw, vh, top, prog), revela: (x, W, H) => revela(x, im, zone, W, H), solo: !(zone.apagon || zone.plazaViva || zone.zapopanViva || zone.tunnel || zone.barrancaViva) };
  }

  /** Fondo completo de un tramo de Guadalajara (y especiales Huentitán/Metro L3).
      Devuelve false solo si el id no es de esta escena: render usa su arte. */
  function drawBand(ctx, o) {
    const zone = ZONES[o.sc.id] || (o.zoneId && ZONES[o.zoneId]);
    if (!zone || !ctx) return false;
    const vw = Math.max(320, o.view.w), vh = Math.max(320, o.view.h);
    const q = o.q == null ? 1 : o.q, alpha = o.alpha == null ? 1 : o.alpha;
    const top = o.camCy - vh / 2, prog = clamp((o.camCy - o.sc.startY) / Math.max(1, o.sc.drawH || vh), 0, 1);
    // V116.4: `o.pon` pone la pintura por tiras ya reveladas; entonces aquí no se revela entera.
    const puesta = !!(o.pon && zone.own !== false && o.image && o.image.naturalWidth && o.pon(pintura(o), o.clips, alpha));
    const own = zone.own === false ? null : puesta ? o.image : processedImage(o.image, o.imageSrc || o.sc.id, zone);
    if (puesta && !(zone.apagon || zone.plazaViva || zone.zapopanViva || zone.tunnel || zone.barrancaViva) && o.adornos === false && !(prog > 0.7 && q >= 0.62)) return true;   // nada más va encima
    for (const clip of o.clips) {
      if (clip.x2 <= clip.x1 || clip.y2 <= clip.y1) continue;
      ctx.save();
      ctx.beginPath(); ctx.rect(clip.x1, clip.y1, clip.x2 - clip.x1, clip.y2 - clip.y1); ctx.clip();
      /* V100 · Solo capas verdaderas: con imagen propia (cobertura total) ya no se pinta debajo el
         cielo/sol/luna/estrellas viejos que la imagen tapaba por completo; quedan solo como respaldo
         si la imagen falta. En el túnel tampoco: la pared lateral verdadera cierra el fondo. */
      if (!own && !zone.tunnel) {
      const sky = ctx.createLinearGradient(0, top - vh * 0.1, 0, top + vh * 1.05);
      sky.addColorStop(0, zone.sky[0]); sky.addColorStop(0.38, zone.sky[1]);
      sky.addColorStop(0.62, zone.sky[2]); sky.addColorStop(1, zone.sky[3]);
      ctx.globalAlpha = alpha; ctx.fillStyle = sky;
      ctx.fillRect(clip.x1, clip.y1, clip.x2 - clip.x1, clip.y2 - clip.y1);
      if (zone.night && !zone.tunnel) {
        drawTile(ctx, starSprite(), clip, top - vh * 0.04, vh * 0.52, -o.camCx * 0.04, alpha * 0.9);
        // Luna con halo (en la noche no hay sol dorado).
        const mx = o.camCx + vw * 0.30, my = top + vh * 0.16, mr = clamp(vh * 0.045, 20, 40);
        const glow = glowSprite();
        if (glow && q >= 0.62) { ctx.globalAlpha = alpha * 0.4; ctx.drawImage(glow, mx - mr * 3.4, my - mr * 3.4, mr * 6.8, mr * 6.8); }
        ctx.globalAlpha = alpha * 0.96; ctx.fillStyle = '#f2ecd8';
        ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = alpha * 0.35; ctx.fillStyle = '#c9c2ae';
        ctx.beginPath(); ctx.arc(mx - mr * 0.3, my - mr * 0.2, mr * 0.22, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(mx + mr * 0.25, my + mr * 0.35, mr * 0.16, 0, Math.PI * 2); ctx.fill();
      } else if (zone.sun > 0) {
        const sunX = o.camCx + vw * 0.3 - o.camCx * 0.04, sunY = top + vh * (0.18 + prog * 0.08);
        const sunR = clamp(vh * 0.06, 30, 56) * zone.sun;
        const glow = glowSprite();
        if (glow && q >= 0.62) { ctx.globalAlpha = alpha * 0.5; ctx.drawImage(glow, sunX - sunR * 3.6, sunY - sunR * 3.6, sunR * 7.2, sunR * 7.2); }
        ctx.globalAlpha = alpha * 0.92; ctx.fillStyle = '#ffe9bc';
        ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = alpha * 0.85; ctx.fillStyle = '#fff6dc';
        ctx.beginPath(); ctx.arc(sunX, sunY, sunR * 0.72, 0, Math.PI * 2); ctx.fill();
      }
      }
      if (puesta) {
        /* V116.4: la pintura ya está puesta (render.js, por tiras). */
      } else if (own) {
        /* Imagen propia a cobertura total con paralaje: al bajar por el tramo se revela su parte
           baja (la plaza, el andén, el río) y el hito queda en su foco. Sin espejo: el texto y la
           arquitectura nunca salen al revés; el desplazamiento horizontal es corto y con tope. */
        const E = encuadre(o, zone, own.width, own.height, vw, vh, top, prog);
        ctx.globalAlpha = alpha;
        // V116.2: casi a tamaño real (0,7 a 1,6) el bicúbico no se distingue y cuesta el triple; igual que blitCrop en render.js.
        const esc = Math.abs(ctx.getTransform().a) * E.w / own.width, q0 = ctx.imageSmoothingQuality;
        if (esc > 0.7 && esc < 1.6) ctx.imageSmoothingQuality = 'low';
        ctx.drawImage(own, E.x, E.y, E.w, E.h);
        ctx.imageSmoothingQuality = q0;
        /* V100: fuera el velo interior y el hito procedural fantasma sobre la imagen propia
           (duplicaba el lugar verdadero que ya trae la foto); el velo único que queda es
           bandVeil de render.js y el hito procedural solo vive en el respaldo sin imagen. */
        if (o.adornos !== false && o.sc.id === 'plaza_jacarandas' && prog > 0.55 && q >= 0.62) {
          /* V72: la Ruta 6 preside la arena de la plaza, esperando con las luces encendidas. */
          const bw = clamp(vw * 0.34, 210, 340), bh = bw * 0.34;
          const bx = clamp(o.camCx + vw * 0.20, clip.x1 + 8, Math.max(clip.x1 + 8, clip.x2 - bw - 8));
          const by = top + vh * 0.97 - bh;
          ctx.globalAlpha = alpha * 0.88;
          ctx.fillStyle = '#1c2a4a'; ctx.fillRect(bx, by, bw, bh * 0.82);
          ctx.fillStyle = '#2e5aa8'; ctx.fillRect(bx, by + bh * 0.52, bw, bh * 0.18);
          ctx.fillStyle = '#ffe9a8';
          for (let i = 0; i < 6; i++) ctx.fillRect(bx + bw * 0.06 + i * bw * 0.15, by + bh * 0.12, bw * 0.11, bh * 0.30);
          ctx.fillStyle = '#0e1638'; ctx.font = '900 ' + Math.round(bh * 0.20) + 'px system-ui,sans-serif';
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('RUTA 6', bx + bw / 2, by + bh * 0.61);
          ctx.fillStyle = '#0a0e1c';
          for (const wx of [bx + bw * 0.16, bx + bw * 0.84]) { ctx.beginPath(); ctx.arc(wx, by + bh * 0.86, bh * 0.13, 0, Math.PI * 2); ctx.fill(); }
          const glow = glowSprite();
          if (glow) { ctx.globalAlpha = alpha * 0.5; ctx.drawImage(glow, bx - bw * 0.10, by + bh * 0.42, bw * 0.24, bh * 0.5); }
          ctx.globalAlpha = 1;
        }
      } else if (zone.tunnel) {
        /* V73 Metro: sin imagen en perspectiva; la elevación lateral (abajo) es el fondo. */
      } else {
        /* Respaldo procedural completo (imagen aún cargando o falló): cielo + silueta baja + hito
           grande + capa cercana baja. Nunca color plano, ni siquiera en calidad baja. */
        const skyH = clamp(vh * 0.34, 180, 320);
        drawTile(ctx, skylineSprite(), clip, top + vh * 0.88 - skyH, skyH, -o.camCx * 0.14, alpha * (zone.night ? 0.5 : 0.66));
        const mark = markSprite(zone.mark);
        if (mark) {
          const mScale = Math.min(clamp(vw * 0.72, 520, 820) / 760, vh * 0.78 / 600);
          const mw = 760 * mScale, mh = 600 * mScale;
          const mx = o.camCx + zone.side * vw * 0.15 - mw / 2;
          const my = top + vh * 0.92 - mh;
          ctx.globalAlpha = alpha * (zone.night ? 0.72 : 0.9);
          ctx.drawImage(mark, mx, my, mw, mh);
          ctx.globalAlpha = 1;
        }
        if (q >= 0.62) {
          const nearH = clamp(vh * 0.26, 140, 250);
          drawTile(ctx, nearSprite(zone.near), clip, top + vh * 1.02 - nearH, nearH, -o.camCx * 0.42, alpha * 0.42);
        }
      }
      if (zone.apagon) drawColoniasViva(ctx, o, clip, top, vw, vh, alpha, q);   // V90 solo Colonias
      if (zone.plazaViva) drawPlazaViva(ctx, o, clip, top, vw, vh, alpha, q);  // V91 solo Plaza
      if (zone.zapopanViva) drawZapopanViva(ctx, o, clip, top, vw, vh, alpha, q);  // V92 solo Zapopan
      if (zone.tunnel) drawMetroTunnel(ctx, o, clip, top, vw, vh, alpha, q, !!own);   // V93 estación viva L3 · V116 con background propio: solo luces y señales sobre él
      if (zone.barrancaViva && own) drawBarrancaViva(ctx, o, clip, top, vw, vh, alpha, q);   // V116 luciérnagas y lago vivo
      // V73 franja de suelo desvanecida y solo al pie (antes permanente = piso falso);
      // en el Metro no va: la pared lateral ya cierra el fondo.
      if (!zone.tunnel && !(own && o.adornos === false)) {   // V116.2: con el fondo pintado completo, el pie es el de la pintura; la franja plana se leía como piso falso con borde recto
        /* V95: en las zonas vivas de noche (Colonias/Plaza/Zapopan) la franja de suelo
           iba a alfa 0,34 en la entrada y el pie quedaba banda casi negra (Plaza entrada
           pie lum 34,6, 69 % oscuro: la causa de seguir siendo lo peor tras la V91).
           Ahora el adoquin/calle se lee desde la entrada, desvanecido arriba: sin piso
           falso en perspectiva y sin lavar la noche. El resto de zonas no cambia. */
        const viva = zone.apagon || zone.plazaViva || zone.zapopanViva;
        const groundH = viva ? clamp(vh * (0.17 + prog * 0.05), 88, 175) : clamp(vh * (0.10 + prog * 0.06), 64, 150);
        drawTile(ctx, groundSprite(zone.ground), clip, top + vh - groundH, groundH, -o.camCx * 0.55,
          alpha * (viva ? 0.80 + prog * 0.16 : 0.34 + prog * 0.40));
      }
      if (prog > 0.7 && q >= 0.62) {   // resplandor de arena: la salida se lee como meta, no como hueco
        const glow = glowSprite();
        if (glow) { ctx.globalAlpha = alpha * 0.20; ctx.drawImage(glow, o.camCx - vw * 0.34, top + vh * 0.52, vw * 0.68, vh * 0.52); }
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    return true;
  }

  /* ---------- Primer plano en esquinas (papel picado / jacaranda, alfa baja) ---------- */
  function drawForeground(ctx, G, T, q) {
    if (!ctx || !G || !['guadalajara', 'huentitan'].includes(G.missionId) || G.room || (q != null && q < 0.85)) return;
    const sc = G.world && G.world.scenes[G.tramo];
    const zone = sc && ZONES[sc.id];
    if (!zone || (!zone.papel && !zone.jacaranda)) return;
    const vw = G.view.w, vh = G.view.h, left = G.cam.x, top = G.cam.y;
    const sway = REDUCED && REDUCED.matches ? 0 : Math.sin(T * 0.9) * 5;
    ctx.save();
    if (zone.jacaranda) {
      const br = branchSprite();
      if (br) {
        const bw = clamp(vw * 0.34, 150, 380), bh = bw * 260 / 380;
        ctx.globalAlpha = (sc.id === 'gdl_noche' || sc.id === 'plaza_jacarandas') ? 0.34 : 0.45;   // V97 Colonias; V98 en la Plaza las ramas tampoco apagan las esquinas
        ctx.drawImage(br, left - bw * 0.18, top - bh * 0.22 + sway * 0.4, bw, bh);
        ctx.save(); ctx.translate(left + vw + bw * 0.18, top - bh * 0.22 - sway * 0.4); ctx.scale(-1, 1);
        ctx.drawImage(br, 0, 0, bw, bh); ctx.restore();
      }
    }
    if (zone.papel) {
      const pp = papelSprite();
      if (pp) {
        const pw = clamp(vw * 0.46, 190, 520), ph = pw * 150 / 640;
        ctx.globalAlpha = 0.42;
        ctx.drawImage(pp, left - pw * 0.12, top + vh * 0.015 + sway, pw, ph);
        ctx.save(); ctx.translate(left + vw + pw * 0.12, top + vh * 0.015 - sway); ctx.scale(-1, 1);
        ctx.drawImage(pp, 0, 0, pw, ph); ctx.restore();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /* ---------- Anclaje de plataformas: cuerpo decorativo bajo la superficie pisable ----------
     El cuerpo va SIEMPRE por debajo de la línea de colisión, algo más oscuro que la piel de la plataforma y
     remetido en x: se lee como fachada/balcón/azotea que sostiene la repisa, no como otro piso. Llega
     hasta la plataforma inferior cuando está cerca; si no, hasta una altura fija con remate en sombra. */
  /* V72 · Cuerpo por lugar (antes bloques beige con ventanas en parque/mercado/barranca):
     parque = talud de pasto sin ventanas, mercado = puesto bajo, barranca = roca,
     azoteas = pretil + tinaco, noche = fachada oscura con ventanas encendidas. */
  const BODY_STYLE = {
    guadalajara: 'cantera', gdl_noche: 'noche', azoteas: 'azotea', centro_historico: 'catedral',
    portales: 'portales', zapopan: 'basilica', arcadas: 'terminal', mercado_tapatio: 'mercado',
    parque_metropolitano: 'parque', tlaquepaque: 'color', anden_tren_ligero: 'anden',
    barranca_verde: 'barranca', plaza_jacarandas: 'plaza', metro: 'metro'
  };
  const BODY_PAL = {
    cantera:  { base: '#96684f', dark: '#6e4c3e', trim: '#c9a276', win: '#4c3842', lit: '#e8c98f' },
    colonia:  { base: '#a87a64', dark: '#7d5a4c', trim: '#d9ac84', win: '#5c3e4a', lit: '#ffe9b0' },
    azotea:   { base: '#a87f62', dark: '#7d5c48', trim: '#d0a276', win: '#62424e', lit: '#ffe2a0' },
    terminal: { base: '#bfa07e', dark: '#9c8064', trim: '#ecd6ac', win: '#7a5a5e', lit: '#ffe9b0' },
    mercado:  { base: '#c48f70', dark: '#a06e58', trim: '#f0bc7e', win: '#6d4c44', lit: '#ffe2a0' },
    piedra:   { base: '#a89a84', dark: '#867a66', trim: '#d9c8a8', win: '#6d6258', lit: '#ffe9b0' },
    color:    { base: '#c08a8a', dark: '#9c6c6e', trim: '#f0c46e', win: '#75525e', lit: '#fff0bc' },
    anden:    { base: '#9a9296', dark: '#7d767c', trim: '#c9bcb0', win: '#5f565e', lit: '#ffe9b0' },
    barranca: { base: '#6e5a44', dark: '#46382c', trim: '#9a7c58', win: '#44543e', lit: '#ffe9b0' },   // V111 roca viva: base rica y oscura de cañón (antes beige pálido #87755e, sat 22-26, masa plana)
    parque:   { base: '#5d8452', dark: '#40603a', trim: '#8ab87a', win: '#40603a', lit: '#ffe9b0' },
    noche:    { base: '#a8899c', dark: '#7a6278', trim: '#e0bcc8', win: '#4c3a52', lit: '#ffe2a0' },   // V84 legible; V90 cálida viva; V97 fachada de colonia cálida (la masa del cuerpo era la causa restante, lum base 113)
    catedral: { base: '#b07a52', dark: '#7d4f38', trim: '#f0d09a', win: '#46303c', lit: '#ffe9b0' },   // V109 cantera rosa viva del Centro
    portales: { base: '#9c7258', dark: '#74503e', trim: '#d9b88a', win: '#46323e', lit: '#ffe2a0' },
    basilica: { base: '#b4909a', dark: '#7d5f6e', trim: '#ecc8c0', win: '#4c3644', lit: '#ffd98a' },   // V84; V92 cantera rosada cálida de la Basílica iluminada
    plaza:    { base: '#b294bc', dark: '#8a6f96', trim: '#eecdf2', win: '#54406a', lit: '#ffe9b0' },   // V95 cantera lila; V98 fachada de plaza iluminada (la masa del cuerpo era la causa restante)
    metro:    { base: '#7299a6', dark: '#4d7282', trim: '#e2f0f4', win: '#33505c', lit: '#ffe9b0' }   // V93 azulejo claro de estación
  };
  /* V101 · Multifamiliares reales de colonia tapatía (Viridiana: «edificios reales de los
     que hay en las pequeñas ciudades de Guadalajara, de 5 pisos, con escaleras por en medio
     o por afuera»). Donde el cuerpo era una losa genérica con ventanas prendidas, ahora es
     el edificio verdadero: 5 pisos, cubo de escalera central abierto con descansos o
     escalera exterior en zigzag, balcones con barandal y macetas, tendederos, tinacos en
     la azotea, portal con reja y locales en planta baja. Procedural cacheado como el resto
     de cuerpos (se pinta una vez por plataforma, cero peso de frames y empata con la luz
     de cada tramo); lo genérico ya no se dibuja debajo (regla V100, solo capas verdaderas).
     Centro histórico y Portales quedan como hitos de cantera con arcos, y mercado/parque/
     barranca/metro no tenían edificios con luces: no se tocan. */
  const MULTI_ZONAS = ['guadalajara', 'gdl_noche', 'azoteas', 'zapopan', 'arcadas', 'tlaquepaque', 'plaza_jacarandas'];
  const MULTI_STYLE = { cantera: 1, noche: 1, azotea: 1, basilica: 1, terminal: 1, color: 1, plaza: 1 };
  const MULTI_PALS = {
    dia: [
      { base: '#d4a888', dark: '#9c7258', trim: '#ecd0ac', accent: '#a85f45' },   // cantera rosa
      { base: '#e2bc7c', dark: '#b08a4c', trim: '#f2dcac', accent: '#8a5f42' },   // ocre
      { base: '#9cc4b0', dark: '#678a78', trim: '#d8ecd9', accent: '#4c6e5e' },   // verde agua
      { base: '#e2d2c6', dark: '#ac9a8c', trim: '#f4ead9', accent: '#b06a7a' },   // blanco sucio / rosa
      { base: '#a2b6c8', dark: '#6e8296', trim: '#d9e6f0', accent: '#54687c' }    // azul gris
    ],
    noche: [
      { base: '#b294a8', dark: '#7a6278', trim: '#e0bcc8', accent: '#8a5a6e' },   // cantera rosa de noche
      { base: '#bda0c6', dark: '#8a6f96', trim: '#eecdf2', accent: '#7a5c8a' },   // lila de plaza
      { base: '#a8848e', dark: '#7d5f6e', trim: '#ecc8c0', accent: '#8a5a5e' },   // rosa Zapopan
      { base: '#98a8a0', dark: '#62746c', trim: '#c8dcd2', accent: '#4c6258' },   // verde agua de noche
      { base: '#a696b4', dark: '#726284', trim: '#d8c8e4', accent: '#5e4c72' }    // violeta colonia
    ]
  };
  /* V104 · Escala real (Viridiana: «Solucionalo» al límite V101 de altura comprimida):
     la escala del juego ya es 38 u = 1 m (La Calzada V66; Sofía mide 62 u = 1,63 m).
     El multifamiliar ya NO se comprime dentro del cuerpo de la plataforma: es la capa
     verdadera de fondo a altura completa detrás del plano de juego. La plataforma es
     su azotea y el edificio baja 5 pisos reales (2,9 m c/u = 110,2 u; alto 14,5 m =
     551 u) hasta su planta baja con portal de 2,15 m (81,7 u, más alto que Sofía).
     Las plataformas y cuerpos de abajo se dibujan delante (orden de arriba abajo),
     así la ruta, enemigos y aterrizajes quedan legibles y nada tapa HUD/controles. */
  const MULTI_SCALE = { uPerM: 38, pisos: 5, pisoM: 2.9, pisoU: 110.2, puertaM: 2.15,
    puertaU: 81.7, altoM: 14.5, altoU: 551, sofiaU: 62, sofiaM: 1.63, anchoMinU: 190 };   // frente mínimo 5 m: cubo + un depto por lado
  function multiVariant(style, seed) {
    const night = style === 'noche' || style === 'plaza' || style === 'basilica';
    const pals = night ? MULTI_PALS.noche : MULTI_PALS.dia;
    return { escalera: hs(seed, 401) < 0.5 ? 'central' : 'exterior',
      color: Math.floor(hs(seed, 403) * pals.length) % pals.length, night, pal: pals[Math.floor(hs(seed, 403) * pals.length) % pals.length] };
  }
  /* Geometría del edificio a escala real: cubo de escalera de ~2,4 m y portal de
     planta baja de 1,6 × 2,15 m. La usa el pintor y la QA (Sofía junto a la puerta). */
  function multiLayout(bw, style, seed) {
    const v = multiVariant(style, seed);
    const stairW = clamp(bw * 0.24, 76, 96);
    const stairX = v.escalera === 'central' ? (bw - stairW) / 2
      : (hs(seed, 425) < 0.5 ? 4 : bw - stairW - 4);
    return { escalera: v.escalera, color: v.color, night: v.night, pal: v.pal, stairW, stairX,
      puerta: { x: stairX + (stairW - 61) / 2, w: 61, h: MULTI_SCALE.puertaU },
      altoU: MULTI_SCALE.altoU, pisoU: MULTI_SCALE.pisoU };
  }
  /* Fachada multifamiliar a altura completa (bx,by,bw): by es la azotea pisable y el
     edificio baja MULTI_SCALE.altoU hasta su planta baja; 5 pisos reales con su
     escalera, detrás del plano de juego (balcones remetidos, barandales tras la
     línea de colisión: no promete otro piso jugable). */
  function paintMultifamiliar(ctx, bx, by, bw, style, seed, q) {
    const v = multiLayout(bw, style, seed), mp = v.pal;
    const apagon = style === 'noche';
    const litP = apagon ? 0.30 : v.night ? 0.55 : 0.20;   // apagón: pocas luces, sigue apagón
    const depth = MULTI_SCALE.altoU, top = by, bot = by + depth, roofH = 16, floorH = MULTI_SCALE.pisoU;
    // Masa del edificio (única capa: nada genérico debajo).
    ctx.fillStyle = mp.base; ctx.fillRect(bx, top, bw, depth);
    ctx.fillStyle = mp.dark; ctx.globalAlpha = 0.30; ctx.fillRect(bx + bw - Math.max(8, bw * 0.09), top, Math.max(8, bw * 0.09), depth); ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff'; ctx.globalAlpha = v.night ? 0.05 : 0.13; ctx.fillRect(bx, top, Math.max(6, bw * 0.06), depth); ctx.globalAlpha = 1;
    // Moteado y escurridas de lluvia (solo al cachear).
    if (q >= 0.62) for (let i = 0; i < Math.min(70, Math.floor(bw * depth / 1100)); i++) {
      ctx.fillStyle = hs(seed + i, 411) < 0.5 ? mp.dark : mp.trim; ctx.globalAlpha = 0.08 + hs(seed + i, 413) * 0.10;
      ctx.beginPath(); ctx.ellipse(bx + hs(seed + i, 415) * bw, top + hs(seed + i, 417) * depth, 2 + hs(seed + i, 419) * 5, 1 + hs(seed + i, 421) * 2.4, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (v.night) { ctx.fillStyle = apagon ? 'rgba(24,18,52,0.44)' : 'rgba(24,18,52,0.36)'; ctx.fillRect(bx, top, bw, depth); }
    else if (style === 'terminal' || style === 'color') { ctx.fillStyle = 'rgba(70,40,70,0.28)'; ctx.fillRect(bx, top, bw, depth); }   // anochecer
    // Azotea: pretil, tinacos y antena sobre la línea del techo.
    ctx.fillStyle = mp.trim; ctx.fillRect(bx, top, bw, 5);
    ctx.fillStyle = mp.dark; ctx.fillRect(bx, top + 5, bw, 3);
    const nTin = bw > 300 ? 3 : bw > 170 ? 2 : 1;
    for (let i = 0; i < nTin; i++) {
      const tx = bx + bw * (0.16 + 0.68 * (nTin === 1 ? hs(seed, 423) : i / (nTin - 1))) - 21;
      ctx.fillStyle = '#2c2c34'; ctx.fillRect(tx, top + 18, 42, 44);   // tinaco de 1,1 m tras el pretil
      ctx.fillStyle = '#454552'; ctx.fillRect(tx, top + 18, 42, 7);
      ctx.fillStyle = '#5a5a68'; ctx.beginPath(); ctx.ellipse(tx + 21, top + 18, 21, 6, 0, Math.PI, 0); ctx.fill();
    }
    // Cubo de escalera: central abierto o exterior en zigzag.
    const stairW = v.stairW, stairX = bx + v.stairX;
    const flight = (x0, y0, x1, y1) => {   // tramo de escalera con peldaños y barandal
      ctx.strokeStyle = mp.dark; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = '#3a3340'; ctx.lineWidth = 1.7; ctx.beginPath();
      ctx.moveTo(x0, y0 - floorH * 0.34); ctx.lineTo(x1, y1 - floorH * 0.34);
      for (let sStep = 1; sStep < 9; sStep++) { const t = sStep / 9, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t;
        ctx.moveTo(px, py); ctx.lineTo(px, py - floorH * 0.34); }
      ctx.stroke();
      ctx.fillStyle = mp.trim; ctx.globalAlpha = 0.75;
      for (let sStep = 0; sStep < 9; sStep++) { const t = sStep / 9; ctx.fillRect(x0 + (x1 - x0) * t - 3, y0 + (y1 - y0) * t - 2, 7, 2.4); }
      ctx.globalAlpha = 1;
    };
    // Departamentos por piso a los lados de la escalera.
    const winAt = (wx, wy, ww, wh, i, j) => {
      const on = hs(seed + i * 31 + j * 137, 427) < litP;
      if (on && q >= 0.72) { const gl = glowSprite(); if (gl) { ctx.globalAlpha = apagon ? 0.30 : 0.42; ctx.drawImage(gl, wx - ww * 0.7, wy - wh * 0.5, ww * 2.4, wh * 2.0); ctx.globalAlpha = 1; } }
      ctx.fillStyle = mp.dark; ctx.fillRect(wx - 2.5, wy - 2.5, ww + 5, wh + 5);          // marco
      ctx.fillStyle = on ? '#ffd98a' : (v.night ? '#3e3450' : '#5c4a56'); ctx.fillRect(wx, wy, ww, wh);
      if (on) { ctx.fillStyle = '#fff3cf'; ctx.globalAlpha = 0.85; ctx.fillRect(wx + 2, wy + 2, ww - 4, wh * 0.42); ctx.globalAlpha = 1;
        ctx.fillStyle = mp.accent; ctx.globalAlpha = 0.55; ctx.fillRect(wx, wy, ww * 0.30, wh); ctx.fillRect(wx + ww * 0.72, wy, ww * 0.28, wh); ctx.globalAlpha = 1; }   // cortinas
      ctx.strokeStyle = mp.dark; ctx.lineWidth = 1.6; ctx.beginPath();
      ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2); ctx.stroke();
    };
    const balconyAt = (cx2, fy, bw2, i, j) => {   // balcón con barandal, macetas y tendedero
      const balY = fy + floorH - 4;
      ctx.fillStyle = mp.dark; ctx.fillRect(cx2 - bw2 / 2, balY, bw2, 3.6);
      ctx.strokeStyle = '#3a3340'; ctx.lineWidth = 1.5; ctx.beginPath();
      for (let xx = cx2 - bw2 / 2 + 3; xx < cx2 + bw2 / 2 - 2; xx += 8) { ctx.moveTo(xx, balY - floorH * 0.30); ctx.lineTo(xx, balY); }
      ctx.moveTo(cx2 - bw2 / 2, balY - floorH * 0.30); ctx.lineTo(cx2 + bw2 / 2, balY - floorH * 0.30); ctx.stroke();
      if (hs(seed + i * 7 + j * 17, 429) < 0.55) {   // macetas de geranios
        const fx = cx2 - bw2 * 0.28;
        ctx.fillStyle = '#5d8a52'; ctx.beginPath(); ctx.ellipse(fx, balY - floorH * 0.34, 8, 4.4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#a85f45'; ctx.fillRect(fx - 6, balY - floorH * 0.30, 12, 5);
        ctx.fillStyle = '#e86a92'; ctx.beginPath(); ctx.arc(fx - 3, balY - floorH * 0.40, 2.4, 0, Math.PI * 2); ctx.arc(fx + 4, balY - floorH * 0.38, 2.4, 0, Math.PI * 2); ctx.fill();
      }
      if (hs(seed + i * 11 + j * 19, 431) < 0.38 && floorH > 30) {   // tendedero del balcón
        const cols = ['#e86a92', '#f2e3c8', '#7ab5c9', '#f2c14e'];
        ctx.strokeStyle = '#4a3e58'; ctx.lineWidth = 1.3; ctx.beginPath();
        ctx.moveTo(cx2 - bw2 / 2 + 4, fy + 5); ctx.lineTo(cx2 + bw2 / 2 - 4, fy + 7); ctx.stroke();
        for (let k = 0; k < 3; k++) { ctx.fillStyle = cols[(k + i + j) % 4]; ctx.globalAlpha = 0.88;
          ctx.fillRect(cx2 - Math.min(bw2 * 0.34, 42) + k * Math.min(bw2 * 0.26, 30), fy + 6, Math.min(bw2 * 0.18, 24), Math.min(floorH * 0.30, 30)); }
        ctx.globalAlpha = 1;
      }
    };
    for (let j = 0; j < 5; j++) {   // 5 pisos, de la azotea a la planta baja
      const fy = top + roofH + j * floorH, ground = j === 4;
      ctx.fillStyle = mp.trim; ctx.globalAlpha = 0.55; ctx.fillRect(bx, fy + floorH - 2, bw, 2); ctx.globalAlpha = 1;   // losa entre pisos
      ctx.fillStyle = mp.accent; ctx.globalAlpha = 0.35; ctx.fillRect(bx, fy, bw, 2.4); ctx.globalAlpha = 1;             // franja de color por piso
      // Cubo de escalera de este piso: hueco abierto, descanso y tramo.
      ctx.fillStyle = v.night ? '#453a58' : '#7d685e'; ctx.fillRect(stairX, fy, stairW, floorH);
      if (hs(seed + j * 13, 433) < (apagon ? 0.35 : 0.7)) {   // foco del cubo
        const gl = glowSprite(); if (gl && q >= 0.72) { ctx.globalAlpha = 0.5; ctx.drawImage(gl, stairX + stairW / 2 - 24, fy - 8, 48, 48); ctx.globalAlpha = 1; }
        ctx.fillStyle = '#ffe9b0'; ctx.beginPath(); ctx.arc(stairX + stairW / 2, fy + floorH * 0.30, 3.2, 0, Math.PI * 2); ctx.fill();
      }
      const dir = j % 2 ? -1 : 1, lx0 = dir > 0 ? stairX + 6 : stairX + stairW - 6, lx1 = dir > 0 ? stairX + stairW - 6 : stairX + 6;
      if (!ground) flight(lx0, fy + floorH - 3, lx1, fy + floorH * 0.42);
      ctx.fillStyle = mp.dark; ctx.fillRect(stairX + 3, fy + floorH - 5, stairW - 6, 3.4);   // descanso
      ctx.strokeStyle = '#3a3340'; ctx.lineWidth = 1.6; ctx.beginPath();                      // barandal del descanso
      for (let xx = stairX + 6; xx < stairX + stairW - 4; xx += 9) { ctx.moveTo(xx, fy + floorH - 5 - floorH * 0.30); ctx.lineTo(xx, fy + floorH - 5); }
      ctx.moveTo(stairX + 3, fy + floorH - 5 - floorH * 0.30); ctx.lineTo(stairX + stairW - 3, fy + floorH - 5 - floorH * 0.30); ctx.stroke();
      if (ground) {   // portal de entrada con reja bajo la escalera
        const dw = v.puerta.w, dx = bx + v.puerta.x, dy = bot - v.puerta.h;   // portal de 2,15 m: más alto que Sofía (62 u)
        ctx.fillStyle = '#241e30'; ctx.fillRect(dx, dy, dw, v.puerta.h);
        ctx.strokeStyle = '#8a94a4'; ctx.lineWidth = 1.8; ctx.beginPath();
        for (let xx = dx + 5; xx < dx + dw - 3; xx += 7) { ctx.moveTo(xx, dy + 3); ctx.lineTo(xx, fy + floorH - 2); }
        ctx.moveTo(dx, dy + v.puerta.h * 0.38); ctx.lineTo(dx + dw, dy + v.puerta.h * 0.38); ctx.stroke();
        ctx.fillStyle = mp.trim; ctx.fillRect(dx + dw + 4, dy + 4, 12, 9);   // placa del número
        ctx.fillStyle = mp.dark; ctx.fillRect(dx + dw + 7, dy + 7, 6, 3);
      }
      // Departamentos a cada lado del cubo.
      const sides = [[bx + 8, stairX - 8], [stairX + stairW + 8, bx + bw - 8]];
      sides.forEach(([sx0, sx1], si) => {
        const sw = sx1 - sx0; if (sw < 34) return;
        const units = clamp(Math.round(sw / 266), 1, 3);
        for (let u = 0; u < units; u++) {
          const cx2 = sx0 + sw * (u + 0.5) / units, uw = Math.min(sw / units - 14, 92);
          if (ground && bw > 250 && style !== 'plaza' && hs(seed + si * 3 + u, 435) < 0.7) {
            // Local en planta baja: cortina metálica o aparador con toldo.
            const lw = Math.min(uw + 16, sw / units - 8), lx = cx2 - lw / 2, ly = fy + 16;
            if (hs(seed + si + u, 437) < 0.5) { ctx.fillStyle = '#7d8894'; ctx.fillRect(lx, ly, lw, floorH - 16);
              ctx.strokeStyle = '#5c6672'; ctx.lineWidth = 1.4; ctx.beginPath();
              for (let yy = ly + 5; yy < fy + floorH - 3; yy += 5) { ctx.moveTo(lx + 2, yy); ctx.lineTo(lx + lw - 2, yy); } ctx.stroke(); }
            else { winAt(lx + 4, ly, lw - 8, floorH - 34, si * 2 + u, j);
              ctx.fillStyle = mp.accent; ctx.globalAlpha = 0.92; ctx.fillRect(lx - 3, ly - 7, lw + 6, 8); ctx.globalAlpha = 1; }
          } else {
            const ww = clamp(uw * 0.52, 34, 50), wh = 54;   // ventana de 1,2 × 1,4 m
            winAt(cx2 - ww / 2, fy + 22, ww, wh, si * 2 + u, j);
            if (q >= 0.62) balconyAt(cx2, fy, Math.min(uw + 18, sw / units - 6), si * 2 + u, j);
            if (hs(seed + si * 5 + u * 3 + j, 439) < 0.22) {   // minisplit en la fachada
              ctx.fillStyle = '#c8ccd2'; ctx.fillRect(cx2 + ww / 2 + 5, fy + floorH * 0.22, 17, 12);
              ctx.strokeStyle = '#8a94a4'; ctx.lineWidth = 1.2; ctx.strokeRect(cx2 + ww / 2 + 5, fy + floorH * 0.22, 17, 12);
            }
          }
        }
      });
    }
    // Bajante, cables cruzando la fachada y medidores junto al portal.
    ctx.fillStyle = mp.dark; ctx.fillRect(bx + bw - 14, top, 5, depth);
    if (q >= 0.62 && bw > 180) { ctx.strokeStyle = '#3a3340'; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.7; ctx.beginPath();
      ctx.moveTo(bx + 6, top + depth * 0.30); ctx.quadraticCurveTo(bx + bw / 2, top + depth * 0.40, bx + bw - 6, top + depth * 0.26);
      ctx.moveTo(bx + 6, top + depth * 0.62); ctx.quadraticCurveTo(bx + bw / 2, top + depth * 0.70, bx + bw - 6, top + depth * 0.58); ctx.stroke(); ctx.globalAlpha = 1; }
    const shade = ctx.createLinearGradient(0, top, 0, bot);   // profundidad: la base se aleja, la ruta manda
    shade.addColorStop(0, 'rgba(24,18,44,0)'); shade.addColorStop(1, v.night ? 'rgba(24,18,44,0.20)' : 'rgba(70,44,36,0.10)');
    ctx.fillStyle = shade; ctx.fillRect(bx, top, bw, depth);
    ctx.fillStyle = '#4c5462';
    const medX = stairX + stairW + 52 < bx + bw ? stairX + stairW + 8 : stairX - 52;
    for (let i = 0; i < 4; i++) ctx.fillRect(medX + i * 11, bot - 62, 8, 13);
    return v;
  }
  let supportWorld = null;
  const supportMap = new Map();
  function supportFor(G, p) {
    if (supportWorld !== G.world) {
      supportWorld = G.world;
      supportMap.clear();
      const plats = G.world.platforms.filter((q) => q.region === 'main' && !q.metro && q.kind !== 'moving' && q.kind !== 'bounce' && q.kind !== 'pigeon')
        .sort((a, b) => a.y - b.y);
      for (let i = 0; i < plats.length; i++) {
        const q = plats[i];
        let best = Infinity;
        // Solo importa el apoyo dentro de la altura máxima del cuerpo (≤ 300 u): ventana por y, no O(n²).
        for (let j = i + 1; j < plats.length && plats[j].y <= q.y + 300; j++) {
          const r = plats[j];
          if (r.y <= q.y + 34) continue;
          const overlap = Math.min(q.x2, r.x2) - Math.max(q.x1, r.x1);
          if (overlap > Math.max(36, Math.min(q.x2 - q.x1, r.x2 - r.x1) * 0.3) && r.y < best) best = r.y;
        }
        supportMap.set(q, best);
      }
    }
    return supportMap.get(p);
  }
  const SKIP_LOOK = { camion: 1, tren: 1, carrito: 1, nave: 1, pez: 1, bote: 1, manta: 1, balsa: 1, losa: 1, coral: 1 };
  function bodyEligible(G, p, sc) {
    // V73: en el Metro los sectores laterales también se apoyan (columnas de azulejo);
    // las vías/andenes/pasarela los sigue dibujando drawMetro con sus pilares.
    if (!sc || p.metro || p.hidden || p.region !== 'main') return false;
    if (p.kind === 'bounce' || p.kind === 'pigeon' || (p.look && SKIP_LOOK[p.look])) return false;
    if (p.kind === 'crumble' && p.gone) return false;
    return true;
  }
  function paintBody(ctx, G, p, sc, q) {
    const style = BODY_STYLE[sc.id] || 'cantera';
    const pal = BODY_PAL[style];
    const seed = Math.round(p.x1 * 0.37 + p.y * 0.91 + sc.index * 131);
    const w = p.x2 - p.x1;
    let depth, reaches = false;
    if (p.kind === 'belt') depth = 64;
    else if (p.kind === 'moving') depth = 56;
    else if (p.kind === 'crumble') depth = 76;
    else if (p.kind === 'stair') depth = 38;
    else {
      // V73: el cuerpo LLEGA hasta su apoyo (la plataforma de abajo, ventana 300 u de
      // supportFor); solo si no hay apoyo en 300 u termina en altura fija con remate.
      // Antes el tope ~90 u dejaba 87/117 cuerpos flotando en la barranca.
      const below = supportFor(G, p);
      if (below != null && below !== Infinity) { depth = Math.max(30, below - p.y - 4); reaches = true; }
      else depth = 150 + hs(seed, 3) * 40;
    }
    const jit = p.kind === 'crumble' && p.crState === 'shake' ? Math.sin(G.world.t * 70 + p.x1) * 1.6 : 0;
    const x1 = p.x1 + jit, y = p.y;
    ctx.save();
    // Sombra de contacto bajo la superficie: la repisa se apoya en su cuerpo.
    const sh = shadowSprite();
    if (sh) { ctx.globalAlpha = 0.3; ctx.drawImage(sh, x1 - 8, y + 2, w + 16, 42); ctx.globalAlpha = 1; }

    if (style === 'barranca' && (p.kind === 'thin' || p.kind === 'stair')) {
      const d2 = Math.max(54, depth);
      ctx.fillStyle = '#6e5f4c'; ctx.beginPath(); ctx.moveTo(x1+3,y+6); ctx.lineTo(x1+w-3,y+6); ctx.lineTo(x1+w*0.64,y+d2); ctx.lineTo(x1+w*0.36,y+d2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle='#5d5042';ctx.lineWidth=2;ctx.globalAlpha=.55;ctx.beginPath();
      for(let yy=y+18;yy<y+d2-6;yy+=14){ctx.moveTo(x1+8,yy);ctx.lineTo(x1+w*0.45,yy+3);ctx.lineTo(x1+w-8,yy-2);}ctx.stroke();ctx.globalAlpha=1;
      ctx.fillStyle='#7a5a42';ctx.fillRect(x1+2,y+5,w-4,7);
      ctx.strokeStyle='#4c3d30';ctx.lineWidth=2.4;ctx.beginPath();ctx.moveTo(x1+10,y+10);ctx.lineTo(x1+w/2,y+d2+8);ctx.moveTo(x1+w-10,y+10);ctx.lineTo(x1+w/2,y+d2+8);ctx.stroke();
      for(let i=0;i<Math.max(2,Math.floor(w/36));i++){ctx.fillStyle=i%2?'#5d8a4c':'#6fa85e';ctx.globalAlpha=.9;ctx.beginPath();ctx.ellipse(x1+16+i*36,y+7,11,5,0,0,Math.PI*2);ctx.fill();}
      ctx.globalAlpha=1;ctx.restore();return;
    }
    if (style === 'metro') {   // V73 sector del Metro: panel de azulejo + columnas hasta el apoyo
      const insetM = Math.min(18, w * 0.12);
      ctx.fillStyle = pal.base; ctx.globalAlpha = 0.92;
      ctx.fillRect(x1 + insetM, y + 10, Math.max(0, w - insetM * 2), Math.max(0, depth - 10));
      ctx.globalAlpha = 1;
      ctx.strokeStyle = pal.dark; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.5; ctx.beginPath();
      for (let yy = y + 34; yy < y + depth - 6; yy += 24) { ctx.moveTo(x1 + insetM + 3, yy); ctx.lineTo(x1 + w - insetM - 3, yy); }
      for (let xx = x1 + insetM + 26; xx < x1 + w - insetM - 6; xx += 26) { ctx.moveTo(xx, y + 12); ctx.lineTo(xx, y + depth - 6); }   // V110 junta vertical de azulejo: la pared deja de ser masa teal plana
      ctx.stroke(); ctx.globalAlpha = 1;
      if (q >= 0.62 && depth > 110 && w > 220) {   // V110 anuncios de estacion con color (formas, sin texto inventado) y luz fluorescente
        const adCols = [['#f2c14e', '#d96a4e'], ['#4fb3a9', '#2c6e8a'], ['#e86a92', '#8a4a7a']];
        const nAd = Math.min(3, Math.floor((w - insetM * 2) / 150));
        for (let i = 0; i < nAd; i++) {
          const ax = x1 + insetM + 22 + i * 150 + hs(seed + i, 71) * 18, ay = y + depth - 92;
          if (ay < y + 78) continue;
          ctx.fillStyle = '#e8e2d4'; ctx.fillRect(ax - 3, ay - 3, 76, 58);
          ctx.fillStyle = adCols[(i + ((seed % 3) + 3) % 3) % 3][0]; ctx.fillRect(ax, ay, 70, 34);
          ctx.fillStyle = adCols[(i + ((seed % 3) + 3) % 3) % 3][1];
          ctx.beginPath(); ctx.arc(ax + 20, ay + 20, 11, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.moveTo(ax + 34, ay + 34); ctx.lineTo(ax + 52, ay + 12); ctx.lineTo(ax + 70, ay + 34); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#5a6470'; ctx.fillRect(ax + 6, ay + 40, 58, 4); ctx.fillRect(ax + 6, ay + 48, 42, 4);
        }
        const glowT = glowSprite();
        if (glowT) { ctx.globalAlpha = 0.35; ctx.drawImage(glowT, x1 + w / 2 - 90, y + 6, 180, 90); ctx.globalAlpha = 1; }
        ctx.fillStyle = '#eaf6ff'; ctx.globalAlpha = 0.9; ctx.fillRect(x1 + insetM + 18, y + 30, Math.max(0, w - insetM * 2 - 36), 4); ctx.globalAlpha = 1;   // tubo fluorescente
      }
      ctx.fillStyle = '#a02c5c'; ctx.fillRect(x1 + insetM, y + 16, Math.max(0, w - insetM * 2), 9);
      ctx.fillStyle = '#f2c14e'; ctx.fillRect(x1 + insetM, y + 16, Math.max(0, w - insetM * 2), 2);
      if (q >= 0.62 && depth > 96 && w > 150) {   // V93 tira de mapa de línea en el cuerpo (puntos, sin texto)
        ctx.fillStyle = '#f2ead8'; ctx.globalAlpha = 0.92;
        ctx.fillRect(x1 + insetM + 14, y + 40, w - insetM * 2 - 28, 26); ctx.globalAlpha = 1;
        ctx.strokeStyle = '#a02c5c'; ctx.lineWidth = 3.4; ctx.beginPath();
        ctx.moveTo(x1 + insetM + 26, y + 53); ctx.lineTo(x1 + w - insetM - 26, y + 53); ctx.stroke();
        for (let i = 0; i < 7; i++) { const cx = x1 + insetM + 32 + i * (w - insetM * 2 - 64) / 6;
          ctx.fillStyle = '#f8efdc'; ctx.beginPath(); ctx.arc(cx, y + 53, 5, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#8e2650'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(cx, y + 53, 5, 0, Math.PI * 2); ctx.stroke(); }
      }
      for (const px of [x1 + insetM, x1 + w - insetM]) {
        ctx.fillStyle = '#527b88'; ctx.fillRect(px - 8, y + 8, 16, depth - 8);
        ctx.fillStyle = pal.trim; ctx.globalAlpha = 0.6; ctx.fillRect(px - 8, y + 8, 4, depth - 8); ctx.globalAlpha = 1;
        ctx.fillStyle = '#33505c'; ctx.fillRect(px - 12, y + depth - 8, 24, 8);
      }
      ctx.restore(); return;
    }
    if (style === 'parque' || style === 'mercado') { /* V73: también thin, con estilo del lugar (abajo) */ }
    else if (style === 'anden' || p.kind === 'moving' || ((p.kind === 'belt' || p.kind === 'thin') && !(MULTI_STYLE[style] && w >= MULTI_SCALE.anchoMinU + 18))) {   // V104 cinta/tablón ancho = ruta frente al multifamiliar
      /* V66.2 · Sin andamio en X: el andén se apoya en pilares de cantera con viga y panel de azulejo;
         el tablón, en ménsulas de madera; la móvil cuelga de cadenas con contrapeso. */
      const inset = Math.min(26, w * 0.16);
      if (style === 'anden' && p.kind !== 'moving' && p.kind !== 'belt') {
        ctx.fillStyle = '#a87f66'; ctx.globalAlpha = 0.5;                       // panel de azulejo trasero
        ctx.fillRect(x1 + inset, y + 18, Math.max(0, w - inset * 2), Math.max(0, depth - 26));
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#8a5f58'; ctx.fillRect(x1 + 2, y + 8, w - 4, 10);      // viga de la marquesina
        ctx.fillStyle = '#f0cd7e'; ctx.globalAlpha = 0.8; ctx.fillRect(x1 + 2, y + 8, w - 4, 2); ctx.globalAlpha = 1;
        for (const px of [x1 + inset, x1 + w - inset]) {
          ctx.fillStyle = '#b98a6c'; ctx.fillRect(px - 11, y + 18, 22, depth - 18);
          ctx.fillStyle = '#eec39c'; ctx.globalAlpha = 0.6; ctx.fillRect(px - 11, y + 18, 5, depth - 18); ctx.globalAlpha = 1;
          ctx.fillStyle = '#9a6f58'; ctx.fillRect(px - 16, y + 14, 32, 8);      // capitel
          ctx.fillStyle = '#9a6f58'; ctx.fillRect(px - 16, y + depth - 7, 32, 7); // base
        }
      } else {
        const post = pal.dark;
        for (const px of [x1 + inset, x1 + w - inset]) {
          ctx.fillStyle = post; ctx.fillRect(px - 5, y + 8, 10, depth - 8);
          ctx.fillStyle = pal.trim; ctx.globalAlpha = 0.65; ctx.fillRect(px - 5, y + 8, 3, depth - 8); ctx.globalAlpha = 1;
          ctx.fillStyle = post; ctx.fillRect(px - 12, y + depth - 6, 24, 6);
          // Ménsula diagonal hacia el centro (una por poste, sin cruceta en X).
          ctx.strokeStyle = post; ctx.lineWidth = 5; ctx.globalAlpha = 0.85; ctx.beginPath();
          ctx.moveTo(px, y + depth - 14);
          ctx.lineTo(px + (px < x1 + w / 2 ? 1 : -1) * Math.min(44, w * 0.24), y + 14);
          ctx.stroke(); ctx.globalAlpha = 1;
        }
        if (p.kind === 'moving') { // cadenas y contrapeso: se mueve con la plataforma, no promete piso
          ctx.strokeStyle = pal.dark; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.8; ctx.beginPath();
          ctx.moveTo(x1 + inset, y + 10); ctx.lineTo(x1 + w / 2, y + depth - 6);
          ctx.moveTo(x1 + w - inset, y + 10); ctx.lineTo(x1 + w / 2, y + depth - 6);
          ctx.stroke(); ctx.globalAlpha = 1;
          ctx.fillStyle = pal.dark; ctx.fillRect(x1 + w / 2 - 13, y + depth - 4, 26, 18);
          ctx.fillStyle = pal.trim; ctx.globalAlpha = 0.6; ctx.fillRect(x1 + w / 2 - 13, y + depth - 4, 26, 4); ctx.globalAlpha = 1;
        }
      }
      ctx.restore();
      return;
    }
    if (p.kind === 'stair') { // ménsula bajo el escalón
      ctx.fillStyle = pal.dark; ctx.beginPath();
      ctx.moveTo(x1 + 4, y + 8); ctx.lineTo(x1 + w - 4, y + 8); ctx.lineTo(x1 + w / 2, y + depth); ctx.closePath(); ctx.fill();
      ctx.restore();
      return;
    }
    if (style === 'parque') {   // V72 talud de pasto con andador y matas; sin ventanas
      const inset2 = Math.min(10, w * 0.07);
      ctx.fillStyle = pal.base; ctx.beginPath();
      ctx.moveTo(x1 + inset2, y + 8); ctx.lineTo(x1 + w - inset2, y + 8);
      ctx.lineTo(x1 + w - inset2 - Math.min(30, w * 0.18), y + depth); ctx.lineTo(x1 + inset2 + Math.min(30, w * 0.18), y + depth);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8a7a62'; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.moveTo(x1 + w * 0.42, y + 8); ctx.lineTo(x1 + w * 0.58, y + 8);
      ctx.lineTo(x1 + w * 0.66, y + depth); ctx.lineTo(x1 + w * 0.34, y + depth); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
      for (let i = 0; i < Math.max(2, Math.floor(w / 34)); i++) {
        const gx = x1 + 16 + i * 34 + hs(seed + i, 51) * 12, gy = y + 16 + hs(seed + i, 53) * Math.max(8, depth - 28);
        ctx.fillStyle = i % 2 ? '#6fa85e' : '#4c7440'; ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.ellipse(gx, gy, 11, 5.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#8ab87a'; ctx.lineWidth = 1.8; ctx.beginPath();
        for (let l = -2; l <= 2; l++) { ctx.moveTo(gx, gy); ctx.lineTo(gx + l * 4, gy - 9); }
        ctx.stroke(); ctx.globalAlpha = 1;
      }
      if (sh) { ctx.globalAlpha = 0.26; ctx.drawImage(sh, x1 - 4, y + depth - 18, w + 8, 36); ctx.globalAlpha = 1; }
      ctx.restore(); return;
    }
    if (style === 'mercado') {   // V72 puesto bajo; V110 puesto vivo: interior calido, repisas con mercancia y faldon de toldo (antes caja cafe plana, lo mas vacio del tramo)
      const inset2 = Math.min(8, w * 0.06), bx2 = x1 + inset2, bw2 = w - inset2 * 2;
      const warm = ctx.createLinearGradient(0, y + 24, 0, y + depth);
      warm.addColorStop(0, '#8a5a44'); warm.addColorStop(0.5, '#a06e4e'); warm.addColorStop(1, '#7a4e3a');
      ctx.fillStyle = warm; ctx.fillRect(bx2, y + 26, bw2, Math.max(10, depth - 26));
      const glowM = glowSprite();
      if (glowM && bw2 > 90) { ctx.globalAlpha = 0.55; ctx.drawImage(glowM, bx2 + bw2 / 2 - 70, y + 18, 140, 110); ctx.globalAlpha = 1; }   // foco del puesto
      ctx.fillStyle = '#ffe9b0'; ctx.beginPath(); ctx.arc(bx2 + bw2 / 2, y + 40, 4, 0, Math.PI * 2); ctx.fill();
      const cols = ['#e08a72', '#f2c14e', '#6d9a8a', '#e86a92', '#e86a4e', '#8ab86a'];
      const rowsM = Math.max(1, Math.floor((depth - 70) / 34));
      for (let r = 0; r < rowsM; r++) {   // repisas con mercancia de colores (fruta, dulces, ceramica)
        const ry = y + 58 + r * 34; if (ry > y + depth - 30) break;
        ctx.fillStyle = '#6e4a32'; ctx.fillRect(bx2 + 8, ry + 12, bw2 - 16, 4);
        for (let i = 0; i < Math.max(2, Math.floor((bw2 - 24) / 30)); i++) {
          const cx2 = bx2 + 22 + i * 30 + hs(seed + r * 31 + i, 59) * 8;
          ctx.fillStyle = cols[(i + r * 2 + ((seed % 3) + 3) % 3) % cols.length];
          ctx.beginPath(); ctx.arc(cx2, ry + 6, 6.5, 0, Math.PI * 2); ctx.arc(cx2 + 9, ry + 8, 5, 0, Math.PI * 2); ctx.arc(cx2 - 9, ry + 8, 5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,240,210,0.5)'; ctx.beginPath(); ctx.arc(cx2 - 2, ry + 3, 2, 0, Math.PI * 2); ctx.fill();
        }
      }
      for (let i = 0; i < Math.max(2, Math.floor(bw2 / 40)); i++) {   // huacales al pie
        const cx2 = bx2 + 18 + i * 40 + hs(seed + i, 57) * 10;
        ctx.fillStyle = '#8a5f42'; ctx.fillRect(cx2 - 13, y + depth - 20, 26, 16);
        ctx.strokeStyle = '#6e4a32'; ctx.lineWidth = 1.6; ctx.strokeRect(cx2 - 13, y + depth - 20, 26, 16);
        for (let f = 0; f < 4; f++) { ctx.fillStyle = cols[(i + f) % cols.length]; ctx.beginPath(); ctx.arc(cx2 - 8 + f * 5.5, y + depth - 22, 3.4, 0, Math.PI * 2); ctx.fill(); }
      }
      const nM = Math.max(3, Math.round(bw2 / 30));   // faldon de toldo a rayas festoneado sobre el puesto
      for (let i = 0; i < nM; i++) {
        ctx.fillStyle = i % 2 ? '#e8d9b8' : '#d96a4e'; ctx.globalAlpha = 0.95;
        ctx.fillRect(bx2 + i * bw2 / nM, y + 8, bw2 / nM + 1, 15);
        ctx.beginPath(); ctx.ellipse(bx2 + (i + 0.5) * bw2 / nM, y + 23, bw2 / nM / 2, 6, 0, 0, Math.PI); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#e8d9b8'; ctx.fillRect(bx2, y + 6, bw2, 3);
      ctx.restore(); return;
    }
    // Fachada remetida: más angosta y oscura que la superficie pisable.
    const inset = Math.min(9, w * 0.06), bx = x1 + inset, bw = w - inset * 2, by = y + 10;
    const taper = reaches ? 0 : Math.min(26, bw * 0.14);
    /* V101/V104: donde había edificio genérico con luces va el multifamiliar verdadero
       de 5 pisos a escala real (551 u desde la azotea, detrás del plano de juego);
       la losa con ventanas ya no se dibuja ni debajo. Repisas angostas (< 190 u =
       5 m de frente) conservan su apoyo simple sin fingir un edificio entero ni
       ventanas genéricas prendidas. */
    const multi = !!MULTI_STYLE[style] && bw >= MULTI_SCALE.anchoMinU;
    const effDepth = multi ? MULTI_SCALE.altoU + 10 : depth;   // pie verdadero del cuerpo/edificio
    if (multi) { paintMultifamiliar(ctx, bx, by, bw, style, seed, q);
      const next = G.world.scenes[sc.index + 1], nz = next && ZONES[next.id];
      if (nz && by + MULTI_SCALE.altoU > sc.endY) {   // el edificio cruza al tramo siguiente: toma su luz (día->noche no lava el apagón)
        ctx.fillStyle = nz.night ? 'rgba(24,18,52,0.34)' : 'rgba(255,214,160,0.18)';
        ctx.fillRect(bx, sc.endY, bw, by + MULTI_SCALE.altoU - sc.endY);
      } }
    else { ctx.fillStyle = pal.base; ctx.beginPath();
    ctx.moveTo(bx, by); ctx.lineTo(bx + bw, by);
    ctx.lineTo(bx + bw - taper, y + depth); ctx.lineTo(bx + taper, y + depth); ctx.closePath(); ctx.fill();
    ctx.fillStyle = pal.dark; ctx.globalAlpha = 0.32; ctx.fillRect(bx + bw - Math.max(8, bw * 0.1), by, Math.max(8, bw * 0.1), depth - 10); ctx.globalAlpha = 1; }
    // V68 textura procedural (solo al cachear): moteado cantera/roca, teja y follaje según estilo.
    if (!multi && q >= 0.62) {
      for (let i=0;i<Math.min(90,Math.floor(bw*depth/900));i++) {
        const tx=bx+hs(seed+i,201)*bw, ty=by+hs(seed+i,203)*Math.max(8,depth-18);
        ctx.fillStyle=hs(seed+i,205)<.5?pal.dark:pal.trim;ctx.globalAlpha=.10+hs(seed+i,207)*.12;
        ctx.beginPath();ctx.ellipse(tx,ty,2+hs(seed+i,209)*5,1+hs(seed+i,211)*2.4,hs(seed+i,213)*3,0,Math.PI*2);ctx.fill();
      }
      ctx.globalAlpha=1;
      if(style==='azotea'||style==='noche'){ctx.strokeStyle='#8a5548';ctx.lineWidth=2;ctx.globalAlpha=.45;ctx.beginPath();for(let xx=bx+8;xx<bx+bw;xx+=16){ctx.moveTo(xx,by+4);ctx.quadraticCurveTo(xx+8,by+13,xx+16,by+4);}ctx.stroke();ctx.globalAlpha=1;}
      if(style==='barranca'){for(let i=0;i<Math.floor(bw/30);i++){ctx.fillStyle=i%2?'#5d8a4c':'#7fae72';ctx.globalAlpha=.55;ctx.beginPath();ctx.ellipse(bx+14+i*30+hs(seed+i,217)*10,by+10+hs(seed+i,219)*Math.max(10,depth-30),9,4.5,0,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;}
    }
    const sunBand = Math.min(48, depth * 0.32), bandTaper = taper * sunBand / Math.max(1, depth - 10);
    if (!multi && style !== 'barranca') { ctx.fillStyle = '#ffe2bc'; ctx.globalAlpha = 0.28; ctx.beginPath(); // banda soleada: la fachada recibe la hora dorada (V111: nunca en la barranca, es noche)
    ctx.moveTo(bx, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw - bandTaper, by + sunBand); ctx.lineTo(bx + bandTaper, by + sunBand); ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = pal.trim; ctx.globalAlpha = 0.9; ctx.fillRect(bx, by, bw, 5); ctx.globalAlpha = 1; } // cornisa del cuerpo, bajo la piel
    if (!multi && style !== 'barranca' && q >= 0.62 && depth > 54) { // V66.2: hiladas de cantera y junta vertical alterna (V111: en barranca leían como azulejo beige, manda el estrato)
      ctx.strokeStyle = pal.dark; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.28; ctx.beginPath();
      for (let yy = by + 24; yy < y + depth - 10; yy += 24) { ctx.moveTo(bx + 3, yy); ctx.lineTo(bx + bw - 3, yy); }
      for (let xx = bx + 30; xx < bx + bw - 12; xx += 58) { ctx.moveTo(xx, by + 8); ctx.lineTo(xx, y + depth - 8); }
      ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (!multi && (style === 'mercado' || style === 'color')) { // faldón de toldo a rayas, festoneado
      const cols = style === 'mercado' ? ['#e08a72', '#e8d9b8'] : ['#c96a8a', '#e8d9b8', '#6d9a8a'];
      const n = Math.max(3, Math.round(bw / 30));
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = cols[(i + (seed % 3)) % cols.length]; ctx.globalAlpha = 0.92;
        ctx.fillRect(bx + i * bw / n, by + 5, bw / n + 1, 17);
        ctx.beginPath(); ctx.ellipse(bx + (i + 0.5) * bw / n, by + 22, bw / n / 2, 7, 0, 0, Math.PI); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (style === 'barranca') { // V67 roca con estratos; V111 estratos vivos: bandas de color de cañón (ocre, rojizo, verdoso) con filo claro, sin ventanas
      const strata = ['#7d6248', '#5d4a38', '#8a6a4a', '#4e5a42', '#75543e'];
      for (let yy = by + 6, bi = 0; yy < y + depth - 8; yy += 17, bi++) {
        ctx.fillStyle = strata[(bi + ((seed % 3) + 3) % 3) % strata.length]; ctx.globalAlpha = 0.5;
        ctx.beginPath(); ctx.moveTo(bx + 2, yy); ctx.lineTo(bx + bw * 0.4, yy + 4); ctx.lineTo(bx + bw - 2, yy - 2);
        ctx.lineTo(bx + bw - 2, yy + 13); ctx.lineTo(bx + bw * 0.4, yy + 19); ctx.lineTo(bx + 2, yy + 15); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#c8a878'; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.4; ctx.beginPath();
        ctx.moveTo(bx + 2, yy); ctx.lineTo(bx + bw * 0.4, yy + 4); ctx.lineTo(bx + bw - 2, yy - 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.strokeStyle = pal.dark; ctx.lineWidth = 2.4; ctx.globalAlpha = 0.55; ctx.beginPath();
      for (let yy = by + 18; yy < y + depth - 8; yy += 17) { ctx.moveTo(bx + 2, yy); ctx.lineTo(bx + bw * 0.4, yy + 4); ctx.lineTo(bx + bw - 2, yy - 2); }
      ctx.stroke(); ctx.globalAlpha = 1;
      ctx.strokeStyle = '#57493a'; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.6; ctx.beginPath();
      for (let i = 0; i < Math.floor(bw / 54); i++) { const cx0 = bx + 24 + i * 54 + hs(seed + i, 31) * 18; ctx.moveTo(cx0, by + 8); ctx.lineTo(cx0 - 6, by + depth * 0.45); ctx.lineTo(cx0 + 3, y + depth - 14); }
      ctx.stroke(); ctx.globalAlpha = 1;
      for (let i = 0; i < Math.floor(bw / 34); i++) {   // matas en el borde y enredaderas
        const vx = bx + 14 + i * 34 + hs(seed + i, 37) * 12;
        ctx.fillStyle = i % 2 ? '#5d8a4c' : '#6fa85e'; ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.ellipse(vx, by + 3, 12, 5.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#4c7440'; ctx.lineWidth = 2; ctx.globalAlpha = 0.75; ctx.beginPath();
        ctx.moveTo(vx, by + 6); ctx.quadraticCurveTo(vx + 5, by + depth * 0.3, vx - 3, by + Math.min(depth - 12, 34 + hs(seed + i, 41) * 40)); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    if (!multi && !MULTI_STYLE[style] && style !== 'barranca' && style !== 'parque' && style !== 'mercado' && q >= 0.72 && depth > 62) { // ventanas/arcos solo en hitos (V104: en residencial manda el multifamiliar o apoyo simple) (nunca parque/mercado/barranca)
      const arched = ['cantera', 'terminal', 'catedral', 'portales', 'basilica', 'plaza'].includes(style);
      const cols = Math.max(1, Math.floor(bw / 52)), rows = Math.max(1, Math.floor((depth - 44) / 58));
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const wx = bx + 12 + i * (bw - 24) / cols, wy = by + 26 + j * 58;
        if (wy + 34 > y + depth - 8) continue;
        const on = hs(seed + i * 17 + j * 131, 11) < (style === 'noche' || style === 'basilica' || style === 'plaza' ? 0.8 : 0.5);
        if (on && q >= 0.85) { const gl = glowSprite(); if (gl) { ctx.globalAlpha = style === 'noche' ? 0.30 : style === 'plaza' ? 0.42 : style === 'basilica' ? 0.26 : 0.16; ctx.drawImage(gl, wx - 16, wy - 8, 54, 54); } }   // V91/V92 ventana cálida
        ctx.fillStyle = on ? pal.lit : pal.win; ctx.globalAlpha = on ? (style === 'noche' ? 0.78 : style === 'plaza' ? 0.86 : style === 'basilica' ? 0.72 : 0.48) : 0.62;   // V95 nicho encendido de plaza
        if (arched) {
          ctx.beginPath(); ctx.moveTo(wx, wy + 34); ctx.lineTo(wx, wy + 11);
          ctx.arc(wx + 11, wy + 11, 11, Math.PI, 0); ctx.lineTo(wx + 22, wy + 34); ctx.closePath(); ctx.fill();
        } else ctx.fillRect(wx, wy, 20, 30);
      }
      ctx.globalAlpha = 1;
    }
    if (!multi && !MULTI_STYLE[style] && (style === 'cantera' || style === 'color') && q >= 0.72 && depth > 120 && bw > 130) {
      const balY = by + 64; // balcón corrido con barandal y macetas de geranios
      ctx.fillStyle = pal.dark; ctx.globalAlpha = 0.85; ctx.fillRect(bx + 8, balY, bw - 16, 4); ctx.globalAlpha = 1;
      ctx.strokeStyle = pal.dark; ctx.lineWidth = 1.8; ctx.globalAlpha = 0.7; ctx.beginPath();
      for (let xx = bx + 12; xx < bx + bw - 10; xx += 11) { ctx.moveTo(xx, balY - 13); ctx.lineTo(xx, balY); }
      ctx.moveTo(bx + 8, balY - 13); ctx.lineTo(bx + bw - 8, balY - 13); ctx.stroke(); ctx.globalAlpha = 1;
      for (let i = 0; i < Math.floor(bw / 52); i++) {
        const fx = bx + 26 + i * 52 + hs(seed + i, 23) * 14;
        ctx.fillStyle = '#5d8a52'; ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.ellipse(fx, balY - 15, 9, 5.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#a85f45'; ctx.fillRect(fx - 7, balY - 12, 14, 6);   // maceta de barro
        ctx.fillStyle = i % 2 ? '#d95f8a' : '#e8b84e';
        ctx.beginPath(); ctx.arc(fx - 4, balY - 18, 2.6, 0, Math.PI * 2); ctx.arc(fx + 4, balY - 16, 2.6, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    if (!multi && style === 'azotea') { // V72 pretil + tinaco (V101: el multifamiliar trae los suyos)
      ctx.fillStyle = pal.trim; ctx.fillRect(bx, by, bw, 7);
      ctx.fillStyle = pal.dark; ctx.fillRect(bx, by + 7, bw, 3);
      if (bw > 110) {
        const tx = bx + bw - 52;
        ctx.fillStyle = '#2c2c34'; ctx.fillRect(tx, by + 12, 34, 40);
        ctx.fillStyle = '#454552'; ctx.fillRect(tx, by + 12, 34, 7);
        ctx.fillStyle = '#5a5a68'; ctx.beginPath(); ctx.ellipse(tx + 17, by + 12, 17, 5, 0, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = '#1c1c22'; ctx.lineWidth = 2; ctx.strokeRect(tx, by + 12, 34, 40);
      }
    }
    if (!multi && (style === 'azotea' || style === 'noche')) { // bajante y farol de fachada
      ctx.fillStyle = pal.dark; ctx.fillRect(bx + bw - 16, by, 5, depth - 12);
      if (style === 'noche' && bw > 90) {
        const lx = bx + 20 + hs(seed, 13) * (bw - 40);
        const glow = glowSprite();
        if (glow) { ctx.globalAlpha = 0.85; ctx.drawImage(glow, lx - 42, by - 8, 84, 84); ctx.globalAlpha = 1; }   // V97 farol de fachada con halo legible
        ctx.fillStyle = '#fff0bc'; ctx.beginPath(); ctx.arc(lx, by + 34, 4.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (style === 'barranca') { // hiladas de piedra y musgo
      ctx.strokeStyle = pal.dark; ctx.lineWidth = 2; ctx.globalAlpha = 0.4; ctx.beginPath();
      for (let yy = by + 30; yy < y + depth - 12; yy += 30) { ctx.moveTo(bx + 4, yy); ctx.lineTo(bx + bw - 4, yy); }
      ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = '#7fae72';
      for (let i = 0; i < Math.floor(bw / 26); i++) {   // V111 musgo y matas densos sobre la roca
        ctx.globalAlpha = 0.65;
        ctx.beginPath(); ctx.ellipse(bx + 14 + i * 26 + hs(seed + i, 17) * 14, by + 16 + hs(seed + i, 19) * Math.max(10, depth - 50), 12, 5.5, 0, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (style === 'plaza' || style === 'noche' || style === 'basilica') {
      /* V84 · Identidad del lugar en el cuerpo que sostiene la repisa (detras de Sofia,
         enemigos y cristales: nunca tapa la jugabilidad ni la zona de aterrizaje).
         Plaza: jacarandas en jardinera en los extremos, faroles calidos, banca y alfombra
         de petalos. Colonias: farol de fachada, macetas de geranios y tendedero. */
      const lampAt = (lx) => {
        ctx.fillStyle = '#3a2e3e'; ctx.fillRect(lx - 2, y - 52, 4, 60);
        ctx.fillRect(lx - 7, y - 60, 14, 9);
        const glow = glowSprite();
        if (glow) { ctx.globalAlpha = 0.85; ctx.drawImage(glow, lx - 42, y - 98, 84, 84); ctx.globalAlpha = 1; }
        ctx.fillStyle = '#fff0bc'; ctx.beginPath(); ctx.arc(lx, y - 56, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,220,150,0.20)'; ctx.beginPath(); ctx.ellipse(lx, y + 8, 44, 7, 0, 0, Math.PI * 2); ctx.fill();
      };
      if (style === 'plaza') {
        const treeAt = (tx, flip) => {
          ctx.fillStyle = '#6e4a3a'; ctx.fillRect(tx - 16, y - 2, 32, 12);          // jardinera de cantera
          ctx.fillStyle = '#a87f62'; ctx.fillRect(tx - 16, y - 2, 32, 3);
          ctx.strokeStyle = '#4a3428'; ctx.lineWidth = 6; ctx.beginPath();        // tronco que sale de la jardinera
          ctx.moveTo(tx, y); ctx.quadraticCurveTo(tx + flip * 6, y - 44, tx + flip * 12, y - 78); ctx.stroke();
          ctx.lineWidth = 3.4; ctx.beginPath();
          ctx.moveTo(tx + flip * 8, y - 58); ctx.lineTo(tx - flip * 22, y - 84);
          ctx.moveTo(tx + flip * 11, y - 72); ctx.lineTo(tx + flip * 34, y - 96); ctx.stroke();
          const cols = ['#8a6ac0', '#a07cc8', '#b48fd4', '#7a5cb0'];
          for (let i = 0; i < 26; i++) {                                          // copa de jacaranda en flor
            const cx = tx + flip * 8 + (hs(seed + i, 301) - 0.5) * 96;
            const cy = y - 96 + (hs(seed + i, 303) - 0.5) * 52;
            ctx.fillStyle = cols[i % 4]; ctx.globalAlpha = 0.88;
            ctx.beginPath(); ctx.ellipse(cx, cy, 12 + hs(seed + i, 305) * 10, 8 + hs(seed + i, 307) * 6, hs(seed + i, 309) * 3, 0, Math.PI * 2); ctx.fill();
          }
          ctx.globalAlpha = 1;
          for (let i = 0; i < 14; i++) {                                          // petalos caidos al pie
            ctx.fillStyle = i % 2 ? '#c9a0e0' : '#a07cc8'; ctx.globalAlpha = 0.8;
            ctx.beginPath(); ctx.ellipse(tx + (hs(seed + i, 311) - 0.5) * 110, y + 5 + hs(seed + i, 313) * 5, 3.4, 1.7, 0, 0, Math.PI * 2); ctx.fill();
          }
          ctx.globalAlpha = 1;
        };
        if (bw > 150) { treeAt(bx + 30, 1); treeAt(bx + bw - 30, -1); }
        if (bw > 520) treeAt(bx + bw / 2, seed % 2 ? 1 : -1);
        if (bw > 240) { lampAt(bx + bw * 0.30); lampAt(bx + bw * 0.70); }
        else if (bw > 130) lampAt(bx + bw / 2);
        /* V95 · Guirnalda de focos bajo la cornisa y alfombra de petalos sobre ella:
           la losa ancha de la entrada se leia grisacea y generica; ahora el cuerpo es
           fachada de plaza de fiesta (tras la ruta, nunca sobre la superficie pisable). */
        if (bw > 260 && depth > 80 && q >= 0.72) {
          const gy = by + 34;
          ctx.strokeStyle = '#3a3352'; ctx.lineWidth = 1.6; ctx.globalAlpha = 0.85; ctx.beginPath();
          ctx.moveTo(bx + 16, gy); ctx.quadraticCurveTo(bx + bw / 2, gy + 26, bx + bw - 16, gy); ctx.stroke();
          ctx.globalAlpha = 1;
          const gn = Math.max(5, Math.floor(bw / 46));
          for (let i = 0; i < gn; i++) {
            const t = gn === 1 ? 0.5 : i / (gn - 1), u = 1 - t;
            const gx = u * u * (bx + 16) + 2 * u * t * (bx + bw / 2) + t * t * (bx + bw - 16);
            const gyy = u * u * gy + 2 * u * t * (gy + 26) + t * t * gy;
            const gl2 = glowSprite();
            if (gl2) { ctx.globalAlpha = 0.5; ctx.drawImage(gl2, gx - 15, gyy - 11, 30, 30); ctx.globalAlpha = 1; }
            ctx.fillStyle = i % 3 ? '#ffd98a' : '#f2b8d8';
            ctx.beginPath(); ctx.arc(gx, gyy + 4, 3.2, 0, Math.PI * 2); ctx.fill();
          }
          for (let i = 0; i < Math.floor(bw / 26); i++) {   // petalos caidos sobre la cornisa
            ctx.fillStyle = i % 2 ? '#dcb8f2' : '#c9a0e0'; ctx.globalAlpha = 0.85;
            ctx.beginPath(); ctx.ellipse(bx + 14 + i * 26 + hs(seed + i, 641) * 12, by + 3, 4.2, 2, hs(seed + i, 643) * 3, 0, Math.PI * 2); ctx.fill();
          }
          ctx.globalAlpha = 1;
          const up2 = ctx.createLinearGradient(0, y + effDepth - 90, 0, y + effDepth);   // luz de faroles subiendo por la fachada
          up2.addColorStop(0, 'rgba(255,190,125,0)'); up2.addColorStop(1, 'rgba(255,190,125,0.20)');
          ctx.fillStyle = up2; ctx.fillRect(bx, Math.max(by, y + effDepth - 90), bw, Math.min(90, effDepth - 10));
        }
        if (bw > 300 && depth > 90) {                                             // banca de plaza sobre el cuerpo
          const bnx = bx + bw / 2 - 34, bny = y + effDepth - 30;   // banca al pie del edificio, no flotando en la fachada
          ctx.fillStyle = '#3e5a4a'; ctx.fillRect(bnx, bny, 68, 5); ctx.fillRect(bnx, bny - 14, 68, 4);
          ctx.fillStyle = '#2e4438'; ctx.fillRect(bnx + 4, bny + 5, 5, 12); ctx.fillRect(bnx + 59, bny + 5, 5, 12);
          ctx.fillRect(bnx + 4, bny - 14, 4, 14); ctx.fillRect(bnx + 60, bny - 14, 4, 14);
        }
      } else if (style === 'basilica') {
        // V92 Zapopan: faroles de la Plaza de las Américas, macetas y papel picado de fiesta
        // bajo la cornisa (detrás de la ruta; nunca tapa jugabilidad ni aterrizaje).
        if (bw > 240) { lampAt(bx + bw * 0.30); lampAt(bx + bw * 0.70); }
        else if (bw > 130) lampAt(bx + bw / 2);
        for (let i = 0; i < Math.floor(bw / 64); i++) { if (hs(seed + i, 331) < 0.35) continue;
          const fx = bx + 40 + i * 64 + hs(seed + i, 329) * 16, fy = by + 44;
          if (fy > y + depth - 24) continue;
          ctx.fillStyle = '#5d8a52'; ctx.beginPath(); ctx.ellipse(fx, fy, 11, 6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#a85f45'; ctx.fillRect(fx - 8, fy + 3, 16, 8);
          ctx.fillStyle = i % 2 ? '#e86a92' : '#f2c14e';
          ctx.beginPath(); ctx.arc(fx - 5, fy - 4, 3, 0, Math.PI * 2); ctx.arc(fx + 5, fy - 3, 3, 0, Math.PI * 2); ctx.fill();
        }
        if (bw > 200 && depth > 110 && q >= 0.72) {            // papel picado de fiesta bajo la cornisa
          const ty = by + 78, cols = ['#e86a92', '#f2c14e', '#4fb3a9', '#8ab4e4', '#e88a4e', '#c88ade'];
          ctx.strokeStyle = '#4a3e58'; ctx.lineWidth = 1.8; ctx.globalAlpha = 0.85; ctx.beginPath();
          ctx.moveTo(bx + 18, ty); ctx.quadraticCurveTo(bx + bw / 2, ty + 16, bx + bw - 18, ty); ctx.stroke();
          ctx.globalAlpha = 1;
          const n = Math.max(4, Math.floor(bw / 44));
          for (let i = 0; i < n; i++) {
            const cx = bx + 34 + i * (bw - 68) / Math.max(1, n - 1);
            const cy = ty + 4 + Math.sin(i / Math.max(1, n - 1) * Math.PI) * 9;
            ctx.fillStyle = cols[(i + (seed % 6)) % cols.length]; ctx.globalAlpha = 0.92;
            ctx.beginPath(); ctx.moveTo(cx - 11, cy); ctx.lineTo(cx + 11, cy); ctx.lineTo(cx + 11, cy + 20);
            ctx.lineTo(cx, cy + 27); ctx.lineTo(cx - 11, cy + 20); ctx.closePath(); ctx.fill();
            ctx.globalAlpha = 0.5; ctx.fillStyle = '#fff3e0';
            ctx.beginPath(); ctx.arc(cx, cy + 10, 4, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
          }
        }
      } else {
        if (bw > 160) { lampAt(bx + 34); lampAt(bx + bw - 34); }
        else if (bw > 100) lampAt(bx + bw / 2);
        for (let i = 0; i < Math.floor(bw / 64); i++) { if (hs(seed + i, 319) < 0.35) continue;   // macetas de geranios, no papel tapiz
          const fx = bx + 40 + i * 64 + hs(seed + i, 317) * 16, fy = by + 44;
          if (fy > y + depth - 24) continue;
          ctx.fillStyle = '#5d8a52'; ctx.beginPath(); ctx.ellipse(fx, fy, 11, 6, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#a85f45'; ctx.fillRect(fx - 8, fy + 3, 16, 8);
          ctx.fillStyle = i % 2 ? '#e86a92' : '#f2c14e';
          ctx.beginPath(); ctx.arc(fx - 5, fy - 4, 3, 0, Math.PI * 2); ctx.arc(fx + 5, fy - 3, 3, 0, Math.PI * 2); ctx.fill();
        }
        if (depth > 80 && q >= 0.62) {   // V97 luz de farol subiendo por la fachada de la colonia (como la plaza V95, acotado a noche)
          const upN = ctx.createLinearGradient(0, y + effDepth - 100, 0, y + effDepth);
          upN.addColorStop(0, 'rgba(255,190,125,0)'); upN.addColorStop(1, 'rgba(255,190,125,0.22)');
          ctx.fillStyle = upN; ctx.fillRect(bx, Math.max(by, y + effDepth - 100), bw, Math.min(100, effDepth - 10));
        }
        if (bw > 200 && depth > 110 && q >= 0.72) {            // V90 tendedero de colonia bajo la cornisa
          const ty = by + 78, cols = ['#e86a92', '#f2e3c8', '#7ab5c9', '#f2c14e', '#e88a4e'];
          ctx.strokeStyle = '#4a3e58'; ctx.lineWidth = 1.8; ctx.globalAlpha = 0.85; ctx.beginPath();
          ctx.moveTo(bx + 18, ty); ctx.quadraticCurveTo(bx + bw / 2, ty + 16, bx + bw - 18, ty); ctx.stroke();
          ctx.globalAlpha = 1;
          const n = Math.max(3, Math.floor(bw / 64));
          for (let i = 0; i < n; i++) {
            const cx = bx + 34 + i * (bw - 68) / Math.max(1, n - 1);
            const cy = ty + 4 + Math.sin(i / Math.max(1, n - 1) * Math.PI) * 9;
            ctx.fillStyle = cols[(i + (seed % 5)) % cols.length]; ctx.globalAlpha = 0.92;
            ctx.fillRect(cx - 13, cy, 26, 32 + (i % 3) * 7);
          }
          ctx.globalAlpha = 1;
        }
      }
    }
    // Remate: sombra donde el cuerpo toca la plataforma de abajo, o desvanecido si termina en altura fija.
    if (sh) {
      ctx.globalAlpha = reaches ? 0.38 : 0.28;
      ctx.drawImage(sh, bx - 6, y + effDepth - 20, bw + 12, 40);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
  let bodyCacheWorld=null, bodyCache=new WeakMap(), bodyPaints=0, bodyDraws=0;
  function drawBody(ctx,G,p,sc,q){
    if(bodyCacheWorld!==G.world){bodyCacheWorld=G.world;bodyCache=new WeakMap();}
    const style=BODY_STYLE[sc.id]||'cantera', qb=q<0.72?0:q<0.85?1:2;
    const key=[sc.id,style,p.kind,Math.round(p.x2-p.x1),qb,p.sector?1:0].join('|');
    let e=bodyCache.get(p);
    if(!e||e.key!==key){
      const up=style==='plaza'?150:(style==='noche'||style==='basilica')?110:6;   // V84 copa jacaranda; V90/V92 el farol (y-98) ya no se recorta en la cache
      const multi=!!MULTI_STYLE[style]&&(p.x2-p.x1)>=MULTI_SCALE.anchoMinU+18;
      const w=Math.ceil(p.x2-p.x1)+36,h=(multi?MULTI_SCALE.altoU+34:354)+up;   // V104 edificio completo 551 u; V73 cuerpos al apoyo (≤300 u)
      let cv=null;
      if(doc&&doc.createElement){cv=doc.createElement('canvas');cv.width=w;cv.height=h;const x=cv.getContext&&cv.getContext('2d');
        if(x){const st=p.crState;p.crState='';x.translate(-(p.x1-18),-(p.y-up));paintBody(x,G,p,sc,q);p.crState=st;}else cv=null;}
      if(cv)cv.fija=true;   // V116.4
      e={key,cv,up};bodyCache.set(p,e);bodyPaints++;
    }
    if(!e.cv){paintBody(ctx,G,p,sc,q);return;}
    const jit=p.kind==='crumble'&&p.crState==='shake'?Math.sin(G.world.t*70+p.x1)*1.6:0;
    const nightBody=style==='plaza'||style==='noche'||style==='basilica'||style==='metro';   // V93 cuerpo de estación casi opaco
    const multi=!!MULTI_STYLE[style]&&(p.x2-p.x1)>=MULTI_SCALE.anchoMinU+18;
    ctx.save();
    /* V109 · Solo capas verdaderas entre tramos: el cuerpo (multifamiliar de 551 u o fachada)
       termina en el fin de SU tramo. Antes el edificio de Azoteas bajaba al Centro Histórico y
       tapaba el panel verdadero de la Catedral con una masa verde-agua pálida (lum 127, sat 66,
       lo peor de día en la auditoría V109); igual invadía Arcadas desde Zapopan. */
    if(sc&&sc.endY){ctx.beginPath();ctx.rect(p.x1-40,p.y-(e.up||6)-4,(p.x2-p.x1)+80,sc.endY-(p.y-(e.up||6))+4);ctx.clip();}
    ctx.globalAlpha=multi?(nightBody?0.94:0.82):nightBody?0.92:(style==='catedral'?0.56:0.66);ctx.drawImage(e.cv,p.x1-18+jit,p.y-(e.up||6));ctx.restore();bodyDraws++;   // V104 edificio verdadero casi opaco tras la ruta; V109 cuerpo de catedral más ligero: manda el panel
  }
  /** Primera pasada de cuerpos (antes de las superficies, para no tapar ninguna repisa). */
  function drawPlatformBodies(ctx, G, V, q) {
    if (!ctx || !G || !['guadalajara', 'huentitan', 'metro_l3'].includes(G.missionId) || G.room || !G.world) return 0;
    let n = 0;
    const list = [];
    for (const p of G.world.platforms) {
      const sc = p.scene >= 0 ? G.world.scenes[p.scene] : null;
      const alto = sc && MULTI_ZONAS.includes(sc.id) ? MULTI_SCALE.altoU + 24 : 40;   // V104: el edificio sigue en pantalla aunque su azotea salga por arriba
      if (p.y < V.y1 - alto || p.y > V.y2 + 40 || p.x2 < V.x1 || p.x1 > V.x2) continue;
      if (bodyEligible(G, p, sc)) list.push([p, sc]);
    }
    list.sort((a, b) => a[0].y - b[0].y); // de arriba abajo: las fachadas bajas tapan el remate de las altas
    for (const [p, sc] of list) { drawBody(ctx, G, p, sc, q == null ? 1 : q); n++; }
    return n;
  }

  NS.GdlScene = { drawBand, pintura, drawForeground, drawPlatformBodies, zones: Object.keys(ZONES), bodyStats:()=>({paints:bodyPaints,draws:bodyDraws}),
    bodyDepth: (G, p) => { const below = supportFor(G, p); return below != null && below !== Infinity ? { depth: Math.max(30, below - p.y - 4), reaches: true } : { depth: 170, reaches: false }; },
    zoneInfo: (id) => ZONES[id] ? { hour: ZONES[id].hour, mark: ZONES[id].mark, focus: ZONES[id].focus, night: !!ZONES[id].night, apagon: !!ZONES[id].apagon, plazaViva: !!ZONES[id].plazaViva, zapopanViva: !!ZONES[id].zapopanViva, metroVivo: !!ZONES[id].metroVivo, metroSubterraneo: !!ZONES[id].metroSubterraneo, barrancaViva: !!ZONES[id].barrancaViva, own: ZONES[id].own !== false, tunnel: !!ZONES[id].tunnel, centroViva: !!ZONES[id].centroViva } : null,
    bodyStyle: (id) => BODY_STYLE[id] || null,
    multifamiliar: { pisos: 5, escaleras: ['central', 'exterior'], colores: MULTI_PALS.dia.length,
      zonas: MULTI_ZONAS.slice(), escala: { ...MULTI_SCALE },
      variant: (style, seed) => { const v = multiVariant(style, seed); return { escalera: v.escalera, color: v.color }; },
      layout: (w, style, seed) => { const l = multiLayout(w, style, seed);
        return { escalera: l.escalera, color: l.color, stairW: l.stairW, stairX: l.stairX, puerta: { ...l.puerta }, altoU: l.altoU, pisoU: l.pisoU }; },
      paint: (ctx, x, y, w, style, seed) => paintMultifamiliar(ctx, x, y, w, style, seed, 1) },
    landmarkAlpha: 0, bodyAlpha: 0.66, bodyAlphaNight: 0.92, plazaTrees: true,   // V100: sin hito fantasma sobre la imagen propia
    coloniasViva: { markAlpha: 0, lampUp: 110, groundFade: 0.30, cuerpo: '#a8899c', sky: ZONES.gdl_noche.sky.slice(), ground: ZONES.gdl_noche.ground },   // V90
    plazaViva: { markAlpha: 0, groundFade: 0.24, sky: ZONES.plaza_jacarandas.sky.slice(), ground: ZONES.plaza_jacarandas.ground, pie: '#94748c', cuerpo: '#b294bc' },   // V91; V95 pie/cuerpo; V98 hito/fade/cuerpo
    zapopanViva: { markAlpha: 0, sky: ZONES.zapopan.sky.slice(), ground: ZONES.zapopan.ground },   // V92
    centroViva: { markAlpha: 0, sky: ZONES.centro_historico.sky.slice(), ground: ZONES.centro_historico.ground, cuerpo: '#b07a52', foco: ZONES.centro_historico.focus },   // V109
    metroVivo: { sky: ZONES.metro.sky.slice(), wall: '#5f8794', franja: '#a02c5c' },   // V93
    pulido110: { gradeDia: 'saturate(1.08) brightness(1.00)', gradeNoche: 'saturate(1.06) brightness(1.22)', liftTodos: true, mercado: 'puesto vivo repisas+faldon', metro: 'azulejo+anuncios+fluorescente' },
    pulido111: { barranca: 'roca viva estratos de color sin banda soleada ni azulejo', base: '#6e5a44' } };   // V111 pulido de mundos
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* ¡Se me fue el camión! — V68.1.0 · GUADALAJARA RECONOCIBLE (dibujado con código, sin imágenes nuevas).
   Los fondos pintados de los tramos de la misión 2 eran bonitos pero genéricos: azoteas, un túnel, un callejón y una
   barranca de cualquier ciudad. Este módulo dibuja lo que los hace de Guadalajara (datos verificados en fuentes; ver
   CAMBIOS_V68_1.txt):
   - Siluetas en el horizonte: la Catedral (dos torres neogóticas con azulejo amarillo y azul de Sayula), el Hospicio
     Cabañas y su cúpula, el Teatro Degollado (columnas corintias y frontón de Apolo y las musas), el Templo Expiatorio
     (neogótico, con reloj), La Minerva en su fuente, las torres modernas del poniente y el viaducto de la Línea 3 con su
     tren (la L3 va elevada en sus tramos norte y sur, rumbo a Zapopan y a Tlaquepaque, y subterránea bajo el Centro).
   - Línea 3 subterránea: letreros con las cinco estaciones reales del túnel (La Normal, Santuario, Guadalajara Centro,
     Independencia y Plaza de la Bandera), sus terminales (Arcos de Zapopan y Central de Autobuses), el transbordo a la
     Línea 2 en Guadalajara Centro y los colores de los mapas de las líneas (L3 rosa mexicano, L2 verde).
   - Tlaquepaque: Pueblo Mágico, El Parián y el Andador Independencia.
   - Barranca de Huentitán: el mirador y la señal del río Santiago, al fondo del cañón.
   Todo se pinta UNA vez en lienzos pequeños (caché) y en cada cuadro solo se copia. Las siluetas se funden por abajo
   con la ciudad pintada; el tren del viaducto se queda quieto con «Reducir movimiento». Lógica de colocación: render.js
   (franjas del fondo y letreros del tramo); aquí solo el dibujo. */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};
  const hasDoc = typeof document !== 'undefined' && typeof document.createElement === 'function';
  const REDUCED = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;

  /* ---------- Paletas ----------
     Atardecer: tomada del horizonte de las Azoteas (cielo #f4d1ba, cerros #7488b2, ciudad lejana #7e90b9–#8e94b2).
     El sol se pone a la derecha de las láminas: las caras derechas reciben la luz (`luz`, `borde`). */
  const TONES = {
    atardecer: {
      sombra: '#5f6890', cuerpo: '#747aa1', luz: '#a597b0', borde: '#f1c2a2', hueco: '#454b70', ventana: '#ffd9a0',
      oro: '#b99a58', oroLuz: '#e3c584', azul: '#566aa0', vidrio: '#7d8fb8', vidrioLuz: '#bac8e4', bronce: '#4f5577',
      agua: '#c9d8ef', foco: 0.35
    },
    // Noche: siluetas oscuras con ventanas encendidas, para los tramos de noche (colonias, Zapopan, andén). En la V68.1
    // ningún tramo la usa todavía: el horizonte va en Azoteas (atardecer), Centro Histórico, Los Portales y el primer
    // tramo (malva); ver GDL_HORIZON en render.js.
    noche: {
      sombra: '#262a48', cuerpo: '#30355a', luz: '#454874', borde: '#8e8cc4', hueco: '#191b31', ventana: '#ffcf78',
      oro: '#8f7a45', oroLuz: '#c2a463', azul: '#3d4b7c', vidrio: '#34406a', vidrioLuz: '#55658f', bronce: '#22253f',
      agua: '#7f93c4', foco: 1
    },
    /* Malva: la bruma rosada de la ciudad lejana de Centro Histórico y Los Portales. Se pinta al 88 % y, con el velo del
       tramo, el cuerpo queda en ~#7a5679 sobre un cielo ~#a36e99 (medido en el juego): un poco más claro que la
       catedral que traía pintada la capa (~#715172), para que se lea lejana sin perderse; el azulejo se lee dorado. */
    malva: {
      sombra: '#684975', cuerpo: '#7e5987', luz: '#9c72a0', borde: '#e8aebd', hueco: '#4d3459', ventana: '#ffd6a6',
      oro: '#d9a552', oroLuz: '#efc77f', azul: '#5a539e', vidrio: '#7b6fa6', vidrioLuz: '#b4a0cf', bronce: '#4f3a62',
      agua: '#d4bee4', foco: 0.35
    }
  };
  const tone = (k) => TONES[k] || TONES.atardecer;
  const rgba = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; };

  /* ---------- Lienzos en caché ---------- */
  const cache = new Map();
  /** Lienzo de w × h unidades a `res` px por unidad; `paint(x, w, h)` dibuja en unidades. Se guarda por clave. */
  function sprite(key, w, h, res, paint) {
    if (cache.has(key)) return cache.get(key);
    let c = null;
    if (hasDoc) {
      c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w * res)); c.height = Math.max(1, Math.ceil(h * res));
      const x = c.getContext('2d');
      if (x) { x.scale(res, res); paint(x, w, h); c._u = { w, h }; } else c = null;
    }
    if (cache.size > 48) cache.delete(cache.keys().next().value);
    if (c) c.fija = true;   // V116.4
    cache.set(key, c);
    return c;
  }
  /* Fundido de la base: la silueta se pierde entre los techos pintados (sin borde recto abajo). Un solo relleno de todo
     el lienzo: 'destination-in' borra lo que queda FUERA de la figura que se pinta, así que dos rellenos (arriba y abajo)
     se borrarían uno al otro. */
  function fadeBase(x, w, h, from) {
    const g = x.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(from, 'rgba(0,0,0,1)');
    g.addColorStop(from + (1 - from) * 0.6, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.globalCompositeOperation = 'destination-in';
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'source-over';
  }

  /* ---------- Primitivas (unidades) ---------- */
  function rect(x, c, x0, y0, w, h, a = 1) { x.globalAlpha = a; x.fillStyle = c; x.fillRect(x0, y0, w, h); x.globalAlpha = 1; }
  function poly(x, c, pts, a = 1) {
    x.globalAlpha = a; x.fillStyle = c; x.beginPath(); x.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]);
    x.closePath(); x.fill(); x.globalAlpha = 1;
  }
  function circ(x, c, cx, cy, r, a = 1) { x.globalAlpha = a; x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1; }
  // Ventana de medio punto (arco romano) y ventana ojival (arco gótico).
  function archWin(x, c, x0, y0, w, h, a = 1) {
    x.globalAlpha = a; x.fillStyle = c; x.beginPath();
    x.moveTo(x0, y0 + h); x.lineTo(x0, y0 + w / 2); x.arc(x0 + w / 2, y0 + w / 2, w / 2, Math.PI, 0); x.lineTo(x0 + w, y0 + h);
    x.closePath(); x.fill(); x.globalAlpha = 1;
  }
  function gothicWin(x, c, x0, y0, w, h, a = 1) {
    x.globalAlpha = a; x.fillStyle = c; x.beginPath();
    x.moveTo(x0, y0 + h); x.lineTo(x0, y0 + w * 0.7);
    x.quadraticCurveTo(x0, y0 + w * 0.15, x0 + w / 2, y0); x.quadraticCurveTo(x0 + w, y0 + w * 0.15, x0 + w, y0 + w * 0.7);
    x.lineTo(x0 + w, y0 + h); x.closePath(); x.fill(); x.globalAlpha = 1;
  }
  // Bloque con su cara iluminada (derecha) y un filo de luz del atardecer.
  function block(x, T, x0, y0, w, h, lit = 0.42) {
    rect(x, T.cuerpo, x0, y0, w, h);
    rect(x, T.luz, x0 + w * (1 - lit), y0, w * lit, h, 0.75);
    rect(x, T.borde, x0 + w - Math.min(1.1, w * 0.08), y0, Math.min(1.1, w * 0.08), h, 0.55);
  }
  function cornice(x, T, x0, y, w, d = 1.4) { rect(x, T.luz, x0 - 0.8, y, w + 1.6, d, 0.9); rect(x, T.borde, x0 + w * 0.55, y, w * 0.45 + 0.8, d * 0.6, 0.5); }
  // Chapitel: pirámide esbelta. `tiles`: azulejo de la Catedral (oro con zigzag azul).
  function spire(x, T, cx, yBase, wBase, hgt, tiles) {
    const tip = yBase - hgt, hw = wBase / 2;
    poly(x, tiles ? T.oro : T.cuerpo, [cx - hw, yBase, cx, tip, cx + hw, yBase]);
    poly(x, tiles ? T.oroLuz : T.luz, [cx, tip, cx + hw, yBase, cx + hw * 0.15, yBase], 0.85);
    if (tiles) {
      // Zigzag de azulejo azul (chevrones) a lo alto del chapitel.
      x.strokeStyle = T.azul; x.lineWidth = Math.max(0.6, wBase * 0.07); x.globalAlpha = 0.85;
      for (let k = 1; k <= 4; k++) {
        const y = yBase - hgt * (k * 0.19), half = hw * (1 - k * 0.19);
        x.beginPath(); x.moveTo(cx - half, y + half * 0.5); x.lineTo(cx, y - half * 0.15); x.lineTo(cx + half, y + half * 0.5); x.stroke();
      }
      x.globalAlpha = 1;
    }
    // Cruz del remate.
    rect(x, T.borde, cx - 0.35, tip - 3.4, 0.7, 3.6, 0.9); rect(x, T.borde, cx - 1.2, tip - 2.6, 2.4, 0.6, 0.9);
  }
  function lit(T, k) { return T.foco >= 1 ? 0.95 : k; }

  /* ---------- Monumentos (base al pie del lienzo, centrados) ---------- */
  const LANDMARKS = {
    /* Catedral Metropolitana: dos torres con campanario y chapiteles neogóticos de azulejo amarillo con dibujos azules
       (terminadas en 1854 tras el sismo de 1818); fachada con portada y frontón; cúpula detrás. */
    catedral: {
      w: 124, h: 176, paint(x, W, H, T) {
        const B = H;
        // Cúpula (detrás de la fachada): tambor, media naranja de azulejo y linternilla.
        block(x, T, 49, B - 82, 26, 12);
        x.fillStyle = T.oro; x.beginPath(); x.ellipse(62, B - 82, 14, 15, 0, Math.PI, 0); x.fill();
        x.fillStyle = T.oroLuz; x.globalAlpha = 0.8; x.beginPath(); x.ellipse(62, B - 82, 14, 15, 0, -Math.PI / 2, 0); x.lineTo(62, B - 82); x.fill(); x.globalAlpha = 1;
        block(x, T, 59, B - 104, 6, 8); spire(x, T, 62, B - 104, 7, 6, false);
        // Cuerpo central: portada de medio punto, ventana coral y frontón con remate.
        block(x, T, 32, B - 60, 60, 60, 0.35);
        cornice(x, T, 32, B - 38, 60);
        poly(x, T.cuerpo, [34, B - 60, 62, B - 75, 90, B - 60]); poly(x, T.luz, [62, B - 75, 90, B - 60, 62, B - 60], 0.7);
        rect(x, T.borde, 61.4, B - 81, 1.2, 6, 0.8); rect(x, T.borde, 59.6, B - 79, 4.8, 1, 0.8);
        archWin(x, T.hueco, 55, B - 27, 14, 27);
        archWin(x, lit(T, 0.85) > 0.9 ? T.ventana : T.hueco, 58.5, B - 52, 7, 10, lit(T, 0.9));
        for (const wx of [40, 80]) archWin(x, T.hueco, wx, B - 30, 5, 12, 0.9);
        // Torres: cuerpo, cornisa, campanario con dos arcos, cornisa, tambor ochavado con pináculos y chapitel de azulejo.
        for (const tx of [6, 92]) {
          block(x, T, tx, B - 66, 26, 66);
          for (const wy of [B - 50, B - 30]) archWin(x, T.hueco, tx + 10, wy, 6, 11, 0.85);
          cornice(x, T, tx, B - 66, 26, 1.8);
          block(x, T, tx + 2, B - 88, 22, 22);
          archWin(x, T.hueco, tx + 4.5, B - 84, 6, 15); archWin(x, T.hueco, tx + 15.5, B - 84, 6, 15);
          if (T.foco >= 1) { archWin(x, T.ventana, tx + 5.5, B - 80, 4, 9, 0.5); archWin(x, T.ventana, tx + 16.5, B - 80, 4, 9, 0.5); }
          cornice(x, T, tx + 2, B - 88, 22, 1.6);
          block(x, T, tx + 5, B - 96, 16, 8);
          for (const px of [tx + 3, tx + 21]) poly(x, T.luz, [px, B - 88, px + 1.1, B - 99, px + 2.2, B - 88], 0.95);
          spire(x, T, tx + 13, B - 96, 16, 74, true);
        }
      }
    },
    /* Templo Expiatorio: neogótico (1897–1972), torre central con el reloj de los apóstoles y aguja con crestería. */
    expiatorio: {
      w: 76, h: 156, paint(x, W, H, T) {
        const B = H;
        block(x, T, 6, B - 46, 64, 46, 0.4);
        for (let px = 8; px < 68; px += 8) poly(x, T.luz, [px, B - 46, px + 1.6, B - 53, px + 3.2, B - 46], 0.9);
        for (const tx of [6, 62]) { block(x, T, tx, B - 60, 8, 60); spire(x, T, tx + 4, B - 60, 8, 12, false); }
        gothicWin(x, T.hueco, 32, B - 24, 12, 24);
        circ(x, T.hueco, 38, B - 34, 5.2); circ(x, T.ventana, 38, B - 34, 3.6, lit(T, 0.35));
        for (const wx of [16, 54]) gothicWin(x, T.hueco, wx, B - 38, 5, 16, 0.9);
        // Torre: reloj, campanario de arcos ojivales, pináculos y aguja con ganchillos.
        block(x, T, 29, B - 100, 18, 54);
        circ(x, T.borde, 38, B - 66, 4.6, 0.95); circ(x, T.hueco, 38, B - 66, 3.4, 0.9);
        x.strokeStyle = T.borde; x.lineWidth = 0.7; x.beginPath(); x.moveTo(38, B - 66); x.lineTo(38, B - 68.8); x.moveTo(38, B - 66); x.lineTo(40, B - 66); x.stroke();
        gothicWin(x, T.hueco, 31.5, B - 94, 5, 16); gothicWin(x, T.hueco, 39.5, B - 94, 5, 16);
        cornice(x, T, 29, B - 100, 18, 1.6);
        for (const px of [28, 45]) poly(x, T.luz, [px, B - 100, px + 1.5, B - 110, px + 3, B - 100], 0.95);
        spire(x, T, 38, B - 100, 14, 52, false);
        for (let k = 1; k < 6; k++) {
          const y = B - 100 - k * 8.5, hw = 7 * (1 - k * 8.5 / 52);
          rect(x, T.luz, 38 - hw - 1.2, y, 1.2, 1.2, 0.9); rect(x, T.borde, 38 + hw, y, 1.2, 1.2, 0.8);
        }
      }
    },
    /* Hospicio Cabañas (Patrimonio de la Humanidad): edificio largo y bajo, pórtico neoclásico y la gran cúpula de la
       capilla (la del «Hombre de fuego» de Orozco) sobre su tambor, con linternilla. */
    cabanas: {
      w: 160, h: 98, paint(x, W, H, T) {
        const B = H;
        block(x, T, 0, B - 27, 160, 27, 0.3);
        cornice(x, T, 0, B - 27, 160, 1.6);
        for (let wx = 5; wx < 156; wx += 8) { if (wx > 58 && wx < 100) continue; rect(x, T.hueco, wx, B - 19, 2.4, 5, 0.9); rect(x, T.hueco, wx, B - 9, 2.4, 6, 0.8); }
        for (const px of [0, 146]) { block(x, T, px, B - 32, 14, 32); cornice(x, T, px, B - 32, 14, 1.2); }
        // Tambor con ventanas, cúpula con nervaduras y linternilla.
        block(x, T, 63, B - 56, 34, 16);
        for (let wx = 66; wx < 95; wx += 5) archWin(x, T.hueco, wx, B - 53, 2.4, 9, 0.9);
        cornice(x, T, 63, B - 56, 34, 1.4);
        x.fillStyle = T.cuerpo; x.beginPath(); x.ellipse(80, B - 56, 18, 17, 0, Math.PI, 0); x.fill();
        x.fillStyle = T.luz; x.globalAlpha = 0.85; x.beginPath(); x.ellipse(80, B - 56, 18, 17, 0, -Math.PI / 2, 0); x.lineTo(80, B - 56); x.fill(); x.globalAlpha = 1;
        x.strokeStyle = T.sombra; x.lineWidth = 0.6; x.globalAlpha = 0.6;
        for (const k of [-0.55, 0, 0.55]) { x.beginPath(); x.moveTo(80 + 18 * k, B - 56); x.quadraticCurveTo(80 + 10 * k, B - 70, 80, B - 73); x.stroke(); }
        x.globalAlpha = 1;
        block(x, T, 76.5, B - 82, 7, 10);
        x.fillStyle = T.luz; x.beginPath(); x.ellipse(80, B - 82, 4.2, 4, 0, Math.PI, 0); x.fill();
        rect(x, T.borde, 79.5, B - 91, 1, 5, 0.9);
        // Pórtico: cuatro columnas y frontón (delante de la cúpula).
        block(x, T, 60, B - 33, 40, 33, 0.35);
        for (let k = 0; k < 4; k++) { rect(x, T.hueco, 64 + k * 9.6, B - 29, 4.6, 29, 0.65); rect(x, T.luz, 62 + k * 9.6, B - 29, 2, 29, 0.9); }
        poly(x, T.cuerpo, [58, B - 33, 80, B - 43, 102, B - 33]); poly(x, T.luz, [80, B - 43, 102, B - 33, 80, B - 33], 0.75);
      }
    },
    /* Teatro Degollado: pórtico de columnas corintias y frontón con el relieve de Apolo y las nueve musas; la caja del
       escenario asoma detrás. */
    degollado: {
      w: 94, h: 76, paint(x, W, H, T) {
        const B = H;
        block(x, T, 18, B - 64, 58, 26); cornice(x, T, 18, B - 64, 58, 1.4);
        block(x, T, 0, B - 40, 94, 40, 0.32);
        rect(x, T.luz, 0, B - 4, 94, 4, 0.9);                  // escalinata
        rect(x, T.luz, 4, B - 42, 86, 4, 0.95);                // entablamento
        for (let k = 0; k < 8; k++) {
          const cx = 8 + k * 11.1;
          rect(x, T.hueco, cx + 2.4, B - 37, 6, 33, 0.7);       // sombra entre columnas
          rect(x, T.luz, cx, B - 38, 2.8, 34, 0.95);            // fuste
          rect(x, T.borde, cx - 0.6, B - 39, 4, 1.4, 0.7);       // capitel
        }
        poly(x, T.cuerpo, [2, B - 42, 47, B - 57, 92, B - 42]); poly(x, T.luz, [47, B - 57, 92, B - 42, 47, B - 42], 0.75);
        poly(x, T.borde, [16, B - 43.5, 47, B - 53.5, 78, B - 43.5], 0.35);   // relieve de Apolo y las musas
      }
    },
    /* La Minerva: la diosa con casco, lanza y escudo sobre su pedestal, en medio de la fuente de la glorieta. */
    minerva: {
      w: 40, h: 88, paint(x, W, H, T) {
        const B = H;
        rect(x, T.luz, 0, B - 6, 40, 6, 0.9); rect(x, T.agua, 2, B - 7.5, 36, 1.5, 0.8);
        x.strokeStyle = T.agua; x.lineWidth = 0.7; x.globalAlpha = 0.7;
        for (const [a, b] of [[8, 14], [32, 26], [14, 18], [26, 22]]) { x.beginPath(); x.moveTo(a, B - 7); x.quadraticCurveTo((a + b) / 2, B - 17, b, B - 12); x.stroke(); }
        x.globalAlpha = 1;
        block(x, T, 13, B - 16, 14, 10); block(x, T, 15.5, B - 50, 9, 34); block(x, T, 13, B - 54, 14, 4);
        // Estatua (bronce): túnica, cabeza con casco y cimera, escudo a un lado y lanza al otro.
        poly(x, T.bronce, [16, B - 54, 24, B - 54, 22, B - 71, 18, B - 71]);
        circ(x, T.bronce, 20, B - 73.5, 2.8);
        poly(x, T.bronce, [18, B - 75, 20, B - 80, 22.4, B - 75]);
        circ(x, T.bronce, 14.5, B - 63, 4); circ(x, T.borde, 15.3, B - 63.6, 1.3, 0.6);
        rect(x, T.bronce, 24.6, B - 86, 1, 34); poly(x, T.bronce, [23.9, B - 86, 25.1, B - 90, 26.3, B - 86]);
        rect(x, T.borde, 21.6, B - 71, 0.8, 16, 0.5);
      }
    },
    // Torres modernas del poniente (genéricas: no copian ningún edificio en particular).
    torres: {
      w: 124, h: 128, paint(x, W, H, T) {
        const B = H;
        const towers = [[0, 24, 88], [30, 32, 116], [68, 26, 74], [98, 22, 58]];
        for (const [x0, w, h] of towers) {
          rect(x, T.vidrio, x0, B - h, w, h);
          rect(x, T.vidrioLuz, x0 + w * 0.62, B - h, w * 0.38, h, 0.7);
          rect(x, T.borde, x0 + w - 0.9, B - h, 0.9, h, 0.5);
          for (let y = B - h + 4; y < B; y += 5) rect(x, T.sombra, x0, y, w, 0.6, 0.45);
          if (T.foco >= 1) for (let y = B - h + 6; y < B - 4; y += 10) for (let wx = x0 + 3; wx < x0 + w - 3; wx += 6) if (((wx * 7 + y * 3) | 0) % 5 === 0) rect(x, T.ventana, wx, y, 2.4, 2, 0.85);
        }
        poly(x, T.vidrioLuz, [30, B - 116, 62, B - 128, 62, B - 116], 0.9);   // remate inclinado
        rect(x, T.borde, 12, B - 98, 0.8, 10, 0.8);                             // antena
      }
    }
  };

  const RES = 2;   // px por unidad de los lienzos de siluetas (nítido hasta ~2× de escala en pantalla)
  /** Lienzo de un monumento con su paleta; `fade` = fracción del alto donde empieza el fundido de la base. */
  function landmark(kind, toneKey, fade = 0.8) {
    const L = LANDMARKS[kind];
    if (!L) return null;
    const T = tone(toneKey);
    return sprite('lm|' + kind + '|' + toneKey + '|' + fade, L.w, L.h, RES, (x, w, h) => { L.paint(x, w, h, T); fadeBase(x, w, h, fade); });
  }

  /** Viaducto elevado de la Línea 3 con su tren, en unidades del mundo. `t` en segundos (0 = tren quieto); `alpha` =
      opacidad de todo; las puntas se pierden en la bruma (sin cortes rectos donde termina). */
  function viaduct(c, x1, x2, y, s, toneKey, t, alpha = 1) {
    const T = tone(toneKey), deck = 4.2 * s, pier = 3 * s, step = 64 * s, pierH = 20 * s;
    const span0 = Math.max(1, x2 - x1), F = Math.min(70 * s, span0 / 3), f = F / span0;
    const ramp = (px) => Math.max(0, Math.min(1, (px - x1) / F, (x2 - px) / F));
    const a0 = c.globalAlpha;
    // Pilas (se pierden hacia abajo entre la ciudad y hacia las puntas).
    const g = c.createLinearGradient(0, y, 0, y + pierH);
    g.addColorStop(0, T.cuerpo); g.addColorStop(1, rgba(T.cuerpo, 0));
    c.fillStyle = g;
    for (let px = x1 + step * 0.5; px < x2; px += step) {
      const k = ramp(px);
      if (k <= 0.02) continue;
      c.globalAlpha = a0 * alpha * 0.85 * k;
      c.fillRect(px - pier / 2, y, pier, pierH);
    }
    // Tablero con su filo de luz: degradado horizontal que se desvanece en las puntas.
    const band = (col, y0, h) => {
      const gx = c.createLinearGradient(x1, 0, x2, 0);
      gx.addColorStop(0, rgba(col, 0)); gx.addColorStop(f, rgba(col, 1)); gx.addColorStop(1 - f, rgba(col, 1)); gx.addColorStop(1, rgba(col, 0));
      c.fillStyle = gx; c.fillRect(x1, y0, x2 - x1, h);
    };
    c.globalAlpha = a0 * alpha * 0.85;
    band(T.cuerpo, y - deck, deck); band(T.luz, y - deck, deck * 0.35);
    // Tren de tres carros (blanco con la franja rosa de la L3 y ventanas; con luz de noche) que cruza y vuelve a salir.
    const carW = 27 * s, carH = 7.4 * s, gapC = 1.6 * s, len = 3 * carW + 2 * gapC, span = x2 - x1 + len;
    const ph = t ? ((t * 52 * s) % (span + 520 * s)) : span * 0.42;
    const tx = x1 - len + ph, kt = ramp(tx + len / 2);
    if (tx < x2 && tx + len > x1 && kt > 0.02) {
      c.save(); c.beginPath(); c.rect(x1, y - deck - carH - 3 * s, x2 - x1, carH + 3 * s); c.clip();
      const A = a0 * alpha * kt;
      for (let k = 0; k < 3; k++) {
        const cx = tx + k * (carW + gapC), top = y - deck - carH;
        c.fillStyle = T.foco >= 1 ? '#c9cfe6' : '#dfe2ee'; c.globalAlpha = A * 0.92; c.fillRect(cx, top, carW, carH);
        c.fillStyle = T.hueco; c.globalAlpha = A * 0.85;
        for (let wx = cx + 2.2 * s; wx < cx + carW - 3 * s; wx += 4.4 * s) c.fillRect(wx, top + 1.4 * s, 2.8 * s, 2.6 * s);
        if (T.foco >= 1) { c.fillStyle = T.ventana; c.globalAlpha = A * 0.75; for (let wx = cx + 2.2 * s; wx < cx + carW - 3 * s; wx += 4.4 * s) c.fillRect(wx, top + 1.4 * s, 2.8 * s, 2.6 * s); }
        c.fillStyle = '#d9468e'; c.globalAlpha = A * 0.85; c.fillRect(cx, top + carH - 1.6 * s, carW, 0.9 * s);   // franja del color de la L3
      }
      c.fillStyle = '#fff3c4'; c.globalAlpha = A * 0.95; c.beginPath(); c.arc(tx + len - 0.6 * s, y - deck - 2.2 * s, 1.1 * s, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    c.globalAlpha = a0;
  }

  /* ---------- Letreros del mundo (se pintan una vez, en unidades) ---------- */
  const ROSA = '#e4007c', VERDE_L2 = '#00a05a', GRAFITO = '#23262d';
  const FONT = (px, w = 900) => `${w} ${px}px system-ui,-apple-system,Segoe UI,sans-serif`;
  /** Texto en una línea; con `maxW` se achica la letra hasta caber (los nombres largos no se salen del letrero). */
  function txt(x, s, cx, cy, px, color, align = 'center', w = 900, maxW = 0) {
    x.font = FONT(px, w);
    if (maxW) { const m = x.measureText(s).width; if (m > maxW) x.font = FONT(px * maxW / m, w); }
    x.textAlign = align; x.textBaseline = 'middle'; x.fillStyle = color; x.fillText(s, cx, cy);
  }
  function rr(x, c, x0, y0, w, h, r, a = 1) {
    x.globalAlpha = a; x.fillStyle = c; x.beginPath();
    if (x.roundRect) x.roundRect(x0, y0, w, h, r); else x.rect(x0, y0, w, h);
    x.fill(); x.globalAlpha = 1;
  }
  function roundel(x, cx, cy, r, color, label) {
    circ(x, '#ffffff', cx, cy, r + 1.2); circ(x, color, cx, cy, r);
    txt(x, label, cx, cy + 0.5, r * 1.25, '#ffffff');
  }
  /* `cords`: tirantes para colgar el letrero (render.js los alarga hasta el techo que se le dé): `at` = x de cada uno,
     `w` = grosor, `y` = dónde empiezan (todo en unidades del letrero) y su color. `post`: colores del poste (cuerpo y
     filo de luz) si no es de madera. */
  const SIGNS = {
    // Nombre de la estación (Guadalajara Centro: la estación de la L3 bajo el Centro, con transbordo a la L2).
    estacion: {
      w: 214, h: 50, cords: { at: [50.7, 162.7], w: 1.4, y: 0, color: '#7d838c' }, paint(x, W, H) {
        rect(x, '#7d838c', 50, 0, 1.4, 9); rect(x, '#7d838c', W - 52, 0, 1.4, 9);   // tirantes al techo
        rr(x, '#0f1115', 1, 9, W - 2, H - 10, 5, 0.55);
        rr(x, GRAFITO, 0, 8, W, H - 10, 5);
        rect(x, ROSA, 0, 8, W, 3.4);
        roundel(x, 20, 29, 11, ROSA, '3');
        txt(x, 'GUADALAJARA CENTRO', 38, 25.5, 14.5, '#ffffff', 'left', 900, W - 38 - 28);
        txt(x, 'LÍNEA 3 · TRANSBORDO A LÍNEA 2', 38, 39, 7.2, '#c9ced6', 'left', 800, W - 38 - 28);
        roundel(x, W - 14, 29, 7.5, VERDE_L2, '2');
      }
    },
    // Diagrama del tramo subterráneo: sus cinco estaciones, en orden, entre las dos terminales de la línea.
    ruta: {
      w: 330, h: 64, paint(x, W, H) {
        rr(x, '#0f1115', 2, 2, W - 2, H - 2, 5, 0.45);
        rr(x, '#f3f2ee', 0, 0, W - 2, H - 2, 5);
        txt(x, 'LÍNEA 3 · TRAMO SUBTERRÁNEO', 10, 9, 7, '#2a2d33', 'left');
        roundel(x, W - 16, 10, 6.5, ROSA, '3');
        const y = 33, a = 34, b = W - 36;
        txt(x, '← ARCOS DE ZAPOPAN', 6, y - 11, 5.4, '#5b5f68', 'left', 800);
        txt(x, 'CENTRAL DE AUTOBUSES →', W - 8, y - 11, 5.4, '#5b5f68', 'right', 800);
        rect(x, ROSA, 8, y - 2.4, W - 18, 4.8);
        const names = ['LA NORMAL', 'SANTUARIO', 'GUADALAJARA CENTRO', 'INDEPENDENCIA', 'PLAZA DE LA BANDERA'];
        names.forEach((n, i) => {
          const cx = a + (b - a) * i / (names.length - 1), here = i === 2;
          circ(x, '#ffffff', cx, y, here ? 5.6 : 4.2); circ(x, here ? GRAFITO : ROSA, cx, y, here ? 3.8 : 2.6);
          txt(x, n, cx, i % 2 ? y + 16 : y + 10, 5.6, here ? '#111318' : '#3a3e46', 'center', here ? 900 : 800, 86);
          if (here) { roundel(x, cx + 9, y - 8, 4.2, VERDE_L2, '2'); txt(x, 'ESTÁS AQUÍ', cx, y + 22.5, 5, ROSA); }
        });
      }
    },
    // Sentido de cada vía (el tren de la vía 1 corre hacia la izquierda y el de la vía 2 hacia la derecha).
    dir_zapopan: {
      w: 196, h: 26, paint(x, W, H) {
        rr(x, GRAFITO, 0, 2, W, H - 2, 4); rect(x, ROSA, 0, H - 3, W, 3);
        txt(x, '←', 12, 12.5, 12, '#ffffff'); txt(x, 'DIRECCIÓN ARCOS DE ZAPOPAN', 25, 13, 9, '#ffffff', 'left', 900, W - 32);
      }
    },
    dir_central: {
      w: 212, h: 26, paint(x, W, H) {
        rr(x, GRAFITO, 0, 2, W, H - 2, 4); rect(x, ROSA, 0, H - 3, W, 3);
        txt(x, 'DIRECCIÓN CENTRAL DE AUTOBUSES', W - 25, 13, 9, '#ffffff', 'right', 900, W - 32); txt(x, '→', W - 12, 12.5, 12, '#ffffff');
      }
    },
    // Transbordo gratuito a la Línea 2: se cruza a su estación Plaza Universidad (la L2 corre bajo la Av. Juárez).
    transbordo: {
      w: 150, h: 28, cords: { at: [30, 120], w: 1.4, y: 2, color: '#7d838c' }, paint(x, W, H) {
        rr(x, '#f3f2ee', 0, 2, W, H - 2, 4); rect(x, VERDE_L2, 0, 2, 5, H - 2);
        roundel(x, 19, 15, 8, VERDE_L2, '2');
        txt(x, 'TRANSBORDO A LÍNEA 2', 32, 12, 8.6, '#1d2026', 'left', 900, W - 38); txt(x, 'PLAZA UNIVERSIDAD →', 32, 21.5, 6, '#4c5059', 'left', 800, W - 38);
      }
    },
    // Tlaquepaque: letrero de bienvenida (madera y cantera), placa de calle y flecha a El Parián.
    tlaquepaque: {
      w: 230, h: 58, cords: { at: [23.1, 207.1], w: 2.2, y: 0, color: '#3a2618' }, paint(x, W, H) {
        rect(x, '#3a2618', 22, 0, 2.2, 12); rect(x, '#3a2618', W - 24, 0, 2.2, 12);
        rr(x, '#2a1a12', 2, 12, W - 2, H - 12, 6, 0.5);
        rr(x, '#6b3f25', 0, 10, W - 2, H - 12, 6);
        rr(x, '#8a5532', 4, 14, W - 10, H - 20, 4);
        const tiles = ['#1f5fa8', '#f2c230', '#d6452f', '#2f8f5b'];
        for (let i = 0; i < 18; i++) rect(x, tiles[i % 4], 10 + i * 11.6, 17, 9, 3.2, 0.9);
        txt(x, 'SAN PEDRO TLAQUEPAQUE', W / 2 - 1, 32, 13.4, '#fff1d6', 'center', 900, W - 24);
        txt(x, 'PUEBLO MÁGICO · BARRO Y ARTESANÍA', W / 2 - 1, 45, 7, '#ffd9a0', 'center', 800, W - 24);
      }
    },
    andador: {
      w: 128, h: 24, post: ['#2e3238', '#5d646f'], paint(x, W, H) {
        rr(x, '#ffffff', 0, 0, W, H, 3); rr(x, '#1f4f8f', 2, 2, W - 4, H - 4, 2.4);
        txt(x, 'ANDADOR INDEPENDENCIA', W / 2, 12.5, 8.4, '#ffffff', 'center', 900, W - 10);
      }
    },
    parian: {
      w: 104, h: 30, paint(x, W, H) {
        rr(x, '#2b1a12', 0, 4, W, H - 4, 3, 0.45);
        poly(x, '#7a2f2a', [0, 2, W - 16, 2, W, 15, W - 16, 28, 0, 28]);
        poly(x, '#a94436', [3, 5, W - 18, 5, W - 5, 15, W - 18, 25, 3, 25]);
        txt(x, 'EL PARIÁN', (W - 14) / 2 + 2, 15.5, 10.5, '#fff1d6', 'center', 900, W - 24);
      }
    },
    // Barranca de Huentitán: mirador de la orilla y señal del sendero hacia el río.
    mirador: {
      w: 156, h: 40, paint(x, W, H) {
        rr(x, '#1b2a20', 2, 2, W - 2, H - 2, 4, 0.5);
        rr(x, '#5b3b22', 0, 0, W - 2, H - 2, 4); rr(x, '#7b5532', 3, 3, W - 8, H - 8, 3);
        txt(x, 'MIRADOR', (W - 2) / 2, 13, 8.4, '#ffe3b0');
        txt(x, 'BARRANCA DE HUENTITÁN', (W - 2) / 2, 26, 10, '#fff4dc', 'center', 900, W - 14);
      }
    },
    sendero: {
      w: 108, h: 30, paint(x, W, H) {
        rr(x, '#1b2a20', 2, 2, W - 2, 22, 3, 0.5);
        rr(x, '#5b3b22', 0, 0, W - 2, 22, 3); rr(x, '#7b5532', 3, 3, W - 8, 16, 2);
        poly(x, '#5b3b22', [W / 2 - 10, 21, W / 2 + 8, 21, W / 2 - 1, H]);   // punta hacia el río
        txt(x, 'RÍO SANTIAGO ↓', (W - 2) / 2, 11.5, 8, '#fff4dc', 'center', 900, W - 16);
      }
    }
  };
  /** Lienzo de un letrero a `res` px por unidad (2–3: render.js lo elige según los px de pantalla por unidad, para que
      el texto se lea nítido también en pantallas densas). */
  function sign(kind, res = 2) {
    const S = SIGNS[kind];
    if (!S) return null;
    const r = Math.max(2, Math.min(3, Math.round(res)));
    return sprite('sg|' + kind + '|' + r, S.w, S.h, r, (x, w, h) => S.paint(x, w, h));
  }

  /* ---------- La «ciudad lejana» sin su catedral ----------
     La capa de ciudad lejana del paquete V58.4.1 (576 × 1048, la ciudad en su mitad baja) trae pintadas una catedral y
     medio sol en su orilla derecha. Repetida en espejo a lo ancho del mundo salían pares de catedrales espalda con
     espalda y un sol entero en cada unión. Aquí se tapa ese tramo de la capa (x 296–576, y 508–668 de la capa) UNA vez:
     cielo de cada fila tomado de columnas sin postes ni cables (mediana de luminosidad), una cresta de cerros que une la
     altura real de los cerros de los dos lados, bruma de ciudad y, abajo, casitas copiadas de la misma capa, todo
     fundido con degradados. La catedral la dibuja después, una sola vez, el horizonte de cada franja (render.js). */
  function stripSinCatedral(im) {
    if (!hasDoc || !im) return null;
    const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
    if (!iw || !ih) return null;
    const kx = iw / 576, ky = ih / 1048;
    const c = document.createElement('canvas'); c.width = iw; c.height = ih;
    const x = c.getContext('2d', { willReadFrequently: true });
    if (!x) return null;
    x.drawImage(im, 0, 0);
    const X = (u) => Math.round(u * kx), Y = (v) => Math.round(v * ky);
    const x0 = X(296), x1 = iw, y0 = Y(508), y1 = Y(668), w = x1 - x0, h = y1 - y0;
    let src;
    try { src = x.getImageData(0, y0, iw, h); } catch (e) { return null; }   // lienzo «contaminado» (file://): sin parche
    const D = src.data, at = (px, row) => (row * iw + px) * 4;
    const lum = (i) => D[i] * 0.3 + D[i + 1] * 0.59 + D[i + 2] * 0.11;
    // 1) Cielo, cerros y bruma por fila: mediana de columnas limpias (sin el poste ni el sol).
    const cols = [X(205), X(225), X(245), X(262), X(280), X(292)];
    const rowCol = [];
    for (let r = 0; r < h; r++) {
      const s = cols.map((px) => at(px, r)).sort((p, q) => lum(p) - lum(q));
      const m = s[(s.length / 2) | 0];
      rowCol.push([D[m], D[m + 1], D[m + 2], D[m + 3]]);
    }
    // 2) Altura de la cresta de los cerros a cada lado del parche (primer salto a tono de cerro bajo el cielo).
    const ridgeAt = (px) => {
      for (let r = Y(552) - y0; r < Y(640) - y0; r++) { const i = at(px, r), j = at(px, Math.max(0, r - Y(6))); if (lum(j) - lum(i) > 14) return r; }
      return Y(588) - y0;
    };
    const rL = ridgeAt(X(292)), rR = ridgeAt(Math.min(iw - 1, X(560)));
    const patch = x.createImageData(w, h), P = patch.data;
    const mount = rowCol[Math.min(h - 1, Math.max(rL, rR) + Y(10))] || rowCol[h - 1];
    for (let r = 0; r < h; r++) {
      for (let q = 0; q < w; q++) {
        const t = q / Math.max(1, w - 1);
        // Cresta: une las dos alturas con una loma suave (seno) para que no quede una línea recta.
        const ridge = rL + (rR - rL) * t - Math.sin(Math.PI * t) * Y(9) + Math.sin(t * 9.4) * Y(1.6);
        const k = (r - ridge) / Y(4);
        const inM = k <= 0 ? 0 : k >= 1 ? 1 : k;
        const base = rowCol[r];
        const o = (r * w + q) * 4;
        // Debajo de la cresta: tono de cerro que se aclara hacia la bruma de la ciudad.
        const deep = Math.min(1, Math.max(0, (r - ridge) / Math.max(1, h * 0.55)));
        for (let ch = 0; ch < 3; ch++) {
          const mt = mount[ch] * (1 - deep) + base[ch] * deep;
          P[o + ch] = base[ch] * (1 - inM) + mt * inM;
        }
        P[o + 3] = Math.max(base[3], inM * mount[3]);
      }
    }
    // 3) Casitas copiadas de la misma capa en la franja baja del parche, de dos tramos distintos (sin el poste).
    const tmp = document.createElement('canvas'); tmp.width = w; tmp.height = h;
    const tx = tmp.getContext('2d'); tx.putImageData(patch, 0, 0);
    const hy = Y(626) - y0, hh = h - hy;
    tx.drawImage(c, X(196), y0 + hy, X(100), hh, 0, hy, X(100), hh);
    tx.drawImage(c, X(40), y0 + hy, X(104), hh, X(100), hy, X(104), hh);
    tx.drawImage(c, X(196), y0 + hy, w - X(204), hh, X(204), hy, w - X(204), hh);
    // 4) Fundido exacto con la capa original: máscara M (rampa a la izquierda × rampa abajo). La original se borra en
    //    la medida de M y el parche entra multiplicado por M y SUMADO ('lighter'): queda original·(1−M) + parche·M, sin
    //    banda más transparente en las rampas. La orilla derecha no lleva rampa: es la unión en espejo (continua).
    const mask = document.createElement('canvas'); mask.width = w; mask.height = h;
    const mx = mask.getContext('2d');
    const gl = mx.createLinearGradient(0, 0, X(26), 0);
    gl.addColorStop(0, 'rgba(0,0,0,0)'); gl.addColorStop(1, 'rgba(0,0,0,1)');
    mx.fillStyle = gl; mx.fillRect(0, 0, w, h);
    const gb = mx.createLinearGradient(0, h - Y(22), 0, h);
    gb.addColorStop(0, 'rgba(0,0,0,1)'); gb.addColorStop(1, 'rgba(0,0,0,0)');
    mx.globalCompositeOperation = 'destination-in'; mx.fillStyle = gb; mx.fillRect(0, 0, w, h);
    tx.globalCompositeOperation = 'destination-in'; tx.drawImage(mask, 0, 0); tx.globalCompositeOperation = 'source-over';
    x.save();
    x.globalCompositeOperation = 'destination-out'; x.drawImage(mask, x0, y0);
    x.globalCompositeOperation = 'lighter'; x.drawImage(tmp, x0, y0);
    x.restore();
    c._gdlPatched = true;
    return c;
  }

  const reduced = () => !!(REDUCED && REDUCED.matches);
  NS.GdlPaisaje = { TONES, LANDMARKS, SIGNS, tone, landmark, sign, viaduct, stripSinCatedral, reduced, _cache: cache };
})(typeof globalThis !== 'undefined' ? globalThis : window);

/* ¡Se me fue el camión! — mapas y secuencia de tramos.
   Coordenadas de los mapas en "unidades de mapa" (= píxeles de la ilustración cuando el arte se trazó a mano;
   ver assets/scenes/collision_maps_v8.json). El mundo las multiplica por CONFIG.world.sceneScale.
   `surfaces`  cornisas/techos (suelo firme: no se atraviesan con BAJAR).
   `stairs`    peldaños (sí se atraviesan con BAJAR).      `movers`   tarimas móviles.
   `pigeons`   palomas-trampolín en vuelo.                 `bouncers` sombrillas/toldos que rebotan.
   `crumbles`  tejas flojas: aguantan medio segundo y se caen (reaparecen).
   `belts`     bandas eléctricas: transportan a quien esté encima (speed en u/s, + = derecha).
   `planks`    tablones de madera (ramas, andamios): se atraviesan con BAJAR.
   `water`     V52: lagos y pilas {x1, x2, y (superficie), depth, kind, banks: ['left'|'right']}. Profunda (≥ 70 u
               de mundo): se nada; baja: se camina salpicando. Un lado sin pared necesita suelo a la altura del agua.
   V50: las plataformas ya NO dependen del fondo. Si el arte del nivel no coincide con la colisión
   (todos menos `art: 'painted'`), el juego dibuja las plataformas con texturas (`skin`). Para crear un nivel
   nuevo basta un mapa + cualquier fondo (o un fondo procedural `bg`).
   V51: cada uno de los 17 niveles tiene su propio trazado (antes 10 niveles repetían 2 mapas). SCHOOL_MAP y
   GDL_MAP solo los usan los dos niveles con arte pintado; SCHOOL_M, GDL_M, CENTRO_MAP y ZAPOPAN_MAP se conservan
   como ejemplos de mirror(). Para validar un trazado con la física real (3 dificultades, cristales incluidos):
     node tools/niveles/level_check.js . <índice>      node tools/niveles/gem_check.js . <índice> */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};

  const SCHOOL_MAP = {
    id: 'school', width: 500, height: 1024,
    surfaces: [
      { x1: 0, x2: 182, y: 202, start: true, startX: 148 },
      { x1: 352, x2: 500, y: 277 },
      { x1: 0, x2: 190, y: 371 },
      { x1: 118, x2: 282, y: 412 },
      { x1: 352, x2: 500, y: 478 },
      { x1: 0, x2: 229, y: 555 },
      { x1: 286, x2: 438, y: 687 },
      { x1: 0, x2: 281, y: 731 },
      { x1: 359, x2: 500, y: 840 },
      { x1: 0, x2: 279, y: 928 },
      { x1: 350, x2: 500, y: 990, exit: true }
    ],
    stairs: [
      { x1: 226, x2: 251, y: 302 }, { x1: 235, x2: 260, y: 310 }, { x1: 244, x2: 269, y: 318 }, { x1: 253, x2: 278, y: 326 },
      { x1: 262, x2: 287, y: 334 }, { x1: 271, x2: 296, y: 342 }, { x1: 280, x2: 305, y: 350 }, { x1: 289, x2: 314, y: 358 },
      { x1: 111, x2: 132, y: 377 }, { x1: 124, x2: 145, y: 384 }, { x1: 137, x2: 158, y: 391 }, { x1: 150, x2: 171, y: 398 }, { x1: 163, x2: 184, y: 405 },
      { x1: 267, x2: 287, y: 703 }, { x1: 280, x2: 300, y: 716 }, { x1: 293, x2: 313, y: 729 }, { x1: 306, x2: 326, y: 742 },
      { x1: 319, x2: 339, y: 755 }, { x1: 332, x2: 352, y: 768 }, { x1: 345, x2: 365, y: 781 }, { x1: 358, x2: 378, y: 794 },
      { x1: 371, x2: 391, y: 807 }, { x1: 384, x2: 404, y: 820 }, { x1: 397, x2: 417, y: 833 }
    ],
    movers: [{ x1: 203, x2: 273, y: 455, range: 19, vertical: 4 }, { x1: 229, x2: 293, y: 607, range: 17, vertical: 5 }],
    gems: [{ x: 143, y: 165 }, { x: 322, y: 451 }, { x: 300, y: 650 }, { x: 405, y: 805 }, { x: 225, y: 900 }],
    exitX: 420
  };

  const GDL_MAP = {
    id: 'guadalajara', width: 628, height: 1024,
    surfaces: [
      { x1: 0, x2: 143, y: 164, start: true, startX: 116 },
      { x1: 0, x2: 292, y: 323 },
      { x1: 442, x2: 628, y: 356 },
      { x1: 0, x2: 291, y: 523 },
      { x1: 438, x2: 628, y: 615 },
      { x1: 0, x2: 341, y: 775 },
      { x1: 436, x2: 628, y: 862 },
      { x1: 0, x2: 344, y: 991, exit: true }
    ],
    stairs: [
      { x1: 286, x2: 312, y: 329 }, { x1: 311, x2: 337, y: 334 }, { x1: 336, x2: 362, y: 339 },
      { x1: 361, x2: 387, y: 344 }, { x1: 386, x2: 412, y: 350 }, { x1: 411, x2: 441, y: 355 },
      { x1: 291, x2: 316, y: 538 }, { x1: 316, x2: 341, y: 553 }, { x1: 341, x2: 366, y: 568 },
      { x1: 366, x2: 391, y: 583 }, { x1: 391, x2: 416, y: 598 }, { x1: 416, x2: 441, y: 613 },
      { x1: 338, x2: 360, y: 789 }, { x1: 358, x2: 380, y: 803 }, { x1: 378, x2: 400, y: 817 }, { x1: 398, x2: 420, y: 831 }, { x1: 418, x2: 440, y: 845 },
      { x1: 408, x2: 430, y: 875 }, { x1: 386, x2: 408, y: 890 }, { x1: 364, x2: 386, y: 905 }, { x1: 342, x2: 364, y: 920 },
      { x1: 320, x2: 342, y: 935 }, { x1: 298, x2: 320, y: 950 }, { x1: 276, x2: 298, y: 965 }, { x1: 254, x2: 276, y: 980 }
    ],
    movers: [{ x1: 298, x2: 365, y: 442, range: 23, vertical: 4 }, { x1: 307, x2: 371, y: 705, range: 21, vertical: 6 }],
    gems: [{ x: 113, y: 283 }, { x: 330, y: 485 }, { x: 490, y: 580 }, { x: 302, y: 727 }, { x: 505, y: 825 }, { x: 210, y: 953 }],
    exitX: 300
  };


  /* Espejo horizontal de un mapa: misma física (validada), recorrido invertido. */
  function mirror(map, id) {
    const W = map.width, flip = (q) => Object.assign({}, q, { x1: W - q.x2, x2: W - q.x1 });
    const out = { id, width: map.width, height: map.height, mirrorOf: map.id };
    out.surfaces = map.surfaces.map((q) => {
      const o = flip(q);
      if (q.startX !== undefined) o.startX = W - q.startX;
      return o;
    });
    for (const k of ['stairs', 'movers', 'pigeons', 'bouncers', 'crumbles', 'planks']) out[k] = (map[k] || []).map(flip);
    out.belts = (map.belts || []).map((q) => Object.assign(flip(q), { speed: -q.speed }));
    out.gems = map.gems.map((g) => ({ x: W - g.x, y: g.y }));
    out.exitX = W - map.exitX;
    return out;
  }
  const SCHOOL_M = mirror(SCHOOL_MAP, 'school_m');
  const GDL_M = mirror(GDL_MAP, 'gdl_m');
  // Compatibilidad con código anterior.
  const CENTRO_MAP = GDL_M;
  const ZAPOPAN_MAP = SCHOOL_M;

  /* Mapa ANCHO en zig-zag (serpentina): se baja cruzando de un lado a otro.
     Cinco repisas que se traslapan en X; al salir por el borde de una se cae sobre la siguiente.
     Fondo compuesto (SOFEVI + otra), aspecto 1600:450 ≈ 3.55 para no deformar la imagen. */
  const SOFEVI_MAP = {
    id: 'sofevi', width: 1600, height: 450,
    surfaces: [
      { x1: 950, x2: 1560, y: 90, start: true, startX: 1080 }, // A arriba-derecha (inicio)
      { x1: 120, x2: 1120, y: 170 },                            // B
      { x1: 480, x2: 1480, y: 250 },                            // C
      { x1: 60,  x2: 860, y: 330 },                             // D (V50: más corta → la arena del jefe en E queda a cielo abierto)
      { x1: 560, x2: 1200, y: 420, exit: true }                 // E abajo (salida)
    ],
    stairs: [
      { x1: 1000, x2: 1082, y: 132 }, { x1: 520, x2: 602, y: 212 },
      { x1: 1000, x2: 1060, y: 292 }, { x1: 600, x2: 682, y: 375 }
    ],
    movers: [],
    // Palomas-trampolín en movimiento en lo más alto (cielo): caes sobre ellas y te impulsan hacia arriba.
    pigeons: [
      { x1: 700, x2: 790, y: 55, range: 130, vertical: 9, speed: 1.4 },
      { x1: 1300, x2: 1390, y: 60, range: 90, vertical: 8, speed: 1.2 }
    ],
    gems: [{ x: 1320, y: 62 }, { x: 300, y: 142 }, { x: 1240, y: 222 }, { x: 200, y: 302 }, { x: 900, y: 392 }, { x: 745, y: 16 }, { x: 1345, y: 18 },
      // V51: más cristales a lo largo de los recorridos largos (el tramo horizontal tenía 7)
      { x: 560, y: 142 }, { x: 880, y: 142 }, { x: 760, y: 222 }, { x: 1450, y: 222 }, { x: 420, y: 302 }, { x: 1120, y: 392 }],
    exitX: 1030
  };

  /* NUEVO · Azoteas: techos de teja unidos por TEJAS FLOJAS (crumbles) que se caen al pisarlas.
     Debajo de cada teja floja hay siempre un techo a una caída segura. */
  const AZOTEAS_MAP = {
    id: 'azoteas', width: 560, height: 1024,
    surfaces: [
      { x1: 0, x2: 200, y: 150, start: true, startX: 110 },
      { x1: 350, x2: 560, y: 236 },
      { x1: 180, x2: 380, y: 340 },
      { x1: 0, x2: 150, y: 430 },
      { x1: 400, x2: 560, y: 540 },
      { x1: 110, x2: 360, y: 640 },
      { x1: 380, x2: 560, y: 742 },
      { x1: 0, x2: 350, y: 834 },
      { x1: 300, x2: 560, y: 984, exit: true }
    ],
    crumbles: [
      { x1: 222, x2: 330, y: 192 }, { x1: 178, x2: 262, y: 476 }, { x1: 292, x2: 376, y: 506 },
      { x1: 24, x2: 96, y: 716 }, { x1: 392, x2: 466, y: 890 }
    ],
    stairs: [], movers: [],
    gems: [{ x: 110, y: 110 }, { x: 276, y: 160 }, { x: 470, y: 200 }, { x: 280, y: 300 }, { x: 60, y: 395 }, { x: 220, y: 440 },
      { x: 334, y: 470 }, { x: 480, y: 505 }, { x: 235, y: 600 }, { x: 60, y: 680 }, { x: 470, y: 705 }, { x: 180, y: 800 }, { x: 430, y: 855 }],
    exitX: 440
  };

  /* V64.2 · LÍNEA 3 · HORA PICO — estación subterránea trazada a mano a su tamaño final (no pasa por el doble de V58).
     Cuatro vías con trenes que pasan en ciclo separan los andenes y al fondo está la cochera del jefe (px del mapa):
     · VESTÍBULO (y 150): desde su orilla se ve pasar el primer tren antes de bajar a la vía.
     · VÍA 1 (local, de frente): dos FOSOS de seguridad verdes; el HUECO del final baja a la vía muerta.
     · VÍA MUERTA (y 660): vagones estacionados — uno con la catenaria rota echando chispas en el techo, otro con puertas
       que abren y cierran (adentro hay cristales) —, una lámpara floja, una caja y un charco. Va tan abajo que desde el
       techo de un vagón NO se alcanza la vía 1 de un salto (las vías se atraviesan desde abajo: el tren sorprendería).
     · PASARELA sobre la VÍA 2 (local, llega por detrás): desde ella se cae sobre el techo del tren y se surfea hasta el
       hueco del final (la boca del túnel detiene a Sofía y la deja caer cuando pasa la cola).
     · VÍAS 3 y 4 (exprés, de frente): rápidas y sin techo surfeable; al exprés de un vagón se le puede saltar encima.
     · COCHERA (y 1814): la Rata del Túnel. La PALANCA DE MANIOBRA (patada o dash) llama al tren: arrolla a la rata
       (2 de vida por paso) y a quien siga en la vía; los andenes altos son el refugio.
     Los fosos de cada vía quedan alineados con los de la vía de arriba: así sus losas no hacen de techo donde se salta. */
  const METRO_GEO = { pitW: 110, pitDepth: 80, portalW: 24, portalH: 190 };
  const METRO_SIDING = 660;   // vía muerta: techo de vagón (−105) a 175 px de la vía 1 (> 155 del salto completo)
  const METRO_TRACKS = [
    { y: 380, dir: -1, cars: 2, speed: 430, green: [3.8, 3.0, 4.4], warn: 2.2, first: 'warn', ride: true, label: 'VÍA 1', pits: [230, 660], shaft: [1056, 1176] },
    { y: 1010, dir: 1, cars: 3, speed: 400, green: [3.4, 4.2, 3.0], warn: 2.0, ride: true, label: 'VÍA 2', pits: [450, 760], shaft: [1056, 1176] },
    { y: 1250, dir: 1, cars: 1, speed: 720, green: [2.6, 3.4, 3.0], warn: 1.8, express: true, label: 'VÍA 3 · EXPRÉS', pits: [450, 760], shaft: [24, 144] },
    { y: 1490, dir: -1, cars: 2, speed: 640, green: [3.0, 2.4, 3.6], warn: 1.8, express: true, label: 'VÍA 4 · EXPRÉS', pits: [450, 760], shaft: [860, 980] },
    { y: 1814, dir: 1, cars: 2, speed: 520, warn: 1.6, manual: true, label: 'COCHERA', x1: 160, x2: 1040, lever: 600, lintel: true }   // V69 aviso maniobras 2,0→1,6 s
  ];
  function buildMetroMap() {
    const W = 1200, G = METRO_GEO, half = G.pitW / 2;
    const o = { id: 'metro', width: W, height: 1848, v58: true, prebuilt: true,
      surfaces: [{ x1: 0, x2: 560, y: 150, start: true, startX: 120 }],
      stairs: [], movers: [], belts: [], crumbles: [], gems: [], signs: [], exitX: 600,
      planks: [
        { x1: 330, x2: 520, y: 820, look: 'pasarela', metro: 'catwalk' }, { x1: 600, x2: 790, y: 820, look: 'pasarela', metro: 'catwalk' },
        { x1: 200, x2: 370, y: 1692, look: 'anden', metro: 'ledge', mid: true, midX: 285 }, { x1: 860, x2: 1030, y: 1692, look: 'anden', metro: 'ledge' }
      ],
      metro: Object.assign({}, G, {
        tracks: METRO_TRACKS,
        // Vagones estacionados en la vía muerta: `spark` = catenaria rota sobre el techo [centro, ancho]; `doors` = se cruza por dentro.
        cars: [{ x1: 800, x2: 1000, y: METRO_SIDING, spark: [900, 120] }, { x1: 300, x2: 520, y: METRO_SIDING, doors: true, phase: 0.8 }],
        crates: [{ x: 700, y: METRO_SIDING }], puddles: [{ x1: 170, x2: 280, y: METRO_SIDING }], lamps: [{ x: 570, y: METRO_SIDING, hang: 380 }],
        spikes: [{ x: 425, y: 820, w: 46 }],
        // Torniquetes, señales L3, boletos dorados y muelles (huentitan_metro.js) puestos a mano: [x, y del piso / del boleto].
        hm: {
          turnstiles: [[330, 150], [1140, METRO_SIDING], [60, 820], [760, 820], [945, 1692]],
          signals: [[460, 150], [1180, METRO_SIDING], [285, 1692]],
          tickets: [[410, METRO_SIDING - 62], [1000, 840], [630, 1040], [760, 1506], [285, 1628]],
          springs: [[1030, METRO_SIDING], [285, 1814], [945, 1814]]
        }
      })
    };
    // Piso de cada vía: de lado a lado, menos las bocas de los fosos y el hueco de bajada (lo angosto se descarta).
    METRO_TRACKS.forEach((t, k) => {
      if (t.manual) return;
      const holes = t.pits.map((cx) => [cx - half, cx + half]).concat([t.shaft]).sort((a, b) => a[0] - b[0]);
      let x = 0;
      for (const [a, b] of holes) { if (a - x >= 30) o.surfaces.push({ x1: x, x2: a, y: t.y, track: k }); x = b; }
      if (W - x >= 30) o.surfaces.push({ x1: x, x2: W, y: t.y, track: k });
    });
    o.surfaces.push({ x1: 130, x2: 1200, y: METRO_SIDING, metro: 'siding' }, { x1: 0, x2: 260, y: 820, mid: true, midX: 120 },
      { x1: 160, x2: 1040, y: 1814, exit: true, track: 4 });
    // Cristales: guían la ruta y premian los saltos sobre los fosos, el surf (línea a la altura del cuerpo sobre el techo de
    // la vía 2) y el salto sobre el exprés de un vagón.
    const sd = METRO_SIDING - 38;   // altura del cuerpo de pie en la vía muerta
    o.gems.push({ x: 300, y: 114 }, { x: 420, y: 114 }, { x: 230, y: 330 }, { x: 660, y: 330 }, { x: 1116, y: 500 },
      { x: 1110, y: sd }, { x: 815, y: sd - 105 }, { x: 985, y: sd - 105 }, { x: 700, y: sd - 42 }, { x: 350, y: sd }, { x: 410, y: sd }, { x: 470, y: sd },
      { x: 200, y: 784 }, { x: 425, y: 722 }, { x: 695, y: 784 }, { x: 880, y: 870 }, { x: 960, y: 870 }, { x: 1040, y: 870 },
      { x: 450, y: 960 }, { x: 760, y: 960 }, { x: 1116, y: 1130 }, { x: 590, y: 1120 }, { x: 630, y: 1100 }, { x: 670, y: 1120 },
      { x: 450, y: 1200 }, { x: 760, y: 1200 }, { x: 300, y: 1454 }, { x: 600, y: 1454 }, { x: 920, y: 1600 },
      { x: 285, y: 1656 }, { x: 945, y: 1656 }, { x: 400, y: 1778 }, { x: 800, y: 1778 });
    o.signs.push({ x: 500, y: 150, text: 'SEMÁFORO VERDE = VÍA LIBRE · ÁMBAR = ¡VIENE EL TREN! ESCÓNDETE EN UN FOSO VERDE' },
      { x: 225, y: 820, text: 'PASARELA: DÉJATE CAER SOBRE EL TECHO DEL TREN Y SURFEA HASTA EL HUECO' },
      { x: 1110, y: 1250, text: 'EXPRÉS DE UN VAGÓN: SI NO LLEGAS AL FOSO, ¡SÁLTALO!' },
      { x: 470, y: 1814, text: 'PATEA LA PALANCA Y SUBE AL ANDÉN: EL TREN SE ENCARGA DE LA RATA' });
    return o;
  }
  const METRO_MAP = buildMetroMap();

  /* V72 · ANDÉN DEL TREN LIGERO rehecho (queja de Viridiana: «solo mete trenes que pasen por las
     vías que van de frente, como Parafalls, y se vea más peligroso»). Mismo tamaño que su versión
     V58 (1120 × 2048), mismo id/índice: ya no hay espejo, serpentina de andamios, tirolesa, banda,
     sombrilla ni tren decorativo de fondo. Solo vías frontales con trenes de verdad:
     · VESTÍBULO (y 150): elevado y seguro; desde ahí se ve el ciclo completo de la Vía 1
       (verde → bocina y ámbar → tren de frente) antes de bajar por el hueco de la derecha.
     · 4 VÍAS que se recorren alternando sentido, siempre con el tren viniendo DE FRENTE
       (sentidos +, −, +, −), separadas por ANDENES-REFUGIO seguros donde se lee el siguiente
       semáforo. Huecos de bajada en extremos alternos; 2 fosos verdes por vía.
     · Tren a escala peligrosa: 104 u de alto (1,68 × Sofía), vagón de 190 u; local de 3 vagones
       a ≈394 u/s con aviso de 2,4 s, exprés de 2 a ≈640 u/s con aviso de 2,0 s (en difícil
       1,92/1,60 s: el refugio más lejano queda a ≤0,35 s corriendo). Interbloqueo: ninguna vía
       entra en aviso si su vecina avisa o pasa. Los locales se pueden surfear; el exprés, no.
     · ARENA (vía 4): la Paloma del Andén (HP 6) vuela sobre el exprés periódico; fosos y dos
       andenes altos son el refugio durante la pelea. Sin reja: nadie queda atrapado junto al tren. */
  const ANDEN_GEO = { pitW: 110, pitDepth: 80, portalW: 24, portalH: 215 };
  const ANDEN_TRACKS = [
    { y: 400, dir: 1, cars: 3, speed: 480, green: [3.6, 4.2, 3.2], warn: 2.4, first: 'warn', ride: true, label: 'VÍA 1', pits: [340, 700], shaft: [100, 220] },
    { y: 900, dir: -1, cars: 3, speed: 480, green: [4.0, 3.2, 4.2], warn: 2.4, ride: true, label: 'VÍA 2', pits: [420, 780], shaft: [900, 1020] },
    { y: 1400, dir: 1, cars: 3, speed: 480, green: [3.2, 4.0, 3.6], warn: 2.4, ride: true, label: 'VÍA 3', pits: [340, 700], shaft: [100, 220] },
    { y: 1900, dir: -1, cars: 2, speed: 780, green: [3.0, 3.6, 2.8], warn: 2.0, express: true, bossSafe: true, label: 'VÍA 4 · EXPRÉS', pits: [360, 760] }
  ];
  function buildAndenMap() {
    const W = 1120, G = ANDEN_GEO, half = G.pitW / 2;
    const o = { id: 'anden_tren_ligero', width: W, height: 2048, v58: true, prebuilt: true,
      surfaces: [
        { x1: 0, x2: 920, y: 150, start: true, startX: 120, metro: 'anden' },       // vestíbulo
        { x1: 1040, x2: 1120, y: 150, metro: 'anden' },
        { x1: 0, x2: 420, y: 630, metro: 'anden', mid: true, midX: 210 },           // andén-refugio A
        { x1: 700, x2: 1120, y: 1130, metro: 'anden' },                             // andén-refugio B
        { x1: 0, x2: 420, y: 1630, metro: 'anden', mid: true, midX: 210 },         // andén-refugio C
        { x1: 60, x2: 300, y: 1760, metro: 'anden' },                               // refugios altos de la arena
        { x1: 820, x2: 1060, y: 1760, metro: 'anden' }
      ],
      stairs: [], movers: [], belts: [], crumbles: [], pigeons: [], bouncers: [], zips: [], planks: [],
      gems: [], signs: [], exitX: 560,
      metro: Object.assign({}, G, { tracks: ANDEN_TRACKS, livery: 'ligero', interlock: true, height: 104, cars: [], crates: [], puddles: [], lamps: [], spikes: [] })
    };
    for (const t of ANDEN_TRACKS) { t.height = 104; t.car = 190; }
    // Piso de cada vía: de lado a lado, menos fosos y hueco de bajada (como el Metro L3).
    ANDEN_TRACKS.forEach((t, k) => {
      const holes = t.pits.map((cx) => [cx - half, cx + half]).concat(t.shaft ? [t.shaft] : []).sort((a, b) => a[0] - b[0]);
      let x = 0;
      const seg = (a, b) => {
        if (b - a < 30) return;
        const q = { x1: a, x2: b, y: t.y, track: k };
        if (k === 3 && a <= o.exitX && o.exitX <= b) q.exit = true;   // la arena es la salida
        o.surfaces.push(q);
      };
      for (const [a, b] of holes) { seg(x, a); x = b; }
      seg(x, W);
    });
    // Cristales: guían el recorrido (vestíbulo → hueco, sobre cada foso, andenes y arena).
    o.gems.push({ x: 240, y: 114 }, { x: 480, y: 114 }, { x: 720, y: 114 }, { x: 980, y: 210 }, { x: 1080, y: 114 },
      { x: 860, y: 364 }, { x: 700, y: 330 }, { x: 520, y: 364 }, { x: 340, y: 330 }, { x: 160, y: 364 },
      { x: 120, y: 594 }, { x: 300, y: 594 },
      { x: 520, y: 864 }, { x: 420, y: 830 }, { x: 600, y: 864 }, { x: 780, y: 830 }, { x: 960, y: 864 },
      { x: 820, y: 1094 }, { x: 1000, y: 1094 },
      { x: 860, y: 1364 }, { x: 700, y: 1330 }, { x: 520, y: 1364 }, { x: 340, y: 1330 }, { x: 160, y: 1364 },
      { x: 120, y: 1594 }, { x: 300, y: 1594 },
      { x: 180, y: 1724 }, { x: 940, y: 1724 },
      { x: 180, y: 1864 }, { x: 360, y: 1830 }, { x: 560, y: 1864 }, { x: 760, y: 1830 }, { x: 960, y: 1864 });
    o.signs.push({ x: 430, y: 150, text: 'ESTACIÓN DEL TREN LIGERO · MIRA EL SEMÁFORO: VERDE = VÍA LIBRE · ÁMBAR Y BOCINA = ¡VIENE DE FRENTE!' },
      { x: 880, y: 150, text: 'BAJA POR EL HUECO A LA VÍA 1 · ESCÓNDETE EN LOS FOSOS VERDES O EN EL ANDÉN' },
      { x: 210, y: 630, text: 'ANDÉN SEGURO · LEE EL SEMÁFORO DE LA VÍA 2 Y BAJA POR LA ORILLA' },
      { x: 910, y: 1130, text: 'ANDÉN SEGURO · LA VÍA 3 VIENE DE FRENTE: FOSO VERDE O TECHO DEL LOCAL' },
      { x: 210, y: 1630, text: 'ABAJO: LA PALOMA Y EL EXPRÉS · LOS FOSOS Y LOS ANDENES ALTOS SON TU REFUGIO' });
    return o;
  }
  const ANDEN_STATION_MAP = buildAndenMap();

  /* NUEVO · Tlaquepaque: mapa ANCHO con SOMBRILLAS rebotadoras sobre los huecos del callejón.
     Ida hacia la derecha, vuelta hacia la izquierda; la paloma-trampolín lleva a los cristales altos. */
  const TLAQUE_MAP = {
    id: 'tlaquepaque', width: 1600, height: 450,
    surfaces: [
      { x1: 40, x2: 300, y: 84, start: true, startX: 150 },
      { x1: 470, x2: 760, y: 122 },
      { x1: 800, x2: 1100, y: 160 },
      { x1: 1250, x2: 1560, y: 204 },
      { x1: 880, x2: 1210, y: 268 },
      { x1: 470, x2: 840, y: 316 },
      { x1: 110, x2: 440, y: 356 },
      { x1: 40, x2: 1040, y: 432, exit: true }   // salida larga: a la derecha queda la arena del jefe a cielo abierto
    ],
    bouncers: [{ x1: 330, x2: 420, y: 152 }, { x1: 1124, x2: 1214, y: 232 }],
    stairs: [], movers: [],
    pigeons: [{ x1: 1350, x2: 1440, y: 84, range: 90, vertical: 8, speed: 1.3 }],
    gems: [{ x: 170, y: 50 }, { x: 375, y: 40 }, { x: 375, y: 2 }, { x: 615, y: 90 }, { x: 950, y: 128 }, { x: 1169, y: 110 }, { x: 1169, y: 70 },
      { x: 1400, y: 170 }, { x: 1395, y: 28 }, { x: 1045, y: 236 }, { x: 655, y: 284 }, { x: 831, y: 262 }, { x: 275, y: 324 }, { x: 560, y: 400 }],
    exitX: 960
  };

  /* Barranca de Huentitán (V68.1: antes «Barranca verde»; el id no cambia, lo usan récords y misiones): descenso entre
     repisas de roca, raíces y puentes de madera; el tramo V58 añade otra mitad
     serpenteante y tirolesas con aspecto de liana. Las plataformas de roca siguen usando la física común. */
  const BARRANCA_MAP = {
    id: 'barranca_verde', width: 820, height: 960,
    surfaces: [
      { x1: 40, x2: 270, y: 120, start: true, startX: 140 },
      { x1: 430, x2: 790, y: 250 },
      { x1: 160, x2: 390, y: 380 },
      { x1: 30, x2: 220, y: 510 },
      { x1: 480, x2: 790, y: 635 },
      { x1: 220, x2: 450, y: 760 },
      { x1: 35, x2: 250, y: 870 },
      { x1: 260, x2: 790, y: 930, exit: true }
    ],
    planks: [{ x1: 278, x2: 420, y: 310, look: 'puente-cuerda' }, { x1: 240, x2: 455, y: 690, look: 'puente-cuerda' }, { x1: 255, x2: 475, y: 855, look: 'puente-cuerda' }],   // V116 puentes de cuerdas sobre el cañón y el lago
    movers: [{ x1: 330, x2: 440, y: 570, range: 100, vertical: 0, speed: 0.9 }],
    bouncers: [{ x1: 280, x2: 360, y: 455 }],
    crumbles: [{ x1: 235, x2: 380, y: 510, look: 'tierra' }, { x1: 398, x2: 482, y: 452, look: 'tierra' }, { x1: 458, x2: 548, y: 705, look: 'tierra' }],   // V116 plataformas de tierra que se derrumban (siempre con suelo debajo: sin softlock)
    water: [{ x1: 0, x2: 258, y: 918, depth: 42, kind: 'lago' }],   // V116 lago somero al pie: se vadea hasta la salida
    stairs: [], pigeons: [],
    gems: [
      { x: 140, y: 75 }, { x: 510, y: 205 }, { x: 680, y: 205 }, { x: 250, y: 335 },
      { x: 350, y: 335 }, { x: 90, y: 465 }, { x: 175, y: 465 }, { x: 300, y: 475 },
      { x: 540, y: 590 }, { x: 710, y: 590 }, { x: 280, y: 715 }, { x: 400, y: 715 },
      { x: 100, y: 825 }, { x: 210, y: 825 }, { x: 370, y: 885 }, { x: 640, y: 885 }
    ],
    exitX: 520
  };

  /* ================= V51 · Trazados propios para los niveles que repetían mapa =================
     Antes 10 niveles compartían 2 trazados (escuela y Guadalajara). Cada uno tiene ahora su geometría,
     validada con la física real (tests/reach.js) en las tres dificultades. */

  /* Patio de la secundaria: árbol central con ramas (tablones), toldo de la cooperativa como red de seguridad. */
  const PATIO_MAP = {
    id: 'patio', width: 500, height: 1024,
    surfaces: [
      { x1: 0, x2: 200, y: 160, start: true, startX: 90 },
      { x1: 320, x2: 500, y: 200 },
      { x1: 0, x2: 150, y: 380 },
      { x1: 400, x2: 500, y: 610 },
      { x1: 0, x2: 330, y: 720 },
      { x1: 380, x2: 500, y: 860 },
      { x1: 120, x2: 500, y: 990, exit: true }
    ],
    planks: [{ x1: 170, x2: 330, y: 330 }, { x1: 120, x2: 260, y: 450 }, { x1: 240, x2: 390, y: 560 }],
    bouncers: [{ x1: 225, x2: 300, y: 262 }],
    stairs: [],
    movers: [{ x1: 300, x2: 370, y: 790, range: 50, vertical: 4 }],
    gems: [{ x: 90, y: 120 }, { x: 262, y: 120 }, { x: 262, y: 60 }, { x: 410, y: 165 }, { x: 250, y: 295 }, { x: 75, y: 345 },
      { x: 190, y: 415 }, { x: 315, y: 525 }, { x: 450, y: 575 }, { x: 150, y: 685 }, { x: 335, y: 755 }, { x: 440, y: 825 }, { x: 300, y: 955 }],
    exitX: 440
  };

  /* Pasillos bajo la lluvia: corredores en zigzag con rejillas (tablones) y losetas flojas de la escuela abandonada. */
  const PASILLOS_MAP = {
    id: 'pasillos', width: 520, height: 1024,
    surfaces: [
      { x1: 0, x2: 360, y: 150, start: true, startX: 80 },
      { x1: 130, x2: 300, y: 290 }, { x1: 380, x2: 520, y: 290 },
      { x1: 0, x2: 150, y: 430 }, { x1: 230, x2: 390, y: 430 },
      { x1: 130, x2: 280, y: 570 }, { x1: 360, x2: 520, y: 570 },
      { x1: 0, x2: 390, y: 710 },
      { x1: 130, x2: 250, y: 850 }, { x1: 330, x2: 520, y: 850 },
      { x1: 0, x2: 520, y: 990, exit: true }
    ],
    planks: [{ x1: 300, x2: 380, y: 290 }, { x1: 280, x2: 360, y: 570 }],
    crumbles: [{ x1: 150, x2: 230, y: 430 }, { x1: 250, x2: 330, y: 850 }],
    stairs: [],
    movers: [{ x1: 420, x2: 490, y: 650, range: 26, vertical: 4 }],
    gems: [{ x: 80, y: 110 }, { x: 250, y: 115 }, { x: 340, y: 255 }, { x: 460, y: 250 }, { x: 190, y: 395 }, { x: 60, y: 395 },
      { x: 320, y: 535 }, { x: 455, y: 610 }, { x: 440, y: 535 }, { x: 200, y: 675 }, { x: 290, y: 815 }, { x: 430, y: 815 }, { x: 260, y: 955 }],
    exitX: 260
  };

  /* Catedral (Centro Histórico): dos torres, techo de la nave, coro y dos bajadas que se juntan;
     una plataforma móvil cruza entre las torres hacia los cristales de la torre derecha. */
  const CATEDRAL_MAP = {
    id: 'catedral', width: 628, height: 1024,
    surfaces: [
      { x1: 0, x2: 170, y: 140, start: true, startX: 80 },
      { x1: 458, x2: 628, y: 140 },
      { x1: 170, x2: 458, y: 300 },
      { x1: 0, x2: 140, y: 380 }, { x1: 488, x2: 628, y: 460 },
      { x1: 170, x2: 430, y: 520 },
      { x1: 0, x2: 160, y: 600 }, { x1: 468, x2: 628, y: 650 },
      { x1: 130, x2: 498, y: 790 },
      { x1: 0, x2: 628, y: 990, exit: true }
    ],
    stairs: [],
    movers: [{ x1: 230, x2: 330, y: 180, range: 70, vertical: 6 }],
    gems: [{ x: 80, y: 100 }, { x: 540, y: 100 }, { x: 590, y: 100 }, { x: 280, y: 145 }, { x: 314, y: 265 }, { x: 60, y: 345 },
      { x: 560, y: 425 }, { x: 300, y: 485 }, { x: 70, y: 565 }, { x: 550, y: 615 }, { x: 314, y: 755 }, { x: 160, y: 950 }, { x: 470, y: 950 }],
    exitX: 314
  };

  /* Basílica de Zapopan: balcón central, dos bajadas por los costados, tarimas que cruzan el atrio
     y una paloma-trampolín sobre la plaza. */
  const BASILICA_MAP = {
    id: 'basilica', width: 600, height: 1024,
    surfaces: [
      { x1: 200, x2: 400, y: 150, start: true, startX: 300 },
      { x1: 0, x2: 140, y: 310 }, { x1: 460, x2: 600, y: 310 },
      { x1: 0, x2: 170, y: 520 },
      { x1: 210, x2: 390, y: 580 },
      { x1: 430, x2: 600, y: 640 },
      { x1: 40, x2: 250, y: 760 }, { x1: 350, x2: 560, y: 760 },
      { x1: 0, x2: 600, y: 990, exit: true }
    ],
    stairs: [],
    movers: [{ x1: 180, x2: 260, y: 400, range: 60, vertical: 6 }, { x1: 340, x2: 420, y: 470, range: 60, vertical: 6 }],
    pigeons: [{ x1: 260, x2: 340, y: 70, range: 120, vertical: 8, speed: 1.2 }],
    gems: [{ x: 300, y: 110 }, { x: 300, y: 25 }, { x: 180, y: 30 }, { x: 70, y: 275 }, { x: 530, y: 275 }, { x: 220, y: 360 },
      { x: 380, y: 430 }, { x: 85, y: 485 }, { x: 300, y: 545 }, { x: 515, y: 605 }, { x: 145, y: 725 }, { x: 455, y: 725 }, { x: 300, y: 955 }],
    exitX: 470
  };

  /* Terminal al amanecer: andenes techados, carritos de equipaje (tarimas largas) y la banda de maletas. */
  const TERMINAL_MAP = {
    id: 'terminal', width: 628, height: 1024,
    surfaces: [
      { x1: 0, x2: 220, y: 150, start: true, startX: 90 },
      { x1: 300, x2: 628, y: 230 },
      { x1: 0, x2: 260, y: 420 },
      { x1: 420, x2: 628, y: 600 },
      { x1: 0, x2: 300, y: 780 },
      { x1: 180, x2: 628, y: 990, exit: true }
    ],
    belts: [{ x1: 280, x2: 560, y: 500, speed: 90 }],
    stairs: [],
    movers: [{ x1: 150, x2: 240, y: 330, range: 90, vertical: 0 }, { x1: 260, x2: 340, y: 700, range: 100, vertical: 0 }],
    gems: [{ x: 90, y: 110 }, { x: 260, y: 150 }, { x: 460, y: 195 }, { x: 580, y: 195 }, { x: 195, y: 295 }, { x: 130, y: 385 },
      { x: 420, y: 465 }, { x: 520, y: 565 }, { x: 300, y: 665 }, { x: 150, y: 745 }, { x: 400, y: 950 }, { x: 560, y: 950 }],
    exitX: 420
  };

  /* Mercado: puestos con techos de lona (tablones), un toldo-trampolín escondido bajo el puesto de la izquierda. */
  const MERCADO_MAP = {
    id: 'mercado', width: 628, height: 1024,
    surfaces: [
      { x1: 0, x2: 200, y: 140, start: true, startX: 80 },
      { x1: 450, x2: 628, y: 330 },
      { x1: 470, x2: 628, y: 720 },
      { x1: 0, x2: 180, y: 900 },
      { x1: 150, x2: 628, y: 990, exit: true }
    ],
    planks: [{ x1: 220, x2: 420, y: 230 }, { x1: 230, x2: 430, y: 430 }, { x1: 0, x2: 200, y: 520 }, { x1: 230, x2: 450, y: 620 }, { x1: 200, x2: 440, y: 820 }],
    bouncers: [{ x1: 40, x2: 120, y: 700 }],
    stairs: [],
    movers: [],
    gems: [{ x: 80, y: 100 }, { x: 320, y: 195 }, { x: 540, y: 295 }, { x: 330, y: 395 }, { x: 100, y: 485 }, { x: 80, y: 600 },
      { x: 80, y: 540 }, { x: 340, y: 585 }, { x: 550, y: 685 }, { x: 320, y: 785 }, { x: 90, y: 865 }, { x: 400, y: 955 }],
    exitX: 470
  };

  /* Parque Metropolitano: ramas (tablones), puente de tablas viejas que se rompen sobre la orilla
     y un nenúfar que se mece. */
  const PARQUE_MAP = {
    id: 'parque', width: 560, height: 1024,
    surfaces: [
      { x1: 0, x2: 180, y: 150, start: true, startX: 80 },
      { x1: 360, x2: 560, y: 300 },
      { x1: 0, x2: 170, y: 450 },
      { x1: 470, x2: 560, y: 635 },
      { x1: 0, x2: 166, y: 790 },
      { x1: 60, x2: 560, y: 990, exit: true }
    ],
    planks: [{ x1: 200, x2: 330, y: 220 }, { x1: 120, x2: 260, y: 340 }, { x1: 380, x2: 520, y: 420 }],
    crumbles: [{ x1: 200, x2: 270, y: 560 }, { x1: 290, x2: 360, y: 560 }, { x1: 380, x2: 450, y: 560 }],
    // V52: el lago del parque bajo el puente de tablas. Caer en él no hace daño; la orilla derecha está a la
    // altura del agua (se sube nadando) y hay dos cristales en el fondo.
    water: [{ x1: 185, x2: 470, y: 640, depth: 100, kind: 'lago', banks: ['left'] }],
    stairs: [],
    movers: [{ x1: 50, x2: 120, y: 630, range: 30, vertical: 6 }],
    gems: [{ x: 80, y: 110 }, { x: 265, y: 185 }, { x: 460, y: 265 }, { x: 190, y: 305 }, { x: 450, y: 385 }, { x: 85, y: 415 },
      { x: 235, y: 525 }, { x: 325, y: 525 }, { x: 415, y: 525 }, { x: 85, y: 595 }, { x: 360, y: 605 }, { x: 100, y: 755 }, { x: 310, y: 955 },
      { x: 255, y: 710 }, { x: 405, y: 720 }],
    exitX: 460
  };

  /* Andén del Tren Ligero: puente peatonal con escalera, un vagón que se desplaza, banda y andenes. */
  const ANDEN_MAP = {
    id: 'anden', width: 560, height: 1024,
    surfaces: [
      { x1: 0, x2: 200, y: 150, start: true, startX: 90 },
      { x1: 240, x2: 560, y: 220 },
      { x1: 0, x2: 240, y: 370 },
      { x1: 440, x2: 560, y: 560 },
      { x1: 0, x2: 140, y: 720 },
      { x1: 320, x2: 560, y: 860 },
      { x1: 0, x2: 560, y: 990, exit: true }
    ],
    stairs: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ x1: 236 - 20 * i, x2: 260 - 20 * i, y: 238 + 19 * i })),
    belts: [{ x1: 130, x2: 400, y: 640, speed: -85 }],
    movers: [{ x1: 260, x2: 420, y: 470, range: 50, vertical: 0 }, { x1: 190, x2: 260, y: 810, range: 60, vertical: 4 }],
    gems: [{ x: 90, y: 110 }, { x: 400, y: 185 }, { x: 520, y: 185 }, { x: 190, y: 245 }, { x: 80, y: 335 }, { x: 340, y: 435 },
      { x: 500, y: 525 }, { x: 260, y: 605 }, { x: 70, y: 685 }, { x: 225, y: 775 }, { x: 440, y: 825 }, { x: 280, y: 955 }],
    exitX: 280
  };

  /* Guadalajara de noche: escalinata que baja desde el mirador, balcones a los dos lados, un andamio
     colgante que va y viene y un tablón de obra; la calle de abajo es amplia para el murciélago. */
  const NOCHE_MAP = {
    id: 'noche', width: 600, height: 1024,
    surfaces: [
      { x1: 0, x2: 190, y: 150, start: true, startX: 80 },
      { x1: 340, x2: 600, y: 300 },
      { x1: 0, x2: 220, y: 420 },
      { x1: 380, x2: 600, y: 560 },
      { x1: 150, x2: 450, y: 760 },
      { x1: 0, x2: 140, y: 860 }, { x1: 460, x2: 600, y: 880 },
      { x1: 0, x2: 600, y: 990, exit: true }
    ],
    stairs: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ x1: 196 + 22 * i, x2: 220 + 22 * i, y: 168 + 20 * i })),
    planks: [{ x1: 200, x2: 330, y: 610 }],
    movers: [{ x1: 250, x2: 330, y: 470, range: 60, vertical: 0 }],
    gems: [{ x: 80, y: 110 }, { x: 250, y: 160 }, { x: 330, y: 220 }, { x: 470, y: 265 }, { x: 560, y: 265 }, { x: 110, y: 385 },
      { x: 290, y: 425 }, { x: 490, y: 525 }, { x: 265, y: 575 }, { x: 300, y: 725 }, { x: 70, y: 825 }, { x: 530, y: 845 }, { x: 300, y: 955 }],
    exitX: 300
  };

  /* Plaza de las Jacarandas · final: dos bajadas simétricas que mezclan todo lo aprendido (tejas flojas,
     bandas, tarimas) y la fuente-trampolín al centro; termina en la arena más grande del juego. */
  const PLAZA_MAP = {
    id: 'plaza', width: 640, height: 1024,
    surfaces: [
      { x1: 240, x2: 400, y: 130, start: true, startX: 320 },
      { x1: 60, x2: 220, y: 230 }, { x1: 420, x2: 580, y: 230 },
      { x1: 120, x2: 280, y: 400 }, { x1: 360, x2: 520, y: 400 },
      { x1: 60, x2: 250, y: 640 }, { x1: 390, x2: 580, y: 640 },
      { x1: 255, x2: 385, y: 690 },
      { x1: 0, x2: 200, y: 850 }, { x1: 440, x2: 640, y: 850 },
      { x1: 40, x2: 600, y: 990, exit: true }
    ],
    // V52: pila de la fuente bajo la fuente-trampolín: agua a las espinillas (como en los cuadros de vadear).
    water: [{ x1: 255, x2: 385, y: 670, depth: 20, kind: 'fuente', banks: ['left', 'right'] }],
    crumbles: [{ x1: 0, x2: 90, y: 330 }, { x1: 550, x2: 640, y: 330 }],
    belts: [{ x1: 0, x2: 200, y: 510, speed: 80 }, { x1: 440, x2: 640, y: 510, speed: -80 }],
    bouncers: [{ x1: 290, x2: 350, y: 600 }],
    stairs: [],
    movers: [{ x1: 200, x2: 270, y: 760, range: 40, vertical: 4 }, { x1: 370, x2: 440, y: 760, range: 40, vertical: 4 }],
    gems: [{ x: 320, y: 90 }, { x: 140, y: 195 }, { x: 500, y: 195 }, { x: 45, y: 295 }, { x: 595, y: 295 }, { x: 200, y: 365 },
      { x: 440, y: 365 }, { x: 320, y: 470 }, { x: 320, y: 400 }, { x: 150, y: 605 }, { x: 490, y: 605 }, { x: 235, y: 725 },
      { x: 405, y: 725 }, { x: 100, y: 815 }, { x: 540, y: 815 }, { x: 320, y: 955 }, { x: 320, y: 662 }],
    exitX: 320
  };

  /* ================= V53 · Mundos nuevos (misiones 3 y 4) =================
     Submarino y Espacial. Sus fondos son los parallax aplanados (assets/scenes/generated). No son 'painted':
     el juego dibuja las plataformas con textura. Geometría validada con la física real (tools/niveles/level_check.js
     y tests/reach.js) en las tres dificultades, igual que el resto. */

  /* Submarino: descenso por ruinas y arrecifes con una poza profunda (se bucea por los cristales del fondo).
     Reusa el nado de V52. Ningún arrecife flota dentro del agua profunda; cada lado del agua tiene orilla. */
  const SUBMARINO_BASE_MAP = {
    id: 'submarino', width: 760, height: 1024,
    surfaces: [
      { x1: 0, x2: 250, y: 150, start: true, startX: 110 },
      { x1: 470, x2: 760, y: 250 },
      { x1: 0, x2: 210, y: 410 },
      { x1: 300, x2: 540, y: 470 },
      { x1: 590, x2: 760, y: 560 },
      { x1: 0, x2: 250, y: 740 },
      { x1: 470, x2: 700, y: 820 },
      { x1: 60, x2: 760, y: 990, exit: true }
    ],
    // Poza profunda bajo la cornisa del centro (y470): se cae desde ahí, se bucea por dos cristales del fondo
    // y se sale por cualquiera de las dos orillas (paredes de roca).
    water: [{ x1: 300, x2: 540, y: 610, depth: 130, kind: 'lago', banks: ['left', 'right'] }],
    planks: [{ x1: 250, x2: 400, y: 320 }, { x1: 560, x2: 700, y: 690 }],
    stairs: [],
    movers: [{ x1: 120, x2: 200, y: 560, range: 40, vertical: 5 }],
    gems: [{ x: 110, y: 110 }, { x: 330, y: 210 }, { x: 600, y: 210 }, { x: 170, y: 370 }, { x: 410, y: 430 },
      { x: 330, y: 560 }, { x: 420, y: 700 }, { x: 420, y: 560 }, { x: 650, y: 520 }, { x: 110, y: 700 },
      { x: 600, y: 780 }, { x: 300, y: 955 }, { x: 560, y: 955 }],
    exitX: 400
  };

  /* Espacial: estación en órbita; se baja saltando entre asteroides y módulos flotantes (gravedad normal).
     Plataformas móviles = rocas a la deriva; tablones = pasarelas de la estación. */
  const ESPACIAL_BASE_MAP = {
    id: 'espacial', width: 760, height: 1024,
    surfaces: [
      { x1: 0, x2: 220, y: 150, start: true, startX: 100 },
      { x1: 420, x2: 640, y: 230 },
      { x1: 140, x2: 360, y: 380 },
      { x1: 560, x2: 760, y: 470 },
      { x1: 0, x2: 230, y: 560 },
      { x1: 330, x2: 560, y: 690 },
      { x1: 0, x2: 180, y: 810 },
      { x1: 150, x2: 760, y: 990, exit: true }
    ],
    planks: [{ x1: 250, x2: 400, y: 300 }, { x1: 400, x2: 540, y: 560 }, { x1: 200, x2: 340, y: 890 }],
    stairs: [],
    movers: [{ x1: 620, x2: 720, y: 620, range: 70, vertical: 0 }, { x1: 240, x2: 340, y: 720, range: 50, vertical: 6 }],
    gems: [{ x: 100, y: 110 }, { x: 520, y: 190 }, { x: 250, y: 340 }, { x: 660, y: 430 }, { x: 110, y: 520 },
      { x: 330, y: 250 }, { x: 450, y: 650 }, { x: 680, y: 600 }, { x: 90, y: 770 }, { x: 270, y: 850 },
      { x: 450, y: 955 }, { x: 620, y: 955 }, { x: 300, y: 640 }],
    exitX: 450
  };


  /* Ampliación: tres secciones recorribles conservando el diseño y la física de V53.
     No se duplican puntos de inicio ni de meta. */
  function extendMissionMap(base) {
    const count = 3, margin = 90;
    const shift = (s, section) => {
      const q = { ...s, x1: s.x1 + margin, x2: s.x2 + margin, y: s.y + section * base.height };
      if (s.start) {
        if (section === 0) q.startX = s.startX + margin;
        else { delete q.start; delete q.startX; }
      }
      if (s.exit && section !== count - 1) delete q.exit;
      return q;
    };
    const repeat = (name) => Array.from({ length: count }, (_, i) => (base[name] || []).map(s => shift(s, i))).flat();
    return {
      ...base, width: base.width + 2 * margin, height: base.height * count,
      surfaces: repeat('surfaces'), planks: repeat('planks'), stairs: repeat('stairs'),
      movers: repeat('movers'), water: repeat('water'),
      gems: Array.from({ length: count }, (_, i) => base.gems.map(g => ({ ...g, x: g.x + margin, y: g.y + i * base.height }))).flat(),
      exitX: base.exitX + margin
    };
  }
  const SUBMARINO_V54_MAP = extendMissionMap(SUBMARINO_BASE_MAP);
  const ESPACIAL_V54_MAP = extendMissionMap(ESPACIAL_BASE_MAP);

  /* ================= V58 · Niveles al doble de tamaño =================
     Cada nivel crece hacia los lados y hacia abajo:
     · Mitad alta: el trazado original (ya validado) y su espejo a la derecha. Las cornisas que tocaban el borde
       derecho se unen con su reflejo y quedan plataformas largas para correr, pelear y saltar sobre enemigos.
       Los niveles con arte pintado dibujan su arte reflejado: la colisión del espejo coincide con el dibujo.
     · Mitad baja: sección nueva, determinista, en serpentina (cada fila se recorre casi entera) con piezas por
       tema: tirolesas, vehículos que cruzan huecos, sombrillas, tejas flojas y bandas. Su primera fila es una
       parada intermedia y la meta es la fila más ancha del nivel (arena del jefe).
     Los mapas apaisados (1600 × 450) ya son el doble de anchos: solo crecen hacia abajo.
     Todo se valida con la física real en las tres dificultades (tests/reach.js, tests/v58_*.test.js). */
  // Se puede cargar sin config.js (herramientas y pruebas aisladas): los valores por defecto son los de CONFIG.
  const CV = NS.CONFIG || { player: { h: 62 }, zip: { hang: 6 }, world: { sceneScale: 0.82 } };
  const HAND = (CV.player.h + CV.zip.hang) / CV.world.sceneScale;   // ≈ 83 u de mapa: de los pies a la mano colgada
  const rnd = (v) => Math.round(v);
  const mirrorX = (q, W) => Object.assign({}, q, { x1: W - q.x2, x2: W - q.x1 });

  function emptyMap(id, width, height) {
    return { id, width, height, v58: true, art: [], surfaces: [], stairs: [], movers: [], pigeons: [], bouncers: [], crumbles: [],
      belts: [], planks: [], water: [], gems: [], zips: [], blocks: [] };
  }

  /** Mitad alta: original + espejo unido por el centro (o solo el original si `wide` es falso). */
  function doubleTop(base, wide, painted) {
    const w = base.width, h = base.height, W = wide ? 2 * w : w;
    const o = emptyMap(base.id + '_v58', W, h);
    o.baseId = base.id;
    o.art = wide ? [{ x: 0, y: 0, w, h, flip: false }, { x: w, y: 0, w, h, flip: true }] : [{ x: 0, y: 0, w, h, flip: false }];
    for (const k of ['stairs', 'movers', 'pigeons', 'bouncers', 'crumbles', 'planks']) {
      for (const q of base[k] || []) { o[k].push(Object.assign({}, q)); if (wide) o[k].push(mirrorX(q, W)); }
    }
    for (const q of base.belts || []) { o.belts.push(Object.assign({}, q)); if (wide) o.belts.push(Object.assign(mirrorX(q, W), { speed: -q.speed })); }
    for (const q of base.water || []) {
      o.water.push(Object.assign({}, q, { banks: (q.banks || []).slice() }));
      if (wide) o.water.push(Object.assign(mirrorX(q, W), { banks: (q.banks || []).map((b) => (b === 'left' ? 'right' : 'left')) }));
    }
    for (const g of base.gems) { o.gems.push({ x: g.x, y: g.y }); if (wide) o.gems.push({ x: W - g.x, y: g.y }); }
    // La meta baja a la sección nueva: las salidas originales quedan como cornisas normales; el espejo no tiene parada.
    const L = base.surfaces.map((q) => { const s = Object.assign({}, q); delete s.exit; return s; });
    const R = wide ? base.surfaces.map((q) => { const s = mirrorX(q, W); delete s.exit; delete s.start; delete s.startX; return s; }) : [];
    const used = new Set();
    for (const a of L) {
      const b = wide && a.x2 >= w - 1 ? R.find((r) => !used.has(r) && r.x1 <= w + 1 && Math.abs(r.y - a.y) < 0.5) : null;
      if (!b) { o.surfaces.push(a); continue; }
      used.add(b);
      const m = Object.assign({}, a, { x2: b.x2, joined: true });
      if (!painted && !m.start && m.y > h * 0.85) {
        // Cornisa baja que cruza el centro: se abre al medio para bajar a la sección nueva sin rodear.
        (o.seamGaps = o.seamGaps || []).push({ x1: w - 60, x2: w + 60, y: m.y });
        if (w - 60 - m.x1 >= 50) o.surfaces.push(Object.assign({}, m, { x2: w - 60 }));
        if (m.x2 - (w + 60) >= 50) o.surfaces.push(Object.assign({}, m, { x1: w + 60 }));
      } else o.surfaces.push(m);
    }
    for (const b of R) if (!used.has(b)) o.surfaces.push(b);
    return o;
  }

  /** Filas en serpentina entre yFirst y yExit (la fila de meta o la siguiente sección). dir > 0: se corre a la
      derecha y se baja por el extremo derecho. Cada pieza conserva sólido el extremo de entrada de su fila. */
  function genRows(o, yFirst, yExit, cfg, dir, markMid) {
    const W = o.width, n = Math.max(1, rnd((yExit - yFirst) / 128)), gap = (yExit - yFirst) / n;
    const pieces = cfg.pieces || ['plain'];
    const spanF = cfg.spanFrac || 0.85;   // V69: ancho de fila variable por tramo (anti-plantilla Guadalajara)
    const span = (d) => (d > 0 ? [0, spanF * W] : [(1 - spanF) * W, W]);
    for (let k = 0; k < n; k++) {
      const yk = rnd(yFirst + k * gap), yn = rnd(yFirst + (k + 1) * gap), last = k === n - 1;
      const [lo, hi] = span(dir), next = last ? [0.06 * W, 0.94 * W] : span(-dir);
      const at = (f) => (dir > 0 ? lo + (hi - lo) * f : hi - (hi - lo) * f);   // fracción del recorrido desde la entrada
      const before = o.surfaces.length;
      const S = (x1, x2, extra) => { const a = Math.min(x1, x2), b = Math.max(x1, x2); if (b - a >= 40) o.surfaces.push(Object.assign({ x1: rnd(a), x2: rnd(b), y: yk, gen: true }, extra || {})); };
      const gem = (x, y) => o.gems.push({ x: rnd(x), y: rnd(y) });
      const walk = (x1, x2, m) => { const a = Math.min(x1, x2) + 30, b = Math.max(x1, x2) - 30; for (let i = 0; i < m; i++) gem(a + (b - a) * (i + 0.5) / m, yk - 36); };
      const piece = pieces[(k * (cfg.pieceStep || 1) + (cfg.offset || 0)) % pieces.length];   // V69 paso de rotación por tramo
      if (piece === 'zip') {
        // Fila más corta; al salir por su extremo Sofía se cuelga sola del cable y baja hasta la entrada de la siguiente.
        const xe = at(0.72);
        S(dir > 0 ? lo : xe, dir > 0 ? xe : hi); walk(dir > 0 ? lo : xe, dir > 0 ? xe : hi, 3);
        const hx = xe - dir * 18, hy = yk - HAND - 3;
        const lx = dir > 0 ? next[1] - 36 : next[0] + 36, ly = yn - HAND + 14;
        o.zips.push({ x1: rnd(hx), y1: rnd(hy), x2: rnd(lx), y2: rnd(ly), look: cfg.zipLook || 'cable' });
        for (const f of [0.3, 0.55, 0.8]) gem(hx + (lx - hx) * f, hy + (ly - hy) * f + 45);
      } else if (piece === 'vehicle') {
        // Hueco que cruza un vehículo en vaivén (también se salta con carrera; si cae, llega a la fila de abajo).
        const gl = Math.min(0.26 * W, 260), c = at(0.45), mw = gl * 0.68, range = gl * 0.26;
        S(dir > 0 ? lo : c + gl / 2, dir > 0 ? c - gl / 2 : hi);
        S(dir > 0 ? c + gl / 2 : lo, dir > 0 ? hi : c - gl / 2);
        o.movers.push({ x1: rnd(c - mw / 2), x2: rnd(c + mw / 2), y: yk, range: rnd(range), vertical: 0, look: cfg.vehicle || 'carrito', speed: 0.95, gen: true });
        walk(lo, c - gl / 2, 2); walk(c + gl / 2, hi, 2); gem(c, yk - 80);
      } else if (piece === 'bounce') {
        // Hueco con sombrilla (o pez/nave en vaivén) un poco más abajo: al caer en ella, Sofía sale disparada.
        const gl = Math.min(0.2 * W, 200), c = at(0.5), bw = gl * 0.55;
        S(dir > 0 ? lo : c + gl / 2, dir > 0 ? c - gl / 2 : hi);
        S(dir > 0 ? c + gl / 2 : lo, dir > 0 ? hi : c - gl / 2);
        const b = { x1: rnd(c - bw / 2), x2: rnd(c + bw / 2), y: yk + 30, look: cfg.bouncer || null, gen: true };
        if (cfg.bounceMoving) o.pigeons.push(Object.assign(b, { range: rnd(gl * 0.12), vertical: 6, speed: 1.1 }));
        else o.bouncers.push(b);
        walk(lo, c - gl / 2, 2); walk(c + gl / 2, hi, 2);
        gem(c, yk - 70); gem(c, yk - 125); gem(c - dir * gl * 0.3, yk - 95);
      } else if (piece === 'crumble' || piece === 'belt') {
        const a = at(0.3), b = at(0.7), m1 = Math.min(a, b), m2 = Math.max(a, b);
        S(lo, m1); S(m2, hi);
        if (piece === 'crumble') {
          const tiles = Math.max(2, Math.floor((m2 - m1 + 8) / 78)), tw = (m2 - m1 - 8 * (tiles - 1)) / tiles;
          for (let i = 0; i < tiles; i++) o.crumbles.push({ x1: rnd(m1 + i * (tw + 8)), x2: rnd(m1 + i * (tw + 8) + tw), y: yk, look: cfg.crumbleLook || null, gen: true });
        } else o.belts.push({ x1: rnd(m1), x2: rnd(m2), y: yk, speed: (k % 2 ? 1 : -1) * dir * 90, gen: true });
        walk(lo, m1, 2); walk(m2, hi, 2); gem((m1 + m2) / 2, yk - 36);
      } else {
        S(lo, hi); walk(lo, hi, 4);
      }
      if (markMid && k === 0) {
        // Parada intermedia en la fila de entrada de la sección nueva.
        const ex = dir > 0 ? lo + 40 : hi - 40;
        const s = o.surfaces.slice(before).find((q) => q.x1 <= ex && q.x2 >= ex);
        if (s) { s.mid = true; s.midX = rnd(ex + dir * 50); }
      }
      dir = -dir;
    }
    return dir;
  }

  /** Mar abierto: agua de lado a lado (flotación neutra), balsas, peces trampolín, pilares de coral y dos desagües
      en el fondo por los que se baja en cascada a la sección siguiente. Devuelve la y bajo el fondo sólido. */
  function genSea(o, y, cfg) {
    const W = o.width, surf = y + 150, depth = cfg.depth || 900, bottom = surf + depth;
    const d1 = 0.25 * W, d2 = 0.75 * W, dw = 46;
    o.water.push({ x1: 0, x2: W, y: surf, depth, kind: 'mar', banks: [], sea: true, boss: !!cfg.boss,
      drains: [{ x1: rnd(d1 - dw), x2: rnd(d1 + dw) }, { x1: rnd(d2 - dw), x2: rnd(d2 + dw) }] });
    o.movers.push({ x1: rnd(0.08 * W), x2: rnd(0.2 * W), y: surf - 3, range: rnd(0.05 * W), vertical: 2, look: 'balsa', speed: 0.7, gen: true });
    o.movers.push({ x1: rnd(0.6 * W), x2: rnd(0.72 * W), y: surf - 3, range: rnd(0.05 * W), vertical: 2, look: 'balsa', speed: 0.8, gen: true });
    o.pigeons.push({ x1: rnd(0.4 * W), x2: rnd(0.47 * W), y: surf - 60, range: 80, vertical: 14, speed: 1.1, look: 'pez', gen: true });
    o.pigeons.push({ x1: rnd(0.86 * W), x2: rnd(0.93 * W), y: surf - 60, range: 50, vertical: 14, speed: 1.3, look: 'pez', gen: true });
    for (const f of [0.1, 0.5, 0.9]) o.blocks.push({ x1: rnd(f * W - 20), x2: rnd(f * W + 20), y1: rnd(bottom - depth * 0.45), y2: bottom, kind: 'coral' });
    for (const dx of [d1, d2]) for (const dd of [0.2, 0.45, 0.7, 0.92]) o.gems.push({ x: rnd(dx), y: rnd(surf + depth * dd) });
    o.gems.push({ x: rnd(0.435 * W), y: rnd(surf - 150) }, { x: rnd(0.895 * W), y: rnd(surf - 150) },
      { x: rnd(0.14 * W), y: rnd(surf - 40) }, { x: rnd(0.66 * W), y: rnd(surf - 40) });
    return bottom + 10;
  }

  /** Fila de meta: la más ancha del nivel (arena del jefe). */
  function finishMap(o, yExit) {
    const W = o.width;
    o.surfaces.push({ x1: rnd(0.06 * W), x2: rnd(0.94 * W), y: rnd(yExit), exit: true, gen: true });
    for (let i = 0; i < 5; i++) o.gems.push({ x: rnd(W * (0.15 + 0.175 * i)), y: rnd(yExit - 36) });
    o.exitX = rnd(W / 2);
    o.height = rnd(yExit + 34);
  }

  function buildV58(base, cfg) {
    const o = doubleTop(base, !cfg.keepWidth, !!cfg.painted);
    if (cfg.text && o.art[1]) o.art[1].text = cfg.text.map((t) => t.slice());
    let yFirst = base.height + 118;
    if (cfg.sea) yFirst = genSea(o, base.height, cfg.sea) + 150;
    const yExit = yFirst + (cfg.rowsHeight || base.height - 152);
    const vary = cfg.varySeed || 0;   // V69: rota piezas, sentido inicial y ancho de fila por tramo
    // V73 · Paso coprimo con el nº de piezas cuando el tramo lo declara: con paso 2 y 4 piezas
    // solo salían 2 de las 4 (barranca sin lianas ni crumble, mercado sin vehículos ni tirolesas).
    genRows(o, yFirst, yExit, Object.assign({}, cfg, { offset: vary, pieceStep: cfg.pieceStep || (vary % 2 ? 2 : 1), spanFrac: [0.85, 0.78, 0.90][vary % 3] }), cfg.startDir || (vary % 2 ? -1 : 1), true);
    if (cfg.river) {
      // V73 · Cauce somero jugable en el estrato bajo: poza a la izquierda de la arena (se vadea,
      // no se nada) con hoja rebotadora encima; la arena del jefe queda seca sobre su repisa.
      o.water.push({ x1: rnd(0.06 * o.width), x2: rnd(0.40 * o.width), y: rnd(yExit - 24), depth: 24, kind: 'rio', banks: ['left'] });
      o.bouncers.push({ x1: rnd(0.16 * o.width), x2: rnd(0.30 * o.width), y: rnd(yExit - 58), look: 'hoja', gen: true });
    }
    finishMap(o, yExit);
    return o;
  }

  /* Piezas y aspecto por nivel (vehicle/bouncer/crumbleLook/zipLook son solo arte: la física es la misma). */
  /* V72 · Identidad del rebote por lugar (misma física, distinto objeto): la sombrilla arcoíris
     queda solo en Tlaquepaque; la barranca rebota en hojas, el parque en nenúfares, el mercado
     en toldos de puesto y la plaza en el chorro de la fuente. */
  const BOUNCE_LOOK = {
    guadalajara: 'toldo', gdl_noche: 'toldo_noche', azoteas: 'tendedero', centro_historico: 'toldo',
    portales: 'toldo', zapopan: 'paraguas', arcadas: 'toldo', mercado_tapatio: 'toldo_mercado',
    parque_metropolitano: 'nenufar', tlaquepaque: 'sombrilla', barranca_verde: 'hoja', plaza_jacarandas: 'fuente'
  };
  const V58_CFG = {
    // `text`: rótulos del arte pintado (px de la imagen) que se vuelven a dibujar sin reflejar en la copia espejo.
    escuela:              { painted: true, pieces: ['zip', 'plain', 'bounce', 'vehicle'], vehicle: 'carrito', text: [[75, 5, 350, 88], [228, 212, 124, 25], [365, 545, 113, 78]] },
    // Mantiene la generación de mapa en el mismo modo pintado declarado por el tramo: las cornisas y escaleras
    // pertenecen al arte/overlay del fondo, no a plataformas texturizadas dibujadas por encima.
    guadalajara:          { keepWidth: true, painted: true, pieces: ['plain', 'zip', 'bounce'] , varySeed: 0 },
    escuela_vecina:       { pieces: ['zip', 'crumble', 'vehicle', 'bounce'], vehicle: 'carrito' },
    gdl_noche:            { pieces: ['zip', 'bounce', 'crumble'], zipLook: 'cable' , varySeed: 1 },
    azoteas:              { pieces: ['crumble', 'zip', 'bounce', 'zip'], vehicle: 'carrito', zipLook: 'tendedero' , varySeed: 2 },
    escuela_ruinas:       { pieces: ['crumble', 'zip', 'vehicle', 'belt'], vehicle: 'carrito' },
    centro_historico:     { pieces: ['zip', 'bounce', 'crumble'] , varySeed: 3 },
    portales:             { painted: true, pieces: ['zip', 'bounce', 'belt'] , varySeed: 4 },
    zapopan:              { pieces: ['zip', 'crumble', 'bounce'] , varySeed: 5 },
    arcadas:              { pieces: ['belt', 'zip', 'bounce'] , varySeed: 6 },
    metro:                { pieces: ['belt', 'vehicle', 'zip', 'belt'], vehicle: 'tren' },   // V64.2: sin uso (su mapa ya viene trazado: `prebuilt`)
    mercado_tapatio:      { pieces: ['vehicle', 'bounce', 'zip', 'crumble'], vehicle: 'carrito' , varySeed: 7, pieceStep: 3 },   // V73 paso coprimo: vehículos y tirolesas de verdad
    parque_metropolitano: { pieces: ['zip', 'vehicle', 'bounce', 'zip'], vehicle: 'carrito' , varySeed: 8 },
    barranca_verde:       { keepWidth: true, pieces: ['zip', 'plain', 'crumble', 'bounce'], zipLook: 'liana' , varySeed: 11, pieceStep: 3, river: true },   // V73 lianas/crumble reales + cauce somero
    tlaquepaque:          { keepWidth: true, pieces: ['bounce', 'zip', 'vehicle'], vehicle: 'carrito' , varySeed: 9 },
    anden_tren_ligero:    { pieces: ['vehicle', 'belt', 'zip', 'bounce'], vehicle: 'tren' , varySeed: 10 },
    plaza_jacarandas:     { pieces: ['zip', 'crumble', 'belt', 'vehicle', 'bounce'], vehicle: 'camion' , varySeed: 12 }
  };
  /* ============ V58.8.42 · El mar vuelve a sus escenarios: la isla → la ciudad hundida → el abismo ============
     Las tres láminas de 971 × 976 px de la portada de la misión (carpeta abyss_v7) se apilan sin reescalar ni cortar:
     · la isla: cascadas, escaleras de piedra, puente de cuerda, mirador y palmeras (se camina);
     · la ciudad hundida: la orilla, el mar abierto, la meseta de la casa-piña con sus puentes y las cúpulas del fondo;
     · el abismo: la estatua de Poseidón, columnas, los barcos hundidos con su cadena, cuevas y arrecifes.
     La isla baja al agua y la estatua sigue de una lámina a la otra sin corte. El trazado es el original de V58.1–V58.9,
     hecho sobre estas mismas láminas (repisas, escaleras, puente de cuerda, tirolesas, liana, relieve sólido, brechas y
     carriles de nado), repartido en un tramo por lámina. Del agua junto a la roca grande hacia abajo, se nada. Al fondo
     del abismo sigue el santuario de Poseidón (la arena del jefe), recortado al ancho de estas láminas.
     Coordenadas en px del arte; y = línea de los pies. El mapa usa MARINE_PX unidades por px (× 0,82 en el mundo). */
  const MARINE_PX = 2.1;
  const MARINE_ART = Object.freeze({
    dir: 'assets/parallax/marino/abyss_v7/', width: 971, height: 2928, px: MARINE_PX,
    pages: ['01_marino_base_isla.webp', '02_marino_base_ciudad.webp', '03_marino_base_abismo.webp'], pageH: 976
  });
  /* Arena de Poseidón: 4.ª lámina, el santuario de la compilación V58.8.23 (filas 760–2304 de su original de
     1536 × 2304, llevado a 971 × 976 para que mida lo mismo que las otras). Coordenadas en px de esa lámina. */
  const MARINE_SANCTUARY = Object.freeze({
    page: '04_santuario_poseidon.webp', floor: [76, 895],
    arena: Object.freeze({ x1: 114, x2: 857, top: 360, bottom: 885, entryY: 240 })
  });
  const MARINE_TRACE = {
    // [x1, x2, y, opciones] · `tramoStart`/`tramoExit`: inicio y salida del tramo de esa lámina (ver marineSceneTrace).
    surfaces: [
      [135, 600, 270, { start: true, startX: 215 }],   // sendero de la cima y mirador
      [0, 135, 292],      // sendero izquierdo
      [255, 448, 440],    // repisa al pie de la escalera
      [452, 722, 497],    // repisa derecha alta
      [0, 105, 500],      // repisa de las flores
      [182, 482, 638, { mid: true, midX: 300 }],   // repisa media (entrada del puente de cuerda): parada intermedia
      [706, 950, 668],    // repisa de las palmeras
      [448, 690, 712],    // repisa sobre la cueva
      [112, 212, 718],    // roca de la cascada
      [100, 200, 795],    // repisa baja de la cascada
      [280, 480, 808],    // repisa baja izquierda
      [550, 722, 896],    // peldaños de roca hacia el mar
      [685, 808, 958, { tramoExit: true }],          // último peldaño de la isla: salida del tramo 1
      [770, 932, 1012],
      [616, 696, 1045],   // roca del hongo naranja
      [700, 900, 1073, { tramoStart: true, startX: 760 }],   // roca grande junto al agua: inicio del tramo 2
      [45, 100, 1004],    // rocas de la orilla, junto a la cascada
      [140, 215, 999],
      // Ciudad hundida (bajo el fondo del mar)
      [250, 372, 1770, { mid: true, midX: 300 }],   // repisa bajo la meseta: parada intermedia
      [88, 200, 1800, { tramoExit: true }],          // arco en ruinas: salida del tramo 2
      [40, 82, 1845],     // columna rota
      [0, 100, 1962],     // repisa de los peces
      [125, 258, 1966],   // hombro de Poseidón
      // pedestal del tridente: inicio del tramo 3 (el hombro queda a 14 px del borde de la lámina: parada ahí, el centro
      // de Sofía seguiría en el tramo 2 y el juego le devolvería su objetivo)
      [110, 216, 2045, { tramoStart: true, startX: 163 }],
      [410, 470, 2050],   // capitel
      [688, 758, 2032],   // proa del barco
      [758, 845, 2055],   // cubierta del barco
      [862, 971, 2022],   // techo de la cabina
      [800, 971, 2136],   // repisa bajo el barco
      [0, 200, 2165],     // repisa alta izquierda
      [200, 300, 2188],   // sendero de piedra
      [300, 420, 2218],
      [470, 570, 2177],   // repisa de la columna
      [592, 760, 2181],   // roca flotante central
      [470, 700, 2310, { mid: true, midX: 585 }],   // repisa larga: parada intermedia
      [228, 296, 2264],   // capitel de la cueva
      [0, 470, 2392],     // piso de la cueva izquierda
      [830, 971, 2334],   // repisa de los corales
      [680, 830, 2386],   // fin de la cadena
      [640, 760, 2434],   // repisa pequeña
      [620, 800, 2515],   // repisa derecha baja
      [800, 971, 2500],   // repisa de los hongos
      [0, 400, 2628],     // repisa del barco hundido
      [400, 500, 2650],   // repisa del cofre
      [298, 490, 2688],   // escalones del arrecife
      [115, 332, 2758],
      [520, 630, 2750],   // roca media
      [722, 900, 2766],   // piso de la cueva derecha
      [540, 792, 2826, { mid: true, midX: 660 }],   // arrecife del fondo · V70 parada intermedia (hueco 2588 u partido)
      [470, 540, 2848]
    ],
    // Escaleras de piedra de la isla (peldaños: se bajan caminando).
    stairs: [
      [210, 240, 333], [211, 262, 347], [215, 280, 363], [231, 296, 377], [244, 311, 392], [260, 327, 406], [270, 342, 421],
      [427, 485, 727], [411, 470, 742], [399, 460, 756], [389, 450, 769], [376, 442, 782],
      [470, 514, 822], [485, 532, 836], [500, 551, 852], [520, 570, 866], [539, 589, 879]
    ],
    planks: [[482, 545, 650], [545, 655, 664], [655, 708, 656]],   // puente de cuerda (se baja con BAJAR)
    // El mar es todo lo que queda bajo la isla: del agua junto a la roca grande hasta el santuario de Poseidón, donde
    // está la escotilla de rescate (la salida). Solo la isla se camina; lo demás se nada.
    sea: { y: 1155, toStreet: true },
    // Brechas dibujadas en los puentes de la meseta (se bucea a través de ellas).
    breaches: [[262, 312, 1636, 1690], [632, 688, 1664, 1690]],
    // Carriles de nado de peces, tiburones y pulpos: [y, x1, x2] (libres de roca).
    swimLanes: [[1230, 20, 620], [1360, 20, 540], [1470, 220, 560], [1580, 20, 560], [1760, 380, 960], [1900, 280, 680],
      [2060, 480, 960], [2240, 20, 460], [2440, 300, 800], [2560, 20, 620], [2700, 620, 960], [2870, 20, 520]],
    // V58.2: liana para columpiarse en la isla (de la repisa de las flores hacia abajo).
    ropes: [{ x: 131.8, y: 347.9, len: 75.5, look: 'liana' }],
    // Relieve sólido del mar (no se dibuja: es la roca y la meseta pintadas).
    blocks: [
      [700, 900, 1080, 1160], [640, 971, 1160, 1300], [560, 880, 1300, 1440],   // roca grande y su base sumergida
      [0, 205, 1503, 1532],                                                       // repisa del arco
      [200, 262, 1636, 1690], [312, 560, 1636, 1690],                             // meseta de la casa-piña
      [560, 632, 1664, 1690], [688, 760, 1668, 1690],                             // puente de arco (brecha al medio)
      [750, 870, 1668, 1690], [840, 971, 1614, 1640], [870, 971, 1664, 1690]       // repisa del caracol y de los hongos
    ],
    movers: [
      { x1: 300, x2: 382, y: 1152, range: 120, vertical: 2, speed: 0.7, look: 'bote' }      // barca en la superficie
    ],
    zips: [
      { x1: 600, y1: 229, x2: 905, y2: 636, look: 'cuerda' },     // del mirador a las palmeras
      { x1: 472, y1: 767, x2: 720, y2: 1040, look: 'cuerda' }     // de la repisa baja a la roca grande
    ],
    // Estelas de cristales en el mar abierto: puntos de paso y cuántos cristales se reparten a lo largo.
    seaTrails: [
      [[[610, 1190], [520, 1262], [420, 1360], [330, 1480], [287, 1600]], 10],   // de la roca grande a la brecha izquierda
      [[[940, 1470], [860, 1520], [760, 1560], [660, 1625]], 7],                  // bajo la roca, hacia la brecha del puente
      [[[40, 1240], [180, 1290], [320, 1250], [470, 1300], [600, 1262]], 9],      // ola bajo la cascada
      [[[215, 1590], [300, 1500], [385, 1468], [470, 1500], [555, 1590]], 7],     // arco sobre la casa-piña
      [[[30, 1478], [180, 1478]], 3],                                             // sobre la repisa del arco
      [[[70, 1572], [130, 1572]], 2]                                              // dentro del arco
    ],
    exitX: 666
  };

  /** Puntos repartidos a lo largo de una polilínea (por longitud). */
  function alongPath(pts, n) {
    const seg = [];
    let total = 0;
    for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); total += l; }
    const out = [];
    for (let k = 0; k < n; k++) {
      let d = n === 1 ? total / 2 : (total * k) / (n - 1), i = 0;
      while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
      const t = seg[i] ? Math.min(1, d / seg[i]) : 0;
      out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]);
    }
    return out;
  }

  /** Escalones de una escalera pintada: n peldaños de (x1, y1) a (x2, y2) en px del arte, alto ≤ 8 px por peldaño
      (≈ 14 u de mundo: se suben y bajan caminando). */
  function stairRun(x1, y1, x2, y2) {
    const n = Math.max(2, Math.ceil(Math.abs(y2 - y1) / 8)), w = (x2 - x1) / n, out = [];
    for (let i = 0; i < n; i++) {
      const a = x1 + w * i, b = a + w;
      out.push([Math.min(a, b) - 2, Math.max(a, b) + 2, y1 + ((y2 - y1) * (i + 0.5)) / n]);
    }
    return out;
  }

  /** Mundo pintado de una pieza (mar V4, luna V5): el mapa se arma en px del arte (x desde `A.x0`) × `A.px`. */
  function buildPaintedMap(id, T, A) {
    const K = A.px, x0 = A.x0 || 0, cropW = A.cropW || A.width;
    const o = emptyMap(id, rnd(cropW * K), rnd(A.height * K));
    if (T.shore) o.shore = T.shore;
    o.worldArt = A;   // el renderer dibuja esta lámina fija al mundo (ver render.js · DEPTH_ART)
    const X = (v) => rnd((v - x0) * K), Y = (v) => rnd(v * K);
    const surf = (q) => Object.assign({ x1: X(q[0]), x2: X(q[1]), y: Y(q[2]) }, q[3] || {});
    o.surfaces = T.surfaces.map((q) => {
      const s = surf(q);
      if (s.startX !== undefined) s.startX = X(s.startX);
      if (s.midX !== undefined) s.midX = X(s.midX);
      return s;
    });
    const stairs = (T.stairs || []).concat(...(T.stairRuns || []).map((r) => stairRun(...r)));
    o.stairs = stairs.map(surf);
    o.planks = (T.planks || []).map((q) => Object.assign(surf(q), { painted: true }));   // pasarelas pintadas
    o.blocks = (T.blocks || []).map((b) => ({ x1: X(b[0]), x2: X(b[1]), y1: Y(b[2]), y2: Y(b[3]), kind: 'roca', draw: false }));
    // V58.6: bardas con vidrios (sólidas y dibujadas: no vienen en el arte) y letreros propios del nivel (px del arte).
    o.bardas = (T.bardas || []).map((b) => ({ x1: X(b[0]), x2: X(b[1]), y1: Y(b[2]), y2: Y(b[3]) }));
    o.signs = (T.signs || []).map((s) => ({ x: X(s[0]), y: Y(s[1]), text: s[2] }));
    if (T.sea) {
      // toStreet: el mar baja hasta el lecho (la calle de la meta); world.js fija su fondo ahí. Sin desagües.
      const y2 = T.sea.toStreet ? A.height : T.sea.y2;
      o.water.push({ x1: 0, x2: o.width, y: Y(T.sea.y), depth: Y(y2) - Y(T.sea.y), kind: 'mar', banks: [], sea: true, boss: true,
        drains: (T.sea.drains || []).map((d) => ({ x1: X(d[0]), x2: X(d[1]) })), breach: true, toStreet: !!T.sea.toStreet });
    }
    o.breaches = (T.breaches || []).map((b) => ({ x1: X(b[0]), x2: X(b[1]), y1: Y(b[2]), y2: Y(b[3]) }));
    o.swimLanes = (T.swimLanes || []).map((l) => ({ y: Y(l[0]), x1: X(l[1]), x2: X(l[2]) }));
    // V58.2: cuerdas para columpiarse { x, y (ancla), len } en px del arte.
    o.ropes = (T.ropes || []).map((r) => ({ x: X(r.x), y: Y(r.y), len: rnd(r.len * K), look: r.look || 'cuerda', arc: !!r.arc, base: r.base !== undefined ? Y(r.base) : undefined }));
    const mv = (q) => ({ x1: X(q.x1), x2: X(q.x2), y: Y(q.y), range: rnd(q.range * K), vertical: q.vertical, speed: q.speed, look: q.look });
    o.movers = (T.movers || []).map(mv);
    o.pigeons = (T.pigeons || []).map(mv);
    o.bouncers = (T.bouncers || []).map((q) => ({ x1: X(q[0]), x2: X(q[1]), y: Y(q[2]), look: q[3], painted: true }));
    // Una cadena pintada en el arte (curva) es tirolesa: el cable físico es su recta de mejor ajuste y no se dibuja encima.
    o.zips = (T.zips || []).map((z) => ({ x1: X(z.x1), y1: Y(z.y1), x2: X(z.x2), y2: Y(z.y2), look: z.look, painted: z.look === 'cadena' }));
    // Grietas en la roca pintada (solo dibujo): por ahí se baja de una caverna a la de abajo.
    o.cracks = (T.cracks || []).map((c) => ({ x1: X(c[0]), x2: X(c[1]), y1: Y(c[2]), y2: Y(c[3]) }));
    o.exitX = X(T.exitX);
    // Cristales (px del arte): sobre cada repisa, en el mar abierto, a lo largo de las tirolesas, en brechas y grietas.
    const gems = [];
    const inBlock = (x, y, m) => (T.blocks || []).some((b) => x > b[0] - m && x < b[1] + m && y > b[2] - m && y < b[3] + m);
    for (const q of T.surfaces) {
      if (q[3] && q[3].noGems) continue;   // V58.6: repisa que no pide cristales (p. ej. el pedazo de azotea tras la barda)
      const w = q[1] - q[0], n = Math.max(1, Math.min(8, Math.floor(w / 45)));   // un rastro de cristales guía el recorrido
      for (let i = 0; i < n; i++) gems.push([q[0] + (w * (i + 0.5)) / n, q[2] - 22]);
    }
    for (const [pts, n] of T.seaTrails || []) for (const p of alongPath(pts, n)) if (!inBlock(p[0], p[1], 14)) gems.push(p);
    for (const z of T.zips || []) for (const f of [0.25, 0.45, 0.65]) gems.push([z.x1 + (z.x2 - z.x1) * f, z.y1 + (z.y2 - z.y1) * f + 21]);
    if (T.sea) for (const d of T.sea.drains || []) for (const dy of [40, 95]) gems.push([(d[0] + d[1]) / 2, T.sea.y2 + dy]);
    for (const b of T.breaches || []) for (const dy of [-30, 30, 90]) gems.push([(b[0] + b[1]) / 2, b[3] + dy]);
    for (const r of T.ropes || []) {
      // El cuerpo cuelga ~38 u de mundo bajo la mano (≈ 38 / (0,82·px) px) y la mano queda a 0,62 del largo.
      const d = r.len * 0.62, body = 38 / (0.82 * K);
      const angs = r.arc ? [-60, -35, 35, 60] : [0];
      for (const a of angs) { const t = a * Math.PI / 180; gems.push([r.x + d * Math.sin(t), r.y + d * Math.cos(t) + body]); }
    }
    for (const c of T.cracks || []) for (const f of [0.3, 0.7]) gems.push([(c[0] + c[1]) / 2, c[2] + (c[3] - c[2]) * f]);
    for (const q of (T.movers || []).concat(T.pigeons || [])) gems.push([(q.x1 + q.x2) / 2, q.y - 34]);
    for (const g of T.extraGems || []) gems.push(g);
    o.gems = gems.map(([x, y]) => ({ x: X(x), y: Y(y) }));
    return o;
  }
  const SUBMARINO_MAP = buildPaintedMap('submarino', MARINE_TRACE, MARINE_ART);
  const buildMarineMap = () => buildPaintedMap('submarino', MARINE_TRACE, MARINE_ART);

  /* ============ V58.1 · Luna trazada sobre el arte «Espacio Luna Parallax PRO V5» ============
     Ilustración vertical de 1680 × 3072 px en tres páginas (estación y superficie lunar → cavernas de cristal →
     salón del portal → ciudad bajo la Luna). Solo la franja central (x 315–1365 px) es dibujo nítido: los costados
     son extensión desenfocada y quedan fuera del mundo. El nivel se trazó sobre lo dibujado: cubiertas de la estación,
     plataforma de aterrizaje, pasarelas con barandal, repisas de roca, puentes, el estrado del portal y los discos de
     la ciudad. La banda de roca que separa las cavernas de la ciudad se cruza por dos grietas. Gravedad 0,72.
     Coordenadas en px del arte (x de la página completa); y = línea de los pies. */
  const LUNAR_ART = Object.freeze({
    dir: 'assets/parallax/espacial/depth_v5/background/', width: 1680, height: 3072, px: 2.1, x0: 315, cropW: 1050,
    pages: ['page_01.webp', 'page_02.webp', 'page_03.webp'], pageH: 1024
  });
  const LUNAR_TRACE = {
    surfaces: [
      // Estación y superficie lunar
      [330, 515, 160, { start: true, startX: 385 }],   // cubierta alta de la estación
      [315, 640, 300],     // cubierta baja (cajas)
      [600, 705, 325],     // terraza de la antena
      [330, 735, 451],     // cima del acantilado y plataforma con franjas
      [830, 1365, 492],    // plataforma de aterrizaje y base lunar
      [315, 610, 580],     // repisa con barandal
      [600, 960, 645],     // pasarela de los faroles y estandartes
      [1010, 1365, 662],   // suelo bajo los arcos
      [315, 770, 748],     // puerta de la caverna y barrera
      // Entrada de la caverna
      [690, 905, 815],     // puente metálico con franjas
      [950, 1180, 865],    // repisa derecha (escalera)
      [315, 640, 925],     // repisa bajo el tubo
      [315, 600, 1075, { mid: true, midX: 450 }],    // repisa de las cajas · V69 parada intermedia (antes CP→MID 2824 u)
      [620, 750, 1105],    // pasarela sobre la torre
      [1130, 1365, 1120],  // repisa de los cristales
      [760, 900, 1165],    // puente de la caverna
      // Cavernas de cristal
      [500, 720, 1240],    // repisa de cristales
      [700, 830, 1290],    // roca flotante
      [930, 1100, 1228],   // pasarela de madera
      [1080, 1200, 1255],  // plataforma metálica
      [800, 960, 1315],    // isla flotante
      [1130, 1365, 1340],  // repisa derecha
      [880, 1110, 1405],   // acueducto
      [315, 610, 1490],    // repisa del monolito
      [610, 810, 1500],    // piso de la torre en ruinas
      [820, 960, 1480],    // losa central
      [1240, 1310, 1505],  // casa de la escalera
      // Salón del portal
      [380, 600, 1690],    // repisa de los hongos
      [690, 760, 1765],    // descanso de la escalera
      [315, 500, 1825],    // cristales gigantes
      [700, 860, 1815],    // camino al portal
      [860, 1010, 1800, { mid: true, midX: 900 }],   // estrado del portal: parada intermedia
      [1080, 1300, 1845],  // templo
      [455, 585, 1906],    // balcón dorado
      [840, 1000, 1905],   // pasarelas bajas
      [950, 1150, 1925],
      [1000, 1365, 1960],  // repisa de roca
      // Banda de roca (sólida; dos grietas la cruzan hacia la ciudad)
      [315, 380, 2030],
      [425, 600, 2030],
      [600, 950, 2088, { mid: true, midX: 775 }],   // V69 parada intermedia bajo la banda de roca
      [950, 1100, 2045],
      [1150, 1365, 2045],
      // Ciudad bajo la Luna
      [1100, 1240, 2300],  // balcón de la ciudad
      [315, 450, 2310],    // repisa izquierda
      [470, 620, 2420],    // balcón alto
      [315, 500, 2475],    // balcón del barandal
      [860, 1120, 2535],   // gran disco
      [500, 780, 2595],    // plataforma de las cúpulas
      [760, 1130, 2632],   // discos de los arcos
      [1170, 1365, 2650],  // repisa de cristales
      [440, 730, 2700],    // terraza izquierda
      [950, 1270, 2778],   // cúpula baja
      [500, 710, 2845],    // muelle izquierdo
      [315, 470, 2905],    // roca de los cristales
      [960, 1170, 2995],   // borde dorado derecho
      [560, 760, 3025, { exit: true }]                 // borde dorado izquierdo: salida (arena del dron)
    ],
    stairRuns: [
      [940, 1565, 1240, 1505],   // puente inclinado de los hongos
      [600, 1690, 720, 1765],    // escalera del salón
      [1150, 862, 1250, 805]     // escalera de la repisa derecha
    ],
    movers: [
      { x1: 975, x2: 1065, y: 1330, range: 55, vertical: 6, speed: 0.8, look: 'nave' },    // OVNI entre la isla y la repisa
      { x1: 640, x2: 730, y: 2490, range: 70, vertical: 8, speed: 0.75, look: 'nave' }     // OVNI en la ciudad
    ],
    bouncers: [[492, 560, 1642, 'hongo']],   // hongo luminoso pintado del salón
    zips: [
      { x1: 696, y1: 284, x2: 1000, y2: 459, look: 'anclaje' },   // de la estación a la plataforma de aterrizaje
      { x1: 1138, y1: 1300, x2: 905, y2: 1372, look: 'anclaje' }, // de la repisa derecha al acueducto
      { x1: 1180, y1: 2610, x2: 985, y2: 2745, look: 'anclaje' }  // en la ciudad, a la cúpula baja
    ],
    // La banda de roca es sólida (no se dibuja: es el arte) salvo en sus dos grietas, que son pozos hacia la ciudad.
    blocks: [[315, 380, 2032, 2178], [425, 600, 2032, 2178], [600, 950, 2090, 2182], [950, 1100, 2047, 2182], [1150, 1365, 2047, 2178]],
    cracks: [[380, 425, 2030, 2180], [1100, 1150, 2045, 2182]],
    // V58.2: cables para columpiarse (entre repisas) y uno de arco en la superficie lunar (base = piso, px).
    ropes: [
      { x: 890.5, y: 2842.6, len: 75.5, look: 'cable' }, { x: 832.5, y: 2382.7, len: 75.5, look: 'cable' },
      { x: 1034.5, y: 1647.5, len: 75.5, look: 'cable' }, { x: 1114.8, y: 324.6, len: 87.1, look: 'cable', arc: true, base: 491.9 }
    ],
    exitX: 660
  };
  const ESPACIAL_MAP = buildPaintedMap('espacial', LUNAR_TRACE, LUNAR_ART);

  /* Parafalls PRO V2 · tres páginas continuas, reescaladas con la misma unidad de cámara. Las colisiones activas
     se trazan sobre las repisas visibles; dos estimaciones sobre cascadas sin soporte se excluyeron del runtime. */
  const PARAFALLS_DIR = 'assets/scenes/waterfalls/parafalls_v2/';
  const PARAFALLS_DATA = NS.PARAFALLS_DATA;
  const PARAFALLS_SCALE = 1.2;
  const WATERFALL_CHECKPOINTS = { 1: { id: 'P01_01', x: 165 }, 2: { id: 'P02_01', x: 150 }, 3: { id: 'P03_02', x: 740 } };
  const WATERFALL_EXITS = { 1: { id: 'P01_13', x: 430 }, 2: { id: 'P02_17', x: 740 }, 3: { id: 'P03_15', x: 468 } };
  const WATERFALL_ARENA_STOP = { 3: 214 };
  const WATERFALL_MID_STOP = { 1: { id: 'P01_06', x: 255 }, 2: { id: 'P02_09', x: 189 }, 3: { id: 'P03_11', x: 780 } };   // V69 Parafalls 1/2 · V70 Parafalls 3 (su única «parada» era la salida)
  const WATERFALL_POSTS = new Set(['P01_04', 'P01_07', 'P02_02', 'P02_10', 'P03_01', 'P03_10']);
  function waterfallTrace(page) {
    const offset = (page - 1) * PARAFALLS_DATA.sceneHeight;
    const cp = WATERFALL_CHECKPOINTS[page], ex = WATERFALL_EXITS[page];
    const surfaces = PARAFALLS_DATA.platforms.filter((p) => p.page === page).map((p) => {
      const opts = { guardianPost: WATERFALL_POSTS.has(p.id) };
      if (p.id === cp.id) { opts.start = true; opts.startX = cp.x; }
      if (p.id === ex.id) opts.exit = true;
      // V63.7 · La repisa del portal es la arena del Gran Guardián: su orilla izquierda es una parada intermedia
      // (al caer en la pelea se reaparece ahí y no hasta arriba de las cascadas).
      if (p.id === ex.id && WATERFALL_ARENA_STOP[page]) { opts.mid = true; opts.midX = WATERFALL_ARENA_STOP[page]; }
      const ms = WATERFALL_MID_STOP[page]; if (ms && p.id === ms.id) { opts.mid = true; opts.midX = ms.x; }
      return [p.x, p.x + p.w, p.y - offset, opts];
    });
    surfaces.sort((a, b) => a[2] - b[2] || a[0] - b[0]);
    return { surfaces, exitX: ex.x };
  }
  const WATERFALL_ART = (page) => Object.freeze({ dir: PARAFALLS_DIR, width: PARAFALLS_DATA.sceneWidth,
    height: PARAFALLS_DATA.sceneHeight, pageH: PARAFALLS_DATA.sceneHeight, px: PARAFALLS_SCALE,
    pages: [`scene_0${page}.webp`] });
  const WATERFALL_MAPS = [1, 2, 3].map((page) => buildPaintedMap('parafalls_' + page, waterfallTrace(page), WATERFALL_ART(page)));
  const WATERFALL_LEVELS = WATERFALL_MAPS.map((map, i) => ({
    id: 'parafalls_' + (i + 1), label: ['EL DESCENSO INICIAL', 'LAS CASCADAS MEDIAS', 'LA PLATAFORMA FINAL'][i],
    file: PARAFALLS_DIR + `scene_0${i + 1}.webp`, map, art: 'painted', stairsPainted: true, seamlessPainted: true,
    tint: 0xffffff, wash: 0x11374a, shade: 0.02, theme: 'cascadas_0' + (i + 1), room: 'gruta',
    storyIndex: 19 + i, sideWidth: 0, foes: [], obstacles: [], foeBudget: 0, obstacleBudget: 0, sideFoes: 0, isNew: true,
    // V63.7 · Jefe final de la misión: custodia el portal en la repisa circular.
    ...(i === 2 ? { boss: { kind: 'guardian_rey', name: 'EL GRAN GUARDIÁN DE LA CASCADA', hp: 10, size: [44, 74] }, final: true } : {})
  }));

  /* ============ V58.1 · Escuela Benito Juárez (paquete «Plataformas alineadas V3») ============
     Tres ilustraciones verticales de la escuela (aulas superiores → patio → conserjería y entrada), una por nivel de la
     misión 1, apiladas. Cada nivel se trazó sobre su dibujo: azotea, balcones de los salones, escaleras, cafetería,
     terrazas, andador techado, patio, banqueta y cancha; la entrada termina en la calle frente al camión escolar.
     Las alturas de las losas salen de las cornisas rojas detectadas en el propio arte. La cafetería y las banquetas
     son tablones (se atraviesan con BAJAR). Los tres miden 2101 u de mapa de ancho (px distinto por lámina) para que
     se apilen sin huecos. Coordenadas en px del arte; y = línea de los pies. */
  const SCHOOL_DIR = 'assets/scenes/school_pro/';
  const schoolArt = (file, width) => Object.freeze({ dir: SCHOOL_DIR, pages: [file], width, height: 2496, pageH: 2496, px: 2101 / width });
  const SCHOOL_ART = [schoolArt('01_aulas_superiores.webp', 1501), schoolArt('02_patio_escolar.webp', 1476), schoolArt('03_conserjeria_entrada.webp', 1521)];
  const SCHOOL_TRACE = [
    { // 01 · Aulas superiores (tutorial): [0] parada, [2] escaleras, [5] mitad, [7] parte baja (letreros del tutorial).
      surfaces: [
        [605, 745, 194, { start: true, startX: 660 }],   // azotea: techo del cuarto del tinaco
        [0, 450, 142],       // techo del letrero ESCUELA BENITO JUÁREZ
        [0, 165, 712],       // descanso arriba de la escalera izquierda
        [0, 1286, 334],      // azotea (V58.6: la corta la barda con vidrios; se cruza con el columpio)
        [1330, 1408, 334, { noGems: true, drop: true, descentCue: true }],   // azotea tras la barda (atravesable con BAJAR o bajando por la orilla derecha)
        [150, 1501, 525],    // balcón del tercer piso
        [0, 1130, 1205, { mid: true, midX: 200 }],   // terraza frente a los salones
        [300, 1501, 712],    // balcón del segundo piso
        [0, 1350, 2135],     // banqueta de la planta baja
        [150, 1500, 1011],   // techo del bloque de salones
        [1265, 1501, 1365],  // descanso de la escalera derecha
        [0, 1265, 1445],     // andador techado (bancas)
        [900, 1350, 1548],   // techo del edificio junto al domo
        [1270, 1501, 1800],  // muro de piedra con árbol
        [0, 1130, 1905],     // patio bajo el domo
        [120, 1501, 2250, { exit: true }]   // cancha de básquetbol: salida (arena del jefe)
      ],
      planks: [[470, 1501, 925]],   // cafetería
      // V58.6: el columpio de la azotea sirve para cruzar la barda con vidrios; ajuste suave para soltar con buen arco y bajar sin trabas.
      ropes: [{ x: 1114, y: 52.2, len: 170, look: 'columpio', arc: true, base: 334.6 }],
      // Barda de azotea rematada con vidrios rotos [x1, x2, arriba, abajo] (px): sólida y dibujada; los vidrios lastiman.
      bardas: [[1286, 1330, 142.4, 334]],
      signs: [[950, 334, 'BARDA CON VIDRIOS: SALTA A LA CUERDA DEL COLUMPIO, BALANCÉATE CON ← → Y SUÉLTALA CON SALTAR.']],
      stairRuns: [[165, 712, 470, 925], [1130, 1205, 1265, 1365], [1135, 1815, 1315, 2105]],
      zips: [{ x1: 918, y1: 1486, x2: 300, y2: 1860, look: 'tendedero' }],
      exitX: 800
    },
    { // 02 · Patio escolar
      surfaces: [
        [0, 580, 302, { start: true, startX: 140 }],   // azotea (lado izquierdo)
        [585, 760, 202],     // techo del tinaco
        [0, 130, 700],       // descanso arriba de la escalera izquierda
        [580, 1350, 335],    // azotea (lado derecho)
        [150, 760, 513],     // balcón del tercer piso (izquierda)
        [760, 1476, 530],    // balcón del tercer piso (derecha)
        [380, 1476, 704],    // balcón del segundo piso
        [0, 1260, 1000],     // techo del bloque de salones
        [1380, 1476, 1170],  // descanso de la escalera derecha
        [40, 1380, 1268, { mid: true, midX: 200 }],   // andador techado
        [0, 1300, 1470],     // patio de juegos (rayuela, resbaladilla)
        [1250, 1476, 1650],  // descanso junto al domo
        [0, 1310, 1976],     // patio bajo el domo
        [0, 1400, 2255],     // banqueta de la planta baja
        [150, 1476, 2390, { exit: true }]   // cancha: salida
      ],
      planks: [[390, 1476, 885], [900, 1400, 1810]],   // cafetería · V69 tablón intermedio (caída ciega 380+326 u)
      ropes: [{ x: 931.5, y: 88.2, len: 128.5, look: 'columpio', arc: true, base: 335 },        // V58.2: columpios del patio
        { x: 322.8, y: 1021.2, len: 128.5, look: 'columpio', arc: true, base: 1268 }, { x: 282.7, y: 2008.2, len: 128.5, look: 'columpio', arc: true, base: 2254.9 }],
      stairRuns: [[130, 700, 390, 885], [1260, 1000, 1400, 1165]],
      zips: [{ x1: 1268, y1: 1588, x2: 300, y2: 1927, look: 'tendedero' }],
      exitX: 800
    },
    { // 03 · Conserjería y entrada (la misión termina en la calle frente al camión escolar)
      surfaces: [
        [0, 1400, 283, { start: true, startX: 100 }],   // azotea
        [150, 450, 129],     // techo del letrero
        [600, 750, 171],     // techo del tinaco
        [130, 1521, 435],    // balcón del tercer piso
        [0, 150, 572],       // descanso arriba de la escalera izquierda
        [0, 1030, 930, { mid: true, midX: 120 }],   // terraza frente a los salones
        [380, 1400, 572],    // balcón del segundo piso
        [150, 1350, 807],    // techo del bloque de salones
        [1150, 1521, 1050],  // descanso de la escalera derecha
        [150, 1150, 1100],   // andador techado
        [900, 1350, 1199],   // jardineras de la derecha
        [0, 900, 1345],      // patio bajo el domo
        [0, 1400, 1700, { mid: true, midX: 200 }],   // cancha · V70 parada intermedia (hueco parada→salida 1665 u → 871+793)
        [900, 1450, 1898],   // techo de la conserjería
        [0, 1400, 2400, { exit: true }]   // calle frente a la escuela y el camión escolar: salida
      ],
      planks: [[450, 1400, 720], [0, 1100, 1610], [900, 1450, 2050], [0, 1521, 2190]],   // cafetería, banqueta y acera · V69 tablón y≈2320 (hueco 568 u)
      stairRuns: [[150, 572, 450, 720], [1030, 930, 1150, 1050]],
      zips: [{ x1: 882, y1: 1836, x2: 100, y2: 2351, look: 'tendedero' }],
      exitX: 700
    }
  ];
  const SCHOOL_MAPS = SCHOOL_TRACE.map((T, i) => buildPaintedMap(['escuela', 'escuela_vecina', 'escuela_ruinas'][i] + '_mh', T, SCHOOL_ART[i]));

  /* Cada tramo declara qué enemigos y obstáculos puede usar y con qué intensidad.
     La colocación concreta es determinista (semilla por tramo) y se valida con pruebas de alcanzabilidad.
     art: 'painted' → el fondo trae pintadas las cornisas (no se dibujan encima).
     skin: textura de las plataformas (assets/platforms/<skin>.png).  bg: fondo procedural cuando no hay archivo.
     V66 · Guadalajara a la hora dorada: shade 0,04–0,07 y tint/wash cálidos en sus tramos (sin velo azul).
     Metro y barranca conservan sus valores: se reusan en las misiones especiales y ahí no cambia nada;
     dentro de la misión Guadalajara el velo reducido lo aplica render solo por missionId. Sin cambios de
     ids, orden, storyIndex, dimensiones, checkpoints ni jefes: la geometría queda intacta. */
  const LEVEL_SEQUENCE = [
    {
      id: 'escuela', label: 'LA ESCUELA', file: 'assets/scenes/school_miguel_hidalgo/01_aulas_superiores.webp', map: SCHOOL_MAP, art: 'painted', stairsPainted: true, skin: 'concrete',
      // V61 · Horario canónico: la posada terminó a las 21:22, así que la escuela se juega de noche (antes, cielo de mediodía).
      tint: 0x7d8cc0, wash: 0x0c1636, shade: 0.16, theme: 'escuela', room: 'sotano', night: true,
      foes: ['rat'], obstacles: ['crate', 'spikes'], foeBudget: 3, obstacleBudget: 2, sideFoes: 1,
      boss: { kind: 'dog', name: 'PERRO FURIOSO', hp: 4 },
      tutorial: true, music: 0, secret: 'aula_escolar'
    },
    {
      // V58.1 · «Guadalajara Azoteas PRO V2»: fondo nuevo + capa de cornisas dibujadas EXACTAMENTE en las colisiones de este mapa.
      id: 'guadalajara', label: 'EL CENTRO DE GUADALAJARA', file: 'assets/scenes/guadalajara_pro_v2/bg_guadalajara_pro_v2.webp', overlay: 'assets/scenes/guadalajara_pro_v2/architecture_guadalajara_pro_v2.png',
      map: SOFEVI_MAP, art: 'painted', stairsPainted: true, ledges2d: true, skin: 'stone_long',
      tint: 0xffffff, wash: 0x805633, shade: 0.045, theme: 'guadalajara', room: 'alcantarilla',
      foes: ['pigeon', 'dog', 'rat'], obstacles: ['pot', 'puddle', 'crate'], foeBudget: 5, obstacleBudget: 3, sideFoes: 2,
      boss: { kind: 'kid', name: 'DUEÑO DEL PERRO · 12 AÑOS', hp: 4 }, music: 1
    },
    {
      id: 'escuela_vecina', label: 'EL PATIO DE LA SECUNDARIA', file: 'assets/scenes/school_miguel_hidalgo/02_patio_escolar.webp', map: PATIO_MAP, skin: 'concrete',
      tint: 0x7787b8, wash: 0x0d1838, shade: 0.17, theme: 'escuela', room: 'sotano', night: true,
      foes: ['chile', 'dog', 'kid', 'rat'], obstacles: ['spark', 'spikes', 'crate', 'pot'], foeBudget: 6, obstacleBudget: 4, sideFoes: 2,   // V58.2: + el niño de las piedras
      boss: { kind: 'chile', name: 'CHILE DE LA SECUNDARIA', hp: 4 }, music: 2
    },
    {
      id: 'gdl_noche', label: 'COLONIAS DE GUADALAJARA DE NOCHE', file: 'assets/scenes/generated/guadalajara_colonia_noche.webp', map: NOCHE_MAP, skin: 'brick',
      tint: 0xffd7b0, wash: 0x7a4a3a, shade: 0.07, theme: 'guadalajara', room: 'alcantarilla',
      foes: ['pigeon', 'dog', 'rat', 'bat'], obstacles: ['spark', 'pot', 'puddle'], foeBudget: 7, obstacleBudget: 4, sideFoes: 3,
      boss: { kind: 'bat', name: 'MURCIÉLAGO CAPITÁN', hp: 3 }, music: 3
    },
    {
      id: 'azoteas', label: 'AZOTEAS DE LA COLONIA', file: 'assets/scenes/generated/azoteas_colonia.webp', bg: 'azoteas', map: AZOTEAS_MAP, skin: 'tiles_a', isNew: true,
      tint: 0xffffff, wash: 0x6b4250, shade: 0.06, theme: 'guadalajara', room: 'alcantarilla',
      foes: ['rat', 'chile', 'pigeon', 'bat'], obstacles: ['pot', 'spark', 'crate'], foeBudget: 7, obstacleBudget: 4, sideFoes: 3,
      boss: { kind: 'chile', name: 'CHILE DEL TENDEDERO', hp: 5 }, music: 4
    },
    {
      id: 'escuela_ruinas', label: 'PASILLOS DE LA ESCUELA BAJO LA LLUVIA', file: 'assets/scenes/school_miguel_hidalgo/03_conserjeria_entrada.webp', map: PASILLOS_MAP, skin: 'concrete',
      tint: 0x7f8fb0, wash: 0x0e1a33, shade: 0.2, theme: 'escuela', room: 'sotano', night: true,
      foes: ['kid', 'bat', 'chile', 'dog', 'rat'], obstacles: ['spikes', 'spark', 'crate', 'puddle'], foeBudget: 7, obstacleBudget: 5, sideFoes: 3,   // V58.2: + el niño
      // V58.7: el jefe de los pasillos es El Maestro Enojón (antes el Perro Guardián, un perro bravo).
      boss: { kind: 'maestro', name: 'EL MAESTRO ENOJÓN', hp: 6 }, music: 5
    },
    {
      id: 'centro_historico', label: 'CENTRO HISTÓRICO DE GUADALAJARA', file: 'assets/scenes/guadalajara_pro_v2/bg_centro_historico_pro_v2.webp', overlay: 'assets/scenes/guadalajara_pro_v2/architecture_centro_historico_pro_v2.png',
      map: CATEDRAL_MAP, art: 'painted', stairsPainted: true, skin: 'stone_rocks',
      tint: 0xffe0bd, wash: 0x7a4b32, shade: 0.07, theme: 'guadalajara', room: 'alcantarilla',
      foes: ['chile', 'dog', 'pigeon', 'bat'], obstacles: ['pot', 'spark', 'crate', 'puddle'], foeBudget: 8, obstacleBudget: 5, sideFoes: 3,
      boss: { kind: 'pigeon', name: 'PALOMA JEFA', hp: 4 }, music: 6
    },
    {
      id: 'portales', label: 'GUADALAJARA, JALISCO · LOS PORTALES', file: 'assets/scenes/guadalajara_pro_v2/bg_portales_pro_v2.webp', overlay: 'assets/scenes/guadalajara_pro_v2/architecture_portales_pro_v2.png',
      map: GDL_MAP, art: 'painted', skin: 'stone_moss', isNew: true,
      tint: 0xffffff, wash: 0x7a4b32, shade: 0.05, theme: 'guadalajara', room: 'alcantarilla',
      foes: ['kid', 'bat', 'pigeon', 'dog'], obstacles: ['pot', 'puddle', 'spark', 'crate'], foeBudget: 8, obstacleBudget: 5, sideFoes: 3,
      boss: { kind: 'kid', name: 'EL DUEÑO DEL PERRO · REVANCHA', hp: 5 }, music: 7
    },
    {
      id: 'zapopan', label: 'ZAPOPAN · PLAZA DE LAS AMÉRICAS', file: 'assets/scenes/generated/zapopan_basilica_noche.webp', map: BASILICA_MAP, skin: 'stone_slim',
      tint: 0xffdcbc, wash: 0x6e4a3e, shade: 0.07, theme: 'guadalajara', room: 'alcantarilla',
      foes: ['pigeon', 'bravo', 'dog', 'bat'], obstacles: ['spark', 'spikes', 'puddle', 'pot'], foeBudget: 9, obstacleBudget: 6, sideFoes: 4,
      boss: { kind: 'bravo', name: 'PERRO BRAVO DE ZAPOPAN', hp: 5 }, music: 8
    },
    {
      id: 'arcadas', label: 'TERMINAL DE GUADALAJARA · LAS ARCADAS', file: 'assets/scenes/generated/terminal_guadalajara_amanecer.webp', map: TERMINAL_MAP, skin: 'stone_long',
      tint: 0xffe2c0, wash: 0x74503a, shade: 0.07, theme: 'guadalajara', room: 'alcantarilla',
      foes: ['chile', 'dog', 'pigeon', 'bat'], obstacles: ['spark', 'spikes', 'pot', 'puddle'], foeBudget: 9, obstacleBudget: 6, sideFoes: 4,
      boss: { kind: 'rat', name: 'RATA DE LAS ARCADAS', hp: 5 }, music: 9
    },
    {
      id: 'metro', label: 'LÍNEA 3 · HORA PICO', file: 'assets/scenes/generated/metro_subterraneo_v116.webp', bg: 'metro', map: METRO_MAP, skin: 'scaffold', sideWidth: 140, isNew: true,
      tint: 0xffffff, wash: 0x10202c, shade: 0.04, theme: 'guadalajara', room: 'alcantarilla',
      // V64.2: los trenes son el peligro principal; menos enemigos y obstáculos al azar (los de la vía muerta van a mano).
      foes: ['rat', 'chile', 'kid', 'bat'], obstacles: ['spark', 'puddle', 'spikes', 'crate'], foeBudget: 8, obstacleBudget: 2, sideFoes: 5,
      boss: { kind: 'rat', name: 'RATA DEL TÚNEL', hp: 6 }, music: 10
    },
    {
      id: 'mercado_tapatio', label: 'MERCADO TAPATÍO', file: 'assets/scenes/generated/mercado_tapatio_amanecer.webp', map: MERCADO_MAP, skin: 'wood_table',
      tint: 0xffe2bd, wash: 0x905b36, shade: 0.05, theme: 'guadalajara', room: 'alcantarilla',
      foes: ['pigeon', 'dog', 'rat', 'kid'], obstacles: ['pot', 'puddle', 'crate', 'spark'], foeBudget: 9, obstacleBudget: 6, sideFoes: 4,
      boss: { kind: 'dog', name: 'PERRO DEL MERCADO', hp: 5 }, music: 11
    },
    {
      id: 'parque_metropolitano', label: 'PARQUE METROPOLITANO', file: 'assets/scenes/generated/parque_metropolitano_atardecer.webp', map: PARQUE_MAP, skin: 'stone_moss',
      tint: 0xffe3c4, wash: 0x5f5a3a, shade: 0.07, theme: 'guadalajara', room: 'alcantarilla',
      foes: ['kid', 'bat', 'pigeon', 'bravo', 'dog'], obstacles: ['spark', 'puddle', 'spikes', 'crate'], foeBudget: 10, obstacleBudget: 7, sideFoes: 5,
      boss: { kind: 'bravo', name: 'GUARDIÁN DEL PARQUE', hp: 6 }, music: 12
    },
    {
      id: 'tlaquepaque', label: 'TLAQUEPAQUE · CALLEJÓN DE LAS SOMBRILLAS', file: 'assets/scenes/generated/tlaquepaque_callejon.webp', bg: 'tlaquepaque', map: TLAQUE_MAP, skin: 'tiles_b', isNew: true,
      tint: 0xffffff, wash: 0x5b2f3a, shade: 0.04, theme: 'guadalajara', room: 'alcantarilla',
      foes: ['chile', 'dog', 'pigeon', 'bravo', 'kid'], obstacles: ['pot', 'crate', 'spark', 'puddle'], foeBudget: 10, obstacleBudget: 7, sideFoes: 5,
      boss: { kind: 'bat', name: 'MURCIÉLAGO DEL CALLEJÓN', hp: 4 }, music: 13
    },
    {
      // V72: estación rehecha a mano (prebuilt, como el Metro): presupuestos ya finales, sin ×1,7.
      id: 'anden_tren_ligero', label: 'ANDÉN DEL TREN LIGERO', file: 'assets/scenes/generated/anden_tren_ligero_guadalajara.webp', map: ANDEN_STATION_MAP, skin: 'scaffold', sideWidth: 140,
      tint: 0xffdcc0, wash: 0x654a52, shade: 0.07, theme: 'guadalajara', room: 'alcantarilla',
      foes: ['kid', 'bat', 'rat', 'dog', 'pigeon'], obstacles: ['spark', 'pot', 'puddle', 'crate'], foeBudget: 12, obstacleBudget: 3, sideFoes: 4,
      boss: { kind: 'pigeon', name: 'PALOMA DEL ANDÉN', hp: 6 }, music: 14
    },
    {
      id: 'barranca_verde', label: 'BARRANCA DE HUENTITÁN', file: 'assets/scenes/generated/barranca_bosque_lago_v116.webp', bg: 'barranca', map: BARRANCA_MAP, skin: 'stone_moss', isNew: true,
      tint: 0xe0efcf, wash: 0x244738, shade: 0.08, theme: 'guadalajara', room: 'alcantarilla',
      foes: ['pigeon', 'bravo', 'dog', 'bat'], obstacles: ['spark', 'spikes', 'puddle', 'crate'], foeBudget: 10, obstacleBudget: 7, sideFoes: 4,
      boss: { kind: 'bat', name: 'MURCIÉLAGO DE LA BARRANCA', hp: 4 }, music: 12
    },
    {
      id: 'plaza_jacarandas', label: 'PLAZA DE LAS JACARANDAS · FINAL', file: 'assets/scenes/generated/plaza_jacarandas_noche.webp', map: PLAZA_MAP, skin: 'stone_rocks',
      tint: 0xffe0c8, wash: 0x6e4450, shade: 0.07, theme: 'guadalajara', room: 'alcantarilla',
      foes: ['kid', 'bat', 'pigeon', 'bravo', 'chile'], obstacles: ['spark', 'spikes', 'pot', 'puddle', 'crate'], foeBudget: 11, obstacleBudget: 8, sideFoes: 5,
      boss: { kind: 'bravo', name: 'GUARDIÁN DE LAS JACARANDAS', hp: 7 }, final: true, music: 15
    }
  ];

  /* V58.8.27 · Reparto protagonista por tramo (modo misiones): cada lugar de Guadalajara tiene 2–3 enemigos propios
     —murciélagos y ratas en la colonia de noche, palomas y chiles en las azoteas, perros bravos en Zapopan y en el
     parque, ratas en el metro…—; repetir un tipo le da más peso. La Plaza de las Jacarandas (final) reúne a todos.
     `foes` se conserva como el reparto clásico (motor sin modo misiones). */
  // V70 · Parejas complementarias: el ciclo coloca tirador/volador junto a caminante (chile+perro, niño+murciélago,
  // paloma+bravo, rata+chile) sin subir foeBudget; world.js evita además volador+caminante+ tirador en la misma banda.
  const CAST = {'gdl_noche': ['rat', 'bat', 'bat'], 'azoteas': ['pigeon', 'chile', 'pigeon'], 'centro_historico': ['pigeon', 'dog', 'pigeon'], 'portales': ['kid', 'pigeon', 'kid'], 'zapopan': ['bravo', 'bat', 'bravo'], 'arcadas': ['rat', 'chile', 'rat'], 'metro': ['rat', 'bat', 'rat'], 'mercado_tapatio': ['kid', 'dog', 'rat'], 'parque_metropolitano': ['bravo', 'dog', 'bravo'], 'tlaquepaque': ['chile', 'pigeon', 'chile'], 'anden_tren_ligero': ['kid', 'bat', 'pigeon'], 'barranca_verde': ['bat', 'pigeon', 'bat']};
  LEVEL_SEQUENCE.forEach((d) => { if (CAST[d.id]) d.cast = CAST[d.id]; });

  /* storyIndex: posición canónica de cada tramo (0..16) para que capítulos, letreros y objetos sigan al nivel
     aunque una misión lo juegue en otra posición (world.js y game.js usan def.storyIndex, no el índice local). */
  LEVEL_SEQUENCE.forEach((d, i) => { d.storyIndex = i; });

  /* V58 · Cada nivel de las misiones 1 y 2 usa su versión al doble. El mapa original queda en `baseMap`.
     Con el cuádruple de área se reparten más enemigos y obstáculos (la colocación sigue siendo determinista). */
  LEVEL_SEQUENCE.forEach((d) => {
    const cfg = V58_CFG[d.id];
    if (!cfg) throw new Error('nivel sin configuración V58: ' + d.id);
    d.baseMap = d.map;
    const school = ['escuela', 'escuela_vecina', 'escuela_ruinas'].indexOf(d.id);
    if (school >= 0) {
      // V58.1: trazados sobre el arte de la Escuela Benito Juárez (ver SCHOOL_TRACE).
      d.map = SCHOOL_MAPS[school]; d.file = SCHOOL_DIR + SCHOOL_ART[school].pages[0];
      d.art = 'painted'; d.stairsPainted = true; d.sideWidth = 0;
      // Sin sectores laterales: sus enemigos pasan al recorrido del nivel (si no, la misión quedaría con menos).
      d.foeBudget += d.sideFoes; d.sideFoes = 0;
    } else if (d.map.prebuilt) {
      return;   // V64.2: trazado a mano a su tamaño final (Metro L3): ni doble ni reparto ×1,7; su def ya trae los suyos
    } else d.map = buildV58(d.map, cfg);
    d.foeBudget = Math.round(d.foeBudget * 1.7);
    d.obstacleBudget = Math.round(d.obstacleBudget * 1.6);
    d.sideFoes = Math.round(d.sideFoes * 1.4);
  });

  /* V69 · Presupuestos efectivos tras el reparto ×1,7/×1,6 (densidad medida por 1000 u):
     Tlaquepaque 20,3 foes/1000 u → foe 17→11 y obstáculos 11→7; Escuela vacía: ruinas 17→20, vecina 14→16. */
  const V69_BUDGETS = { tlaquepaque: { foeBudget: 11, obstacleBudget: 7 }, escuela_ruinas: { foeBudget: 20 }, escuela_vecina: { foeBudget: 16 } };
  LEVEL_SEQUENCE.forEach((d) => { if (V69_BUDGETS[d.id]) Object.assign(d, V69_BUDGETS[d.id]); });

  /* Niveles adicionales (misiones 3 y 4). storyIndex 17/18: su capítulo y letrero están en story.js. */
  /* V58.8.42 · El mundo marino: un tramo por lámina (isla, ciudad hundida, abismo), sin sectores laterales.
     Cada tramo toma del trazado completo lo que cae en su lámina y lo lleva a sus coordenadas. Inicio: el del trazado
     (la cima de la isla) o la repisa marcada `tramoStart`; salida: la marcada `tramoExit` o la más baja. El agua empieza
     en la orilla de la roca grande (lámina 2) y sigue sin fondo hasta el santuario: la isla no lleva agua.
     `art: 'painted'`: las repisas trazadas sobre el dibujo definen las colisiones y no se dibujan encima. */
  const marineSceneTrace = ({ id, page, startY, endY, finale = false }) => {
    const T0 = MARINE_TRACE, inP = (y) => y >= startY && y < endY, dy = (y) => y - startY, PH = MARINE_ART.pageH;
    const rows = T0.surfaces.filter((q) => inP(q[2])).map((q) => [q[0], q[1], dy(q[2]), Object.assign({}, q[3] || {})]);
    const start = rows.find((r) => r[3].start) || rows.find((r) => r[3].tramoStart) || rows[0];
    const exit = rows.find((r) => r[3].tramoExit) || rows.reduce((a, r) => (r[2] > a[2] ? r : a), rows[0]);
    for (const r of rows) {
      delete r[3].tramoStart; delete r[3].tramoExit; delete r[3].exit;
      if (r !== start) { delete r[3].start; delete r[3].startX; }
    }
    start[3].start = true;
    if (start[3].startX === undefined) start[3].startX = Math.round((start[0] + start[1]) / 2);
    const SA = MARINE_SANCTUARY;
    if (finale) rows.push([SA.floor[0], SA.floor[1], PH + SA.arena.bottom, { exit: true, noGems: true }]);   // piso de la arena
    else exit[3].exit = true;
    const lines = (list) => (list || []).filter((q) => inP(q[2])).map((q) => [q[0], q[1], dy(q[2])]);
    const boxes = (list) => (list || []).filter((q) => inP(q[2])).map((q) => [q[0], q[1], dy(q[2]), dy(q[3])]);
    const seaY = T0.sea.y, wet = seaY < endY, H = PH * (finale ? 2 : 1);
    const T = {
      surfaces: rows,
      stairs: lines(T0.stairs),
      planks: lines(T0.planks),
      blocks: boxes(T0.blocks),
      breaches: boxes(T0.breaches),
      ropes: (T0.ropes || []).filter((r) => inP(r.y)).map((r) => Object.assign({}, r, { y: dy(r.y) }, r.base !== undefined ? { base: dy(r.base) } : {})),
      movers: (T0.movers || []).filter((m) => inP(m.y)).map((m) => Object.assign({}, m, { y: dy(m.y) })),
      // Una tirolesa pertenece al tramo donde empieza (la de la repisa baja termina en la roca grande, ya en la lámina 2).
      zips: (T0.zips || []).filter((z) => inP(z.y1)).map((z) => Object.assign({}, z, { y1: dy(z.y1), y2: dy(z.y2) })),
      swimLanes: (T0.swimLanes || []).filter((q) => inP(q[0])).map((q) => [dy(q[0]), q[1], q[2]]),
      seaTrails: (T0.seaTrails || []).map(([pts, n]) => [pts.filter((p) => inP(p[1])).map((p) => [p[0], dy(p[1])]), n]).filter(([pts]) => pts.length >= 2),
      exitX: finale ? Math.round((SA.floor[0] + SA.floor[1]) / 2) : Math.round((exit[0] + exit[1]) / 2)
    };
    if (wet) T.sea = finale ? { y: Math.max(-60, dy(seaY)), toStreet: true } : { y: Math.max(-60, dy(seaY)), y2: PH };
    const A = {
      dir: MARINE_ART.dir, width: MARINE_ART.width, height: H, pageH: PH, px: MARINE_ART.px,
      pages: finale ? [page, SA.page] : [page],
      // Plancton y burbujas: franja de agua clara bajo la superficie (fracciones del alto del tramo). La isla no lleva y
      // lo hondo tampoco: cubrir todo el mar costaba 7–16 ms por cuadro en un teléfono sin aceleración.
      fxZone: !wet ? null : finale ? [0, 0.16] : [Math.max(0, dy(seaY)) / H, Math.max(0, dy(seaY)) / H + 0.26],
      joinNext: !finale,                              // la lámina sigue sin corte en la del tramo siguiente
      seams: finale ? [{ page: 1, color: '#081f4f' }] : null   // el arrecife del abismo se hunde en la oscuridad del santuario
    };
    const map = buildPaintedMap(id, T, A);
    if (finale) {
      const a = SA.arena;
      map.poseidonArena = { x1: a.x1 * MARINE_PX, x2: a.x2 * MARINE_PX, top: (PH + a.top) * MARINE_PX, bottom: (PH + a.bottom) * MARINE_PX, entryY: (PH + a.entryY) * MARINE_PX };
    }
    return map;
  };
  const SUBMARINO_ISLA_MAP = marineSceneTrace({ id: 'submarino_isla', page: MARINE_ART.pages[0], startY: 0, endY: 976 });
  const SUBMARINO_BOSQUE_MAP = marineSceneTrace({ id: 'submarino_bosque', page: MARINE_ART.pages[1], startY: 976, endY: 1952 });
  const SUBMARINO_FOSA_MAP = marineSceneTrace({ id: 'submarino_fosa', page: MARINE_ART.pages[2], startY: 1952, endY: 2928, finale: true });

  const SUBMARINO_LEVEL_ISLA = {
    id: 'submarino_isla', seamlessPainted: true, label: 'LA ISLA', file: MARINE_ART.dir + MARINE_ART.pages[0], map: SUBMARINO_ISLA_MAP, skin: 'stone_moss', isNew: true,
    art: 'painted', stairsPainted: true,
    tint: 0x9fd8e6, wash: 0x0a2e48, shade: 0.12, theme: 'submarino', room: 'alcantarilla', storyIndex: 17, sideWidth: 0,
    // V58.8.42: la isla se camina (no hay agua): cangrejos y el niño de las piedras en las repisas secas.
    foes: ['crab', 'kid', 'crab', 'kid'], obstacles: ['spark', 'crate'], foeBudget: 5, obstacleBudget: 2, sideFoes: 0,
    music: 12, secret: 'santuario'
  };
  const SUBMARINO_LEVEL_BOSQUE = {
    id: 'submarino_bosque', seamlessPainted: true, label: 'LA CIUDAD HUNDIDA', file: MARINE_ART.dir + MARINE_ART.pages[1], map: SUBMARINO_BOSQUE_MAP, skin: 'stone_moss', isNew: true,
    art: 'painted', stairsPainted: true,
    tint: 0x90d7db, wash: 0x083448, shade: 0.12, theme: 'submarino', room: 'alcantarilla', storyIndex: 22, sideWidth: 0,
    foes: ['piranha', 'kid', 'pulpo', 'shark', 'crab', 'piranha'], obstacles: ['spark', 'crate'], foeBudget: 16, obstacleBudget: 3, sideFoes: 0,
    music: 12
  };
  const SUBMARINO_LEVEL_FOSA = {
    id: 'submarino_fosa', seamlessPainted: true, label: 'EL ABISMO', file: MARINE_ART.dir + MARINE_ART.pages[2], map: SUBMARINO_FOSA_MAP, skin: 'stone_moss', isNew: true,
    art: 'painted', stairsPainted: true,
    tint: 0x78bfd0, wash: 0x071d34, shade: 0.16, theme: 'submarino', room: 'alcantarilla', storyIndex: 23, sideWidth: 0,
    foes: ['pulpo', 'shark', 'piranha', 'kid', 'pulpo'], obstacles: ['spark', 'crate'], foeBudget: 12, obstacleBudget: 3, sideFoes: 0,
    boss: { kind: 'poseidon', name: 'POSEIDÓN, REY DEL MAR', hp: 8 }, music: 12
  };
  const SUBMARINO_LEVEL = SUBMARINO_LEVEL_ISLA;
  const ESPACIAL_LEVEL = {
    id: 'espacial', label: 'LUNA HUECA', file: 'assets/parallax/espacial/depth_v5/background/page_01.webp', map: ESPACIAL_MAP, skin: 'scaffold', isNew: true,
    art: 'painted', stairsPainted: true,
    tint: 0xc3c9ee, wash: 0x0b0a28, shade: 0.08, theme: 'espacial', room: 'alcantarilla', storyIndex: 18, sideWidth: 0, gravity: 0.72,
    // Drones de disparo anunciado y robots que embisten.
    // V58.1: el niño gordito de las piedras, con traje de astronauta (atlas aportado).
    foes: ['drone', 'robot', 'kid', 'drone', 'robot'], obstacles: ['spark', 'crate'], foeBudget: 22, obstacleBudget: 10, sideFoes: 0,
    boss: { kind: 'drone', skin: 'emperador_marciano', size: [62, 72], name: 'EMPERADOR MARCIANO', hp: 8 }, final: true, music: 15, secret: 'estacion'
  };

  /* V58.7 · Zonas secretas (paquete «niveles secretos»): una ilustración panorámica por zona, con el recorrido
     trazado sobre el dibujo en px del arte (×scale = unidades). Se entra por una grieta escondida del nivel (BAJAR) y
     se sale por la puerta del otro extremo, que regresa junto a la grieta. Sus enemigos son los del paquete
     «enemigos secretos» y cada una tiene un jefe. `entry`: punto del mundo junto al que va la grieta (se busca la
     cornisa seca más cercana). */
  const SECRET_ROOMS = {
    santuario: {
      id: 'santuario', label: 'SANTUARIO PERDIDO DE POSEIDÓN', art: 'marino_oculto', artW: 2172, artH: 724, scale: 0.72,
      entry: { x: -760, y: 861 },
      // Todo el santuario está bajo el agua: la superficie corre pegada al techo de la cueva y se nada hasta las losas.
      water: { y: 62, floor: 572 },
      // Losas a flor de agua en las dos orillas: a la izquierda se llega, a la derecha está la salida (se sube de un salto).
      ledges: [{ x1: 0, x2: 190, arrive: 70 }, { x1: 1982, x2: 2172, exit: 2080 }],
      foes: [
        { kind: 'pulpito', x1: 300, x2: 900, y: 250 }, { kind: 'pulpito', x1: 700, x2: 1300, y: 470, extra: true },
        { kind: 'buzito', x1: 150, x2: 700, y: 400 }, { kind: 'buzito', x1: 1300, x2: 1900, y: 200, extra: true },
        // V58.8.28 · Enemigos secretos extra: piraña furiosa (conducta de piraña) y medusa eléctrica (dispara como el pulpo).
        { kind: 'piranha', skin: 'pirana_furiosa', hpBonus: 1, x1: 1350, x2: 1900, y: 330 },
        { kind: 'piranha', skin: 'pirana_furiosa', hpBonus: 1, x1: 300, x2: 800, y: 130, extra: true },
        { kind: 'pulpo', skin: 'medusa_electrica', x1: 900, x2: 1400, y: 170 },
        { kind: 'pulpo', skin: 'medusa_electrica', x1: 1500, x2: 2000, y: 480, extra: true }
      ],
      boss: { kind: 'pulpo_abismo', name: 'PULPO REY DEL ABISMO', hp: 8, x1: 1080, x2: 2060, y: 390 },
      gems: [[260, 185], [330, 220], [400, 290], [235, 420], [330, 430], [600, 515], [700, 515], [800, 515], [1000, 300],
        [1110, 300], [1450, 230], [1700, 420], [1810, 420], [1920, 300]],
      heart: [1840, 520]
    },
    estacion: {
      id: 'estacion', label: 'ESTACIÓN ORBITAL ABANDONADA', art: 'espacial_oculto', artW: 1774, artH: 887, scale: 0.8,
      entry: { x: 750, y: 2592 },
      floor: 752,
      // Rocas sólidas en las orillas (se pisan) y, flotando, asteroides y la estación (se atraviesan desde abajo).
      blocks: [{ x1: 0, x2: 135, y: 588 }, { x1: 1610, x2: 1774, y: 625 }],
      ledges: [
        { x1: 25, x2: 128, y: 228 }, { x1: 152, x2: 200, y: 338 }, { x1: 550, x2: 685, y: 240 }, { x1: 650, x2: 688, y: 386 },
        { x1: 372, x2: 415, y: 562 }, { x1: 1192, x2: 1262, y: 598 }, { x1: 1313, x2: 1378, y: 541 }, { x1: 1448, x2: 1480, y: 648 },
        { x1: 1664, x2: 1716, y: 544 }, { x1: 1160, x2: 1312, y: 362, floor: true }, { x1: 1310, x2: 1560, y: 245, floor: true },
        { x1: 1450, x2: 1774, y: 100, floor: true }
      ],
      arrive: [70, 588], exit: [1540, 752],
      foes: [
        { kind: 'marciano', plat: 'floor', x1: 380, x2: 1000 }, { kind: 'marciano', plat: [1160, 362], extra: true },
        { kind: 'astronino', plat: 'floor', x1: 160, x2: 700 }, { kind: 'astronino', plat: [1310, 245], extra: true },
        // V58.8.28 · Enemigos secretos extra: robot centinela (patrulla y dispara como el dron) y murciélago alienígena
        // (cuelga del techo de la estación y se lanza como el murciélago).
        { kind: 'drone', skin: 'robot_centinela', hpBonus: 1, fly: true, x1: 300, x2: 900, y: 430 },
        { kind: 'drone', skin: 'robot_centinela', hpBonus: 1, fly: true, x1: 1250, x2: 1650, y: 430, extra: true },
        { kind: 'bat', skin: 'murcielago_alienigena', hpBonus: 1, fly: true, x1: 520, x2: 520, y: 110 },
        { kind: 'bat', skin: 'murcielago_alienigena', hpBonus: 1, fly: true, x1: 1380, x2: 1380, y: 150, extra: true }
      ],
      boss: { kind: 'marciano', name: 'MARCIANO COMANDANTE', hp: 6, plat: [1450, 100] },
      gems: [[250, 700], [420, 700], [600, 700], [394, 520], [669, 345], [590, 200], [640, 200], [176, 300], [76, 190],
        [1227, 555], [1345, 500], [1236, 320], [1420, 205], [1690, 505], [1560, 60]],
      heart: [1700, 60]
    },
    aula_escolar: {
      id: 'aula_escolar', label: 'AULA SECRETA DEL ARCHIVO', art: 'aula_escolar_oculta', artW: 1520, artH: 855, scale: 0.5,
      entry: { x: -400, y: 384 }, floor: 787,
      ledges: [{ x1: 0, x2: 1520, y: 787, floor: true }],
      arrive: [90, 745], exit: [1430, 787],
      foes: [{ kind: 'kid', plat: 'floor', x1: 650, x2: 930 }, { kind: 'kid', plat: 'floor', x1: 1050, x2: 1330, extra: true }],
      gems: [[300, 761], [540, 761], [760, 761], [980, 761], [1180, 761], [1300, 761]],
      heart: [1200, 745]   // V69: el aula pobre (4 gemas, 1 niño) pasa a 6 gemas, 2 niños y corazón
    }
  };

  /* Misiones: separan el juego por mundos. Las 1 y 2 reúnen los 17 niveles existentes por su tema (sin cambiar su
     diseño); las 3–5 son mundos adicionales. buildWorld({ levels }) arma el mundo de cada misión. */

  /* V71 · Declaración de background de CADA tramo: kind, capas, paralaje, panel/arena cuando el arte es
     trazado (artPainted), cobertura total y respaldo procedural (nunca color plano silencioso).
     tests/backgrounds.test.js enumera los 24 tramos + especiales y falla si algo queda sin fondo,
     si un src no existe en disco, si un tramo de Guadalajara no declara zona/hito o si un artPainted
     no declara panel+arena. El dibujo vive en render.js / guadalajara_scene.js; aquí solo se declara. */
  const BG = (kind, layers, extra) => Object.freeze(Object.assign(
    { kind, layers: Object.freeze(layers.slice()), parallax: 0.14, coverage: 'full', fallback: 'procedural-cache' }, extra || {}));
  const GDL_BG = (zone, landmark, file, extra) => BG('gdl-image', ['cielo-zona', 'imagen-propia', 'suelo-zona', 'velo-contraste'],
    Object.assign({ zone, landmark, src: file, parallax: 0.12 }, extra || {}));
  const BACKGROUNDS = Object.freeze({
    escuela: BG('painted-sheet', ['lamina', 'ambiente-escuela', 'suelo-calle'], { panel: 'lamina-completa', arena: 'cancha-con-suelo', src: 'assets/scenes/school_pro/01_aulas_superiores.webp' }),
    escuela_vecina: BG('painted-sheet', ['lamina', 'ambiente-escuela', 'suelo-calle'], { panel: 'lamina-completa', arena: 'cancha-con-suelo', src: 'assets/scenes/school_pro/02_patio_escolar.webp' }),
    escuela_ruinas: BG('painted-sheet', ['lamina', 'ambiente-escuela', 'suelo-calle'], { panel: 'lamina-completa', arena: 'calle-con-suelo', src: 'assets/scenes/school_pro/03_conserjeria_entrada.webp' }),
    guadalajara: GDL_BG('guadalajara', 'arcos', 'assets/scenes/guadalajara_pro_v2/bg_guadalajara_pro_v2.webp', { panel: 'panel-pintado', arena: 'imagen-propia+suelo' }),
    gdl_noche: GDL_BG('gdl_noche', 'colonias', 'assets/scenes/generated/guadalajara_colonia_noche.webp', { night: true }),
    azoteas: GDL_BG('azoteas', 'azoteas', 'assets/scenes/generated/azoteas_colonia.webp'),
    centro_historico: GDL_BG('centro_historico', 'catedral', 'assets/scenes/guadalajara_pro_v2/bg_centro_historico_pro_v2.webp', { panel: 'panel-pintado', arena: 'imagen-propia+suelo' }),
    portales: GDL_BG('portales', 'portales', 'assets/scenes/guadalajara_pro_v2/bg_portales_pro_v2.webp', { panel: 'panel-pintado', arena: 'imagen-propia+suelo' }),
    zapopan: GDL_BG('zapopan', 'basilica', 'assets/scenes/generated/zapopan_basilica_noche.webp', { night: true }),
    arcadas: GDL_BG('arcadas', 'terminal', 'assets/scenes/generated/terminal_guadalajara_amanecer.webp'),
    metro: GDL_BG('metro', 'tunel-linea-3', 'assets/scenes/generated/metro_subterraneo_v116.webp', { night: true }),
    mercado_tapatio: GDL_BG('mercado_tapatio', 'mercado', 'assets/scenes/generated/mercado_tapatio_amanecer.webp'),
    parque_metropolitano: GDL_BG('parque_metropolitano', 'parque', 'assets/scenes/generated/parque_metropolitano_atardecer.webp'),
    tlaquepaque: GDL_BG('tlaquepaque', 'tlaque', 'assets/scenes/generated/tlaquepaque_callejon.webp'),
    anden_tren_ligero: GDL_BG('anden_tren_ligero', 'tren', 'assets/scenes/generated/anden_tren_ligero_guadalajara.webp'),
    barranca_verde: GDL_BG('barranca_verde', 'barranca', 'assets/scenes/generated/barranca_bosque_lago_v116.webp'),
    plaza_jacarandas: GDL_BG('plaza_jacarandas', 'plaza', 'assets/scenes/generated/plaza_jacarandas_noche.webp', { night: true }),
    submarino_isla: BG('painted-sheet', ['lamina', 'plancton'], { panel: 'lamina-completa', arena: 'roca-con-suelo', src: 'assets/parallax/marino/abyss_v7/01_marino_base_isla.webp' }),
    submarino_bosque: BG('painted-sheet', ['lamina', 'plancton', 'burbujas'], { panel: 'lamina-completa', arena: 'ruinas-con-suelo', src: 'assets/parallax/marino/abyss_v7/02_marino_base_ciudad.webp' }),
    submarino_fosa: BG('painted-sheet', ['lamina', 'plancton', 'santuario'], { panel: 'lamina-completa', arena: 'santuario-con-suelo', src: 'assets/parallax/marino/abyss_v7/03_marino_base_abismo.webp' }),
    espacial: BG('painted-sheet', ['lamina', 'estrellas', 'polvo-cristales', 'suelo-lunar'], { panel: 'lamina-completa', arena: 'ciudad-lunar-con-suelo', src: 'assets/parallax/espacial/depth_v5/background/page_01.webp' }),
    parafalls_1: BG('painted-sheet', ['lamina', 'atmosfera', 'vegetacion', 'niebla-suelo'], { panel: 'lamina-completa', arena: 'poza-con-niebla', src: 'assets/scenes/waterfalls/parafalls_v2/scene_01.webp' }),
    parafalls_2: BG('painted-sheet', ['lamina', 'atmosfera', 'vegetacion', 'niebla-suelo'], { panel: 'lamina-completa', arena: 'poza-con-niebla', src: 'assets/scenes/waterfalls/parafalls_v2/scene_02.webp' }),
    parafalls_3: BG('painted-sheet', ['lamina', 'atmosfera', 'vegetacion', 'niebla-suelo'], { panel: 'lamina-completa', arena: 'portal-con-niebla', src: 'assets/scenes/waterfalls/parafalls_v2/scene_03.webp' })
  });
  // El metro suma su túnel procedural sobre la imagen (luces, azulejo, andén): nunca mitad negra.
  const METRO_BG = BG('gdl-image', ['tunel', 'imagen-propia', 'luces-techo', 'anden-suelo'],
    { zone: 'metro', landmark: 'tunel-linea-3', src: 'assets/scenes/generated/metro_subterraneo_v116.webp', night: true, parallax: 0.12 });
  const ALL_LEVEL_DEFS = [...LEVEL_SEQUENCE, SUBMARINO_LEVEL_ISLA, SUBMARINO_LEVEL_BOSQUE, SUBMARINO_LEVEL_FOSA, ESPACIAL_LEVEL, ...WATERFALL_LEVELS];
  for (const d of ALL_LEVEL_DEFS) d.background = d.id === 'metro' ? METRO_BG : BACKGROUNDS[d.id];
  // Cuartos y secretos: fondo completo declarado (variación por mundo en render.js).
  const ROOM_BACKGROUNDS = Object.freeze({
    sotano: BG('room-image', ['cuarto-escuela', 'muebles', 'luz'], { src: 'assets/scenes/school_pro/room_archivo.webp' }),
    alcantarilla: BG('room-procedural', ['ladrillo-variado', 'tuneles', 'agua-suelo', 'luz-rejilla'], { variants: 'por-tramo' }),
    gruta: BG('room-image', ['gruta-cascada', 'roca', 'poza-suelo', 'niebla'], { src: 'assets/cinematica/llegadas/gruta_cascada.webp', variants: 'por-tramo' })
  });

  /* V76 · Identidad estructural de CADA cuarto escondido (23) y zona secreta (3), por sceneId
     (las secretas por su id; las especiales Huentitán/Metro L3 heredan barranca_verde/metro).
     Antes: 14 «ALCANTARILLA» idénticas, alcantarilla seca bajo el mar y en la Luna, y el sprite
     de alcantarilla fantasma sobre la gruta. Aquí se declara label/kind/layers/prop/floor/
     support/door únicos por cuarto; render.js dibuja esa estructura (cacheada por identidad),
     ui.js/game.js leen el label para HUD y aviso. Sin tocar geometría, recompensas ni ids.
     La fosa (submarino_fosa) NO tiene cuarto a propósito: añadirlo cambiaría la economía y el
     final; queda declarado en ROOM_SIN_CUARTO y la prueba V76 lo fija. */
  const RI = (label, kind, layers, prop, floor, support, door, accent, wall, deep, sign, plat) => Object.freeze({
    label, kind, layers: Object.freeze(layers.slice()), prop, floor, support, door, accent, wall, deep, sign, plat });
  const ROOM_IDENTITIES = Object.freeze({
    escuela: RI('ARCHIVO ESCOLAR', 'archivo-escolar', ['lamina-archivo', 'estanteria-madera', 'luz-ventana', 'piso-madera'],
      'estanteria-archivo', 'madera-archivo', 'mueble-madera', 'trampilla-madera', '#f0d8a0', '#5a5148', '#332e28', null, 'madera'),
    escuela_vecina: RI('LABORATORIO', 'laboratorio-escolar', ['lamina-laboratorio', 'mesas-laboratorio', 'luz-ventana-doble', 'piso-azulejo-lab'],
      'frascos-laboratorio', 'azulejo-laboratorio', 'mueble-metal', 'trampilla-metal', '#9ce9b0', '#3d5a5c', '#24383a', null, 'metal'),
    escuela_ruinas: RI('ALMACÉN', 'almacen-conserjeria', ['lamina-almacen', 'casilleros', 'luz-ventana', 'piso-concreto-almacen'],
      'casilleros-conserjeria', 'concreto-almacen', 'casillero-metal', 'trampilla-conserjeria', '#ffd98a', '#5c4a3e', '#382c24', null, 'concreto'),
    guadalajara: RI('CANTERA DE LOS ARCOS', 'cantera-arcos', ['bloques-cantera', 'arcos-grandes-cantera', 'boveda-cantera', 'piso-losas-cantera'],
      'arcos-cantera', 'losas-cantera', 'pilar-cantera', 'puerta-bodega-madera', '#ffd98a', '#6e5a44', '#42362a', 'LOS ARCOS', 'cantera'),
    gdl_noche: RI('SÓTANO DE LA COLONIA', 'sotano-colonia', ['block-colonia', 'cables-foco', 'tinacos-fondo', 'piso-concreto-colonia'],
      'tinacos-cables', 'concreto-colonia', 'poste-madera', 'trampilla-metal-colonia', '#ffb86c', '#4a4258', '#2c2838', 'COLONIAS', 'concreto'),
    azoteas: RI('CUARTO DE AZOTEA', 'cuarto-azotea', ['block-azotea', 'tejas-techo', 'tinaco-tendedero', 'piso-losa-azotea'],
      'tinaco-tendedero', 'losa-azotea', 'poste-metal-azotea', 'puerta-caseta', '#8ac8ff', '#54606e', '#333c46', 'AZOTEA', 'concreto'),
    centro_historico: RI('CRIPTA DE CANTERA', 'cripta-catedral', ['cantera-cripta', 'columnas-cripta', 'vitral-tenue', 'piso-cantera-cripta'],
      'vitral-columnas', 'cantera-cripta', 'columna-cripta', 'puerta-cantera', '#c9a0ff', '#5c5266', '#383040', 'CENTRO HISTÓRICO', 'cantera'),
    portales: RI('BODEGA DE LOS PORTALES', 'bodega-portales', ['arcos-bajos-portales', 'cajas-comercio', 'vigas-bodega', 'piso-cantera-bodega'],
      'cajas-comercio', 'cantera-bodega', 'estanteria-madera', 'cortina-bodega', '#ffb86c', '#66503c', '#403226', 'LOS PORTALES', 'madera'),
    zapopan: RI('CRIPTA DE LA BASÍLICA', 'cripta-basilica', ['piedra-basilica', 'nichos-velas', 'boveda-basilica', 'piso-piedra-basilica'],
      'velas-cripta', 'piedra-basilica', 'columna-velas', 'puerta-cripta', '#ffd98a', '#564a66', '#342c42', 'BASÍLICA DE ZAPOPAN', 'cantera'),
    arcadas: RI('BODEGA DE LA TERMINAL', 'bodega-terminal', ['panel-terminal', 'maletas-terminal', 'letrero-terminal', 'piso-concreto-terminal'],
      'maletas-terminal', 'concreto-terminal', 'estanteria-metal', 'cortina-terminal', '#8ac8ff', '#4c5a66', '#2e3840', 'TERMINAL · ARCADAS', 'metal'),
    metro: RI('CUARTO DE SERVICIO L3', 'servicio-metro-l3', ['azulejo-metro', 'tunel-servicio', 'cables-servicio', 'piso-azulejo-servicio'],
      'azulejo-linea3', 'azulejo-servicio', 'truss-metal', 'puerta-servicio-metal', '#4be6ff', '#33565e', '#1e363c', 'LÍNEA 3 · SERVICIO', 'azulejo'),
    mercado_tapatio: RI('BODEGA DEL MERCADO', 'bodega-mercado', ['block-mercado', 'toldos-bodega', 'cajas-puestos', 'piso-concreto-mercado'],
      'puestos-cajas', 'concreto-mercado', 'estanteria-mercado', 'cortina-mercado', '#ffb86c', '#6a4c38', '#423026', 'MERCADO TAPATÍO', 'madera'),
    parque_metropolitano: RI('GRUTA DEL PARQUE', 'gruta-parque', ['tierra-parque', 'raices-parque', 'boca-gruta-parque', 'piso-tierra-parque'],
      'raices-lago', 'tierra-parque', 'tronco-raiz', 'boca-gruta-parque', '#a9f8b9', '#44583a', '#2a3824', null, 'tierra'),
    tlaquepaque: RI('TALLER DE TLAQUEPAQUE', 'taller-artesano', ['adobe-taller', 'papel-picado-taller', 'ceramica-taller', 'piso-barro-taller'],
      'ceramica-papel', 'barro-taller', 'banco-madera', 'puerta-taller', '#ff9ecb', '#6e4a52', '#442e34', 'TLAQUEPAQUE', 'barro'),
    anden_tren_ligero: RI('CUARTO TÉCNICO DEL ANDÉN', 'tecnico-tren-ligero', ['azulejo-anden', 'cables-anden', 'senal-anden', 'piso-azulejo-anden'],
      'cables-senal', 'azulejo-anden', 'truss-anden', 'puerta-tecnica', '#8ac8ff', '#3e4c5e', '#26303c', 'TREN LIGERO · ANDÉN', 'azulejo'),
    barranca_verde: RI('CUEVA DE LA BARRANCA', 'cueva-barranca', ['roca-barranca', 'estratos-barranca', 'cauce-barranca', 'piso-roca-cauce'],
      'roca-cauce', 'roca-cauce', 'columna-roca', 'boca-cueva', '#7ee8a2', '#3e5a44', '#24382a', null, 'roca'),
    plaza_jacarandas: RI('SÓTANO DE LAS JACARANDAS', 'sotano-jacarandas', ['piedra-jacaranda', 'raices-jacaranda', 'petalos-jacaranda', 'piso-tierra-jacaranda'],
      'raices-petalos', 'tierra-jacaranda', 'raiz-jacaranda', 'trampilla-jardin', '#c9a0ff', '#4e4466', '#302a42', 'PLAZA JACARANDAS', 'tierra'),
    submarino_isla: RI('GRUTA MARINA DE LA ISLA', 'gruta-marina-isla', ['roca-marina-isla', 'coral-isla', 'luz-superficie', 'piso-arena-marina'],
      'coral-isla', 'arena-marina', 'roca-coral', 'grieta-roca-marina', '#75eee7', '#2a5a66', '#173a44', null, 'roca'),
    submarino_bosque: RI('CÁMARA MARINA DEL BOSQUE', 'camara-marina-bosque', ['roca-bosque-marino', 'coral-bosque', 'algas-bosque', 'piso-arena-bosque'],
      'coral-bosque', 'arena-bosque', 'roca-bosque-marino', 'grieta-bosque-marino', '#5ee8c8', '#24505e', '#14323e', null, 'roca'),
    espacial: RI('CÁMARA DE LA NAVE', 'camara-nave', ['paneles-nave', 'ventana-estrellas', 'cristales-nave', 'piso-rejilla-nave'],
      'ventana-estrellas', 'rejilla-nave', 'truss-nave', 'escotilla-nave', '#c6b7ff', '#3c4066', '#232640', 'CÁMARA DE LA NAVE', 'metal'),
    parafalls_1: RI('GRUTA DEL DESCENSO', 'gruta-descenso', ['imagen-cascada-descenso', 'roca-descenso', 'poza-descenso', 'niebla-descenso'],
      'poza-descenso', 'poza-descenso', 'roca-descenso', 'boca-gruta-descenso', '#9ff8ff', '#2a5a5e', '#173a3e', null, 'roca'),
    parafalls_2: RI('GRUTA DE LAS CASCADAS', 'gruta-cascadas-medias', ['imagen-cascadas-medias', 'roca-cascada', 'poza-media', 'niebla-media'],
      'poza-cascadas', 'poza-media', 'roca-cascada', 'boca-gruta-cascada', '#7ee8ff', '#2a5466', '#173644', null, 'roca'),
    parafalls_3: RI('GRUTA DEL PORTAL', 'gruta-portal', ['imagen-cascada-portal', 'roca-portal', 'poza-portal', 'resplandor-portal'],
      'poza-portal', 'poza-portal', 'roca-portal', 'boca-gruta-portal', '#c6b7ff', '#3a4a66', '#222e42', null, 'roca'),
    aula_escolar: RI('AULA SECRETA DEL ARCHIVO', 'aula-secreta', ['lamina-aula', 'pizarron-aula', 'luz-ventana-aula', 'piso-aula'],
      'pizarron-sofia', 'piso-aula', 'mueble-aula', 'grieta-escolar', '#f0d8a0', '#6a7268', '#40463e', null, 'madera'),
    santuario: RI('SANTUARIO PERDIDO DE POSEIDÓN', 'santuario-poseidon', ['lamina-santuario', 'templo-sumergido', 'luz-entrada-santuario', 'losas-santuario'],
      'templo-sumergido', 'losas-santuario', 'columna-santuario', 'grieta-marina-secreta', '#75eee7', '#1e5a74', '#0e3648', null, 'roca'),
    estacion: RI('ESTACIÓN ORBITAL ABANDONADA', 'estacion-orbital', ['lamina-estacion', 'repisas-asteroide', 'filo-repisas', 'suelo-lunar-estacion'],
      'repisas-asteroide', 'suelo-lunar-estacion', 'filo-repisa', 'escotilla-orbital-secreta', '#9ef7ff', '#343a66', '#1c2042', null, 'metal')
  });
  const ROOM_SIN_CUARTO = Object.freeze(['submarino_fosa']);

  const byTheme = (t) => LEVEL_SEQUENCE.filter((d) => d.theme === t);
  const MISSIONS = [
    { id: 'escuela', label: 'MISIÓN 1 · LA ESCUELA', theme: 'escuela', levels: byTheme('escuela') },
    { id: 'guadalajara', label: 'MISIÓN 2 · GUADALAJARA', theme: 'guadalajara', levels: byTheme('guadalajara') },
    { id: 'submarino', label: 'MISIÓN 3 · EL SUBMARINO', theme: 'submarino', levels: [SUBMARINO_LEVEL_ISLA, SUBMARINO_LEVEL_BOSQUE, SUBMARINO_LEVEL_FOSA] },
    { id: 'espacial', label: 'MISIÓN 4 · EL ESPACIO', theme: 'espacial', levels: [ESPACIAL_LEVEL] },
    { id: 'parafalls', label: 'MISIÓN 5 · CASCADAS DEL CIELO', theme: 'cascadas', levels: WATERFALL_LEVELS }
  ];

  const byId = (id) => LEVEL_SEQUENCE.find((d) => d.id === id);
  const SPECIAL_MISSIONS = {
    huentitan: {
      id: 'huentitan', label: 'MISIÓN ESPECIAL · BARRANCA DE HUENTITÁN', theme: 'guadalajara', special: true,
      levels: [Object.assign({}, byId('barranca_verde'), { background: GDL_BG('huentitan', 'barranca', 'assets/scenes/generated/barranca_bosque_lago_v116.webp'), label: 'BARRANCA DE HUENTITÁN · DESCENSO', storyIndex: -1, foeBudget: byId('barranca_verde').foeBudget + 4, cast: ['bat', 'bat', 'pigeon', 'bat'] })]   // V69: +4 murciélagos, misma geometría
    },
    metro_l3: {
      id: 'metro_l3', label: 'MISIÓN ESPECIAL · METRO LÍNEA 3', theme: 'guadalajara', special: true,
      levels: [Object.assign({}, byId('metro'), { background: METRO_BG, label: 'LÍNEA 3 · HORA PICO', storyIndex: -1, metroGreenDelta: -0.4 })]   // V69: verde −0,4 s en la especial
    },
    puente_grande: {
      id: 'puente_grande', label: 'MISIÓN ESPECIAL · PUENTE GRANDE: SOBREVIVE', theme: 'puente_grande', special: true, survive: true,
      levels: [{ id: 'puente_grande_sobrevive', label: 'PUENTE GRANDE · SOBREVIVE', isNew: true, storyIndex: -1,
        background: BG('puente-muro', ['cielo-anochecer', 'skyline-far', 'muro-puerta', 'banqueta', 'asfalto', 'props-coches'], { src: 'assets/puente_grande/backgrounds/atlas_parallax_calle.webp', parallax: 0.55 }) }]
    }
  };

  NS.LEVELS = { SCHOOL_MAP, GDL_MAP, SCHOOL_M, GDL_M, CENTRO_MAP, ZAPOPAN_MAP, SOFEVI_MAP, AZOTEAS_MAP, METRO_MAP, TLAQUE_MAP,
    PATIO_MAP, PASILLOS_MAP, NOCHE_MAP, CATEDRAL_MAP, BASILICA_MAP, TERMINAL_MAP, MERCADO_MAP, PARQUE_MAP, ANDEN_MAP, ANDEN_STATION_MAP, ANDEN_TRACKS, PLAZA_MAP,
    SUBMARINO_MAP, ESPACIAL_MAP, SUBMARINO_V54_MAP, ESPACIAL_V54_MAP, SUBMARINO_BASE_MAP, ESPACIAL_BASE_MAP,
    SUBMARINO_LEVEL, SUBMARINO_LEVEL_ISLA, SUBMARINO_LEVEL_BOSQUE, SUBMARINO_LEVEL_FOSA, SUBMARINO_ISLA_MAP, SUBMARINO_BOSQUE_MAP, SUBMARINO_FOSA_MAP, ESPACIAL_LEVEL, MISSIONS, SPECIAL_MISSIONS, LEVEL_SEQUENCE, SECRET_ROOMS, mirror, buildV58, V58_CFG, BOUNCE_LOOK, HAND,
    MARINE_ART, MARINE_PX, MARINE_SANCTUARY, buildMarineMap, LUNAR_ART, WATERFALL_MAPS, WATERFALL_LEVELS, PARAFALLS_DATA, BARRANCA_MAP,
    buildPaintedMap, SCHOOL_ART, SCHOOL_MAPS, BACKGROUNDS, ROOM_BACKGROUNDS, ROOM_IDENTITIES, ROOM_SIN_CUARTO };
})(typeof globalThis !== 'undefined' ? globalThis : window);

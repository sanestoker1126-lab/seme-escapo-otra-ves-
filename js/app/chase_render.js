/* ¡Se me fue el camión! — dibujo de la MISIÓN ESPECIAL · LA CALZADA.
   Vista lateral 2.5D de tres carriles sobre el mismo <canvas> del juego. Sofía va en la moto de su mamá
   (assets/calzada/moto, cuadros aportados); de fondo pasan los panoramas de la Calzada aportados para esta misión
   —Parque Agua Azul, Mi Macro Calzada, Mercado San Juan de Dios y Morelos— (assets/calzada/fondos), con su
   guarnición alineada al borde del camino. Patrullas, camionetas, motos de la banda, el tráiler y los objetos del
   camino se dibujan con primitivas.
   Efectos de película: cámara lenta con franjas de cine, explosiones, chispas, humo, nitro, líneas de velocidad,
   destellos y temblor de cámara (respeta la opción TEMBLOR). */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};
  /* V58.8.42 · Sofía en la moto azul: la hoja de 21 poses del autor (assets/calzada/moto/sofia_moto_azul.webp), recortada
     del fondo naranja (sin el filo naranja del borde y con los huecos entre rayos transparentes). Celdas de 205 × 151
     alineadas por las llantas: el punto medio entre ellas, sobre el suelo, cae en `anchor` (en el caballito, la trasera
     más media distancia entre ejes; de frente y en el choque, el centro de abajo), así cambiar de pose no hace brincar la
     moto. `ref`: px de la celda que mide la moto en el juego (TUNE.busLen; con 145 la distancia entre ejes queda igual
     que con la moto anterior). Llantas por pose: [cx, cy, r, a1, a2, periodo de rayos] en px de la celda (medidas sobre
     el arco de abajo de cada llanta; 7 rayos atrás y 8 adelante); null = sin giro (de frente, humo del arranque, choque).
     Papeles: manejo 1–4 · rápido 7 y 5 (llantas barridas) · nitro 8–9 (barrido fuerte) · caballito 13–14 · arranque con
     humo 15 · bamboleo 16–17 · golpe con chispas 18 · dolor 19 · choque 20 · en el aire 6 · al carril de abajo 12. */
  const SOFIA_MOTO = Object.freeze({ src: 'assets/calzada/moto/sofia_moto_azul.webp', cell: [205, 151], anchor: [120, 143], ref: 145,
    frames: [[0,0],[205,0],[410,0],[615,0],[820,0],[1025,0],[1230,0],[0,151],[205,151],[410,151],[615,151],[820,151],[1025,151],[1230,151],[0,302],[205,302],[410,302],[615,302],[820,302],[1025,302],[1230,302]],
    wheels: [[[73.1,122.1,21.3,20,160,51],[167.4,120.8,22.5,20,160,45]],[[72.8,122.0,21.3,20,160,51],[166.8,121.5,21.9,20,160,45]],[[73.3,121.5,21.8,20,160,51],[167.2,121.3,22.1,20,160,45]],[[72.8,121.9,21.4,20,160,51],[167.0,121.1,22.3,20,160,45]],[[72.8,121.9,21.5,20,160,51],[166.5,121.2,22.3,20,160,45]],[[73.1,121.4,21.5,20,160,51],[166.7,119.9,22.4,20,160,45]],[[72.0,121.4,21.9,20,160,51],[167.5,120.6,22.7,20,160,45]],[[71.4,118.6,24.0,20,160,51],[168.6,122.7,20.1,20,160,45]],[[72.1,120.2,22.4,20,160,51],[168.2,117.9,24.6,20,160,45]],[[71.9,120.5,22.9,20,160,51],[168.0,120.1,23.4,20,160,45]],null,null,null,[[73.0,121.9,21.4,20,160,51],[161.9,89.7,21.5,20,160,45]],[[73.2,121.6,21.5,20,160,51],[161.7,83.2,21.5,20,160,45]],null,[[68.8,120.1,23.1,20,160,51],[170.9,114.8,23.3,20,160,45]],[[68.7,119.8,23.5,20,160,51],[171.1,120.4,22.4,20,160,45]],[[75.8,103.7,21.2,20,160,51],[165.0,119.2,23.4,20,160,45]],[[68.9,121.0,22.0,20,160,51],[171.0,119.5,22.7,20,160,45]],null],
    ride: [1, 2, 3, 4], fast: [7, 5], boost: [8, 9], wheelie: [13, 14], turnDown: 12, burnout: 15, wobble: [16, 17],
    impact: 18, hurt: 19, crash: 20, air: 6, blurred: [5, 7, 8, 9], rack: [[58, 97], [75, 93]] });
  const LUNA = 'assets/companions/luna.png', MORITA = 'assets/companions/morita.png';
  const SOFIA = 'assets/player/sofia/idle_01.png';
  /* Panoramas de 1916 × 821: la guarnición amarilla termina en la fila 624; de ahí para abajo es su propia calle,
     que no se dibuja (la calle es la del juego). Se suceden en este orden y se funden en las uniones. */
  const FONDOS = ['agua_azul', 'macro_calzada', 'mercado_san_juan', 'morelos'].map((n) => 'assets/calzada/fondos/' + n + '.webp');
  const PANO = { w: 1916, curb: 624, overlap: 0.1, parallax: 0.35 };
  /* V58.8.26 · Perseguidores en moto (hojas aportadas, 3 × 4): fila 1 maneja, 2 prepara el ataque, 3 ataca, 4 acelera.
     box: caja del cuadro; moto: x de la llanta trasera y delantera y la fila del piso (para escalar y apoyar). */
  const RIDERS = {
    kid: { name: 'nino', box: { w: 409, h: 261 }, moto: [72, 328], ground: 257 },
    maestro: { name: 'maestro', box: { w: 346, h: 271 }, moto: [22, 308], ground: 262 }
  };
  const riderFrame = (kind, row, col) => 'assets/calzada/enemigos/' + RIDERS[kind].name + '_' + row + col + '.webp';
  const RIDER_URLS = Object.keys(RIDERS).flatMap((kd) => [1, 2, 3, 4].flatMap((r) => [1, 2, 3].map((c) => riderFrame(kd, r, c))));
  /* V58.8.29 · El Maestro Enojón en su moto roja, jefe del tramo 2 (hoja de «RECURSOS_CURADOS_V1», 5 × 4 limpiada):
     maneja, embiste, reglazo, caballito, golpe/mareo y derrota. Cuadros [x, y, w, h, ox, oy]; ox = ancla del cuerpo. */
  const MJEFE = { src: 'assets/calzada/enemigos/maestro_jefe_moto.webp', ride: 199,
    frames: [[0,0,199,257,-104,-128],[203,0,198,264,-104,-136],[405,0,198,254,-102,-126],[607,0,200,251,-103,-122],[811,0,230,245,-131,-116],[1045,0,240,242,-134,-114],[0,268,262,237,-154,-108],[266,268,272,229,-167,-100],[542,268,213,255,-92,-126],[759,268,224,249,-108,-120],[987,268,252,235,-116,-106],[1243,268,258,226,-118,-98],[0,527,225,243,-96,-114],[229,527,230,253,-100,-124],[463,527,233,260,-102,-132],[700,527,247,239,-114,-110],[951,527,219,246,-100,-118],[1174,527,224,236,-106,-108],[0,791,273,179,-130,-50],[277,791,303,132,-144,-4]] };
  /* V58.8.37 · La Señora de la Cuchara en su scooter rosa, jefa del tramo 3 (hoja del mismo paquete, 5 × 4, con el mismo
     orden que la del Maestro: maneja, acelera, cucharazo, salto, golpe/mareo y derrota). Esa hoja venía con fondo gris
     semiopaco: se recortó por su contorno negro. No es Doña Tóxica (aclaración del autor). */
  const SENORA = { src: 'assets/calzada/enemigos/senora_cuchara_scooter.webp', ride: 214,
    frames: [[0,0,214,261,-107,-130],[218,0,212,260,-106,-130],[434,0,213,260,-106,-130],[651,0,213,262,-106,-131],[868,0,238,254,-119,-127],[1110,0,212,252,-106,-126],[0,266,241,250,-120,-125],[245,266,263,246,-132,-123],[512,266,231,262,-116,-131],[747,266,217,262,-108,-131],[968,266,241,234,-120,-117],[1213,266,265,233,-132,-116],[0,532,232,221,-116,-110],[236,532,234,245,-117,-122],[474,532,241,247,-120,-124],[719,532,271,225,-136,-112],[994,532,213,238,-106,-119],[1211,532,221,245,-110,-122],[0,783,214,224,-107,-112],[218,783,310,152,-155,-76]] };
  /* V60.4.0 · Vida en la banqueta y tráfico de fondo (arte del Drive «Seme», paquete Calzada V59.3.1). Pura decoración:
     no entra en la simulación ni choca. Cuadros [x, y, w, h, pieX] medidos sobre el alfa; m = tamaño en el mundo (alto
     de la figura; en los autos, largo). Los autos vienen mirando a la izquierda: se voltean para ir en nuestro sentido.
     v = velocidad propia en el mundo (u/s, hacia la derecha): con la moto a 560 u/s, los autos de fondo (220 u/s) se ven
     a 0,61 de la calle y los peatones caminan sin patinar. Árboles y faroles quedan fijos en la banqueta (factor 1). */
  /* V66 · Escala real (SCALE.uPerM = 38 u/m): m ya en metros del mundo. Autos de fondo: camioneta 4,9 m, sedán 4,5 m,
     vocho 4,0 m y el cuarto es el autobús: 11 m serían 418 u y, aun con la bruma y el factor de fondo (0,68), mediría
     ~290 px a 1280 de ancho — un monstruo junto al sedán del carril (168 px) — así que queda recortado a 252 u (6,6 m,
     un microbús): se lee «camión» sin comerse la calle. Peatones ~1,65 m (63 u; la familia y la señora, algo menos),
     jacaranda ~5,3 m y farol ~5 m. */
  const STREET = Object.freeze({
    cars: { src: 'assets/calzada/parallax/traffic_cars.webp', flip: true, v: 220, step: 520, odds: 0.55,
      cells: [[8, 53, 240, 131, 120, 186], [264, 74, 240, 110, 117, 171], [520, 85, 240, 99, 117, 152], [776, 76, 240, 108, 107, 252]] },
    people: { src: 'assets/calzada/parallax/sidewalk_people.webp', step: 300, odds: 0.5,
      // familia, muchacho, ciclista, señora, el de la fruta (alto en el mundo y velocidad al caminar)
      cells: [[8, 90, 240, 222, 120, 58, 38], [313, 8, 141, 304, 72, 63, 52], [520, 18, 240, 294, 117, 63, 150], [828, 8, 136, 304, 68, 60, 44], [1032, 24, 240, 288, 115, 62, 30]] },
    tree: { src: 'assets/calzada/parallax/jacarandas.webp', cell: [17, 8, 478, 624, 248], m: 200, step: 760, odds: 0.6 },
    lamp: { src: 'assets/calzada/parallax/faroles.webp', cell: [49, 8, 157, 624, 17], m: 190, step: 980, odds: 0.75 }
  });
  /* V63.3 · Tráfico y patrullas con arte aportado (assets/calzada/vehiculos): perfiles recortados del fondo blanco.
     El arte mira a la izquierda y se voltea (el tráfico avanza a la derecha). w = ancho del dibujo / largo del vehículo;
     foot = fracción de la altura que queda bajo el contacto de las llantas (la sombra pintada de la patrulla). */
  const VEH_ART = Object.freeze({
    patrol: { src: 'assets/calzada/vehiculos/patrulla_persecucion.webp', w: 1.02, foot: 0.037, bar: [-0.1, 0.92] },
    sedan: { src: 'assets/calzada/vehiculos/trafico_sedan.webp', w: 1.04, foot: 0 },
    taxi: { src: 'assets/calzada/vehiculos/trafico_taxi.webp', w: 1.0, foot: 0 },
    vocho: { src: 'assets/calzada/vehiculos/trafico_vocho.webp', w: 1.04, foot: 0 },
    // V83 · Arte nuevo: SUV de Los Zopilotes (antes procedural), pickup y microbús civiles, tráiler jefe.
    // El tráiler ya viene con la cabina a la derecha y el texto legible: no se voltea (flip: false).
    suv: { src: 'assets/calzada/vehiculos/suv_zopilotes.webp', w: 1.02, foot: 0.02 },
    pickup: { src: 'assets/calzada/vehiculos/trafico_pickup.webp', w: 1.02, foot: 0 },
    microbus: { src: 'assets/calzada/vehiculos/trafico_microbus.webp', w: 1.02, foot: 0 },
    truck: { src: 'assets/calzada/vehiculos/trailer_zopilotes.webp', w: 1.0, foot: 0, flip: false }
  });
  const NITRO_FLAME = Object.freeze({ src: 'assets/calzada/fx/nitro_llama.webp', aspect: 212 / 512, tip: [0.97, 0.52] });
  const urls = () => [NITRO_FLAME.src, SOFIA_MOTO.src, LUNA, MORITA, SOFIA, ...FONDOS, ...RIDER_URLS, MJEFE.src, SENORA.src,
    STREET.cars.src, STREET.people.src, STREET.tree.src, STREET.lamp.src, ...Object.values(VEH_ART).map((v) => v.src)];
  /* V58.8.30 · Llantas que giran. [cx, cy, r] de cada llanta (trasera, delantera) en píxeles del cuadro, medidas sobre el
     arte (anillo oscuro con transparencia afuera; ver CHANGELOG). La moto de Sofía tiene rines de rayos: se arma una vez una
     textura limpia del rin con su mitad de abajo (sin escape ni bota) repitiendo el periodo de los rayos (°), y se gira solo
     en esa mitad [a1, a2] (°). Los jinetes y el Maestro tienen rines lisos: giran las marcas de la llanta y un brillo. */
  const RIDER_WHEELS = { nino: {"11":[[115,226,34],[291,224,36]],"12":[[115,226,34],[291,224,36]],"13":[[115,226,34],[291,224,36]],"21":[[119,226,34],[296,224,36]],"22":[[120,226,34],[296,224,36]],"23":[[121,226,34],[297,224,36]],"31":[[107,225,34],[284,223,36]],"32":[[106,225,34],[283,223,36]],"33":[[110,225,34],[289,223,36]],"41":[[129,221,36],[313,222,38]],"42":[[130,219,38],[316,222,38]],"43":[[134,219,39],[326,219,41]]}, maestro: {"11":[[72,221,41],[265,217,43]],"12":[[61,221,41],[254,217,43]],"13":[[51,220,41],[245,217,43]],"21":[[72,219,42],[265,218,44]],"22":[[62,219,42],[255,217,43]],"23":[[52,219,42],[246,218,43]],"31":[[73,221,41],[265,218,43]],"32":[[59,220,41],[255,218,43]],"33":[[50,219,42],[246,218,43]],"41":[[72,221,41],[265,218,43]],"42":[[62,220,42],[256,219,43]],"43":[[51,221,41],[248,219,43]]} };
  const MJEFE_WHEELS = [[[37,225,31],[167,228,29]],[[37,230,31],[167,234,29]],[[37,222,30],[167,225,28]],[[36,218,31],[168,221,29]],[[66,208,29],[190,216,28]],[[66,206,29],[193,212,29]],[[79,200,30],[210,208,29]],[[88,192,29],[222,200,29]],[[48,224,29],[182,226,28]],[[60,219,29],[192,221,28]],[[53,204,29],[183,208,27]],[[43,196,28],[171,199,27]],[[77,213,29],[194,172,30]],[[92,207,29],[200,155,28]],[[94,199,27],[204,151,29]],[[90,209,29],[216,196,29]],[[40,214,30],[167,218,28]],[[36,204,30],[162,208,28]],null,null];
  // V58.8.37: llantas del scooter. La trasera la tapa la carrocería arriba: centro x y borde de abajo medidos, con el radio
  // de la delantera; en el aterrizaje (15) el polvo la cubre (cuarto valor 0: apoya, pero no se dibuja el giro).
  const SENORA_WHEELS = [[[42,237,24],[180,237,24]],[[35,233,24],[178,236,24]],[[37,232,24],[180,236,24]],[[35,234,24],[179,238,24]],[[65,230,24],[202,227,24]],[[47,225,24],[176,228,24]],[[70,219,24],[200,226,24]],[[83,216,24],[218,223,24]],[[54,232,25],[197,237,25]],[[39,232,25],[184,237,25]],[[62,205,25],[207,210,25]],[[28,203,24],[169,209,24]],[[56,194,25],[193,195,25]],[[74,211,25],[205,172,25]],[[83,187,25],[213,158,25]],[[61,201,23,0],[199,201,23]],[[46,211,25],[185,213,25]],[[65,221,24],[189,222,24]],[[34,195,21],[179,196,21]],null];
  const DUEL_ART = { mjefe: { art: MJEFE, wheels: MJEFE_WHEELS }, cuchara: { art: SENORA, wheels: SENORA_WHEELS } };
  const RAD = Math.PI / 180;
  const wheelTex = new Map();
  /** Textura limpia del rin (una vez por llanta y cuadro): la mitad de abajo, repetida por el periodo de los rayos. */
  function wheelTexture(src, im, w) {
    const key = src + '|' + w[0] + ',' + w[1];
    if (wheelTex.has(key)) return wheelTex.get(key);
    if (!ok(im) || typeof document === 'undefined') return null;
    let out = false;
    try {
      const [cx, cy, r, a1, a2, per] = w, R = Math.ceil(r) + 1, N = 2 * R + 1;
      const c = document.createElement('canvas'); c.width = c.height = N;
      const g = c.getContext('2d');
      g.drawImage(im, cx - R, cy - R, N, N, 0, 0, N, N);
      const src0 = g.getImageData(0, 0, N, N).data, dst = g.createImageData(N, N), d = dst.data;
      const span = per ? Math.floor((a2 - a1) / per) * per : a2 - a1;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const dx = x - R, dy = y - R, rho = Math.hypot(dx, dy);
        if (rho > r) continue;
        let t = (Math.atan2(dy, dx) / RAD + 360) % 360;
        if (t < a1 || t > a2) t = a1 + (((t - a1) % span) + span) % span;
        const sx = Math.round(R + rho * Math.cos(t * RAD)), sy = Math.round(R + rho * Math.sin(t * RAD));
        if (sx < 0 || sy < 0 || sx >= N || sy >= N) continue;
        const i = (y * N + x) * 4, j = (sy * N + sx) * 4;
        d[i] = src0[j]; d[i + 1] = src0[j + 1]; d[i + 2] = src0[j + 2]; d[i + 3] = src0[j + 3];
      }
      g.putImageData(dst, 0, 0);
      out = { c, R, N, r, a1: a1 * RAD, a2: a2 * RAD, per: (per || 45) * RAD };
    } catch (e) { out = false; }   // p. ej., lienzo bloqueado al abrir el HTML como archivo local: quedan solo las marcas
    wheelTex.set(key, out);
    return out;
  }
  // Ángulo de cada llanta por vehículo. El paso por cuadro se limita a un tercio del periodo de los rayos para que
  // nunca parezca girar hacia atrás (efecto estroboscópico); lo que sobra de velocidad se ve como estela de giro.
  const spin = new Map();
  let frameDt = 0;
  function spinOf(id, speedPx, wheels, s) {
    let st = spin.get(id);
    if (!st) { if (spin.size > 160) spin.clear(); st = { a: [0, 0], blur: [0, 0] }; spin.set(id, st); }
    for (let i = 0; i < 2; i++) {
      const w = wheels[i], per = (w[5] || 40) * RAD, rs = Math.max(3, w[2] * s);
      const omega = Math.abs(speedPx) * frameDt / rs;
      st.a[i] = (st.a[i] + Math.sign(speedPx) * Math.min(omega, per * 0.32)) % (Math.PI * 2);
      st.blur[i] = Math.max(0, Math.min(1, (omega - per * 0.12) / (per * 0.5)));
    }
    return st;
  }
  /** Rin girando (textura) en su mitad limpia, con dos copias tenues detrás cuando va rápido. */
  function spinTexture(tex, X, Y, s, ang, blur) {
    const base = ctx.globalAlpha;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(X, Y); ctx.arc(X, Y, tex.r * s * 0.985, tex.a1, tex.a2); ctx.closePath(); ctx.clip();
    const copies = blur > 0.05 && fxQ >= 0.8 ? 3 : 1;
    for (let j = 0; j < copies; j++) {
      ctx.save();
      ctx.globalAlpha = base * (j === 0 ? 1 : (j === 1 ? 0.42 : 0.22) * blur);
      ctx.translate(X, Y); ctx.rotate(ang - j * tex.per * 0.14);
      ctx.drawImage(tex.c, -tex.R * s, -tex.R * s, tex.N * s, tex.N * s);
      ctx.restore();
    }
    ctx.restore();
  }
  /* ---------- V58.8.30 · Efectos de movimiento (solo dibujo: no tocan la simulación ni su determinismo) ----------
     Polvo de la llanta trasera (azul con nitro), marcas de derrape al cambiar de carril, aro de polvo y golpe de cámara al
     aterrizar o despegar, y estallido radial al encender el nitro. Todo en coordenadas del mundo: se queda atrás solo. */
  const VFX = { S: null, dust: [], skids: [], rings: [], prev: null, punch: 0, burst: 0, acc: 0, seed: 1 };
  const vrand = () => { VFX.seed = (VFX.seed * 16807) % 2147483647; return VFX.seed / 2147483647; };
  function puff(x, ly, boost, big) {
    if (VFX.dust.length > 110) VFX.dust.shift();
    VFX.dust.push({ x, ly: ly + (vrand() - 0.5) * 0.18, z: vrand() * 8, vx: -(20 + vrand() * 55) * (big ? 2.4 : 1), vz: 8 + vrand() * (big ? 110 : 34),
      r0: 5 + vrand() * 4, r1: (big ? 32 : 22) + vrand() * 16, t: 0, life: 0.5 + vrand() * 0.4, boost: !!boost, sq: 0.7 + vrand() * 0.5 });
  }
  function vfxStep(S, dt) {
    const P = S.P, T = NS.Chase.TUNE;
    if (VFX.S !== S || !VFX.prev || P.x < VFX.prev.x - 400) {   // partida nueva o reintento
      Object.assign(VFX, { S, dust: [], skids: [], rings: [], punch: 0, burst: 0, acc: 0, prev: null });
    }
    const pv = VFX.prev || { x: P.x, ly: P.ly, air: P.air, boost: P.boostT > 0, v: P.v };
    const rear = P.x - T.busLen * 0.3;
    if (dt > 0) {
      // Polvo continuo de la llanta trasera según la velocidad (más con nitro).
      if (!P.air && S.state === 'playing') {
        VFX.acc += dt * (Math.max(0, (P.v - 330) / 560) * 15 + (P.boostT > 0 ? 26 : 0)) * (fxQ < 0.8 ? 0.5 : 1);
        while (VFX.acc >= 1) { VFX.acc -= 1; puff(rear - vrand() * 20, P.ly + (vrand() - 0.5) * 0.12, P.boostT > 0); }
      }
      // Los perseguidores en moto también levantan polvo.
      for (const f of S.foes) {
        if (f.dead || f.civil || !(f.kind === 'kid' || f.kind === 'maestro' || DUEL_ART[f.kind] || f.kind === 'moto')) continue;
        if (Math.abs(f.x - P.x) > 1400 || (f.z || 0) > 10 || vrand() > dt * 11) continue;
        puff(f.x - NS.Chase.KIND[f.kind].len * 0.3, f.ly, false);
      }
      // Derrape: al cambiar de carril o frenar fuerte en tierra deja marcas que se desvanecen.
      const lateral = Math.abs(P.ly - pv.ly) / dt, braking = (pv.v - P.v) / dt;
      if (!P.air && (lateral > 1.6 || braking > 900) && S.state === 'playing') {
        if (VFX.skids.length > 70) VFX.skids.shift();
        VFX.skids.push({ x1: pv.x - T.busLen * 0.3, ly1: pv.ly, x2: rear, ly2: P.ly, t: 0, life: 1.6 });
      }
      // Despegue y aterrizaje: aro de polvo, nube y golpe de cámara.
      if (pv.air && !P.air) {
        const big = P.airMax > 140;
        VFX.rings.push({ x: P.x - T.busLen * 0.1, ly: P.ly, t: 0, life: big ? 0.65 : 0.45, r: big ? 150 : 95 });
        for (let i = 0; i < (big ? 14 : 7); i++) puff(rear + (vrand() - 0.3) * 120, P.ly + (vrand() - 0.5) * 0.3, false, true);
        VFX.punch = Math.max(VFX.punch, big ? 0.055 : 0.03);
      } else if (!pv.air && P.air) {
        VFX.punch = Math.max(VFX.punch, 0.025);
        for (let i = 0; i < 6; i++) puff(rear, P.ly, P.boostT > 0, true);
      }
      // Nitro: estallido radial al encenderlo.
      if (!pv.boost && P.boostT > 0) { VFX.burst = 0.5; VFX.punch = Math.max(VFX.punch, 0.035); }
    }
    let dw = 0;
    for (let i = 0; i < VFX.dust.length; i++) {
      const d = VFX.dust[i];
      d.t += dt; d.x += d.vx * dt; d.z += d.vz * dt; d.vz *= Math.max(0, 1 - dt * 2.5);
      if (d.t < d.life) VFX.dust[dw++] = d;
    }
    VFX.dust.length = dw;
    let sw = 0;
    for (let i = 0; i < VFX.skids.length; i++) {
      const q = VFX.skids[i];
      q.t += dt;
      if (q.t < q.life) VFX.skids[sw++] = q;
    }
    VFX.skids.length = sw;
    let rw = 0;
    for (let i = 0; i < VFX.rings.length; i++) {
      const r = VFX.rings[i];
      r.t += dt;
      if (r.t < r.life) VFX.rings[rw++] = r;
    }
    VFX.rings.length = rw;
    VFX.punch *= Math.exp(-dt * 8);
    VFX.burst = Math.max(0, VFX.burst - dt);
    VFX.prev = { x: P.x, ly: P.ly, air: P.air, boost: P.boostT > 0, v: P.v };
  }
  const roadY = (L, ly) => L.laneY(ly) + 26 * L.k * L.laneScale(ly);
  /** Lo que va sobre el asfalto (bajo los vehículos): derrapes, aros de aterrizaje y polvo. */
  function vfxGround(L) {
    ctx.lineCap = 'round';
    for (const q of VFX.skids) {
      const a = 1 - q.t / q.life;
      ctx.strokeStyle = 'rgba(14,14,18,' + (0.42 * a) + ')'; ctx.lineWidth = 4 * L.k * L.laneS(q.ly2);
      ctx.beginPath(); ctx.moveTo(L.sx(q.x1), roadY(L, q.ly1)); ctx.lineTo(L.sx(q.x2), roadY(L, q.ly2)); ctx.stroke();
    }
    for (const r of VFX.rings) {
      const p = r.t / r.life, k = L.k * L.laneS(r.ly), rad = r.r * k * (0.25 + p);
      ctx.strokeStyle = 'rgba(235,222,200,' + (0.55 * (1 - p)) + ')'; ctx.lineWidth = (6 - 4 * p) * k;
      ctx.beginPath(); ctx.ellipse(L.sx(r.x), roadY(L, r.ly), rad, rad * 0.18, 0, 0, 7); ctx.stroke();
    }
    for (const d of VFX.dust) {
      const p = d.t / d.life, k = L.k * L.laneS(d.ly), rad = (d.r0 + (d.r1 - d.r0) * p) * k;
      const x = L.sx(d.x), y = roadY(L, d.ly) - d.z * L.k * 0.55 - rad * 0.35, a = Math.pow(1 - p, 1.5) * (d.boost ? 0.42 : 0.3);
      // Nube achatada (más ancha que alta) con un núcleo claro: se lee como polvo, no como burbuja.
      ctx.fillStyle = d.boost ? 'rgba(175,225,255,' + a + ')' : 'rgba(205,193,172,' + a + ')';
      ctx.beginPath(); ctx.ellipse(x, y, rad * 1.25, rad * d.sq * 0.75, 0, 0, 7); ctx.fill();
      if (fxQ >= 0.8) { ctx.fillStyle = 'rgba(255,255,255,' + a * 0.3 + ')'; ctx.beginPath(); ctx.ellipse(x - rad * 0.3, y - rad * 0.15, rad * 0.6, rad * 0.4, 0, 0, 7); ctx.fill(); }
    }
  }
  /* V58.8.30 · Cortinilla de jefe: cuando aparece el Maestro en su moto roja o el tráiler, una franja inclinada entra
     deslizándose con su nombre y se desvanece (2 s de reloj real, aunque haya cámara lenta). */
  const CARD = { ref: null, t: 9 };
  function bossCard(S, L, dtReal) {
    if (!adornos) return;   // V116.5: el nombre ya sale en la barra del jefe; la franja cruzaba la calle justo al empezar la pelea (regla de la V105)
    const b = S.mb && !S.mb.dead ? S.mb : S.boss && !S.boss.dead ? S.boss : null;
    if (b && b !== CARD.ref) { CARD.ref = b; CARD.t = 0; CARD.name = b.name; CARD.sub = b.miniboss ? 'DUELO EN LA CALZADA' : 'JEFE FINAL DE LA CALZADA'; }
    if (CARD.t > 2.2) return;
    CARD.t += dtReal;
    const t = CARD.t, a = t < 0.22 ? t / 0.22 : t > 1.75 ? Math.max(0, 1 - (t - 1.75) / 0.45) : 1;
    if (a <= 0) return;
    const ease = 1 - Math.pow(1 - Math.min(1, t / 0.35), 3), slide = (1 - ease) * L.W * 0.35;
    const sk = 10, W = L.W, big = Math.round(Math.min(34, W / (CARD.name.length * 0.62 + 2))), small = Math.round(Math.max(10, big * 0.36));
    const y = Math.max(132, L.H * 0.24), h = Math.max(Math.min(76, L.H * 0.11), big * 1.95);   // V67: banner sobre la acción, no sobre Sofía · V116.2: en teléfono la franja medía menos que sus dos renglones
    ctx.save(); ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(12,6,22,0.78)';
    ctx.beginPath(); ctx.moveTo(-20, y - h / 2 + sk); ctx.lineTo(W + 20, y - h / 2 - sk); ctx.lineTo(W + 20, y + h / 2 - sk); ctx.lineTo(-20, y + h / 2 + sk); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ff3b4b'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-20, y - h / 2 + sk); ctx.lineTo(W + 20, y - h / 2 - sk); ctx.moveTo(-20, y + h / 2 + sk); ctx.lineTo(W + 20, y + h / 2 - sk); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '900 ' + small + 'px system-ui,sans-serif'; ctx.fillStyle = '#ffd36a';
    ctx.fillText(CARD.sub.split('').join(' '), W / 2 + slide * 0.6, y - big * 0.62);
    ctx.font = '900 ' + big + 'px system-ui,sans-serif'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#8a0f1c'; ctx.lineWidth = Math.max(4, big * 0.16); ctx.strokeText(CARD.name, W / 2 + slide, y + small * 0.5);
    ctx.fillStyle = '#ffffff'; ctx.fillText(CARD.name, W / 2 + slide, y + small * 0.5);
    ctx.restore();
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }
  /** Estallido de nitro: rayos que salen de la moto. */
  function vfxBurst(S, L) {
    if (VFX.burst <= 0) return;
    const P = S.P, a = VFX.burst / 0.5, cx = L.sx(P.x), cy = roadY(L, P.ly) - P.z * L.k * 0.55 - 40 * L.k;
    ctx.save(); ctx.lineCap = 'round';
    for (let i = 0; i < 22; i++) {
      const ang = i / 22 * Math.PI * 2 + hash('nb' + i) % 100 / 300, r0 = (60 + (1 - a) * 160) * L.k, r1 = r0 + (40 + hash('nl' + i) % 90) * L.k * a;
      ctx.strokeStyle = i % 3 ? 'rgba(160,235,255,' + 0.6 * a + ')' : 'rgba(255,210,120,' + 0.6 * a + ')'; ctx.lineWidth = (2 + (i % 3)) * L.k;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0 * 0.6); ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1 * 0.6); ctx.stroke();
    }
    ctx.restore();
  }
  /** Marcas de la llanta y brillo del rin que giran, solo en la mitad de abajo (arriba están el guardafango y el cuerpo). */
  function spinTread(X, Y, rs, ang, blur, a1, a2) {
    const base = ctx.globalAlpha;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(X, Y); ctx.arc(X, Y, rs, a1, a2); ctx.closePath(); ctx.clip();
    ctx.lineCap = 'round'; ctx.lineWidth = Math.max(1, rs * 0.085);
    for (let i = 0; i < 10; i++) {
      const t = ang + i * Math.PI / 5;
      ctx.strokeStyle = i % 2 ? 'rgba(255,255,255,' + (0.18 + 0.12 * blur) * base + ')' : 'rgba(0,0,0,' + 0.34 * base + ')';
      ctx.beginPath(); ctx.arc(X, Y, rs * 0.87, t, t + 0.15 + 0.4 * blur); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.26 + 0.2 * blur) * base + ')'; ctx.lineWidth = Math.max(1, rs * 0.07);
    for (let i = 0; i < 2; i++) { const t = ang + i * Math.PI; ctx.beginPath(); ctx.arc(X, Y, rs * 0.52, t, t + 0.45 + 0.7 * blur); ctx.stroke(); }
    ctx.restore();
  }


  // V58.8.30: `fxQ` = calidad de efectos (la misma escala 0,55–1 de la resolución adaptativa): por debajo de 0,8 se
  // recortan el polvo, la estela fantasma y la estela de giro de las llantas.
  let canvas = null, ctx = null, shakeMul = 1, camY = 0, lastT = 0, fxQ = 1, zoomMul = 1, calmOpt=false, contrastOpt=false;
  const gradCache=new Map(); function cachedGrad(x0,y0,x1,y1,stops){const q=v=>Math.round(v/4)*4,key=[q(x0),q(y0),q(x1),q(y1),stops.map(a=>a[0]+':'+a[1]).join(',')].join('|');let g=gradCache.get(key);if(g)return g;g=ctx.createLinearGradient(x0,y0,x1,y1);for(const[o,c]of stops)g.addColorStop(o,c);if(gradCache.size>96)gradCache.clear();gradCache.set(key,g);return g;}
  const R = () => NS.Render;
  const LZ = NS.Lienzo && NS.Lienzo.procesador ? NS.Lienzo : null;   // V116.4: dibuja el procesador (js/app/lienzo.js)
  const img = (src) => R().image(src);
  const ok = (im) => R().ready(im);
  const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const CIVIL_COLORS = ['#c23b3b', '#3a6fc4', '#e4e4e4', '#7b4fb3', '#2f8f6a', '#d98a2b', '#6b6f78'];

  function init(el) { canvas = el; ctx = canvas.getContext('2d'); }
  let adornos = false;   // V116.2 · Opciones · «Adornos dibujados» (puestos y letreros de la banqueta, clima, barranca)
  function setOptions(o) { if(o&&o.adornos!=null){adornos=!!o.adornos;if(NS.ChaseScene)NS.ChaseScene.setAdornos(adornos);} if(o&&o.calm!=null)calmOpt=!!o.calm; if(o&&o.contrast!=null)contrastOpt=!!o.contrast; if (o && o.shake != null) shakeMul = calmOpt?0:o.shake; if (o && Number.isFinite(o.fx)) fxQ = Math.max(0.5, Math.min(1, o.fx)); if (o && Number.isFinite(o.zoomMul)) zoomMul = Math.max(0.7, Math.min(1.25, o.zoomMul)); }

  /* ---------- Cámara V66.1: cerca de Sofía, escala intacta ---------- */
  /* El zoom es solo de cámara: multiplica k (px por unidad del mundo) igual para Sofía, coches, tráiler,
     objetos y distancias, así las proporciones en metros de V66 no cambian y las hitboxes ni se tocan.
     Cerca y baja a velocidad normal (Sofía protagonista); se abre con la velocidad/nitro y en el aire para
     conservar tiempo de reacción, y se acerca un poco en cámara lenta/takedown. El ancla se corre a la
     izquierda con la velocidad (lookahead): se ve más camino por delante justo cuando más falta hace.
     Con «reducir movimiento» o calidad baja la cámara queda fija en un zoom intermedio, sin vaivén. */
  const CAMERA = Object.freeze({
    base: Object.freeze({ landscape: 1.72, portrait: 1.52 }),   // zoom a crucero (560 u/s)
    open: Object.freeze({ landscape: 1.32, portrait: 1.0 }),    // zoom a nitro pleno (1120 u/s) · V116.3: parado abre más
    fixed: Object.freeze({ landscape: 1.55, portrait: 1.35 }),  // reducir movimiento / calidad baja
    max: 1.85,
    /** Objetivo puro de cámara: { zoom, anchor } (anchor = fracción del ancho donde va Sofía). */
    target(o) {
      const portrait = !!(o && o.portrait);
      const mul = (o && o.mul) || 1;
      if (o && o.fixed) return { zoom: Math.min(CAMERA.max, (portrait ? CAMERA.fixed.portrait : CAMERA.fixed.landscape) * mul), anchor: portrait ? 0.19 : 0.18 };
      const v = Math.max(0, (o && o.v) || 0);
      let t = Math.max(0, Math.min(1, (v - 560) / 560));        // 0 a crucero, 1 a nitro pleno
      if (o && o.boost) t = Math.max(t, 0.85);
      t = Math.pow(t, 0.8);
      const base = portrait ? CAMERA.base.portrait : CAMERA.base.landscape;
      const open = portrait ? CAMERA.open.portrait : CAMERA.open.landscape;
      let zoom = base + (open - base) * t;
      if (o && o.air) zoom *= 0.92;                              // en el aire se abre para ver dónde cae
      if (o && o.slowmo) zoom *= 1.06;                           // takedown: un poco más cerca, sin tapar el banner
      zoom = Math.max(0.85, Math.min(CAMERA.max, zoom * mul));   // opción ZOOM: cerca ×1,12 · lejos ×0,82
      const anchor = (portrait ? 0.2 : 0.2) - (portrait ? 0.04 : 0.045) * t;
      return { zoom, anchor };
    },
  });
  const camState = { S: null, zoom: 0, anchor: 0.2 };
  function cameraFor(S, portrait, dtR) {
    const P = S.P;
    const fixed = reducedMotion() || fxQ < 0.6;
    const want = CAMERA.target({ portrait, fixed, mul: zoomMul, v: P.v, boost: P.boostT > 0, air: !!P.air,
      slowmo: (S.timeScale || 1) < 0.85 || !!S.banner });
    if (camState.S !== S || !camState.zoom || !(dtR > 0) || dtR > 0.25) {
      camState.S = S; camState.zoom = want.zoom; camState.anchor = want.anchor;   // arranque sin barrido
    } else {
      // Abrir rápido (reacción ante el tráfico), cerrar despacio (sin mareo al bajar la velocidad).
      const rate = want.zoom < camState.zoom ? 2.8 : 1.6;
      const a = Math.min(1, dtR * rate);
      camState.zoom += (want.zoom - camState.zoom) * a;
      camState.anchor += (want.anchor - camState.anchor) * Math.min(1, dtR * 2.2);
    }
    return camState;
  }

  /* ---------- Geometría de pantalla ---------- */
  function layout(S, dtR) {
    const W = canvas.clientWidth || root.innerWidth, H = canvas.clientHeight || root.innerHeight;
    const dpr = canvas.width / Math.max(1, W);
    const portrait = W < H * 0.9;
    const cam = cameraFor(S, portrait, dtR || 0);
    // V66.1: k lleva el zoom de cámara; la vista pasa de 1250 u a ~727 u a crucero (moto ≈136 px a 1280).
    const k = W / (portrait ? 640 : 1250) * cam.zoom;
    // La calzada ocupa más alto (carriles más separados, como una cámara baja y cerca); el fondo queda arriba
    // y la banqueta de enfrente abajo sin comerse los botones táctiles.
    const far = H * (portrait ? 0.40 : 0.32), near = H * (portrait ? 0.76 : 0.78);   // V66.2: en vertical la calzada baja y se ensancha (antes media pantalla era banqueta vacía)
    const laneY = (ly) => far + (near - far) * (0.2 + 0.3 * ly);
    /* V66 · Escala por carril en un solo lugar: carril 0 = 0,84 · 1 = 0,92 · 2 = 1,00. Todo lo que va en un carril
       (Sofía, vehículos, objetos, proyectiles, partículas y la escena) multiplica su tamaño en u por k·laneScale(ly)
       y apoya las llantas en laneY(ly) + 26·k·laneScale(ly): así la proporción moto < coche < tráiler se conserva
       igual en los tres carriles. `laneS` queda como alias para chase_scene.js. */
    const laneScale = (ly) => 0.84 + 0.08 * ly;
    const anchor = W * cam.anchor;
    const sx = (x) => anchor + (x - (S.cam.x + 150)) * k;
    const uPerM = (NS.Chase && NS.Chase.SCALE && NS.Chase.SCALE.uPerM) || 38;
    return { W, H, dpr, portrait, k, far, near, laneY, laneS: laneScale, laneScale, uPerM, sx, zoom: cam.zoom, anchorFrac: cam.anchor, x1: S.cam.x + 150 - anchor / k - 300, x2: S.cam.x + 150 + (W - anchor) / k + 300 };
  }

  /* Cachés de efectos (V64.5): sprite del choque, degradados de sirena y lista de dibujo. */
  /** V116.4 · Las sirenas solo tiñen el 15 % de cada orilla: dos tiras ya hechas, en vez de un degradado a pantalla completa. */
  function orillasDeSirena(on) {
    const W = canvas.width, H = canvas.height, w = Math.ceil(W * 0.15), clave = W + 'x' + H;
    if (!CACHE.sirenas || CACHE.sirenas.clave !== clave) {
      const tira = (col, der) => {
        const c = document.createElement('canvas'); c.width = w; c.height = H;
        const x = c.getContext('2d'), g = x.createLinearGradient(der ? w : 0, 0, der ? 0 : w, 0);
        g.addColorStop(0, 'rgba(' + col + ',0.22)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, H);
        return c;
      };
      CACHE.sirenas = { clave, l: [[tira('40,90,255', false), tira('255,40,60', true)], [tira('255,40,60', false), tira('40,90,255', true)]] };
    }
    const [a, b] = CACHE.sirenas.l[on ? 1 : 0];
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); LZ.dibuja.call(ctx, a, 0, 0); LZ.dibuja.call(ctx, b, W - w, 0); ctx.restore();
  }
  const CACHE = { boom: null, sirenKey: '', siren0: null, siren1: null, drawables: [] };
  function boomSprite() {
    if (CACHE.boom || typeof document === 'undefined') return CACHE.boom;
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), rg = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    rg.addColorStop(0, 'rgba(255,255,220,1)');
    rg.addColorStop(0.3, 'rgba(255,190,60,0.96)');
    rg.addColorStop(0.7, 'rgba(230,70,20,0.75)');
    rg.addColorStop(1, 'rgba(60,20,10,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    CACHE.boom = c;
    return c;
  }
  /* ---------- Fondo: un panorama por tramo (V71) ----------
     Antes 4 panoramas en ciclo por distancia, desalineados de los 5 tramos (Agua Azul reaparecía
     en patrullas). Ahora cada tramo declara su fondo (SECTIONS[].background): el panorama arranca
     alineado al inicio del tramo, se funde con el siguiente cerca de la frontera y el tramo del
     tráiler usa un 5º fondo procedural de barranca con puente, derivado del estilo existente. */
  let barrancaPano = null;
  function barrancaPanorama() {
    if (barrancaPano) return barrancaPano;
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = 1916; c.height = 821;
    const x = c.getContext('2d');
    let seed = 97; const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const sky = x.createLinearGradient(0, 0, 0, 624);
    sky.addColorStop(0, '#3a4a8a'); sky.addColorStop(0.45, '#c96a72'); sky.addColorStop(0.78, '#f29a6a'); sky.addColorStop(1, '#ffc98a');
    x.fillStyle = sky; x.fillRect(0, 0, 1916, 821);
    const sun = x.createRadialGradient(1420, 300, 10, 1420, 300, 320);
    sun.addColorStop(0, 'rgba(255,240,200,0.95)'); sun.addColorStop(0.25, 'rgba(255,200,130,0.55)'); sun.addColorStop(1, 'rgba(255,200,130,0)');
    x.fillStyle = sun; x.fillRect(1050, 0, 760, 624);
    x.fillStyle = '#fff3d0'; x.beginPath(); x.arc(1420, 300, 62, 0, Math.PI * 2); x.fill();
    for (let i = 0; i < 26; i++) { x.globalAlpha = 0.16 + rnd() * 0.22; x.fillStyle = '#ffe0d0';
      x.beginPath(); x.ellipse(rnd() * 1916, 60 + rnd() * 260, 90 + rnd() * 170, 17 + rnd() * 20, 0, 0, Math.PI * 2); x.fill(); }
    x.globalAlpha = 1;
    // Capas de la barranca (verde oscuro hacia el frente) con el río al fondo.
    const layers = [['#7a9a72', 330], ['#5d8458', 420], ['#44684a', 510], ['#2f5038', 624]];
    layers.forEach(([col, base], li) => {
      x.fillStyle = col; x.beginPath(); x.moveTo(0, 821); x.lineTo(0, base);
      for (let px = 0; px <= 1916; px += 96) x.lineTo(px, base - 60 - Math.abs(Math.sin(px * 0.0016 + li * 2.2)) * 130 - rnd() * 36);
      x.lineTo(1916, 821); x.closePath(); x.fill();
      for (let i = 0; i < 60; i++) { const tx = rnd() * 1916, ty = base - rnd() * 90;
        x.globalAlpha = 0.75; x.fillStyle = li % 2 ? '#3d6e44' : '#527f4e';
        x.beginPath(); x.ellipse(tx, ty, 26 + rnd() * 34, 15 + rnd() * 14, 0, 0, Math.PI * 2); x.fill(); }
      x.globalAlpha = 1;
    });
    x.strokeStyle = 'rgba(190,232,238,0.85)'; x.lineWidth = 26; x.lineCap = 'round'; x.beginPath();
    x.moveTo(180, 700); x.quadraticCurveTo(700, 560, 1080, 610); x.quadraticCurveTo(1450, 656, 1800, 560); x.stroke();
    // Puente roto sobre la barranca (el salto final) con torres y cables.
    x.strokeStyle = '#3a3444'; x.lineWidth = 16;
    x.beginPath(); x.moveTo(240, 470); x.lineTo(880, 452); x.stroke();
    x.beginPath(); x.moveTo(1180, 448); x.lineTo(1740, 466); x.stroke();
    for (const tx of [420, 1560]) { x.lineWidth = 22; x.beginPath(); x.moveTo(tx, 620); x.lineTo(tx, 250); x.stroke();
      x.lineWidth = 7; x.beginPath();
      for (let i = 0; i < 6; i++) { x.moveTo(tx, 262 + i * 8); x.lineTo(tx + (i % 2 ? -1 : 1) * (120 + i * 56), 458); }
      x.stroke(); }
    x.strokeStyle = 'rgba(58,52,68,0.8)'; x.lineWidth = 5; x.beginPath();
    x.moveTo(240, 470); x.quadraticCurveTo(990, 560, 1740, 466); x.stroke();
    // Guarnición alineada como en los panoramas pintados (fila 624).
    x.fillStyle = '#8a7a62'; x.fillRect(0, 600, 1916, 24);
    x.fillStyle = '#d9b84a'; x.fillRect(0, 600, 1916, 7);
    x.fillStyle = '#4a4238'; x.fillRect(0, 624, 1916, 197);
    barrancaPano = c;
    return c;
  }
  /* Tarjetas de capítulo generadas proceduralmente (patrullas / zopilotes) en el estilo de las
     panorámicas existentes: cielo, calle, motivo grande y guarnición. Devuelve dataURL cacheada. */
  const cardCache = {};
  function cardArt(id) {
    if (cardCache[id]) return cardCache[id];
    if (typeof document === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = 960; c.height = 420;
    const x = c.getContext('2d');
    const sky = x.createLinearGradient(0, 0, 0, 420);
    if (id === 'patrullas') { sky.addColorStop(0, '#2e5c94'); sky.addColorStop(0.6, '#8ab8dc'); sky.addColorStop(1, '#f2c48d'); }
    else { sky.addColorStop(0, '#4a3a6e'); sky.addColorStop(0.6, '#c96a72'); sky.addColorStop(1, '#ffb877'); }
    x.fillStyle = sky; x.fillRect(0, 0, 960, 420);
    x.fillStyle = '#fff3d0'; x.beginPath(); x.arc(id === 'patrullas' ? 810 : 150, 84, 40, 0, Math.PI * 2); x.fill();
    // Fachadas tapatías al fondo.
    const cols = ['#e8bc94', '#dca284', '#eed2a4', '#d29a8e', '#b8c8a8'];
    for (let i = 0; i < 7; i++) { const bx = i * 142 - 20, bh = 130 + ((i * 53) % 70);
      x.fillStyle = cols[i % cols.length]; x.fillRect(bx, 300 - bh, 132, bh);
      x.fillStyle = '#a85f4a'; x.beginPath(); x.moveTo(bx - 6, 300 - bh); x.lineTo(bx + 138, 300 - bh); x.lineTo(bx + 66, 300 - bh - 34); x.closePath(); x.fill();
      x.fillStyle = 'rgba(90,60,70,0.75)';
      for (let wy = 300 - bh + 22; wy < 282; wy += 40) for (let wx = bx + 16; wx < bx + 112; wx += 36) x.fillRect(wx, wy, 18, 26); }
    for (let i = 0; i < 6; i++) { const tx = 70 + i * 168;   // jacarandas
      x.fillStyle = '#6a4a3a'; x.fillRect(tx - 5, 236, 10, 66);
      x.fillStyle = '#b58fd0'; x.beginPath(); x.ellipse(tx, 208, 52, 34, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#c9a8e0'; x.beginPath(); x.ellipse(tx - 26, 228, 34, 22, 0, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = '#3a3f4a'; x.fillRect(0, 300, 960, 120);   // calle
    x.fillStyle = '#d9b84a'; x.fillRect(0, 300, 960, 8);
    x.fillStyle = '#e8e4da'; for (let i = 0; i < 6; i++) x.fillRect(30 + i * 168, 356, 84, 8);
    if (id === 'patrullas') {
      // Patrulla grande con torreta encendida.
      const px = 250, py = 268;
      x.fillStyle = 'rgba(0,0,0,0.35)'; x.beginPath(); x.ellipse(px + 230, py + 96, 250, 18, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#f2f4f6'; x.beginPath();
      x.moveTo(px, py + 70); x.quadraticCurveTo(px + 6, py + 26, px + 90, py + 20);
      x.lineTo(px + 150, py - 34); x.quadraticCurveTo(px + 160, py - 48, px + 196, py - 48);
      x.lineTo(px + 330, py - 48); x.quadraticCurveTo(px + 366, py - 48, px + 392, py + 16);
      x.lineTo(px + 452, py + 28); x.quadraticCurveTo(px + 470, py + 34, px + 466, py + 70);
      x.lineTo(px + 460, py + 88); x.lineTo(px + 8, py + 88); x.closePath(); x.fill();
      x.fillStyle = '#2456a8'; x.fillRect(px + 4, py + 44, 458, 30);
      x.fillStyle = '#9fd4e8'; x.fillRect(px + 168, py - 40, 66, 52); x.fillRect(px + 246, py - 40, 92, 52);
      x.fillStyle = '#16324e'; x.font = '900 27px system-ui,sans-serif'; x.textAlign = 'center';
      x.fillText('PATRULLA · GUADALAJARA', px + 233, py + 66);
      for (const [lx, col] of [[px + 196, '#ff3b4b'], [px + 252, '#3b7bff']]) {
        const lg = x.createRadialGradient(lx, py - 62, 4, lx, py - 62, 86);
        lg.addColorStop(0, col); lg.addColorStop(1, 'rgba(255,255,255,0)');
        x.globalAlpha = 0.55; x.fillStyle = lg; x.fillRect(lx - 86, py - 148, 172, 172); x.globalAlpha = 1;
        x.fillStyle = col; x.beginPath(); x.ellipse(lx, py - 60, 30, 14, 0, Math.PI, 0); x.fill(); }
      for (const wx of [px + 96, px + 372]) { x.fillStyle = '#181a20'; x.beginPath(); x.arc(wx, py + 88, 34, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#c9d2da'; x.beginPath(); x.arc(wx, py + 88, 16, 0, Math.PI * 2); x.fill(); }
      x.fillStyle = '#ffe9a8'; x.fillRect(px + 442, py + 40, 24, 16);
    } else {
      // Zopilotes sobre la avenida y barriles de la banda.
      for (let i = 0; i < 5; i++) {
        const bx = 150 + i * 168, by = 92 + (i % 2) * 52, s = 1 - i * 0.09;
        x.fillStyle = '#241c26'; x.beginPath();
        x.moveTo(bx - 74 * s, by); x.quadraticCurveTo(bx - 30 * s, by - 34 * s, bx, by - 8 * s);
        x.quadraticCurveTo(bx + 30 * s, by - 34 * s, bx + 74 * s, by);
        x.quadraticCurveTo(bx + 34 * s, by + 12 * s, bx + 10 * s, by + 8 * s);
        x.lineTo(bx + 22 * s, by + 30 * s); x.lineTo(bx, by + 20 * s); x.lineTo(bx - 22 * s, by + 30 * s);
        x.lineTo(bx - 10 * s, by + 8 * s); x.quadraticCurveTo(bx - 34 * s, by + 12 * s, bx - 74 * s, by);
        x.closePath(); x.fill();
        x.fillStyle = '#c9554a'; x.beginPath(); x.arc(bx + 14 * s, by - 12 * s, 8 * s, 0, Math.PI * 2); x.fill();
      }
      for (let i = 0; i < 4; i++) { const bx = 120 + i * 220, by = 330;
        x.fillStyle = i % 2 ? '#7a4a26' : '#8a5a30'; x.fillRect(bx, by - 52, 52, 66);
        x.fillStyle = '#5d3a1e'; x.fillRect(bx, by - 40, 52, 7); x.fillRect(bx, by - 8, 52, 7);
        x.fillStyle = '#e8b84e'; x.font = '900 20px system-ui,sans-serif'; x.textAlign = 'center'; x.fillText('!', bx + 26, by - 18); }
    }
    cardCache[id] = c.toDataURL ? c.toDataURL('image/png') : null;
    return cardCache[id];
  }
  /* V116.2 · Cielo de arriba. Al saltar, el fondo baja y encima quedaba una franja celeste lisa de orilla recta. Esta tira
     continúa los primeros renglones del panorama, en espejo, y los funde con el azul del cielo. Se hace una vez por imagen. */
  const AZUL = '32,136,251', cielos = new Map();
  function cieloDe(im) {
    if (cielos.has(im)) return cielos.get(im);
    const iw = im.naturalWidth, c = iw ? document.createElement('canvas') : null;   // el panorama de la barranca (lienzo) trae otro cielo
    if (c) {
      c.width = iw >> 1; c.height = 64;
      const x = c.getContext('2d'), g = x.createLinearGradient(0, 64, 0, 0);
      x.save(); x.translate(0, 64); x.scale(1, -1); x.drawImage(im, 0, 0, iw, 30, 0, 0, c.width, 64); x.restore();
      g.addColorStop(0, 'rgba(' + AZUL + ',0)'); g.addColorStop(0.4, 'rgba(' + AZUL + ',0.45)'); g.addColorStop(1, 'rgb(' + AZUL + ')');
      x.fillStyle = g; x.fillRect(0, 0, c.width, 64);
    }
    cielos.set(im, c); return c;
  }
  /** im: una imagen o una función que da la imagen de cada repetición n (así se alternan los panoramas). */
  function drawPano(im, L, pos, alpha) {
    if (!im) return;
    const imOf = typeof im === 'function' ? im : null;
    const sc = L.far / PANO.curb, tw = PANO.w * sc, step = tw * (1 - PANO.overlap), ov = tw * PANO.overlap;
    const first = Math.floor(pos / step) - 1, baja = ctx.getTransform().f > 0.5, eh = L.far * 0.16;   // baja: se ve por encima del panorama
    for (let n = first; n * step - pos < L.W + tw; n++) {
      const x = n * step - pos;
      if (x + tw < 0) continue;
      if (imOf) im = imOf(n);
      const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
      const slices = 8, sw = ov / slices, srcW = iw * (sw / tw), srcH = PANO.curb * (ih / 821);
      const cielo = baja ? cieloDe(im) : null, e = cielo ? cielo.width / iw : 0;
      for (let i = 0; i < slices; i++) {
        ctx.globalAlpha = alpha * (i + 1) / (slices + 1);
        if (cielo) ctx.drawImage(cielo, i * srcW * e, 0, srcW * e, 64, x + i * sw, -eh, sw + 0.5, eh + 1);
        ctx.drawImage(im, i * srcW, 0, srcW, srcH, x + i * sw, 0, sw + 0.5, L.far);
      }
      ctx.globalAlpha = alpha;
      const sx = iw * (ov / tw);
      if (cielo) ctx.drawImage(cielo, sx * e, 0, cielo.width - sx * e, 64, x + ov, -eh, tw - ov + 0.5, eh + 1);
      ctx.drawImage(im, sx, 0, iw - sx, srcH, x + ov, 0, tw - ov + 0.5, L.far);
    }
    ctx.globalAlpha = 1;
  }
  /* V116.4 · Los cuatro panoramas ya encimados y a su tamaño, en una tira que da la vuelta. Antes cada cuadro reducía las
     pinturas y repetía ocho rebanadas translúcidas en cada unión, con el cielo pintado debajo. */
  let hechos = null;
  function panoHecho(L, pos) {
    const F = FONDOS.map(img);
    if (!F.every(ok)) return false;
    const m = ctx.getTransform(), e = L.dpr, tw = PANO.w * L.far / PANO.curb, TW = Math.round(tw * e), H = Math.round(L.far * e), eh = Math.round(H * 0.16), ov = Math.round(TW * PANO.overlap), paso = TW - ov, clave = 'panos|' + TW + '|' + H;
    const c = LZ.capa(clave, 256, H + eh, true), vuelta = 4 * paso, p = ((pos / (tw * (1 - PANO.overlap)) * paso) % vuelta + vuelta) % vuelta;
    const pinta = (k, X, Y, w) => {
      if (Y !== 0) return;
      if (!hechos || hechos.clave !== clave) hechos = { clave, l: [] };
      for (let n = Math.floor((X - TW) / paso); n * paso < X + w; n++) {
        const i = ((n % 4) + 4) % 4, im = F[i];
        if (!hechos.l[i]) {
          const q = document.createElement('canvas'); q.width = TW; q.height = H + eh;
          const x = q.getContext('2d'), cielo = cieloDe(im), iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
          x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
          if (cielo) x.drawImage(cielo, 0, 0, cielo.width, 64, 0, 0, TW, eh + 1);
          x.drawImage(im, 0, 0, iw, PANO.curb * (ih / 821), 0, eh, TW, H);
          const g = x.createLinearGradient(0, 0, ov, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, '#000');
          x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, TW, H + eh);
          hechos.l[i] = q;
        }
        k.drawImage(hechos.l[i], n * paso - X, 0);
      }
    };
    const y = Math.round(m.f), arriba = y - eh;
    if (arriba > 0) {   // muy arriba en un salto: el cielo que sigue por encima del panorama
      const cl = Math.round(L.H * e); if (!hechos || !hechos.cielo || hechos.cl !== cl) { hechos = hechos || { clave: '', l: [] }; hechos.cl = cl; hechos.cielo = Array.from({ length: cl }, (_, i) => { const t = i / cl; return [28 + 4 * t, 112 + 24 * t, 222 + 29 * t].map(Math.round); }); }
      LZ.renglones(ctx, hechos.cielo.slice(Math.max(0, cl - y), Math.max(0, cl - eh)), 0, Math.max(0, y - cl), canvas.width);
    }
    LZ.pon(ctx, c, Math.round(m.e) - Math.round(p), arriba, 0, arriba, canvas.width, y + H, pinta);
    return true;
  }
  function backdrop(S, L) {
    if (LZ && !adornos && panoHecho(L, (S.cam.x + 150) * (NS.ChaseScene ? NS.ChaseScene.kFijo(L) : L.k) * PANO.parallax)) return;
    const sky = cachedGrad(0, -L.H, 0, L.far, [[0, '#1c70de'], [L.H / (L.H + L.far), 'rgb(' + AZUL + ')'], [1, '#8cc8ff']]);
    ctx.fillStyle = sky; ctx.fillRect(0, -L.H, L.W, L.far + L.H + 30);
    const SEC = (NS.Chase && NS.Chase.SECTIONS) || [];
    const secIdx = Math.max(0, Math.min(SEC.length - 1, S.section | 0));
    const panoFor = (i) => {
      const bg = SEC[i] && SEC[i].background;
      if (bg && bg.kind === 'panorama-procedural') return barrancaPanorama();
      const src = bg && bg.src ? bg.src : FONDOS[i % FONDOS.length];
      const im = img(src);
      return ok(im) ? im : barrancaPanorama();   // respaldo completo, nunca cielo plano
    };
    // V116.2 · El avance usa la escala sin zoom: con L.k, al acelerar o saltar el fondo se iba hasta 153 px hacia atrás.
    const kp = (NS.ChaseScene ? NS.ChaseScene.kFijo(L) : L.k) * PANO.parallax;
    if (!adornos) {
      // De fábrica, los cuatro panoramas pintados van pasando toda la ruta, como en la V67: hay variedad y ninguno se
      // repite tres veces en la misma pantalla.
      drawPano((n) => { const f = img(FONDOS[((n % 4) + 4) % 4]); return ok(f) ? f : panoFor(secIdx); }, L, (S.cam.x + 150) * kp, 1);
      return;
    }
    const posFor = (i) => Math.max(0, (S.cam.x + 150 - (SEC[i] ? SEC[i].x : 0))) * kp;
    drawPano(panoFor(secIdx), L, posFor(secIdx), 1);
    // Fundido al panorama del tramo siguiente cerca de la frontera (sin corte ni repetición).
    const next = SEC[secIdx + 1];
    if (next) {
      const dist = next.x - (S.cam.x + 150);
      if (dist < 1600) drawPano(panoFor(secIdx + 1), L, Math.max(0, -dist) * kp, Math.max(0, Math.min(1, 1 - dist / 1600)));
    }
  }

  /* ---------- V60.4.0 · Banqueta lejana y tráfico de fondo ---------- */
  const DEPTH_FAR = 0.8;   // la banqueta queda detrás del carril de arriba: algo más chica que lo que va en la calle
  /** Cada capa en una retícula fija del mundo; lo que camina o rueda avanza con su velocidad (x = base + v·t). */
  function streetRow(S, L, key, vOf, fn) {
    const C = STREET[key], t = S.t || 0, vMax = C.cells ? Math.max(...C.cells.map((c) => (vOf ? vOf(c) : 0))) : 0;
    const lo = Math.floor((L.x1 - 400 - vMax * t) / C.step), hi = Math.ceil((L.x2 + 200) / C.step);
    for (let i = lo; i <= hi; i++) {
      const h = hash(key + i);
      if ((h % 1000) / 1000 >= C.odds) continue;
      const cell = C.cells ? C.cells[(h >>> 10) % C.cells.length] : C.cell;
      const x = i * C.step + ((h >>> 3) % 97) / 97 * C.step * 0.5 + (vOf ? vOf(cell) : 0) * t;
      if (x < L.x1 - 300 || x > L.x2 + 300) continue;
      fn(cell, L.sx(x), h);
    }
  }
  function sprite(im, c, X, Y, size, alongW, flip) {
    // size: alto (o largo si alongW) en pantalla; pie (c[4]) apoyado en (X, Y).
    const s = alongW ? size / c[2] : size / c[3], w = c[2] * s, hh = c[3] * s;
    if (X + w < -20 || X - w > (canvas.clientWidth || 4000) + 20) return;
    if (flip) { ctx.save(); ctx.translate(X, Y); ctx.scale(-1, 1); ctx.drawImage(im, c[0], c[1], c[2], c[3], -c[4] * s, -hh, w, hh); ctx.restore(); }
    else ctx.drawImage(im, c[0], c[1], c[2], c[3], X - c[4] * s, Y - hh, w, hh);
  }
  /** Lo que está sobre la banqueta del panorama (se mueve con él cuando la cámara sube o baja). */
  function sidewalk(S, L) {
    const k = L.k * DEPTH_FAR, tree = img(STREET.tree.src), lamp = img(STREET.lamp.src), ppl = img(STREET.people.src);
    const SC0 = NS.ChaseScene;
    if (ok(tree)) streetRow(S, L, 'tree', null, (c, X) => { if (SC0) SC0.contactShadow(ctx, X, L.far - 8 * k, 26 * k, 4.2 * k, 0.55); sprite(tree, c, X, L.far - 9 * k, STREET.tree.m * k); });
    if (ok(ppl) && fxQ >= 0.75) streetRow(S, L, 'people', (c) => c[6], (c, X) => { if (SC0) SC0.contactShadow(ctx, X, L.far - 3 * k, 13 * k, 2.2 * k, 0.55); sprite(ppl, c, X, L.far - 4 * k, c[5] * k); });
    const SC = NS.ChaseScene;
    if (ok(lamp)) streetRow(S, L, 'lamp', null, (c, X) => { sprite(lamp, c, X, L.far - 1 * k, STREET.lamp.m * k); if (SC) SC.farLamp(X, L.far - 1 * k, k, STREET.lamp.m); });
  }
  /** Autos de fondo pegados a la guarnición, más chicos y con bruma: se distinguen del tráfico que estorba. */
  function farTraffic(S, L) {
    const im = img(STREET.cars.src);
    if (!ok(im) || fxQ < 0.75) return;
    const k = L.k * DEPTH_FAR * 0.72, art = hazed(im);
    const SC = NS.ChaseScene, Y = L.far + (L.near - L.far) * 0.09;   // V67: apoyan en el asfalto tras el carril 0, no en la banqueta
    ctx.save(); ctx.globalAlpha = 0.9;
    streetRow(S, L, 'cars', () => STREET.cars.v, (c, X) => {
      if (SC) SC.contactShadow(ctx, X, Y, c[5] * k * 0.52, 6 * k, 0.8); else shadow(X, Y, c[5] * k * 0.52, 6 * k);
      sprite(art, c, X, Y, c[5] * k, true, true);
      if (SC) { const s = c[5] * k / c[2], w = c[2] * s, hh = c[3] * s, front = X + c[4] * s; SC.vehicleLights(front - w * 0.04, Y - hh * 0.42, front - w * 0.96, Y - hh * 0.5, Y, 7 * k, { beam: 5 }); }
    });
    ctx.restore();
  }
  /** Copia de la hoja con menos color y luz (bruma de distancia), hecha una sola vez y no en cada cuadro. */
  let haze = null;
  function hazed(im) {
    if (haze && haze.im === im) return haze.c;
    const doc = root.document;
    if (!doc || !doc.createElement) return im;
    const c = doc.createElement('canvas'); c.width = im.naturalWidth || im.width; c.height = im.naturalHeight || im.height;
    const g = c.getContext && c.getContext('2d');
    if (!g || !c.width) return im;
    g.filter = 'saturate(0.7) brightness(0.88)'; g.drawImage(im, 0, 0);
    haze = { im, c };
    return c;
  }

  /* ---------- Calzada ---------- */
  function road(S, L, T) {
    const { W, H, far, near, k } = L, SC = NS.ChaseScene;
    // V64.4: asfalto con textura, detalles de la calle, banqueta en perspectiva y objetos por tramo (chase_scene.js).
    if (SC) { SC.road(ctx, S, L, T); farShadows(S, L); SC.ground(ctx, S, L, T); } else oldRoad(S, L, T);
    gaps(S, L, T);
  }
  /** V64.4 · Con el sol bajo (amanecer, tarde y atardecer) los árboles y faroles de la banqueta lejana tiran sombras
      largas sobre la calle. Van en la capa de la calle: los vehículos pasan por encima de ellas. */
  function farShadows(S, L) {
    const SC = NS.ChaseScene, Lt = SC && SC.light();
    if (!Lt || fxQ < 0.75) return;
    const low = Math.max(0, Math.min(1, (Lt.shLen - 0.3) / 0.25)) * Lt.sunAmt;
    if (low < 0.05) return;
    const k = L.k * DEPTH_FAR, tree = img(STREET.tree.src), lamp = img(STREET.lamp.src), gy = L.far + 1;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, L.far, L.W, L.near - L.far); ctx.clip();
    const cast = (im, c, X, size, strength) => {
      const s = size / c[3], w = c[2] * s, hh = c[3] * s;
      SC.spriteShadow(ctx, im, X, gy, c[0], c[1], c[2], c[3], -c[4] * s, -hh, w, hh, false, strength * low, 1.6);
    };
    if (ok(tree)) streetRow(S, L, 'tree', null, (c, X) => cast(tree, c, X, STREET.tree.m * k, 1.1));
    if (ok(lamp)) streetRow(S, L, 'lamp', null, (c, X) => cast(lamp, c, X, STREET.lamp.m * k, 1.3));
    ctx.restore();
  }
  /** Calzada de antes (solo si no cargó chase_scene.js). */
  function oldRoad(S, L, T) {
    const { W, H, far, near, k } = L;
    // La banqueta lejana y su guarnición vienen en el panorama; aquí empieza el asfalto.
const asphalt = cachedGrad(0,far,0,near,[[0,'#44434f'],[1,'#55545f']]);
    ctx.fillStyle = asphalt; ctx.fillRect(0, far, W, near - far);
    // Banqueta cercana y lo que queda de pantalla abajo.
    ctx.fillStyle = '#5b5b66'; ctx.fillRect(0, near, W, 14 * k);
    ctx.fillStyle = '#7c7c88'; ctx.fillRect(0, near, W, 3 * k);
    // Primer plano: terreno y barrera de contención con postes que pasan más rápido que el camino (profundidad).
    // Nada del primer plano sube sobre los carriles: no tapa el juego.
const fg = cachedGrad(0,near+14*k,0,H,[[0,'#1b1c25'],[1,'#0c0d12']]);
    ctx.fillStyle = fg; ctx.fillRect(0, near + 14 * k, W, H * 2);
    const rail = near + 34 * k;
    ctx.fillStyle = '#8b95a3'; ctx.fillRect(0, rail, W, 7 * k);
    ctx.fillStyle = '#5d6672'; ctx.fillRect(0, rail + 7 * k, W, 3 * k);
    const par = 1.3, step = 240, base = (S.cam.x + 150) * par;
    for (let x = Math.floor((L.x1 * par) / step) * step; x < L.x2 * par + step; x += step) {
      const sxp = (W * (L.portrait ? 0.24 : 0.22)) + (x - base) * k;
      if (sxp < -20 || sxp > W + 20) continue;
      ctx.fillStyle = '#3c424b'; ctx.fillRect(sxp - 3 * k, rail - 4 * k, 6 * k, 30 * k);
    }
    // V58.8.30: manchas, parches y grietas del asfalto (fijos en el mundo): se ven pasar con la velocidad.
    for (let x = Math.floor(L.x1 / 150) * 150; x < L.x2; x += 150) {
      const h1 = hash('as' + x);
      if (h1 % 4 === 0) continue;
      const ly = ((h1 >>> 4) % 260) / 100 - 0.05, w = (26 + (h1 >>> 8) % 70) * k * L.laneS(ly), yy = L.laneY(ly) + 26 * k * L.laneS(ly) - (8 + (h1 >>> 12) % 14) * k;
      const sxp = L.sx(x + (h1 >>> 16) % 90);
      if (h1 % 7 === 1) { ctx.strokeStyle = 'rgba(20,20,26,0.35)'; ctx.lineWidth = 1.4 * k; ctx.beginPath(); ctx.moveTo(sxp, yy); ctx.lineTo(sxp + w * 0.4, yy - 3 * k); ctx.lineTo(sxp + w * 0.7, yy + 2 * k); ctx.lineTo(sxp + w, yy - 1 * k); ctx.stroke(); }
      else { ctx.fillStyle = h1 % 5 === 2 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.11)'; ctx.beginPath(); ctx.ellipse(sxp, yy, w, (2 + (h1 >>> 20) % 3) * k, 0, 0, 7); ctx.fill(); }
    }
    // Líneas de carril.
    ctx.fillStyle = 'rgba(240,240,220,0.75)';
    const dash = 90, gapW = 70, per = dash + gapW;
    for (const b of [0.35, 0.65]) {
      const y = far + (near - far) * b;
      const start = Math.floor(L.x1 / per) * per;
      for (let x = start; x < L.x2; x += per) ctx.fillRect(L.sx(x), y - 1.5 * k, dash * k, 3 * k);
    }
  }
  /** Zanjas de la obra y la barranca final. */
  function gaps(S, L, T) {
    const { W, H, far, near, k } = L;
    for (const g of S.course.gaps) {
      if (g.x2 < L.x1 || g.x1 > L.x2) continue;
      const a = L.sx(g.x1), b = L.sx(g.x2);
      if (g.finale) {
        // Barranca: paredes de roca y, abajo, el agua de la presa (a WATER_Z bajo la calzada).
        const wy = L.laneY(2) + 26 * k + (-S.WATER_Z) * k * 0.55;
        const sky = ctx.createLinearGradient(0, far - 16 * k, 0, wy);
        sky.addColorStop(0, '#1b2140'); sky.addColorStop(0.6, '#13203a'); sky.addColorStop(1, '#0c2a3e');
        ctx.fillStyle = sky; ctx.fillRect(a, far - 16 * k, Math.max(0, b - a + W), wy - far + 16 * k);
        ctx.fillStyle = '#2a2230'; ctx.beginPath(); ctx.moveTo(a, far); ctx.lineTo(a + 60 * k, wy); ctx.lineTo(a, wy); ctx.closePath(); ctx.fill();
        const wg = ctx.createLinearGradient(0, wy, 0, wy + H);
        wg.addColorStop(0, '#1f6f8c'); wg.addColorStop(0.2, '#0f4a63'); wg.addColorStop(1, '#06202c');
        ctx.fillStyle = wg; ctx.fillRect(a, wy, Math.max(0, b - a + W), H * 2);
        ctx.strokeStyle = 'rgba(170,230,255,0.35)'; ctx.lineWidth = 2;
        for (let i = 0; i < 10; i++) { const yy = wy + 8 + i * 9 * k, sh = (T * 40 + i * 37) % 140; ctx.beginPath(); ctx.moveTo(a + sh, yy); ctx.lineTo(a + sh + 50 * k, yy); ctx.stroke(); }
        // Borde del puente roto.
        ctx.fillStyle = '#3b3b46'; ctx.fillRect(a - 10 * k, far - 16 * k, 10 * k, near - far + 30 * k);
        ctx.fillStyle = '#b8873a'; for (let i = 0; i < 6; i++) ctx.fillRect(a - 4 * k, far + i * (near - far) / 6, 18 * k, 3 * k);
        continue;
      }
      const trench = ctx.createLinearGradient(0, far, 0, near + 14 * k);
      trench.addColorStop(0, '#0d0a08'); trench.addColorStop(1, '#2a1b10');
      ctx.fillStyle = trench; ctx.fillRect(a, far - 2, b - a, near - far + 16 * k);
      // Varilla y cinta de precaución en los bordes.
      ctx.strokeStyle = '#7d5a3a'; ctx.lineWidth = 2 * k;
      for (let x = a + 12 * k; x < b - 6; x += 22 * k) { ctx.beginPath(); ctx.moveTo(x, near + 10 * k); ctx.lineTo(x + 6 * k, far + 20 * k); ctx.stroke(); }
      for (const e of [a, b]) stripes(e - 4 * k, far - 18 * k, 8 * k, near - far + 34 * k);
    }
  }
  function stripes(x, y, w, h) {
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.fillStyle = '#f2c230'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#1a1a1a';
    for (let yy = y - w; yy < y + h; yy += w * 2) { ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy + w); ctx.lineTo(x + w, yy + 2 * w); ctx.lineTo(x, yy + w); ctx.fill(); }
    ctx.restore();
  }

  /* ---------- Objetos del camino ---------- */
  function drawStatic(s, L, T) {
    if (s.kind === 'sign') {
      // V66: poste de ~2,8 m y tablero de ~3,3 × 1,4 m (antes 150 u de ancho: casi un coche).
      const x = L.sx(s.x), y = L.far - 16 * L.k, k = L.k;
      ctx.fillStyle = '#2c2c36'; ctx.fillRect(x - 3 * k, y - 105 * k, 6 * k, 105 * k);
      ctx.fillStyle = '#f2c230'; ctx.strokeStyle = '#1a1a1a'; ctx.lineWidth = 3 * k;
      rr(x - 62 * k, y - 132 * k, 124 * k, 54 * k, 6 * k); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1a1a1a'; ctx.font = '900 ' + Math.round(12 * k) + 'px system-ui,sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('OBRA · RAMPA', x, y - 114 * k);
      ctx.font = '900 ' + Math.round(15 * k) + 'px system-ui,sans-serif';
      ctx.fillText(s.ramps.map((l) => ['↑ ARRIBA', '→ CENTRO', '↓ ABAJO'][l]).join('  '), x, y - 92 * k);
      ctx.textAlign = 'left';
      return;
    }
    if (s.got) return;
    const sc = L.laneScale(s.lane), k = L.k * sc, x = L.sx(s.x), y = L.laneY(s.lane) + 26 * L.k * sc - (s.z || 0) * L.k * 0.55;
    const SC = NS.ChaseScene;
    switch (s.kind) {
      case 'ramp': {
        // V64.4 · Rampa de lámina: superficie antiderrapante vista desde arriba, costado con armadura y remaches, franja de
        // precaución en la orilla y su sombra.
        const len = (s.big ? 190 : 130) * k, hh = (s.big ? 46 : 30) * k, dz = 12 * k, x0 = x - len / 2, x1 = x + len / 2;
        if (SC) {
          SC.contactShadow(ctx, x + len * 0.12, y, len * 0.62, 6 * k, 0.6);
          SC.castShadow(ctx, x, y, () => { ctx.fillStyle = '#000'; ctx.beginPath(); ctx.moveTo(-len / 2, 0); ctx.lineTo(len / 2, -hh); ctx.lineTo(len / 2, 0); ctx.closePath(); ctx.fill(); }, 1);
        }
        const tg = ctx.createLinearGradient(0, y - hh - dz, 0, y);
        tg.addColorStop(0, '#a3a9b1'); tg.addColorStop(1, '#5a5f66');
        ctx.fillStyle = tg; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y - hh); ctx.lineTo(x1, y - hh - dz); ctx.lineTo(x0, y - dz); ctx.closePath(); ctx.fill();
        ctx.save(); ctx.clip();
        const slope = hh / len;
        for (let i = 0; i * 9 * k < len; i++) {
          for (let j = 0; j < 3; j++) {
            const px = x0 + (i + (j % 2) * 0.5) * 9 * k, py = y - (px - x0) * slope - (2.5 + j * 3.6) * k;
            ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(px, py - 0.8 * k, 4 * k, Math.max(1, 0.9 * k));
            ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(px, py + 0.2 * k, 4 * k, Math.max(1, 0.8 * k));
          }
        }
        ctx.restore();
        ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(x1 - 1.5 * k, y - hh - dz, 1.5 * k, dz);
        // Costado.
        const sg = ctx.createLinearGradient(0, y - hh, 0, y);
        sg.addColorStop(0, '#4a4f57'); sg.addColorStop(1, '#25282d');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y - hh); ctx.lineTo(x1, y); ctx.closePath(); ctx.fill();
        ctx.save(); ctx.clip();
        ctx.strokeStyle = 'rgba(150,158,168,0.45)'; ctx.lineWidth = Math.max(1, 1.6 * k);
        ctx.beginPath();
        for (let i = 1; i < 5; i++) { const px = x0 + len * i / 5; ctx.moveTo(px, y); ctx.lineTo(px, y - hh * i / 5); }
        for (let i = 1; i < 5; i++) { const pa = x0 + len * i / 5, pb = x0 + len * (i + 1) / 5; ctx.moveTo(pa, y); ctx.lineTo(pb, y - hh * (i + 1) / 5); }
        ctx.stroke();
        ctx.fillStyle = 'rgba(210,214,220,0.6)';
        for (let i = 1; i < 10; i++) { ctx.beginPath(); ctx.arc(x0 + len * i / 10, y - 3 * k, 1.1 * k, 0, 7); ctx.fill(); }
        ctx.restore();
        ctx.save(); ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y - hh); ctx.lineTo(x1, y - hh + 6 * k); ctx.lineTo(x0 + 14 * k, y); ctx.closePath(); ctx.clip();
        ctx.fillStyle = '#f2c230'; ctx.fillRect(x0, y - hh, len, hh);
        ctx.fillStyle = '#1a1a1a'; for (let i = -2; i < 12; i++) ctx.fillRect(x0 + i * 20 * k, y - hh, 9 * k, hh);
        ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = Math.max(1, 1.1 * k);
        ctx.beginPath(); ctx.moveTo(x0, y - dz); ctx.lineTo(x1, y - hh - dz); ctx.stroke();
        // Flechas que invitan a subir.
        const pulse = 0.5 + 0.5 * Math.sin(T * 8);
        ctx.fillStyle = 'rgba(255,240,140,' + (0.45 + pulse * 0.45) + ')';
        for (let i = 0; i < 3; i++) { const ax = x0 - (40 + i * 26) * k; chevron(ax, y - 6 * k, 9 * k); }
        if (SC) for (let i = 0; i < 3; i++) SC.addGlow(x0 - (42 + i * 26) * k, y - 6 * k, 14 * k, 9 * k, [255, 236, 130], 0.3 * pulse * SC.light().night);
        break;
      }
      case 'cone': {
        // Cono de hule: base, cuerpo con volumen y dos franjas reflejantes que siguen la curva.
        const h = 28 * k, rb = 9.5 * k, rt = 2.2 * k, yb = y - 3 * k;   // V66: cono de 0,74 m (28 u)
        if (SC) {
          SC.contactShadow(ctx, x, y - 1 * k, 16 * k, 4 * k, 0.75);
          SC.castShadow(ctx, x, y, () => { ctx.fillStyle = '#000'; ctx.beginPath(); ctx.moveTo(-rb, 0); ctx.lineTo(0, -h); ctx.lineTo(rb, 0); ctx.closePath(); ctx.fill(); }, 0.9);
        }
        ctx.fillStyle = '#2b1b13'; ctx.beginPath(); ctx.moveTo(x - 14 * k, y); ctx.lineTo(x + 14 * k, y); ctx.lineTo(x + 11 * k, y - 4.5 * k); ctx.lineTo(x - 11 * k, y - 4.5 * k); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x - 11 * k, y - 4.5 * k, 22 * k, Math.max(1, 0.8 * k));
        const body = ctx.createLinearGradient(x - rb, 0, x + rb, 0);
        body.addColorStop(0, '#b53a0c'); body.addColorStop(0.28, '#ffa060'); body.addColorStop(0.55, '#ff6a1f'); body.addColorStop(1, '#9a300a');
        ctx.fillStyle = body;
        ctx.beginPath(); ctx.moveTo(x - rb, yb); ctx.lineTo(x - rt, y - h); ctx.quadraticCurveTo(x, y - h - 1.8 * k, x + rt, y - h); ctx.lineTo(x + rb, yb); ctx.quadraticCurveTo(x, yb + 3 * k, x - rb, yb); ctx.fill();
        const at = (t) => [rb + (rt - rb) * t, yb - (h - 3 * k) * t];
        const white = ctx.createLinearGradient(x - rb, 0, x + rb, 0);
        white.addColorStop(0, '#9b9b96'); white.addColorStop(0.3, '#ffffff'); white.addColorStop(1, '#8a8a86');
        ctx.fillStyle = white;
        for (const [a, b] of [[0.32, 0.45], [0.6, 0.7]]) {
          const [r0, y0] = at(a), [r1, y1] = at(b);
          ctx.beginPath(); ctx.moveTo(x - r0, y0); ctx.quadraticCurveTo(x, y0 + r0 * 0.4, x + r0, y0); ctx.lineTo(x + r1, y1); ctx.quadraticCurveTo(x, y1 + r1 * 0.4, x - r1, y1); ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x - rb * 0.42, y - h * 0.82, Math.max(1, 1.4 * k), h * 0.62);
        break;
      }
      case 'barrier': {
        // Valla de obra: tablas con franjas, patas de fierro y la lámpara que destella (con su luz de verdad).
        const on = Math.floor(T * 3) % 2 === 1, bk = k * 0.74, w = 34 * bk;   // V66: valla de ~1,0 m con lámpara (antes ~1,4 m)
        if (SC) {
          SC.contactShadow(ctx, x, y - 1 * bk, 40 * bk, 4.5 * bk, 0.6);
          SC.castShadow(ctx, x, y, () => { ctx.fillStyle = '#000'; ctx.fillRect(-w, -36 * bk, w * 2, 22 * bk); ctx.fillRect(-30 * bk, -14 * bk, 4 * bk, 14 * bk); ctx.fillRect(26 * bk, -14 * bk, 4 * bk, 14 * bk); }, 0.85);
        }
        for (const lx of [-29, 27]) {
          const lg = ctx.createLinearGradient(x + (lx - 2) * bk, 0, x + (lx + 3) * bk, 0);
          lg.addColorStop(0, '#55595f'); lg.addColorStop(1, '#1c1e22');
          ctx.fillStyle = lg; ctx.fillRect(x + (lx - 2) * bk, y - 40 * bk, 5 * bk, 40 * bk);
          ctx.fillStyle = '#1b1c20'; ctx.fillRect(x + (lx - 6) * bk, y - 3 * bk, 13 * bk, 3 * bk);
        }
        for (const [top, hgt] of [[-36, 12], [-20, 9]]) {
          const by = y + top * bk, bh = hgt * bk;
          ctx.save(); ctx.beginPath(); ctx.rect(x - w, by, w * 2, bh); ctx.clip();
          ctx.fillStyle = '#f4f2ea'; ctx.fillRect(x - w, by, w * 2, bh);
          ctx.fillStyle = '#ee5a17';
          for (let sx = -w - bh; sx < w + bh; sx += 13 * bk) { ctx.beginPath(); ctx.moveTo(x + sx, by + bh); ctx.lineTo(x + sx + 6.5 * bk, by + bh); ctx.lineTo(x + sx + 6.5 * bk + bh, by); ctx.lineTo(x + sx + bh, by); ctx.closePath(); ctx.fill(); }
          const sh = ctx.createLinearGradient(0, by, 0, by + bh);
          sh.addColorStop(0, 'rgba(255,255,255,0.3)'); sh.addColorStop(0.25, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.3)');
          ctx.fillStyle = sh; ctx.fillRect(x - w, by, w * 2, bh);
          ctx.restore();
          ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x - w, by + bh, w * 2, Math.max(1, 1.2 * bk));
        }
        ctx.fillStyle = '#222428'; ctx.fillRect(x - 4 * bk, y - 44 * bk, 8 * bk, 7 * bk);
        const lens = ctx.createRadialGradient(x - 1.5 * bk, y - 48 * bk, 0.5, x, y - 47 * bk, 6 * bk);
        lens.addColorStop(0, on ? '#fff6c8' : '#b8862c'); lens.addColorStop(1, on ? '#ffa21c' : '#5c3a0e');
        ctx.fillStyle = lens; ctx.beginPath(); ctx.arc(x, y - 47 * bk, 5.5 * bk, Math.PI, 0); ctx.lineTo(x + 5.5 * bk, y - 44 * bk); ctx.lineTo(x - 5.5 * bk, y - 44 * bk); ctx.closePath(); ctx.fill();
        if (SC && on) { const nt = SC.light().night; SC.addGlow(x, y - 47 * bk, 26 * bk, 26 * bk, [255, 178, 50], 0.35 + 0.4 * nt); SC.addGlow(x, y - 1 * bk, 40 * bk, 6 * bk, [255, 178, 50], 0.35 * nt); }
        else if (!SC && on) glow(x, y - 47 * bk, 22 * bk, 'rgba(255,180,60,0.55)');
        break;
      }
      case 'oil': {
        // Mancha de aceite: forma irregular, tornasol que se mueve con la luz y un brillo.
        const rx = 52 * k, ry = 10 * k, cy = y - 3 * k;
        ctx.save();
        ctx.fillStyle = 'rgba(8,8,14,0.9)';
        ctx.beginPath();
        ctx.ellipse(x, cy, rx, ry, 0, 0, 7);
        ctx.ellipse(x - rx * 0.52, cy + ry * 0.3, rx * 0.42, ry * 0.75, 0, 0, 7);
        ctx.ellipse(x + rx * 0.55, cy - ry * 0.25, rx * 0.38, ry * 0.68, 0, 0, 7);
        ctx.ellipse(x + rx * 0.95, cy + ry * 0.5, rx * 0.12, ry * 0.3, 0, 0, 7);
        ctx.fill();
        ctx.clip();
        const ph = Math.sin(T * 1.4 + s.x * 0.01) * 16 * k, ir = ctx.createLinearGradient(x - rx + ph, cy - ry, x + rx + ph, cy + ry);
        ir.addColorStop(0, 'rgba(255,40,200,0)'); ir.addColorStop(0.18, 'rgba(255,60,200,0.4)'); ir.addColorStop(0.34, 'rgba(70,200,255,0.38)');
        ir.addColorStop(0.5, 'rgba(120,255,140,0.3)'); ir.addColorStop(0.66, 'rgba(255,220,70,0.34)'); ir.addColorStop(0.82, 'rgba(255,70,170,0.36)'); ir.addColorStop(1, 'rgba(60,80,255,0.1)');
        ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = ir; ctx.fillRect(x - rx * 1.2, cy - ry * 1.6, rx * 2.4, ry * 3.2);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(x + rx * 0.1, cy + ry * 0.2, rx * 0.55, ry * 0.45, 0, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.32)'; ctx.beginPath(); ctx.ellipse(x - rx * 0.25, cy - ry * 0.5, rx * 0.34, ry * 0.14, 0, 0, 7); ctx.fill();
        ctx.restore();
        break;
      }
      case 'nitro': {
        // Tanque de nitro: cilindro de metal azul, válvula de cromo, etiqueta con rayo, destellos alrededor.
        const bob = Math.sin(T * 5 + s.x) * 2 * k, cy = y - 21 * k + bob, w = 10.5 * k, h = 30 * k;   // V67: botella apoyada en el carril
        if (SC) { SC.contactShadow(ctx, x, y - 1 * k, 15 * k * (1 + bob / (16 * k)), 4 * k, 0.55); SC.addGlow(x, cy, 38 * k, 38 * k, [90, 220, 255], 0.55); }
        else glow(x, cy, 30 * k, 'rgba(90,220,255,0.55)');
        glow(x, cy, 26 * k, 'rgba(90,220,255,0.3)');
        ctx.save(); ctx.translate(x, cy); ctx.rotate(Math.sin(T * 2.2 + s.x) * 0.14);
        const bodyG = ctx.createLinearGradient(-w, 0, w, 0);
        bodyG.addColorStop(0, '#08305f'); bodyG.addColorStop(0.22, '#5cc0ff'); bodyG.addColorStop(0.42, '#1f7fd6'); bodyG.addColorStop(0.84, '#0b4588'); bodyG.addColorStop(1, '#041f40');
        ctx.fillStyle = bodyG; rr(-w, -h / 2, w * 2, h, w * 0.85); ctx.fill();
        const chrome = ctx.createLinearGradient(-6 * k, 0, 6 * k, 0);
        chrome.addColorStop(0, '#6d737b'); chrome.addColorStop(0.35, '#ffffff'); chrome.addColorStop(0.6, '#aeb5bd'); chrome.addColorStop(1, '#50555c');
        ctx.fillStyle = chrome; ctx.fillRect(-3.5 * k, -h / 2 - 5 * k, 7 * k, 6 * k); ctx.fillRect(-6.5 * k, -h / 2 - 7.5 * k, 13 * k, 3 * k);
        ctx.fillStyle = '#e8402f'; ctx.beginPath(); ctx.arc(5.5 * k, -h / 2 - 6 * k, 2.6 * k, 0, 7); ctx.fill();
        const lab = ctx.createLinearGradient(-w, 0, w, 0);
        lab.addColorStop(0, '#9aa3ad'); lab.addColorStop(0.3, '#ffffff'); lab.addColorStop(1, '#8e97a1');
        ctx.fillStyle = lab; ctx.fillRect(-w, -5 * k, w * 2, 11 * k);
        ctx.fillStyle = '#ffd23c'; ctx.strokeStyle = '#3a2a00'; ctx.lineWidth = Math.max(1, 0.9 * k);
        ctx.beginPath(); ctx.moveTo(1.5 * k, -4.5 * k); ctx.lineTo(-4 * k, 1.2 * k); ctx.lineTo(-0.6 * k, 1.2 * k); ctx.lineTo(-2.2 * k, 5.5 * k); ctx.lineTo(4 * k, -1 * k); ctx.lineTo(0.6 * k, -1 * k); ctx.lineTo(2.4 * k, -4.5 * k); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(-w * 0.55, -h / 2 + 4 * k, Math.max(1, 1.8 * k), h - 8 * k);
        ctx.restore();
        for (let i = 0; i < 2; i++) {
          const a = T * 2.6 + i * Math.PI + s.x, tw = 0.5 + 0.5 * Math.sin(T * 9 + i * 2);
          sparkle(x + Math.cos(a) * 19 * k, cy + Math.sin(a) * 9 * k, (2 + 2.5 * tw) * k, 'rgba(200,246,255,' + (0.4 + 0.6 * tw) + ')');
        }
        break;
      }
      case 'repair': {
        // Caja de herramientas verde con su cruz: repara la moto.
        const bob = Math.sin(T * 5 + s.x) * 4 * k, cy = y - 32 * k + bob;
        if (SC) { SC.contactShadow(ctx, x, y - 1 * k, 17 * k * (1 + bob / (16 * k)), 4 * k, 0.55); SC.addGlow(x, cy, 36 * k, 36 * k, [120, 255, 150], 0.5); }
        else glow(x, cy, 30 * k, 'rgba(120,255,140,0.5)');
        glow(x, cy, 24 * k, 'rgba(120,255,140,0.28)');
        ctx.save(); ctx.translate(x, cy); ctx.rotate(Math.sin(T * 2 + s.x) * 0.08);
        ctx.strokeStyle = '#d8dde2'; ctx.lineWidth = Math.max(1, 2.4 * k); ctx.beginPath(); ctx.arc(0, -10 * k, 6 * k, Math.PI, 0); ctx.stroke();
        ctx.fillStyle = '#3fbf62'; ctx.beginPath(); ctx.moveTo(-14 * k, -9 * k); ctx.lineTo(14 * k, -9 * k); ctx.lineTo(11.5 * k, -13 * k); ctx.lineTo(-11.5 * k, -13 * k); ctx.closePath(); ctx.fill();
        const bg = ctx.createLinearGradient(0, -9 * k, 0, 11 * k);
        bg.addColorStop(0, '#35a956'); bg.addColorStop(1, '#14632d');
        ctx.fillStyle = bg; rr(-14 * k, -9 * k, 28 * k, 20 * k, 2.5 * k); ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-14 * k, -3 * k, 28 * k, 1.2 * k);
        ctx.fillStyle = '#c9ced4'; ctx.fillRect(-11 * k, -4 * k, 3 * k, 3 * k); ctx.fillRect(8 * k, -4 * k, 3 * k, 3 * k);
        ctx.fillStyle = '#f4fff6'; ctx.fillRect(-2.2 * k, -1 * k, 4.4 * k, 11 * k); ctx.fillRect(-5.5 * k, 2.3 * k, 11 * k, 4.4 * k);
        ctx.fillStyle = 'rgba(255,255,255,0.4)'; ctx.fillRect(-12.5 * k, -8 * k, Math.max(1, 1.4 * k), 17 * k);
        ctx.restore();
        sparkle(x + 15 * k, cy - 14 * k, (2 + 2 * (0.5 + 0.5 * Math.sin(T * 7 + s.x))) * k, 'rgba(220,255,225,0.85)');
        break;
      }
      case 'gem': {
        // Gema tallada que gira: corona, pabellón y destello.
        const bob = Math.sin(T * 6 + s.x) * 4 * k, gy = y - 31 * k + bob, spin = Math.cos(T * 3 + s.x), sx = Math.max(0.22, Math.abs(spin)), flip = spin < 0;
        if (SC) { SC.contactShadow(ctx, x, y - 1 * k, 12 * k * (1 + bob / (16 * k)), 3.5 * k, 0.5); SC.addGlow(x, gy, 30 * k, 30 * k, [255, 120, 220], 0.5); }
        else glow(x, gy, 24 * k, 'rgba(255,120,220,0.5)');
        glow(x, gy, 20 * k, 'rgba(255,120,220,0.3)');
        ctx.save(); ctx.translate(x, gy); ctx.scale(sx * k * 0.95, k * 0.95);
        const L1 = flip ? '#c2188f' : '#ffb0e8', R1 = flip ? '#ffb0e8' : '#c2188f', L2 = flip ? '#8a0f66' : '#ff7fd6', R2 = flip ? '#ff7fd6' : '#8a0f66';
        const face = (pts, c) => { ctx.fillStyle = c; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill(); };
        const T1 = [-5, -10], T2 = [5, -10], G1 = [-11, -4], G2 = [-4, -4], G3 = [4, -4], G4 = [11, -4], C = [0, 12];
        face([T1, T2, G3, G2], '#ffd6f4'); face([T1, G2, G1], L1); face([T2, G4, G3], R1);
        face([G1, G2, C], L2); face([G2, G3, C], '#ff5fcf'); face([G3, G4, C], R2);
        ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(G1[0], G1[1]); ctx.lineTo(G4[0], G4[1]); ctx.stroke();
        ctx.restore();
        const tw = Math.max(0, Math.sin(T * 2.4 + s.x * 0.37));
        if (tw > 0.75) sparkle(x - 3 * k * sx, gy - 7 * k, (tw - 0.75) * 4 * 6 * k, 'rgba(255,255,255,0.95)');
        break;
      }
      case 'barrel_fuel': {
        glow(x, y - 22 * k, 32 * k, 'rgba(255,95,45,0.45)');
        ctx.fillStyle = '#b91c1c'; rr(x - 13 * k, y - 38 * k, 26 * k, 36 * k, 4 * k); ctx.fill();
        ctx.fillStyle = '#facc15'; ctx.fillRect(x - 13 * k, y - 25 * k, 26 * k, 8 * k);
        ctx.strokeStyle = '#18181b'; ctx.lineWidth = 2 * k; ctx.strokeRect(x - 13 * k, y - 38 * k, 26 * k, 36 * k);
        ctx.fillStyle = '#fffbeb'; ctx.font = '900 ' + Math.round(12 * k) + 'px system-ui,sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('🔥', x, y - 16 * k); ctx.textAlign = 'left';
        break;
      }
      default: break;
    }
  }
  /** Destello de cuatro puntas (pickups y brillos). */
  function sparkle(x, y, r, c) {
    if (r < 0.5) return;
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.22, y - r * 0.22); ctx.lineTo(x + r, y); ctx.lineTo(x + r * 0.22, y + r * 0.22);
    ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.22, y + r * 0.22); ctx.lineTo(x - r, y); ctx.lineTo(x - r * 0.22, y - r * 0.22); ctx.closePath(); ctx.fill();
  }
  function chevron(x, y, s) { ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x + s * 0.4, y); ctx.lineTo(x - s, y + s); ctx.lineTo(x - s * 0.4, y); ctx.closePath(); ctx.fill(); }
  function glow(x, y, r, c) { const q=v=>Math.round(v/8)*8,key='glow|'+q(x)+'|'+q(y)+'|'+q(r)+'|'+c;let g=gradCache.get(key);if(!g){g=ctx.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,c);g.addColorStop(1,'rgba(0,0,0,0)');if(gradCache.size>160)gradCache.clear();gradCache.set(key,g);}ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);}
  function rr(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); }

  /* ---------- Vehículos ----------
     V64.4: cada vehículo proyecta su sombra según el sol (silueta de su arte o su caja), tiene sombra de contacto suave y,
     desde el atardecer, faros, calaveras y torretas en la pasada de luces. El tráiler, la camioneta y la moto de Los
     Zopilotes (sin arte aportado) se dibujan con más detalle: lámina, remaches, cromo, vidrio con reflejo y luces. */
  function wheel(x, y, r, T, v, rim) {
    ctx.fillStyle = '#121216'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.09)'; ctx.lineWidth = Math.max(1, r * 0.1); ctx.beginPath(); ctx.arc(x, y, r * 0.83, 0, 7); ctx.stroke();
    const rg = ctx.createRadialGradient(x - r * 0.18, y - r * 0.22, 0, x, y, r * 0.6);
    rg.addColorStop(0, rim || '#d2d6dd'); rg.addColorStop(1, '#565b64');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(x, y, r * 0.58, 0, 7); ctx.fill();
    ctx.strokeStyle = '#2a2d34'; ctx.lineWidth = Math.max(1, r * 0.12);
    const a = (T * v / Math.max(8, r * 6)) % (Math.PI * 2);
    ctx.beginPath();
    for (let i = 0; i < 5; i++) { const q = a + i * 1.2566; ctx.moveTo(x + Math.cos(q) * r * 0.17, y + Math.sin(q) * r * 0.17); ctx.lineTo(x + Math.cos(q) * r * 0.54, y + Math.sin(q) * r * 0.54); }
    ctx.stroke();
    ctx.fillStyle = '#2a2d34'; ctx.beginPath(); ctx.arc(x, y, r * 0.16, 0, 7); ctx.fill();
  }
  function car(f, L, T, S) {
    const K = NS.Chase.KIND[f.kind], sc = L.laneScale(f.ly), k = L.k * sc;
    const len = K.len * k, h = K.h * k;
    const x = L.sx(f.x), ground = L.laneY(f.ly) + 26 * L.k * sc;
    const SC = NS.ChaseScene, zpx = (f.z || 0) * L.k * 0.55, lift = Math.min(1, zpx / (140 * k));
    if (SC) SC.contactShadow(ctx, x, ground, len * 0.56 * (1 - 0.45 * lift), 9 * k * (1 - 0.4 * lift), 1 - 0.6 * lift);
    else shadow(x, ground, len * 0.55, 8 * k);
    const spinDead = () => { if (f.dead) ctx.rotate(Math.sin(f.spin) * 0.35); };
    // Lo de después del cuerpo (en coordenadas del mundo): restos, luces, aturdido y aviso de ataque.
    const after = (top, lights) => {
      if (f.dead) { wreckFx(x, ground, len, h, k, T, f.x); return; }
      if (lights && SC) lights();
      if (f.state === 'stunned' || f.state === 'dizzy') stars(x, top - 4 * k, k, T);
      if (!f.civil) telegraph(f, L, T, x, top, k);
    };
    if (f.kind === 'moto') {
      if (SC) SC.castShadow(ctx, x, ground, () => { ctx.fillStyle = '#000'; rr(-len / 2, -h * 0.95, len, h * 0.95, 14 * k); ctx.fill(); });
      ctx.save(); ctx.translate(x, ground); spinDead(); moto(f, k, T, len); ctx.restore();
      after(ground - len * 0.92, () => SC.vehicleLights(x + len * 0.46, ground - len * 0.45, x - len * 0.46, ground - len * 0.43, ground, 7 * k));
      return;
    }
    if (RIDERS[f.kind]) {
      const fr = riderInfo(f, k, T, S);
      if (SC && fr.im) SC.spriteShadow(ctx, fr.im, x, ground, 0, 0, fr.iw, fr.ih, -fr.ax * fr.s, -fr.gy * fr.s, fr.R.box.w * fr.s, fr.R.box.h * fr.s);
      ctx.save(); ctx.translate(x, ground); spinDead(); rider(f, k, T, S, fr); ctx.restore();
      after(ground - K.h * k - 6 * k, () => SC.vehicleLights(x + fr.R.box.w * fr.s * 0.42, ground - h * 0.46, x - fr.R.box.w * fr.s * 0.42, ground - h * 0.4, ground, 8 * k));
      return;
    }
    if (f.kind === 'truck' && ok(img(VEH_ART.truck.src))) {
      const vim = img(VEH_ART.truck.src);
      let w = len, ih = w * (vim.naturalHeight || vim.height) / (vim.naturalWidth || vim.width);
      const bob = f.dead ? 0 : Math.sin(T * 13 + f.x * 0.01) * 0.5 * k;
      if (SC) SC.spriteShadow(ctx, vim, x, ground, 0, 0, vim.naturalWidth || vim.width, vim.naturalHeight || vim.height, -w / 2, -ih, w, ih, true);
      ctx.save(); ctx.translate(x, ground); spinDead();
      ctx.drawImage(vim, -w / 2, -ih + bob, w, ih);
      // Puertas traseras (izquierda): resplandor de carga cuando se abren, como en el procedural.
      const open = f.doors || 0;
      if (open > 0.05 && !f.dead) {
        const pulse = 0.5 + 0.5 * Math.sin(T * 12);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        glow(-w / 2 + 6 * k, -ih * 0.52, 60 * k * open, 'rgba(255,214,120,' + (0.3 + 0.3 * pulse) + ')');
        ctx.fillStyle = 'rgba(255,230,160,' + (0.5 * open) + ')';
        ctx.fillRect(-w / 2, -ih * 0.94, 10 * k * open, ih * 0.82);
        ctx.restore();
      }
      if (f.dead) smoke(0, -h, k, T, f.x);
      ctx.restore();
      after(ground - h - 22 * k, () => truckLights(f, x, ground, len, h, k, T));
      return;
    }
    if (f.kind === 'truck') {
      if (SC) SC.castShadow(ctx, x, ground, () => { ctx.fillStyle = '#000'; ctx.fillRect(-len / 2, -h * 1.04, len * 0.77, h * 1.04); rr(len * 0.27, -h * 0.98, len * 0.24, h * 0.98, 10 * k); ctx.fill(); });
      ctx.save(); ctx.translate(x, ground); spinDead(); truck(f, k, len, h, T, S); ctx.restore();
      after(ground - h - 22 * k, () => truckLights(f, x, ground, len, h, k, T));
      return;
    }
    if (DUEL_ART[f.kind]) {
      const fr = duelInfo(f, k, T, L), r = fr.fr;
      if (SC && fr.im) SC.spriteShadow(ctx, fr.im, x, ground, r[0], r[1], r[2], r[3], -fr.ax * fr.s, -fr.gy * fr.s - fr.z, r[2] * fr.s, r[3] * fr.s, false, 1 - 0.5 * lift);
      ctx.save(); ctx.translate(x, ground); spinDead(); duelBoss(f, k, T, L, fr); ctx.restore();
      after(ground - h - zpx - 10 * k, () => SC.vehicleLights(x + len * 0.5, ground - zpx - h * 0.42, x - len * 0.46, ground - zpx - h * 0.4, ground, 9 * k));
      return;
    }
    const VA = VEH_ART[f.kind], vim = VA ? img(VA.src) : null;
    if (VA && ok(vim)) {
      /* V66: el arte manda en el largo (KIND.len), pero su alto es de caricatura (el vocho mide 0,54 de alto por
         ancho: a 152 u serían 85 u de techo, más que Sofía). Se topa el alto a 1,3 × KIND.h encogiendo parejo
         (sin aplastar): el vocho y el taxi quedan algo más cortos y con el techo donde va. */
      let w = len * VA.w, ih = w * (vim.naturalHeight || vim.height) / (vim.naturalWidth || vim.width);
      const maxH = (K.h || 0) * k * 1.3;
      if (maxH > 0 && ih > maxH) { const fH = maxH / ih; w *= fH; ih *= fH; }
      const bob = f.dead ? 0 : Math.sin(T * 17 + f.x * 0.013) * 0.6 * k;   // la carrocería vibra un poco sobre el piso
      const top = -ih * (1 - VA.foot);
      if (SC) SC.spriteShadow(ctx, vim, x, ground, 0, 0, vim.naturalWidth || vim.width, vim.naturalHeight || vim.height, -w / 2, top, w, ih, true);
      ctx.save(); ctx.translate(x, ground); spinDead();
      ctx.save(); if (VA.flip !== false) ctx.scale(-1, 1); ctx.drawImage(vim, -w / 2, top + bob, w, ih); ctx.restore();
      const bx = VA.bar ? VA.bar[0] * w : 0, by = VA.bar ? -ih * VA.bar[1] + bob : 0, on = Math.floor(T * 8) % 2;
      if (f.kind === 'patrol' && !f.dead) {
        // Torreta: el arte la trae encendida fija; encima alterna rojo y azul.
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        glow(bx - 10 * k, by, 40 * k, on ? 'rgba(255,40,60,0.55)' : 'rgba(40,100,255,0.35)');
        glow(bx + 10 * k, by, 40 * k, on ? 'rgba(40,100,255,0.35)' : 'rgba(255,40,60,0.55)');
        ctx.restore();
      }
      if (f.dead) smoke(0, -h, k, T, f.x);
      ctx.restore();
      after(ground - Math.max(h, ih * 0.9) - 10 * k, () => {
        SC.vehicleLights(x + w * 0.47, ground + top * 0.55, x - w * 0.47, ground + top * 0.6, ground, 8 * k);
        if (f.kind === 'patrol') {
          const night = SC.light().night, red = [255, 50, 60], blue = [50, 110, 255];
          SC.addGlow(x + bx - 10 * k, ground + by, 30 * k, 22 * k, on ? red : blue, 0.35 + 0.5 * night);
          SC.addGlow(x + bx + 10 * k, ground + by, 30 * k, 22 * k, on ? blue : red, 0.35 + 0.5 * night);
          if (night > 0.05) SC.addGlow(x, ground - 4 * k, len * 1.5, 18 * k, on ? red : blue, 0.4 * night);
        }
      });
      return;
    }
    if (SC) SC.castShadow(ctx, x, ground, () => { ctx.fillStyle = '#000'; rr(-len / 2, -h, len, h * 0.96, 8 * k); ctx.fill(); });
    ctx.save(); ctx.translate(x, ground); spinDead();
    if (f.kind === 'suv') suv(f, k, len, h, T); else boxCar(f, k, len, h, T);
    if (f.dead) smoke(0, -h, k, T, f.x);
    ctx.restore();
    after(ground - h - 10 * k, () => {
      SC.vehicleLights(x + len * 0.5, ground - h * 0.5, x - len * 0.5, ground - h * 0.52, ground, 8 * k, f.kind === 'suv' ? { head: [210, 235, 255] } : null);
      if (f.kind === 'suv') SC.addGlow(x, ground - 2 * k, len * 0.62, 7 * k, [90, 255, 110], 0.3 + 0.4 * SC.light().night);
    });
  }
  function wreckFx(x, ground, len, h, k, T, seed) {
    // El humo ya existe; estas capas hacen legible la carrocería destruida y sus brasas.
    const pulse = 0.5 + 0.5 * Math.sin(T * 13 + seed * 0.01);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    glow(x - len * 0.12, ground - h * 0.35, 34 * k, 'rgba(255,105,30,' + (0.18 + pulse * 0.18) + ')');
    ctx.fillStyle = 'rgba(25,25,28,0.72)';
    ctx.beginPath(); ctx.moveTo(x - len * 0.42, ground - h * 0.22); ctx.lineTo(x - len * 0.12, ground - h * 0.55); ctx.lineTo(x + len * 0.16, ground - h * 0.28); ctx.lineTo(x + len * 0.43, ground - h * 0.18); ctx.lineTo(x + len * 0.25, ground - h * 0.02); ctx.lineTo(x - len * 0.38, ground - h * 0.04); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffb347'; ctx.lineWidth = Math.max(1, 2 * k); ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) { const q = (T * (2.5 + i * 0.4) + seed * 0.003 + i * 1.7) % 1; const sx = x + (i - 1.5) * len * 0.18; const sy = ground - h * (0.2 + (i % 2) * 0.16); ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + Math.sin(q * 8) * 12 * k, sy - (8 + q * 30) * k); ctx.stroke(); }
    ctx.restore();
    const SC = NS.ChaseScene;
    if (SC) SC.addGlow(x - len * 0.12, ground - h * 0.35, 52 * k, 40 * k, [255, 120, 40], (0.18 + pulse * 0.16) * (0.4 + SC.light().night));
  }
  /** Autos sin arte (solo si no cargó su imagen): la silueta de antes. */
  function boxCar(f, k, len, h, T) {
    const civilColor = CIVIL_COLORS[hash(String(f.id)) % CIVIL_COLORS.length];
    const body = f.kind === 'patrol' ? '#f1f3f7' : f.kind === 'taxi' ? '#f4d23a' : f.kind === 'vocho' ? '#7fc243' : civilColor;
    const low = f.kind === 'patrol' ? '#1b2b5e' : shade(body, -0.25);
    const wr = 12 * k;
    ctx.fillStyle = low; rr(-len / 2, -h * 0.55, len, h * 0.42, 6 * k); ctx.fill();
    ctx.fillStyle = body; rr(-len / 2, -h * 0.62, len, h * 0.3, 7 * k); ctx.fill();
    const cab = f.kind === 'vocho' ? [-len * 0.3, len * 0.55] : [-len * 0.28, len * 0.56];
    ctx.beginPath(); ctx.moveTo(cab[0], -h * 0.6); ctx.lineTo(cab[0] + len * 0.08, -h); ctx.lineTo(cab[0] + cab[1] - len * 0.12, -h); ctx.lineTo(cab[0] + cab[1], -h * 0.6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#9fd0ef';
    ctx.beginPath(); ctx.moveTo(cab[0] + len * 0.05, -h * 0.64); ctx.lineTo(cab[0] + len * 0.11, -h * 0.94); ctx.lineTo(cab[0] + cab[1] - len * 0.14, -h * 0.94); ctx.lineTo(cab[0] + cab[1] - len * 0.05, -h * 0.64); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff6c8'; ctx.fillRect(len / 2 - 6 * k, -h * 0.5, 6 * k, 5 * k);
    ctx.fillStyle = '#e0262c'; ctx.fillRect(-len / 2, -h * 0.5, 5 * k, 5 * k);
    if (f.kind === 'patrol') {
      const on = Math.floor(T * 8) % 2;
      ctx.fillStyle = on ? '#ff2b3b' : '#2b6bff'; ctx.fillRect(-14 * k, -h - 6 * k, 12 * k, 6 * k);
      ctx.fillStyle = on ? '#2b6bff' : '#ff2b3b'; ctx.fillRect(2 * k, -h - 6 * k, 12 * k, 6 * k);
    }
    if (f.kind === 'taxi') { ctx.fillStyle = '#111'; ctx.fillRect(-8 * k, -h - 6 * k, 16 * k, 6 * k); }
    wheel(-len * 0.3, -wr, wr, T, f.v); wheel(len * 0.3, -wr, wr, T, f.v);   // V66: llanta apoyada en la línea de suelo
  }
  /** Camioneta de Los Zopilotes: negra, con vidrios polarizados, rines oscuros, defensa de tubo y luz verde abajo. */
  function suv(f, k, len, h, T) {
    const L2 = len / 2, wr = 15 * k, wy = -wr, xr = -len * 0.31, xf = len * 0.3;
    if (!f.dead) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, -3 * k, 0, 0, -3 * k, len * 0.55);
      g.addColorStop(0, 'rgba(110,255,120,0.5)'); g.addColorStop(1, 'rgba(110,255,120,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, -3 * k, len * 0.55, 7 * k, 0, 0, 7); ctx.fill();
      ctx.restore();
    }
    // Carrocería: costado con línea de cintura y techo alto.
    const body = ctx.createLinearGradient(0, -h, 0, 0);
    body.addColorStop(0, '#4a505c'); body.addColorStop(0.16, '#1d2027'); body.addColorStop(0.55, '#14161c'); body.addColorStop(1, '#07080b');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-L2, -wr * 0.55); ctx.lineTo(-L2, -h * 0.66); ctx.lineTo(-L2 + len * 0.04, -h * 0.97); ctx.lineTo(L2 - len * 0.33, -h);
    ctx.lineTo(L2 - len * 0.17, -h * 0.66); ctx.lineTo(L2 - len * 0.02, -h * 0.6); ctx.lineTo(L2 + 2 * k, -h * 0.42); ctx.lineTo(L2 + 2 * k, -wr * 0.5);
    ctx.closePath(); ctx.fill();
    // Vidrios polarizados con reflejo del cielo.
    const glass = ctx.createLinearGradient(0, -h * 0.94, 0, -h * 0.66);
    glass.addColorStop(0, '#5c6f80'); glass.addColorStop(0.45, '#1d2a33'); glass.addColorStop(1, '#0e1419');
    ctx.fillStyle = glass;
    ctx.beginPath(); ctx.moveTo(-L2 + len * 0.06, -h * 0.7); ctx.lineTo(-L2 + len * 0.08, -h * 0.92); ctx.lineTo(L2 - len * 0.35, -h * 0.94); ctx.lineTo(L2 - len * 0.2, -h * 0.7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#0b0c10'; ctx.fillRect(-len * 0.12, -h * 0.95, 4.5 * k, h * 0.27); ctx.fillRect(len * 0.09, -h * 0.95, 4 * k, h * 0.27);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.moveTo(-L2 + len * 0.16, -h * 0.71); ctx.lineTo(-L2 + len * 0.26, -h * 0.92); ctx.lineTo(-L2 + len * 0.31, -h * 0.92); ctx.lineTo(-L2 + len * 0.21, -h * 0.71); ctx.closePath(); ctx.fill();
    // Brillo de la lámina, franja verde y logo.
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(-L2 + 2 * k, -h * 0.64, len - 4 * k, 2.2 * k);
    ctx.fillStyle = '#5dff6a'; ctx.fillRect(-L2 + 4 * k, -h * 0.47, len * 0.9, 2 * k);
    ctx.font = '900 ' + Math.round(15 * k) + 'px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.strokeStyle = '#06170a'; ctx.lineWidth = 3 * k; ctx.strokeText('Z', -len * 0.02, -h * 0.25); ctx.fillStyle = '#7dff6a'; ctx.fillText('Z', -len * 0.02, -h * 0.25); ctx.textAlign = 'left';
    // Pasos de rueda, estribo y parrilla de techo.
    ctx.fillStyle = '#050608';
    for (const wx of [xr, xf]) { ctx.beginPath(); ctx.arc(wx, wy, wr * 1.22, Math.PI, 0); ctx.fill(); }
    ctx.fillStyle = '#2a2d34'; ctx.fillRect(xr + wr * 1.2, -wr * 0.62, xf - xr - wr * 2.4, 3 * k);
    ctx.fillStyle = '#23262d'; ctx.fillRect(-L2 + len * 0.1, -h - 3 * k, len * 0.46, 3 * k);
    for (let i = 0; i < 4; i++) ctx.fillRect(-L2 + len * (0.12 + i * 0.13), -h - 5 * k, 2.5 * k, 3 * k);
    // Defensa de tubo (adelante) y luces.
    ctx.strokeStyle = '#1b1d22'; ctx.lineWidth = 3.4 * k; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(L2 - 3 * k, -h * 0.52); ctx.lineTo(L2 + 7 * k, -h * 0.46); ctx.lineTo(L2 + 7 * k, -wr * 0.45); ctx.lineTo(L2 - 2 * k, -wr * 0.35); ctx.stroke();
    ctx.fillStyle = '#e9f3ff'; rr(L2 - 7 * k, -h * 0.56, 8 * k, 4.5 * k, 2 * k); ctx.fill();
    ctx.fillStyle = '#ff2630'; ctx.fillRect(-L2 - 0.5 * k, -h * 0.6, 3.5 * k, 9 * k);
    // Escena del ataque: la puerta de atrás se abre y asoma un barril.
    if (f.state === 'tele') {
      ctx.fillStyle = '#0a0b0e'; ctx.fillRect(-L2 - 6 * k, -h * 0.9, 7 * k, h * 0.5);
      ctx.fillStyle = '#8a2b1e'; ctx.beginPath(); ctx.ellipse(-L2 - 6 * k, -h * 0.62, 9 * k, 11 * k, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.ellipse(-L2 - 6 * k, -h * 0.62, 6 * k, 8 * k, 0, 0, 7); ctx.stroke();
    }
    wheel(xr, wy, wr, T, f.v, '#4e535c'); wheel(xf, wy, wr, T, f.v, '#4e535c');
  }
  /** Niño de las piedras o Maestro Enojón en su moto: el cuadro sale del estado (aviso, ataque, persecución). */
  function riderInfo(f, k, T, S) {
    const R = RIDERS[f.kind], len = NS.Chase.KIND[f.kind].len * k;
    // V66: el arte es alto de caricatura (a KIND.len el niño mediría 83 u de alto, más que Sofía con 71): recorte
    // del 8 % para que el piloto quede a la altura de Sofía y la moto siga midiendo ~su KIND.len de largo.
    const s = len / (R.moto[1] - R.moto[0]) * (f.kind === 'kid' ? 0.82 : 0.92), cx = (R.moto[0] + R.moto[1]) / 2;   // V67: el niño, niño (sin tocar escala ni cámara)
    let row = 1, col = 1 + (Math.floor(T * 8 + (f.x % 7)) % 3);
    const dx = S ? f.x - S.P.x : 0;
    if (f.state === 'tele') { row = 2; col = 1 + Math.min(2, Math.floor(3 * (1 - Math.max(0, f.tele) / (f.teleMax || 0.85)))); }
    else if (f.state === 'throw') { row = 3; col = f.throwT > 0.2 ? 1 : f.throwT > 0.08 ? 2 : 3; }
    else if (f.state === 'swing') { row = 3; col = f.swingT > 0.3 ? 1 : f.swingT > 0.15 ? 2 : 3; }
    else if (f.state === 'recover' || (f.state === 'approach' && dx < -260)) { row = 4; col = 1 + (Math.floor(T * 10) % 3); }
    const im = img(riderFrame(f.kind, row, col)), ready = ok(im);
    // V58.8.30: cada cuadro se apoya en sus propias llantas (antes la moto se corría hasta 20 px entre cuadros).
    const W = RIDER_WHEELS[R.name] && RIDER_WHEELS[R.name][row + '' + col];
    const ax = W ? (W[0][0] + W[1][0]) / 2 : cx, gy = W ? Math.max(W[0][1] + W[0][2], W[1][1] + W[1][2]) : R.ground;
    return { R, len, s, W, ax, gy, im: ready ? im : null, iw: ready ? (im.naturalWidth || R.box.w) : 0, ih: ready ? (im.naturalHeight || R.box.h) : 0 };
  }
  function rider(f, k, T, S, fr) {
    const { R, len, s, W, ax, gy } = fr;
    const bob = f.dead ? 0 : Math.sin(T * 24 + f.x) * 0.8 * k;
    if (fr.im) {
      ctx.drawImage(fr.im, -ax * s, -gy * s + bob, R.box.w * s, R.box.h * s);
      if (W && !f.dead) {
        const st = spinOf(f.id, (f.v || 0) * k, W, s);
        for (let i = 0; i < 2; i++) spinTread((W[i][0] - ax) * s, (W[i][1] - gy) * s + bob, W[i][2] * s, st.a[i], st.blur[i], 18 * RAD, 162 * RAD);
      }
    } else { ctx.fillStyle = f.kind === 'kid' ? '#2f7d3a' : '#e8e8ee'; rr(-len / 2, -len * 0.6, len, len * 0.5, 6 * k); ctx.fill(); }
    if (f.dead) smoke(0, -len * 0.5, k, T, f.x);
  }

  /** Jefes de duelo (el Maestro y la Señora de la Cuchara): el cuadro sale del estado; en el salto se eleva (z) y su
      sombra queda en el piso. Las dos hojas tienen el mismo orden de cuadros. */
  function duelInfo(f, k, T, L) {
    const D = DUEL_ART[f.kind], A = D.art, im = img(A.src), s = NS.Chase.KIND[f.kind].len * k / A.ride * 0.88;   // V66: recorte del 12 % (el jefe medía 108 u = 2,8 m; queda imponente con ~95 u, sin llegar al tráiler)
    const pick = (list, p) => list[Math.max(0, Math.min(list.length - 1, Math.floor(p * list.length)))];
    const loop = (list, fps) => list[Math.floor(T * fps + (f.x % 5)) % list.length];
    let i;
    if (f.dead) i = pick([18, 19], (f.deadT || 0) / 0.6);
    else if (f.state === 'hit') i = 16;
    else if (f.state === 'dizzy') i = 17;
    else if (f.state === 'tele') {
      const p = 1 - Math.max(0, f.tele) / (f.teleMax || 1);
      i = f.atk === 'swing' ? pick([8, 9], p) : f.atk === 'dash' ? pick([4, 5], p) : 12;
    } else if (f.state === 'swing') i = pick([10, 11], 1 - f.swingT / 0.42);
    else if (f.state === 'dash') i = loop([6, 7], 14);
    else if (f.state === 'jump') i = pick([13, 14, 15], f.jumpT / 0.85);
    else i = loop([0, 1, 2, 3], 9);
    const fr = A.frames[i], z = (f.z || 0) * L.k * 0.55, W = D.wheels[i];
    // V58.8.30: apoyado en sus llantas (en el caballito, en la trasera); sin llantas visibles (derrota), como antes.
    const wheelie = i >= 12 && i <= 14;
    const ax = W ? (wheelie ? W[0][0] + 65 : (W[0][0] + W[1][0]) / 2) : -fr[4];
    const gy = W ? (wheelie ? W[0][1] + W[0][2] : Math.max(W[0][1] + W[0][2], W[1][1] + W[1][2])) : fr[3];
    return { im: ok(im) ? im : null, s, i, fr, z, W, ax, gy };
  }
  function duelBoss(f, k, T, L, info) {
    const { s, fr, z, W, ax, gy } = info;
    const len = NS.Chase.KIND[f.kind].len * k;   // V66: todo a la medida del KIND nuevo (antes fijo para 172 u)
    if (f.state === 'dash') for (let n = 1; n <= 3; n++) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.45 - n * 0.12) + ')'; ctx.lineWidth = 3 * k;
      ctx.beginPath(); ctx.moveTo(-len * 0.55 - n * len * 0.13, -len * 0.55 + n * len * 0.16); ctx.lineTo(-len * 0.9 - n * len * 0.18, -len * 0.55 + n * len * 0.16); ctx.stroke();
    }
    if (info.im) {
      ctx.drawImage(info.im, fr[0], fr[1], fr[2], fr[3], -ax * s, -gy * s - z, fr[2] * s, fr[3] * s);
      if (W && !f.dead) {
        const st = spinOf(f.id, (f.v || 0) * k, W, s);
        for (let n = 0; n < 2; n++) if (W[n][3] !== 0) spinTread((W[n][0] - ax) * s, (W[n][1] - gy) * s - z, W[n][2] * s, st.a[n], st.blur[n], 18 * RAD, 162 * RAD);
      }
    } else { ctx.fillStyle = f.kind === 'cuchara' ? '#e8679a' : '#c8202a'; rr(-len / 2, -len * 1.05 - z, len, len * 0.85, 8 * k); ctx.fill(); }
    if (f.dead) smoke(0, -fr[3] * s * 0.85, k, T, f.x);
  }

  /** Motociclista de Los Zopilotes: moto deportiva negra con verde, chamarra con la Z y casco de visor verde. */
  function moto(f, k, T, len) {
    // V66: el dibujo mide ~81 u de largo y ~85 de alto (casco); u lo lleva al KIND.len real (80 u) con un
    // aplastamiento vertical leve, porque un piloto sentado mide ~1,55 m y no lo mismo que la moto de largo
    // (antes u = 1,3·k: 105 u, más larga que un coche de los de antes). Queda moto < coche < tráiler.
    const u = (len || 80 * k) / 88, v = f.v || 600, rw = 13 * u, wy = -rw, xr = -27 * u, xf = 28 * u;
    ctx.save(); ctx.scale(1, 0.92);
    if (!f.dead) ctx.rotate(Math.sin(T * 9 + f.x * 0.01) * 0.018);
    // Escape cromado, basculante y horquilla.
    const chrome = ctx.createLinearGradient(0, -26 * u, 0, -19 * u);
    chrome.addColorStop(0, '#f2f4f7'); chrome.addColorStop(0.5, '#8d939c'); chrome.addColorStop(1, '#3d4148');
    ctx.fillStyle = chrome; rr(-40 * u, -27 * u, 30 * u, 6 * u, 3 * u); ctx.fill();
    ctx.strokeStyle = '#26282e'; ctx.lineWidth = 4 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(xr, wy); ctx.lineTo(-2 * u, -22 * u); ctx.stroke();
    ctx.strokeStyle = '#9aa0a8'; ctx.lineWidth = 3.2 * u;
    ctx.beginPath(); ctx.moveTo(xf, wy); ctx.lineTo(20 * u, -42 * u); ctx.stroke();
    wheel(xr, wy, rw, T, v, '#9aa0a8'); wheel(xf, wy, rw, T, v, '#9aa0a8');
    // Motor.
    ctx.fillStyle = '#34373f'; rr(-13 * u, -33 * u, 26 * u, 17 * u, 3 * u); ctx.fill();
    ctx.fillStyle = '#4a4e57'; for (let i = 0; i < 4; i++) ctx.fillRect(-10 * u + i * 6 * u, -31 * u, 3 * u, 12 * u);
    // Carenado: cola, asiento, tanque y frente.
    const fair = ctx.createLinearGradient(0, -52 * u, 0, -24 * u);
    fair.addColorStop(0, '#3c414c'); fair.addColorStop(0.4, '#16181e'); fair.addColorStop(1, '#0b0c10');
    ctx.fillStyle = fair;
    ctx.beginPath();
    ctx.moveTo(-38 * u, -40 * u); ctx.lineTo(-18 * u, -36 * u); ctx.lineTo(-4 * u, -44 * u); ctx.lineTo(14 * u, -48 * u);
    ctx.lineTo(27 * u, -52 * u); ctx.lineTo(35 * u, -44 * u); ctx.lineTo(37 * u, -33 * u); ctx.lineTo(22 * u, -27 * u);
    ctx.lineTo(10 * u, -32 * u); ctx.lineTo(-12 * u, -33 * u); ctx.lineTo(-30 * u, -34 * u); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5dff6a';
    ctx.beginPath(); ctx.moveTo(-34 * u, -38.5 * u); ctx.lineTo(-6 * u, -41.5 * u); ctx.lineTo(30 * u, -46 * u); ctx.lineTo(31 * u, -44 * u); ctx.lineTo(-6 * u, -39.5 * u); ctx.lineTo(-33 * u, -36.5 * u); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(160,220,255,0.45)';
    ctx.beginPath(); ctx.moveTo(26 * u, -52 * u); ctx.lineTo(32 * u, -60 * u); ctx.lineTo(35 * u, -58 * u); ctx.lineTo(33 * u, -49 * u); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4fbff'; rr(33 * u, -43 * u, 5 * u, 4 * u, 1.5 * u); ctx.fill();
    ctx.fillStyle = '#ff2b30'; ctx.fillRect(-39.5 * u, -41 * u, 3 * u, 3 * u);
    // Motociclista: pierna, torso inclinado, brazo al manubrio y casco.
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = '#1d2027'; ctx.lineWidth = 8 * u;
    ctx.beginPath(); ctx.moveTo(-10 * u, -46 * u); ctx.lineTo(6 * u, -38 * u); ctx.lineTo(-2 * u, -24 * u); ctx.stroke();
    ctx.fillStyle = '#121318'; ctx.beginPath(); ctx.ellipse(-1 * u, -22 * u, 5 * u, 3 * u, 0, 0, 7); ctx.fill();
    const jacket = ctx.createLinearGradient(-14 * u, -72 * u, 10 * u, -44 * u);
    jacket.addColorStop(0, '#2c303a'); jacket.addColorStop(1, '#0e0f13');
    ctx.fillStyle = jacket;
    ctx.beginPath(); ctx.moveTo(-15 * u, -46 * u); ctx.lineTo(-11 * u, -66 * u); ctx.lineTo(2 * u, -72 * u); ctx.lineTo(10 * u, -66 * u); ctx.lineTo(6 * u, -50 * u); ctx.lineTo(-6 * u, -44 * u); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7dff6a'; ctx.font = '900 ' + Math.max(6, Math.round(10 * u)) + 'px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Z', -4 * u, -54 * u); ctx.textAlign = 'left';
    ctx.strokeStyle = '#15171c'; ctx.lineWidth = 5 * u;
    ctx.beginPath(); ctx.moveTo(4 * u, -66 * u); ctx.lineTo(16 * u, -56 * u); ctx.lineTo(24 * u, -50 * u); ctx.stroke();
    const helm = ctx.createRadialGradient(9 * u, -80 * u, 1, 7 * u, -76 * u, 10 * u);
    helm.addColorStop(0, '#4b505b'); helm.addColorStop(1, '#0c0d11');
    ctx.fillStyle = helm; ctx.beginPath(); ctx.arc(7 * u, -76 * u, 9 * u, 0, 7); ctx.fill();
    ctx.fillStyle = '#62ff74'; ctx.beginPath(); ctx.moveTo(9 * u, -79 * u); ctx.lineTo(16 * u, -78 * u); ctx.lineTo(15 * u, -72 * u); ctx.lineTo(9 * u, -73 * u); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(4 * u, -81 * u, 3.5 * u, 1.8 * u, -0.4, 0, 7); ctx.fill();
    ctx.restore();
    if (f.dead) smoke(0, -30 * k, k, T, f.x);
  }
  /** El tráiler blindado de Los Zopilotes: caja de lámina remachada con su letrero, faldón de franjas, puertas traseras
      que se abren (el momento de embestirlo) y tractocamión con cofre largo, chimeneas cromadas, rejas en el parabrisas
      y defensa de embestir. */
  function truck(b, k, len, h, T, S) {
    const L2 = len / 2, cabW = len * 0.23, gap = 7 * k, boxW = len - cabW - gap;   // V66: cabina ~2,5 m de los 11 m
    const boxX = -L2, cabX = L2 - cabW, top = -h * 1.02, bot = -26 * k, wr = 18 * k;   // llanta de 0,95 m
    // Caja: lámina verde olivo muy oscura con brillo arriba.
    const plate = ctx.createLinearGradient(0, top, 0, bot);
    plate.addColorStop(0, '#7d8f76'); plate.addColorStop(0.08, '#4d5f49'); plate.addColorStop(0.6, '#35452f'); plate.addColorStop(1, '#232e20');   // V67: placa legible de noche
    ctx.fillStyle = plate; rr(boxX, top, boxW, bot - top, 4 * k); ctx.fill();
    ctx.strokeStyle = 'rgba(220,240,205,0.55)'; ctx.lineWidth = Math.max(1, 1.6 * k); rr(boxX, top, boxW, bot - top, 4 * k); ctx.stroke();   // V67: contorno claro
    ctx.fillStyle = 'rgba(255,214,120,0.85)'; ctx.fillRect(boxX + 3 * k, bot - 13 * k, boxW - 6 * k, 3 * k);   // banda reflectante
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = Math.max(1, 1.4 * k);
    ctx.beginPath();
    for (let i = 1; i < 7; i++) { const sx = boxX + boxW * i / 7; ctx.moveTo(sx, top + 3 * k); ctx.lineTo(sx, bot - 2 * k); }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let i = 1; i < 7; i++) ctx.fillRect(boxX + boxW * i / 7 + 1, top + 3 * k, 1.2 * k, bot - top - 5 * k);
    ctx.fillStyle = '#1a2118'; ctx.fillRect(boxX + 2 * k, top + (bot - top) * 0.2, boxW - 4 * k, 4 * k); ctx.fillRect(boxX + 2 * k, top + (bot - top) * 0.78, boxW - 4 * k, 4 * k);
    ctx.fillStyle = 'rgba(210,225,200,0.45)';
    for (let x = boxX + 6 * k; x < boxX + boxW - 4 * k; x += 9 * k) { ctx.fillRect(x, top + 4 * k, 1.8 * k, 1.8 * k); ctx.fillRect(x, bot - 6 * k, 1.8 * k, 1.8 * k); }
    // Letrero con contorno y emblema.
    // El letrero va entre el emblema y la orilla: si no cabe, la letra se achica (nunca se encima con la «Z»).
    const tx0 = boxX + boxW * 0.14 + 15 * k + 9 * k, tx1 = boxX + boxW - 10 * k, mid = (tx0 + tx1) / 2, room = tx1 - tx0;
    const fit = (txt, weight, size) => {
      ctx.font = weight + ' ' + Math.round(size) + 'px system-ui,sans-serif';
      const tw = ctx.measureText(txt).width;
      if (tw > room) ctx.font = weight + ' ' + Math.max(6, Math.floor(size * room / tw)) + 'px system-ui,sans-serif';
    };
    ctx.textAlign = 'center'; ctx.lineJoin = 'round';
    fit('LOS ZOPILOTES', '900', 21 * k);
    ctx.strokeStyle = '#071207'; ctx.lineWidth = 5 * k; ctx.strokeText('LOS ZOPILOTES', mid, top + (bot - top) * 0.5);
    ctx.fillStyle = '#7dff6a'; ctx.fillText('LOS ZOPILOTES', mid, top + (bot - top) * 0.5);
    fit('T R A N S P O R T E S   B L I N D A D O S', '800', 9.5 * k); ctx.fillStyle = '#c9f7bf';
    ctx.fillText('T R A N S P O R T E S   B L I N D A D O S', mid, top + (bot - top) * 0.68);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0c120b'; ctx.beginPath(); ctx.arc(boxX + boxW * 0.14, top + (bot - top) * 0.47, 15 * k, 0, 7); ctx.fill();
    ctx.strokeStyle = '#7dff6a'; ctx.lineWidth = 2.4 * k; ctx.stroke();
    ctx.fillStyle = '#7dff6a'; ctx.font = '900 ' + Math.round(17 * k) + 'px system-ui,sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('Z', boxX + boxW * 0.14, top + (bot - top) * 0.47 + 6 * k); ctx.textAlign = 'left';
    // Luces de gálibo en el techo y faldón con franjas.
    for (let i = 0; i < 5; i++) { ctx.fillStyle = '#ffb02e'; ctx.fillRect(boxX + boxW * (0.1 + i * 0.2) - 3 * k, top - 3 * k, 6 * k, 3 * k); }
    stripes(boxX + 6 * k, bot, boxW - 12 * k, 7 * k);
    // Chasis entre caja y cabina: quinta rueda y mangueras de aire.
    ctx.fillStyle = '#1b1c20'; ctx.fillRect(boxX + boxW - 40 * k, bot, 60 * k + gap, 10 * k);
    ctx.strokeStyle = '#d23a2a'; ctx.lineWidth = 1.6 * k; ctx.beginPath(); ctx.moveTo(boxX + boxW, top + 30 * k); ctx.bezierCurveTo(boxX + boxW + 8 * k, top + 40 * k, boxX + boxW - 2 * k, top + 48 * k, cabX + 4 * k, top + 44 * k); ctx.stroke();
    ctx.strokeStyle = '#2a6ad2'; ctx.beginPath(); ctx.moveTo(boxX + boxW, top + 34 * k); ctx.bezierCurveTo(boxX + boxW + 6 * k, top + 46 * k, boxX + boxW, top + 52 * k, cabX + 4 * k, top + 50 * k); ctx.stroke();
    // Puertas traseras (izquierda): se abren, se ve la carga iluminada.
    const open = b.doors || 0;
    ctx.fillStyle = '#0d110c'; ctx.fillRect(boxX - 2 * k, top + 2 * k, 7 * k, bot - top - 2 * k);
    if (open > 0.05) {
      const pulse = 0.5 + 0.5 * Math.sin(T * 12), iw = 26 * k * open;
      const inside = ctx.createLinearGradient(boxX, 0, boxX + iw, 0);
      inside.addColorStop(0, 'rgba(255,214,120,' + (0.55 + 0.3 * pulse) + ')'); inside.addColorStop(1, 'rgba(120,80,30,0.9)');
      ctx.fillStyle = inside; ctx.fillRect(boxX, top + 5 * k, iw, bot - top - 8 * k);
      ctx.fillStyle = '#8a5a2b'; for (let i = 0; i < 3; i++) ctx.fillRect(boxX + 3 * k, bot - 22 * k - i * 21 * k, 18 * k * open, 17 * k);
      ctx.fillStyle = '#6e4720'; for (let i = 0; i < 3; i++) ctx.fillRect(boxX + 3 * k, bot - 22 * k - i * 21 * k, 18 * k * open, 3 * k);
      // La hoja de la puerta abierta, de canto hacia atrás.
      const dw = 30 * k * open;
      ctx.fillStyle = '#3a4a36';
      ctx.beginPath(); ctx.moveTo(boxX, top + 4 * k); ctx.lineTo(boxX - dw, top + 9 * k); ctx.lineTo(boxX - dw, bot + 2 * k); ctx.lineTo(boxX, bot - 2 * k); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1.2 * k; ctx.stroke();
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      glow(boxX, top + (bot - top) * 0.5, 70 * k, 'rgba(255,220,80,' + (0.25 + pulse * 0.35) + ')');
      ctx.restore();
    }
    ctx.fillStyle = '#ff2b30'; ctx.fillRect(boxX - 2 * k, bot - 10 * k, 4 * k, 6 * k);
    // Tractocamión: cabina dormitorio, parabrisas con rejas, cofre largo y parrilla cromada.
    const cab = ctx.createLinearGradient(0, -h, 0, -14 * k);
    cab.addColorStop(0, '#5a5f6b'); cab.addColorStop(0.12, '#2c3038'); cab.addColorStop(0.7, '#1b1e24'); cab.addColorStop(1, '#0e1014');
    ctx.fillStyle = cab;
    ctx.beginPath();
    ctx.moveTo(cabX, -16 * k); ctx.lineTo(cabX, -h * 0.94); ctx.quadraticCurveTo(cabX + 2 * k, -h, cabX + 10 * k, -h);
    ctx.lineTo(cabX + cabW * 0.5, -h); ctx.lineTo(cabX + cabW * 0.62, -h * 0.62); ctx.lineTo(cabX + cabW * 0.97, -h * 0.55);
    ctx.lineTo(cabX + cabW + 3 * k, -h * 0.5); ctx.lineTo(cabX + cabW + 3 * k, -16 * k); ctx.closePath(); ctx.fill();
    const glass = ctx.createLinearGradient(0, -h * 0.95, 0, -h * 0.64);
    glass.addColorStop(0, '#6d8597'); glass.addColorStop(1, '#162028');
    ctx.fillStyle = glass;
    ctx.beginPath(); ctx.moveTo(cabX + cabW * 0.3, -h * 0.66); ctx.lineTo(cabX + cabW * 0.3, -h * 0.93); ctx.lineTo(cabX + cabW * 0.48, -h * 0.93); ctx.lineTo(cabX + cabW * 0.58, -h * 0.66); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#0b0c0f'; ctx.lineWidth = 1.8 * k; ctx.beginPath();
    for (let i = 1; i < 4; i++) { const gx = cabX + cabW * (0.3 + i * 0.065); ctx.moveTo(gx, -h * 0.93); ctx.lineTo(gx + 2 * k, -h * 0.66); }
    ctx.stroke();
    ctx.fillStyle = '#5dff6a'; ctx.fillRect(cabX + 2 * k, -h * 0.5, cabW * 0.95, 2.4 * k);
    const grill = ctx.createLinearGradient(0, -h * 0.52, 0, -20 * k);
    grill.addColorStop(0, '#f1f3f6'); grill.addColorStop(0.5, '#8f959e'); grill.addColorStop(1, '#3c4048');
    ctx.fillStyle = grill; ctx.fillRect(cabX + cabW - 3 * k, -h * 0.5, 7 * k, h * 0.5 - 20 * k);
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; for (let i = 0; i < 6; i++) ctx.fillRect(cabX + cabW - 2 * k, -h * 0.48 + i * 7 * k, 5 * k, 2 * k);
    // Chimeneas cromadas con humo negro.
    for (const ex of [cabX - 3 * k, cabX + 4 * k]) {
      const pipe = ctx.createLinearGradient(ex - 3 * k, 0, ex + 3 * k, 0);
      pipe.addColorStop(0, '#5f646d'); pipe.addColorStop(0.5, '#f4f6f8'); pipe.addColorStop(1, '#6c717a');
      ctx.fillStyle = pipe; ctx.fillRect(ex - 2.6 * k, -h * 1.07, 5.2 * k, h * 0.73);   // V66: chimenea apenas sobre la cabina
    }
    if (!b.dead) for (let i = 0; i < 3; i++) {
      const p = (T * 1.6 + i / 3) % 1;
      ctx.fillStyle = 'rgba(30,30,34,' + 0.45 * (1 - p) + ')';
      ctx.beginPath(); ctx.arc(cabX - p * 40 * k, -h * 1.09 - p * 26 * k, (4 + p * 12) * k, 0, 7); ctx.fill();
    }
    // Tanque de combustible cromado, escalón y defensa de embestir.
    const tank = ctx.createLinearGradient(0, -32 * k, 0, -18 * k);
    tank.addColorStop(0, '#f2f4f7'); tank.addColorStop(0.5, '#a1a6ae'); tank.addColorStop(1, '#50545b');
    ctx.fillStyle = tank; rr(cabX + 22 * k, -33 * k, 34 * k, 14 * k, 7 * k); ctx.fill();
    ctx.fillStyle = '#0d0e11'; ctx.fillRect(cabX + cabW - 4 * k, -30 * k, 16 * k, 14 * k);
    ctx.fillStyle = '#26282e'; for (let i = 0; i < 3; i++) ctx.fillRect(cabX + cabW + 2 * k, -30 * k + i * 5 * k, 12 * k, 2.2 * k);
    // Faros y calaveras.
    ctx.fillStyle = '#fbfbe8'; rr(cabX + cabW - 1 * k, -h * 0.47, 6 * k, 6 * k, 2 * k); ctx.fill();
    ctx.fillStyle = '#ffb02e'; ctx.fillRect(cabX + cabW * 0.06, -h - 3 * k, 5 * k, 3 * k); ctx.fillRect(cabX + cabW * 0.28, -h - 3 * k, 5 * k, 3 * k);
    // Llantas: tándem de la caja, tracción y dirección.
    for (const wx of [boxX + 34 * k, boxX + 72 * k, cabX - 30 * k, cabX + 4 * k, cabX + cabW - 22 * k]) {
      ctx.fillStyle = '#08090b'; ctx.beginPath(); ctx.arc(wx, -wr, wr * 1.12, Math.PI, 0); ctx.fill();
      wheel(wx, -wr, wr, T, b.v, '#c4c9d1');
    }
    // Humo negro y fuego cuando le queda poca vida.
    if (b.hp <= b.maxHp / 2 || b.dead) smoke(boxX + boxW * 0.3, top, k * 1.4, T, b.x);
    if (b.dead) glow(0, -h * 0.5, 160 * k, 'rgba(255,140,40,0.55)');
  }
  /** Luces del tráiler: faros con haz largo, gálibo ámbar, calaveras y la carga iluminada cuando abre las puertas. */
  function truckLights(b, x, ground, len, h, k, T) {
    const SC = NS.ChaseScene, night = SC.light().night, L2 = len / 2, cabW = len * 0.23, boxW = len - cabW - 7 * k;
    SC.vehicleLights(x + L2 + 2 * k, ground - h * 0.44, x - L2, ground - 33 * k, ground, 11 * k, { beam: 9 });
    if (night > 0.05) for (let i = 0; i < 5; i++) SC.addGlow(x - L2 + boxW * (0.1 + i * 0.2), ground - h * 1.02 - 1.5 * k, 7 * k, 5 * k, [255, 176, 46], 0.7 * night);
    if ((b.doors || 0) > 0.05) {
      const pulse = 0.5 + 0.5 * Math.sin(T * 12);
      SC.addGlow(x - L2, ground - h * 0.5, 64 * k * b.doors, 56 * k, [255, 210, 110], (0.35 + 0.35 * pulse) * (0.5 + 0.5 * night));
      if (night > 0.05) SC.addGlow(x - L2 - 30 * k, ground - 4 * k, 90 * k, 14 * k, [255, 200, 110], 0.4 * night * b.doors);
    }
  }
  function smoke(x, y, k, T, seed) {
    for (let i = 0; i < 5; i++) {
      const p = ((T * 0.9 + i * 0.2 + (seed % 7) * 0.05) % 1);
      ctx.fillStyle = 'rgba(40,40,44,' + (0.5 * (1 - p)) + ')';
      ctx.beginPath(); ctx.arc(x - p * 60 * k, y - p * 70 * k, (8 + p * 22) * k, 0, 7); ctx.fill();
    }
  }
  /** Estrellas de aturdido y aviso «!» de ataque: con la escena nueva se dibujan al final, sin gradación. */
  function stars(x, y, k, T) {
    const fn = () => {
      ctx.fillStyle = '#ffe36b'; ctx.font = Math.round(14 * k) + 'px system-ui,sans-serif'; ctx.textAlign = 'center';
      for (let i = 0; i < 3; i++) { const a = T * 6 + i * 2.1; ctx.fillText('★', x + Math.cos(a) * 18 * k, y + Math.sin(a) * 5 * k); }
      ctx.textAlign = 'left';
    };
    if (NS.ChaseScene) NS.ChaseScene.addUI(fn); else fn();
  }
  function telegraph(f, L, T, x, y, k) {
    if (f.state !== 'tele' && f.state !== 'ram') return;
    const on = Math.floor(T * 10) % 2;
    const fn = () => {
      const r = 13 * k, cy = y - r * 0.8;
      ctx.fillStyle = 'rgba(10,8,14,0.7)'; ctx.beginPath(); ctx.arc(x, cy, r, 0, 7); ctx.fill();
      ctx.strokeStyle = on ? '#ff3b3b' : '#ffd23a'; ctx.lineWidth = Math.max(1.5, 2.6 * k); ctx.stroke();
      ctx.fillStyle = on ? '#ff3b3b' : '#ffd23a'; ctx.font = '900 ' + Math.round(21 * k) + 'px system-ui,sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', x, cy + 1 * k);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    };
    if (NS.ChaseScene) NS.ChaseScene.addUI(fn); else fn();
  }
  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    r = Math.max(0, Math.min(255, Math.round(r * (1 + amt)))); g = Math.max(0, Math.min(255, Math.round(g * (1 + amt)))); b = Math.max(0, Math.min(255, Math.round(b * (1 + amt))));
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }
  function shadow(x, y, rx, ry) { ctx.fillStyle = 'rgba(0,0,0,0.42)'; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill(); }

  // Silueta roja de la hoja de Sofía (una vez): el destello de daño pinta solo la pose, no un óvalo.
  let redSheet = null;
  function redAtlas(im) {
    if (redSheet !== null || !ok(im) || typeof document === 'undefined') return redSheet || null;
    try {
      const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#ff3a3a'; g.fillRect(0, 0, c.width, c.height);
      redSheet = c;
    } catch (e) { redSheet = false; }
    return redSheet || null;
  }
  /* V58.8.42 · Qué pose de la hoja va en cada momento (solo dibujo: no toca la simulación). */
  function sofiaPose(S, P, T) {
    const SM = SOFIA_MOTO, TU = NS.Chase.TUNE, loop = (list, fps) => list[Math.floor(T * fps) % list.length];
    if (S.state === 'lost') return SM.crash;                                           // la moto se cae
    if (S.state === 'finale' && !(S.finale && S.finale.splash)) return SM.wheelie[1];  // el gran salto a la presa
    if (P.hurtT > 0) return P.hurtT > 0.3 ? SM.impact : SM.hurt;                       // golpe con chispas → dolor
    if (P.ramT > 0) { const p = 1 - P.ramT / TU.ramTime; if (p > 0.25 && p < 0.8) return SM.impact; }   // embestida
    if (P.wobbleT > 0) return loop(SM.wobble, 10);
    if (P.air) return SM.air;
    if (P.boostT > 0) {                                                                // nitro: arranca en caballito
      const t = TU.boostTime - P.boostT;
      return t < 0.14 ? SM.wheelie[0] : t < 0.42 ? SM.wheelie[1] : loop(SM.boost, 14);
    }
    if (S.state === 'playing' && (S.t || 0) < 0.9) return SM.burnout;                  // arranque quemando llanta
    if (P.tilt > 0.07) return SM.turnDown;                                             // gira hacia el carril de abajo
    const r = (P.v - TU.vMin) / (TU.vMax - TU.vMin);
    return r > 0.82 ? loop(SM.fast, 12) : loop(SM.ride, 7);
  }
  function bus(S, L, T) {   // Sofía en la moto de su mamá
    const P = S.P, sc = L.laneScale(P.ly), k = L.k * sc, SM = SOFIA_MOTO;
    const pose = sofiaPose(S, P, T), [fx, fy] = SM.frames[pose], [CW, CH] = SM.cell, [AX, AY] = SM.anchor;
    const len = NS.Chase.TUNE.busLen * k, s = len / SM.ref, im = img(SM.src);
    const h = (AY - 20) * s;   // alto de Sofía sobre el suelo (para la estela, el viento y el destello de daño)
    const x = L.sx(P.x), ground = L.laneY(P.ly) + 26 * L.k * sc;
    const y = ground - P.z * L.k * 0.55, SC = NS.ChaseScene;
    if (SC) {
      // V66: en el aire la sombra se queda en el piso y se achica/aclara con la altura (se lee cuánto falta para caer).
      const lift = Math.min(1, Math.max(0, P.z) / 320);
      SC.contactShadow(ctx, x, ground, len * 0.5 * (1 - 0.55 * lift), 9 * k * (1 - 0.55 * lift), 1 - 0.75 * lift);
      if (ok(im) && S.state !== 'lost') SC.spriteShadow(ctx, im, x, ground, fx, fy, CW, CH, -AX * s, -AY * s - (ground - y), CW * s, CH * s, false, 1 - 0.65 * lift);
    } else shadow(x, ground, len * (0.45 - Math.min(0.22, P.z / 1600)), 8 * k * (1 - Math.min(0.6, P.z / 800)));
    // Nitro: llamarada por el escape trasero y estela. V63.3: llama pintada (aditiva, la punta caliente en el escape).
    const flame = P.boostT > 0 ? img(NITRO_FLAME.src) : null;
    if (flame && ok(flame)) {
      const fw = len * (1.05 + 0.1 * Math.sin(T * 37) + 0.05 * Math.sin(T * 61)), fh = fw * NITRO_FLAME.aspect;
      const ex = x - len * 0.42, ey = y - h * 0.24;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, P.boostT * 4) * (0.82 + 0.18 * Math.sin(T * 53));
      ctx.drawImage(flame, ex - fw * NITRO_FLAME.tip[0], ey - fh * NITRO_FLAME.tip[1], fw, fh);
      ctx.restore();
      if (SC) SC.addGlow(ex - fw * 0.35, ey, fw * 0.75, fh * 1.1, [110, 200, 255], Math.min(1, P.boostT * 4) * (0.2 + 0.6 * SC.light().night));
    } else if (P.boostT > 0) {
      for (let i = 0; i < 3; i++) {
        const fl = 34 + Math.sin(T * 40 + i) * 10;
        const g = ctx.createLinearGradient(x - len / 2, 0, x - len / 2 - fl * k * 2, 0);
        g.addColorStop(0, 'rgba(120,220,255,0.95)'); g.addColorStop(0.4, 'rgba(255,170,60,0.8)'); g.addColorStop(1, 'rgba(255,60,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x - len * 0.42 - fl * k, y - h * 0.24 - i * 4 * k, fl * k, (7 - i * 2) * k, 0, 0, 7); ctx.fill();
      }
    }
    const blink = P.invT > 0 && Math.floor(T * 14) % 2 === 0;
    ctx.save();
    ctx.translate(x, y);
    const stuntSpin = P.air && P.airTrickT > 0 ? Math.sin((1 - P.airTrickT / 0.42) * Math.PI) * 0.45 : 0;
    const pitch = P.air ? Math.max(-0.3, Math.min(0.32, -P.vz / 2200)) - stuntSpin : 0;
    ctx.rotate(pitch + P.tilt * 0.6 - (P.boostT > 0 ? 0.04 : 0));
    const bob = P.air ? 0 : Math.sin(T * 26) * 0.7 * k;
    if (P.air && P.airTrickT > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,225,110,' + Math.min(1, P.airTrickT * 2.4).toFixed(2) + ')';
      ctx.lineWidth = 3 * k;
      ctx.beginPath(); ctx.arc(0, -h * 0.48, len * 0.48, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    if (blink) ctx.globalAlpha = 0.45;
    // V58.8.30: con nitro, estela fantasma de la moto (tres copias que se desvanecen hacia atrás).
    if (ok(im) && P.boostT > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = fxQ >= 0.8 ? 3 : 1; i >= 1; i--) { ctx.globalAlpha = (blink ? 0.45 : 1) * [0, 0.2, 0.12, 0.06][i]; ctx.drawImage(im, fx, fy, CW, CH, -AX * s - i * 16 * k * Math.min(1.4, P.v / 900), -AY * s + bob, CW * s, CH * s); }
      ctx.restore();
    }
    // Viento: líneas que salen de la espalda de Sofía a alta velocidad.
    if (P.v > 800) {
      const wa = Math.min(0.55, (P.v - 800) / 700);
      ctx.strokeStyle = 'rgba(255,255,255,' + wa + ')'; ctx.lineWidth = 1.6 * k; ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const ph = ((T * 3.1 + i * 0.27) % 1), yy = -h * (0.82 - i * 0.09) + bob, x0 = -len * (0.18 + ph * 0.5);
        ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x0 - len * (0.18 + 0.1 * (i % 2)), yy); ctx.stroke();
      }
    }
    if (ok(im)) {
      ctx.drawImage(im, fx, fy, CW, CH, -AX * s, -AY * s + bob, CW * s, CH * s);
      // V58.8.30: llantas girando con la velocidad (en el aire siguen girando: la moto no frena en el salto).
      // V58.8.42: con la hoja nueva, por pose; en las poses ya barridas (rápido, nitro) solo la estela de giro.
      const WH = SM.wheels[pose];
      if (WH && S.state !== 'lost') {
        const st = spinOf('sofia', P.v * k, WH, s), swept = SM.blurred.includes(pose);
        for (let i = 0; i < 2; i++) {
          const w = WH[i], X = (w[0] - AX) * s, Y = (w[1] - AY) * s + bob;
          const tex = swept ? null : wheelTexture(SM.src, im, [fx + w[0], fy + w[1], w[2], w[3], w[4], w[5]]);
          if (tex) spinTexture(tex, X, Y, s, st.a[i], st.blur[i]);
          spinTread(X, Y, w[2] * s, st.a[i], st.blur[i], w[3] * RAD, w[4] * RAD);
        }
      }
    } else { ctx.fillStyle = '#2140c8'; rr(-len / 2, -h * 0.5, len, h * 0.4, 8 * k); ctx.fill(); }
    // Luna y Morita viajan en el portabultos, sobre la llanta trasera (encima del sprite para que se vean). V58.8.42: en
    // la cola de la moto nueva (punto de apoyo medido en la celda); en el choque y de frente no van.
    const lu = img(LUNA), mo = img(MORITA), cs = Math.max(11 * k, len * 0.17), seat = pose !== SM.crash && pose !== SM.turnDown;   // V66: gatas ~0,38 m sobre la moto nueva
    const [[mx, my], [lx, ly]] = SM.rack;
    if (seat && S.helpers && S.helpers.morita && ok(mo)) ctx.drawImage(mo, (mx - AX) * s - cs / 2, (my - AY) * s - cs * 0.9 + bob, cs, cs);
    if (seat && S.helpers && S.helpers.luna && ok(lu) && !(S.cats.t > 0)) ctx.drawImage(lu, (lx - AX) * s - cs / 2, (ly - AY) * s - cs * 0.9 + bob, cs, cs);
    ctx.globalAlpha = 1;
    // V58.8.42: destello de daño con la silueta de la pose (antes, un óvalo rojo encima de toda la moto).
    if (P.hurtT > 0) {
      const red = redAtlas(im);
      if (red) { ctx.globalAlpha = Math.min(0.5, P.hurtT * 1.1); ctx.drawImage(red, fx, fy, CW, CH, -AX * s, -AY * s + bob, CW * s, CH * s); ctx.globalAlpha = 1; }
      else { ctx.fillStyle = 'rgba(255,40,40,' + (P.hurtT * 0.6) + ')'; ctx.beginPath(); ctx.ellipse(0, -h * 0.5, len * 0.5, h * 0.5, 0, 0, 7); ctx.fill(); }
    }
    ctx.restore();
    if (SC && S.state !== 'lost') SC.vehicleLights(x + 43 * s, y - 65 * s, x - 70 * s, y - 53 * s, ground, 9 * k, { beam: 9 });
    // Embestida: ondas de choque al costado.
    if (P.ramT > 0) {
      const a = P.ramT / NS.Chase.TUNE.ramTime;
      ctx.strokeStyle = 'rgba(255,230,140,' + a + ')'; ctx.lineWidth = 3 * k;
      const yy = y - h * 0.4 + P.ramDir * 30 * k;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(x, yy, (30 + i * 16 + (1 - a) * 30) * k, P.ramDir > 0 ? 0.3 : 3.4, P.ramDir > 0 ? 2.8 : 6.0); ctx.stroke(); }
    }
    // Gatas al ataque: Luna vuela en arco hasta el objetivo.
    if (S.cats.t > 0 && S.cats.target && ok(lu)) {
      const tg = S.cats.target, p = 1 - S.cats.t / 0.55;
      const x0 = x, y0 = y - h * 0.8, x1 = L.sx(tg.x), y1 = L.laneY(tg.ly) - 40 * L.k;
      const cx = x0 + (x1 - x0) * p, cy = y0 + (y1 - y0) * p - Math.sin(p * Math.PI) * 120 * L.k;
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(p * 6.28); ctx.drawImage(lu, -cs * 0.7, -cs * 0.7, cs * 1.4, cs * 1.4); ctx.restore();
    }
  }

  /* ---------- Proyectiles y avisos de carril ---------- */
  function laneWarnings(S, L, T) {
    const P = S.P;
    for (const f of S.foes) {
      if (f.dead || f.state !== 'tele') continue;
      const a = 0.25 + 0.25 * Math.sin(T * 16);
      if (f.kind === 'maestro' || (DUEL_ART[f.kind] && f.atk === 'swing')) {
        // Alcance de la regla (o de la cuchara): su carril y los dos vecinos, a su altura.
        for (const l of [f.lane - 1, f.lane, f.lane + 1]) {
          if (l < 0 || l > 2) continue;
          const y = L.laneY(l) + 26 * L.k * L.laneS(l), hh = 30 * L.k;
          ctx.fillStyle = 'rgba(255,150,40,' + a + ')'; ctx.fillRect(L.sx(f.x - 150), y - hh, 300 * L.k, hh);
        }
        continue;
      }
      const lanes = f.dropLanes || (f.dropLane != null ? [f.dropLane] : null);
      if (!lanes) continue;
      for (const l of lanes) {
        const y = L.laneY(l) + 26 * L.k * L.laneS(l), hh = 30 * L.k;
        // La piedra del niño cae alrededor de donde va Sofía; tachuelas y cajas, delante.
        // V58.8.29: la embestida del maestro barre el carril desde atrás; su caballito cae delante.
        const mj = !!DUEL_ART[f.kind], dash = mj && f.atk === 'dash';
        const x0 = L.sx(dash ? P.x - 420 : mj ? P.x + 40 : f.kind === 'kid' ? P.x - 80 : P.x + 160);
        const x1 = L.sx(dash ? P.x + 520 : mj ? P.x + 460 : f.kind === 'moto' ? P.x + 620 : f.kind === 'kid' ? P.x + 280 : f.x);
        ctx.fillStyle = 'rgba(255,50,50,' + a + ')'; ctx.fillRect(Math.min(x0, x1), y - hh, Math.abs(x1 - x0), hh);
        ctx.fillStyle = 'rgba(255,230,120,' + (0.6 + a) + ')'; ctx.font = '900 ' + Math.round(18 * L.k) + 'px system-ui,sans-serif';
        ctx.fillText('⚠', x0 + 8, y - 8 * L.k);
      }
    }
  }
  function projectile(q, L, T) {
    const sc = L.laneS(q.ly), k = L.k * sc, x = L.sx(q.x), y = L.laneY(q.ly) + 26 * L.k * sc;
    if (q.kind === 'rock') {
      // Sombra en el carril donde va a caer (crece al bajar) y la piedra en arco.
      const gy = L.laneY(q.lane) + 26 * L.k * L.laneS(q.lane), near = Math.max(0, Math.min(1, 1 - q.z / 260));
      ctx.fillStyle = 'rgba(0,0,0,' + (0.2 + 0.35 * near) + ')'; ctx.beginPath(); ctx.ellipse(x, gy, (8 + 10 * near) * k, (3 + 3 * near) * k, 0, 0, 7); ctx.fill();
      const ry = y - q.z * L.k * 0.55;
      ctx.save(); ctx.translate(x, ry); ctx.rotate(q.spin || 0);
      ctx.fillStyle = '#8b8a86'; ctx.beginPath(); ctx.ellipse(0, 0, 11 * k, 9 * k, 0.3, 0, 7); ctx.fill();
      ctx.fillStyle = '#b4b2ac'; ctx.beginPath(); ctx.ellipse(-3 * k, -3 * k, 4 * k, 3 * k, 0, 0, 7); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(220,220,220,0.5)'; ctx.lineWidth = 2 * k; ctx.beginPath(); ctx.moveTo(x - 30 * k, ry + 2 * k); ctx.lineTo(x - 14 * k, ry); ctx.stroke();
      return;
    }
    if (q.kind === 'spikes') {
      ctx.fillStyle = '#3a3d44'; ctx.fillRect(x - 45 * k, y - 4 * k, 90 * k, 4 * k);
      ctx.fillStyle = '#c9ced8'; for (let i = 0; i < 9; i++) { const sx = x - 42 * k + i * 10 * k; ctx.beginPath(); ctx.moveTo(sx, y - 4 * k); ctx.lineTo(sx + 4 * k, y - 13 * k); ctx.lineTo(sx + 8 * k, y - 4 * k); ctx.fill(); }
      return;
    }
    shadow(x, y, 26 * k, 6 * k);
    ctx.save(); ctx.translate(x, y - 22 * k); ctx.rotate(-(q.spin || 0));
    if (q.kind === 'barrel') {
      ctx.fillStyle = '#8a2b1e'; ctx.beginPath(); ctx.arc(0, 0, 22 * k, 0, 7); ctx.fill();
      ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 4 * k; ctx.beginPath(); ctx.arc(0, 0, 15 * k, 0, 7); ctx.stroke();
      ctx.fillStyle = '#1a1a1a'; ctx.fillRect(-3 * k, -22 * k, 6 * k, 44 * k);
    } else {
      ctx.fillStyle = '#9a6a35'; ctx.fillRect(-22 * k, -22 * k, 44 * k, 44 * k);
      ctx.strokeStyle = '#5c3b17'; ctx.lineWidth = 3 * k; ctx.strokeRect(-22 * k, -22 * k, 44 * k, 44 * k);
      ctx.beginPath(); ctx.moveTo(-22 * k, -22 * k); ctx.lineTo(22 * k, 22 * k); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------- Partículas ---------- */
  function particles(S, L) {
    const SC = NS.ChaseScene;
    for (const p of S.fx) {
      const y = L.laneY(p.ly) + 26 * L.k * L.laneS(p.ly), x = L.sx(p.x), a = 1 - p.t / p.life;
      if (p.kind === 'spark') {
        ctx.strokeStyle = p.color; ctx.globalAlpha = a; ctx.lineWidth = 2 * L.k;
        const yy = y - p.z * L.k * 0.55; ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x - p.vx * 0.02 * L.k, yy + p.vz * 0.02 * L.k); ctx.stroke(); ctx.globalAlpha = 1;
      } else if (p.kind === 'drop') {
        ctx.fillStyle = 'rgba(200,240,255,' + a + ')'; ctx.beginPath(); ctx.arc(x, y - p.z * L.k * 0.55, 3 * L.k, 0, 7); ctx.fill();
      } else if (p.kind === 'splash') {
        const yy = y - p.z * L.k * 0.55, r = p.r * L.k * (0.3 + p.t / p.life);
        ctx.strokeStyle = 'rgba(220,250,255,' + a + ')'; ctx.lineWidth = 4 * L.k;
        ctx.beginPath(); ctx.ellipse(x, yy, r, r * 0.22, 0, 0, 7); ctx.stroke();
        ctx.fillStyle = 'rgba(200,240,255,' + a * 0.8 + ')';
        ctx.beginPath(); ctx.moveTo(x - r * 0.5, yy); ctx.quadraticCurveTo(x, yy - r * 1.4 * (1 - p.t / p.life), x + r * 0.5, yy); ctx.closePath(); ctx.fill();
      } else if (p.kind === 'shock') {
        const prog = p.t / p.life, r = p.r * L.k * (0.25 + prog * 1.15);
        ctx.save();
        ctx.strokeStyle = 'rgba(255,225,130,' + (0.85 * a) + ')';
        ctx.lineWidth = Math.max(1.5, (7 - 5 * prog) * L.k);
        ctx.beginPath(); ctx.ellipse(x, y - 24 * L.k, r, r * 0.34, 0, 0, 7); ctx.stroke();
        ctx.strokeStyle = 'rgba(130,235,255,' + (0.65 * a) + ')';
        ctx.lineWidth = Math.max(1, (3 - 2 * prog) * L.k);
        ctx.beginPath(); ctx.ellipse(x, y - 24 * L.k, r * 1.18, r * 0.4, 0, 0, 7); ctx.stroke();
        ctx.restore();
      } else if (p.kind === 'boom') {
        const r = p.r * L.k * (0.35 + 0.9 * (p.t / p.life));
        const bs = boomSprite();
        if (bs) {
          const prevA = ctx.globalAlpha;
          ctx.globalAlpha = prevA * Math.max(0, Math.min(1, a));
          ctx.drawImage(bs, x - r, y - r * 1.4, r * 2, r * 2);
          ctx.globalAlpha = prevA;
        } else {
          const g = ctx.createRadialGradient(x, y - r * 0.4, 1, x, y - r * 0.4, r);
          g.addColorStop(0, 'rgba(255,255,220,' + a + ')'); g.addColorStop(0.3, 'rgba(255,190,60,' + a + ')'); g.addColorStop(0.7, 'rgba(230,70,20,' + a * 0.8 + ')'); g.addColorStop(1, 'rgba(60,20,10,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - r * 0.4, r, 0, 7); ctx.fill();
        }
        ctx.strokeStyle = 'rgba(255,240,200,' + a * 0.7 + ')'; ctx.lineWidth = 3 * L.k; ctx.beginPath(); ctx.arc(x, y - r * 0.3, r * 1.25, 0, 7); ctx.stroke();
        if (SC) SC.addGlow(x, y - r * 0.4, r * 1.9, r * 1.4, [255, 160, 70], a * (0.3 + 0.6 * SC.light().night));
      }
    }
    for (const d of S.debris) {
      const y = L.laneY(d.ly) + 26 * L.k * L.laneS(d.ly) - d.z * L.k * 0.55, x = L.sx(d.x);
      ctx.save(); ctx.translate(x, y); ctx.rotate(d.rot); ctx.globalAlpha = 1 - d.t / d.life;
      ctx.fillStyle = d.color || '#3a3a40'; ctx.fillRect(-d.s * L.k / 2, -d.s * L.k / 2, d.s * L.k, d.s * L.k * 0.6);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
  /* V66 · Sensación de velocidad: zoom/FOV sutil + líneas en los bordes + viñeta, todo gateado por fxQ y por
     «reducir movimiento»/TEMBLOR. Semillas y sprite de viñeta se hacen una vez: por cuadro no se asigna nada. */
  const REDUCED = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reducedMotion = () => calmOpt || !!(REDUCED && REDUCED.matches) || shakeMul <= 0;
  const SL = (() => { const a = new Float32Array(72); let x = 1234567; for (let i = 0; i < a.length; i++) { x = (Math.imul(x, 1103515245) + 12345) | 0; a[i] = (x >>> 0) / 4294967296; } return a; })();
  let vigSprite = null;
  function speedVignette(L, amt) {
    if (vigSprite === null) {
      vigSprite = false;
      if (typeof document !== 'undefined') {
        const c = document.createElement('canvas'); c.width = c.height = 256;
        const g = c.getContext && c.getContext('2d');
        if (g) { const gr = g.createRadialGradient(128, 128, 70, 128, 128, 182); gr.addColorStop(0, 'rgba(4,6,14,0)'); gr.addColorStop(0.72, 'rgba(4,6,14,0.18)'); gr.addColorStop(1, 'rgba(4,6,14,0.85)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); vigSprite = c; }
      }
    }
    if (!vigSprite) return;
    const ga = ctx.globalAlpha; ctx.globalAlpha = amt;
    ctx.drawImage(vigSprite, 0, 0, L.W, L.H);
    ctx.globalAlpha = ga;
  }
  /** 0..1: cuánto «empuja» la velocidad (nitro = 1; sin nitro, desde 900 u/s). */
  function speedAmt(S) {
    const P = S.P;
    if (P.boostT > 0) return 1;
    if (S.state === 'finale') return 0.7;
    return Math.max(0, Math.min(1, (P.v - 900) / 220));
  }
  function speedLines(S, L, T) {
    if (fxQ < 0.6 || reducedMotion()) return;
    const amt = speedAmt(S);
    if (amt <= 0.02) return;
    if (fxQ >= 0.7) speedVignette(L, 0.42 * amt);
    const P = S.P, n = fxQ >= 0.8 ? 24 : 12;
    ctx.strokeStyle = P.boostT > 0 ? 'rgba(160,235,255,' + 0.5 * amt + ')' : 'rgba(255,255,255,' + 0.34 * amt + ')';
    ctx.lineWidth = 2; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = SL[i * 3], b = SL[i * 3 + 1], c = SL[i * 3 + 2];
      // Solo en los bordes (arriba/abajo): el centro, donde se juega, queda limpio.
      const y = (i % 2 ? 0.8 + a * 0.19 : 0.01 + a * 0.19) * L.H;
      const len = (50 + b * 130) * (0.5 + amt * 0.8), x = L.W - ((T * Math.max(P.v, 700) * 1.5 + c * 1600) % (L.W + 260)) + 60;
      ctx.moveTo(x, y); ctx.lineTo(x + len, y);
    }
    ctx.stroke();
    ctx.lineCap = 'butt';
  }
  /* V66.1: el antiguo zoom de velocidad (+4 % con nitro) se retiró: la cámara nueva se abre con el nitro
     para dar tiempo de reacción (ver CAMERA arriba). Quedan las líneas de velocidad y la viñeta. */

  /* V66 · Cadena y banner (Burnout): S.chain = { n, mult, t, best } y S.banner = { text, sub, t } vienen de la
     lógica; si aún no existen, todo esto simplemente no se dibuja. El destello lateral sale de detectar que
     chain.n subió entre cuadros (no se inventa ningún evento de near miss). */
  const CHAIN_FX = { S: null, n: 0, flashT: -9, banner: null, bannerT0: 0, bannerDir: 0, bannerLastT: null };
  function chainStep(S, T) {
    const n = S.chain && Number.isFinite(S.chain.n) ? S.chain.n : 0;
    if (CHAIN_FX.S !== S) { CHAIN_FX.S = S; CHAIN_FX.n = n; CHAIN_FX.banner = null; CHAIN_FX.bannerDir = 0; }
    else if (n > CHAIN_FX.n && n >= 2) CHAIN_FX.flashT = T;
    CHAIN_FX.n = n;
    const b = S.banner || null;
    if (b !== CHAIN_FX.banner) { CHAIN_FX.banner = b; CHAIN_FX.bannerT0 = T; CHAIN_FX.bannerDir = 0; CHAIN_FX.bannerLastT = b && Number.isFinite(b.t) ? b.t : null; }
    else if (b && Number.isFinite(b.t) && CHAIN_FX.bannerLastT != null && b.t !== CHAIN_FX.bannerLastT) {
      CHAIN_FX.bannerDir = b.t < CHAIN_FX.bannerLastT ? -1 : 1;   // t restante (<0) o transcurrido (>0), según la lógica
      CHAIN_FX.bannerLastT = b.t;
    }
  }
  /** Destello lateral breve cuando la cadena sube (sin asignaciones: franjas escalonadas en los bordes). */
  function chainFlash(S, L, T) {
    const age = T - CHAIN_FX.flashT;
    if (age < 0 || age > 0.38 || fxQ < 0.6 || reducedMotion()) return;
    const a = (1 - age / 0.38) * 0.5, w = L.W * 0.055;
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = 'rgba(255,176,64,' + (a * (1 - i * 0.32)) + ')';
      ctx.fillRect(i * w / 3, 0, w / 3 + 1, L.H);
      ctx.fillRect(L.W - (i + 1) * w / 3 - 1, 0, w / 3 + 1, L.H);
    }
  }
  /** Banner grande centrado (¡TAKEDOWN!) con entrada elástica y salida; no tapa el HUD superior. */
  function takedownBanner(S, L, T) {
    const b = S.banner;
    if (!b) return;
    const age = Math.max(0, T - CHAIN_FX.bannerT0);
    // Salida: si banner.t es restante, se desvanece en sus últimos 0,35 s; si es transcurrido, se asume que la
    // lógica lo retira a los ~1,8 s y se desvanece desde 1,45 s (confirmar con el frente de lógica).
    let out = 1;
    if (CHAIN_FX.bannerDir < 0 && Number.isFinite(b.t)) out = Math.max(0, Math.min(1, b.t / 0.35));
    else if (age > 1.45) out = Math.max(0, 1 - (age - 1.45) / 0.35);
    if (out <= 0) return;
    const text = b.text || '¡TAKEDOWN!', sub = b.sub || '';
    const et = Math.min(1, age / 0.38), ec = 1.70158;
    const ease = reducedMotion() ? 1 : 1 + (ec + 1) * Math.pow(et - 1, 3) + ec * Math.pow(et - 1, 2);   // easeOutBack
    const alpha = Math.min(1, age / 0.12) * out;
    const cy = L.H * (L.portrait ? 0.3 : 0.32);
    const big = Math.round(Math.max(26, Math.min(58, L.W / (text.length * 0.6 + 2), L.H * 0.085)));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(L.W / 2, cy); ctx.scale(Math.max(0.2, ease), Math.max(0.2, ease));
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.font = '900 ' + big + 'px system-ui,sans-serif';
    ctx.strokeStyle = 'rgba(26,8,4,0.92)'; ctx.lineWidth = Math.max(4, big * 0.18);
    ctx.strokeText(text, 0, sub ? -big * 0.32 : 0);
    ctx.fillStyle = '#ffd23c'; ctx.fillText(text, 0, sub ? -big * 0.32 : 0);
    if (sub) {
      const small = Math.round(Math.max(12, big * 0.36));
      ctx.font = '900 ' + small + 'px system-ui,sans-serif';
      ctx.strokeStyle = 'rgba(10,14,26,0.9)'; ctx.lineWidth = Math.max(3, small * 0.22);
      ctx.strokeText(sub, 0, big * 0.42);
      ctx.fillStyle = '#ffffff'; ctx.fillText(sub, 0, big * 0.42);
    }
    ctx.restore();
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }

  /* ---------- HUD de la misión ---------- */
  function hud(S, L, T) {
    // En vertical estrecho mantenemos un mínimo de lectura premier; el ancho de los paneles sigue limitado por el layout.
    const P = S.P, k = Math.max(0.88, Math.min(1.25, L.W / 900));
    const pad = 12 * k, top = 10 * k;
    const fDisplay = "'Outfit', 'Avenir Next', system-ui, sans-serif";
    const fMono = "'JetBrains Mono', 'Cascadia Mono', ui-monospace, monospace";
    ctx.save();
    // Panel izquierdo: carrocería, nitro, cadena y gatas. V66: crece solo cuando hay cadena (×2 o más).
    const chain = S.chain && S.chain.n >= 2 ? S.chain : null;
    const pw = 188 * k, ph = (chain ? 124 : 97) * k;
    ctx.fillStyle = 'rgba(12,20,34,0.82)'; rr(pad, top, pw, ph, 10 * k); ctx.fill();
    ctx.strokeStyle = 'rgba(170,200,230,0.3)'; ctx.lineWidth = 1; ctx.stroke();
    const so = img(SOFIA);
    if (ok(so)) { ctx.save(); rr(pad + 6 * k, top + 6 * k, 40 * k, 40 * k, 6 * k); ctx.clip(); ctx.fillStyle = '#284a5e'; ctx.fillRect(pad + 6 * k, top + 6 * k, 40 * k, 40 * k); ctx.drawImage(so, 50, 14, 92, 92, pad + 6 * k, top + 6 * k, 40 * k, 40 * k); ctx.restore(); }
    ctx.fillStyle = '#ffe0a3'; ctx.font = '900 ' + Math.round(10 * k) + 'px ' + fDisplay;
    ctx.fillText('MOTO', pad + 54 * k, top + 17 * k);
    for (let i = 0; i < P.maxHp; i++) {
      ctx.fillStyle = i < P.hp ? (P.hp <= 2 ? '#ff5a5a' : '#ffcf4a') : 'rgba(255,255,255,0.14)';
      rr(pad + 54 * k + i * (127 * k / P.maxHp), top + 21 * k, 127 * k / P.maxHp - 3 * k, 10 * k, 3 * k); ctx.fill();   // V116.3: del ancho de la barra de turbo
    }
    ctx.fillStyle = '#9fe8ff'; ctx.fillText('TURBO', pad + 54 * k, top + 46 * k);
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; rr(pad + 54 * k, top + 51 * k, 124 * k, 9 * k, 4 * k); ctx.fill();
    const TU = NS.Chase.TUNE, nf = Math.max(0, Math.min(1, P.nitro / (TU.nitroMax || 100)));
    const costF = (TU.boostCost || 35) / (TU.nitroMax || 100);
    ctx.fillStyle = P.boostT > 0 ? '#ffffff' : nf >= costF ? '#45d4ff' : '#2a7fa6'; rr(pad + 54 * k, top + 51 * k, 124 * k * nf, 9 * k, 4 * k); ctx.fill();
    // V66: barra segmentada por el costo (35): marcas en cada costo y la primera, destacada con su muesca.
    ctx.fillStyle = 'rgba(8,16,28,0.85)';
    for (let seg = costF; seg < 0.99; seg += costF) ctx.fillRect(pad + (54 + 124 * seg) * k - 1, top + 51 * k, 2, 9 * k);
    ctx.fillStyle = nf >= costF ? '#ffffff' : 'rgba(255,255,255,0.55)';
    const costX = pad + (54 + 124 * costF) * k;
    ctx.fillRect(costX - 1, top + 48.5 * k, 2, 14 * k);
    ctx.beginPath(); ctx.moveTo(costX - 3.5 * k, top + 44 * k); ctx.lineTo(costX + 3.5 * k, top + 44 * k); ctx.lineTo(costX, top + 48.5 * k); ctx.closePath(); ctx.fill();
    let rowY = 74;   // V116.2: a 64 los km/h quedaban encima de la barra de nitro
    if (chain) {
      const mult = Number.isFinite(chain.mult) ? chain.mult : chain.n;
      const flashAge = T - CHAIN_FX.flashT;
      ctx.fillStyle = flashAge >= 0 && flashAge < 0.3 ? '#ffffff' : '#ffb040';
      ctx.font = '900 ' + Math.round(11 * k) + 'px system-ui,sans-serif';
      ctx.fillText('CADENA ×' + mult + ' · ' + chain.n, pad + 8 * k, top + 76 * k);
      const best = Math.max(chain.best || 0, (S.stats && S.stats.chainBest) || 0);
      if (best > mult) { ctx.fillStyle = '#9aa6b5'; ctx.textAlign = 'right'; ctx.fillText('MEJOR ×' + best, pad + pw - 8 * k, top + 76 * k); ctx.textAlign = 'left'; }
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; rr(pad + 8 * k, top + 80 * k, pw - 16 * k, 6 * k, 3 * k); ctx.fill();
      const cf = Math.max(0, Math.min(1, (chain.t || 0) / (TU.chainTime || 4.5)));
      ctx.fillStyle = cf < 0.25 && Math.floor(T * 8) % 2 ? '#ff5a5a' : '#ffb040';
      if (cf > 0) { rr(pad + 8 * k, top + 80 * k, (pw - 16 * k) * cf, 6 * k, 3 * k); ctx.fill(); }
      rowY = 98;
    }
    ctx.fillStyle = '#ffffff'; ctx.font = '800 ' + Math.round(10 * k) + 'px system-ui,sans-serif';
    const kmh = Math.round(NS.Chase.SCALE && NS.Chase.SCALE.kmh ? NS.Chase.SCALE.kmh(P.v) : P.v * 0.095);   // V66: km/h reales (nitro ≈ 106)
    ctx.fillText(kmh + ' KM/H', pad + 8 * k, top + rowY * k);
    ctx.fillStyle = S.cats.cd > 0 ? '#9aa6b5' : '#b6ff8a';
    ctx.fillText(S.cats.cd > 0 ? 'GATAS ' + Math.ceil(S.cats.cd) + ' s' : 'GATAS LISTAS 🐾', pad + 8 * k, top + (rowY + 16) * k);
    ctx.fillStyle = '#ffe0a3'; ctx.textAlign = 'right';
    ctx.fillText('DERRIBOS ' + S.stats.takedowns, pad + pw - 8 * k, top + (rowY + 16) * k);
    ctx.fillText(S.stats.score + ' PTS', pad + pw - 8 * k, top + rowY * k);
    ctx.textAlign = 'left';
    // Progreso de la ruta (centro arriba).
    const SEC = NS.Chase.SECTIONS, endX = NS.Chase.BOSS_X;
    const bx = L.portrait ? pad : pad * 2 + pw, bw = L.portrait ? L.W - pad * 2 - 56 * k : Math.min(420 * k, L.W - bx - 80 * k);
    const by = L.portrait ? top + ph + 8 * k : top + 4 * k;
    ctx.fillStyle = 'rgba(10,17,32,0.88)'; rr(bx, by, bw, 34 * k, 8 * k); ctx.fill();
    ctx.strokeStyle = 'rgba(170,205,235,0.26)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(bx + 8 * k, by + 0.5, bw - 16 * k, Math.max(1, k));
    ctx.fillStyle = '#ffe0a3'; ctx.font = '900 ' + Math.round(10 * k) + 'px ' + fDisplay;
    ctx.fillText('LA CALZADA · ' + SEC[S.section].title, bx + 10 * k, by + 13 * k);
    const tx = bx + 10 * k, tw = bw - 20 * k, ty = by + 22 * k;
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(tx, ty, tw, 5 * k, 3 * k); ctx.fill();
    const prog = Math.max(0, Math.min(1, (S.routeX ? S.routeX() : P.x) / endX));
    ctx.fillStyle = '#ffcf4a'; rr(tx, ty, tw * prog, 5 * k, 3 * k); ctx.fill();
    for (const s of SEC) { ctx.fillStyle = '#fff'; ctx.fillRect(tx + tw * s.x / endX - 1, ty - 3 * k, 2, 11 * k); }
    ctx.fillStyle = '#ffcf4a'; ctx.beginPath(); ctx.arc(tx + tw * prog, ty + 2.5 * k, 5 * k, 0, 7); ctx.fill();
    // Barra del jefe.
    // V58.8.29: también la del Maestro en su moto roja (jefe del tramo 2).
    const b = S.boss && !S.boss.dead ? S.boss : S.mb && !S.mb.dead ? S.mb : null;
    if (b) {
      const bbw = bw, bbx = bx, bby = by + 40 * k;
      ctx.fillStyle = 'rgba(30,8,12,0.9)'; rr(bbx, bby, bbw, 30 * k, 7 * k); ctx.fill();
      ctx.strokeStyle = 'rgba(255,110,120,0.42)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#ff9a9a'; ctx.font = '900 ' + Math.round(11 * k) + 'px ' + fDisplay; ctx.textAlign = 'center';
      const doors = b.state === 'doors', open = b.miniboss && (b.state === 'dizzy' || (b.state === 'tele' && b.atk === 'swing'));
      ctx.fillText((doors || open) && Math.floor(T * 6) % 2 ? (doors ? '¡PUERTAS ABIERTAS · EMBISTE!' : b.state === 'dizzy' ? '¡ATURDIDO · EMBÍSTELO!' : '¡LEVANTA LA REGLA · PATÉALO!') : b.name, bbx + bbw / 2, bby + 12 * k); ctx.textAlign = 'left';
      for (let i = 0; i < b.maxHp; i++) {
        ctx.fillStyle = i < b.hp ? '#ff4a4a' : 'rgba(255,255,255,0.15)';
        rr(bbx + 10 * k + i * ((bbw - 20 * k) / b.maxHp), bby + 18 * k, (bbw - 20 * k) / b.maxHp - 3 * k, 7 * k, 3 * k); ctx.fill();
      }
    }
    ctx.restore();
  }

  /* ---------- Cuadro completo ---------- */
  /* V102 · Prop protagonista por acto en la banqueta lejana (detrás de la calle y del tráfico):
     tejuino en el arranque, operativo con torreta, grúa de la obra girando, zopilotes en el poste
     y mirador de la barranca en el acto del tráiler. Grande, animado y con letrero: se ve jugando. */
  const VIDA102 = { actos: 5, props: ['tejuino', 'operativo', 'grua', 'zopilotes', 'mirador_barranca'] };
  function drawVida102(S, L, T) {
    if (!adornos) return;   // V116.2: puestos y letreros planos sobre el panorama pintado, solo si se piden en Opciones
    const act = Math.max(0, Math.min(4, S.section | 0));
    const kind = VIDA102.props[act];
    const k = L.k, step = 700;   // vista ~727 u: con 1500 el prop quedaba fuera de cuadro en algunos actos (verificado en captura)
    const first = Math.floor((L.x1 - 500) / step) * step + 350 + act * 90;
    for (let wx = first; wx < L.x2 + 700; wx += step) {
      const x = L.sx(wx), y = L.far + 8 * k;
      if (x < -260 || x > L.W + 260) continue;
      const u = (n) => n * k * 0.62;   // la banqueta lejana solo tiene ~200 px sobre la calle: a escala completa la grua se salia por arriba (verificado en captura)
      ctx.fillStyle = 'rgba(8,10,18,0.34)';
      ctx.beginPath(); ctx.ellipse(x, y + u(3), u(72), u(8), 0, 0, Math.PI * 2); ctx.fill();
      const sign = (label, bg, fg, w) => {
        ctx.fillStyle = bg; ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x - u(w / 2), y - u(112), u(w), u(20), u(5)); else ctx.rect(x - u(w / 2), y - u(112), u(w), u(20));
        ctx.fill(); ctx.fillStyle = fg; ctx.textAlign = 'center';
        ctx.font = '900 ' + Math.max(9, u(13)) + 'px system-ui,sans-serif';
        ctx.fillText(label, x, y - u(97)); ctx.textAlign = 'left';
      };
      if (kind === 'tejuino') {
        ctx.strokeStyle = '#5a4632'; ctx.lineWidth = u(5);
        for (const dx of [-62, 62]) { ctx.beginPath(); ctx.moveTo(x + u(dx), y); ctx.lineTo(x + u(dx), y - u(88)); ctx.stroke(); }
        for (let i = 0; i < 8; i++) {
          ctx.fillStyle = i % 2 ? '#1d7a4a' : '#f6efe0';
          ctx.beginPath();
          ctx.moveTo(x + u(-76 + i * 19), y - u(108)); ctx.lineTo(x + u(-57 + i * 19), y - u(108));
          ctx.lineTo(x + u(-52 + i * 19), y - u(92)); ctx.lineTo(x + u(-71 + i * 19), y - u(92)); ctx.closePath(); ctx.fill();
        }
        sign('TEJUINO', '#173a2a', '#ffe9a8', 104);
        ctx.fillStyle = '#8a5a34'; ctx.fillRect(x - u(66), y - u(46), u(132), u(46));
        ctx.fillStyle = '#d8c8a8'; ctx.fillRect(x - u(66), y - u(52), u(132), u(8));
        ctx.fillStyle = 'rgba(220,240,250,0.75)';
        ctx.beginPath(); ctx.ellipse(x - u(28), y - u(72), u(24), u(22), 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e8a04c';
        ctx.beginPath(); ctx.ellipse(x - u(28), y - u(64), u(21), u(14), 0, 0, Math.PI); ctx.fill();
        ctx.strokeStyle = '#7a4a20'; ctx.lineWidth = u(4);
        ctx.beginPath(); ctx.moveTo(x - u(28), y - u(88));
        ctx.lineTo(x - u(28) + Math.sin(T * 2.6) * u(16), y - u(112)); ctx.stroke();
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = ['#e84c3d', '#f7d154', '#7ac74f', '#f39c2c'][i];
          ctx.beginPath(); ctx.arc(x + u(16 + i * 15), y - u(60), u(8), 0, Math.PI * 2); ctx.fill();
        }
      } else if (kind === 'operativo') {
        ctx.fillStyle = '#e8ecf2'; ctx.fillRect(x - u(78), y - u(44), u(156), u(34));
        ctx.fillStyle = '#274b63'; ctx.fillRect(x - u(78), y - u(30), u(156), u(9));
        ctx.fillStyle = '#dfe6f0'; ctx.beginPath();
        ctx.moveTo(x - u(46), y - u(44)); ctx.lineTo(x - u(24), y - u(68)); ctx.lineTo(x + u(34), y - u(68)); ctx.lineTo(x + u(56), y - u(44)); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#274b63'; ctx.fillRect(x - u(20), y - u(64), u(24), u(16)); ctx.fillRect(x + u(10), y - u(64), u(24), u(16));
        for (const dx of [-48, 48]) {
          ctx.fillStyle = '#1c1f26'; ctx.beginPath(); ctx.arc(x + u(dx), y - u(9), u(15), 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#9aa4b4'; ctx.beginPath(); ctx.arc(x + u(dx), y - u(9), u(6), 0, Math.PI * 2); ctx.fill();
        }
        const on = Math.floor(T * 5) % 2 === 0;
        ctx.fillStyle = on ? '#ff4050' : '#7a1c26'; ctx.fillRect(x - u(24), y - u(80), u(24), u(12));
        ctx.fillStyle = on ? '#204a8a' : '#4090ff'; ctx.fillRect(x, y - u(80), u(24), u(12));
        const g = ctx.createRadialGradient(x, y - u(74), u(4), x, y - u(74), u(96));
        g.addColorStop(0, on ? 'rgba(255,64,80,0.4)' : 'rgba(64,144,255,0.4)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - u(74), u(96), 0, Math.PI * 2); ctx.fill();
        sign('OPERATIVO', '#101c2c', '#ffffff', 112);
        for (const dx of [-96, 96]) {
          ctx.fillStyle = '#e8722a'; ctx.beginPath();
          ctx.moveTo(x + u(dx - 11), y); ctx.lineTo(x + u(dx), y - u(34)); ctx.lineTo(x + u(dx + 11), y); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#ffffff'; ctx.fillRect(x + u(dx - 7), y - u(20), u(14), u(6));
        }
      } else if (kind === 'grua') {
        ctx.strokeStyle = '#e8a02c'; ctx.lineWidth = u(7);
        ctx.beginPath(); ctx.moveTo(x - u(70), y); ctx.lineTo(x - u(70), y - u(150)); ctx.stroke();
        ctx.lineWidth = u(3);
        for (let i = 0; i < 6; i++) {
          ctx.beginPath(); ctx.moveTo(x - u(80), y - u(i * 25)); ctx.lineTo(x - u(60), y - u(i * 25 + 25)); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x - u(60), y - u(i * 25)); ctx.lineTo(x - u(80), y - u(i * 25 + 25)); ctx.stroke();
        }
        const sway = Math.sin(T * 0.9) * u(10);
        ctx.strokeStyle = '#c97e1c'; ctx.lineWidth = u(6);
        ctx.beginPath(); ctx.moveTo(x - u(96), y - u(150)); ctx.lineTo(x + u(96), y - u(150)); ctx.stroke();
        ctx.lineWidth = u(2.4); ctx.strokeStyle = '#5a4632';
        ctx.beginPath(); ctx.moveTo(x - u(70), y - u(172)); ctx.lineTo(x + u(96), y - u(150)); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - u(70), y - u(172)); ctx.lineTo(x - u(96), y - u(150)); ctx.stroke();
        ctx.fillStyle = '#c97e1c'; ctx.fillRect(x - u(84), y - u(176), u(28), u(14));
        const hx = x + u(58) + sway;
        ctx.strokeStyle = '#2c2c34'; ctx.lineWidth = u(2.6);
        ctx.beginPath(); ctx.moveTo(x + u(58), y - u(150)); ctx.lineTo(hx, y - u(84)); ctx.stroke();
        ctx.fillStyle = '#9aa4b4'; ctx.fillRect(hx - u(34), y - u(84), u(68), u(16));
        ctx.fillStyle = '#6a7484'; ctx.fillRect(hx - u(34), y - u(72), u(68), u(4));
        sign('OBRA', '#e8722a', '#ffffff', 76);
      } else if (kind === 'zopilotes') {
        ctx.strokeStyle = '#4a3626'; ctx.lineWidth = u(7);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - u(138)); ctx.stroke();
        ctx.lineWidth = u(5);
        ctx.beginPath(); ctx.moveTo(x - u(62), y - u(124)); ctx.lineTo(x + u(62), y - u(124)); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - u(44), y - u(100)); ctx.lineTo(x + u(44), y - u(100)); ctx.stroke();
        ctx.strokeStyle = 'rgba(30,30,38,0.7)'; ctx.lineWidth = u(2);
        ctx.beginPath(); ctx.moveTo(x - u(62), y - u(124)); ctx.quadraticCurveTo(x, y - u(104), x + u(62), y - u(124)); ctx.stroke();
        for (let i = 0; i < 4; i++) {
          const bx = x + u(-46 + i * 30), by = y - u(124) + Math.sin(i / 3 * Math.PI) * u(9);
          const bob = Math.sin(T * 2.2 + i * 1.7) * u(2.4);
          ctx.fillStyle = '#26262e';
          ctx.beginPath(); ctx.ellipse(bx, by - u(12) + bob, u(13), u(9), 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#8a5a4a';
          ctx.beginPath(); ctx.arc(bx + u(12), by - u(20) + bob, u(5.4), 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#26262e'; ctx.lineWidth = u(4);
          ctx.beginPath(); ctx.moveTo(bx - u(10), by - u(14) + bob); ctx.lineTo(bx - u(24), by - u(4) + bob); ctx.stroke();
          if (i === 1) {
            const flap = Math.sin(T * 3.4) * u(12);
            ctx.lineWidth = u(6);
            ctx.beginPath(); ctx.moveTo(bx, by - u(16)); ctx.lineTo(bx - u(34), by - u(34) - flap); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(bx, by - u(16)); ctx.lineTo(bx + u(34), by - u(34) + flap); ctx.stroke();
          }
        }
        sign('LOS ZOPILOTES', '#1c1c24', '#f2c14e', 132);
      } else {
        ctx.strokeStyle = '#6a5138'; ctx.lineWidth = u(5);
        for (const dx of [-78, -39, 0, 39, 78]) { ctx.beginPath(); ctx.moveTo(x + u(dx), y); ctx.lineTo(x + u(dx), y - u(44)); ctx.stroke(); }
        ctx.lineWidth = u(6);
        ctx.beginPath(); ctx.moveTo(x - u(86), y - u(44)); ctx.lineTo(x + u(86), y - u(44)); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - u(86), y - u(22)); ctx.lineTo(x + u(86), y - u(22)); ctx.stroke();
        for (const dx of [-24, 0, 24]) {
          ctx.strokeStyle = '#4a4638'; ctx.lineWidth = u(4);
          ctx.beginPath(); ctx.moveTo(x + u(dx), y - u(44)); ctx.lineTo(x + u(dx * 1.7), y); ctx.stroke();
        }
        ctx.save(); ctx.translate(x, y - u(56)); ctx.rotate(-0.3 + Math.sin(T * 0.8) * 0.09);
        ctx.fillStyle = '#c9962e'; ctx.fillRect(u(-8), u(-10), u(72), u(20));
        ctx.fillStyle = '#8a6420'; ctx.fillRect(u(54), u(-12), u(15), u(24));
        ctx.fillStyle = '#bfe8ff'; ctx.beginPath(); ctx.arc(u(67), 0, u(7), 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        sign('BARRANCA', '#2e4a2e', '#eaffea', 104);
      }
    }
  }
  function draw(S, T) {
    if (!ctx || !S || !S.P) return;
    const dtR = Math.max(0, Math.min(0.1, T - lastT)); lastT = T;
    const L = layout(S, dtR);
    // El contexto es compartido con el render de plataformas: se fija el estado de texto en cada cuadro.
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.globalAlpha = 1; ctx.lineCap = 'butt';
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = fxQ >= 0.85 ? 'high' : 'medium';
    if (LZ) LZ.nuevoCuadro();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!LZ || camY || S.shakeT > 0 || VFX.punch > 0 || S.state === 'finale' || S.state === 'won') { ctx.fillStyle = '#0b0f1c'; ctx.fillRect(0, 0, canvas.width, canvas.height); }   // V116.4: solo si algo puede dejar un hueco
    const sh = S.shakeT > 0 ? S.shakeT * 14 * shakeMul : 0;
    const ox = sh ? Math.sin(T * 97) * sh : 0, oy = sh ? Math.cos(T * 83) * sh : 0;
    ctx.setTransform(L.dpr, 0, 0, L.dpr, ox * L.dpr, oy * L.dpr);
    // Cámara vertical: sigue al camión cuando vuela alto o cae a la barranca (el fondo lejano se mueve menos).
    const P = S.P, busY = L.laneY(P.ly) + 26 * L.k * L.laneS(P.ly) - P.z * L.k * 0.55 - 60 * L.k;
    const lo = L.H * 0.26, hi = L.H * 0.6;
    const want = busY < lo ? lo - busY : busY > hi ? hi - busY : 0;
    frameDt = dtR * (S.timeScale || 1);   // V58.8.30: en cámara lenta las llantas también van lentas
    camY += (want - camY) * Math.min(1, dtR * 10);
    if (Math.abs(camY) < 0.3 && want === 0) camY = 0;
    // V64.4 · Escena nueva (chase_scene.js): luz del tramo, cielo, asfalto, banqueta, clima, gradación y luces.
    const SC = NS.ChaseScene;
    if (SC) { SC.setQuality(fxQ); SC.resetQueues(); SC.frame(S, L, T); }
    chainStep(S, T);
    const zoomX = L.sx(P.x), zoomY = L.laneY(P.ly);
    ctx.save(); ctx.translate(0, camY * 0.6);
    backdrop(S, L);
    if (SC) { SC.layer(ctx); SC.sky(ctx, S, L, T); }
    sidewalk(S, L);
    drawVida102(S, L, T);   // V102: prop protagonista por acto en la banqueta lejana
    if (SC) SC.haze(ctx, L);
    ctx.restore();
    // V116.2: en los saltos el fondo sube menos que la calle; el hueco entre los dos se rellena con asfalto (antes se
    // colaba una franja celeste a media pantalla).
    if (camY > 0) { ctx.fillStyle = '#4b4a56'; ctx.fillRect(0, L.far + camY * 0.6 - 0.5, L.W, camY * 0.4 + 3); }
    vfxStep(S, frameDt);
    ctx.save(); ctx.translate(0, camY);
    // V58.8.30 golpe de cámara (aterrizar, despegar, encender el nitro), centrado en Sofía.
    const punch = VFX.punch > 0.002 && shakeMul > 0 ? VFX.punch * Math.min(1, shakeMul) : 0;
    if (punch > 0.0004) {
      const z = 1 + punch;
      ctx.translate(zoomX, zoomY); ctx.scale(z, z); ctx.translate(-zoomX, -zoomY);
    }
    if (SC) SC.layer(ctx);
    road(S, L, T);
    farTraffic(S, L);
    vfxGround(L);
    if (SC) SC.splashes(ctx, S, L, T);
    // Letreros de obra (en la banqueta lejana) y objetos por carril, de lejos a cerca.
    const staticsAll = S.course.statics;
    for (let i = 0; i < staticsAll.length; i++) {
      const s = staticsAll[i];
      if (s.x > L.x2) break;
      if (s.x > L.x1 && s.kind === 'sign') drawStatic(s, L, T);
    }
    // Los carriles marcados se leen siempre: con la escena nueva van al final, sin gradación.
    if (SC) SC.addUI(() => laneWarnings(S, L, T)); else laneWarnings(S, L, T);
    const drawables = CACHE.drawables;
    drawables.length = 0;
    for (let i = 0; i < staticsAll.length; i++) {
      const s = staticsAll[i];
      if (s.x > L.x2) break;
      if (s.x > L.x1 && s.kind !== 'sign' && !s.got) drawables.push({ ly: s.lane - 0.01, z: 0, kind: 0, item: s });
    }
    for (let i = 0; i < S.foes.length; i++) {
      const f = S.foes[i];
      if (f.x > L.x1 - 300 && f.x < L.x2 + 300) drawables.push({ ly: f.ly, z: 0, kind: 1, item: f });
    }
    for (let i = 0; i < S.projectiles.length; i++) {
      const q = S.projectiles[i];
      if (q.x > L.x1 && q.x < L.x2) drawables.push({ ly: q.ly + 0.01, z: 0, kind: 2, item: q });
    }
    drawables.push({ ly: S.P.ly + (S.P.air ? 0.4 : 0.005), z: S.P.z, kind: 3, item: S.P });
    drawables.sort((a, b) => a.ly - b.ly);
    // De noche el escenario se oscurece un poco antes que lo que se juega (así la moto y los rivales se leen).
    if (SC) SC.gradeEnv(ctx, L);
    for (let i = 0; i < drawables.length; i++) {
      const d = drawables[i];
      if (d.kind === 0) drawStatic(d.item, L, T);
      else if (d.kind === 1) car(d.item, L, T, S);
      else if (d.kind === 2) projectile(d.item, L, T);
      else bus(S, L, T);
    }
    particles(S, L);
    vfxBurst(S, L);
    if (SC) SC.nearRow(ctx, S, L, T);
    if (NS.NextGenFX && NS.NextGenFX.drawChasePost) NS.NextGenFX.drawChasePost(ctx, S, L, T, fxQ);
    ctx.restore();
    if (SC) {
      SC.petals(ctx, S, L, T);
      SC.grade(ctx, L);
      SC.lightPass(ctx);
      SC.uiPass(ctx);
      SC.rain(ctx, S, L, T);
      SC.post(ctx, S, L, T, camY * 0.6);
    }
    speedLines(S, L, T);
    chainFlash(S, L, T);
    // Cámara lenta: franjas de cine, velo frío y halo táctico alrededor de Sofía.
    const slow = Math.max(0, Math.min(1, (1 - S.timeScale) / (1 - NS.Chase.TUNE.slowmo)));
    if (slow > 0.02) {
      const bar = L.H * 0.085 * slow;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, L.W, bar); ctx.fillRect(0, L.H - bar, L.W, bar);
      ctx.fillStyle = 'rgba(60,120,200,' + 0.14 * slow + ')'; ctx.fillRect(0, 0, L.W, L.H);
      const px = L.sx(P.x), py = L.laneY(P.ly) - P.z * L.k * 0.55 - 35 * L.k + camY;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(135,235,255,' + (0.36 * slow).toFixed(3) + ')';
      ctx.lineWidth = 2.6 * L.k;
      ctx.beginPath(); ctx.ellipse(px, py, 95 * L.k * (1.1 - 0.15 * slow), 48 * L.k, 0, 0, 7); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,222,128,' + (0.28 * slow).toFixed(3) + ')';
      ctx.lineWidth = 1.6 * L.k;
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + T * 2.4;
        const r0 = 76 * L.k, r1 = (118 + (i % 2) * 26) * L.k;
        ctx.beginPath();
        ctx.moveTo(px + Math.cos(ang) * r0, py + Math.sin(ang) * r0 * 0.55);
        ctx.lineTo(px + Math.cos(ang) * r1, py + Math.sin(ang) * r1 * 0.55);
        ctx.stroke();
      }
      ctx.restore();
    }
    // Sirenas: cuando una patrulla está cerca, los bordes de la pantalla destellan rojo/azul.
    let near = false;
    for (let i = 0; i < S.foes.length; i++) {
      const f = S.foes[i];
      if (!f.dead && f.kind === 'patrol' && Math.abs(f.x - S.P.x) < 700) { near = true; break; }
    }
    if (near) {
      const on = reducedMotion() ? 0 : Math.floor(T * 6) % 2;   // V116.1: en «tranquilo» queda fijo, sin parpadeo
      const wKey = String(Math.round(L.W));
      if (LZ) orillasDeSirena(on); else {
      if (CACHE.sirenKey !== wKey) {
        CACHE.sirenKey = wKey;
        const g0 = ctx.createLinearGradient(0, 0, L.W, 0);
        g0.addColorStop(0, 'rgba(40,90,255,0.22)'); g0.addColorStop(0.15, 'rgba(0,0,0,0)');
        g0.addColorStop(0.85, 'rgba(0,0,0,0)'); g0.addColorStop(1, 'rgba(255,40,60,0.22)');
        const g1 = ctx.createLinearGradient(0, 0, L.W, 0);
        g1.addColorStop(0, 'rgba(255,40,60,0.22)'); g1.addColorStop(0.15, 'rgba(0,0,0,0)');
        g1.addColorStop(0.85, 'rgba(0,0,0,0)'); g1.addColorStop(1, 'rgba(40,90,255,0.22)');
        CACHE.siren0 = g0; CACHE.siren1 = g1;
      }
      ctx.fillStyle = on ? CACHE.siren1 : CACHE.siren0; ctx.fillRect(0, 0, L.W, L.H);
      }
    }
    if (S.state === 'playing') bossCard(S, L, dtR);
    takedownBanner(S, L, T);   // V66: bajo el HUD (este se dibuja encima), sobre la acción
    // V116.3: en el salto final el marcador se va antes de que salga el letrero grande (se encimaban un segundo).
    const hudA = S.state !== 'finale' ? 1 : 1 - (S.finale ? S.finale.t : 1) / 0.28;
    if (hudA > 0) { ctx.globalAlpha = hudA; hud(S, L, T); ctx.globalAlpha = 1; }
    // Final: entrada cinematográfica de Sofía, salto y caída a la barranca.
    if (S.state === 'finale' || S.state === 'won') {
      const F = S.finale || {}, t = F.t || 9, after = F.splash ? t - F.splashT : -1;
      const cine = Math.min(1, t / 0.55);
      const bar = L.H * 0.075 * cine;
      ctx.fillStyle = 'rgba(0,0,0,0.92)'; ctx.fillRect(0, 0, L.W, bar); ctx.fillRect(0, L.H - bar, L.W, bar);
      if (!F.splash && t > 0.3) {
        const ty = L.H * (L.portrait ? 0.16 : 0.14) + 8;
        ctx.fillStyle = 'rgba(255,240,200,0.92)'; ctx.font = '900 ' + Math.round(Math.min(38, L.W / 16)) + 'px system-ui,sans-serif'; ctx.textAlign = 'center';
        ctx.strokeStyle = '#1a1020'; ctx.lineWidth = 6; ctx.strokeText('¡SALTO A LA BARRANCA!', L.W / 2, ty); ctx.fillText('¡SALTO A LA BARRANCA!', L.W / 2, ty); ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = '800 ' + Math.round(Math.min(20, L.W / 34)) + 'px system-ui,sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(t < 1.35 ? 'SOFÍA: ¡AGÁRRATE, LUNA! ¡MORITA, ABRE CAMINO!' : 'SOFÍA: ¡POR FIN TE ALCANCÉ!', L.W / 2, ty + 34); ctx.textAlign = 'left';
      }
      if (F.splash && after > 0.15) { ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.font = '900 ' + Math.round(Math.min(28, L.W / 22)) + 'px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.fillText('¡LA CALZADA QUEDA ATRÁS!', L.W / 2, L.H * 0.22); ctx.textAlign = 'left'; }
      const w = after < 0 ? 0 : Math.max(0, Math.min(1, (after - 0.5) / 0.9));
      if (w > 0) { ctx.fillStyle = 'rgba(255,255,255,' + w + ')'; ctx.fillRect(0, 0, L.W, L.H); }
    }
    if (S.flashT > 0) { ctx.fillStyle = 'rgba(255,250,235,' + Math.min(0.6, S.flashT * 2.4) + ')'; ctx.fillRect(0, 0, L.W, L.H); }
  }

  NS.ChaseRender = { init, draw, vida102: VIDA102, setOptions, urls, sofiaPose, CAMERA, layout, cardArt, cameraState: () => ({ zoom: camState.zoom, anchor: camState.anchor }), WHEELS: { RIDER_WHEELS, MJEFE_WHEELS, SENORA_WHEELS }, SENORA, SOFIA_MOTO };
})(typeof globalThis !== 'undefined' ? globalThis : window);

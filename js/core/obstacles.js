/* ¡Se me fue el camión! — obstáculos (sin DOM).
   púas     · estáticas; dañan al tocarlas.
   cable    · ciclo apagado → aviso (parpadeo) → corriente; solo dañan con corriente.
   charco   · modifica la fricción de la superficie (lo lee la física); no daña.
   maceta   · cuelga bajo una cornisa; al pasar por debajo tiembla 0,5 s y cae; reaparece al cabo de 6 s fuera de cámara.
   Las cajas rompibles son sólidos (world.solids, kind 'crate'): el dash las rompe.
   V58.3:
   corriente · (mar) franja de agua que alterna calma → aviso → corriente fuerte. Fuerte, arrastra a Sofía de lado
               más rápido de lo que nada (P.flowX lo suma la física al nadar); se sale nadando arriba/abajo o con DASH.
               No daña. Solo cambia la velocidad horizontal: la física sigue chocando con paredes y repisas.
   asteroide · (Luna) sobre una plataforma: con Sofía cerca, una mira roja marca dónde caerá (aviso de 1 s); luego
               la roca baja en diagonal y estalla al tocar el piso. Daña al tocarla (en el aire o en el impacto).
   V64.2 · tren    · (Metro L3 · Hora pico) cada vía tiene su reloj: VERDE (libre) → AVISO (semáforo ámbar y faros en
               el túnel) → PASO (el tren cruza de portal a portal) → VERDE… Las pausas en verde salen en orden de una
               lista fija (sin azar). La vía «despierta» al acercarse Sofía; lejos de ella su reloj se congela en
               verde (ningún tren la espera a medio paso). Tocar el tren lastima una vez por paso; los enemigos que
               toca mueren arrollados (el jefe pierde 2 de vida). Las vías locales (`ride`) tienen techo: una tarima
               (kind 'train') que existe mientras el tren pasa y se puede surfear. La vía de maniobras (`manual`) no
               tiene reloj: la llama la PALANCA (patada o dash) y después se enfría. Las puertas de los vagones
               estacionados abren y cierran en ciclo, sin cerrarse nunca encima de alguien. */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};
  // Identificador estable por mundo: el contador vive en W, así dos construcciones iguales dan los mismos IDs.
  const nid = (W, scope, type) => { W._hazardSerial = (W._hazardSerial || 0) + 1; return `${scope || 'w'}:${type}:${W._hazardSerial}`; };

  const SPARK = { off: 1.7, warn: 0.6, on: 1.1, height: 26 };
  const POT = { trigger: 64, shake: 0.5, gravity: 1400, respawn: 6, r: 12 };
  // V58.3 · speed: arrastre en u/s con la corriente fuerte (Sofía nada a 215; su DASH, a 440). ramp: s en llegar a toda fuerza.
  const CURRENT = { calm: 2.4, warn: 1.0, strong: 2.8, speed: 290, ramp: 0.35, h: 150 };
  // V58.3 · wait: pausa entre caídas (s, mín–máx); rise/run: de dónde viene la roca respecto al punto de impacto.
  const ASTEROID = { wait: [1.6, 3.4], warn: 1.0, fall: 0.55, rise: 300, run: 200, r: 17, impact: 0.5, nearY: 520, nearX: 760 };
  // V64.2 · Metro: alto del tren y largo de cada vagón (u), distancia a la que despierta una vía, margen de «¡por un
  // pelo!» sobre el techo, enfriamiento de la palanca, alcance de la patada a la palanca y ciclo de las puertas (s).
  const TREN = { height: 86, car: 150, gap: 8, wake: 470, near: 36, cool: 2.2, leverR: 46, inset: 3,   // V69 enfriamiento palanca 3,2→2,2 s
    doorOpen: 2.6, doorShut: 2.4, chime: 0.6 };

  function addSpikes(W, o) {
    const h = { type: 'spikes', id: nid(W, o.scope, 'puas'), x1: o.x - o.w / 2, x2: o.x + o.w / 2, y: o.y, h: 20, scene: o.scene, region: o.region || 'main', plat: o.plat || null };
    W.hazards.push(h); return h;
  }
  function addSpark(W, o) {
    const h = { type: 'spark', id: nid(W, o.scope, 'cable'), x1: o.x - o.w / 2, x2: o.x + o.w / 2, y: o.y, t: o.phase || 0, state: 'off', scene: o.scene, region: o.region || 'main', plat: o.plat || null };
    W.hazards.push(h); return h;
  }
  function addPuddle(W, o) {
    const h = { type: 'puddle', id: nid(W, o.scope, 'charco'), x1: o.x - o.w / 2, x2: o.x + o.w / 2, y: o.y, scene: o.scene, region: o.region || 'main', plat: o.plat };
    W.hazards.push(h); return h;
  }
  function addPot(W, o) {
    const h = { type: 'pot', id: nid(W, o.scope, 'maceta'), x: o.x, hangY: o.hangY, floorY: o.floorY, y: o.hangY + POT.r, vy: 0, state: 'idle', t: 0, scene: o.scene, region: o.region || 'main', plat: o.plat };
    W.hazards.push(h); return h;
  }

  function addCurrent(W, o) {
    const h = { type: 'current', id: nid(W, o.scope, 'corriente'), x1: o.x1, x2: o.x2, y1: o.y1, y2: o.y2, dir: o.dir < 0 ? -1 : 1,
      speed: o.speed || CURRENT.speed, t: o.phase || 0, state: 'calm', k: 0, scene: o.scene, region: o.region || 'main' };
    h.state = currentState(h.t);
    W.hazards.push(h); return h;
  }
  function addAsteroid(W, o) {
    const pl = o.plat;
    const h = { type: 'asteroid', id: nid(W, o.scope, 'asteroide'), plat: pl, x1: pl.x1 + 24, x2: pl.x2 - 24, y: pl.y, dir: o.dir < 0 ? -1 : 1,
      state: 'idle', t: 0, wait: o.wait != null ? o.wait : ASTEROID.wait[0], seed: o.seed || 0, n: 0, tx: (pl.x1 + pl.x2) / 2, rx: 0, ry: 0,
      scene: o.scene, region: o.region || 'main' };
    W.hazards.push(h); return h;
  }
  /** o: { scope, x1, x2 (bocas del túnel), y (piso de la vía), dir, cars, speed (u/s), green: [s…], warn (s), first,
      manual, ride, express, label, reaction (CONFIG.difficulty: alarga o acorta pausas y avisos), scene, region } */
  function addTrain(W, o) {
    const cars = Math.max(1, o.cars | 0), k = o.reaction || 1;
    const carLen = o.car || TREN.car;
    const h = { type: 'tren', id: nid(W, o.scope, 'tren'), x1: o.x1, x2: o.x2, y: o.y, dir: o.dir < 0 ? -1 : 1, cars,
      car: carLen, length: cars * carLen + (cars - 1) * TREN.gap, height: o.height || TREN.height, speed: o.speed,
      livery: o.livery || null, bossSafe: !!o.bossSafe, interlock: !!o.interlock,
      green: (o.green && o.green.length ? o.green : [3]).map((g) => g * k), gi: 0, warnT: (o.warn || 2) * k,
      first: o.first === 'warn' ? 'warn' : 'green', manual: !!o.manual, ride: !!o.ride, express: !!o.express, label: o.label || 'VÍA',
      state: 'idle', t: 0, dur: 0, x: null, pass: 0, hitPass: 0, nearPass: 0, surfPass: 0, roof: null, lever: null,
      scene: o.scene, region: o.region || 'main' };
    h.passT = (h.x2 - h.x1 + h.length) / h.speed;   // de que asoma la trompa hasta que se pierde la cola
    W.hazards.push(h);
    return h;
  }
  function currentState(t) {
    const cycle = CURRENT.calm + CURRENT.warn + CURRENT.strong, ph = ((t % cycle) + cycle) % cycle;
    return ph < CURRENT.calm ? 'calm' : ph < CURRENT.calm + CURRENT.warn ? 'warn' : 'strong';
  }
  const inCurrent = (h, P) => P.x >= h.x1 && P.x <= h.x2 && P.y >= h.y1 && P.y <= h.y2;
  // Pseudoazar determinista (mismo mundo → mismas pausas): fracción de un seno grande.
  const frac = (v) => { const x = Math.sin(v) * 43758.5453; return x - Math.floor(x); };

  function updateCurrent(h, P, dt, ctx, ev) {
    h.t += dt;
    const prev = h.state;
    h.state = currentState(h.t);
    const goal = h.state === 'strong' ? 1 : 0;
    h.k += Math.max(-dt / CURRENT.ramp, Math.min(dt / CURRENT.ramp, goal - h.k));
    if (prev !== h.state && h.state === 'strong' && Math.abs(P.y - (h.y1 + h.y2) / 2) < 320) ev.push({ type: 'currentOn', hazard: h, inside: !!(P.water && inCurrent(h, P)) });
    if (!P.dead && P.water && h.k > 0 && inCurrent(h, P)) P.flowX += h.dir * h.speed * h.k;
  }

  function updateAsteroid(h, P, dt, ctx, ev) {
    const A = ASTEROID;
    h.t += dt;
    if (h.state === 'idle') {
      const near = Math.abs(P.y - h.y) < A.nearY && Math.abs(P.x - (h.x1 + h.x2) / 2) < A.nearX;
      if (h.t >= h.wait && near && !P.dead && !ctx.busy) {
        // Apunta a donde está Sofía si anda por esa plataforma; si no, a un punto de la plataforma.
        const onIt = Math.abs(P.y + P.h / 2 - h.y) < 160 && P.x > h.x1 - 60 && P.x < h.x2 + 60;
        h.tx = onIt ? Math.max(h.x1, Math.min(h.x2, P.x)) : h.x1 + (h.x2 - h.x1) * frac(h.seed * 7.1 + h.n * 3.3);
        h.state = 'warn'; h.t = 0;
        ev.push({ type: 'asteroidWarn', hazard: h });
      }
    } else if (h.state === 'warn') {
      if (h.t >= A.warn) { h.state = 'fall'; h.t = 0; }
    } else if (h.state === 'fall') {
      const p = Math.min(1, h.t / A.fall);
      h.rx = h.tx - h.dir * A.run * (1 - p); h.ry = h.y - 12 - A.rise * (1 - p);
      if (p >= 1) {
        h.state = 'impact'; h.t = 0; h.n++;
        h.wait = A.wait[0] + (A.wait[1] - A.wait[0]) * frac(h.seed * 1.7 + h.n * 2.9);
        ev.push({ type: 'asteroidImpact', hazard: h, x: h.tx, y: h.y });
      }
    } else if (h.state === 'impact') {
      if (h.t >= A.impact) { h.state = 'idle'; h.t = 0; }
    }
  }
  /** Caja de daño del asteroide en su estado actual (null si no daña). */
  function asteroidBox(h) {
    const r = ASTEROID.r;
    if (h.state === 'fall') return { x1: h.rx - r, y1: h.ry - r, x2: h.rx + r, y2: h.ry + r };
    if (h.state === 'impact' && h.t < 0.12) return { x1: h.tx - 30, y1: h.y - 30, x2: h.tx + 30, y2: h.y + 2 };   // la onda del impacto
    return null;
  }

  /* ---------- V64.2 · Trenes del metro ---------- */
  /** Tramo visible del tren (recortado a las bocas del túnel) o null si no está pasando. `a`–`b`: el tren entero. */
  function trainSpan(h) {
    if (h.state !== 'pass' || typeof h.x !== 'number') return null;
    const a = h.dir > 0 ? h.x - h.length : h.x, b = a + h.length;
    const x1 = Math.max(a, h.x1), x2 = Math.min(b, h.x2);
    return x2 > x1 ? { x1, x2, a, b } : null;
  }
  /** Caja de daño del tren en este paso (null si no está pasando). */
  function trainBox(h) {
    const s = trainSpan(h);
    return s ? { x1: s.x1 + TREN.inset, y1: h.y - h.height + TREN.inset, x2: s.x2 - TREN.inset, y2: h.y - 2 } : null;
  }
  const nextGreen = (h) => h.green[h.gi++ % h.green.length];
  /** Sofía cerca de la vía (en la misma región): la vía despierta y su reloj corre. */
  const trainNear = (h, P, ctx) => ctx.region === h.region && !P.dead && Math.abs(P.y + P.h / 2 - h.y) < TREN.wake;
  /** Segundos que faltan para que asome el tren (0 si ya pasa; null si la vía duerme o espera su palanca). */
  function trainEta(h) {
    if (h.state === 'pass') return 0;
    if (h.state === 'warn') return Math.max(0, h.warnT - h.t);
    if (h.state === 'green') return Math.max(0, h.dur - h.t) + h.warnT;
    return null;
  }

  /** Registro ferroviario del mundo (V72): todas las escenas con vías; W.metro es alias de la Línea 3. */
  function railOf(W) {
    if (W.rail) return W.rail;
    const M = W.metro;
    return M ? { trains: M.trains, doors: M.doors, pits: M.pits, shafts: M.shafts, portals: M.portals, cars: M.cars, byScene: { [M.scene]: M } }
      : { trains: [], doors: [], pits: [], shafts: [], portals: [], cars: [], byScene: {} };
  }
  /** V72 interbloqueo: una vía no entra en aviso si su vecina (misma escena, ±1) avisa o pasa. */
  function neighbourBusy(W, h) {
    if (!h.interlock) return false;
    return railOf(W).trains.some((o) => o !== h && o.scene === h.scene && Math.abs(o.track - h.track) === 1 &&
      (o.state === 'warn' || o.state === 'pass'));
  }

  function tickTrain(h, P, dt, ctx, ev, W) {
    const near = trainNear(h, P, ctx);
    if (h.state === 'idle') {
      if (!near) return;
      h.t = 0;
      if (h.manual) h.state = 'ready';
      else if (h.first === 'warn') { h.state = 'warn'; ev.push({ type: 'trenWarn', hazard: h }); }
      else { h.state = 'green'; h.dur = nextGreen(h); }
      return;
    }
    // Lejos de Sofía el reloj se congela en verde (o con la palanca en espera); un aviso o un paso sí terminan.
    if (!near && (h.state === 'green' || h.state === 'ready' || h.state === 'cool')) return;
    h.t += dt;
    if (h.state === 'green') {
      // V72: con la vecina en aviso/paso, el verde se estira (nunca dos trenes a la vez en vías vecinas).
      if (h.t >= h.dur && !neighbourBusy(W, h)) { h.state = 'warn'; h.t = 0; ev.push({ type: 'trenWarn', hazard: h }); }
    } else if (h.state === 'warn') {
      // V69 gracia de aterrizaje: caer desde arriba a la vía con aviso <0,9 s extiende el aviso a ≥1,2 s, una vez por paso.
      const foot = P.y + P.h / 2;
      const inPit = W && railOf(W).pits.some((p) => p.scene === h.scene && p.track === h.track && P.x > p.x1 - 6 && P.x < p.x2 + 6);
      if (!h.graceUsed && !inPit && !P.dead && !P.ground && P.vy > 250 && P.x > h.x1 && P.x < h.x2 && foot < h.y - 40 && foot > h.y - 170 && h.warnT - h.t < 0.9) {
        h.graceUsed = true; h.t = Math.max(0, h.warnT - 1.2);
        ev.push({ type: 'trenGrace', hazard: h });
      }
      if (h.t >= h.warnT) { h.state = 'pass'; h.t = 0; h.pass++; h.graceUsed = false; h.x = h.dir > 0 ? h.x1 : h.x2; ev.push({ type: 'trenPass', hazard: h }); }
    } else if (h.state === 'pass') {
      h.x += h.dir * h.speed * dt;
      if (h.t >= h.passT) {
        h.t = 0; h.x = null;
        if (h.manual) { h.state = 'cool'; h.dur = TREN.cool; } else { h.state = 'green'; h.dur = nextGreen(h); }
        ev.push({ type: 'trenClear', hazard: h });
      }
    } else if (h.state === 'cool' && h.t >= h.dur) { h.state = 'ready'; h.t = 0; ev.push({ type: 'trenReady', hazard: h }); }
  }

  /** Puerta de vagón: abierta → (campanita) → cerrada → abierta… Nunca se cierra sobre Sofía ni sobre un enemigo. */
  function driveDoor(d, W, P, dt, ctx, ev) {
    const U = NS.util, EN = NS.Enemies;
    d.t += dt;
    if (d.open) {
      if (!d.chimed && d.t >= TREN.doorOpen - TREN.chime) {
        d.chimed = true;
        if (ctx.onScreen(d.x, d.y, 80)) ev.push({ type: 'trenDoor', door: d });
      }
      if (d.t < TREN.doorOpen) return;
      const body = { x1: P.x - P.w / 2, y1: P.y - P.h / 2, x2: P.x + P.w / 2, y2: P.y + P.h / 2 };
      const busy = d.solids.some((s) => (ctx.region === s.region && U.overlap(body, s)) ||
        W.foes.some((f) => !f.dead && f.region === s.region && U.overlap(EN.box(f), s)));
      if (busy) return;   // alguien está en la puerta: espera
      d.open = false; d.t = 0; d.chimed = false;
      for (const s of d.solids) s.open = false;
    } else if (d.t >= TREN.doorShut) {
      d.open = true; d.t = 0;
      for (const s of d.solids) s.open = true;
    }
  }

  /** Antes de mover a Sofía (game.step): relojes de las vías, techos surfeables y puertas. Devuelve eventos. */
  function drive(W, P, dt, ctx, ev) {
    ev = ev || [];
    const M = railOf(W);
    if (!M.trains.length && !M.doors.length) return ev;
    for (const h of M.trains) {
      tickTrain(h, P, dt, ctx, ev, W);
      if (h.lever) h.lever.pullT += dt;   // tiempo desde la última patada (lo anima el render)
      const roof = h.roof;
      if (!roof) continue;
      const s = trainSpan(h);
      // El techo viaja con el tren: la física lleva encima a quien lo pise (dx de este paso).
      if (s) { roof.gone = false; roof.x1 = s.x1; roof.x2 = s.x2; roof.w = s.x2 - s.x1; roof.dx = h.dir * h.speed * dt; }
      else { roof.gone = true; roof.dx = 0; }
    }
    for (const d of M.doors) driveDoor(d, W, P, dt, ctx, ev);
    return ev;
  }

  /** Después de mover a Sofía (Obstacles.update): palanca, golpes, arrollados, «¡por un pelo!» y surf. */
  function trainContacts(h, W, P, ctx, ev, hb) {
    const U = NS.util, EN = NS.Enemies;
    const live = !P.dead && !ctx.busy && ctx.region === h.region;
    if (h.manual && h.lever && live && h.state === 'ready' && (P.kickT > 0 || P.dashT > 0) &&
        Math.abs(P.x - h.lever.x) < TREN.leverR && Math.abs(P.y + P.h / 2 - h.lever.y) < 60) {
      h.state = 'warn'; h.t = 0; h.lever.pullT = 0;
      ev.push({ type: 'trenCall', hazard: h });
    }
    const span = trainSpan(h);
    if (!span) return;
    const box = trainBox(h), key = h.id + ':' + h.pass;
    // Arrollados: solo lo que está a la vista (cerca de la cámara); el jefe pierde 2 de vida, una vez por paso.
    for (const f of W.foes) {
      if (f.dead || f.trenHit === key || f.region !== h.region || f.scene !== h.scene) continue;
      if (h.bossSafe && f.isBoss) continue;   // V72: la Paloma vuela sobre el exprés de su arena
      if (!ctx.active(f.x, f.y) || !U.overlap(EN.box(f), box)) continue;
      f.trenHit = key;
      f.hitCD = 0;
      if (EN.hit(f, 'tren', ev, f.x - h.dir * 20, f.isBoss ? 2 : 99)) ev.push({ type: 'trenArrolla', hazard: h, foe: f });
    }
    if (!live) return;
    if (h.hitPass !== h.pass && U.overlap(hb, box)) {
      // El golpe la empuja en el sentido del tren (la fuente queda detrás de ella).
      if (ctx.hurt(P.x - h.dir * 12, h.y - h.height / 2, 'tren')) { h.hitPass = h.pass; ev.push({ type: 'trenHit', hazard: h }); }
      return;
    }
    if (h.roof && P.ground === h.roof) {
      if (h.surfPass !== h.pass) { h.surfPass = h.pass; ev.push({ type: 'trenSurf', hazard: h }); }
      return;
    }
    // ¡Por un pelo!: en el aire, sobre el tren, con los pies a menos de TREN.near u del techo (sin golpe en este paso).
    const foot = P.y + P.h / 2, top = h.y - h.height;
    if (!P.ground && h.nearPass !== h.pass && h.hitPass !== h.pass && P.x >= span.x1 && P.x <= span.x2 &&
        foot <= top + TREN.inset && foot >= top - TREN.near) {
      h.nearPass = h.pass;
      ev.push({ type: 'trenNear', hazard: h });
    }
  }

  function sparkState(t) {
    const cycle = SPARK.off + SPARK.warn + SPARK.on, ph = ((t % cycle) + cycle) % cycle;
    return ph < SPARK.off ? 'off' : ph < SPARK.off + SPARK.warn ? 'warn' : 'on';
  }

  /** ctx: { active(x,y), onScreen(x,y,m), hurt(srcX, srcY, kind), hurtbox() } */
  function update(W, P, dt, ctx, ev) {
    const U = NS.util;
    ev = ev || [];
    const hb = ctx.hurtbox();
    P.flowX = 0;   // V58.3: lo vuelven a sumar las corrientes que la arrastren en este paso
    for (const h of W.hazards) {
      if (h.type === 'puddle') continue;
      if (h.type === 'current') { updateCurrent(h, P, dt, ctx, ev); continue; }
      if (h.type === 'asteroid') {
        updateAsteroid(h, P, dt, ctx, ev);
        const box = !P.dead && !ctx.busy && asteroidBox(h);
        if (box && U.overlap(hb, box)) ctx.hurt(h.state === 'fall' ? h.rx : h.tx, h.state === 'fall' ? h.ry : h.y, 'asteroid');
        continue;
      }
      if (h.type === 'tren') { trainContacts(h, W, P, ctx, ev, hb); continue; }
      if (h.type === 'spark') {
        h.t += dt;
        const prev = h.state;
        h.state = sparkState(h.t);
        if (prev !== h.state && h.state === 'on' && ctx.onScreen((h.x1 + h.x2) / 2, h.y, 40)) ev.push({ type: 'sparkOn', hazard: h });
      }
      if (h.type === 'pot') updatePot(h, P, dt, ctx, ev);
      if (P.dead || ctx.busy) continue;
      if (h.type === 'spikes') {
        if (U.overlap(hb, { x1: h.x1 + 4, y1: h.y - h.h + 4, x2: h.x2 - 4, y2: h.y + 2 })) ctx.hurt((h.x1 + h.x2) / 2, h.y, 'spikes');
      } else if (h.type === 'spark' && h.state === 'on') {
        if (U.overlap(hb, { x1: h.x1, y1: h.y - SPARK.height, x2: h.x2, y2: h.y + 2 })) ctx.hurt((h.x1 + h.x2) / 2, h.y, 'spark');
      } else if (h.type === 'pot' && h.state === 'fall') {
        if (U.overlap(hb, { x1: h.x - POT.r, y1: h.y - POT.r, x2: h.x + POT.r, y2: h.y + POT.r })) {
          ctx.hurt(h.x, h.y, 'pot');
          h.state = 'broken'; h.t = 0;
          ev.push({ type: 'potBreak', hazard: h });
        }
      }
    }
    return ev;
  }

  function updatePot(h, P, dt, ctx, ev) {
    h.t += dt;
    if (h.state === 'idle') {
      h.y = h.hangY + POT.r;
      const under = P.ground === h.plat && Math.abs(P.x - h.x) < POT.trigger;
      if (under && !P.dead) { h.state = 'shake'; h.t = 0; ev.push({ type: 'potShake', hazard: h }); }
    } else if (h.state === 'shake') {
      if (h.t >= POT.shake) { h.state = 'fall'; h.t = 0; h.vy = 0; }
    } else if (h.state === 'fall') {
      h.vy += POT.gravity * dt;
      h.y += h.vy * dt;
      if (h.y + POT.r >= h.floorY) { h.y = h.floorY - POT.r; h.state = 'broken'; h.t = 0; ev.push({ type: 'potBreak', hazard: h }); }
    } else if (h.state === 'broken') {
      if (h.t >= POT.respawn && !ctx.onScreen(h.x, h.hangY, 60)) { h.state = 'idle'; h.t = 0; h.y = h.hangY + POT.r; }
    }
  }

  NS.Obstacles = { SPARK, POT, CURRENT, ASTEROID, TREN, addSpikes, addSpark, addPuddle, addPot, addCurrent, addAsteroid, addTrain, update, drive, sparkState, railOf, neighbourBusy,
    currentState, asteroidBox, trainSpan, trainBox, trainEta };
})(typeof globalThis !== 'undefined' ? globalThis : window);

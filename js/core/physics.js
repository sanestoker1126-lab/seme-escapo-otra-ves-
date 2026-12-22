/* ¡Se me fue el camión! — física y colisiones (sin DOM).
   Orden de un paso fijo (1/60 s):
     1) transporte de la tarima móvil sobre la que se estaba   2) entrada horizontal y fricción por superficie
     3) dash   4) BAJAR (solo superficies atravesables)   5) salto con buffer y coyote time
     6) gravedad (vértice suave, caída rápida, salto variable)   7) mover X y resolver sólidos
     8) mover Y, resolver sólidos (suelo/techo), asistencia de escalón y aterrizaje en plataformas de un sentido
   V63 · Pulido profesional: corrección de esquina al golpear un techo con el canto de la cabeza, subida automática a
   bordes bajos (dash) y bordillos (caminando), sensación de control por mundo (CONFIG.feel), palanca analógica
   (inp.moveMag) y nado con clavado, brazada dirigida, oleaje en la superficie y salto de delfín.
   Los cuerpos usan centro (x,y) y tamaño (w,h). Las plataformas de un sentido usan {x1,x2,y}; los sólidos {x1,y1,x2,y2}.
   Velocidad terminal (980 u/s ≈ 16 u/paso) < grosor mínimo de los sólidos (14 u), y el aterrizaje compara el pie
   anterior con la superficie, así que no hay túnel aunque se caiga a máxima velocidad. */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};

  function createPlayer(x, footY) {
    const PC = NS.CONFIG.player, PH = NS.CONFIG.phys;
    return {
      x, y: footY - PC.h / 2, w: PC.w, h: PC.h, vx: 0, vy: 0, face: 1,
      ground: null, coyote: 0, jumpBuffer: 0, dashT: 0, dashCD: 0, airDashes: PH.airDashes,
      dropT: 0, stunT: 0, landT: 0, hurtT: 0, invuln: 0, noCut: false,
      skidCD: 0, landImpact: 0, squashK: 0, stretchT: 0,   // V65: derrape al girar, impacto y deformación al aterrizar/saltar
      kickT: 0, kickCD: 0,
      airTopFoot: footY, prevFoot: footY, state: 'idle', stateT: 0, animT: 0,
      shield: false, magnetT: 0, dead: false, cheer: false, onSlip: false, frozen: false,
      water: null, submerged: false, waterT: 0, swimCD: 0, leapT: 0, wade: null, wadeT: 0, waterBelow: null,  // V52: agua
      zip: null, zipS: 0, zipV: 0, zipCD: 0, zipT: 0,                                                        // V58: tirolesa
      rope: null, ropeA: 0, ropeW: 0, ropeL: 0, ropeCD: 0, ropeT: 0,                                         // V58.2: cuerda
      parachute: false, comboKickT: 0, robloxPunch: false, hyperBlox: false,                                 // V60.8: Parafalls Roblox
      jetpack: false, jetpackFuel: 100, supernova: false                                                     // V60.10: El Espacio Orbital
    };
  }

  /** Mueve las tarimas móviles y guarda su desplazamiento del paso (dx, dy) para transportar a quien esté encima.
      V50: las bandas eléctricas transportan sin moverse (dx = velocidad·dt) y las tejas flojas avanzan su ciclo
      sólida → tiembla → se cae → reaparece. dt opcional (por defecto el paso fijo). */
  function updatePlatforms(W, t, dt) {
    dt = dt || NS.CONFIG.sim.fixedDt;
    const CR = NS.CONFIG.crumble;
    // V58: en un mundo ya construido solo se recorren las plataformas que cambian (las demás tienen prevY === y).
    let list = W.platforms;
    if (W.platformsSorted) {
      if (!W._dynPlatforms || W._dynN !== W.platforms.length) {
        W._dynPlatforms = W.platforms.filter((p) => p.kind === 'belt' || p.kind === 'crumble' || p.kind === 'moving' || p.kind === 'pigeon');
        W._dynN = W.platforms.length;
      }
      list = W._dynPlatforms;
    }
    for (const pl of list) {
      pl.prevY = pl.y;
      if (pl.kind === 'belt') { pl.dx = pl.belt * dt; pl.dy = 0; continue; }
      if (pl.kind === 'crumble') {
        if (pl.crState === 'shake') { pl.crT += dt; if (pl.crT >= CR.shake) { pl.crState = 'gone'; pl.crT = 0; pl.gone = true; } }
        else if (pl.crState === 'gone') { pl.crT += dt; if (pl.crT >= CR.respawn) { pl.crState = 'solid'; pl.crT = 0; pl.gone = false; } }
        continue;
      }
      if (pl.kind !== 'moving' && pl.kind !== 'pigeon') continue;
      const ox = pl.x1, oy = pl.y;
      const off = Math.sin(t * pl.speed + pl.phase) * pl.range;
      pl.x1 = pl.baseX1 + off;
      pl.x2 = pl.baseX2 + off;
      pl.y = pl.baseY + Math.sin(t * pl.speed * 0.7 + pl.phase) * pl.vrange;
      pl.dx = pl.x1 - ox;
      pl.dy = pl.y - oy;
    }
  }

  function isSlippery(P, W) {
    const g = P.ground;
    if (!g) return false;
    for (const h of W.hazards) if (h.type === 'puddle' && h.plat === g && P.x > h.x1 && P.x < h.x2) return true;
    return false;
  }

  const solidActive = (s) => !s.broken && !s.open;

  /** V63: ¿cabe una caja de centro (x,y) y tamaño (w,h) sin tocar ningún sólido activo? (margen de 0,25 u) */
  function boxFree(W, x, y, w, h) {
    const x1 = x - w / 2 + 0.25, x2 = x + w / 2 - 0.25, y1 = y - h / 2 + 0.25, y2 = y + h / 2 - 0.25;
    for (const s of W.solids) {
      if (!solidActive(s)) continue;
      if (x2 > s.x1 && x1 < s.x2 && y2 > s.y1 && y1 < s.y2) return false;
    }
    return true;
  }

  /* V63 · Sensación por mundo: CONFIG.feel según el tema del tramo donde está Sofía (se guarda en la escena). */
  const NO_FEEL = Object.freeze({ groundAccel: 1, airAccel: 1, groundFriction: 1, airFriction: 1 });
  function feelOf(W, P) {
    if (!W.scenes || !W.scenes.length) return NO_FEEL;
    const sc = W.sceneAt ? W.scenes[W.sceneAt(P.y)] : W.scenes[0];
    if (!sc) return NO_FEEL;
    if (sc._feel === undefined) {
      const F = NS.CONFIG.feel || {}, th = String(sc.theme || '');
      sc._feel = F[th] || F[th.replace(/_\d+$/, '')] || NO_FEEL;
    }
    return sc._feel;
  }

  /** V63 · Inclinación de la palanca (0..1). Sin dato (teclado, botones) vale 1. */
  function moveMagOf(inp) {
    const m = inp && inp.moveMag;
    if (!(m >= 0) || m >= 1) return 1;
    const A = NS.CONFIG.analog || { walkMin: 0.38 };
    return Math.max(A.walkMin, m);
  }

  // Muros del mundo, paredes de cuartos, rejas y orillas de las pozas nunca se «suben» solos.
  const NO_POP = new Set(['wall', 'roomwall', 'gate', 'bank']);
  /* popMax (V63): si el sólido es un borde cuyo canto queda a lo más popMax u sobre los pies y arriba hay espacio,
     Sofía sube al canto en vez de chocar (dash contra una cornisa, bordillos al caminar). */
  function resolveX(P, W, prevX, ev, popMax) {
    const hw = P.w / 2;
    for (const s of W.solids) {
      if (!solidActive(s)) continue;
      const top = P.y - P.h / 2 + 0.5, bot = P.y + P.h / 2 - 0.5;
      if (bot <= s.y1 || top >= s.y2) continue;
      if (P.x + hw <= s.x1 || P.x - hw >= s.x2) continue;
      if (s.breakable && P.dashT > 0) { s.broken = true; ev.push({ type: 'crate', solid: s }); continue; }
      if (popMax > 0 && !s.breakable && !NO_POP.has(s.kind)) {
        const foot = P.y + P.h / 2, rise = foot - s.y1;
        if (rise > 0 && rise <= popMax && boxFree(W, P.x, s.y1 - P.h / 2 - 0.01, P.w, P.h)) {
          P.y = s.y1 - P.h / 2 - 0.01;
          if (P.vy > 0) P.vy = 0;
          ev.push({ type: 'ledgePop', solid: s, rise, dash: P.dashT > 0 });
          continue;
        }
      }
      const fromLeft = prevX + hw <= s.x1 + 0.01, fromRight = prevX - hw >= s.x2 - 0.01;
      if (fromLeft) P.x = s.x1 - hw;
      else if (fromRight) P.x = s.x2 + hw;
      else if (P.x + hw - s.x1 < s.x2 - (P.x - hw)) P.x = s.x1 - hw;
      else P.x = s.x2 + hw;
      if (P.dashT > 0) { P.dashT = 0; ev.push({ type: 'dashBlocked', solid: s }); }
      P.vx = 0;
      ev.push({ type: 'wall', solid: s });
    }
  }

  function resolveY(P, W, prevY, ev, nudge) {
    const hw = P.w / 2 - 0.5;
    for (const s of W.solids) {
      if (!solidActive(s)) continue;
      if (P.x + hw <= s.x1 || P.x - hw >= s.x2) continue;
      const top = P.y - P.h / 2, bot = P.y + P.h / 2;
      if (bot <= s.y1 || top >= s.y2) continue;
      const prevTop = prevY - P.h / 2, prevBot = prevY + P.h / 2;
      if (prevBot <= s.y1 + 0.75) {
        P.y = s.y1 - P.h / 2;
        if (P.vy > 0) P.vy = 0;
        P.ground = s;
      } else if (prevTop >= s.y2 - 0.75) {
        /* V63 · Corrección de esquina: subiendo, si solo el canto de la cabeza toca el techo (≤ nudge u de
           solapamiento horizontal) y al lado hay hueco, Sofía se desliza hacia el hueco y conserva el salto. */
        if (nudge > 0 && P.vy < 0) {
          const inL = (P.x + P.w / 2) - s.x1, inR = s.x2 - (P.x - P.w / 2);
          const nx = inL <= nudge && inL <= inR ? s.x1 - P.w / 2 - 0.01 : inR <= nudge ? s.x2 + P.w / 2 + 0.01 : null;
          if (nx !== null && boxFree(W, nx, P.y, P.w, P.h)) {
            ev.push({ type: 'cornerNudge', solid: s, dx: nx - P.x });
            P.x = nx;
            continue;
          }
        }
        P.y = s.y2 + P.h / 2;
        if (P.vy < 0) { P.vy = 0; ev.push({ type: 'bonk', solid: s }); }
      } else {
        const up = bot - s.y1, down = s.y2 - top;
        if (up <= down) { P.y -= up; P.vy = Math.min(P.vy, 0); P.ground = s; }
        else { P.y += down; P.vy = Math.max(P.vy, 0); }
      }
    }
  }

  /* V58: W.platforms viene ordenado por y desde buildWorld; con eso solo se revisa la franja de alturas útil.
     Las tarimas se mueven a lo más ±PLAT_SLACK de su posición de origen, así que la ventana lo incluye. */
  const PLAT_SLACK = 40;
  const nearScratch = [];   // V67: sus dos llamadores iteran al momento y no anidan la llamada
  function platformsNear(W, yMin, yMax) {
    const L = W.platforms;
    if (!W.platformsSorted) return L;
    let lo = 0, hi = L.length;
    const target = yMin - PLAT_SLACK;
    while (lo < hi) { const m = (lo + hi) >> 1; if (L[m].sortY < target) lo = m + 1; else hi = m; }
    let end = lo;
    const stop = yMax + PLAT_SLACK;
    while (end < L.length && L[end].sortY <= stop) end++;
    nearScratch.length = 0;
    for (let i = lo; i < end; i++) nearScratch.push(L[i]);
    return nearScratch;
  }

  function findOneWayLanding(P, W, prevFoot) {
    const U = NS.util, ff = NS.CONFIG.player.footFactor, foot = P.y + P.h / 2;
    let best = null;
    for (const pl of platformsNear(W, prevFoot - 40, foot + 0.5)) {
      if (pl.gone || (P.dropT > 0 && pl.drop)) continue;
      if (pl.y > foot + 0.5 || pl.y < prevFoot - 40) continue;
      if (!U.overlapsX(P, pl, ff)) continue;
      if (prevFoot <= Math.max(pl.prevY, pl.y) + 0.75 && foot >= pl.y && (!best || pl.y < best.y)) best = pl;
    }
    return best;
  }

  /** Asistencia de escalón: al caminar por peldaños, se sube o baja a un peldaño cercano sin saltar. */
  function stepAssist(P, W, prevGround, prevFoot, inp) {
    const U = NS.util, PH = NS.CONFIG.phys;
    if (!prevGround || prevGround.solid || prevGround.gone || inp.downPressed || P.dashT > 0 || P.vy < 0 || Math.abs(P.vx) <= 22 || P.jumpBuffer > 0) return null;
    if (Math.abs(prevFoot - prevGround.y) > PH.stepMax) return null;
    let target = null, dist = Infinity;
    for (const pl of platformsNear(W, prevFoot - PH.stepMax, prevFoot + PH.stepMax)) {
      if (pl.gone || !(pl.kind === 'stair' || prevGround.kind === 'stair')) continue;
      if (!U.overlapsX(P, pl, 0.38)) continue;
      const dy = pl.y - prevFoot;
      if (Math.abs(dy) > PH.stepMax) continue;
      const d = Math.abs(dy) + (pl === prevGround ? -0.1 : 0);
      if (d < dist) { target = pl; dist = d; }
    }
    return target;
  }

  /* ---------- V52 · Agua ----------
     Zonas {x1, x2, y (superficie), y2 (fondo), deep}. Profunda: se nada (flotación, buceo, brazadas, dash bajo el
     agua, salto para salir, orilla que se sube sola). Baja: se camina más lento salpicando. */
  function waterAt(W, P) {
    if (!W.waters) return null;
    const foot = P.y + P.h / 2, top = P.y - P.h / 2;
    for (const z of W.waters) if (P.x >= z.x1 && P.x <= z.x2 && foot > z.y && top < z.y2) return z;
    return null;
  }
  const floatYOf = (z, P) => z.y + P.h * NS.CONFIG.water.floatOffset;

  /** Orilla: nadando en la superficie contra el borde de la poza, si hay suelo a la altura del agua, Sofía sube. */
  function shoreClimb(P, W, z, dir) {
    const WT = NS.CONFIG.water, hw = P.w / 2;
    const edge = dir > 0 ? z.x2 : z.x1;
    if (Math.abs(P.x - edge) > hw + 8) return null;
    let best = null;
    const tops = [];
    for (const pl of W.platforms) if (!pl.gone) tops.push([pl, pl.y, pl.x1, pl.x2]);
    for (const s of W.solids) if (!s.broken && !s.open && s.kind !== 'wall') tops.push([s, s.y1, s.x1, s.x2]);
    for (const [obj, top, x1, x2] of tops) {
      if (top < z.y - WT.climbUp || top > z.y + 6) continue;
      const reach = dir > 0 ? (x1 <= edge + 6 && x2 >= edge + hw) : (x2 >= edge - 6 && x1 <= edge - hw);
      if (reach && (!best || top < best[1])) best = [obj, top];
    }
    if (!best) return null;
    P.y = best[1] - P.h / 2; P.vy = 0; P.x = dir > 0 ? Math.max(P.x, edge + hw * 0.6) : Math.min(P.x, edge - hw * 0.6);
    P.ground = best[0];
    return best[0];
  }

  function swimStep(P, W, inp, dt, ev, z) {
    const PH = NS.CONFIG.phys, WT = NS.CONFIG.water;
    if (P.water !== z) {
      ev.push({ type: 'waterEnter', zone: z, vy: P.vy, x: P.x });
      // V63 · Clavado: conserva parte de la caída (las zambullidas altas llegan más hondo), con tope para pozas bajas.
      if (P.vy > 0) P.vy = Math.min(WT.entryMax || Infinity, P.vy * (WT.entryKeep != null ? WT.entryKeep : WT.entryDamp));
      P.kickT = 0; P.coyote = 0; P.jumpBuffer = 0; P.airDashes = PH.airDashes; P.dropT = 0;
      if (P.dashT > 0) P.dashT = Math.min(P.dashT, 0.06);
      P.water = z; P.waterT = 0;
    }
    P.ground = null; P.wade = null;
    P.waterT += dt;
    P.swimCD = Math.max(0, P.swimCD - dt);
    const floatY = floatYOf(z, P);
    const stunned = P.stunT > 0;
    const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    const up = !!(inp.upHeld || inp.jumpHeld), down = !!(inp.downHeld || inp.downPressed);
    const atSurface = P.y <= floatY + 9;
    let impulse = false;
    // Dash bajo el agua: ráfaga en la dirección del joystick (con la diagonal si se sostiene arriba/abajo).
    if (inp.dashPressed && P.dashCD <= 0 && !stunned) {
      if (dir) P.face = dir;
      P.dashT = WT.dashT; P.dashCD = PH.dashCooldown;
      P.vx = P.face * WT.dashV;
      P.vy = up ? -WT.dashV * 0.55 : down ? WT.dashV * 0.55 : P.vy * 0.3;
      ev.push({ type: 'swimDash' }); impulse = true;
    }
    // V58.2: en el MAR ABIERTO también se patea nadando (hay cangrejos y niños buzos en las repisas sumergidas).
    // En pozas y lagos sigue sin patada (regla de V52).
    if (z.sea && inp.kickPressed && P.kickCD <= 0 && !stunned && P.dashT <= 0) { P.kickT = 0.22; P.kickCD = 0.45; ev.push({ type: 'kick' }); }
    // SALTAR: en la superficie sale del agua de un salto; sumergida es una brazada hacia arriba.
    if (inp.jumpPressed && !stunned && P.dashT <= 0) {
      if (atSurface) {
        P.vy = PH.jump * WT.exitJump; P.noCut = false; P.leapT = 0.45;
        ev.push({ type: 'waterJump', zone: z, x: P.x });
        impulse = true;
      } else if (P.swimCD <= 0) {
        P.vy = Math.min(P.vy, -WT.stroke); P.swimCD = WT.strokeCD;
        // V63 · La brazada también empuja hacia donde apunta el joystick (se nada «a brazadas», no solo hacia arriba).
        if (dir && WT.strokeGlide) { const lim = WT.swimMove * (WT.glideMax || 1.35); P.vx = Math.max(-lim, Math.min(lim, P.vx + dir * WT.strokeGlide)); }
        ev.push({ type: 'stroke' }); impulse = true;
      }
    }
    // Horizontal.
    if (P.dashT > 0) P.vx = P.face * Math.max(Math.abs(P.vx) * Math.pow(0.25, dt), WT.swimMove);
    else {
      // V58.3: una corriente marina fuerte suma su arrastre (P.flowX, lo pone obstacles.js): sin nadar, se la lleva.
      const target = dir * WT.swimMove * moveMagOf(inp) * (stunned ? 0.4 : 1) + (P.flowX || 0);
      const dv = target - P.vx, stepv = WT.swimAccel * dt;
      P.vx += Math.abs(dv) <= stepv ? dv : Math.sign(dv) * stepv;
      if (dir && !stunned) P.face = dir;
    }
    // Vertical: buceo, subida o flotación (resorte suave hacia la superficie).
    if (!impulse && P.dashT <= 0) {
      if (down) P.vy = Math.min(WT.diveMax, P.vy + WT.diveAccel * dt);
      else if (up && !atSurface) P.vy = Math.max(-WT.riseMax, P.vy - WT.riseAccel * dt);
      else if (!z.sea || P.y <= floatY + WT.seaBand) {
        // V63 · Oleaje: flotando quieta en la superficie, el punto de equilibrio sube y baja suavemente.
        const bob = !dir && atSurface && WT.bobAmp ? Math.sin(P.waterT * Math.PI * 2 * (WT.bobHz || 0.45)) * WT.bobAmp : 0;
        P.vy += (floatY + bob - P.y) * WT.buoyK * dt;
        P.vy *= Math.max(0, 1 - WT.buoyDamp * dt);
      } else {
        // V58 · Mar abierto: con el traje de buzo la flotación es neutra. Sin entrada, Sofía se queda donde está
        // (el resorte de las pozas, proporcional a la profundidad, la dispararía hacia arriba en un mar hondo).
        P.vy *= Math.max(0, 1 - WT.seaDrag * dt);
      }
    } else if (P.dashT > 0) P.vy *= Math.pow(0.2, dt);
    const prevX = P.x, prevY = P.y;
    P.prevFoot = prevY + P.h / 2;
    P.x += P.vx * dt;
    resolveX(P, W, prevX, ev);
    // Sumergida no sale de lado: las orillas de la poza son paredes bajo la superficie.
    if (P.y - P.h / 2 > z.y - 2) P.x = Math.max(z.x1 + P.w / 2, Math.min(z.x2 - P.w / 2, P.x));
    P.y += P.vy * dt;
    resolveY(P, W, prevY, ev);
    if (P.ground) P.ground = null;            // en agua profunda no se pisa: se nada
    // V58 · Desagües: huecos del fondo por los que el agua cae en cascada. Buceando por uno se sale por abajo.
    const inDrain = !!(z.drains && z.drains.some((d) => P.x - P.w / 2 >= d.x1 - 0.5 && P.x + P.w / 2 <= d.x2 + 0.5));
    if (!inDrain && P.y + P.h / 2 > z.y2) { P.y = z.y2 - P.h / 2; if (P.vy > 0) P.vy = 0; }
    // V63 · Salto de delfín: subiendo rápido (brazada) con SALTAR sostenido, al llegar a la superficie sale de un brinco.
    if (WT.breachVy && P.leapT <= 0 && inp.jumpHeld && !stunned && P.dashT <= 0 && P.waterT > 0.25 && P.vy < -WT.breachVy && P.y <= floatY + 3) {
      P.vy = PH.jump * (WT.breachJump || 0.78); P.noCut = false; P.leapT = 0.45;
      ev.push({ type: 'waterJump', zone: z, x: P.x, breach: true });
    }
    if (P.leapT <= 0 && P.y < floatY - 7) { P.y = floatY - 7; if (P.vy < 0) P.vy *= 0.3; }
    P.submerged = P.y - P.h / 2 > z.y + 3;
    // Orilla a la altura del agua: nadar contra ella la sube.
    if (dir && atSurface && !P.submerged && P.dashT <= 0 && !impulse) {
      const pl = shoreClimb(P, W, z, dir);
      if (pl) { P.water = null; P.submerged = false; ev.push({ type: 'waterExit', zone: z, x: P.x, climb: true }); }
    }
    P.airTopFoot = P.y + P.h / 2;              // el agua corta la caída: no hay daño al salir
    return ev;
  }

  /* ---------- V58 · Tirolesas ----------
     Cable recto entre un ancla alta (ax, ay) y una baja (bx, by). Sofía se cuelga al tocarlo en el aire: el cable
     queda `hang` u por encima de su caja (la mano del brazo levantado). Se desliza hacia el ancla baja acelerando
     con la pendiente. SALTAR la suelta con un salto que conserva el impulso, BAJAR la deja caer y al final del
     cable se suelta sola. Mientras cuelga no acumula altura de caída: aterrizar tras una tirolesa no duele.
     Se respeta el mundo: un sólido en el camino la detiene y sus pies se apoyan en la plataforma que crucen. */
  const zipY = (z, x) => z.ay + (x - z.ax) * z.slope;

  function tryGrabZip(P, W, prevX, prevY, ev) {
    const Z = NS.CONFIG.zip, PH = NS.CONFIG.phys;
    const top = P.y - P.h / 2 - Z.hang, prevTop = prevY - P.h / 2 - Z.hang;
    for (const z of W.zips) {
      const lo = Math.min(z.ax, z.bx), hi = Math.max(z.ax, z.bx);
      if (P.x < lo + Z.edge || P.x > hi - Z.edge) continue;
      // Toca el cable si la mano queda a menos de `grab` u, o si lo cruzó durante este paso (caídas rápidas).
      const d = top - zipY(z, P.x), pd = prevTop - zipY(z, prevX);
      if (Math.abs(d) > Z.grab && !(d * pd < 0 && Math.abs(d) < 40 && Math.abs(pd) < 40)) continue;
      const s = (P.x - z.ax) / z.ux;                     // distancia recorrida desde el ancla alta
      if (s < 0 || s > z.len - Z.endPad - 12) continue;  // el último tramo ya no vale la pena: está llegando
      P.zip = z; P.zipS = s; P.zipT = 0;
      P.zipV = Math.min(Z.max, Math.max(Z.min, P.vx * z.ux + P.vy * z.uy));
      P.x = z.ax + z.ux * s; P.y = z.ay + z.uy * s + P.h / 2 + Z.hang;
      P.vx = z.ux * P.zipV; P.vy = z.uy * P.zipV;
      P.dashT = 0; P.ground = null; P.coyote = 0; P.jumpBuffer = 0; P.dropT = 0; P.noCut = false;
      P.airDashes = PH.airDashes;
      P.airTopFoot = P.y + P.h / 2;
      P.face = z.ux < 0 ? -1 : 1;
      ev.push({ type: 'zipGrab', zip: z });
      return true;
    }
    return false;
  }

  function zipStep(P, W, inp, dt, ev) {
    const Z = NS.CONFIG.zip, PH = NS.CONFIG.phys, z = P.zip;
    const prevX = P.x, prevY = P.y, prevFoot = prevY + P.h / 2;
    P.prevFoot = prevFoot; P.ground = null; P.wade = null; P.onSlip = false;
    P.zipT += dt;
    const release = (cd) => { P.zip = null; P.zipCD = cd; P.airTopFoot = P.y + P.h / 2; };
    // La patada funciona colgada: sirve para barrer a quien esté en el camino.
    if (inp.kickPressed && P.kickCD <= 0 && P.stunT <= 0) { P.kickT = 0.22; P.kickCD = 0.45; ev.push({ type: 'kick' }); }
    if ((inp.jumpPressed && P.stunT <= 0.1) || inp.downPressed) {
      const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
      if (inp.jumpPressed && P.stunT <= 0.1) {
        P.vx = z.ux * P.zipV + dir * 60; P.vy = PH.jump * Z.jumpMul; P.noCut = false;
        release(Z.cooldown);
        ev.push({ type: 'zipJump', zip: z }); ev.push({ type: 'jump' });
      } else {
        P.vx = z.ux * P.zipV * 0.5; P.vy = Math.max(Z.dropVy, z.uy * P.zipV);
        release(Z.cooldown);
        ev.push({ type: 'zipDrop', zip: z });
      }
      P.x += P.vx * dt; resolveX(P, W, prevX, ev);
      P.y += P.vy * dt; resolveY(P, W, prevY, ev);
      P.ground = null;
      P.airTopFoot = P.y + P.h / 2;
      return ev;
    }
    P.zipV = Math.min(Z.max, Math.max(Z.min, P.zipV + (Z.accel * z.sin + Z.push) * dt));
    P.zipS += P.zipV * dt;
    const ended = P.zipS >= z.len - Z.endPad;
    if (ended) P.zipS = z.len - Z.endPad;
    P.x = z.ax + z.ux * P.zipS; P.y = z.ay + z.uy * P.zipS + P.h / 2 + Z.hang;
    P.vx = z.ux * P.zipV; P.vy = z.uy * P.zipV; P.face = z.ux < 0 ? -1 : 1;
    const wantX = P.x, wantY = P.y;
    resolveX(P, W, prevX, ev);
    resolveY(P, W, prevY, ev);
    let landed = P.ground;
    if (!landed) { const pl = findOneWayLanding(P, W, prevFoot); if (pl) { P.y = pl.y - P.h / 2; landed = pl; } }
    if (landed && (landed.kind === 'bounce' || landed.kind === 'pigeon')) {
      // Un trampolín en el camino la lanza igual que si cayera sobre él.
      P.vy = inp.jumpHeld ? PH.bounceHeldVy : PH.bounceVy; P.noCut = true; P.ground = null;
      release(Z.cooldown);
      ev.push({ type: 'zipEnd', zip: z }); ev.push({ type: 'bounce', plat: landed, fall: 0 });
    } else if (landed) {
      P.ground = landed; P.vy = 0; P.vx *= Z.landKeep;
      release(0.15);
      ev.push({ type: 'zipEnd', zip: z, landed: true });
      ev.push({ type: 'land', fall: 0, plat: landed, offset: Math.abs(P.x - (landed.x1 + landed.x2) / 2) });
    } else if (Math.abs(P.x - wantX) > 0.01 || Math.abs(P.y - wantY) > 0.01) {
      P.vx = 0; P.vy = Math.max(0, P.vy);                 // un sólido cortó el paso
      release(Z.cooldown);
      ev.push({ type: 'zipEnd', zip: z, blocked: true });
    } else if (ended) {
      P.vx = z.ux * P.zipV * Z.endKeep; P.vy = Math.max(0, z.uy * P.zipV) * Z.endKeep;
      release(Z.cooldown);
      ev.push({ type: 'zipEnd', zip: z });
    }
    P.airTopFoot = P.y + P.h / 2;
    return ev;
  }

  /* ---------- V58.2 · Cuerdas para columpiarse ----------
     Cuerda colgada de un ancla (ax, ay), de largo `len` (del ancla a la punta). En reposo cuelga vertical. Sofía se
     agarra al tocarla en el aire con la mano (a cualquier altura entre `minLen` y la punta) y queda como un péndulo:
     ángulo `ropeA` desde la vertical (positivo a la derecha) y velocidad angular `ropeW`. IZQ/DER impulsan el
     columpio, ARRIBA trepa, SALTAR la suelta con la velocidad del arco más un impulso hacia arriba y BAJAR la deja
     caer. Mientras cuelga no acumula altura de caída. Un sólido en el arco la suelta. */
  function ropeTip(r) { return { x: r.ax, y: r.ay + r.len }; }

  function tryGrabRope(P, W, prevX, prevY, ev) {
    const R = NS.CONFIG.rope;
    const hy = P.y - P.h / 2 - R.hang, phy = prevY - P.h / 2 - R.hang;
    for (const r of W.ropes) {
      if (r === P.ropeLast && P.ropeCD > 0) continue;
      if (hy < r.ay + R.minLen || hy > r.ay + r.len + 6) continue;
      const dx = P.x - r.ax, pdx = prevX - r.ax;
      // La mano toca la cuerda (o la cruzó en este paso: a buena velocidad se pasa de largo).
      if (Math.abs(dx) > R.grab && !(dx * pdx < 0 && Math.abs(phy - hy) < 40)) continue;
      // Agarrada cerca del ancla se desliza hasta media cuerda (un péndulo corto casi no columpia).
      const d0 = Math.max(R.minLen, Math.min(r.len, hy - r.ay)), d = Math.max(d0, r.len * R.slideTo);
      const a = Math.asin(Math.max(-0.6, Math.min(0.6, dx / d0)));
      P.rope = r; P.ropeL = d0; P.ropeLT = d; P.ropeA = a; P.ropeT = 0;
      // Conserva el impulso: la componente tangente de la velocidad se vuelve velocidad angular.
      const vt = P.vx * Math.cos(a) - P.vy * Math.sin(a);
      P.ropeW = Math.max(-R.maxW, Math.min(R.maxW, vt / d));
      P.dashT = 0; P.ground = null; P.coyote = 0; P.jumpBuffer = 0; P.dropT = 0; P.noCut = false;
      P.airDashes = NS.CONFIG.phys.airDashes; P.airTopFoot = P.y + P.h / 2;
      placeOnRope(P);
      ev.push({ type: 'ropeGrab', rope: r });
      return true;
    }
    return false;
  }
  function placeOnRope(P) {
    const R = NS.CONFIG.rope, r = P.rope, a = P.ropeA, d = P.ropeL;
    P.x = r.ax + d * Math.sin(a);
    P.y = r.ay + d * Math.cos(a) + P.h / 2 + R.hang;
    P.vx = P.ropeW * d * Math.cos(a);
    P.vy = -P.ropeW * d * Math.sin(a);
  }

  function ropeStep(P, W, inp, dt, ev) {
    const R = NS.CONFIG.rope, PH = NS.CONFIG.phys, r = P.rope;
    const prevX = P.x, prevY = P.y, prevFoot = prevY + P.h / 2;
    P.prevFoot = prevFoot; P.ground = null; P.wade = null; P.onSlip = false;
    P.ropeT += dt;
    const release = (cd) => { P.ropeLast = r; P.rope = null; P.ropeCD = cd; P.airTopFoot = P.y + P.h / 2; r.relA = P.ropeA * 0.6; r.relT = W.t || 0; };
    if (inp.kickPressed && P.kickCD <= 0 && P.stunT <= 0) { P.kickT = 0.22; P.kickCD = 0.45; ev.push({ type: 'kick' }); }
    const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (dir) P.face = dir;
    if ((inp.jumpPressed && P.stunT <= 0.1) || inp.downPressed) {
      const a = P.ropeA, v = P.ropeW * P.ropeL;
      P.vx = v * Math.cos(a) * R.releaseKeep + dir * (inp.downPressed ? 75 : 55);
      // Si se suelta cerca del extremo del arco en columpio, conserva impulso limpio en el sentido del balanceo.
      if (r.arc && Math.abs(a) > 0.28) {
        const sgn = dir || Math.sign(a);
        if (sgn * P.vx < 225) P.vx = sgn * 225;
      }
      if (inp.jumpPressed) {
        P.vy = Math.min(-v * Math.sin(a), 0) * R.releaseKeep + PH.jump * R.jumpBoost; P.noCut = false;
        ev.push({ type: 'ropeJump', rope: r }); ev.push({ type: 'jump' });
      } else {
        P.vy = Math.max(-v * Math.sin(a), 40);
        ev.push({ type: 'ropeDrop', rope: r });
      }
      release(R.cooldown);
      P.x += P.vx * dt; resolveX(P, W, prevX, ev);
      P.y += P.vy * dt; resolveY(P, W, prevY, ev);
      P.ground = null; P.airTopFoot = P.y + P.h / 2;
      return ev;
    }
    // Péndulo con impulso: la gravedad del mundo, el empuje del jugador y un poco de roce.
    const g = PH.gravity * (W.gravityMul || 1);
    let acc = -(g / P.ropeL) * Math.sin(P.ropeA) + dir * R.pump / P.ropeL;
    P.ropeW += acc * dt;
    P.ropeW *= Math.max(0, 1 - R.damp * dt);
    P.ropeW = Math.max(-R.maxW, Math.min(R.maxW, P.ropeW));
    P.ropeA += P.ropeW * dt;
    if (Math.abs(P.ropeA) > R.maxA) {
      const sgn = Math.sign(P.ropeA);
      P.ropeA = sgn * R.maxA;
      P.ropeW = r.arc ? -sgn * 0.22 : 0;
    }
    if (inp.upHeld) { P.ropeLT = Math.max(R.minLen, P.ropeLT - R.climb * dt); P.ropeL = Math.min(P.ropeL, P.ropeLT); }
    else if (P.ropeL < P.ropeLT) P.ropeL = Math.min(P.ropeLT, P.ropeL + R.slide * dt);   // se desliza por la cuerda
    placeOnRope(P);
    const wantX = P.x, wantY = P.y;
    resolveX(P, W, prevX, ev);
    resolveY(P, W, prevY, ev);
    let landed = P.ground;
    if (!landed && P.vy > 0) { const pl = findOneWayLanding(P, W, prevFoot); if (pl) { P.y = pl.y - P.h / 2; landed = pl; } }
    if (landed) {
      P.ground = landed; P.vy = 0; P.vx *= 0.5;
      release(0.25);
      ev.push({ type: 'ropeEnd', rope: r, landed: true });
      ev.push({ type: 'land', fall: 0, plat: landed, offset: Math.abs(P.x - (landed.x1 + landed.x2) / 2) });
    } else if (Math.abs(P.x - wantX) > 0.01 || Math.abs(P.y - wantY) > 0.01) {
      P.vx = 0; P.vy = Math.max(0, P.vy);
      release(R.cooldown);
      ev.push({ type: 'ropeEnd', rope: r, blocked: true });
    }
    P.airTopFoot = P.y + P.h / 2;
    return ev;
  }

  /**
   * Avanza al jugador un paso fijo.
   * inp: {left,right,jumpPressed,jumpHeld,dashPressed,downPressed}
   * Devuelve la lista de eventos físicos (jump, dash, drop, dropDenied, land, bounce, wall, bonk, crate...).
   */
  function stepPlayer(P, W, inp, dt, ev) {
    const PH = NS.CONFIG.phys;
    ev = ev || [];
    if (P.frozen) return ev;
    P.coyote = Math.max(0, P.coyote - dt);
    P.jumpBuffer = Math.max(0, P.jumpBuffer - dt);
    P.dashCD = Math.max(0, P.dashCD - dt);
    P.dropT = Math.max(0, P.dropT - dt);
    P.stunT = Math.max(0, P.stunT - dt);
    P.landT = Math.max(0, P.landT - dt);
    P.skidCD = Math.max(0, (P.skidCD || 0) - dt);
    P.stretchT = Math.max(0, (P.stretchT || 0) - dt);
    if (P.landT <= 0) P.squashK = 0;
    P.kickT = Math.max(0, P.kickT - dt);
    P.kickCD = Math.max(0, P.kickCD - dt);
    P.comboKickT = Math.max(0, (P.comboKickT || 0) - dt);
    if (P.kickT === 0) P.robloxPunch = false;
    if (P.dashT > 0) { P.dashT = Math.max(0, P.dashT - dt); if (P.dashT === 0) ev.push({ type: 'dashEnd' }); }
    P.leapT = Math.max(0, P.leapT - dt);
    P.zipCD = Math.max(0, (P.zipCD || 0) - dt);
    P.ropeCD = Math.max(0, (P.ropeCD || 0) - dt);

    // 0) V58 · Colgada de una tirolesa (si el cable entra en agua profunda, la suelta y nada).
    if (P.zip) {
      P.parachute = false; P.jetpack = false;
      const zw = waterAt(W, P);
      if (zw && zw.deep) { P.zip = null; P.zipCD = 0.3; }
      else return zipStep(P, W, inp, dt, ev);
    }

    // 0) V58.2 · Colgada de una cuerda (si el arco entra en agua profunda, la suelta y nada).
    if (P.rope) {
      P.parachute = false; P.jetpack = false;
      const rw = waterAt(W, P);
      if (rw && rw.deep) { P.ropeLast = P.rope; P.rope = null; P.ropeCD = 0.3; }
      else return ropeStep(P, W, inp, dt, ev);
    }

    // 0) V52 · Agua profunda: se nada (mientras sale de un salto, la zona se ignora hasta que deja el agua).
    let zone = waterAt(W, P);
    if (zone && P.leapT > 0 && P.vy < 0) zone = null;
    if (zone && zone.deep) { P.parachute = false; P.jetpack = false; return swimStep(P, W, inp, dt, ev, zone); }
    if (P.water) {
      ev.push({ type: 'waterExit', zone: P.water, x: P.x });
      P.water = null; P.submerged = false; P.airTopFoot = P.y + P.h / 2;
    }
    P.wade = zone && !zone.deep ? zone : null;
    P.wadeT = P.wade ? P.wadeT + dt : 0;

    // 1) Transporte: quien está sobre una tarima móvil viaja con ella.
    const prevGround = P.ground;
    if (prevGround && (prevGround.dx || prevGround.dy)) { P.x += prevGround.dx; P.y += prevGround.dy; }
    const onGround = !!prevGround;
    if (onGround) { P.coyote = PH.coyote; P.airDashes = PH.airDashes; P.parachute = false; P.jetpack = false; }
    const slip = onGround && isSlippery(P, W);
    P.onSlip = slip;
    // V58.8.24: lluvia (contrato del tramo): piso mojado, menos agarre que el seco pero más que un charco.
    const wet = onGround && !slip && !!prevGround.wet;
    const stunned = P.stunT > 0;
    const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (inp.jumpPressed) P.jumpBuffer = PH.jumpBuffer;

    // 2) Movimiento horizontal (V63: con la sensación del mundo y la inclinación de la palanca).
    const hyperMul = P.hyperBlox ? 1.2 : 1;
    const feel = feelOf(W, P), mag = moveMagOf(inp);
    if (P.dashT <= 0) {
      if (dir !== 0) {
        const airCtrl = P.parachute ? 1.35 : P.jetpack ? 1.28 : 1;
        // La sensación del mundo solo cambia el arranque: en el tope se usa la aceleración base, así la velocidad
        // máxima (y con ella el alcance de cada salto) es idéntica en todos los mundos.
        const fk = Math.abs(P.vx) < PH.move * hyperMul || Math.sign(P.vx) !== dir ? (onGround ? feel.groundAccel : feel.airAccel) : 1;
        let accel = PH.move * (onGround ? PH.groundAccel : PH.airAccel * airCtrl) * fk * hyperMul;
        if (slip) accel *= PH.slipAccel; else if (wet) accel *= 0.65;
        if (P.wade) accel *= NS.CONFIG.water.wadeMul;   // V52: el tope de velocidad es blando; frena la aceleración
        if (stunned) accel *= 0.3;
        const turning = Math.sign(P.vx) === -dir && Math.abs(P.vx) > 40;
        // V65 · Derrape: girar a toda velocidad en suelo seco levanta polvo y se oye el freno (con enfriamiento
        // para no spamear). No cambia la física: el turnBoost ya frenaba; esto solo lo hace visible y audible.
        if (turning && onGround && !slip && !P.wade && Math.abs(P.vx) > 250 && P.skidCD <= 0) {
          P.skidCD = 0.45; ev.push({ type: 'skid', speed: Math.abs(P.vx), dir });
        }
        // V63: con la palanca poco inclinada no se acelera más allá de su tope (el freno blando de abajo lo asienta).
        const atAnalogCap = mag < 1 && Math.sign(P.vx) === dir && Math.abs(P.vx) >= PH.move * hyperMul * mag;
        if (!atAnalogCap) P.vx += dir * accel * (turning ? PH.turnBoost : 1) * dt;
        if (!stunned) P.face = dir;
      } else {
        P.vx *= Math.pow(onGround ? (slip ? PH.slipFriction : wet ? 0.04 : PH.groundFriction) : PH.airFriction, dt * (onGround ? (slip ? 1 : feel.groundFriction) : feel.airFriction));
        if (Math.abs(P.vx) < 2) P.vx = 0;
      }
      const cap = PH.move * hyperMul * (stunned ? 0.4 : 1) * (P.wade ? NS.CONFIG.water.wadeMul : 1) * (dir !== 0 ? mag : 1);
      if (Math.abs(P.vx) > cap) P.vx = Math.sign(P.vx) * Math.max(cap, Math.abs(P.vx) * Math.pow(0.02, dt));
    }

    // 3) Patada (y Puñetazo Blox en combo en Parafalls): ataque corto con ventana activa independiente del dash.
    if (inp.kickPressed && P.kickCD <= 0 && !stunned && P.dashT <= 0) {
      if (dir) P.face = dir;
      P.kickT = 0.22;
      P.kickCD = 0.45;
      if (W.portal && P.comboKickT > 0) {
        P.robloxPunch = true;
        P.comboKickT = 0;
        P.vx = P.face * Math.max(Math.abs(P.vx), 160);
        ev.push({ type: 'robloxPunch' });
      } else {
        P.robloxPunch = false;
        if (W.portal) P.comboKickT = 0.85;
        P.vx *= onGround ? 0.35 : 0.85; // en el aire la patada ya no frena el salto en seco
        ev.push({ type: 'kick' });
      }
    }

    // 4) Dash: ráfaga horizontal sin gravedad; uno en el aire por salto.
    if (inp.dashPressed && P.dashCD <= 0 && !stunned && (onGround || P.airDashes > 0)) {
      if (dir) P.face = dir;
      P.dashT = PH.dashTime;
      P.dashCD = PH.dashCooldown;
      if (!onGround) P.airDashes--;
      P.vx = P.face * PH.dashSpeed;
      P.vy = 0;
      P.noCut = false;
      P.parachute = false;
      ev.push({ type: 'dash', air: !onGround });
    }

    // 4) BAJAR: solo peldaños, tarimas y andamios delgados. La piedra pintada no se atraviesa.
    if (inp.downPressed && P.ground && P.dashT <= 0) {
      if (P.ground.drop) {
        P.dropT = PH.dropTime;
        P.ground = null;
        P.vy = Math.max(P.vy, PH.dropKick);
        P.coyote = 0;
        ev.push({ type: 'drop' });
      } else ev.push({ type: 'dropDenied' });
    }

    // 5) Salto con buffer y coyote time. Saltar durante el dash lo cancela y conserva el impulso.
    if (P.jumpBuffer > 0 && (P.ground || P.coyote > 0) && P.stunT <= 0.1 && P.dropT <= 0) {
      P.vy = PH.jump * (P.wade ? NS.CONFIG.water.wadeJump : 1);
      P.jumpBuffer = 0;
      P.coyote = 0;
      P.ground = null;
      P.landT = 0; P.squashK = 0; P.stretchT = 0.14;   // V65: estirón breve al despegar
      P.noCut = false;
      if (P.dashT > 0) { P.dashT = 0; ev.push({ type: 'dashJump' }); }
      ev.push({ type: 'jump' });
    }

    // 6) Gravedad, Paracaídas Roblox (Parafalls) y Propulsor Jetpack Lunar (El Espacio).
    if (P.dashT > 0) {
      P.vx = P.face * PH.dashSpeed;
      P.vy = 0;
      P.parachute = false;
      P.jetpack = false;
    } else {
      let g = PH.gravity * (W.gravityMul || 1);          // V58: gravedad propia del mundo (órbita)
      if (P.vy < 0 && !inp.jumpHeld && !P.noCut) g *= PH.jumpCutMul;
      else if (Math.abs(P.vy) < PH.apexBand) g *= PH.apexGravityMul;
      else if (P.vy > 0) g *= PH.fallGravityMul;
      P.vy = Math.min(PH.fallMax, P.vy + g * dt);
      if (P.vy >= 0) P.noCut = false;
      const canParachute = !!(W.portal && !onGround && P.vy > 75 && inp.jumpHeld && !stunned && P.hurtT <= 0 && !P.dead);
      if (canParachute) {
        if (!P.parachute) ev.push({ type: 'parachuteOpen' });
        P.parachute = true;
        P.vy = Math.min(P.vy, 145);
        P.airTopFoot = P.y + P.h / 2; // el paracaídas frena la caída: aterrizaje siempre suave
      } else P.parachute = false;

      const isSpace = !!(W.scenes && W.scenes[0] && W.scenes[0].id === 'espacial' && !W.portal);
      const hasFuel = P.supernova || (P.jetpackFuel == null ? 100 : P.jetpackFuel) > 4;
      const canJetpack = !!(isSpace && !onGround && inp.jumpHeld && hasFuel && !stunned && P.hurtT <= 0 && !P.dead && (P.vy > 85 || P.jetpack));
      if (canJetpack) {
        if (!P.jetpack) ev.push({ type: 'jetpackOpen' });
        P.jetpack = true;
        P.vy = Math.max(-185, P.vy - 1650 * dt);
        P.airTopFoot = P.y + P.h / 2; // el propulsor amortigua cualquier caída lunar
      } else P.jetpack = false;
    }

    // 7) Eje X.
    const prevX = P.x, prevY = P.y, prevFoot = prevY + P.h / 2;
    P.prevFoot = prevFoot;
    P.x += P.vx * dt;
    // V63: un dash sube a cornisas bajas; caminando (sin saltar) se suben bordillos.
    const popMax = P.dashT > 0 ? (PH.dashLedgePop || 0) : (onGround && dir !== 0 && P.vy >= 0 && P.ground ? (PH.curbStep || 0) : 0);
    resolveX(P, W, prevX, ev, popMax);

    // 8) Eje Y.
    const impactVy = P.vy;   // V65: velocidad de caída real al tocar suelo (para squash/polvo/cámara proporcionales)
    P.y += P.vy * dt;
    const jumpedNow = P.ground === null && prevGround !== null && P.vy < 0;
    P.ground = null;
    resolveY(P, W, prevY, ev, PH.cornerNudge || 0);
    if (!P.ground && !jumpedNow) {
      const step = stepAssist(P, W, prevGround, prevFoot, inp);
      if (step) { P.y = step.y - P.h / 2; P.vy = 0; P.ground = step; }
    }
    if (P.vy >= 0) {
      const pl = findOneWayLanding(P, W, prevFoot);
      if (pl && (!P.ground || pl.y < (P.ground.y ?? Infinity))) { P.y = pl.y - P.h / 2; P.vy = Math.min(P.vy, 0); P.ground = pl; }
    }

    const foot = P.y + P.h / 2;
    if (P.ground && !prevGround) {
      P.parachute = false; P.jetpack = false;
      const fall = foot - P.airTopFoot;
      if (P.ground.kind === 'bounce' || P.ground.kind === 'pigeon') {
        P.vy = inp.jumpHeld ? PH.bounceHeldVy : PH.bounceVy;
        P.noCut = true;
        P.airDashes = PH.airDashes;
        ev.push({ type: 'bounce', plat: P.ground, fall });
        P.ground = null;
        P.airTopFoot = foot;
      } else {
        P.landImpact = Math.max(0, impactVy);
        ev.push({ type: 'land', fall, impact: P.landImpact, plat: P.ground, offset: Math.abs(P.x - ((P.ground.x1 + P.ground.x2) / 2)) });
      }
    }
    if (P.ground) P.airTopFoot = foot;
    else P.airTopFoot = Math.min(P.airTopFoot, foot);
    // V52 · Agua profunda justo debajo mientras cae (para la pose de clavado) y salpicaduras al vadear.
    P.waterBelow = null;
    if (!P.ground && P.vy > 280 && W.waters) {
      for (const z of W.waters) if (z.deep && P.x >= z.x1 && P.x <= z.x2 && z.y - foot >= 0 && z.y - foot < 95) { P.waterBelow = z; break; }
    }
    if (P.wade && P.ground && Math.abs(P.vx) > 110 && Math.floor(P.wadeT * 4) !== Math.floor((P.wadeT - dt) * 4)) ev.push({ type: 'wadeSplash', zone: P.wade, x: P.x });
    // V58 · Tirolesa: en el aire, al tocar un cable se cuelga (no recién golpeada ni recién soltada).
    if (!P.ground && P.zipCD <= 0 && P.hurtT <= 0.05 && W.zips && W.zips.length) tryGrabZip(P, W, prevX, prevY, ev);
    // V58.2 · Cuerda: en el aire, al tocarla con la mano se agarra (no recién golpeada).
    if (!P.ground && !P.zip && P.hurtT <= 0.05 && W.ropes && W.ropes.length) tryGrabRope(P, W, prevX, prevY, ev);
    // Teja floja: pisarla la hace temblar; medio segundo después se cae (el juego avisa con un evento).
    if (P.ground && P.ground.kind === 'crumble' && P.ground.crState === 'solid') {
      P.ground.crState = 'shake'; P.ground.crT = 0;
      ev.push({ type: 'crumble', plat: P.ground });
    }
    return ev;
  }

  /** Máquina de estados de animación: un único estado por paso, con prioridad explícita. */
  function updateState(P, dt) {
    let s;
    if (P.dead) s = 'dead';
    else if (P.cheer) s = 'cheer';
    else if (P.water) {
      const fy = P.water.y + P.h * NS.CONFIG.water.floatOffset;
      if (P.hurtT > 0) s = 'swimHurt';
      else if (P.kickT > 0) s = 'swimKick';     // V58.2: patada nadando
      else if (P.dashT > 0) s = 'swimDash';
      else if (P.submerged || P.y > fy + 12) s = P.vy > 70 ? 'swimDown' : P.vy < -70 ? (Math.abs(P.vx) > 60 ? 'swimUpDiag' : 'swimUp') : 'swimUnder';
      else s = Math.abs(P.vx) > 40 ? 'swim' : 'swimFloat';
    }
    else if (P.leapT > 0 && !P.ground && P.vy < 0 && P.hurtT <= 0) s = 'waterLeap';
    else if (P.hurtT > 0) s = 'hurt';
    else if (P.zip) s = 'zip';
    else if (P.rope) s = 'swing';
    else if (P.kickT > 0) s = 'kick';
    else if (P.dashT > 0) s = 'dash';
    else if (P.landT > 0 && P.ground) s = 'land';
    else if (P.parachute && !P.ground) s = 'parachute';
    else if (!P.ground) s = P.vy < 0 ? 'jump' : P.waterBelow ? 'diveIn' : 'fall';
    else if (P.wade) s = Math.abs(P.vx) > 160 ? 'wadeRun' : Math.abs(P.vx) > 30 ? 'wade' : 'wadeIdle';
    else if (P.ground.kind === 'stair' && Math.abs(P.vx) > 28) s = 'climb';
    else if (Math.abs(P.vx) > 220) s = 'fastRun';
    else if (Math.abs(P.vx) > 45) s = 'run';
    else s = 'idle';
    if (s !== P.state) { P.state = s; P.stateT = 0; } else P.stateT += dt;
    P.animT += dt;
    return s;
  }

  /** Crea una tirolesa a partir de sus dos anclas (en cualquier orden): la alta es la de menor y. */
  function makeZip(x1, y1, x2, y2, extra) {
    const hi = y1 <= y2 ? [x1, y1, x2, y2] : [x2, y2, x1, y1];
    const [ax, ay, bx, by] = hi, len = Math.hypot(bx - ax, by - ay);
    if (!(Math.abs(bx - ax) >= 40) || !(len > 0)) throw new Error('tirolesa demasiado vertical o sin longitud');
    return Object.assign({ ax, ay, bx, by, len, ux: (bx - ax) / len, uy: (by - ay) / len, sin: (by - ay) / len, slope: (by - ay) / (bx - ax) }, extra || {});
  }

  /** V58.2: cuerda colgante (ancla y largo). */
  function makeRope(ax, ay, len, extra) {
    if (!(len >= NS.CONFIG.rope.minLen + 20)) throw new Error('cuerda demasiado corta');
    return Object.assign({ ax, ay, len }, extra || {});
  }

  NS.Physics = { createPlayer, updatePlatforms, stepPlayer, updateState, isSlippery, waterAt, floatYOf, makeZip, zipY, makeRope, ropeTip, feelOf, boxFree };
})(typeof globalThis !== 'undefined' ? globalThis : window);

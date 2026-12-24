/* ¡Se me fue el camión! — V60 · Interpolación del dibujo entre pasos de simulación (sin DOM).
   La simulación avanza en pasos fijos de 1/60 s, pero la pantalla se refresca a 60, 90, 120 o 144 Hz y sus cuadros
   nunca caen justo en un paso. Sin interpolar, cada cuadro dibuja el último paso: a 90 o 144 Hz unos cuadros repiten
   posición y otros saltan, y a 60 Hz basta un tirón de un milisegundo para que un cuadro tenga 0 pasos y el siguiente
   2 (el movimiento «tartamudea»).
   Aquí se guarda dónde estaba cada cosa ANTES del último paso del cuadro y, al dibujar, se coloca en el punto
   intermedio según el tiempo que sobra en el acumulador (alfa, de 0 a 1). Después de dibujar se devuelve todo a su
   valor exacto: la simulación nunca ve posiciones interpoladas, así que el juego da el mismo resultado con o sin esto.
   Lo que se mueve más de SNAP entre dos pasos (reaparecer, cruzar una puerta) se dibuja donde está, sin barrido. */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};
  // Salto máximo entre dos pasos que todavía se interpola, por campo (unidades de mundo; `ly` en carriles; `ropeA` en rad).
  const SNAP = { x: 160, y: 160, x1: 160, x2: 160, ly: 1.2, z: 400, ropeA: 1.2, rot: 3, suspX: 30 };

  function createInterp() {
    // Antes del último paso: objeto, campo y valor (arreglos paralelos que se reutilizan: sin basura por cuadro).
    const O = [], K = [], V = [];
    const RO = [], RK = [], RV = [];   // valores exactos a devolver después de dibujar
    let n = 0, m = 0, owner = null, actor = null;

    const put = (o, k) => {
      if (!o) return;
      const v = o[k];
      if (typeof v !== 'number' || v !== v || v === Infinity || v === -Infinity) return;
      O[n] = o; K[n] = k; V[n] = v; n++;
    };
    const xy = (o) => { if (o) { put(o, 'x'); put(o, 'y'); } };
    const movido = (pk) => { if (!pk.got && pk.baseY !== undefined && (pk.x !== pk.baseX || pk.y !== pk.baseY)) xy(pk); };

    /** Partida de plataformas: lo que se mueve durante un paso y luego se dibuja. */
    function captureGame(G) {
      n = 0; owner = G && G.world; actor = G && G.P;
      if (!owner || !actor) return;
      const W = owner, P = actor;
      put(P, 'x'); put(P, 'y');
      if (P.rope) put(P, 'ropeA');
      if (G.cam) { put(G.cam, 'x'); put(G.cam, 'y'); }
      for (const f of W.foes || []) xy(f);
      for (const s of W.shots || []) xy(s);
      for (const f of G.fx || []) xy(f);
      for (const f of G.waterFx || []) xy(f);
      const ag = G.companions && G.companions.agents;
      if (ag) { xy(ag.luna); xy(ag.morita); }
      // Tarimas, vehículos y palomas-trampolín (Physics.updatePlatforms las mueve con x1/x2/y).
      const dyn = W._dynPlatforms || W.platforms || [];
      for (const pl of dyn) if (pl.kind === 'moving' || pl.kind === 'pigeon') { put(pl, 'x1'); put(pl, 'x2'); put(pl, 'y'); }
      for (const h of W.hazards || []) if (h.type === 'pot') put(h, 'y'); else if (h.type === 'tren' && h.state === 'pass') put(h, 'x');   // V64.2: el tren (su trompa)
      // Cristales que el imán o Morita están acercando (los demás no se mueven: su vaivén es del dibujo).
      // V116.4: solo se mueven los que rodean a Sofía (imán, fiesta) y los que Morita trae; recorrer los ~1,460 de Guadalajara
      // en cada cuadro costaba más que mover a Sofía. Se miran las franjas de altura del índice de game.js (±3 × 200 u).
      const B = W._pk;
      if (B && W._pkN === (W.pickups || []).length) {
        const b0 = Math.floor(P.y / 200);
        for (let b = b0 - 3; b <= b0 + 3; b++) { const l = B.get(b); if (l) for (const pk of l) movido(pk); }
        if (W._chasing) for (const pk of W._chasing) if (Math.abs(Math.floor(pk.baseY / 200) - b0) > 3) movido(pk);
      } else for (const pk of W.pickups || []) movido(pk);
    }

    /** La Calzada: la moto, el tráfico, los proyectiles, las chispas y los restos (x a lo largo, ly en carriles, z alto). */
    function captureChase(S) {
      n = 0; owner = S; actor = S && S.P;
      if (!owner || !actor) return;
      const P = actor;
      put(S.cam, 'x');
      put(P, 'x'); put(P, 'ly'); put(P, 'z');
      for (const f of S.foes || []) { put(f, 'x'); put(f, 'ly'); put(f, 'z'); }
      for (const p of S.projectiles || []) { put(p, 'x'); put(p, 'ly'); put(p, 'z'); }
      for (const f of S.fx || []) { put(f, 'x'); put(f, 'z'); }
      for (const d of S.debris || []) { put(d, 'x'); put(d, 'z'); put(d, 'rot'); }
    }

    /** Pista de Cross: la moto (x, y, ángulo, compresión de la horquilla), la cámara y las partículas de tierra. */
    function captureCross(S) {
      n = 0; owner = S; actor = S && S.P;
      if (!owner || !actor) return;
      const P = actor;
      put(S.cam, 'x'); put(S.cam, 'y');
      put(P, 'x'); put(P, 'y'); put(P, 'angle'); put(P, 'suspX');
      for (const f of S.fx || []) { put(f, 'x'); put(f, 'y'); }
    }

    /** Coloca cada cosa en el punto intermedio (alfa 0 = antes del último paso, 1 = después). Devuelve si cambió algo. */
    function apply(alpha) {
      m = 0;
      if (!n) return false;
      const a = alpha < 0 ? 0 : alpha > 1 ? 1 : alpha;
      if (a >= 1) return false;
      for (let i = 0; i < n; i++) {
        const o = O[i], k = K[i], cur = o[k], prev = V[i];
        if (cur === prev || typeof cur !== 'number') continue;
        const d = cur - prev, lim = SNAP[k] || (k === 'angle' ? 1.5 : 160);
        if (d > lim || d < -lim || d !== d) continue;   // teletransporte: se dibuja donde está
        RO[m] = o; RK[m] = k; RV[m] = cur; m++;
        o[k] = prev + d * a;
      }
      return m > 0;
    }
    const applyGame = (G, alpha) => (!!G && G.world === owner && G.P === actor ? apply(alpha) : (m = 0, false));
    const applyChase = (S, alpha) => (!!S && S === owner && S.P === actor ? apply(alpha) : (m = 0, false));
    const applyCross = (S, alpha) => (!!S && S === owner && S.P === actor ? apply(alpha) : (m = 0, false));

    /** Devuelve los valores exactos de la simulación (en orden inverso, por si un campo se guardó dos veces). */
    function restore() {
      for (let i = m - 1; i >= 0; i--) RO[i][RK[i]] = RV[i];
      m = 0;
    }

    /** Olvida lo guardado (partida nueva, puerta, reaparición): el siguiente cuadro se dibuja tal cual. */
    function reset() {
      restore();
      n = 0; owner = null; actor = null;
      O.length = 0; K.length = 0; V.length = 0; RO.length = 0; RK.length = 0; RV.length = 0;
    }

    return { captureGame, captureChase, captureCross, applyGame, applyChase, applyCross, restore, reset, get size() { return n; } };
  }

  NS.Interp = { createInterp, SNAP };
})(typeof globalThis !== 'undefined' ? globalThis : window);

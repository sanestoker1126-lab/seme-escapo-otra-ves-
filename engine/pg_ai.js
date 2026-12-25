/* PGAI — IA por niveles. Produce un snapshot de input (misma interfaz que el
   jugador). Lee SOLO estado observable (posiciones, si el rival está atacando o en
   el aire, si está tendido) — no "hace trampa" leyendo buffers internos. Determinista: PRNG propio con semilla en me._ai.
   level 1=fácil, 2=normal, 3=difícil. Memoria por luchador en me._ai (se recrea por
   ronda, igual que el luchador). Especiales, súpers y ocultos se hacen con su COMANDO real (ejecutor de comandos:
   un cuadro por paso), con confirmación de golpe -> cancelación, MAX y juggle según el nivel. */
(function (global) {
  "use strict";

  // un snapshot REUTILIZADO por lado (sin objeto nuevo por frame). Quien llama no debe guardarlo: el simulador lo copia.
  var SNAP = [{}, {}];
  function blank(side){ var s = SNAP[side & 1]; s.x = 0; s.down = s.block = s.upPress = false;
    s.punchPress = s.kickPress = s.specialPress = s.superPress = false; return s; }

  // Parámetros: data/config.json -> "ai" (levels / range / cool). DEF_AI es el respaldo SOLO si la config no los trae.
  var DEF_AI = {
    levels: { 1: { react:0.14, aggro:0.016, special:0.005, jump:0.002, spaceBack:0.02, minGap:56, mash:0.04, combo:0.06, maxUse:0 },
              2: { react:0.30, aggro:0.032, special:0.012, jump:0.006, spaceBack:0.04, minGap:60, mash:0.09, combo:0.28, maxUse:0 },
              3: { react:0.52, aggro:0.055, special:0.025, jump:0.012, spaceBack:0.07, minGap:64, mash:0.16, combo:0.55, maxUse:0.018 } },
    range: { inRange:92, close:130, airKick:120, airApproach:40, projectileReact:170, projectileJump:110, antiAir:96, zoning:220, downApproach:110, ukemiHeight:40 },
    cool: { zoning:64, special:42, punch:22, kick:26, crushPunish:12 }
  };

  // ---------- EJECUTOR DE COMANDOS ----------
  // La CPU hace los movimientos REALES del personaje (↓↘→, →↓↘, medias lunas, ↓↘→↓↘→), un cuadro por paso, como un
  // jugador: el simulador los lee con el mismo lector de comandos. Antes solo pulsaba el botón de atajo "especial", que
  // siempre lanzaba el PRIMER especial de la lista (la CPU casi solo usaba la Embestida y nunca un súper por comando).
  // Pasos: [x, abajo, botón] con x = 1 adelante (hacia el rival), -1 atrás, 0 nada.
  var MOTION = {
    qcf:  [[0,1],[1,1],[1,0]],
    qcb:  [[0,1],[-1,1],[-1,0]],
    dp:   [[1,0],[0,1],[1,1]],
    hcf:  [[-1,0],[-1,1],[0,1],[1,1],[1,0]],
    hcb:  [[1,0],[1,1],[0,1],[-1,1],[-1,0]],
    qcf2: [[0,1],[1,1],[1,0],[0,1],[1,1],[1,0]]
  };
  var BTN = { punch:"punchPress", kick:"kickPress", special:"specialPress", "super":"superPress" };
  // listas de comandos del luchador TAL COMO ESTÁ: Sofi en Modo Vestía trae las suyas (inputs.vestia; las decide el simulador)
  function inputsFor(defs, me){ var PS = global.PGSim; return (PS && PS.inputsOf && me && defs) ? PS.inputsOf(defs, me) : (defs && defs.inputs); }
  // entradas para arrancar el move `name` de ESTE personaje (de sus datos inputs.*); null si no tiene comando
  function planFor(defs, name, me){
    var In = inputsFor(defs, me); if (!In || !name) return null;
    if (defs.moves && defs.moves[name] && defs.moves[name].seqStage >= 2) return [[1,0,"punch"]];
    var g = In.grounded || {}, fw = In.forward || {}, k;
    for (k in g) if (g[k] === name) return [[0,0,k]];
    for (k in fw) if (fw[k] === name) return [[1,0],[1,0,k]];
    var groups = ["specials", "supers", "hidden"];
    for (var gi = 0; gi < groups.length; gi++){ var L = In[groups[gi]] || [];
      for (var i = 0; i < L.length; i++){ if (L[i].move !== name) continue;
        var M = MOTION[L[i].motion]; if (!M) return [[0,0,L[i].button]];
        var out = M.map(function(st){ return [st[0], st[1]]; }); out[out.length-1] = [out[out.length-1][0], out[out.length-1][1], L[i].button];
        // si acaba de dar un paso, suelta la palanca unos cuadros: si no, ↓↘→ se leía como →↓↘ y salía el gancho en vez de la bola
        if (me && (L[i].motion === "qcf" || L[i].motion === "qcb")){ var PS = global.PGSim, w = (PS && PS.cmdPause) ? PS.cmdPause(me) : 0; while (w-- > 0) out.unshift([0,0]); }
        // termina hacia atrás: suelta la palanca mientras la pulsación siga guardada; si enseguida camina, ↓↙← + → se leía como ↓↘→ y salía otro especial
        if (L[i].motion === "qcb" || L[i].motion === "hcb") for (k = 0; k < 7; k++) out.push([0,0]);
        return out; } }
    return null;
  }
  function startPlan(mem, plan, why){ if (!plan) return false; mem.plan = plan; mem.pi = 0; mem.why = why || ""; return true; }   // why: qué regla lo decidió (solo diagnóstico, tools/qa_20261106/ai_stats.cjs)
  // emite el paso siguiente del plan en curso (true si emitió). Un plan se corta si a la CPU la golpean o la agarran.
  function runPlan(mem, snap, me, towards){
    if (!mem.plan) return false;
    if (me.state === "HITSTUN" || me.state === "LAUNCHED" || me.state === "THROWN" || me.state === "KO" || me.state === "DIZZY"){ mem.plan = null; return false; }
    var st = mem.plan[mem.pi++];
    if (st[0]) snap.x = st[0] * towards;
    snap.down = !!st[1];
    if (st[2]){ snap[BTN[st[2]]] = true; if (st[3]) snap[BTN[st[3]]] = true; }
    if (mem.pi >= mem.plan.length) mem.plan = null;
    return true;
  }
  // ¿le alcanza la barra? El costo lo decide el SIMULADOR (PGSim.moveCost; desde 2026-12-21: especial 1 carga, súper 2,
  // oculto 3); sin PGSim cae al meterCost del move. Además: Modo Vestía una vez; su Arcano, solo ya transformada.
  // far = true: se pregunta para lanzar de lejos (única cosa en que gasta una carga guardada para eso; ver keepFar).
  function affordable(match, me, defs, name, far){ var mv = defs.moves[name]; if (!mv) return false;
    var PS = global.PGSim, cost = (PS && PS.moveCost) ? PS.moveCost(defs, name, match.cfg) : (mv.meterCost || 0);
    if (cost > 0 && (saving(match, me) || (me._ai && me._ai.far && !far))) return false;
    return me.meter >= cost && !(mv.transformsInto && me.transformed) && !(mv.requiresTransformed && !me.transformed); }
  function payable(match, me, defs, list, far){ return list.filter(function(n){ return affordable(match, me, defs, n, far); }); }
  // GUARDA CARGA PARA LANZAR DE LEJOS (2026-12-22c). La barra solo se llena pegando, así que la CPU gana sus cargas de cerca y las gastaba
  // ahí mismo: con proyectil o sin él, casi nunca lanzaba. Si trae arrojadizo, cada vez que sube una carga sortea (T.far, por nivel y
  // estilo) si la reserva: mientras tanto no la gasta en otra cosa, toma distancia (paso atrás, o caminando si el rival cayó) y lo
  // lanza. Medido: dos luchadores pasan el 98 % del tiempo a menos de 220 px, así que esperar a estar lejos no bastaba. Sin sitio
  // detrás, o si pasa mucho sin poder (FAR_WAIT pasos), la suelta para lo que sea. Con la barra llena manda el oculto.
  var FAR_WAIT = 300, FAR_HOLD = 45, FAR_GAP = 150, BACK = [[0,0],[-1,0],[0,0],[-1,0]], RUN = [[0,0],[1,0],[0,0],[1,0]];
  function keepFar(match, me, R, T, mem){
    var M = match.cfg && match.cfg.meter; if (!M || !M.cost || !M.cost.special) return;
    var ch = Math.floor(me.meter / M.cost.special);
    if (!R.proj.length || ch < 1 || fullBar(match, me) || mem.ahorro){ mem.far = 0; mem.fh = 0; }
    else if (ch > (mem.ch | 0)){ if (PGRng.next(mem) < (T.far || 0)){ mem.far = FAR_WAIT; mem.fh = 0; } }
    else if (mem.far > 0) mem.far--;
    mem.ch = ch;
  }
  // ¿queda sitio detrás para alejarse? (px hasta la pared de su lado)
  function room(match, me, away){ var A = (match.cfg && match.cfg.arena) || {}, w = A.wall || 40; return away < 0 ? me.x - w : (A.W || 960) - w - me.x; }
  // JUEGO DE PIES EN PASOS SOSTENIDOS (2026-12-22c): sortea UNA vez qué hacer con los pies (acercarse, alejarse, cubrirse o esperar; W =
  // pesos de los tres primeros) y lo mantiene 13-22 cuadros. Antes la dirección se sorteaba en CADA cuadro: temblaba en el sitio, la guardia
  // parpadeaba y los toques sueltos se leían como doble toque (carreras y pasos atrás que nadie pidió). En pleno golpe no mueve la palanca,
  // y si apretarla ahora se leyera como doble toque espera unos cuadros (PGSim.wouldDash): para correr o saltar atrás están RUN y BACK.
  var LIBRE = { IDLE:1, WALK_F:1, WALK_B:1, CROUCH:1, BLOCK:1 };
  function feet(match, me, mem, snap, towards, W){
    if (!LIBRE[me.state]){ mem.mvT = 0; return; }
    if (!(mem.mvT > 0)){ var q = PGRng.next(mem); mem.mvT = 13 + Math.floor(PGRng.next(mem) * 7919) % 10;
      mem.mvX = q < W[0] ? 1 : q < W[0] + W[1] ? -1 : q < W[0] + W[1] + W[2] ? 2 : 0; }
    if (mem.mvX === -1 && room(match, me, -towards) < 12) mem.mvX = 0;      // ya está contra la pared
    if (mem.mvX === 2) snap.block = true;
    else if (mem.mvX){ var PS = global.PGSim; if (PS && PS.wouldDash && PS.wouldDash(me, mem.mvX * towards, match.cfg)) return; snap.x = mem.mvX * towards; }
    mem.mvT--;
  }
  // SALTO PARA ENTRAR (2026-12-23): UNA decisión por acercamiento, al llegar a la distancia desde la que un salto cae encima del rival
  // (range.jumpIn), no un sorteo por cuadro. Al quitarle el temblor cruza esa franja en un cuarto de segundo y con el sorteo por cuadro
  // casi dejó de saltar (en Fácil, de 3 saltos por ronda a 0.2). ab: con qué botón pega en el aire, también decidido una vez.
  function leapIn(mem, T, RG, dist, towards, snap){
    var J = RG.jumpIn; if (!J || !T.leap) return false;
    if (mem.ji > 0) mem.ji--;
    if (dist > J[1] + 30) mem.ji = 0;
    if (mem.ji > 0 || dist < J[0] || dist > J[1]) return false;
    mem.ji = 150; if (PGRng.next(mem) >= T.leap) return false;
    snap.upPress = true; snap.x = towards; mem.ab = PGRng.next(mem) < 0.5; return true;
  }
  // ¿ya hay un proyectil suyo en pantalla? (el simulador admite uno a la vez: otro comando saldría como golpe normal)
  function shotOut(match, me){ var P = match.projectiles || []; for (var i = 0; i < P.length; i++) if (P[i].owner === me.side) return true; return false; }
  // lo menos que cuesta uno de sus especiales (para no "pulsar Especial" sin barra)
  function minSpecialCost(match, me, defs, R){ var PS = global.PGSim, L = R.rush.concat(R.low, R.grab, R.anti, R.proj), m = Infinity;
    for (var i = 0; i < L.length; i++){ var c = (PS && PS.moveCost) ? PS.moveCost(defs, L[i], match.cfg) : ((defs.moves[L[i]] || {}).meterCost || 0); if (c < m) m = c; }
    return m; }
  // barra llena (las 3 cargas): el simulador suelta el oculto con el botón Súper o Especial
  function fullBar(match, me){ var PS = global.PGSim; return !!(PS && PS.isFullBar && PS.isFullBar(me, match.cfg)); }
  function isHidden(defs, name, me){ var H = (inputsFor(defs, me) || {}).hidden || []; for (var i = 0; i < H.length; i++) if (H[i].move === name) return true; return false; }
  // plan para arrancar `name`: el oculto con la barra llena sale con el botón Súper (regla del simulador); lo demás, con su comando
  // CPU difícil (nivel 3+) AHORRADORA: en la mitad de las rondas (sorteo de su propio PRNG) no gasta cargas en especiales,
  // súpers, MAX ni rodada de guardia: las junta para soltar el oculto con la barra llena. Valor de DISEÑO (2026-12-21).
  function saving(match, me){ var M = match.cfg && match.cfg.meter; return !!(me._ai && me._ai.ahorro && M && M.cost && M.hiddenOnFull) && !fullBar(match, me); }
  function planOf(match, me, defs, name){ return (isHidden(defs, name, me) && fullBar(match, me)) ? [[0,0,"super"]] : planFor(defs, name, me); }
  // ¿qué cancelar tras un golpe que CONECTÓ? Según el nivel: súper (si hay barra) > oculto (en MAX) > especial.
  // Respeta las reglas del juego: especial -> súper solo en MAX (config hit.superCancel), ocultos en MAX o con la barra llena.
  function comboFollow(match, me, defs, level, r){
    var cur = defs.moves[me.move]; if (!cur || !cur.cancelInto || !cur.cancelInto.length) return null;
    var PS = global.PGSim, gap = cur.spawns ? Math.abs(match.fighters[1 - me.side].x - me.x) : 0;       // si pegó con un proyectil, solo sigue con lo que llegue
    var scMode = (match.cfg.hit && match.cfg.hit.superCancel) || "max";
    var sup = [], hid = [], sp = [], gr = [], rival = match.fighters[1 - me.side], T0 = (((match.cfg.ai || DEF_AI).levels) || {})[level] || {};
    var full = fullBar(match, me);
    for (var i = 0; i < cur.cancelInto.length; i++){ var n = cur.cancelInto[i], mv = defs.moves[n]; if (!mv || !affordable(match, me, defs, n) || !planFor(defs, n, me)) continue;
      if (llave(defs, n)){ if (level >= 2 && graba(match, defs, n, rival, Math.abs(rival.x - me.x) + 8)) gr.push(n); continue; }   // combo que acaba en llave (13.ª)
      if (gap && PS && PS.reachOf && PS.reachOf(defs, n, match.cfg) < gap) continue;
      if (isHidden(defs, n, me)){ if (me.maxMode || full) hid.push(n); continue; }
      if (mv.super){ if (!cur.special || scMode === "always" || (scMode === "max" && me.maxMode)) sup.push(n); continue; }
      if (mv.special) sp.push(n); else if (level >= 3) sp.push(n);   // difícil también encadena normales (puño -> adelante+puño)
    }
    if (gr.length && (r * 7919) % 1 < (T0.llave || 0) * 0.5) return gr[Math.floor(r * 997) % gr.length];
    if (level >= 3 && hid.length) return hid[Math.floor(r * hid.length) % hid.length];
    if (level >= 3 && sup.length) return sup[0];
    if (level >= 2 && sp.length){
      // preferir el que DERRIBA o lanza (cierra el combo) y, si no, uno al azar
      var kd = sp.filter(function(n){ var m = defs.moves[n]; return m.launcher || m.knockdown || m.hardKnockdown; });
      var L = (kd.length && r < 0.6) ? kd : sp; return L[Math.floor(r * 997) % L.length]; }
    if (level >= 2 && sup.length && r < 0.5) return sup[0];
    return null;
  }
  // especiales del personaje por "papel" (leído de SUS datos, no del estado rival). Uno por lista: normal y transformada
  function roles(defs, me){
    var In = inputsFor(defs, me) || {}; if (In._aiRoles) return In._aiRoles;
    var R = { proj:[], anti:[], rush:[], low:[], grab:[], supers:[], hidden:[] };
    (In.specials || []).forEach(function(s){ var m = defs.moves[s.move]; if (!m) return;
      if (m.type === "command_grab") R.grab.push(s.move);
      else if (m.spawns) R.proj.push(s.move);
      else if (m.launcher || m.invuln) R.anti.push(s.move);
      else if (m.guardType === "low") R.low.push(s.move);
      else R.rush.push(s.move); });
    (In.supers || []).forEach(function(s){ if (defs.moves[s.move]) R.supers.push(s.move); });
    (In.hidden || []).forEach(function(s){ if (defs.moves[s.move]) R.hidden.push(s.move); });
    try { Object.defineProperty(In, "_aiRoles", { value: R, enumerable: false }); } catch (e) { /* datos congelados: se recalcula */ }
    return R;
  }
  // ESTILO DE PELEA del luchador (config.ai.fighterStyle + config.ai.styles): parámetros del nivel ajustados por su estilo.
  // Se arma una vez por (config, nivel, estilo) y se guarda fuera de la parte enumerable de la config (no viaja en el estado).
  var STYLE_MULT = ["react", "aggro", "special", "jump", "spaceBack", "combo", "mash", "maxUse", "zone", "far", "run"];
  function styled(AI, level, T, id){
    var FS = AI.fighterStyle, SS = AI.styles, key = FS && FS[id] && FS[id].style, st = key && SS && SS[key];
    if (!st || !st.mods) return T;
    var C = AI._styled; if (!C){ C = {}; try { Object.defineProperty(AI, "_styled", { value: C, enumerable: false }); } catch (e) { return T; } }
    var ck = level + "|" + key; if (C[ck]) return C[ck];
    var m = st.mods, o = {}, k, i;
    for (k in T) o[k] = T[k];
    for (i = 0; i < STYLE_MULT.length; i++){ k = STYLE_MULT[i]; if (m[k] != null && o[k] != null) o[k] = o[k] * m[k]; }
    if (o.react > 0.95) o.react = 0.95;
    if (m.jump != null && o.leap != null) o.leap = Math.min(0.9, o.leap * m.jump);
    if (m.punish != null) o.punish = (T.punish != null ? T.punish : (level >= 3 ? 0.24 : 0.08)) * m.punish;
    if (m.minGap) o.minGap = (T.minGap || 0) + m.minGap;
    o.keep = m.keep || 0; o.patience = m.patience || 0; o.low = m.low || 0; o.heavy = m.heavy || 0; o.thr = (T.thr || 0) * (1 + (m.throw || 0) * 100);
    o.block = m.block || 1; o.dance = m.dance || 1; o.cool = m.cool || 1; o.styled = key;
    C[ck] = o; return o;
  }
  // COMPENSACIÓN (config.ai.vsHuman, 2026-12-22): los golpes de quien maneja una persona salen sin preparación extra
  // (config.tempo.human) y los de la CPU no. Para que el combate no quede regalado, contra ese rival la CPU se cubre y ataca un
  // poco más; sus golpes NO salen más rápido (se siguen viendo venir). Factores por nivel; sin match.human no hace nada.
  function versus(AI, level, T, match, side){
    var H = match.human, V = AI.vsHuman && AI.vsHuman[level]; if (!H || !H[side] || !V) return T;
    var C = AI._versus; if (!C){ C = {}; try { Object.defineProperty(AI, "_versus", { value: C, enumerable: false }); } catch (e) { return T; } }
    var ck = level + "|" + (T.styled || ""); if (C[ck]) return C[ck];
    var o = {}, k; for (k in T) o[k] = T[k];
    for (k in V) if (typeof V[k] === "number" && typeof o[k] === "number") o[k] = o[k] * V[k];
    if (o.react > 0.95) o.react = 0.95;
    C[ck] = o; return o;
  }
  // alcance (px desde su centro) de adelante+Puño, si lo trae. Cuenta lo que AVANZA el golpe (2026-12-24: con solo la caja, los siete
  // luchadores cuyo golpe da un paso al frente no lo usaban para castigar); los 23 px que se restan son medio cuerpo del rival
  function heavyReach(match, defs){ var fw = defs.inputs && defs.inputs.forward, mv = fw && fw.punch && defs.moves[fw.punch], PS = global.PGSim;
    return !(mv && mv.hitbox) ? 0 : (mv.advance && PS && PS.reachOf) ? PS.reachOf(defs, fw.punch, match.cfg) - 23 : mv.hitbox.x + mv.hitbox.w; }
  function pick(list, r){ return list.length ? list[Math.floor(r * 7919) % list.length] : null; }
  // SUS GOLPES NORMALES DE PIE Y HASTA DÓNDE LLEGA CADA UNO (2026-12-22c), de sus datos (PGSim.reachOf). Antes la CPU pegaba a menos de
  // 92 px con cualquiera: quien los tiene cortos fallaba casi siempre (la patada de El Gordo Chanclas llega a 77 px: acertaba 1 de cada
  // 7). Ahora entra un poco más (range.reachMin) y usa el golpe que sí llega. A los de brazos largos NO se les alarga la distancia
  // (range.reachMax = la de antes): medido, con 108 px Wasirris y Mateo pasaban de ganar un tercio de las peleas a casi ocho de cada diez.
  var NORMALS = typeof WeakMap === "function" ? new WeakMap() : null;
  function normals(match, defs){
    var L = NORMALS && NORMALS.get(defs); if (L) return L;
    L = { all:[], best:0 }; var PS = global.PGSim, In = defs.inputs || {}, g = In.grounded || {}, fw = In.forward || {};
    var cr = In.crouch || {};
    if (PS && PS.reachOf) [["punch",0,g.punch||"punch",3],["kick",0,g.kick||"kick",3],["punch",1,fw.punch,1.3],["kick",1,fw.kick,1.3],["punch",2,cr.punch,1],["kick",2,cr.kick,1.6]].forEach(function(n){
      if (!n[2] || !defs.moves || !defs.moves[n[2]]) return;
      var o = { btn:n[0], fwd:n[1], reach:PS.reachOf(defs, n[2], match.cfg), w:n[3], id:n[1] * 2 + (n[0] === "kick" ? 1 : 0) }; L.all.push(o);   // fwd: 0 de pie · 1 con adelante · 2 agachado
      if (!n[1] && o.reach > L.best) L.best = o.reach; });
    if (NORMALS) NORMALS.set(defs, L);
    return L;
  }
  // distancia a la que se pone a pegar: la de su puño o patada más largos (menos un margen), entre los topes de config.ai.range
  function hitRange(match, defs, RG){ var b = defs ? normals(match, defs).best : 0;
    return (b && RG.reachMin) ? Math.max(RG.reachMin, Math.min(RG.reachMax, b - RG.reachSlack)) : RG.inRange; }
  // QUÉ GOLPE NORMAL TIRA (2026-12-23, a petición de más variedad): sortea entre TODOS los que trae (de pie, con adelante y agachado), los que
  // usó hace poco pesan menos, y su estilo inclina la balanza (low: barrer; heavy: el fuerte). Antes eran puño, patada y, a veces, adelante +
  // puño: los demás no los tiraba nunca. know: con qué frecuencia piensa si llega; null = ninguno llega (toca acercarse)
  function pickNormal(match, defs, RG, T, mem, dist){
    var L = normals(match, defs).all, sabe = !!RG.reachMin && PGRng.next(mem) < (T.know || 0), H = mem.nl || (mem.nl = []), W = [], sum = 0, i, w;
    for (i = 0; i < L.length; i++){ w = (sabe && L[i].reach < dist) ? 0 : L[i].w; if (w && L[i].fwd === 2 && L[i].btn === "kick" && T.low) w *= 1 + T.low * 3; if (w && L[i].fwd === 1 && L[i].btn === "punch" && T.heavy) w *= T.heavy;
      var h = H.lastIndexOf(L[i].id); if (h >= 0) w *= h === H.length - 1 ? 0.2 : 0.5; W.push(w); sum += w; }
    if (!(sum > 0)) return null;
    var q = PGRng.next(mem) * sum; for (i = 0; i < L.length; i++){ q -= W[i]; if (W[i] > 0 && q <= 0) break; } if (i >= L.length) i = L.length - 1;
    H.push(L[i].id); if (H.length > 3) H.shift(); return L[i];
  }

  // de sus especiales, los que LLEGAN a esa distancia (know: con qué frecuencia lo piensa). Antes elegía uno al azar: gastaba la carga en
  // ganchos y barridas que se quedaban cortos (2026-12-22c)
  function within(match, defs, list, dist, T, mem){ var PS = global.PGSim;
    return (PS && PS.reachOf && PGRng.next(mem) < (T.know || 0)) ? list.filter(function(n){ return PS.reachOf(defs, n, match.cfg) >= dist; }) : list; }

  // LLAVES (13.ª): solo cuentan con el rival de pie y al alcance de la mano; si no, el comando saldría como un golpe cualquiera
  var SUELTO = { LAUNCHED:1, KNOCKDOWN:1, WAKEUP:1, THROWN:1, THROW:1, KO:1 };
  function llave(defs, n){ var m = defs.moves[n]; return !!m && (m.type === "throw" || m.type === "command_grab"); }
  function graba(match, defs, n, opp, dist){ var PS = global.PGSim, m = defs.moves[n]; if (!m || !opp.grounded || SUELTO[opp.state]) return false;
    return dist <= ((PS && PS.reachOf) ? PS.reachOf(defs, n, match.cfg) : 70) - 6; }
  function posibles(match, defs, list, opp, dist){ return list.filter(function(n){ return !llave(defs, n) || graba(match, defs, n, opp, dist); }); }
  // hasta dónde llega el puño suelto: machacar desde más lejos sería pegarle al aire
  function punoLlega(match, defs){ var L = normals(match, defs).all; for (var i = 0; i < L.length; i++) if (L[i].btn === "punch" && !L[i].fwd) return L[i].reach || 0; return 0; }
  // machacar Puño: una pulsación cada 5 cuadros mientras dure la ráfaga
  var RAFAGA = []; (function(){ for (var i = 0; i < 70; i++) RAFAGA.push(i % 5 ? [0,0] : [0,0,"punch"]); })();

  // CORRE SOLO A PROPÓSITO (2026-12-22c): fuera de un comando o de los planes RUN / BACK, la dirección que se leería como doble toque espera
  // esos cuadros. Antes, caminar con una pausa de un cuadro o volver a avanzar tras cubrirse la echaba a correr sin querer
  function decide(match, me, opp, level, defs){
    var plan = !!(me._ai && me._ai.plan), s = think(match, me, opp, level, defs), PS = global.PGSim;
    if (s.x && !plan && !(me._ai && me._ai.plan) && LIBRE[me.state] && !s.punchPress && !s.kickPress && !s.specialPress && !s.superPress && !s.upPress
      && PS && PS.wouldDash && PS.wouldDash(me, s.x, match.cfg)) s.x = 0;
    return s;
  }
  function think(match, me, opp, level, defs){
    var snap = blank(me.side);
    if (!match || match.phase !== "fight") return snap;   // quieto en intro/ko
    level = level || 2; var AI = (match.cfg && match.cfg.ai) || DEF_AI, T = AI.levels[level] || AI.levels[2], RG = AI.range, CL = AI.cool;
    T = versus(AI, level, styled(AI, level, T, defs && defs.id), match, opp.side);
    // flujo PRNG PROPIO de la IA (derivado de la semilla de la partida + lado): no consume el RNG de la
    // simulación y vive como número en me._ai (serializable con el MatchState). Nada de Math.random.
    // la ronda entra en la semilla: antes cada ronda repetía EXACTAMENTE las mismas decisiones (la IA se volvía predecible
    // y dos IA repetían la misma ronda hasta empatar la pelea)
    var mem = me._ai || (me._ai = { cool:0, commit:0, rngState:((match.seed ^ 0x9E3779B9) + me.side * 7919 + (match.round|0) * 104729) | 0 });
    if (mem.ahorro == null) mem.ahorro = level >= 3 && PGRng.next(mem) < 0.5;   // ronda "ahorradora" (ver saving)
    var r = PGRng.next(mem);
    if (mem.cool > 0) mem.cool--;

    var dist = Math.abs(opp.x - me.x);
    var towards = opp.x > me.x ? 1 : -1;
    var away = -towards;
    if (mem.plan && mem.why === "rafaga" && (dist > 150 || (me.state !== "ATTACK" && dist > punoLlega(match, defs)) || opp.state === "LAUNCHED" || opp.state === "KNOCKDOWN" || opp.state === "WAKEUP" || opp.state === "KO")) mem.plan = null;   // ya lo mandó lejos: deja de machacar
    if (runPlan(mem, snap, me, towards)) return snap;      // comando en curso (también durante la pausa de impacto)
    var R = roles(defs, me); keepFar(match, me, R, T, mem);
    // AGARRANDO: remata en el piso con Puño (una decisión por agarre, T.remate); lo demás lo hace el guion
    if (me.state === "THROW"){ var th = me._throw; if (!th || !th.out || !th.def || !th.def.sigue || th.seg) return snap;
      if (mem.rem == null) mem.rem = PGRng.next(mem) < (T.remate || 0) ? 1 : 0; if (mem.rem && r < 0.3) snap.punchPress = true; return snap; }
    mem.rem = null; if (me.grounded) mem.bo = null;
    var oppStun = opp.state === "HITSTUN" || opp.state === "LAUNCHED";
    var comboP = T.combo != null ? T.combo : (level >= 3 ? 0.85 : level >= 2 ? 0.5 : 0.08);
    var oppAttacking = (opp.state==="ATTACK"||opp.state==="SPECIAL"||opp.state==="SUPER"||opp.state==="AIR_ATTACK");
    var inRange = dist < hitRange(match, defs, RG);
    var closeIsh = dist < RG.close;

    // --- su golpe CONECTÓ (o lo bloquearon): CONFIRMAR y cancelar. Una decisión por golpe (mem.conf = id del golpe).
    // En golpe: especial / súper / oculto según nivel. En guardia: a veces un especial seguro para presionar.
    if (me.state !== "ATTACK" && me.state !== "SPECIAL") mem.conf = null;
    if ((me.state === "ATTACK" || me.state === "SPECIAL") && me.contact && mem.conf !== me.move){
      mem.conf = me.move;
      if (oppStun && r < comboP){ var nx = comboFollow(match, me, defs, level, PGRng.next(mem)); if (nx && startPlan(mem, planOf(match, me, defs, nx), "combo")){ runPlan(mem, snap, me, towards); return snap; } }
      else if (opp.state === "BLOCKSTUN" && me.state === "ATTACK" && level >= 2 && r < comboP * 0.3){ var nb = comboFollow(match, me, defs, 2, PGRng.next(mem));
        if (nb && !defs.moves[nb].launcher && startPlan(mem, planFor(defs, nb, me), "presion")){ runPlan(mem, snap, me, towards); return snap; } }
    }
    // --- CADENA DE TOQUES (2026-12-23): con el golpe conectado sigue apretando y sale OTRO golpe (lo elige el simulador, inputs.chain). Una
    // decisión por golpe: T.chain es la probabilidad de seguir, por nivel; contra la guardia, algo menos
    if (me.state === "ATTACK" && me.contact && me.chainN > 0 && !me.chainEnd && mem.ck !== me.chainN){ mem.ck = me.chainN;
      if (PGRng.next(mem) < (T.chain || 0) * (oppStun ? 1 : 0.6)){ snap[PGRng.next(mem) < 0.5 ? "punchPress" : "kickPress"] = true; return snap; } }
    else if (me.state !== "ATTACK") mem.ck = 0;
    // --- JUGGLE: rival lanzado por MI golpe y yo libre en MAX -> rematar con súper/oculto en el aire (difícil) ---
    if (level >= 3 && opp.state === "LAUNCHED" && (me.maxMode || fullBar(match, me)) && me.grounded && (me.state === "IDLE" || me.state === "WALK_F" || me.state === "WALK_B") && dist < RG.close && r < comboP){
      var jf = pick(posibles(match, defs, payable(match, me, defs, R.hidden).concat(payable(match, me, defs, R.supers)), opp, dist), PGRng.next(mem));
      if (jf && startPlan(mem, planOf(match, me, defs, jf), "juggle")){ runPlan(mem, snap, me, towards); return snap; }
    }
    // --- mareado: machacar botones para despertar antes (más rápido cuanto más difícil) ---
    if (me.state === "DIZZY"){ if (r < (T.mash || 0)) snap.punchPress = true; return snap; }
    // --- agarrado: intentar escapar (Guardia+Puño) — normal y difícil ---
    // UNA decisión por agarre (13.ª): antes sorteaba en cada cuadro de la ventana y en Normal se zafaba de 3 de cada 4 (en Difícil, de 9 de cada 10)
    if (me.state === "THROWN"){ if (mem.zaf == null) mem.zaf = PGRng.next(mem) < (T.tech || 0) ? 1 : 0;
      if (mem.zaf && me.techWin > 0 && r < 0.5){ snap.block = true; snap.punchPress = true; } return snap; }
    mem.zaf = null;
    // --- bloqueando con barra: rodada de cancelación de guardia (solo difícil, de vez en cuando) ---
    var GC = match.cfg && match.cfg.guardCancel;
    if (me.state === "BLOCKSTUN" && level >= 3 && GC && GC.enabled && me.meter >= GC.cost && !saving(match, me) && r < 0.04){ snap.block = true; snap.punchPress = true; snap.kickPress = true; return snap; }
    // --- derribado en el aire: recuperación (Puño+Patada) justo antes de tocar el piso (normal y difícil) ---
    if (me.state === "LAUNCHED"){
      if (level >= 2 && me.vy > 0 && match.cfg.arena.ground - me.y < RG.ukemiHeight && r < T.react){ snap.punchPress = true; snap.kickPress = true; }
      return snap;
    }
    // --- en plena carrera o paso atrás: no hay nada que decidir (antes el paso atrás, que va en el aire, caía en la rama
    // del salto y la CPU machacaba "patada aérea" que el simulador ignora) ---
    if (me.state === "BACKDASH") return snap;
    // CORRIENDO: mantiene la palanca hasta tener al rival a distancia de golpe; frena si le atacan. Antes la soltaba aquí mismo: la carrera
    // moría en un cuadro, volvía a tocar adelante (otra vez doble toque) y se quedaba temblando en el sitio, sin avanzar ni pegar. En la
    // 10.ª entrega, en Fácil, el 19 % del tiempo frente a un rival quieto, con rachas de 11 s (qa/runs/2026-12-22c/cpu_pies.txt)
    if (me.state === "DASH"){ if (leapIn(mem, T, RG, dist, towards, snap)) return snap;
      if (!inRange && !(closeIsh && oppAttacking && r < T.react)) snap.x = towards; return snap; }
    // --- continuar salto iniciado: patada aérea al acercarse ---
    if (!me.grounded){
      snap.x = (dist > RG.airApproach) ? towards : 0;
      // PUÑO BOMBA: una decisión por salto, cerca de lo más alto y con el rival donde cae la picada
      var As = (inputsFor(defs, me) || {}).airSpecial, DV = RG.dive;
      if (As && DV && mem.bo == null && !me.airAtkUsed && me.vy > -3){ mem.bo = 0;
        if (dist > DV[0] && dist < Math.min(DV[1], global.PGSim && global.PGSim.picadaReach ? global.PGSim.picadaReach(defs.moves[As], match.cfg.arena.ground - me.y, match.cfg) - 10 : 90) && !fullBar(match, me) && affordable(match, me, defs, As) && opp.state !== "KNOCKDOWN" && opp.state !== "WAKEUP" && PGRng.next(mem) < (T.bomba || 0)){ snap.x = 0; snap.specialPress = true; return snap; } }
      if (!me.airAtkUsed && dist < RG.airKick && r < 0.4) snap[mem.ab ? "punchPress" : "kickPress"] = true;
      return snap;
    }

    // --- reacción a PROYECTIL visible que viene hacia mí: UNA decisión por proyectil (cubrirse, saltarlo en difícil, o no reaccionar) y la
    // mantiene. Antes sorteaba en cada cuadro: la guardia parpadeaba, y en Difícil acababa saltando nueve de cada diez ---
    var P = match.projectiles || [], viene = null, vd = 0;
    for (var i = 0; i < P.length; i++){ var p = P[i], dx = me.x - p.x;
      if (p.owner !== me.side && ((dx > 0 && p.vx > 0) || (dx < 0 && p.vx < 0)) && Math.abs(dx) < RG.projectileReact){ viene = p; vd = Math.abs(dx); break; } }
    if (!viene) mem.pj = 0;
    else {
      if (!mem.pj) mem.pj = r >= T.react ? 3 : (level >= 3 && vd > RG.projectileJump && PGRng.next(mem) < 0.5) ? 2 : 1;
      if (mem.pj === 2){ mem.pj = 1; snap.upPress = true; snap.x = towards; return snap; }
      if (mem.pj === 1){ snap.block = true; snap.down = (viene.guardType === "low"); return snap; }
    }

    // --- rival tendido o levantándose: es intocable; acercarse y esperar en guardia (no gastar golpes) ---
    if (opp.state === "KNOCKDOWN" || opp.state === "WAKEUP"){
      if (mem.far){ if (dist < RG.zoning + 40 && room(match, me, away) > 30) snap.x = away; return snap; }   // guarda carga para lanzar: aprovecha y se separa
      if (dist > RG.downApproach) snap.x = towards; else feet(match, me, mem, snap, towards, [0, 0, 0.5 + (level-1)*0.2]);
      return snap;
    }
    // --- rival MAREADO: acercarse y castigar con lo más fuerte que tenga (súper con barra llena, si no golpe fuerte) ---
    if (opp.state === "DIZZY"){
      if (!inRange){ snap.x = towards; return snap; }
      if (mem.cool === 0 && r < T.react){
        var fwd = defs && defs.inputs && defs.inputs.forward;
        var sk = pick(posibles(match, defs, (fullBar(match, me) ? payable(match, me, defs, R.hidden) : []).concat(payable(match, me, defs, R.supers)), opp, dist), r);
        if (level >= 2 && sk && startPlan(mem, planOf(match, me, defs, sk), "mareado")){ runPlan(mem, snap, me, towards); mem.cool = CL.special; }
        else if (fwd && fwd.punch){ snap.x = towards; snap.punchPress = true; mem.cool = CL.punch; }
        else { snap.punchPress = true; mem.cool = CL.punch; }
      }
      return snap;
    }
    // --- guardia rota del rival: castigar ---
    if (opp.state === "GUARD_CRUSH" && inRange && r < T.react){ if (mem.cool === 0){ snap.punchPress = true; mem.cool = CL.crushPunish; } return snap; }
    // --- CASTIGO: el rival falló y está en su recuperación (su golpe ya pasó: hitId vuelve a 0 sin contacto) ->
    // súper si hay barra, si no su especial más fuerte (normal y difícil). Lee solo lo visible: el rival "abierto".
    // (mem.oAct = el golpe rival YA tuvo su fase activa; sin eso, el arranque también tiene hitId 0 y se "castigaba" antes de tiempo)
    var oAtk = opp.state === "ATTACK" || opp.state === "SPECIAL" || opp.state === "SUPER";
    if (!oAtk) mem.oAct = null; else if (opp.hitId) mem.oAct = opp.move;
    var rec = oAtk && mem.oAct === opp.move && !opp.hitId;                         // ya pegó o falló: está en su recuperación
    // también después de CUBRIRSE (2026-12-22c): antes solo castigaba golpes al aire
    if (rec && level >= 2 && dist < RG.close && mem.cool === 0 && r < T.react * (T.punish != null ? T.punish : (level >= 3 ? 0.24 : 0.08))){   // punish: data/config.json ai.levels
      var sups = posibles(match, defs, payable(match, me, defs, R.supers).concat((me.maxMode || fullBar(match, me)) ? payable(match, me, defs, R.hidden) : []), opp, dist);
      var pun = pick(within(match, defs, sups, dist, T, mem), r) || pick(within(match, defs, payable(match, me, defs, R.anti.concat(R.rush)), dist, T, mem), r);
      if (pun && startPlan(mem, planOf(match, me, defs, pun), "castigo")){ runPlan(mem, snap, me, towards); mem.cool = CL.special; return snap; }
      // SIN CARGA castiga con su golpe fuerte (o el puño, si no llega). Desde que los especiales cuestan carga (2026-12-21) esta rama casi
      // nunca encontraba qué usar y aun así gastaba el turno: el estilo Contragolpe se había quedado sin contragolpe
      var fp = defs && defs.inputs && defs.inputs.forward && defs.inputs.forward.punch;
      if (fp && dist < heavyReach(match, defs) + 20){ snap.x = towards; snap.punchPress = true; mem.cool = CL.punch; return snap; }
      if (inRange){ snap.punchPress = true; mem.cool = CL.punch; return snap; }
    }
    // --- defensa reactiva: decide UNA vez por ataque rival (no 60 veces/segundo, para que la guardia sea humana y ganable) ---
    if (!oppAttacking){ mem.defKey = null; mem.defAct = 0; }
    if (closeIsh && oppAttacking){
      var atkKey = (opp.move || opp.state) + ":" + (opp.hitId || 0);
      if (mem.defKey !== atkKey){
        mem.defKey = atkKey;
        if (r < T.react) mem.defAct = 1;
        else if (r < T.react + T.spaceBack) mem.defAct = 2;
        else mem.defAct = 0;
      }
      if (mem.defAct === 1){ snap.block = true; return snap; }
      if (mem.defAct === 2){ snap.x = away; return snap; }
    }

    // --- anti-aéreo: rival en el aire y encima -> especial/golpe hacia arriba ---
    // solo contra un SALTO de verdad (antes cualquier rival "en el aire": el que yo mismo lancé o un paso atrás)
    if ((opp.state === "JUMP" || opp.state === "AIR_ATTACK") && opp.vy > -4 && dist < RG.antiAir && level >= 2 && r < T.react && mem.cool === 0){
      var aa = pick(payable(match, me, defs, R.anti), r); mem.cool = CL.special;
      if (aa && startPlan(mem, planFor(defs, aa, me), "antiaereo")){ runPlan(mem, snap, me, towards); return snap; }
      snap.punchPress = true; return snap;
    }

    // --- con carga guardada para lanzar y el rival encima: paso atrás para tomar distancia (no si está atacando: ahí se defiende) ---
    if (mem.far && dist < FAR_GAP && mem.cool === 0){
      if (room(match, me, away) < 120) mem.far = 0;                                                          // contra la pared no hay a dónde: la usa en lo que sea
      else if (!oppAttacking && r < 0.08){ startPlan(mem, BACK, "aparta"); runPlan(mem, snap, me, towards); return snap; }
    }

    // --- VA POR EL AGARRE (13.ª): lo decidió hace un momento; da los pasos que falten y aprieta Guardia + Puño o + Patada ---
    if (mem.ag > 0){ mem.ag--;
      if (!LIBRE[me.state] || SUELTO[opp.state] || !opp.grounded || dist > RG.close) mem.ag = 0;
      else if (graba(match, defs, mem.agN, opp, dist)){ mem.ag = 0; snap.block = true; snap[mem.agN === "throw2" ? "kickPress" : "punchPress"] = true; mem.cool = CL.kick; return snap; }
      else { snap.x = towards; return snap; } }

    // --- acercarse si está lejos ---
    if (!inRange){
      // entra corriendo desde lejos, a propósito (T.run, por nivel y estilo: los de presión sí, los que esperan no)
      if (T.run && dist > RG.runMin && r > 1 - T.run && LIBRE[me.state]){ startPlan(mem, RUN, "corre"); runPlan(mem, snap, me, towards); return snap; }
      if (LIBRE[me.state] && leapIn(mem, T, RG, dist, towards, snap)) return snap;
      // mantener presión; salto ocasional para entrar
      if (closeIsh && r < T.jump){ snap.upPress = true; snap.x = towards; return snap; }
      // A DISTANCIA: con un arrojadizo, una carga y ninguno suyo en pantalla, lo lanza desde lejos. Probabilidad propia del nivel (zone,
      // 2026-12-22c): antes era special × 0.6 y la CPU normal lanzaba 0.00-0.02 por ronda (qa/runs/2026-12-22c/).
      var pj = (dist > (mem.far ? FAR_GAP : RG.zoning) && mem.cool === 0 && R.proj.length && !shotOut(match, me) && !saving(match, me)) ? payable(match, me, defs, R.proj, true) : [];
      if (pj.length && r < (T.zone != null ? T.zone : T.special*0.6) * (mem.far ? 4 : 1) && startPlan(mem, planFor(defs, pick(pj, PGRng.next(mem)), me), "zona")){ runPlan(mem, snap, me, towards); mem.cool = CL.zoning; mem.far = 0; return snap; }
      if (pj.length && mem.far && (mem.fh = (mem.fh | 0) + 1) < FAR_HOLD) return snap;                      // ya está lejos y con carga: se planta un momento a apuntar
      // entrada con especial que avanza (embestida) a media distancia, de vez en cuando
      // (probabilidad POR CUADRO: tiene que ser baja; antes se lanzaba desde lejos y fallaba casi siempre)
      var ru = (level >= 2 && dist < RG.close + 10 && mem.cool === 0 && R.rush.length && !saving(match, me)) ? within(match, defs, payable(match, me, defs, R.rush), dist, T, mem) : [];
      if (ru.length && r < T.special*0.12 && startPlan(mem, planFor(defs, pick(ru, r), me), "entrada")){ runPlan(mem, snap, me, towards); mem.cool = CL.special; return snap; }
      // ESTILO que guarda distancia (contragolpe / media distancia): espera a que el rival entre, con paciencia limitada
      // (si nadie entra, al rato se acerca: dos CPU que esperan no se quedan quietas hasta el tiempo)
      if (T.keep && dist < T.keep + 12){
        mem.wait = (mem.wait | 0) + 1;
        if (mem.wait < T.patience){
          var hr = heavyReach(match, defs);
          // golpe largo SOLO cuando el rival viene entrando y ya está a su alcance (su caja + media hurtbox del rival)
          var entra = opp.state === "WALK_F" || opp.state === "DASH" || opp.state === "RUN";
          if (hr && entra && dist < hr + 18 && mem.cool === 0 && r < T.aggro * (T.heavy || 1)){ snap.x = towards; snap.punchPress = true; mem.cool = CL.kick; return snap; }
          // espera entrando y saliendo de la distancia (2026-12-22c). Antes se quedaba plantada: estos dos estilos (15 luchadores) pasaban un
          // tercio de la pelea parados frente al rival, con rachas de 2 s
          var g0 = 0.05 * T.block; feet(match, me, mem, snap, towards, dist < T.keep - 24 ? [0, 0.9, g0] : dist > T.keep ? [0.9, 0, g0] : [0.45, 0.4, g0]);
          return snap;
        }
      } else if (dist >= T.keep + 60) mem.wait = 0;                // salir un paso de su distancia no le devuelve la paciencia
      snap.x = towards;
      return snap;
    }

    // --- en rango: ofensa con "enfriamiento" para no spamear ---
    if (T.keep && mem.wait >= T.patience) mem.wait = 0;     // ya entró: la paciencia vuelve a empezar
    // estilo: agarre pegado (Guardia+Puño, el mismo comando del jugador) y mezcla baja / golpe fuerte (segundo sorteo propio)
    var r2 = T.styled ? PGRng.next(mem) : 1;
    // al que se cubre se le agarra tres veces más: la guardia no para un agarre
    if (mem.cool === 0 && T.thr && opp.grounded && !SUELTO[opp.state] && opp.state !== "BLOCKSTUN" && !oppStun && defs.moves && defs.moves.throw && r2 < T.thr * (opp.state === "BLOCK" ? 3 : 1)){
      mem.agN = defs.moves.throw2 && PGRng.next(mem) < 0.5 ? "throw2" : "throw"; mem.ag = 22;
      if (graba(match, defs, mem.agN, opp, dist)){ mem.ag = 0; snap.block = true; snap[mem.agN === "throw2" ? "kickPress" : "punchPress"] = true; mem.cool = CL.kick; } else snap.x = towards;
      return snap; }
    if (mem.cool === 0){
      // MAX (Puño+Especial a la vez) con media barra: abre los cancelados especial->súper y los ocultos (difícil)
      var maxCost = (match.cfg.meter && match.cfg.meter.maxCost) || 50;
      if (level >= 3 && !me.maxMode && me.meter >= maxCost && !saving(match, me) && r < (T.maxUse != null ? T.maxUse : 0.04)){ snap.punchPress = true; snap.specialPress = true; mem.cool = CL.special; return snap; }
      // especial en neutral SOLO si le alcanza la barra (2026-12-21: cada especial cuesta 1 carga). Con la barra llena,
      // el botón Especial suelta el oculto. Sin barra no gasta el turno: sigue con sus golpes normales.
      var full2 = fullBar(match, me);
      if (r < T.special*0.45 && (full2 || (me.meter >= minSpecialCost(match, me, defs, R) && !saving(match, me)))){
        var all = within(match, defs, posibles(match, defs, payable(match, me, defs, R.rush.concat(R.low, R.grab, R.anti.length && level >= 2 && r < T.special*0.3 ? R.anti : [])), opp, dist), dist, T, mem);
        if (full2 || all.length || !mem.far){                    // si lo único que tiene es la carga guardada para lanzar, no la gasta pegado
          // con el rival al alcance de la mano, la llave de comando pesa más que un golpe cualquiera (T.llave)
          var gb = full2 ? [] : all.filter(function(n){ return llave(defs, n); }), sp1 = full2 ? null : pick(gb.length && PGRng.next(mem) < (T.llave || 0) ? gb : all, PGRng.next(mem)); mem.cool = CL.special;
          if (sp1 && startPlan(mem, planFor(defs, sp1, me), "neutral")){ runPlan(mem, snap, me, towards); return snap; }
          snap.specialPress = true; return snap; } }
      if (r < T.special + T.aggro * 2.5){
        var Ms = (inputsFor(defs, me) || {}).mash;
        if (Ms && Ms.punch && T.rafa && dist <= punoLlega(match, defs) && PGRng.next(mem) < T.rafa){ mem.cool = CL.special; startPlan(mem, RAFAGA, "rafaga"); runPlan(mem, snap, me, towards); return snap; }
        var go = pickNormal(match, defs, RG, T, mem, dist);
        if (!go){ mem.mvX = 1; mem.mvT = 13; feet(match, me, mem, snap, towards, [1, 0, 0]); return snap; }   // ninguno de sus golpes llega desde aquí: da un paso
        if (go.fwd === 1) snap.x = towards; else if (go.fwd === 2) snap.down = true;
        snap[go.btn === "kick" ? "kickPress" : "punchPress"] = true;
        mem.cool = Math.round((go.btn === "kick" || go.fwd ? CL.kick : CL.punch) * (T.cool || 1)); return snap;
      }
    }

    // --- mientras espera su turno: microespaciamiento (no quedarse pegado), baile y guardia, en pasos sostenidos ---
    // el estilo cambia cuánto "baila" y cuánto se cubre; pegado se aparta, y algunas veces de un salto atrás (T.hop)
    var dn = Math.min(0.45, 0.25 * (T.dance || 1)), pegado = dist < T.minGap, gd = (level-1)*0.08*(T.block || 1);
    if (pegado && !(mem.mvT > 0) && r < (T.hop || 0) * T.spaceBack && room(match, me, away) > 110){ startPlan(mem, BACK, "salto atrás"); runPlan(mem, snap, me, towards); return snap; }
    feet(match, me, mem, snap, towards, pegado ? [0, 0.20 + T.spaceBack + dn / 2, gd] : [dn / 2, dn / 2, gd]);
    return snap;
  }

  global.PGAI = { decide, DEF_AI };
})(window);

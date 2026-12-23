/* Puente Grande · marcadores, paneles y mando en la pantalla (V116.3).
   El juego (puente_grande_sobrevive.html) decide qué pasa; este archivo lo enseña y deja elegir. Marcadores y paneles son
   HTML y no lienzo: se leen nítidos aunque la calidad automática baje. Se elige al SOLTAR el dedo y sin esperar al «click»
   del navegador, que no llega mientras el otro pulgar sigue en la palanca. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id), body = document.body, panel = $('panel'), hud = $('hud');
  const ahora = () => performance.now(), ash = () => GAME.mode === 'ash';

  /* ================= con qué se juega ================= */
  let medio = '';
  function usa(m) {   // 'dedo', 'teclas' o 'mando'
    if (m === medio) return;
    medio = m; body.classList.toggle('con-teclas', m === 'teclas'); body.classList.toggle('con-mando', m === 'mando');
    MANDO.olvida(); marcaFoco();
    const c = panel.querySelector('[data-como]');
    if (GAME.state === 'PLAY') MANDO.mide(); else if (c) c.textContent = comoSeJuega();
  }
  function accion(id, dir) {
    if (id === 'pausa') { togglePause(); return true; }
    if (id === 'esquiva') return performDash(dir);
    return performMeleeAttack(id === 'golpe' ? 'punch' : 'kick');
  }
  MANDO = window.CAMION.PuenteMando.crear({
    ventana: window, palanca: $('palanca'), pausa: $('btn-pausa'),
    botones: [['golpe', 'btn-punch'], ['patada', 'btn-kick'], ['esquiva', 'btn-dash']].map(([id, el]) => ({ id, el: $(el) })),
    jugando: () => GAME.state === 'PLAY',
    puedeNacer: (e) => (GAME.state === 'LEVELUP' || GAME.state === 'SHOP') && !e.target.closest('button'),   // el pulgar se acomoda antes de seguir
    zurdo: () => PG_OPTS.zurdos, escala: () => +getComputedStyle(body).getPropertyValue('--pg-ctl') || 1,
    teclas: () => Input.keys, despierta: () => AC.init(), accion, menu, usa,
  });
  const comoSeJuega = () => medio === 'mando' ? `Palanca mueve · A ${ash() ? 'sierra' : 'golpe'} · X ${ash() ? 'boomstick' : 'patada'} · B esquiva · START pausa`
    : medio === 'teclas' ? `WASD o flechas mueven · J ${ash() ? 'sierra' : 'golpe'} · K ${ash() ? 'boomstick' : 'patada'} · Espacio esquiva · P pausa`
      : `Arrastra un pulgar donde quieras para moverte; las armas disparan solas. Mantén ${ash() ? 'SIERRA o BOOM' : 'GOLPE o PATADA'} para seguir pegando y desliza el otro pulgar para esquivar hacia ese lado.`;

  /* ================= marcadores: solo se escribe lo que cambió ================= */
  const uno = (sel) => hud.querySelector(sel);
  const M = { xp: uno('.xp i'), nv: uno('.nv b'), caja: uno('.vida'), vida: uno('.vida i'), resto: uno('.vida u'), cuenta: uno('.vida b'), recarga: uno('.recarga i'), armas: uno('.armas'),
    reloj: uno('.reloj'), avance: uno('.noche i'), hitos: uno('.hitos'), jefe: uno('.jefe'), jefeNombre: uno('.jefe b'), jefeVida: uno('.jefe i'), aviso: uno('.aviso'),
    bajas: uno('.bajas'), dinero: uno('.dinero'), horda: uno('.horda'), combo: uno('.combo'), golpe: $('btn-punch'), patada: $('btn-kick'), esquiva: $('btn-dash') };
  const puesto = {};
  const cambio = (k, v) => puesto[k] !== v && ((puesto[k] = v), true);
  const texto = (k, v) => { if (cambio(k, v)) { M[k].textContent = v; return true; } return false; };
  const barra = (k, v, el = M[k], prop = '--v') => { v = Math.round(Math.max(0, Math.min(1, v)) * 400) / 400; if (cambio(k + prop, v)) el.style.setProperty(prop, v); };
  const clase = (k, c, si) => { if (cambio(k + '.' + c, !!si)) M[k].classList.toggle(c, !!si); };
  const muestra = (k, si) => { if (cambio(k + '.ve', !!si)) M[k].hidden = !si; };
  const salta = (el) => { if (!PG_OPTS.calm && el.animate) el.animate([{ transform: 'scale(1.32)' }, { transform: 'none' }], 200); };
  let miraT = 0;
  function marcadores() {
    barra('xp', P.xp / P.xpNeed);
    if (texto('nv', P.lvl) && P.lvl > 1) salta(M.nv);
    const v = P.hp / P.maxHp; barra('vida', v); barra('resto', v); texto('cuenta', Math.max(0, Math.ceil(P.hp)) + ' / ' + P.maxHp);
    clase('caja', 'baja', v <= 0.3); clase('caja', 'escudo', P.shieldT > 0);
    const lista = Object.keys(P.weapons), extras = Object.keys(P.passives);
    if (cambio('mochila', JSON.stringify([P.weapons, P.passives]))) M.armas.innerHTML = '<div>' + lista.map((k) => `<span>${WEAPONS[k].icon}<em>${P.weapons[k]}</em></span>`).join('') + '</div><div class="extras">' +
      extras.map((k) => `<span>${PASSIVES[k].icon}<em>${P.passives[k]}</em></span>`).join('') + '</div>';
    clase('armas', 'rapido', P.ammoT > 0);
    texto('reloj', fmtTime(GAME.time)); barra('avance', GAME.time / PG_NOCHE);
    if (cambio('hitos', GAME.mode + bossesSpawned)) M.hitos.innerHTML = activeBosses().map((b, i) => `<s class="${i < bossesSpawned ? 'paso' : ''}" style="--p:${(b.t * 60 / PG_NOCHE * 100).toFixed(1)}%"></s>`).join('') + '<s class="puerta" style="--p:100%"></s>';
    texto('bajas', '💀 ' + GAME.kills); if (texto('dinero', '$ ' + GAME.coins)) salta(M.dinero);
    texto('horda', 'HORDA ' + GAME.wave + '/' + activeWaves().length);
    const c = GAME.combo > 1 && GAME.comboT > 0 ? GAME.combo : 0;
    if (texto('combo', c ? 'COMBO ×' + c : '') && c) salta(M.combo); clase('combo', 'alto', c >= 5);
    /* Jefe vivo y, debajo, un solo renglón de avisos: manda el peligro. */
    const jefe = enemies.find((e) => e.boss && e.dieT < 0); muestra('jefe', jefe);
    if (jefe) { texto('jefeNombre', (activeBosses().find((b) => b.kind === jefe.kind) || { name: jefe.kind.toUpperCase() }).name); barra('jefeVida', jefe.hp / jefe.maxHp); clase('jefe', 'embiste', jefe.chargeWindup > 0); }
    const peligro = pgPeligro(), premio = !peligro && avisos[0], dice = peligro || (premio ? premio.txt : pgObjetivo());
    muestra('aviso', dice); if (dice) { texto('aviso', dice); clase('aviso', 'peligro', peligro); clase('aviso', 'premio', premio); }
    /* Botones: aro de recarga y brillo cuando el golpe le llega a alguien (se mira 10 veces por segundo). */
    const lista01 = P.dashCd <= 0 ? 1 : Math.floor((1 - P.dashCd / PG_RECARGA) * 24) / 24;
    barra('recarga', lista01); barra('esquiva', lista01, M.esquiva, '--n'); clase('esquiva', 'lista', lista01 >= 1);
    if (ahora() >= miraT) { miraT = ahora() + 100; clase('golpe', 'ya', pgAlcance('punch')); clase('patada', 'ya', pgAlcance('kick')); }
  }
  /** Rectángulos reales de los marcadores en unidades del lienzo (para las pruebas). */
  function cajas() {
    const c = CV.getBoundingClientRect(), k = W / c.width, out = {};
    for (const [n, sel] of Object.entries({ xp: '.xp', vida: '.vida', armas: '.armas', tiempo: '.centro', avisos: '.abajo', derecha: '.der' })) {
      const r = uno(sel).getBoundingClientRect(); if (r.width) out[n] = { x: (r.left - c.left) * k, y: (r.top - c.top) * k, w: r.width * k, h: r.height * k };
    }
    return { W, H, cajas: out };
  }

  /* ================= paneles ================= */
  const boton = (h, t, c = '', mas = '') => `<button type="button" class="accion ${c}" data-h="${h}" ${mas}>${t}</button>`;
  const cifras = (lista) => '<div class="cifras">' + lista.map(([n, v]) => `<div><small>${n}</small><b>${v}</b></div>`).join('') + '</div>';
  const puntos = (nv, max, va) => '<span class="puntos">' + Array.from({ length: max }, (_, i) => `<i class="${i < nv ? 'si' : i === nv && va ? 'va' : ''}"></i>`).join('') + '</span>';
  const musica = () => boton('musica', AC.musicOn ? '♫ MÚSICA: SÍ' : '♫ MÚSICA: NO', 'chico', `aria-pressed="${AC.musicOn}"`);
  const cosas = () => [...SHOP_DEFS.map((d) => ({ d, nv: GAME.shopLevels[d.id] || 0, cuesta: d.base * ((GAME.shopLevels[d.id] || 0) + 1) })),
    ...GEAR_DEFS.map((d) => ({ d, nv: gearLevel(d), cuesta: d.base + gearLevel(d) * d.step, ronda: true }))];
  const CORTO = { stoker: 'Stoker', viridiana: 'Viridiana', nino_piedras: 'Niño de las Piedras' };
  const PANELES = {
    TITLE() {
      const ficha = (h, i, t, si) => `<button type="button" data-h="${h}" data-i="${i}" class="${si ? 'si' : ''}" aria-pressed="${si}">${t}</button>`;
      return `<div class="caja titulo"><div><small>${ash() ? 'Sofía y Ash · Noche del Asilo' : 'Desafío final · Frente a los muros'}</small>
        <h1>${ash() ? 'ASILO SOMBIS' : 'PUENTE GRANDE'}<span>SOBREVIVE</span></h1></div>
        <p class="lema">${ash() ? 'Aguanta 15 minutos de no-muertos con sierra y boomstick.' : 'Aguanta 15 minutos al cartel y a la ley: al final se abre la puerta.'}</p>
        <div class="renglon"><div class="fichas" role="group" aria-label="Lugar">${ficha('modo', 'cartel', 'CALLE', !ash())}${ficha('modo', 'ash', 'ASILO', ash())}</div>
        <div class="fichas" role="group" aria-label="Dificultad">${Object.keys(DIFFICULTIES).map((id) => ficha('dificultad', id, DIFFICULTIES[id].label, GAME.difficulty === id)).join('')}</div></div>
        ${boton('jugar', 'JUGAR', 'principal', 'data-foco')}
        ${GAME.totalRuns ? `<p>Récord: ${GAME.best} bajas · ${fmtTime(GAME.bestTime)} de 15:00</p>` : `<p data-como>${comoSeJuega()}</p>`}
        <div class="renglon">${PG_DENTRO ? boton('salir', '← MISIONES', 'chico') : ''}${boton('marcas', 'MEJORES PARTIDAS', 'chico')}${musica()}${GAME.totalRuns ? boton('borrar', 'BORRAR DATOS', 'chico') : ''}</div></div>`;
    },
    RANKING() {
      const filas = GAME.history.slice(0, 10).sort((a, b) => (b.score || 0) - (a.score || 0) || (b.combo || 0) - (a.combo || 0) || (b.wave || 1) - (a.wave || 1));
      return `<div class="caja vidrio marcas"><header><h2>Mejores partidas</h2>${boton('cierra', 'CERRAR', 'principal', 'data-foco')}</header>` + (filas.length
        ? '<table><tr><th>#</th><th>RESULTADO</th><th>TIEMPO</th><th>BAJAS</th><th>HORDA</th><th>COMBO</th><th>NIVEL</th></tr>' + filas.map((r, i) => `<tr><td>${i + 1}</td><td class="${r.won ? 'si' : 'no'}">${r.won ? 'Escapó' : 'Cayó'}</td><td>${fmtTime(r.time || 0)}</td><td>${r.score || 0}</td><td>${r.wave || 1}</td><td>×${r.combo || 0}</td><td>${r.level || 1}</td></tr>`).join('') + '</table>'
        : '<p class="como">Aún no hay partidas. La primera es la que cuenta.</p>') + '</div>';
    },
    LEVELUP: () => `<div class="caja nivel"><small>Subiste a nivel ${P.lvl - Math.max(0, pendingLevels - 1)}</small><h2>Elige una mejora</h2><div class="cartas">` + choices.map((c, i) => {
      const d = c.kind === 'w' ? WEAPONS[c.key] : PASSIVES[c.key];
      return `<button type="button" class="carta" data-h="carta" data-i="${i}"><kbd>${i + 1}</kbd><span class="ico">${d.icon}</span><b>${d.name}</b><em class="${c.lv ? '' : 'nuevo'}">${c.lv ? 'NIVEL ' + c.lv + ' → ' + (c.lv + 1) : 'NUEVO'}</em><p>${d.desc}</p>${puntos(c.lv, d.max, true)}</button>`;
    }).join('') + '</div></div>',
    SHOP: () => `<div class="caja tienda"><header><div><small>Horda ${GAME.wave} de ${activeWaves().length} · Tienda</small><h2>${GAME.hordeMessage || 'Respira y compra'}</h2></div><span class="dinero">$ ${GAME.coins}</span></header><div class="puesto">` + cosas().map((c, i) => {
      const lleno = c.nv >= c.d.max;
      return `<button type="button" class="cosa ${c.ronda ? 'ronda' : ''} ${lleno ? 'lleno' : GAME.coins < c.cuesta ? 'caro' : ''}" data-h="compra" data-i="${i}"><span class="ico">${c.d.icon}</span><b>${c.d.name}</b>${puntos(c.nv, c.d.max)}<p>${c.d.desc}</p><span class="pie"><kbd>${i + 1}</kbd><span class="precio">${lleno ? 'AL MÁXIMO' : '$ ' + c.cuesta}</span></span></button>`;
    }).join('') + `</div><footer><p>${avisos.length ? avisos.map((a) => a.txt).join(' · ') + '<br>' : ''}Lo azul se queda para siempre; lo morado y las monedas, solo esta partida.</p>${boton('seguir', 'SEGUIR', 'principal', 'data-foco')}</footer></div>`,
    PAUSE: () => `<div class="caja vidrio pausa"><div><small>${DIFFICULTIES[GAME.difficulty].label} · ${ash() ? 'Asilo' : 'Calle'}</small><h2>Pausa</h2>
      ${cifras([['Tiempo', fmtTime(GAME.time)], ['Horda', GAME.wave + '/' + activeWaves().length], ['Bajas', GAME.kills], ['Nivel', P.lvl], ['Monedas', '$ ' + GAME.coins]])}
      <p class="gente">${[...Object.keys(P.weapons).map((k) => WEAPONS[k].icon + ' ' + WEAPONS[k].name + ' ' + P.weapons[k]), ...Object.keys(P.passives).map((k) => PASSIVES[k].icon + ' ' + PASSIVES[k].name + ' ' + P.passives[k])].join(' · ')}</p>
      <p class="gente">ALIADOS: ${ALLY_DEFS.map((a) => (GAME.unlockedAllies.includes(a.id) ? `<b>✓ ${CORTO[a.id]}</b>` : CORTO[a.id] + ' (horda ' + a.unlockWave + ')')).join(' · ')}</p>
      <p class="como" data-como>${comoSeJuega()}</p></div><nav>${boton('seguir', 'SEGUIR', 'principal', 'data-foco')}${musica()}${boton('salir', PG_DENTRO ? 'SALIR A MISIONES' : 'SALIR')}</nav></div>`,
    OVER() {
      const falta = Math.max(0, PG_NOCHE - GAME.time), ti = ash() ? ['¡ASILO PURGADO!', 'LA HORDA TE DEVORÓ'] : ['¡SOBREVIVISTE!', 'TE ALCANZARON'];
      return `<div class="caja vidrio fin ${GAME.won ? 'gano' : 'perdio'}"><h2>${ti[GAME.won ? 0 : 1]}</h2>
        <p class="como">${GAME.won ? (ash() ? 'La noche del asilo cayó ante tu sierra y tu boomstick.' : 'Se abrió la puerta y Sofía vivió para contarlo.') : `Faltaban ${fmtTime(falta)} para ${ash() ? 'que amaneciera' : 'que se abriera la puerta'}.`}</p>
        ${cifras([['Tiempo', fmtTime(GAME.time)], ['Horda', GAME.wave], ['Bajas', GAME.kills], ['Mejor combo', '×' + GAME.comboBest], ['Nivel', P.lvl]])}
        <p class="${GAME.newBestScore || GAME.newBestTime ? 'record' : 'como'}">${GAME.newBestScore || GAME.newBestTime ? '¡NUEVO RÉCORD!' : `Tu récord: ${GAME.best} bajas · ${fmtTime(GAME.bestTime)}`}</p>
        <nav>${GAME.won ? boton('salir', 'SEGUIR', 'principal', 'data-foco') + boton('otra', 'OTRA VEZ') : boton('otra', 'OTRA VEZ', 'principal', 'data-foco') + boton('portada', 'CAMBIAR DIFICULTAD') + (PG_DENTRO ? boton('salir', 'SALIR A MISIONES') : '')}</nav></div>`;
    },
  };
  /* Recién abierto no acepta toques: quien venía apretando GOLPE elegía carta o cerraba la tienda sin querer. */
  const ESPERA = { LEVELUP: 450, SHOP: 450, OVER: 800 };
  let visto = '', cartasDe = null, abre = 0;
  const listo = () => ahora() >= abre;
  function arma(quieto) {
    const donde = quieto ? [...panel.querySelectorAll('button')].indexOf(document.activeElement) : -1;
    panel.className = visto === 'TITLE' ? 'entrada' : ''; panel.innerHTML = PANELES[visto](); panel.hidden = false; cartasDe = choices;
    if (quieto) panel.firstElementChild.style.animation = 'none'; else abre = ahora() + (ESPERA[visto] || 0);
    enfoca(panel.querySelectorAll('button')[donde] || panel.querySelector('[data-foco]') || panel.querySelector('button'));
  }
  function pinta() {
    const est = GAME.state === 'TITLE' && GAME.showRanking ? 'RANKING' : GAME.state;
    if (est !== visto) {
      visto = est;
      body.classList.toggle('jugando', est === 'PLAY'); body.classList.toggle('asilo', ash());
      M.golpe.lastElementChild.textContent = ash() ? 'SIERRA' : 'GOLPE'; M.patada.lastElementChild.textContent = ash() ? 'BOOM' : 'PATADA';
      if (est === 'PLAY') { panel.hidden = true; panel.textContent = ''; window.focus(); MANDO.mide(); }
      else { if (est !== 'LEVELUP' && est !== 'SHOP') MANDO.suelta(); arma(); }
    } else if (est === 'LEVELUP' && choices !== cartasDe) arma();
    if (est === 'PLAY') marcadores();
  }

  /* ================= elegir ================= */
  /* Lo que no se puede deshacer pide un segundo toque en el mismo botón. */
  function segundoToque(b, pregunta, hace) {
    if (b.dataset.seguro) { hace(); return; }
    const antes = b.textContent; b.dataset.seguro = '1'; b.classList.add('peligro'); b.textContent = pregunta;
    setTimeout(() => { delete b.dataset.seguro; b.classList.remove('peligro'); b.textContent = antes; }, 2600);
  }
  const fuera = () => { if (PG_DENTRO) pgAvisa('puente_grande_close'); else { GAME.state = 'TITLE'; GAME.showRanking = false; } };
  const HAZ = {
    jugar: () => startRun(), otra: () => startRun(), carta: (i) => pickUpgrade(+i),
    seguir: () => { if (GAME.state === 'SHOP') continueFromShop(); else if (GAME.state === 'PAUSE') togglePause(); },
    compra(i) {
      const n = +i, ok = n < SHOP_DEFS.length ? buyShopUpgrade(n) : buyGear(n - SHOP_DEFS.length); arma(true);
      const b = panel.querySelectorAll('.cosa')[n]; b.classList.add(ok ? 'compro' : 'no');
    },
    dificultad: (id) => { setDifficulty(id); AC.sfx('resume'); arma(true); },
    modo: (id) => { if (GAME.mode !== id) toggleGameMode(); arma(true); },
    marcas: () => { GAME.showRanking = true; }, cierra: () => { GAME.showRanking = false; }, portada: () => { GAME.state = 'TITLE'; },
    musica: (_, b) => { b.textContent = AC.toggleMusic() ? '♫ MÚSICA: SÍ' : '♫ MÚSICA: NO'; b.setAttribute('aria-pressed', AC.musicOn); },
    borrar: (_, b) => segundoToque(b, '¿BORRAR TODO?', () => { clearSavedProgress(); arma(true); }),
    salir: (_, b) => { if (GAME.state === 'PAUSE') segundoToque(b, '¿SALIR Y PERDER LA PARTIDA?', fuera); else fuera(); },
  };
  const haz = (b) => { if (b && b.isConnected && listo() && HAZ[b.dataset.h]) HAZ[b.dataset.h](b.dataset.i, b); };

  const toques = new Map(); let ultimo = -1e9;
  const suBoton = (n) => (n && n.closest ? n.closest('#panel button') : null);
  panel.addEventListener('pointerdown', (e) => {
    const b = suBoton(e.target); if (!b || !listo() || (e.pointerType === 'mouse' && e.button)) return;
    toques.set(e.pointerId, b); b.classList.add('pressed');
  });
  window.addEventListener('pointerup', (e) => {
    const b = toques.get(e.pointerId); if (!b) return;
    toques.delete(e.pointerId); b.classList.remove('pressed'); ultimo = ahora();
    if (suBoton(document.elementFromPoint(e.clientX, e.clientY)) === b) haz(b);
  });
  window.addEventListener('pointercancel', (e) => { const b = toques.get(e.pointerId); if (b) { toques.delete(e.pointerId); b.classList.remove('pressed'); } });
  panel.addEventListener('click', (e) => { if (ahora() - ultimo > 500) haz(suBoton(e.target)); });   // lector de pantalla: solo manda «click»
  window.addEventListener('contextmenu', (e) => e.preventDefault());

  /* Foco para teclado y mando de consola: el botón más cercano hacia ese lado. */
  function marcaFoco() { panel.querySelectorAll('.foco').forEach((b) => b.classList.remove('foco')); if (medio !== 'dedo' && panel.contains(document.activeElement)) document.activeElement.classList.add('foco'); }
  function enfoca(b) { if (b) { b.focus({ preventScroll: true }); marcaFoco(); } }
  function haciaDonde(dir) {
    const centro = (b) => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    const [x, y] = centro(document.activeElement), [vx, vy] = { izquierda: [-1, 0], derecha: [1, 0], arriba: [0, -1], abajo: [0, 1] }[dir];
    let mejor = null, d0 = 1e9;
    for (const b of panel.querySelectorAll('button')) {
      if (b === document.activeElement) continue;
      const [bx, by] = centro(b), va = (bx - x) * vx + (by - y) * vy, lado = Math.abs((bx - x) * vy) + Math.abs((by - y) * vx);
      if (va > 4 && va + lado * 2.4 < d0) { d0 = va + lado * 2.4; mejor = b; }
    }
    enfoca(mejor);
  }
  function menu(orden) {
    if (GAME.state === 'PLAY') return;
    const b = panel.contains(document.activeElement) ? document.activeElement : null;
    if (orden === 'aceptar') haz(b || panel.querySelector('[data-foco]'));
    else if (orden === 'atras') atras();
    else if (orden === 'seguir') { if (visto !== 'LEVELUP') haz(panel.querySelector('[data-foco]')); }
    else if (b) haciaDonde(orden); else enfoca(panel.querySelector('button'));
  }
  /** Botón ATRÁS del teléfono, ESC y B del mando. Devuelve false cuando ya no queda nada que cerrar aquí. */
  function atras() {
    if (GAME.state === 'OVER' || (GAME.state === 'TITLE' && !GAME.showRanking)) return false;
    if (ROT.on) return true;   // con el teléfono de pie la partida sigue en pausa detrás del aviso
    if (GAME.state === 'TITLE') GAME.showRanking = false;
    else if (GAME.state === 'SHOP') { if (listo()) continueFromShop(); }
    else if (GAME.state !== 'LEVELUP') togglePause();
    return true;
  }
  window.PG_ATRAS = atras;
  $('rotBack').addEventListener('click', () => HAZ.salir(0, $('rotBack')));

  const FLECHA = { arrowleft: 'izquierda', a: 'izquierda', arrowright: 'derecha', d: 'derecha', arrowup: 'arriba', w: 'arriba', arrowdown: 'abajo', s: 'abajo' };
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase(), nueva = !Input.keys[k];
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    Input.keys[k] = true; AC.init(); usa('teclas');
    if (FLECHA[k] || ' jk'.includes(k) || k === 'enter') e.preventDefault();
    if (GAME.state === 'PLAY') {
      if (!nueva) return;
      if (k === 'j') MANDO.pide('golpe'); else if (k === 'k') MANDO.pide('patada'); else if (k === ' ' || k === 'shift') MANDO.pide('esquiva');
      else if (k === 'p' || k === 'escape') togglePause(); else if (k === 'm') AC.toggleMusic();
      return;
    }
    if (FLECHA[k]) { menu(FLECHA[k]); return; }   // sostenida, sigue avanzando
    if (!nueva) return;
    const n = +k - 1, directos = { LEVELUP: '.carta', SHOP: '.cosa', TITLE: '[data-h="dificultad"]' }[visto], letra = { l: 'marcas', m: visto === 'TITLE' ? '[data-h="modo"]:not(.si)' : 'musica', r: 'borrar' }[k];
    if (n >= 0 && directos) haz(panel.querySelectorAll(directos)[n]);
    else if (k === 'enter' || k === ' ') menu('aceptar');
    else if (k === 'escape' || (k === 'p' && visto === 'PAUSE') || (k === 'l' && visto === 'RANKING')) atras();
    else if (letra) haz(panel.querySelector(letra[0] === '[' ? letra : `[data-h="${letra}"]`));
  });
  window.addEventListener('keyup', (e) => { Input.keys[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => { Input.keys = {}; });
  /* Salir de la app, apagar la pantalla o quedarse sin mando pone pausa: nadie muere sin estar viendo. */
  const enPausa = () => { if (GAME.state === 'PLAY') togglePause(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) enPausa(); });
  window.addEventListener('gamepaddisconnected', () => { if (medio === 'mando') { enPausa(); usa('dedo'); } });

  usa(navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches ? 'dedo' : 'teclas');
  PG_UI = { pinta, cajas, get medio() { return medio; } };
  pinta();
})();

/* ¡Se me fue el camión! — interfaz DOM (menús, historia, HUD, mensajes y resultados).
   Solo presenta información; las acciones del jugador llegan a main.js mediante callbacks. */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmtTime = (t) => { t = Math.max(0, Math.floor(t)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };

  function createUI(cb) {
    const ST = NS.STORY, C = NS.CONFIG;
    const panels = ['title', 'menu', 'intro', 'cinematic', 'bossCinematic', 'guide', 'pausePanel', 'result', 'optionsPanel', 'shopPanel', 'progressPanel', 'credits', 'cineCard'];
    const LV = NS.LEVELS.LEVEL_SEQUENCE;
    const MISSIONS = NS.LEVELS.MISSIONS || [{ id: 'escuela', label: 'MISIÓN 1', levels: LV }];
    const TOTAL_LEVELS = MISSIONS.reduce((n, M) => n + M.levels.length, 0);
    let selMission = 0;
    const missionUnlocked = (save, id) => (save.missions && save.missions[id]) || 0;
    const puenteUnlocked = (save) => C.todoAbierto || missionUnlocked(save, 'puente_grande') >= 1;   // V116.4
    /* V58.8.24 · Misión especial LA CALZADA (persecución en la moto de Doña Tóxica) entre Guadalajara y el submarino.
       V60.7.0 · Misión especial PISTA DE CROSS (terracería con montañas de tierra para rampear y hacer trucos).
       En el menú son tarjetas especiales; `start` es lo que recibe cb.start (índice de misión, 'calzada' o 'motocross'). */
    const CHASE = NS.Chase ? { id: 'calzada', label: 'MISIÓN ESPECIAL · LA CALZADA', special: true,
      levels: NS.Chase.SECTIONS.map((q) => ({ label: q.title, isNew: true, storyIndex: -1 })) } : null;
    const CROSS = NS.Motocross ? { id: 'motocross', label: 'MISIÓN ESPECIAL · PISTA DE CROSS', special: true, mode: 'cross',
      levels: NS.Motocross.TRACKS.map((q) => ({ id: q.id, label: q.title, isNew: true, storyIndex: -1 })) } : null;
    const SPECIALS = NS.LEVELS.SPECIAL_MISSIONS || {};
    const HUENTITAN = SPECIALS.huentitan || null;
    const METRO_L3 = SPECIALS.metro_l3 || null;
    const PUENTE_GRANDE = SPECIALS.puente_grande || null;
    /* V77 · ZONA CERO · SOFÍA: el otro juego de Viridiana como nivel nuevo, justo después de La Calzada
       («atrapame», la persecución). V116.4: abierta desde el inicio (CONFIG.todoAbierto); sin eso, se abre al pasar La Calzada. */
    const ZONA_CERO = { id: 'zona_cero', label: 'MISIÓN ESPECIAL · ZONA CERO · SOFÍA', special: true, mode: 'zona',
      levels: ['CENTRO HISTÓRICO','MERCADO SAN JUAN DE DIOS','CALZADA · HOSPICIO CABAÑAS','AV. JUÁREZ · ARCOS','LA MINERVA','SAN PEDRO TLAQUEPAQUE','TONALÁ · TIANGUIS ARTESANAL'].map((label)=>({ label, isNew: true, storyIndex: -1 })) };
    const zonaUnlocked = (save) => C.todoAbierto || (!!save && ((save.cleared && save.cleared.calzada > 0) || (save.chase && save.chase.wins > 0)));
    /** V116.4 · Cuáles zonas están liberadas. Con todo abierto se liberan en cualquier orden y la partida solo guarda cuántas: el detalle
        lo tiene Zona Cero. Si no está (partida importada en otro teléfono), se muestran las primeras, como antes. */
    function zonasLibres(save) {
      const n = Math.max(0, Math.min(7, (save.cleared && save.cleared.zona_cero) | 0)); let c = null;
      try { c = JSON.parse(root.localStorage.getItem('sofia-zona-cero-v16-progress')).completed; } catch (_) { /* sin guardado */ }
      const l = [0, 1, 2, 3, 4, 5, 6].map((i) => Array.isArray(c) && c[i] === true);
      return l.filter(Boolean).length >= n ? l : l.map((_, i) => i < n);
    }
    /* V61.2 · La secuencia de desafíos termina con PISTA DE CROSS → PUENTE GRANDE: SOBREVIVE.
       Los extras de exploración quedan después de esa cadena. */
    const MENU = MISSIONS.map((M, i) => ({ M, start: i, num: 'M' + (i + 1) }));
    if (CHASE) MENU.splice(2, 0, { M: CHASE, start: 'calzada', num: '★' });
    MENU.splice(CHASE ? 3 : MENU.length, 0, { M: ZONA_CERO, start: 'zona_cero', num: '★', chained: true });
    if (CROSS) MENU.push({ M: CROSS, start: 'motocross', num: '', extra: true });
    if (PUENTE_GRANDE) MENU.push({ M: PUENTE_GRANDE, start: 'puente_grande', num: '', extra: true, chained: true });
    if (HUENTITAN) MENU.push({ M: HUENTITAN, start: 'huentitan', num: '', extra: true });
    if (METRO_L3) MENU.push({ M: METRO_L3, start: 'metro_l3', num: '', extra: true });
    const STORY_STOPS = TOTAL_LEVELS + (CHASE ? CHASE.levels.length : 0);
    const STORY_WORLDS = MENU.filter((e) => !e.extra).length;   // V62: eran 6 (5 misiones + La Calzada) y el menú decía /05
    const missionArg = (v) => (v === 'calzada' || v === 'motocross' || v === 'huentitan' || v === 'metro_l3' || v === 'puente_grande' || v === 'zona_cero' ? v : Number(v));
    const CINEMATIC = [
      { tag: 'CAPÍTULO 01 · DESPUÉS DE LA POSADA', title: 'EL ÚLTIMO CAMIÓN SE FUE', text: 'Terminó tarde la posada de la escuela. Sofía llegó a la azotea justo para ver cómo la ruta 6 partía sin ella.', bg: 'assets/scenes/school_miguel_hidalgo/01_aulas_superiores.webp' },
      { tag: 'CAPÍTULO 02 · LUNA Y MORITA', title: 'HAY QUE BAJAR', text: 'Sus gatitas la acompañan por techos, patios y túneles. En el camino, seis cosas de su mochila quedaron atrás.', bg: 'assets/scenes/guadalajara_pro_v2/bg_centro_historico_pro_v2.webp' },
      // V58.8.30: Parafalls ya es parte de la historia (va después de la Luna y lleva al epílogo de Puente Grande).
      { tag: 'CAPÍTULO 03 · TU MISIÓN', title: 'LLEGA ANTES DE LA MEDIANOCHE', text: 'La historia recorre la escuela, Guadalajara, la persecución por la Calzada, el fondo del mar, la Luna y las cascadas de Parafalls, hasta Puente Grande. Cada tramo es una misión con su propio objetivo: cúmplela para seguir bajando. Los seis objetos esconden las llaves USB: son opcionales, pero con las seis se abre la escena final. Los tramos ya superados se pueden repetir desde el menú. ¡Empieza a bajar!', bg: 'assets/scenes/generated/terminal_guadalajara_amanecer_p.webp' }
    ];
    const CINEMATIC_SECONDS = 6;
    const BOSS_CINEMATIC_SECONDS = 3.6;
    const BOSS_CINEMATICS = {
      dog: {
        kind: 'dog', saveIndex: 0, stage: 'TRAMO 1 · LA ESCUELA', boss: 'JEFE FINAL · PERRO FURIOSO',
        scenes: [
          { tag: 'UN RUIDO EN LA AZOTEA', word: '¡GUAU!', title: 'EL LADRIDO DETIENE A SOFÍA', text: 'La ruta 6 acaba de irse. Un ladrido retumba sobre la azotea y alguien bloquea la escalera hacia abajo.', cue: 'LUNA Y MORITA SE PONEN EN GUARDIA.' },
          { tag: 'EL GUARDIÁN DEL TECHO', word: 'GRR…', title: 'EL PERRO FURIOSO', text: 'El estruendo de la posada lo alteró: no es malvado, solo está asustado y protege la salida. No corras directo hacia él.', cue: 'CABEZA ABAJO = SEÑAL DE CARGA.' },
          { tag: 'PLAN DE BATALLA', word: '¡SALTA!', title: 'ESQUIVA Y ESPERA SU MAREO', text: 'Cuando se prepare, salta por encima de la embestida. Al quedar mareado, usa PATADA o cae encima. Luego sigue bajando.', cue: 'AVISO → SALTO → CONTRAATAQUE' }
        ]
      },
      kid: {
        kind: 'kid', saveIndex: 1, stage: 'TRAMO 2 · CENTRO DE GUADALAJARA', boss: 'JEFE FINAL · DUEÑO DEL PERRO · 12 AÑOS',
        scenes: [
          { tag: 'HUELLAS ENTRE LAS CALLES', word: '¿EH?', title: 'EL PERRO SE ESCAPÓ', text: 'Al salir de la escuela, Sofía ve al perro cruzar la plaza. Su dueño viene corriendo detrás y cree que ella lo asustó.', cue: 'PASOS APRESURADOS · UN GRITO SE ACERCA.' },
          { tag: 'UN RIVAL MUY MOLESTO', word: '¡EH!', title: 'EL DUEÑO DEL PERRO', text: 'El niño, de 12 años, está preocupado y furioso. Se planta frente a Sofía: «¡No te metas! ¡Yo lo voy a encontrar!»', cue: 'SU POSTURA ANUNCIA UNA CARGA.' },
          { tag: 'PLAN DE BATALLA', word: '¡ESQUIVA!', title: 'DEJA QUE SE AGOTE', text: 'Espera la señal, salta para esquivarlo y contraataca cuando se maree con PATADA o un pisotón. Después, sigue buscando al perro.', cue: 'AVISO → ESQUIVA → CONTRAATAQUE' }
        ]
      },
      poseidon: {
        kind: 'poseidon', saveIndex: 2, stage: 'TRAMO 3 · EL ABISMO', boss: 'JEFE FINAL · POSEIDÓN, REY DEL MAR',
        scenes: [
          { tag: 'UN RESPLANDOR EN EL ABISMO', word: '…', title: 'EL MAR SE QUEDA EN SILENCIO', text: 'Tras bajar desde la isla y cruzar la ciudad hundida, Sofía pasa junto a la estatua de Poseidón y llega al santuario del fondo. El agua empieza a vibrar frente a la escotilla.', cue: 'LAS BURBUJAS GIRAN HACIA EL FONDO.' },
          { tag: 'EL GUARDIÁN DEL ABISMO', word: '¡GLUUM!', title: 'POSEIDÓN APARECE', text: 'Una figura enorme emerge con su tridente y cierra el paso. Poseidón custodia la salida del fondo marino y no piensa dejarla pasar sin luchar.', cue: 'TRIDENTE EN ALTO = ATAQUE IMPULSIVO.' },
          { tag: 'PLAN DE BATALLA', word: '¡ESQUIVA!', title: 'GOLPEA TRAS SU CARGA', text: 'Espera su avance, aléjate del tridente y contraataca cuando termine su embestida. Si lo mareas, aprovecha para seguir golpeando antes de buscar la escotilla.', cue: 'AVISO → ESQUIVA → CONTRAATAQUE' }
        ]
      },
      // V58.8.30 · Jefe final de la Luna (conducta del dron, arte del paquete «RECURSOS_CURADOS_V1»).
      drone: {
        kind: 'drone', saveIndex: 3, stage: 'MISIÓN 4 · LUNA HUECA', boss: 'JEFE FINAL · EMPERADOR MARCIANO',
        scenes: [
          { tag: 'LA BASE TOMADA', word: '¡ZZZT!', title: 'EL MÓDULO DE REGRESO', text: 'Al fondo de la Luna hueca brilla el módulo que lleva de vuelta a la Tierra. Algo flota frente a él y cierra el paso.', cue: 'UN ZUMBIDO MORADO LLENA LA CAVERNA.' },
          { tag: 'EL QUE TOMÓ LA BASE', word: '¡JA, JA!', title: 'EL EMPERADOR MARCIANO', text: 'Con su capa y su bastón de cristal, el Emperador custodia el módulo. Antes de cada disparo, su bastón carga una orbe morada.', cue: 'BASTÓN BRILLANDO = ORBE EN CAMINO.' },
          { tag: 'PLAN DE BATALLA', word: '¡ESQUIVA!', title: 'MUÉVETE CUANDO BRILLE', text: 'Cuando cargue, sal de la línea del disparo. Con media vida lanza tres orbes en abanico: busca el hueco. Pégale con PATADA, un pisotón o DASH.', cue: 'CARGA → ESQUIVA → CONTRAATAQUE' }
        ]
      },
      // V63.7 · Jefe final de Parafalls: el niño que más tiempo se quedó jugando entre las cascadas.
      guardian_rey: {
        kind: 'guardian_rey', saveIndex: 4, stage: 'MISIÓN 5 · CASCADAS DEL CIELO', boss: 'JEFE FINAL · EL GRAN GUARDIÁN DE LA CASCADA',
        scenes: [
          { tag: 'LA REPISA CIRCULAR', word: '¡SPLASH!', title: 'EL PORTAL ESTÁ CERRADO', text: 'Al fondo de las cascadas brilla el portal rumbo a Puente Grande. Una figura con corona de bloques de agua salta desde lo alto y cae frente a él.', cue: 'EL AGUA DEJA DE CAER POR UN SEGUNDO.' },
          { tag: 'EL QUE NUNCA SE FUE', word: '¡NO PASAS!', title: 'EL GRAN GUARDIÁN', text: 'Es el niño que más tiempo se quedó jugando aquí: ya olvidó su casa y cuida el portal para que nadie se vaya. Si lo vences, recordará quién es.', cue: 'PUÑO EN ALTO = EMBESTIDA.' },
          { tag: 'PLAN DE BATALLA', word: '¡SALTA!', title: 'ESQUIVA Y CONTRAATACA', text: 'Salta su embestida y esquiva los bloques de agua. Con media vida golpea la repisa y manda dos olas: sáltalas. Cuando se maree, usa el Puñetazo Blox (PATADA dos veces) o cae encima.', cue: 'AVISO → SALTO → PUÑETAZO BLOX' }
        ]
      }
    };
    let toastT = 0, toastPri = -1, bannerT = 0, bubbleT = 0, cardT = 0, introIndex = 0, introThen = null;
    let cinematicIndex = 0, cinematicThen = null, cinematicT = 0, bossCineData = null, bossCineThen = null, bossCineIndex = 0, bossCineT = 0, activePanel = null;
    const hudCache = {};
    // V58.8.38: la tarjeta, la portada y el HUD usan el mismo nombre de cada mundo; cada texto dice el objetivo y el jefe.
    const worldNames = {zona_cero:'ZONA CERO · SOFÍA',puente_grande:'PUENTE GRANDE: SOBREVIVE',escuela:'LA ESCUELA',guadalajara:'GUADALAJARA',calzada:'LA CALZADA',motocross:'PISTA DE CROSS',huentitan:'BARRANCA DE HUENTITÁN',metro_l3:'METRO LÍNEA 3',submarino:'EL SUBMARINO',espacial:'EL ESPACIO',parafalls:'CASCADAS DEL CIELO'};
    const worldDescriptions = {zona_cero:'Guadalajara cayó ante los infectados. Libera sus siete zonas, del Centro a Tonalá: cada una tiene su jefe, su reto y sus secretos.',puente_grande:'DESENLACE: la Toxifamilia espera frente a los muros. Sobrevive 15 minutos de hordas, recoge monedas, levanta armas y abre la puerta de Puente Grande.',escuela:'La campana sonó. Baja por la escuela y alcanza la Ruta 6.',guadalajara:'Del centro, baja por la Barranca y cruza la Plaza de las Jacarandas para alcanzar la Ruta 6.',calzada:'Sofía arranca la moto de su mamá en el Parque Agua Azul, vence al Maestro y a la Señora de la Cuchara y derriba el tráiler blindado.',motocross:'Terracería de Jalisco con montañas de tierra para rampear, hacer backflips, frontflips y combos de trucos con Sofía.',huentitan:'Desciende por la Barranca de Huentitán: visita miradores, recoge pitayas silvestres, activa tótems de eco, usa corrientes térmicas y vence al guardián del cañón.',metro_l3:'Corre por la estación subterránea de la Línea 3: cruza torniquetes Mi Movilidad, cambia señales ferroviarias, esquiva el tren L3 en los refugios y llega a tiempo.',submarino:'Baja por la isla, bucea por la ciudad hundida y desciende al abismo de Poseidón.',espacial:'Cruza la Luna hueca y vence al Emperador Marciano para volver a la Tierra.',parafalls:'Parafalls Obby: abre tu paracaídas, enciende balizas Blox, cruza aros del cielo, salta resortes, rompe cajas y arma puentes hasta el portal.'};
    // V116.3: la descripción completa de Zona Cero ocupaba doce renglones en el menú; ahora sale al dejar el ratón encima.
    const worldDetails = {zona_cero:'Guadalajara cayó ante los infectados y Sofía la defiende zona por zona: Centro, Mercado, Calzada, Arcos, Minerva, Tlaquepaque y Tonalá, cada una con su jefe al final y su interactivo (campana, tanque de gas, tren ligero, neón, fuente, cántaros y brasas), 21 secretos tapatíos, un reto por zona, medallas de bronce, plata y oro y el barrio vivo en cada zona (palomas en la plaza, vapor de birria, semáforo del tren, ondas en charcos, chorros de la fuente, papel picado y humo de hornos) los backgrounds nuevos de cada zona, el suelo y las esquinas con identidad de cada barrio, sombras según la hora, infectados y pickups del barrio, cada jefe con sus frames propios, los vehículos de cada barrio, el piso continuo que ya no se levanta y la arena de entrada de cada jefe con el color y el motivo de su barrio, más Supervivencia, Contrarreloj y Solo a golpes. Libera cada zona y gana cristales para tu banco.'};
    const worldTracks = {puente_grande:'♪ PUENTE GRANDE · SOBREVIVE',escuela:'♪ TEMA PRINCIPAL · LA ESCUELA',guadalajara:'♪ TEMA PRINCIPAL · GUADALAJARA',calzada:'♪ LA CALZADA · PERSECUCIÓN NOCTURNA',motocross:'♪ PISTA DE CROSS · FREESTYLE ROCK',huentitan:'♪ BARRANCA DE HUENTITÁN · AVENTURA',metro_l3:'♪ METRO LÍNEA 3 · EXPRÉS NOCTURNO',zona_cero:'♪ ZONA CERO · GUADALAJARA INFECTADA',submarino:'♪ CHINOS DE SEDA · MAR',espacial:'♪ LUNA HUECA · SYNTHWAVE',parafalls:'♪ CASCADAS DEL CIELO · OBBY POP'};

    function show(id) {
      activePanel = id || null;
      for (const p of panels) {
        const el = $(p); if (!el) continue;
        // V58.8.43: un panel que se abre empieza arriba (antes conservaba el desplazamiento de la vez anterior y, p. ej.,
        // el resultado nuevo aparecía a la mitad de su texto).
        if (p === id && el.hidden) el.scrollTop = 0;
        el.hidden = p !== id;
      }
      if (id) clearOverlays(); // ningún aviso del juego queda encima o detrás de un panel
      document.body.classList.toggle('bossCineOn', id === 'bossCinematic');
      document.body.classList.toggle('panelOn', !!id); // V58.8.43: oscurece el juego detrás de menús y resultados
      document.body.dataset.panel = id || '';
      setPlaying(!id);
      if (id && keyMode) focusPrimary(id);
      else if (!id && document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur();
    }
    /* V58.8.43 · Teclado: ENTER activa el botón principal del panel abierto (jugar, continuar, reintentar, siguiente
       escena…). Si se está jugando con teclado, ese botón además recibe el foco al abrir el panel (se ve el anillo y TAB
       sigue de ahí); con toques o ratón no se enfoca nada, así no aparece un anillo en el teléfono. Espacio y las
       flechas siguen siendo del juego (input.js los toma): saltar justo cuando aparece un resultado no pulsa nada. */
    const PRIMARY = { menu: 'start', pausePanel: 'resumeBtn', optionsPanel: 'optBack', guide: 'guidePlay', shopPanel: 'shopBack',
      cinematic: 'cineNext', bossCinematic: 'bossCineNext', intro: 'introNext', title: 'titleStart', progressPanel: 'progressBack',
      cineCard: 'cineCardNext' };
    let keyMode = false;
    const usable = (el) => !!el && !el.hidden && !el.disabled;
    function primaryOf(id) {
      if (id === 'result') return [$('rollCredits'), $('nextSchoolMission'), $('postCredits'), $('retry')].find(usable);
      if (id === 'credits') return [$('creditsNext'), $('creditsBack')].find(usable);
      return $(PRIMARY[id]);
    }
    function focusPrimary(id) {
      const b = primaryOf(id);
      if (usable(b) && b.focus) { try { b.focus({ preventScroll: true }); } catch (_) { /* navegadores viejos */ } }
    }
    /* V59.1.0 · Mando en los paneles: la cruceta mueve el foco al botón más cercano en esa dirección (no en el orden del
       código: en el menú los mundos van en cuadrícula), A acepta (el botón enfocado o el principal) y B regresa (cerrar
       opciones, guía o tienda; reanudar la pausa; saltar una cinemática). En los resultados, B no hace nada: salir al
       menú por accidente borraría el resumen. */
    const BACK = { optionsPanel: 'optBack', guide: 'guideBack', shopPanel: 'shopBack', pausePanel: 'resumeBtn', cinematic: 'cineSkip', bossCinematic: 'bossCineSkip', intro: 'introSkip',
      progressPanel: 'progressBack', credits: 'creditsBack', cineCard: 'cineCardExit' };
    /** V64.1 · Botón ATRÁS de la app Android: lo mismo que B en el panel abierto (cerrar, reanudar la pausa o saltar la
        cinemática). Devuelve false si el panel no tiene a dónde regresar (título, menú principal, resultados). */
    function goBack() {
      const id = activePanel && BACK[activePanel];
      const b = id ? $(id) : null;
      if (!usable(b) || b.closest('[hidden]')) return false;
      b.click();
      return true;
    }
    function padNav(action) {
      if (!activePanel) return false;
      keyMode = true;
      if (document.body && document.body.classList) document.body.classList.add('keyFocus');
      const panel = $(activePanel);
      if (!panel || !panel.querySelectorAll) return false;
      const shown = (b) => usable(b) && !b.closest('[hidden]') && b.getClientRects().length > 0;
      const items = [...panel.querySelectorAll('button')].filter(shown);
      const cur = items.includes(document.activeElement) ? document.activeElement : null;
      if (action === 'accept') { const b = cur || primaryOf(activePanel); if (usable(b)) b.click(); return true; }
      if (action === 'back') { const b = $(BACK[activePanel]); if (b && shown(b)) b.click(); return true; }
      const dir = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[action];
      if (!dir) return false;
      if (!cur) {
        const p = primaryOf(activePanel);
        const first = items.includes(p) ? p : items[0];
        if (first) {
          first.focus();
          if (first.scrollIntoView) try { first.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (_) {}
          if (cb.nav) cb.nav();
        }
        return true;
      }
      // Desde los bordes (como la navegación de una tele): hacia la derecha solo cuenta lo que empieza donde termina el
      // botón actual; la desviación es la separación entre sus franjas (0 si se enciman). Gana el más cercano y alineado.
      const r0 = cur.getBoundingClientRect();
      const gap = (a1, a2, b1, b2) => Math.max(0, Math.max(a1, b1) - Math.min(a2, b2));
      let best = null, bestScore = Infinity;
      for (const b of items) {
        if (b === cur) continue;
        const r = b.getBoundingClientRect();
        const along = dir[0] > 0 ? r.left - r0.right : dir[0] < 0 ? r0.left - r.right : dir[1] > 0 ? r.top - r0.bottom : r0.top - r.bottom;
        if (along < -2) continue;                                    // no está del todo hacia ese lado
        const across = dir[0] ? gap(r.top, r.bottom, r0.top, r0.bottom) : gap(r.left, r.right, r0.left, r0.right);
        const score = Math.max(0, along) + 2.2 * across;
        if (score < bestScore) { bestScore = score; best = b; }
      }
      if (best) {
        best.focus();
        if (best.scrollIntoView) try { best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (_) {}
        if (cb.nav) cb.nav();
      }
      return true;
    }
    /** El jugador tomó el mando: los paneles que se abran enfocan su botón principal (A lo acepta). */
    function usingPad() { keyMode = true; if (document.body && document.body.classList) document.body.classList.add('keyFocus'); }
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('pointerdown', () => {
        keyMode = false;
        if (document.body && document.body.classList) document.body.classList.remove('keyFocus');
      }, true);
      window.addEventListener('keydown', (e) => {
        keyMode = true;
        if (document.body && document.body.classList) document.body.classList.add('keyFocus');
        // V60: en el título también ESPACIO empieza (es lo primero que se aprieta en un juego).
        if (activePanel === 'title' && (e.key === ' ' || e.code === 'Space') && !e.repeat) {
          const t = $('titleStart'); if (usable(t)) { e.preventDefault(); t.click(); }
          return;
        }
        // V60 · ESC regresa como B en el mando: cierra opciones, guía, mejoras, logros y créditos, y salta las cinemáticas.
        // La pausa sigue en input.js (ESC reanuda); en los resultados no hace nada; el prólogo maneja su propio ESC.
        if (e.key === 'Escape' && activePanel && activePanel !== 'pausePanel' && BACK[activePanel]) {
          if (e.repeat || (NS.ToxiPlayer && NS.ToxiPlayer.active)) return;
          const b = $(BACK[activePanel]);
          if (usable(b) && !b.closest('[hidden]')) { e.preventDefault(); e.stopPropagation(); b.click(); }
          return;
        }
        // V66 · Navegación completa con flechas y WASD dentro de menús y paneles abiertos en PC.
        if (activePanel && activePanel !== 'credits' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
          if (!(NS.ToxiPlayer && NS.ToxiPlayer.active) && !(document.body && document.body.classList && document.body.classList.contains('surviveOn'))) {
            const tag = e.target && e.target.tagName;
            if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
              const navMap = {
                ArrowUp: 'up', KeyW: 'up', w: 'up', W: 'up',
                ArrowDown: 'down', KeyS: 'down', s: 'down', S: 'down',
                ArrowLeft: 'left', KeyA: 'left', a: 'left', A: 'left',
                ArrowRight: 'right', KeyD: 'right', d: 'right', D: 'right'
              };
              const act = navMap[e.key] || navMap[e.code];
              if (act && padNav(act)) { e.preventDefault(); return; }
            }
          }
        }
        if (e.key !== 'Enter' || e.repeat || !activePanel) return;
        if (NS.ToxiPlayer && NS.ToxiPlayer.active) return; // el prólogo o el epílogo van encima: ENTER es suyo (siguiente línea)
        const panel = $(activePanel), a = document.activeElement;
        if (panel && a && a !== document.body && panel.contains(a)) return; // ENTER sobre un botón enfocado: lo activa el navegador
        const b = primaryOf(activePanel);
        if (usable(b)) { e.preventDefault(); b.click(); }
      }, true);
    }
    const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
    // El banner de tramo y la tarjeta de objeto comparten la franja superior: se muestran de uno en uno.
    // V66 · La cola ya no descarta en silencio al llegar a 3: admite 8 tarjetas normales y las marcadas
    // «keep» (logros) entran siempre, aunque la cola esté llena. Un logro nunca se pierde.
    const queue = [];
    const busy = () => bannerT > 0 || cardT > 0 || bossCardT > 0;   // V67: nada se apila sobre la tarjeta de jefe
    function enqueue(fn, keep) {
      if (!busy()) { fn(); return; }
      if (keep || queue.length < 8) queue.push({ fn, keep: !!keep });
    }
    function setPlaying(on) { document.body.classList.toggle('playing', !!on); }

    /* ---------- Mensajes ---------- */
    // V65 · Cola de avisos: antes, un aviso de menor prioridad se descartaba en silencio y uno igual o mayor
    // borraba el anterior a media lectura. Ahora esperan su turno (máx. 3, por prioridad); solo los urgentes
    // (prioridad ≥ 4: jefes y errores) interrumpen, y el interrumpido vuelve a la cola si era importante.
    const toastQueue = [];
    function showToast(text, priority, dur) {
      const el = $('toast'); el.textContent = text; el.style.opacity = '1';
      toastT = dur; toastPri = priority; toastText = text;
      // V83: al mostrarse (también el urgente de prioridad alta) se coloca en su zona
      // segura bajo el banner/tarjeta vigente, no donde quedó el aviso anterior.
      placeToast();
      if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(placeToast);
      setTimeout(placeToast, 380);   // V87: recoloca al asentarse la animación del banner
    }
    let toastText = '';
    function queueToast(text, priority, dur) {
      if (text === toastText || toastQueue.some((q) => q.text === text)) return;
      toastQueue.push({ text, priority, dur });
      toastQueue.sort((a, b) => b.priority - a.priority);
      if (toastQueue.length > 3) toastQueue.length = 3;
    }
    function toast(text, priority = 1, dur = 2.4) {
      // V107: sin pill slim ni ningun aviso emergente sobre el gameplay (Viridiana: «Quita tambien
      // la pill slim de arriba»). La informacion vive en HUD permanente, selector, pausa y fin de
      // tramo; en menus/pausa el aviso sigue saliendo (exportar/importar, errores criticos ya
      // pausados, candado de Zona Cero).
      if (document.body.classList.contains('playing')) return;
      // V67: durante la tarjeta de jefe (y en Cross mientras corre la tarjeta de tramo) el aviso espera su turno;
      // solo lo crítico (prioridad ≥ 4) interrumpe. Sin perder información: sale de la cola al terminar.
      if (priority < 4 && (bossCardT > 0 || (bannerT > 0 && document.body.classList.contains('crossMode')))) { queueToast(text, priority, dur); return; }
      if (toastT > 0 && priority < 4) { queueToast(text, priority, dur); return; }
      if (toastT > 0 && toastPri >= 2 && toastText && toastText !== text) queueToast(toastText, toastPri, Math.max(1.2, toastT));
      showToast(text, priority, dur);
    }
    function chapter(index, ch, total, isNew) { /* V105: sin banner de tramo sobre el juego (Viridiana: quitar notificaciones que tapan). Mundo/tramo/objetivo ya viven en el HUD y la descripcion en el selector. */ }
    function chapterNow(index, ch, total, isNew) {
      $('bannerTag').textContent = 'TRAMO ' + (index + 1) + ' / ' + total + (isNew ? ' · ¡NIVEL NUEVO!' : '');
      $('bannerTitle').textContent = ch.title;
      $('bannerLine').textContent = ch.line;
      $('bannerDriver').textContent = ch.driver;
      const el = $('banner'); el.hidden = false; el.classList.remove('out');
      // V83: banner slim y más breve donde más tapa (Cross y plataformas); la Calzada
      // conserva un poco más de lectura porque su tarjeta trae arte y driver.
      const cls = document.body && document.body.classList;
      bannerT = cls && cls.contains('crossMode') ? 2.6 : cls && cls.contains('chaseMode') ? 3.2 : 3.0;
      document.body.classList.add('bannerOn');
      // V63.4: ilustración opcional del tramo de fondo (con velo oscuro para que el texto se lea igual).
      el.classList.toggle('art', !!ch.art);
      el.style.backgroundImage = ch.art ? 'linear-gradient(180deg,#050d164d 0%,#050d168c 45%,#071827cc 100%), url("' + ch.art + '")' : '';
      placeToast();
      // V66: el banner entra con animación (routeIn, 0,3 s) y su borde real se mueve unos px; al
      // terminar se recoloca el aviso justo bajo ese borde (en Cross el banner va bajo la caja de
      // desafío y el aviso tiene que seguirlo, no quedarse en la altura anterior).
      if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(placeToast);
      setTimeout(placeToast, 340);
    }
    /* V58.8.35: con la tarjeta del capítulo a la vista, el aviso va justo debajo de su borde real. Antes bajaba a una
       altura fija y, si el título ocupaba dos líneas (p. ej. «CASCADAS DEL CIELO · TRAMO MEDIO»), la tarjeta lo tapaba. */
    function placeToast() {
      const t = $('toast');
      if (!t || !t.style) return;
      // V83: la zona segura del aviso es bajo el borde real de lo que esté arriba
      // (banner de entrada o tarjeta de objeto/logro; la cola los muestra de uno en
      // uno). Sin ninguno manda la franja CSS bajo el HUD/desafío, así al girar el
      // teléfono el aviso nunca queda encimado con el banner ni sobre los controles.
      let bottom = 0;
      for (const id of ['banner', 'card']) {
        const el = $(id);
        if (!el || el.hidden || !el.getBoundingClientRect) continue;
        const r = el.getBoundingClientRect();
        if (r.height > 0) bottom = Math.max(bottom, r.bottom);
        // V87: el banner entra animado (su rect crece unos px al asentarse): se reserva
        // también su borde final (top 27 % + mitad de su alto) para que el aviso no lo roce.
        if (id === 'banner' && el.offsetHeight > 0) bottom = Math.max(bottom, el.offsetTop + el.offsetHeight / 2);
      }
      if (!bottom) { t.style.removeProperty('top'); t.style.removeProperty('bottom'); return; }
      // V71: top y bottom a la vez estiraban el aviso (rectángulo negro en Calzada).
      t.style.bottom = 'auto'; t.style.top = Math.round(bottom + 14) + 'px';   // V87: margen tras la animación del banner (se rozaban 4 px)
    }
    // V83: recolocar al girar/redimensionar aunque el evento llegue tarde o el
    // viewport visual cambie sin resize (barra del navegador, rotación en Android).
    function schedulePlaceToast() {
      placeToast();
      if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(placeToast);
      setTimeout(placeToast, 120); setTimeout(placeToast, 350);
    }
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('resize', schedulePlaceToast);
      window.addEventListener('orientationchange', schedulePlaceToast);
      if (window.visualViewport && window.visualViewport.addEventListener)
        window.visualViewport.addEventListener('resize', schedulePlaceToast);
    }
    /* V63.4: el letrero espera a que se retire la tarjeta del tramo. Al empezar un tramo se juntaban tarjeta, aviso y
       letrero (tres textos a la vez) y en un teléfono horizontal tapaban casi toda la zona de juego. */
    let pendingSign = null;
    function sign(text) { toast(text, 2, 2.6); }
    function signNow(text) { const el = $('bubble'); $('bubbleText').textContent = text; el.hidden = false; el.classList.remove('out'); bubbleT = 4.2; }
    function itemCard(item, first, count, total) { toast('OBJETO ' + count + '/' + total + ' · ' + item.name, 3, 2.2); }
    function itemCardNow(item, first, count, total) {
      const card = $('card'); if (card.classList) card.classList.remove('ach');
      $('cardTag').textContent = 'OBJETO RECUPERADO · ' + count + ' / ' + total + (first ? ' · ¡NUEVO!' : '');
      $('cardTitle').textContent = item.name;
      $('cardText').textContent = item.text;
      const el = $('card'); el.hidden = false; el.classList.remove('out'); cardT = 3.4;
      placeToast();   // V83: el aviso baja bajo la tarjeta, no se encima con ella
    }
    /** V60 · Logro desbloqueado durante la partida: tarjeta dorada en la misma cola (nunca se encima con otra).
        V66 · Nunca se descarta: entra aunque la cola esté llena y, si ya esperan 3 tarjetas de logro,
        se fusiona con la última (una sola tarjeta con todos los nombres) en vez de alargar la espera. */
    function achievement(a) { if (a) toast('LOGRO · ' + a.icon + ' ' + a.name, 3, 2.4); }
    function achievementNow(list) {
      const many = list.length > 1;
      $('cardTag').textContent = many ? '🏆 ' + list.length + ' LOGROS DESBLOQUEADOS' : '🏆 LOGRO DESBLOQUEADO';
      $('cardTitle').textContent = list.map((a) => a.icon + ' ' + a.name).join(' · ');
      $('cardText').textContent = many ? list.map((a) => a.text).join(' ') : list[0].text;
      const el = $('card'); if (el.classList) el.classList.add('ach');
      el.hidden = false; if (el.classList) el.classList.remove('out'); cardT = 3.6;
      placeToast();   // V83: idem con la tarjeta de logros
    }
    function hurtFlash() { const el = $('flash'); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); }

    function tick(dt) {
      tickBossFx(dt);
      if (activePanel === 'cinematic') {
        cinematicT -= dt;
        const bar = $('cineProgressBar');
        if (bar) bar.style.width = (Math.max(0, 1 - cinematicT / CINEMATIC_SECONDS) * 100) + '%';
        if (cinematicT <= 0) cinematicNext();
      }
      if (activePanel === 'bossCinematic' && bossCineData) {
        bossCineT -= dt;
        const bar = $('bossCineProgressBar');
        if (bar) bar.style.width = (Math.max(0, 1 - bossCineT / BOSS_CINEMATIC_SECONDS) * 100) + '%';
        if (bossCineT <= 0) bossCinematicNext();
      }
      if (activePanel === 'credits') tickCredits(dt);
      if (activePanel === 'cineCard' && cineCard) {
        cineCard.t += dt;
        const f = $('cineCardBarFill'); if (f) f.style.width = Math.min(100, 100 * cineCard.t / CINE_CARD_SECONDS) + '%';
        if (cineCard.t >= CINE_CARD_SECONDS) cineCardGo();
      }
      if (toastT > 0) { toastT -= dt; if (toastT <= 0 && bossCardT <= 0) {
        const next = toastQueue.shift();
        if (next) showToast(next.text, next.priority, next.dur);
        else { $('toast').style.opacity = '0'; toastPri = -1; toastText = ''; }
      } }
      if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0.35) $('banner').classList.add('out'); if (bannerT <= 0) { $('banner').hidden = true; document.body.classList.remove('bannerOn'); placeToast(); } }
      if (bubbleT > 0) { bubbleT -= dt; if (bubbleT <= 0.3) $('bubble').classList.add('out'); if (bubbleT <= 0) $('bubble').hidden = true; }
      if (cardT > 0) { cardT -= dt; if (cardT <= 0.3) $('card').classList.add('out'); if (cardT <= 0) { $('card').hidden = true; placeToast(); } }
      if (toastT <= 0 && bossCardT <= 0 && toastQueue.length) { const next = toastQueue.shift(); showToast(next.text, next.priority, next.dur); }
      if (queue.length && !busy()) queue.shift().fn();
      if (pendingSign && bannerT <= 0 && bossCardT <= 0) { const t = pendingSign; pendingSign = null; signNow(t); }
    }
    /** V116.5 · Al salir de un nivel se quita todo lo que solo ese nivel pone. La Calzada, el Cross, Puente Grande y Zona Cero no usan hud():
        la caja de TABLONES, la barra del jefe y el medidor de Poseidón se quedaban encima de ellos. */
    function sueltaNivel() {
      for (const id of ['builderHud', 'bossBar', 'poseidonMeter', 'hudBuffs']) { const el = $(id); if (el) el.hidden = true; }
      barFoe = null; barHp = -1; barDeadAt = 0;
      document.body.classList.remove('bossBarOn', 'poseidonFight', 'comboOn', 'comboUrgent', 'lowHp', 'catsReady');
      document.body.dataset.builder = 'false';
      const abajo = ctlOf('.ctl.down'); if (abajo) abajo.classList.remove('buildReady');
      hudCache._prevScore = hudCache._prevGems = null;
    }
    function clearOverlays() {
      toastT = 0; bannerT = 0; bubbleT = 0; cardT = 0; toastPri = -1; toastText = ''; toastQueue.length = 0; queue.length = 0; pendingSign = null;
      bossCardT = 0; bossDownT = 0; if ($('bossCard')) $('bossCard').hidden = true; if ($('bossDown')) $('bossDown').hidden = true;
      $('toast').style.opacity = '0'; $('banner').hidden = true; document.body.classList.remove('bannerOn'); $('bubble').hidden = true; $('card').hidden = true;
      placeToast();
    }

    /* ---------- V64 · Presentación de jefes (barra en pantalla, tarjeta de entrada y sello de derrota) ----------
       Mismos colores que el brillo de cada jefe en render.js (BOSS_GLOW). El título se elige por arte (skin) o por tipo. */
    const BOSS_ACCENT = { dog: '#ff984f', kid: '#ff6868', chile: '#ff593f', bat: '#b48cff', pigeon: '#63d9ed', bravo: '#ff625b', rat: '#d9ff65',
      shark: '#6cefff', drone: '#b69bff', pulpo: '#d58bff', poseidon: '#7ff0ff', maestro: '#ffd34a', pulpo_abismo: '#ff7ad9', marciano: '#b6ff5a',
      guardian_rey: '#7fe6ff' };
    const BOSS_EPITHET = { dog: 'EL TERROR DE LA AZOTEA', kid: 'EL RIVAL DEL BARRIO', chile: 'PICOSO Y SIN PIEDAD', bat: 'SEÑOR DE LA OSCURIDAD',
      pigeon: 'REINA DE LOS TECHOS', bravo: 'COLMILLOS DE ACERO', rat: 'REY DE LAS ALCANTARILLAS', maestro: 'EL TERROR DEL RECREO',
      poseidon: 'SEÑOR DE LOS SIETE MARES', pulpo_abismo: 'LO QUE DUERME EN EL ABISMO', marciano: 'COMANDANTE DE LA FLOTA',
      emperador_marciano: 'TIRANO DE LA LUNA HUECA', drone: 'VIGÍA DE LA ESTACIÓN', guardian_rey: 'EL NIÑO QUE NUNCA SE FUE' };
    function bossInfo(G, f) {
      const W = G.world, last = W && W.scenes ? W.scenes.length - 1 : 0, sc = W && W.scenes ? W.scenes[f.scene] : null;
      const kicker = f.secret ? 'JEFE SECRETO' : (sc && sc.def && sc.def.final) || f.scene === last ? 'JEFE FINAL' : 'JEFE';
      return { kicker, name: f.bossName || 'JEFE', epi: BOSS_EPITHET[f.skin] || BOSS_EPITHET[f.kind] || '', color: BOSS_ACCENT[f.kind] || '#ffd35a' };
    }
    let barFoe = null, barHp = -1, barDeadAt = 0, bossCardT = 0, bossDownT = 0;
    /** Barra del jefe más cercano ya presentado (bossIntroStart) que esté a la vista. Marca f.hudBar para que render.js
        no dibuje además la barrita sobre su cabeza. Al vencerlo se vacía y se retira. Poseidón conserva su medidor. */
    function updateBossBar(G, poseidonOn) {
      const el = $('bossBar'), W = G.world, P = G.P;
      if (!el || !W) return;
      let f = null, best = Infinity;
      for (const q of W.foes) {
        if (!q.isBoss) continue;
        q.hudBar = !!poseidonOn && q.kind === 'poseidon';   // V116.3: con su medidor arriba, sin otra barrita en la cabeza
        if (poseidonOn || G.state !== 'playing' || G.room || q.dead || q.region !== G.region || q.bossIntroStart == null) continue;
        const dx = Math.abs(q.x - P.x), dy = Math.abs(q.y - P.y);
        if (dx > G.view.w * 0.9 || dy > G.view.h * 0.8) continue;
        if (dx + dy < best) { best = dx + dy; f = q; }
      }
      const now = (root.performance || Date).now();
      if (!f && barFoe && barFoe.dead && !poseidonOn) {
        if (!barDeadAt) barDeadAt = now;
        if (now - barDeadAt < 1600) f = barFoe;
      }
      document.body.classList.toggle('bossBarOn', !!f && !f.dead);
      if (!f) { if (!el.hidden) el.hidden = true; barFoe = null; barDeadAt = 0; return; }
      f.hudBar = true;
      if (f !== barFoe || el.hidden) {
        const b = bossInfo(G, f), max = Math.max(1, f.maxHp | 0);
        barFoe = f; barHp = f.hp; barDeadAt = f.dead ? barDeadAt : 0;
        el.className = ''; el.hidden = true; void el.offsetWidth; el.hidden = false;
        el.style.setProperty('--bc', b.color);
        $('bossBarKick').textContent = b.kicker; $('bossBarName').textContent = b.name; $('bossBarEpi').textContent = b.epi;
        $('bossBarTrack').style.setProperty('--seg', (100 / max) + '%');
        $('bossBarMid').style.left = (100 * Math.floor(max / 2) / max) + '%';
        const w = (100 * Math.max(0, f.hp) / max) + '%';
        $('bossBarFill').style.width = w; $('bossBarGhost').style.width = w;
      }
      const max = Math.max(1, f.maxHp | 0), hp = Math.max(0, f.dead ? 0 : f.hp), w = (100 * hp / max) + '%';
      if ($('bossBarFill').style.width !== w) { $('bossBarFill').style.width = w; $('bossBarGhost').style.width = w; }
      if (hp < barHp) { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
      barHp = hp;
      el.classList.toggle('rage', !!f.enraged && !f.dead);
      el.classList.toggle('low', hp > 0 && hp / max <= 0.25);
      el.classList.toggle('down', !!f.dead);
    }
    /** Tarjeta de entrada: franjas de cine, «— JEFE FINAL —», el nombre en grande y su título. 2,6 s, no bloquea. */
    function bossCard(G, f) { /* V105: sin tarjeta de jefe sobre la pelea; nombre en barra de jefe y aviso slim. */ return !!(f); }
    /** Sello de derrota: destello blanco y «¡VENCIDO!» con el nombre arriba y una línea opcional abajo. */
    function bossDown(G, f, sub) { /* V105: sin sello a pantalla completa; el aviso de vencido ya sale slim. */ return !!(f); }
    function tickBossFx(dt) {
      if (bossCardT > 0) {
        bossCardT -= dt;
        if (bossCardT < 0.4) $('bossCard').classList.add('out');
        if (bossCardT <= 0) $('bossCard').hidden = true;
      }
      if (bossDownT > 0) { bossDownT -= dt; if (bossDownT <= 0) $('bossDown').hidden = true; }
    }

    /* ---------- HUD ---------- */
    // V66 · hud() corre 10 veces por segundo: los nodos del HUD y de los controles táctiles son fijos
    // en el HTML, así que se buscan una vez y se reutilizan (antes, 5 querySelector por llamada).
    const elCache = {}, ctlCache = {};
    const elOf = (id) => elCache[id] || (elCache[id] = $(id));
    const ctlOf = (sel) => ctlCache[sel] || (ctlCache[sel] = document.querySelector(sel));
    // V116.4 · Dentro de hud() un mismo renglón se decide dos o tres veces (primero el nivel, luego el contrato, el jefe…):
    // se apunta el último y se escribe una sola vez. Antes cada vuelta reescribía el texto y el navegador reacomodaba la página.
    let porEscribir = null;
    function set(id, v) { if (porEscribir) { porEscribir[id] = v; return; } if (hudCache[id] !== v) { hudCache[id] = v; elOf(id).textContent = v; } }
    function escribe() { const lote = porEscribir; porEscribir = null; for (const id in lote) set(id, lote[id]); }
    const texto = (el, v) => { if (el.textContent !== v) el.textContent = v; };
    const oculta = (el, v) => { if (el.hidden !== v) el.hidden = v; };
    function setHTML(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; elOf(id).innerHTML = v; } }
    function hud(G) {
      if (!G.run) return;
      porEscribir = {};
      try { hudDelCuadro(G); } finally { if (porEscribir) escribe(); }
    }
    function hudDelCuadro(G) {
      const r = G.run, P = G.P, total = G.world.scenes.length;
      /* V76: el cuarto se nombra por su identidad (fuera «ALCANTARILLA» ×14 y «ZONA SECRETA» genérico). */
      set('hudTramo', G.room ? (G.room.label || G.room.schoolName || 'ZONA ESCONDIDA') : 'TRAMO ' + (G.tramo + 1) + '/' + total);
      const boss = G.world.foes.find((f) => f.isBoss && !f.dead && f.scene === G.tramo && f.region === 'main');
      // V58.7: en una zona secreta el objetivo es su jefe; ya vencido, la salida (al otro extremo).
      const secretBoss = G.room && G.room.secret ? G.world.foes.find((f) => f.isBoss && !f.dead && f.region === G.room.id) : null;
      const worldTheme = G.world.scenes[G.tramo] && G.world.scenes[G.tramo].theme;
      const theme = worldTheme || 'escuela';
      if (document.body.dataset.world !== theme) document.body.dataset.world = theme;
      set('hudWorld', worldNames[G.missionId] || worldNames.escuela);
      const fill = $('routeFill');
      const sc = G.world.scenes[G.tramo];
      const part = sc && sc.endY > sc.startY ? Math.max(0, Math.min(1, (P.y-sc.startY)/(sc.endY-sc.startY))) : 0;
      const progress = Math.round(100 * (G.tramo + part) / Math.max(1,total));
      if (fill && !G.room && hudCache.routeProgress !== progress) { hudCache.routeProgress=progress; fill.style.width=progress+'%'; }
      const diving = theme === 'submarino' && !!P.water;
      if (document.body.dataset.diving !== String(diving)) {
        document.body.dataset.diving = String(diving);
        const jump = ctlOf('.ctl.jump small'), down = ctlOf('.ctl.down small');
        if(jump) jump.textContent = diving ? 'SUBIR' : 'SALTAR';
        if(down) down.textContent = diving ? 'BUCEAR' : 'BAJAR';
      }
      const arena=G.world.poseidonArena, showBoss=arena&&!G.room&&P.y>=arena.entryY-90&&boss?.kind==='poseidon';
      const meter=$('poseidonMeter');document.body.classList.toggle('poseidonFight',!!showBoss);if(meter){oculta(meter,!showBoss);if(showBoss){set('poseidonStatus',boss.state==='dizzy'?'¡CONTRAATACA!':boss.state==='windup'?'¡ESQUIVA EL TRIDENTE!':boss.state==='aim'?'¡ESQUIVA LA OLA!':boss.enraged?'FASE II · FURIA DEL MAR':'POSEIDÓN · REY DEL MAR');set('poseidonHp',boss.hp+' / '+boss.maxHp);$('poseidonFill').style.width=(100*boss.hp/boss.maxHp)+'%';}}
      updateBossBar(G, !!showBoss);   // V64
      const itemRow = $('items').closest('.hudItems'); if(itemRow) oculta(itemRow, G.world.totalItems === 0 && !r.keys.size);
      const builderState = G.missionId === 'parafalls' ? r.parafallsBuild : null;
      const builderHud = $('builderHud');
      const buildSite = builderState && builderState.currentSite && !builderState.built.has(builderState.currentSite.id) ? builderState.currentSite : null;
      if (document.body.dataset.builder !== String(!!builderState)) document.body.dataset.builder = String(!!builderState);
      if (builderHud) {
        oculta(builderHud, !builderState);
        if (builderState) {
          const plan = buildSite ? buildSite.label.replace(' BLOX', '') + ' ' + buildSite.cost + ' · BAJAR' : builderState.built.size + '/3 CONSTRUIDAS';
          set('builderHud', 'TABLONES ' + builderState.parts + '/' + builderState.max + ' · ' + plan);
        }
      }
      const downBtn = ctlOf('.ctl.down');
      const downLabel = downBtn && ctlOf('.ctl.down small');
      if (downLabel) texto(downLabel, buildSite ? 'ARMAR' : diving ? 'BUCEAR' : 'BAJAR');
      if (downBtn) {
        downBtn.classList.toggle('buildReady', !!buildSite);
        const dice = buildSite ? 'Construir ' + buildSite.label + ' por ' + buildSite.cost + ' tablones' : diving ? 'Bucear' : 'Bajar o entrar';
        if (downBtn.getAttribute('aria-label') !== dice) downBtn.setAttribute('aria-label', dice);
      }
      const jumpBtn = ctlOf('.ctl.jump');
      const jumpLabel = jumpBtn && ctlOf('.ctl.jump small');
      if (jumpLabel && !document.body.classList.contains('chaseMode')) {
        texto(jumpLabel, P.parachute ? 'PLANEAR'
          : P.jetpack ? 'PROPULSOR'
          : (G.missionId === 'parafalls' && !P.ground && P.vy > 40 ? 'PARACAÍDAS'
            : (G.missionId === 'espacial' && !P.ground && P.vy > 40 ? 'JETPACK' : 'SALTAR')));
        jumpBtn.classList.toggle('largo', jumpLabel.textContent.length > 8);   // V116.3: PARACAÍDAS y PROPULSOR se salían del botón
      }
      const goalLabel = G.world.portal ? 'META: CRUZA EL PORTAL' : worldTheme === 'submarino' ? 'META: LLEGA A LA ESCOTILLA' : worldTheme === 'espacial' ? 'META: LLEGA AL MÓDULO' : 'META: LLEGA AL CAMIÓN';
      if (G.room && G.room.secret) set('objective', secretBoss ? 'JEFE SECRETO: ' + secretBoss.bossName : 'SALIDA: AL OTRO EXTREMO DE LA ZONA');
      else if(G.room&&G.room.schoolName){set('hudTramo',G.room.schoolName);const idx=G.room.schoolObjective;set('objective',idx===null||G.run.items.includes(idx)?'OBJETIVO RECUPERADO · BUSCA LA SALIDA':'RECUPERA '+(NS.STORY.ITEMS[idx]?.name||'EL OBJETO'));}
      else if (G.room) {
        /* V76: objetivo del cuarto según lo que aún guarda (llave/objeto/cristales), con su nombre. */
        set('hudTramo', G.room.label || 'ZONA ESCONDIDA');
        const falta = G.world.pickups.find((p) => p.region === G.room.id && !p.got && (p.type === 'key' || p.type === 'item'));
        set('objective', falta && falta.type === 'key' ? 'LA LLAVE DE LA REJA ESTÁ AQUÍ · SALIDA AL FONDO'
          : falta ? 'RECUPERA EL OBJETO ESCONDIDO · SALIDA AL FONDO'
          : 'CRISTALES ESCONDIDOS · SALIDA AL FONDO');
      }
      else if(theme==='submarino'){
        const marineStages = ['LA ISLA', 'LA CIUDAD HUNDIDA', 'EL ABISMO'];
        const stage = marineStages[Math.max(0, Math.min(marineStages.length - 1, G.tramo))];
        const close=boss&&Math.abs(P.y-boss.y)<G.view.h*.72;
        // V58.8.42: la isla se camina y desde la roca grande se bucea (ciudad hundida y abismo).
        const dry = !P.water;
        set('hudTramo',(G.tramo === 0 ? 'ISLA · ' : 'MAR · ')+stage);
        if (G.tramo === 0) set('objective', 'BAJA POR LA ISLA HASTA EL MAR');
        else if (G.tramo === 1) set('objective', close ? 'JEFE: '+boss.bossName : dry ? 'SALTA AL AGUA DESDE LA ROCA GRANDE' : 'BUCEA POR LA CIUDAD HUNDIDA');
        else set('objective', showBoss ? 'VENCE A POSEIDÓN · ESCOTILLA SELLADA' : close ? 'JEFE: '+boss.bossName : boss ? 'BAJA AL SANTUARIO DE POSEIDÓN' : 'LOCALIZA LA ESCOTILLA ABIERTA');
      } else if(G.world.schoolMission&&!G.room){
        const sc=G.world.scenes[G.tramo],names=['AZOTEAS Y AULAS','PATIO ESCOLAR','CONSERJERÍA'],atExit=P.y>G.world.bounds.streetY-210;
        set('hudTramo','0'+(G.tramo+1)+' · '+names[G.tramo]);
        const wall=G.world.solids.find(s=>s.kind==='barda'&&s.scene===G.tramo);
        const nearBoss=boss&&Math.abs(P.y-boss.y)<G.view.h*.43;
        const masterHint=boss?.kind==='maestro'?({windup:'¡SALTA! · EMBESTIDA',charge:'ESQUIVA LA REGLA',dizzy:'¡AHORA! · USA DASH',aim:boss.throwKind==='libro'?'ESQUIVA EL LIBRO':'ESQUIVA EL BORRADOR',shout:'¡SALTA! · ONDA EN EL SUELO'}[boss.state]||'VENCE AL MAESTRO · RUTA 6'): 'VENCE AL MAESTRO · RUTA 6';
        set('objective',atExit?(boss?masterHint:'SUBE AL CAMIÓN'):G.tramo===0&&wall&&P.x<wall.x2&&P.y<wall.y2+40?'CRUZA CON EL COLUMPIO':nearBoss?'DESAFÍO: '+boss.bossName:['BAJA POR LOS BALCONES','CRUZA EL PATIO Y LAS CANCHAS','ENCUENTRA EL PORTÓN'][G.tramo]);
      } else set('objective', boss ? 'JEFE: ' + boss.bossName : G.tramo === total - 1 ? goalLabel : 'META: SIGUE BAJANDO');
      // V58.8.24 · Contrato del tramo: mientras no se cumple, su objetivo manda en el HUD (con contador o reloj).
      const cc = r.contract, CTS = NS.Contracts;
      if (cc && CTS && !G.room && !cc.mainDone) set('objective', CTS.goalText(cc));
      else if (cc && CTS && !G.room && cc.bonus && !cc.bonusDone && !(G.world.schoolMission && P.y > G.world.bounds.streetY - 210)) set('objective', CTS.bonusText(cc));
      else if (cc && CTS && !G.room && cc.reto && !cc.retoDone && !(G.world.schoolMission && P.y > G.world.bounds.streetY - 210)) set('objective', CTS.retoText(cc));   // V70 reto ◆
      // V63.7 · En la arena del Gran Guardián el HUD lee su aviso del momento (como el del maestro en la escuela).
      if (boss && boss.kind === 'guardian_rey' && !G.room && boss.plat && Math.abs(P.y + P.h / 2 - boss.y) < 70 && P.x > boss.plat.x1 - 30 && P.x < boss.plat.x2 + 30) {
        set('objective', ({ windup: '¡SALTA! · VA A EMBESTIR', charge: '¡SALTA! · EMBESTIDA', aim: boss.enraged ? 'DOS BLOQUES DE AGUA · ESQUÍVALOS' : 'ESQUIVA EL BLOQUE DE AGUA',
          slam: '¡SALTA LAS OLAS!', dizzy: '¡AHORA! · PUÑETAZO BLOX O PISOTÓN', recoil: 'SE PREPARA OTRA VEZ' })[boss.state] ||
          (boss.enraged ? 'FASE II · CUIDADO CON LAS OLAS' : 'VENCE AL GRAN GUARDIÁN · ' + boss.hp + '/' + boss.maxHp));
      }
      escribe();
      const urgent = !!(cc && !cc.mainDone && cc.main.type === 'contrarreloj' && cc.main.t - cc.t < 10);
      if ($('objective').classList) $('objective').classList.toggle('urgent', urgent);
      const bump = (id) => { const el = $(id); if (el && el.classList) { el.classList.remove('hudBump'); void el.offsetWidth; el.classList.add('hudBump'); } };
      { const tr = elOf('hudTramo'), largo = tr.textContent.length > 18; if (tr.classList && hudCache._tramoLargo !== largo) { hudCache._tramoLargo = largo; tr.classList.toggle('largo', largo); } }
      set('hudTime', fmtTime(r.t));
      if (hudCache._prevScore != null && r.score > hudCache._prevScore) bump('score');
      hudCache._prevScore = r.score;
      set('score', String(r.score));
      set('combo', r.combo >= 2 ? '  ×' + G.mult() + ' COMBO ' + r.combo : '');
      document.body.classList.toggle('comboOn', r.combo >= 2);
      document.body.classList.toggle('comboUrgent', r.combo >= 2 && (r.comboT || 0) > 0 && r.comboT < 1.15);
      document.body.classList.toggle('lowHp', r.lives === 1 && !P.dead);
      if (hudCache._prevGems != null && r.gems > hudCache._prevGems) bump('gems');
      hudCache._prevGems = r.gems;
      set('gems', String(r.gems));
      let life = '';
      for (let i = 0; i < r.maxLives; i++) life += (i < r.lives ? '♥' : '♡') + (i < r.maxLives - 1 ? ' ' : '');
      set('life', life);
      const buffsEl = $('hudBuffs');
      if (buffsEl) {
        const buffs = [];
        if (P.shield) buffs.push('<span class="hudBuff shield">◈ ESCUDO</span>');
        if (P.magnetT > 0) buffs.push('<span class="hudBuff magnet">✦ IMÁN ' + Math.ceil(P.magnetT) + 's</span>');
        if (P.supernova) buffs.push('<span class="hudBuff fever">★ SUPERNOVA</span>');
        else if (P.hyperBlox) buffs.push('<span class="hudBuff fever">★ HYPER BLOX</span>');
        else if (P.recreo) buffs.push('<span class="hudBuff fever">★ RECREO</span>');
        else if (P.fiestaTapatia) buffs.push('<span class="hudBuff fever">★ FIESTA</span>');
        else if (P.mareaPoseidon) buffs.push('<span class="hudBuff fever">★ MAREA</span>');
        oculta(buffsEl, !buffs.length);
        setHTML('hudBuffs', buffs.join(''));
      }
      set('items', r.items.length + '/' + G.world.totalItems);
      setHTML('keyBadge', r.keys.size ? '<span class="key">LLAVE</span>' : '');
      // V58 · Recarga de la orden a las gatitas (texto en el HUD y anillo en el botón).
      const cmd = G.companions ? G.companions.cmdCD || 0 : 0, max = (G.companions && G.companions.cmdMax) || 1;
      set('catsHud', cmd > 0 ? 'GATAS EN ' + Math.ceil(cmd) + ' s' : 'GATAS LISTAS');
      document.body.classList.toggle('catsReady', cmd <= 0);
      const btn = ctlOf('.ctl.cats');
      if (btn) { const k = (Math.round((cmd / max) * 20) / 20).toFixed(2); if (btn.dataset.cd !== k) { btn.dataset.cd = k; btn.style.setProperty('--cd', k); btn.classList.toggle('ready', cmd <= 0); } }
      const dcd = P.dashCD || 0, dBtn = document.querySelector('.ctl.dash');
      if (dBtn) { const dk = (Math.round(Math.min(1, dcd / 0.6) * 20) / 20).toFixed(2); if (dBtn.dataset.cd !== dk) { dBtn.dataset.cd = dk; dBtn.style.setProperty('--cd', dk); dBtn.classList.toggle('ready', dcd <= 0); } }
    }

    /* ---------- Menú principal ---------- */
    let menuSave = null, menuPreselected = false, menuSwapRaf = 0;
    let missionBtnCache = null, lastTramosKey = '', lastCollectionKey = '';
    const cls = (el, c, on) => { if (el && el.classList) el.classList.toggle(c, !!on); };
    function paintMenu(G, opt) {
      const save = G.save, free = true; // V58.8.20: acceso completo; progreso real independiente.
      const PR = NS.Progress;
      menuSave = save;
      // V60: al abrir el juego se elige el primer mundo de la historia que falta terminar; después manda la jugadora.
      if (!menuPreselected && PR) {
        menuPreselected = true;
        const id = PR.nextStory(save), k = id ? MENU.findIndex((E) => E.M.id === id) : -1;
        if (k >= 0) selMission = k;
      }
      // Si la misión elegida quedó bloqueada, salta a la primera abierta.
      if (!(free || missionUnlocked(save, MENU[selMission].M.id) >= 1)) {
        const alt = MENU.findIndex((E) => free || missionUnlocked(save, E.M.id) >= 1);
        selMission = alt < 0 ? 0 : alt;
      }
      // V60.15 · Barra de misiones con reciclaje de nodos DOM (sin reconstruir innerHTML en cada clic).
      const mbox = $('missions');
      if (mbox) {
        const canReuse = missionBtnCache && missionBtnCache.length === MENU.length && mbox.children && mbox.children.length === MENU.length;
        if (!canReuse) {
          mbox.innerHTML = '';
          missionBtnCache = [];
          const frag = document.createDocumentFragment ? document.createDocumentFragment() : mbox;
          MENU.forEach((E, mi) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.dataset.m = E.M.id;
            b.onclick = () => { if (selMission !== mi) delete pickedStop[E.M.id]; selMission = mi; cb.click(); paintMenu(G, opt); };
            frag.appendChild(b);
            missionBtnCache.push({ b, key: '' });
          });
          if (frag !== mbox) mbox.appendChild(frag);
        }
        MENU.forEach((E, mi) => {
          const M = E.M, entry = missionBtnCache[mi], b = entry.b;
          // Sin CONFIG.todoAbierto, Puente Grande (la continuación de motocross) no se ofrece antes de superar su última pista.
          const open = M.id === 'zona_cero' ? zonaUnlocked(save) : M.id === 'puente_grande' ? puenteUnlocked(save) : free || missionUnlocked(save, M.id) >= 1;
          const isNewM = M.levels.some((d) => d.isNew);
          const short = missionName(M).replace(/( ·|:) .*$/, '');   // «ZONA CERO», «PUENTE GRANDE»: el nombre completo va junto a JUGAR
          const zonaCleared = Math.max(0, Math.min(7, (save.cleared && save.cleared.zona_cero) | 0));
          const done = M.id === 'zona_cero' ? zonaCleared >= 7 : !!(save.cleared && save.cleared[M.id] > 0);
          const meta = !open && M.id==='zona_cero' ? 'PASA LA CALZADA · ATRÁPAME' : !open && M.id==='puente_grande' ? 'GANA LA PISTA 3<i> DE CROSS</i>' : open ? (M.id === 'zona_cero' ? (zonaCleared > 0 && zonaCleared < 7 ? zonaCleared + '/7 ZONAS LIBERADAS' : '<i>INFECTADOS · </i>7 ZONAS') : M.id === 'huentitan' ? '<i>CAÑÓN · </i>DESCENSO' : M.id === 'metro_l3' ? '<i>HORA PICO · </i>4 VÍAS' : M.id === 'puente_grande' ? '<i>SOBREVIVE </i>15 MINUTOS' : M.mode === 'cross' ? '<i>TERRACERÍA · </i>' + M.levels.length + ' PISTAS' : M.special ? '<i>PERSECUCIÓN · </i>' + M.levels.length + ' TRAMOS' : M.levels.length + (M.levels.length === 1 ? ' PARADA' : ' PARADAS')) : 'BLOQUEADA';
          const best = (save.ranks && save.ranks[M.id]) || '';
          const pctW = M.id === 'zona_cero' ? Math.round(zonaCleared / 7 * 100) : Math.round((done ? 1 : Math.max(0, Math.min(1, ((missionUnlocked(save, M.id) | 0) - 1) / Math.max(1, M.levels.length)))) * 100);
          b.className = 'mission' + (mi === selMission ? ' sel' : '') + (open ? '' : ' locked') + (isNewM ? ' new' : '') + (M.special ? ' special' : '') + (E.extra ? ' extra' : '') + (done ? ' done' : '');
          b.disabled = !open;
          b.setAttribute('aria-pressed', String(mi === selMission));
          const key = `${open}|${done}|${best}|${pctW}|${meta}`;
          if (entry.key !== key) {
            entry.key = key;
            b.innerHTML = (open ? '' : '<span class="mCandado">BLOQUEADO</span>') + '<span class="mName">' + esc(short) + '</span><span class="mMeta">' + (open && E.num ? '<b class="mNum">' + E.num + '</b> ' : '') + meta.replace(' · ATRÁPAME', '<i>$&</i>') + '</span>' + (best ? '<span class="mRank r' + best + '" title="Mejor calificación">' + best + '</span>' : done ? '<span class="mRank rOk" title="Terminada">✓</span>' : '') +
              '<i class="mProg" aria-hidden="true"><i style="width:' + pctW + '%"></i></i>';
            b.setAttribute('aria-label', open ? (E.extra ? 'Desafío extra' : M.special ? 'Misión especial' : 'Misión ' + E.num.slice(1)) + ': ' + missionName(M) + ', ' + (done ? 'terminada, ' : '') + meta.replace(/<[^>]+>/g, '').toLowerCase() : 'Bloqueada: ' + missionName(M) + ', ' + meta.replace(/<[^>]+>/g, '').toLowerCase());
          }
        });
      }
      const E = MENU[selMission], M = E.M;
      // V60.15: fundido del arte de fondo con requestAnimationFrame (evita reflow síncrono con offsetWidth).
      const menuEl = $('menu');
      if (menuEl.dataset.selection !== M.id && menuEl.classList) {
        menuEl.classList.remove('swap');
        if (root.requestAnimationFrame) {
          if (menuSwapRaf && root.cancelAnimationFrame) root.cancelAnimationFrame(menuSwapRaf);
          menuSwapRaf = root.requestAnimationFrame(() => { menuSwapRaf = 0; menuEl.classList.add('swap'); });
        } else menuEl.classList.add('swap');
      }
      menuEl.dataset.selection = M.id;
      menuEl.dataset.paradas = M.levels.length;   // V116.3: con una sola parada no hay nada que elegir (v116_menu.css la esconde)
      $('worldKicker').textContent = M.id === 'zona_cero' && !C.todoAbierto ? 'NIVEL NUEVO · TRAS LA CALZADA' : E.extra ? 'EXTRA · DESAFÍO' : M.special ? 'MISIÓN ESPECIAL' : 'MUNDO ' + String(E.start + 1).padStart(2, '0') + ' / ' + String(STORY_WORLDS).padStart(2, '0');
      $('worldTitle').textContent = worldNames[M.id] || missionName(M);
      $('worldDesc').textContent = (M.id==='zona_cero' && !zonaUnlocked(save)) ? 'Bloqueado: pasa La Calzada (la persecución «atrapame») para abrir Zona Cero · Sofía.' : (M.id==='puente_grande' && !puenteUnlocked(save)) ? 'Bloqueado: gana la última pista de Motocross fuera de práctica para abrir Puente Grande.' : (worldDescriptions[M.id] || '');
      $('worldDesc').title = worldDetails[M.id] || '';
      if ($('worldTrack')) $('worldTrack').textContent = worldTracks[M.id] || '♪ BANDA SONORA ORIGINAL';
      const zonaCleared = Math.max(0, Math.min(7, (save.cleared && save.cleared.zona_cero) | 0));
      const unlocked = M.id === 'zona_cero' ? (C.todoAbierto ? 7 : zonaUnlocked(save) ? Math.min(7, zonaCleared + 1) : 0) : M.id === 'puente_grande' ? (puenteUnlocked(save) ? M.levels.length : 0) : (free ? M.levels.length : missionUnlocked(save, M.id));
      const here = startStop(), zonas = M.id === 'zona_cero' ? zonasLibres(save) : [];   // V60: parada desde la que se continúa
      const box = $('tramos');
      const tramosKey = M.id + '|' + unlocked + '|' + here + '|' + zonaCleared + zonas.map(Number).join('') + '|' + M.levels.map((d) => {
        const m = (save.contracts && save.contracts[d.id]) || {};
        const cd = M.mode === 'cross' && save.motocross && save.motocross.trackScores && save.motocross.trackScores[d.id] > 0 ? 1 : 0;
        return (m.main ? 1 : 0) + (m.bonus ? 2 : 0) + (cd ? 4 : 0);
      }).join('');
      if (box && (tramosKey !== lastTramosKey || !box.children || box.children.length !== M.levels.length)) {
        lastTramosKey = tramosKey;
        box.innerHTML = '';
        const frag = document.createDocumentFragment ? document.createDocumentFragment() : box;
        M.levels.forEach((def, i) => {
          const ok = M.id === 'zona_cero' ? i < unlocked : (i < unlocked || free);
          const ch = def.storyIndex >= 0 ? ST.CHAPTERS[def.storyIndex] : null, title = (ch && ch.title) || def.label;
          const b = document.createElement('button');
          const medal = (save.contracts && save.contracts[def.id]) || {};
          const crossDone = M.mode === 'cross' && save.motocross && save.motocross.trackScores && save.motocross.trackScores[def.id] > 0;
          const zonaDone = M.id === 'zona_cero' && zonas[i];
          b.className = 'tramo' + (ok ? '' : ' locked') + (def.isNew ? ' new' : '') + ((medal.main || crossDone || zonaDone) ? ' medal' : '') + (medal.bonus ? ' medal2' : '') + (here > 0 && i === here ? ' here' : '');
          b.textContent = zonaDone ? '✓' : ok ? String(i + 1) : '·';
          b.title = ok ? title + (def.isNew ? ' (NUEVO)' : '') + (medal.main ? ' · misión cumplida' : '') + (medal.bonus ? ' · opcional cumplido' : '') : 'Bloqueado: llega a la parada de este tramo';
          b.setAttribute('aria-label', ok ? (M.mode === 'cross' ? 'Pista ' : 'Parada ') + (i + 1) + ': ' + title : 'Parada ' + (i + 1) + ' bloqueada');
          b.disabled = !ok;
          // V60.2: tocar una parada la elige (abajo dice cuál es y qué misión trae); tocarla otra vez, o JUGAR, la empieza.
          if (i === selStop()) b.className += ' sel';
          b.setAttribute('aria-pressed', String(i === selStop()));
          b.onclick = () => {
            if (i === selStop()) { cb.start(E.start, i); return; }
            cb.click(); pickedStop[M.id] = i; paintStops(); paintStart();
            const nb = box.children[i]; if (nb && nb.focus && document.activeElement !== nb) { try { nb.focus({ preventScroll: true }); } catch (_) { /* nada */ } }
          };
          frag.appendChild(b);
        });
        if (frag !== box) box.appendChild(frag);
      }
      paintStops();
      const tl = $('tramosLabel');
      if (tl) tl.textContent = M.mode === 'zona' ? 'ZONAS DE GUADALAJARA · ' + zonaCleared + '/7 LIBERADAS' : (M.mode === 'cross' ? 'ELIGE UNA PISTA · ' : 'ELIGE UNA PARADA · ') + M.levels.length + (M.levels.length === 1 ? ' DISPONIBLE' : ' DISPONIBLES');
      // V58.6 + V60.15: los seis objetos como puntos (caché por máscara para evitar reescribir el DOM).
      const col = $('collection');
      const colKey = ST.ITEMS.map((it) => save.items[it.id] ? '1' : '0').join('');
      if (col && colKey !== lastCollectionKey) {
        lastCollectionKey = colKey;
        col.innerHTML = ST.ITEMS.map((it) => '<i class="pip' + (save.items[it.id] ? ' got' : '') + '" title="' + (save.items[it.id] ? esc(it.name) : 'Objeto sin encontrar') + '"></i>').join('');
      }
      const found = ST.ITEMS.filter((it) => save.items[it.id]).length;
      if ($('collectionCount')) $('collectionCount').textContent = found + ' / ' + ST.ITEMS.length;
      if ($('menuBank')) $('menuBank').textContent = ((save.bank | 0)) + ' ◆';
      const rec = [];
      if (save.bestTime) rec.push('Mejor tiempo ' + fmtTime(save.bestTime));
      if (save.bestScore) rec.push('Récord ' + save.bestScore + ' pts');
      if (save.wins) rec.push(save.wins + (save.wins === 1 ? ' llegada' : ' llegadas'));
      if (PR && PR.allComplete && PR.allComplete(save)) rec.unshift('TODO COMPLETO ✓'); else if (PR && !PR.nextStory(save)) rec.unshift('HISTORIA PRINCIPAL COMPLETA · FALTAN EXTRAS');
      if ($('records')) $('records').textContent = rec.join(' · ');
      if (PR && $('menuPct')) {
        const pct = PR.completion(save).pct;
        $('menuPct').textContent = pct + ' %';
        if ($('menuPctBar')) $('menuPctBar').style.width = pct + '%';
      }
      paintStart();
      const nNew = MENU.reduce((n, E) => n + E.M.levels.filter((d) => d.isNew).length, 0);
      if ($('levelsCount')) $('levelsCount').textContent = String(TOTAL_LEVELS);
      const mLabel = $('missionsLabel'), avail = mLabel && mLabel.querySelector ? mLabel.querySelector('.worldAvailability') : null;
      if (avail) avail.textContent = 'HISTORIA · ' + STORY_STOPS + ' PARADAS';
      if ($('newLevels')) $('newLevels').textContent = nNew ? nNew + ' niveles nuevos marcados con ★' : '';
      paintOpts(opt);
    }
    /* V60.2 · Parada elegida en el selector. Sin elegir, la de CONTINUAR. `pickedStop` se borra al cambiar a otro
       mundo y volver: el menú vuelve a ofrecer continuar. */
    const pickedStop = {};
    function selStop() {
      const M = MENU[selMission].M, k = pickedStop[M.id];
      return k != null && k >= 0 && k < M.levels.length ? k : startStop();
    }
    /** Marca la parada elegida y escribe su detalle: nombre, misión (y efecto), opcional y medallas. */
    function paintStops() {
      const box = $('tramos'), info = $('tramoInfo'), M = MENU[selMission].M, k = selStop();
      if (box) [...box.children].forEach((b, i) => { if (b.classList) b.classList.toggle('sel', i === k); b.setAttribute('aria-pressed', String(i === k)); });
      if (!info) return;
      const def = M.levels[k];
      if (!def) { info.textContent = ''; return; }
      const CH = NS.Chase, MX = NS.Motocross, CT = NS.Contracts;
      let name = def.label, main = '', extra = '', medals = '';
      if (M.mode === 'cross' && MX && MX.TRACKS[k]) {
        const tr = MX.TRACKS[k];
        name = tr.title; main = 'TERRACERÍA Y TRUCOS';
        const ms = menuSave && menuSave.motocross;
        const sc = ms && ms.trackScores && ms.trackScores[tr.id];
        const rk = ms && ms.trackRanks && ms.trackRanks[tr.id];
        extra = sc ? esc('RÉCORD ' + sc + ' PTS' + (rk ? ' · RANGO ' + rk : '')) : esc(tr.subtitle);
        if (tr.mission) extra += ' · <span class="tiOpt">DESAFÍO:</span><span class="tiOptS" aria-hidden="true">◆</span> ' + esc(tr.mission.label);
        if (sc) medals = '<span class="tiMedal" title="Pista superada">✓</span>';
        if (ms && ms.missionsDone && ms.missionsDone[tr.id]) medals += '<span class="tiMedal b" title="Desafío de pista cumplido">◆</span>';   // V70
      // V61: solo LA CALZADA es persecución. Huentitán y Metro L3 también son `special` y antes mostraban «ARRANQUE ·
      // AVENIDA ALCALDE · PERSECUCIÓN» (el primer tramo de la Calzada).
      } else if (M.id === 'calzada' && CH && CH.SECTIONS[k]) {
        name = CH.SECTIONS[k].title; main = 'PERSECUCIÓN';
        const chSave = menuSave && menuSave.chase;
        extra = '<span class="tiOpt">RETO:</span><span class="tiOptS" aria-hidden="true">◆</span> CADENA ×5 (8 ESLABONES)' +
          (chSave && chSave.bestChain ? ' · MEJOR CADENA ' + (chSave.bestChain | 0) : '');
        if (chSave && chSave.chainReto) medals = '<span class="tiMedal b" title="Reto de cadena cumplido">◆</span>';
      }
      else {
        const ch = def.storyIndex >= 0 ? ST.CHAPTERS[def.storyIndex] : null;
        name = (ch && ch.title) || def.label;
        const t = CT && CT.planText ? CT.planText(def.id) : null;
        if (t) { main = t.main; extra = [t.mod && esc(t.mod), t.bonus && '<span class="tiOpt">OPCIONAL:</span><span class="tiOptS" aria-hidden="true">★</span> ' + esc(t.bonus),
          t.reto && '<span class="tiOpt">RETO:</span><span class="tiOptS" aria-hidden="true">◆</span> ' + esc(t.reto)].filter(Boolean).join(' · '); }
        const m = (menuSave && menuSave.contracts && menuSave.contracts[def.id]) || {};
        medals = (m.main ? '<span class="tiMedal" title="Misión cumplida">✓</span>' : '') + (m.bonus ? '<span class="tiMedal b" title="Opcional cumplido">★</span>' : '') +
          (menuSave && menuSave.retos && menuSave.retos[def.id] ? '<span class="tiMedal b" title="Reto cumplido">◆</span>' : '');   // V70
      }
      info.innerHTML = '<b>' + (M.mode === 'cross' ? 'PISTA ' : M.special ? 'TRAMO ' : 'PARADA ') + (k + 1) + '/' + M.levels.length + '</b> <span class="tiName">' + esc(name) + '</span>' + medals +
        (main ? '<small><em>' + esc(main) + '</em>' + (extra ? ' · ' + extra : '') + '</small>' : '');
    }
    /** Nombre corto de la misión («LA ESCUELA», «EL SUBMARINO»…). */
    function missionName(M) { return M.label.replace(/^MISIÓN (\d+|ESPECIAL) · /, ''); }
    let playable = false;
    /** V58.6: el botón principal dice qué misión empieza (solo cuando el juego ya cargó). */
    function paintStart() {
      const b = $('start');
      if (!b || !playable) return;
      const at = selStop(), cont = startStop(), M = MENU[selMission].M, word = M.mode === 'zona' ? 'ZONA ' : M.mode === 'cross' ? 'PISTA ' : M.special ? 'TRAMO ' : 'PARADA ';
      // V60 · CONTINUAR: el mundo sigue desde la parada más lejana alcanzada. V60.2: con otra parada elegida, esa.
      b.textContent = at !== cont ? '▶  JUGAR ' + word + (at + 1) : at > 0 ? '▶  CONTINUAR · ' + word + (at + 1) : '▶  JUGAR DESDE EL INICIO';
    }
    /** Parada con la que empieza el botón principal (y «▶ JUGAR» de la guía). */
    /** Parada de CONTINUAR: la más lejana alcanzada del mundo elegido. */
    function startStop() {
      const PR = NS.Progress, id = MENU[selMission].M.id;
      if (id === 'zona_cero' && menuSave) return Math.max(0, zonasLibres(menuSave).indexOf(false));   // V116.4: la primera zona que falta liberar
      return PR && menuSave ? PR.resume(menuSave, id) : 0;
    }
    function playSelected() { cb.start(MENU[selMission].start, selStop()); }
    function menuNotice(text) { const el = $('menuNotice'); if (!el) return; el.textContent = text || ''; el.hidden = !text; }
    const OPT_LABEL = {
      musicVol: (v) => (v ? v + '%' : 'NO'), sfxVol: (v) => (v ? v + '%' : 'NO'),
      vib: (v) => (v ? 'SÍ' : 'NO'), shake: (v) => ({ normal: 'NORMAL', suave: 'SUAVE', no: 'NO' }[v]),
      zoom: (v) => ({ cerca: 'CERCA', normal: 'NORMAL', lejos: 'LEJOS' }[v]), ctlSize: (v) => ({ chico: 'CHICOS', normal: 'NORMALES', grande: 'GRANDES' }[v]), textSize: (v) => (v === 'grande' ? 'GRANDE' : 'NORMAL'),
      lefty: (v) => (v ? 'SÍ' : 'NO'), landingRing: (v) => (v ? 'SÍ' : 'NO'), catsHelp: (v) => (v ? 'SÍ' : 'NO'),
      relaxed: (v) => (v ? 'SÍ' : 'NO'), freeSelect: (v) => (v ? 'SÍ' : 'NO'), cinematics: (v) => (v ? 'VER' : 'SALTAR'), fps: (v) => (v ? 'SÍ' : 'NO'),
      difficulty: (v) => (C.difficulty[v] || C.difficulty.normal).label,
      ninaLook: (v) => ({ original: 'ORIGINAL', rosa: 'ROSA' }[v] || 'ORIGINAL'),
      misiones: (v) => (v === 'opcionales' ? 'OPCIONALES' : 'OBLIGATORIAS'),
      quality: (v) => ({ '4k': '4K ULTRA', alta: 'MÁXIMA', rendimiento: 'RENDIMIENTO', auto: 'AUTOMÁTICA' }[v] || 'AUTOMÁTICA'),   // V65
      dibujo: (v) => ({ auto: 'AUTOMÁTICO', procesador: 'PROCESADOR', grafica: 'GRÁFICA' }[v] || 'AUTOMÁTICO'),   // V116.4
      cineFx: (v) => (v ? 'SÍ' : 'NO'), hdrBloom: (v) => (v ? 'SÍ' : 'NO'), volumetrics: (v) => (v ? 'SÍ' : 'NO'), adornos: (v) => (v ? 'SÍ' : 'NO'),
      controlHints: (v) => (v ? 'SÍ' : 'NO'), steps: (v) => (v ? 'SÍ' : 'NO'), contrast: (v) => (v ? 'ALTO' : 'NORMAL')   // V63.1 / V65 · contraste (Sofevi)
    };
    function paintOpts(opt) {
      for (const pre of ['', 'p']) {
        const m = $(pre + 'optMusic'), s = $(pre + 'optSfx'), v = $(pre + 'optVib');
        if (m) m.textContent = 'MÚSICA: ' + OPT_LABEL.musicVol(opt.musicVol);
        if (s) s.textContent = 'EFECTOS: ' + OPT_LABEL.sfxVol(opt.sfxVol);
        if (v) v.textContent = 'VIBRACIÓN: ' + OPT_LABEL.vib(opt.vib);
      }
      const d = C.difficulty[opt.difficulty] || C.difficulty.normal;
      if ($('optDiff')) { $('optDiff').textContent = 'DIFICULTAD: ' + d.label; $('optDiff').setAttribute('aria-label', 'Dificultad: ' + d.label + '. Toca para cambiarla.'); }
      if ($('diffHelp')) $('diffHelp').textContent = d.lives + ' vidas · enemigos ' + (d.foeDensity < 1 ? 'escasos y lentos' : d.foeDensity > 1 ? 'numerosos y rápidos' : 'normales') + (opt.relaxed ? ' · modo relajado' : '');
      for (const b of document.querySelectorAll('#optionsPanel [data-opt]')) {
        const k = b.dataset.opt, f = OPT_LABEL[k];
        if (f) b.textContent = f(opt[k]);
        b.setAttribute('aria-label', (b.closest('.optRow')?.querySelector('span')?.textContent || k) + ': ' + b.textContent);
      }
    }
    /* ---------- V58.8.27 · Tienda de mejoras ---------- */
    function showShop(msg) {
      const UPG = NS.Upgrades, save = cb.getSave && cb.getSave();   // siempre el guardado vigente
      if (!UPG || !save) return;
      UPG.ensure(save);
      $('shopBank').textContent = String(save.bank | 0);
      const list = $('shopList'); list.innerHTML = '';
      for (const u of UPG.CATALOG) {
        const lvl = UPG.level(save, u.id), cost = UPG.nextCost(save, u.id), max = u.cost.length;
        const row = document.createElement('div'); row.className = 'shopRow' + (cost == null ? ' maxed' : '');
        row.innerHTML = '<span class="shopIcon">' + u.icon + '</span><span class="shopInfo"><b>' + esc(u.name) + '</b><small>' + esc(u.text) + '</small><i>NIVEL ' + lvl + ' / ' + max + '</i></span>';
        const b = document.createElement('button'); b.type = 'button'; b.className = 'opt shopBuy';
        const faltan = cost==null?0:Math.max(0,cost-(save.bank|0)); b.textContent = cost == null ? 'MÁXIMO' : faltan ? 'FALTAN ' + faltan + ' ◆' : cost + ' ◆';
        b.disabled = cost == null || (save.bank | 0) < cost;
        b.setAttribute('aria-label', cost == null ? u.name + ': nivel máximo' : faltan ? u.name + ': faltan ' + faltan + ' cristales (cuesta ' + cost + ')' : 'Comprar ' + u.name + ' por ' + cost + ' cristales');
        b.onclick = () => { const r = cb.buy && cb.buy(u.id); showShop(r && r.ok ? '¡' + u.name + ' NIVEL ' + r.level + '!' : r && r.reason === 'faltan' ? 'FALTAN ' + r.need + ' CRISTALES' : ''); };
        row.appendChild(b); list.appendChild(row);
      }
      $('shopMsg').textContent = msg || '';
      show('shopPanel');
    }
    let optReturn = 'menu', resetArmed = 0;
    function showOptions(from) { optReturn = from || 'menu'; resetArmed = 0; $('optReset').textContent = 'BORRAR PROGRESO'; show('optionsPanel'); }

    /* ---------- Historia ---------- */
    function showIntro(then) {
      introIndex = 0; introThen = then || null;
      paintIntro(); show('intro');
    }
    function paintIntro() {
      const c = ST.INTRO[introIndex];
      $('introTag').textContent = c.tag;
      $('introTitle').textContent = c.title;
      $('introText').textContent = c.text;
      $('introNext').textContent = introIndex < ST.INTRO.length - 1 ? 'SIGUIENTE' : (introThen ? '¡A CORRER!' : 'VOLVER');
      $('introDots').innerHTML = ST.INTRO.map((_, i) => '<i class="' + (i === introIndex ? 'on' : '') + '"></i>').join('');
    }
    function introNext() {
      if (introIndex < ST.INTRO.length - 1) { introIndex++; paintIntro(); return; }
      const then = introThen; introThen = null;
      if (then) then(); else cb.menu();
    }
    function introSkip() { const then = introThen; introThen = null; if (then) then(); else cb.menu(); }

    function paintCinematic() {
      const c = CINEMATIC[cinematicIndex];
      $('cineScene').style.backgroundImage = 'url("' + c.bg + '")';
      $('cineTag').textContent = c.tag;
      $('cineTitle').textContent = c.title;
      $('cineText').textContent = c.text;
      $('cineNext').textContent = cinematicIndex < CINEMATIC.length - 1 ? 'SIGUIENTE ESCENA' : '¡EMPEZAR MISIÓN!';
      $('cineDots').innerHTML = CINEMATIC.map((_, i) => '<i class="' + (i === cinematicIndex ? 'on' : '') + '"></i>').join('');
      $('cineProgressBar').style.width = '0%';
      cinematicT = CINEMATIC_SECONDS;
    }
    function showCinematic(then) { cinematicIndex = 0; cinematicThen = then || null; paintCinematic(); show('cinematic'); }
    function cinematicFinish() { const then = cinematicThen; cinematicThen = null; cinematicT = 0; if (then) then(); else cb.menu(); }
    function cinematicNext() {
      if (cinematicIndex < CINEMATIC.length - 1) { cinematicIndex++; paintCinematic(); return; }
      cinematicFinish();
    }

    function paintBossCinematic() {
      const c = bossCineData.scenes[bossCineIndex], word = $('bossCineWord');
      $('bossCinematic').dataset.kind = bossCineData.kind;
      // V71 · Un fondo por escena del jefe (antes 1 fondo para las 3 escenas).
      const BOSS_BGS = {
        dog: ['assets/scenes/school_miguel_hidalgo/01_aulas_superiores.webp', 'assets/scenes/school_miguel_hidalgo/02_patio_escolar.webp', 'assets/scenes/school_miguel_hidalgo/03_conserjeria_entrada.webp'],
        kid: ['assets/scenes/generated/plaza_jacarandas_noche.webp', 'assets/scenes/guadalajara_pro_v2/bg_centro_historico_pro_v2.webp', 'assets/scenes/generated/azoteas_colonia.webp'],
        poseidon: ['assets/cinematica/marino/fondo_descenso.webp', 'assets/cinematica/marino/fondo_santuario.webp', 'assets/cinematica/marino/fondo_playa.webp'],
        drone: ['assets/cinematica/llegadas/estacion_lunar.webp', 'assets/backgrounds/secretos/espacial_oculto.webp', 'assets/cinematica/llegadas/gruta_cascada.webp'],
        guardian_rey: ['assets/scenes/waterfalls/parafalls_v2/scene_01.webp', 'assets/cinematica/parafalls/portal_reveal.webp', 'assets/scenes/waterfalls/parafalls_v2/scene_03.webp']
      };
      const bgList = BOSS_BGS[bossCineData.kind] || BOSS_BGS.poseidon;
      const bg = bgList[Math.min(bossCineIndex, bgList.length - 1)];
      const stage = $('bossCineScene');
      stage.style.backgroundImage = 'linear-gradient(180deg,rgba(4,14,26,.48),rgba(4,12,24,.9)),url("' + bg + '")';
      stage.style.backgroundSize = 'cover'; stage.style.backgroundPosition = 'center';
      const backdrop=$('poseidonCineBackdrop');if(backdrop){backdrop.hidden=bossCineData.kind!=='poseidon';if(!backdrop.hidden)backdrop.src='assets/backgrounds/secretos/marino_oculto.webp';}
      // V58.8.30: retrato con el arte con que se pelea (Poseidón nuevo; Emperador Marciano en la Luna).
      const PORTRAIT = { poseidon: (i) => 'assets/cinematica/marino/poseidon_rey_0' + [0, 2, 4][i] + '.webp', drone: (i) => 'assets/cinematica/espacio/emperador_0' + i + '.webp' };
      const portrait=$('poseidonCinePortrait');if(portrait){const pf=PORTRAIT[bossCineData.kind];portrait.hidden=!pf;if(pf){portrait.src=pf(bossCineIndex);portrait.alt=bossCineData.boss;}}
      $('bossCineStage').textContent = bossCineData.stage;
      $('bossCineBoss').textContent = bossCineData.boss;
      $('bossCineTag').textContent = c.tag;
      $('bossCineTitle').textContent = c.title;
      $('bossCineText').textContent = c.text;
      $('bossCineCue').textContent = c.cue;
      $('bossCineStep').textContent = 'SECUENCIA 0' + (bossCineIndex + 1) + ' / 0' + bossCineData.scenes.length;
      word.textContent = c.word;
      word.classList.remove('pop'); void word.offsetWidth; word.classList.add('pop');
      $('bossCineDots').innerHTML = bossCineData.scenes.map((_, i) => '<i class="' + (i === bossCineIndex ? 'on' : '') + '"></i>').join('');
      $('bossCineProgressBar').style.width = '0%';
      $('bossCineNext').textContent = bossCineIndex < bossCineData.scenes.length - 1 ? 'SIGUIENTE' : bossCineData.movie ? 'CONTINUAR ▶' : '¡AL COMBATE!';
      bossCineT = BOSS_CINEMATIC_SECONDS;
    }
    function showBossCinematic(foe, then, o) {
      const data = foe && BOSS_CINEMATICS[foe.kind];
      if (!data) return false;
      // V60.2 · En la película van sin «PLAN DE BATALLA» (son instrucciones de juego, no historia).
      bossCineData = o && o.movie ? Object.assign({}, data, { movie: true, scenes: data.scenes.filter((c) => c.tag !== 'PLAN DE BATALLA') }) : data;
      bossCineIndex = 0; bossCineThen = then || null;
      paintBossCinematic(); show('bossCinematic');
      return true;
    }
    function bossCinematicFinish() {
      const then = bossCineThen; bossCineThen = null; bossCineData = null; bossCineT = 0;
      if (then) then(); else cb.menu();
    }
    function bossCinematicNext() {
      if (!bossCineData) return;
      if (bossCineIndex < bossCineData.scenes.length - 1) { bossCineIndex++; paintBossCinematic(); return; }
      bossCinematicFinish();
    }

    /* ---------- V60.2 · La película ----------
       `chapters`: [{ n, title, line, kicker, open, hint }] en orden de la historia (main.js decide cuáles están
       abiertos). VER LA PELÍCULA las pasa todas seguidas; tocar un capítulo pasa solo ese. Entre capítulos, una tarjeta
       negra con el número y el título (CINE_CARD_SECONDS; ENTER/A la salta, ESC/B sale de la película). */
    const CINE_CARD_SECONDS = 3.2;
    let cineCard = null;
    /** Tarjeta de capítulo. go(): ver el capítulo; quit(): salir de la película. */
    function showCineCard(c, at, total, go, quit) {
      cineCard = { t: 0, go, quit };
      $('cineCardKicker').textContent = 'CAPÍTULO ' + String(c.n).padStart(2, '0') + (total > 1 ? ' · ' + at + ' DE ' + total : '');
      $('cineCardTitle').textContent = c.title;
      $('cineCardLine').textContent = c.line || '';
      $('cineCardBarFill').style.width = '0%';
      $('cineCard').dataset.boss = c.boss ? '1' : '';
      // V111 tarjeta de capitulo con el arte verdadero del mundo (antes negro puro: lum 7,9, oscuro 96%,
      // lo mas debil medido de todo el juego). Velo oscuro para que el titulo se lea; barras de cine intactas.
      const card = $('cineCard');
      if (c.bg) { card.style.backgroundImage = 'linear-gradient(180deg,rgba(5,6,16,.52),rgba(5,6,16,.80)),url("' + c.bg + '")';
        card.style.backgroundSize = 'cover'; card.style.backgroundPosition = 'center'; }
      else { card.style.backgroundImage = ''; }
      const body = $('cineCard').querySelector('.cineCardBody');
      if (body) { body.classList.remove('in'); void body.offsetWidth; body.classList.add('in'); }
      document.body.classList.add('cineMovie');
      show('cineCard');
    }
    function cineCardGo() { const c = cineCard; cineCard = null; if (c && c.go) c.go(); }
    function cineCardQuit() { const c = cineCard; cineCard = null; if (c && c.quit) c.quit(); }
    /** V58.8.43 · La pausa dice dónde vas y qué te toca en este tramo (la misión y su opcional, con su avance), en vez
        de solo explicar que existe la línea MISIÓN. En la Calzada, el tramo de la persecución y qué pasa en él. */
    function paintPause(G, S) {
      const box = $('pauseMission'); if (!box) return;
      let where = '', goal = '', bonus = '';
      if (S && S.TRACKS) {
        const i = Math.max(0, Math.min(S.TRACKS.length - 1, S.trackIndex | 0)), tr = S.TRACKS[i];
        where = 'PISTA DE CROSS · PISTA ' + (i + 1) + ' / ' + S.TRACKS.length; goal = tr.title; bonus = tr.subtitle || '';
      } else if (S && S.SECTIONS) {
        const i = Math.max(0, Math.min(S.SECTIONS.length - 1, S.section | 0)), sec = S.SECTIONS[i];
        where = 'LA CALZADA · TRAMO ' + (i + 1) + ' / ' + S.SECTIONS.length; goal = sec.title; bonus = sec.line || '';
      } else if (G && G.run && G.world) {
        where = (worldNames[G.missionId] || '') + ' · ' + ($('hudTramo').textContent || '');
        const cc = G.run.contract, CTS = NS.Contracts, live = cc && CTS && !G.room;
        goal = live ? CTS.goalText(cc) : ($('objective').textContent || '');
        bonus = live && cc.bonus ? CTS.bonusText(cc) : '';
        if (live && cc.reto) bonus += (bonus ? ' · ' : '') + CTS.retoText(cc);   // V70 reto ◆ en pausa
      }
      $('pauseWhere').textContent = where; $('pauseGoal').textContent = goal; $('pauseBonus').textContent = bonus;
      $('pauseBonus').hidden = !bonus; box.hidden = !goal;
      $('pauseHelp').hidden = !!goal; // la explicación general solo si no hay misión que mostrar
    }

    /* ---------- Resultados ---------- */
    const statGrid = (cells) => '<div class="resGrid">' + cells.map(([lbl, val, cls]) =>
      '<div class="resStat' + (cls ? ' ' + cls : '') + '"><small>' + esc(lbl) + '</small><b>' + esc(String(val)) + '</b></div>'
    ).join('') + '</div>';
    function itemsList(found) {
      return '<div class="itemsRow">' + ST.ITEMS.map((it, i) => '<span class="it' + (found.includes(i) ? ' got' : '') + '">' + (found.includes(i) ? esc(it.name) : '???') + '</span>').join('') + '</div>';
    }
    function showGameOver(e, G) {
      const s = e.summary, tr = e.checkpointScene + 1;
      $('nextSchoolMission').hidden=true;
      $('retry').classList.remove('secondary'); // V58.8.43: aquí reintentar es la acción principal
      if (e.contract) {
        // V58.8.24: misión del tramo sin cumplir. No cuesta vidas: se reintenta desde la última parada.
        $('resultTag').textContent = 'TRAMO ' + (s.tramo + 1) + ' · MISIÓN DEL TRAMO';
        $('resultTitle').innerHTML = 'MISIÓN<br><span>FALLIDA</span>';
        $('resultText').innerHTML = esc(e.contract.reason) + '<br><br><b>' + esc(e.contract.goal) + '</b><br><small>' + esc(e.contract.why) + '</small><br><br>Reintentas desde la última parada sin perder vidas.' +
          (e.bank != null ? '<br><small>+' + (e.banked|0) + ' cristales al banco · total ' + (e.bank|0) + ' ◆' +
            (e.retoReward ? ' · ◆ reto de cadena ×5 +' + e.retoReward : '') +
            (e.reduced ? ' · depósito reducido por repetición' : '') + '</small>' : '') + (s.practice ? '<br><small>Práctica · el progreso y los récords de campaña se conservan.</small>' : '');
        $('resultStars').innerHTML = ''; $('resultItems').innerHTML = '';
        $('retry').textContent = 'REINTENTAR LA MISIÓN'; $('retry').dataset.mode = 'retry';
        if ($('postCredits')) $('postCredits').hidden = true;
        show('result');
        return;
      }
      $('resultTag').textContent = 'TE QUEDASTE EN EL TRAMO ' + tr;   // V62: misma numeración que el botón de reintentar
      $('resultTitle').innerHTML = 'SE FUE<br><span>OTRA VEZ…</span>';
      const goGrid = statGrid([
        ['TIEMPO', fmtTime(s.time)],
        ['PUNTOS', s.score + (e.newScore ? ' ★' : ''), e.newScore ? 'hi' : ''],
        ['CRISTALES', s.gems + ' ◆', 'gem'],
        ['DESCENSO', s.depth + ' m']
      ]);
      $('resultText').innerHTML = goGrid + (G.checkpoint?.abyss ? 'Reaparecerás en la baliza de rescate ' + (G.checkpoint.index + 1) + '.' : 'La ruta sigue abierta. Reaparecerás en la parada del tramo ' + tr + '.');
      if (s.practice) $('resultText').innerHTML += '<br><small>Práctica · el progreso y los récords de campaña se conservan.</small>';
      $('resultStars').innerHTML = '';
      $('resultItems').innerHTML = s.totalItems > 0 ? itemsList(s.items) : '';
      $('retry').textContent = G.checkpoint?.schoolFinal ? 'REINTENTAR DESDE CONSERJERÍA' : G.checkpoint?.abyss ? 'REINTENTAR DESDE LA BALIZA ' + (G.checkpoint.index + 1) : 'REINTENTAR DESDE LA PARADA ' + tr;
      if ($('postCredits')) $('postCredits').hidden = true;
      if ($('rollCredits')) $('rollCredits').hidden = true;   // V60: los créditos solo tras la última misión
      $('retry').dataset.mode = 'retry';
      show('result');
    }
    const STAR_STEP = 0.32;   // V63.6: segundos entre estrella y estrella en el resultado
    const starsHtml = (n) => [0, 1, 2].map((i) => '<span class="' + (i < n ? 'on pop' : 'pop off') + '" style="animation-delay:' + (0.35 + i * STAR_STEP).toFixed(2) + 's">★</span>').join('');
    function showVictory(e) {
      const s = e.summary;
      const nextButton = $('nextSchoolMission');
      const next = e.nextMission === 'calzada' ? CHASE : MISSIONS[e.nextMission];
      nextButton.hidden = !next;
      $('retry').classList.toggle('secondary', !!(next || e.postCredits)); // V58.8.43: una sola acción principal (CONTINUAR o la escena post-créditos)
      if (next) {
        nextButton.dataset.mission = String(e.nextMission);
        delete nextButton.dataset.tramo;
        nextButton.textContent = 'CONTINUAR · ' + missionName(next);
      }
      $('retry').dataset.mission=String(e.mission ?? MENU[selMission].start);
      delete $('retry').dataset.tramo;
      $('resultTag').textContent = e.mission === 0 ? 'ESCUELA BENITO JUÁREZ · RUTA 6' : (e.mission === 'huentitan' ? 'BARRANCA DE HUENTITÁN · GUADALAJARA' : e.mission === 'metro_l3' ? 'METRO LÍNEA 3 · MI TREN' : (MISSIONS[e.mission]?.label || 'TERMINAL ARCADAS · RUTA 6'));
      $('resultTitle').innerHTML = e.mission===0?'¡ESCUELA<br><span>SUPERADA!</span>':e.mission==='huentitan'?'¡BARRANCA<br><span>SUPERADA!</span>':e.mission==='metro_l3'?'¡METRO L3<br><span>SUPERADO!</span>':e.ending.title;
      const vCells = [
        ['TIEMPO', fmtTime(s.time) + (e.newTime ? ' ★' : ''), e.newTime ? 'hi' : ''],
        ['PUNTOS', s.score + (e.newScore ? ' ★' : ''), e.newScore ? 'hi' : ''],
        ['CRISTALES', s.gems + ' ◆', 'gem'],
        ['ENEMIGOS', s.kills]
      ];
      if (s.totalBosses > 0) vCells.push(['JEFES', s.bosses + '/' + s.totalBosses]);
      if (s.totalSecrets) vCells.push(['ZONA SECRETA', s.secrets ? 'SÍ' : 'NO']);
      $('resultText').innerHTML = esc(e.mission===0?'Sofía, Luna y Morita cruzaron el portón y alcanzaron la Ruta 6. El viaje continúa por Guadalajara.':e.ending.text) + statGrid(vCells) + (s.practice ? '<small>Práctica · el progreso y los récords de campaña se conservan.</small>' : s.relaxed ? '<small>Modo relajado activo: los récords cuentan igual, pero sin perder vidas.</small>' : '') + (e.fullRun ? '' : '<br><small>Empezaste en un tramo intermedio: el mejor tiempo solo cuenta desde el tramo 1.</small>');
      // V63.6: las estrellas ganadas aparecen una por una (main.js toca una nota por cada una con el mismo ritmo).
      $('resultStars').innerHTML = starsHtml(e.stars);
      // V58 · Llaves USB (los seis objetos) y escena post-créditos.
      const keysLine = '<br><b>LLAVES USB RECUPERADAS: ' + (e.keys || 0) + ' / ' + (e.totalKeys || 6) + '</b>' +
        (e.postCredits ? ' · ¡ESCENA POST-CRÉDITOS DESBLOQUEADA!' : e.lastMission ? ' · Reúne las seis para ver la escena final.' : '') +
        // V58.8.38: dónde quedó cada llave que falta (cuarto secreto de esa parada).
        (e.missingKeys && e.missingKeys.length ? '<br><small>Faltan: ' + e.missingKeys.map((k) => esc(k.name.toLowerCase()) + ' (' + esc(k.world.replace(/^MISIÓN \d+ · /, '').toLowerCase()) + ', parada ' + k.tramo + ')').join(' · ') + '. Están en los cuartos secretos.</small>' : '');
      const cs = s.contracts, contractLine = cs && cs.total ? '<br><b>MISIONES CUMPLIDAS: ' + cs.main + ' / ' + cs.total + ' · OPCIONALES: ' + cs.bonus + ' / ' + cs.total +
        (cs.retoTotal ? ' · RETOS ◆ ' + cs.reto + ' / ' + cs.retoTotal : '') + '</b>' : '';   // V70
      const ob = e.parafallsObby;
      const obbyLine = ob ? '<br><b>DESAFÍO OBBY BLOX (' + ob.obbyRank + ' · ' + ob.pct + '%):</b> Balizas ' + ob.beaconsLit + '/' + ob.beaconsTotal + ' · Aros ' + ob.ringsGot + '/' + ob.ringsTotal + ' · Cajas ' + ob.dropsOpen + '/' + ob.dropsTotal + ' · Talleres ' + ob.buildsDone + '/3' + (ob.bestStreak >= 2 ? ' · Racha máx. ' + ob.bestStreak : '') : '';
      const eo = e.espacialOrbital;
      const orbitalLine = eo ? '<br><b>DESAFÍO ORBITAL (' + eo.rank + ' · ' + eo.pct + '%):</b> Células ' + eo.cellsGot + '/' + eo.cellsTotal + ' · Aros ' + eo.ringsHit + '/' + eo.ringsTotal + ' · Antenas ' + eo.satsActive + '/' + eo.satsTotal + (eo.meteorsParried ? ' · Meteoritos ' + eo.meteorsParried : '') + (eo.maxStreak >= 2 ? ' · Racha máx. ' + eo.maxStreak : '') : '';
      const ep = e.escuelaPosada;
      const posadaLine = ep ? '<br><b>DÍA DE CLASES Y POSADA (' + ep.rank + ' · ' + ep.pct + '%):</b> Boleta <b>' + esc(ep.gradeLabel || 'B') + '</b> · Clases ' + (ep.classesDone | 0) + '/' + (ep.classesTotal || 6) + ' · Tareas ' + (ep.assignmentsGot | 0) + '/' + (ep.assignmentsTotal || 9) + ' · Lab ' + (ep.labsDone | 0) + '/' + (ep.labsTotal || 3) + ' · Piñatas ' + ep.pinatasBroken + '/' + ep.pinatasTotal + ' · Casilleros ' + ep.lockersOpened + '/' + ep.lockersTotal + (ep.maxStreak >= 2 ? ' · Racha máx. ' + ep.maxStreak : '') : '';
      const gt = e.guadalajaraTapatio;
      const tapatioLine = gt ? '<br><b>RUTA TAPATÍA (' + gt.rank + ' · ' + gt.pct + '%):</b> Actos ' + (gt.acts || 0) + '/' + (gt.actsTotal || 5) + (gt.routeComplete ? ' · RUTA 6 REACTIVADA' : '') + ' · Tejuinos ' + gt.stallsGot + '/' + gt.stallsTotal + ' · Mariachis ' + gt.mariachisPlayed + '/' + gt.mariachisTotal + ' · Paradas R6 ' + gt.stopsChecked + '/' + gt.stopsTotal + (gt.cratesSmashed ? ' · Huacales ' + gt.cratesSmashed : '') + (gt.maxStreak >= 2 ? ' · Racha máx. ' + gt.maxStreak : '') : '';
      const sa = e.submarinoAbisal;
      const abisalLine = sa ? '<br><b>AVENTURA ABISAL (' + sa.rank + ' · ' + sa.pct + '%):</b> Perlas ' + sa.pearlsGot + '/' + sa.pearlsTotal + ' · Aros ' + sa.ringsHit + '/' + sa.ringsTotal + ' · Cofres ' + sa.chestsOpened + '/' + sa.chestsTotal + (sa.conchesBlown ? ' · Caracolas ' + sa.conchesBlown : '') + (sa.maxStreak >= 2 ? ' · Racha máx. ' + sa.maxStreak : '') : '';
      const hm = e.huentitanMetro;
      const hmLine = hm ? (hm.mode === 'huentitan'
        ? '<br><b>BARRANCA DE HUENTITÁN (Rango ' + hm.rank + '):</b> Miradores ' + hm.miradores + '/' + hm.miradoresTotal + ' · Pitayas ' + hm.pitayas + '/' + hm.pitayasTotal + ' · Tótems ' + hm.totems + '/' + hm.totemsTotal + (hm.maxStreak >= 2 ? ' · Racha máx. ' + hm.maxStreak : '')
        : '<br><b>METRO LÍNEA 3 (Rango ' + hm.rank + '):</b> Torniquetes ' + hm.turnstiles + '/' + hm.turnstilesTotal + ' · Señales ' + hm.signals + '/' + hm.signalsTotal + ' · Boletos ' + hm.tickets + '/' + hm.ticketsTotal + (hm.maxStreak >= 2 ? ' · Racha máx. ' + hm.maxStreak : '')) : '';
      const rankLine = e.rank ? '<br><span class="rankBadge r' + e.rank + '">' + e.rank + '</span> <b>CALIFICACIÓN ' + e.rank + '</b>' + (e.rankNew ? ' · ¡NUEVO RÉCORD!' : e.fullRun ? '' : ' <small>(solo cuenta desde la parada 1)</small>') : '';
      const bankLine = e.bank != null ? '<br><small>+' + (e.banked | 0) + ' cristales al banco · total ' + e.bank + ' ◆ (gástalos en 🛒 MEJORAS)</small>' : '';
      $('resultText').innerHTML += (e.mission===0?'<br><b>INTERIORES EXPLORADOS: '+s.schoolRooms+'/'+s.schoolTotalRooms+' · OBJETOS: '+s.items.length+'/'+s.totalItems+'</b>':'')+posadaLine+tapatioLine+abisalLine+hmLine+obbyLine+orbitalLine+keysLine+contractLine+rankLine+bankLine+achLine(e.achievements);
      $('resultItems').innerHTML = s.totalItems > 0 ? itemsList(s.items) : '';
      $('retry').textContent = 'JUGAR OTRA VEZ';
      $('retry').dataset.mode = 'again';
      let pc = $('postCredits');
      if (!pc) { pc = document.createElement('button'); pc.id = 'postCredits'; pc.className = 'primary'; pc.textContent = '▶ ESCENA POST-CRÉDITOS'; $('retry').before(pc); pc.onclick = () => { cb.click(); cb.epilogue && cb.epilogue(); }; }
      pc.hidden = !e.postCredits;
      // V60: al terminar la última misión, primero los créditos (al final ofrecen la escena post-créditos).
      let rc = $('rollCredits');
      if (!rc) { rc = document.createElement('button'); rc.id = 'rollCredits'; rc.className = 'primary'; rc.textContent = '▶ CRÉDITOS'; $('retry').before(rc); }
      rc.onclick = () => { cb.click(); showCredits({ from: 'result', postCredits: !!e.postCredits }); };
      rc.hidden = !e.lastMission;
      if (e.lastMission) pc.hidden = true;
      show('result');
    }
    /** V60: logros que se desbloquearon con este resultado. */
    function achLine(list) {
      if (!list || !list.length) return '';
      return '<br><span class="achLine">🏆 ' + (list.length === 1 ? 'LOGRO NUEVO' : list.length + ' LOGROS NUEVOS') + ': ' + list.map((a) => esc(a.icon + ' ' + a.name)).join(' · ') + '</span>';
    }

    /** V58.9 · Resultado de LA CALZADA (perder: reintentar desde el tramo; ganar: continuar al submarino). */
    function showChaseResult(e) {
      const s = e.stats || {}, SEC = NS.Chase.SECTIONS;
      const nextButton = $('nextSchoolMission');
      const cGrid = statGrid([
        ['TIEMPO', fmtTime(s.t || 0)],
        ['PUNTOS', s.score || 0, 'hi'],
        ['DERRIBOS', s.takedowns || 0],
        ['SALTOS', s.jumps || 0],
        ['CRISTALES', (s.gems || 0) + ' ◆', 'gem']
      ]);
      if (e.won) {
        nextButton.hidden = false; nextButton.dataset.mission = '2'; delete nextButton.dataset.tramo; nextButton.textContent = 'CONTINUAR · EL SUBMARINO';
        $('retry').classList.add('secondary');
        $('resultTag').textContent = 'MISIÓN ESPECIAL · LA CALZADA';
        $('resultTitle').innerHTML = '¡CALZADA<br><span>SUPERADA!</span>';
        $('resultText').innerHTML = esc('El Maestro Enojón se quedó sin moto, la Señora de la Cuchara sin scooter, el tráiler de Los Zopilotes quedó atrás y la moto de mamá voló sobre la barranca. La corriente de la presa llevó a Sofía, Luna y Morita hasta el mar.') + cGrid +
          (e.best && e.best.bestTime ? '<small>Mejor tiempo completo ' + fmtTime(e.best.bestTime) + ' · récord ' + (e.best.bestScore || 0) + ' pts</small>' : '') +
          (e.bank != null ? (e.best && e.best.bestTime ? '<br>' : '') + '<small>+' + (e.banked|0) + ' cristales al banco · total ' + (e.bank|0) + ' ◆</small>' : '') +
          (s.practice ? '<br><small>Práctica · el progreso y los récords de campaña se conservan.</small>' : '');
        $('resultStars').innerHTML = starsHtml(e.stars || 1);
        $('retry').textContent = 'JUGAR OTRA VEZ'; $('retry').dataset.mode = 'again'; $('retry').dataset.mission = 'calzada'; delete $('retry').dataset.tramo;
        if (e.rank) $('resultText').innerHTML += '<br><span class="rankBadge r' + e.rank + '">' + e.rank + '</span> <b>CALIFICACIÓN ' + e.rank + '</b>'; else if (!s.practice && s.startSection>0) $('resultText').innerHTML += '<br><small>Calificación solo desde el tramo 1.</small>';
        $('resultText').innerHTML += achLine(e.achievements);
      } else {
        nextButton.hidden = true;
        $('retry').classList.remove('secondary');
        const why = { traffic: 'Chocaste con el tráfico', barrier: 'Te estrellaste contra una valla', ram: 'Una patrulla te embistió', crash: 'Te cerraron el paso', gap: 'Caíste a la zanja', crate: 'Una caja del tráiler te detuvo', barrel: 'Un barril de Los Zopilotes te detuvo', spikes: 'Las tachuelas te poncharon la llanta', truck: 'Chocaste con el tráiler blindado', piedra: 'Una piedra del niño te detuvo', regla: 'El Maestro te alcanzó con la regla', dash: 'El Maestro te embistió', caballito: 'El Maestro te cayó encima en caballito', cuchara: 'La Señora de la Cuchara te alcanzó con su cuchara', scooter: 'La Señora de la Cuchara te embistió con su scooter', salto: 'La Señora de la Cuchara te cayó encima con su scooter' }[e.reason] || 'La moto ya no aguanta';
        $('resultTag').textContent = 'LA CALZADA · TRAMO ' + ((s.section | 0) + 1) + ' · ' + (SEC[s.section | 0] ? SEC[s.section | 0].title : '');
        $('resultTitle').innerHTML = '¡TE<br><span>DETUVIERON!</span>';
        $('resultText').innerHTML = esc(why + '.') + cGrid + (e.bank != null && e.banked ? '<small>+' + (e.banked|0) + ' cristales ya depositados al banco · total ' + (e.bank|0) + ' ◆</small><br>' : '') + 'Reaparecerás al inicio del tramo ' + ((e.section | 0) + 1) + ' con la moto reparada.';
        $('resultStars').innerHTML = '';
        $('retry').textContent = 'REINTENTAR DESDE EL TRAMO ' + ((e.section | 0) + 1); $('retry').dataset.mode = 'retry';
      }
      $('resultItems').innerHTML = '';
      if ($('postCredits')) $('postCredits').hidden = true;
      if ($('rollCredits')) $('rollCredits').hidden = true;
      show('result');
    }

    /** V60.7 · Resultado de PISTA DE CROSS (terracería, montañas de tierra y trucos). */
    function showCrossResult(e) {
      const s = e.stats || {}, TR = NS.Motocross ? NS.Motocross.TRACKS : [];
      const cur = TR[s.track | 0] || { title: s.trackTitle || 'PISTA DE CROSS' };
      const nextTrack = e.nextTrack != null && TR[e.nextTrack] ? TR[e.nextTrack] : null;
      const nextMission = e.nextMission === 'puente_grande';
      const nextButton = $('nextSchoolMission');
      const xGrid = statGrid([
        ['POSICIÓN', (s.place || 1) + '.º / 4', (s.place || 1) === 1 ? 'hi' : ''],
        ['TIEMPO', fmtTime(s.t || 0)],
        ['PUNTOS', s.score || 0, 'hi'],
        ['TRUCOS', (s.tricks || 0) + ' (' + (s.flips || 0) + ' giros)'],
        ['AROS / REBASES', (s.gatesHit || 0) + ' / ' + (s.overtakes || 0)],
        ['CRISTALES', (s.gems || 0) + ' ◆', 'gem']
      ]);
      if (e.won) {
        nextButton.hidden = !nextTrack && !nextMission;
        if (nextTrack) {
          nextButton.dataset.mission = 'motocross';
          nextButton.dataset.tramo = String(e.nextTrack);
          nextButton.textContent = 'SIGUIENTE PISTA · ' + nextTrack.title;
        } else if (nextMission) {
          nextButton.dataset.mission = 'puente_grande';
          delete nextButton.dataset.tramo;
          nextButton.textContent = 'CONTINUAR · PUENTE GRANDE: SOBREVIVE';
        }
        $('retry').classList.toggle('secondary', !!nextTrack || nextMission);
        $('resultTag').textContent = 'PISTA DE CROSS · ' + cur.title;
        $('resultTitle').innerHTML = '¡META<br><span>DE CROSS!</span>';
        $('resultText').innerHTML = esc('¡Gran exhibición de terracería! Sofía, Luna y Morita dominaron las montañas de tierra y terminaron ' + (s.place || 1) + '.º de 4 en la meta.') +
          xGrid +
          (s.podiumBonus ? '<b>BONO DE PODIO: +' + s.podiumBonus + ' PTS</b> · ' : '') +
          (s.bestCombo ? '<b>MEJOR COMBO AÉREO: ' + s.bestCombo + ' PTS</b>' : '') +
          (s.mission ? '<br><b>' + (s.missionComplete ? '✓ DESAFÍO COMPLETADO: ' : 'DESAFÍO: ') + esc(s.mission.label) + ' · ' + (s.missionProgress | 0) + '/' + (s.mission.target | 0) + (s.missionComplete ? ' · +' + (s.missionBonus | 0) + ' pts' : '') + '</b>' : '') +
          (e.rank ? '<br><span class="rankBadge r' + e.rank + '">' + e.rank + '</span> <b>CALIFICACIÓN ' + e.rank + '</b>' : '') +
          (e.banked != null ? '<br><small>+' + (e.banked | 0) + ' cristales al banco · total ' + (e.bank | 0) + ' ◆' +
            (s.retoReward ? ' · ◆ desafío de pista +' + s.retoReward : '') +
            (s.depositReduced ? ' · depósito reducido por repetición' : '') + '</small>' : '') +
          (s.practice ? '<br><small>Práctica · el progreso y los récords se conservan.</small>' : '');
        $('resultStars').innerHTML = starsHtml(e.stars || 1);
        $('retry').textContent = 'CORRER ESTA PISTA OTRA VEZ';
        $('retry').dataset.mode = 'again'; $('retry').dataset.mission = 'motocross'; $('retry').dataset.tramo = String(s.track | 0);
      } else {
        nextButton.hidden = true;
        $('retry').classList.remove('secondary');
        $('resultTag').textContent = 'PISTA DE CROSS · ' + cur.title;
        $('resultTitle').innerHTML = '¡CAÍDA<br><span>EN TIERRA!</span>';
        $('resultText').innerHTML = esc('Se agotaron los cascos en las montañas de terracería. Equilibra la moto antes de aterrizar y aprovecha el nitro antes de cada rampa.') +
          xGrid + 'Volverás al último punto de control con la moto lista.';
        $('resultStars').innerHTML = '';
        $('retry').textContent = 'REINTENTAR DESDE EL CHECKPOINT';
        $('retry').dataset.mode = 'retry';
      }
      $('resultItems').innerHTML = '';
      if ($('postCredits')) $('postCredits').hidden = true;
      if ($('rollCredits')) $('rollCredits').hidden = true;
      show('result');
    }

    /* ---------- V60 · Progreso: porcentaje, estadísticas y logros ---------- */
    const fmtPlayed = (t) => { const m = Math.floor((t || 0) / 60), h = Math.floor(m / 60); return h ? h + ' h ' + String(m % 60).padStart(2, '0') + ' min' : m ? m + ' min' : 'menos de 1 min'; };
    function showProgress() {
      const PR = NS.Progress, save = cb.getSave && cb.getSave();
      if (!PR || !save) return;
      PR.ensure(save);
      const c = PR.completion(save), st = save.stats, ch = save.chase || {};
      $('progPct').textContent = c.pct + ' %';
      $('progPctBar').style.width = c.pct + '%';
      $('progParts').innerHTML = c.parts.map((q) => '<li class="' + (q.have >= q.of ? 'full' : '') + '"><b>' + q.have + ' / ' + q.of + '</b><span>' + esc(q.label) + '</span></li>').join('');
      const rows = [['TIEMPO JUGADO', fmtPlayed(st.time)], ['ENEMIGOS', st.kills], ['JEFES', st.bosses], ['CRISTALES AL BANCO', st.gems + ' ◆'],
        ['AYUDAS DE LAS GATAS', st.cats], ['DERRIBOS', st.takedowns], ['CAÍDAS', st.deaths], ['LLEGADAS', (save.wins | 0) + (ch.wins | 0)],
        ['RÉCORD', (save.bestScore | 0) + ' pts'], ['MEJOR TIEMPO', save.bestTime ? fmtTime(save.bestTime) : '—']];
      const ranks = PR.ORDER.map((id) => { const r = save.ranks && save.ranks[id]; return '<span class="progRank" title="' + esc(worldNames[id]) + '"><span class="rankBadge' + (r ? ' r' + r : '') + '">' + (r || '–') + '</span>' + esc(worldNames[id].replace(/^(LA|EL|LAS|LOS) /, '')) + '</span>'; }).join('');
      $('progStats').innerHTML = rows.map(([k, v]) => '<div><dt>' + esc(k) + '</dt><dd>' + esc(String(v)) + '</dd></div>').join('') +
        '<div class="progRanks"><dt>MEJOR CALIFICACIÓN DE CADA MUNDO</dt><dd>' + ranks + '</dd></div>';
      const got = PR.ACHIEVEMENTS.filter((a) => save.ach[a.id]).length;
      $('progAchCount').textContent = got + ' / ' + PR.ACHIEVEMENTS.length;
      $('achGrid').innerHTML = PR.ACHIEVEMENTS.map((a) => {
        const on = !!save.ach[a.id], q = PR.progressOf(save, a);
        const bar = !on && q.of ? '<i class="achBar"><i style="width:' + Math.round((100 * q.have) / q.of) + '%"></i></i><em>' + q.have + ' / ' + q.of + '</em>' : '';
        return '<li class="ach' + (on ? ' on' : '') + '"><span class="achIcon" aria-hidden="true">' + a.icon + '</span><span class="achInfo"><b>' + esc(a.name) + '</b><small>' + esc(a.text) + '</small>' + bar + '</span>' +
          '<span class="achState">' + (on ? '✓' : '') + '</span></li>';
      }).join('');
      show('progressPanel');
    }

    /* ---------- V60 · Créditos (rodillo que sube solo; SALTAR en todo momento) ---------- */
    let creditsFrom = 'menu', creditsY = 0, creditsEnd = 0, creditsDone = false, creditsPost = false;
    const reducedMotion = () => !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const CREDIT_BOSSES = [
      ['LA ESCUELA', 'PERRO FURIOSO · CHILE DE LA SECUNDARIA · EL MAESTRO ENOJÓN'],
      ['GUADALAJARA', 'EL DUEÑO DEL PERRO · MURCIÉLAGO CAPITÁN · CHILE DEL TENDEDERO · PALOMA JEFA · PERRO BRAVO DE ZAPOPAN · RATA DE LAS ARCADAS · RATA DEL TÚNEL · PERRO DEL MERCADO · GUARDIÁN DEL PARQUE · MURCIÉLAGO DEL CALLEJÓN · PALOMA DEL ANDÉN · MURCIÉLAGO DE LA BARRANCA · GUARDIÁN DE LAS JACARANDAS'],
      ['LA CALZADA', 'EL MAESTRO ENOJÓN EN SU MOTO ROJA · LA SEÑORA DE LA CUCHARA · EL TRÁILER BLINDADO DE LOS ZOPILOTES'],
      ['EL SUBMARINO', 'POSEIDÓN, REY DEL MAR · PULPO REY DEL ABISMO (SECRETO)'],
      ['EL ESPACIO', 'EMPERADOR MARCIANO · MARCIANO COMANDANTE (SECRETO)']
    ];
    function creditsHTML() {
      const sec = (title, lines) => '<section><h3>' + esc(title) + '</h3>' + lines.map((l) => '<p>' + esc(l) + '</p>').join('') + '</section>';
      // Personas: solo las que el autor haya escrito en CONFIG.credits (vacío a propósito: no se inventan nombres).
      const people = (C.credits || []).map((r) => ({ role: r && r.role, names: ((r && r.names) || []).map((n) => String(n).trim()).filter(Boolean) })).filter((r) => r.role && r.names.length);
      const worlds = MENU.map((E) => worldNames[E.M.id] + ' · ' + E.M.levels.length + (E.M.special ? ' TRAMOS' : E.M.levels.length === 1 ? ' PARADA' : ' PARADAS'));
      return '<div class="crLogo"><span>¡SE ME FUE</span> <span>EL CAMIÓN!</span></div><p class="crSub">LA AVENTURA DE SOFÍA, LUNA Y MORITA</p>' +
        people.map((r) => sec(r.role, r.names)).join('') +
        sec('IDEA Y DIRECCIÓN', ['STOKER']) +
        sec('PROTAGONISTAS', ['SOFÍA', 'LUNA Y MORITA, SUS GATITAS']) +
        sec('LA TOXIFAMILIA', ['DOÑA TÓXICA', 'PAPITO ESTOKER']) +
        '<section><h3>JEFES</h3>' + CREDIT_BOSSES.map(([w, b]) => '<p><b>' + esc(w) + '</b><br>' + esc(b) + '</p>').join('') + '</section>' +
        sec('LOS MUNDOS', worlds) +
        sec('MÚSICA DEL MUNDO MARINO', ['«CHINOS DE SEDA», APORTADA POR EL AUTOR']) +
        sec('ARTE APORTADO POR EL AUTOR', ['LA SOFÍA CÚBICA DE LAS CASCADAS', 'SOFÍA EN LA MOTO AZUL', 'LAS 30 POSES DE DOÑA TÓXICA', 'EL GUION DE LA TOXIFAMILIA · ARCHIVO 01']) +
        '<div class="crEnd">GRACIAS POR JUGAR</div>' +
        '<p class="crMeta">EDICIÓN PREMIUM · V62.2.0</p>';
    }
    function showCredits(o = {}) {
      creditsFrom = o.from || 'menu'; creditsPost = !!o.postCredits; creditsDone = false; creditsY = 0;
      $('creditsRoll').innerHTML = creditsHTML();
      $('creditsNext').hidden = true; $('creditsBack').textContent = 'SALTAR';
      show('credits');
      const vp = $('creditsViewport'), roll = $('creditsRoll');
      if (reducedMotion()) { roll.style.transform = 'none'; finishCredits(); return; }
      creditsEnd = roll.scrollHeight + vp.clientHeight;
      roll.style.transform = 'translate3d(0,' + vp.clientHeight + 'px,0)';
    }
    /** Hasta dónde sube el rodillo: se detiene con «GRACIAS POR JUGAR» al centro (se recalcula si cambia el tamaño). */
    function creditsStop(h) {
      const end = $('creditsRoll').querySelector('.crEnd');
      return end ? h / 2 + end.offsetTop + end.offsetHeight / 2 : creditsEnd;
    }
    function tickCredits(dt) {
      if (creditsDone) return;
      const vp = $('creditsViewport'), h = vp.clientHeight || 400, stop = creditsStop(h);
      creditsY = Math.min(stop, creditsY + dt * Math.max(36, h / 11));
      $('creditsRoll').style.transform = 'translate3d(0,' + Math.round(h - creditsY) + 'px,0)';
      if (creditsY >= stop) finishCredits();
    }
    /** SALTAR: si después viene la escena post-créditos, salta al final del rodillo (no la pierde); si no, sale. */
    function skipCredits() {
      if (creditsDone || !creditsPost) { leaveCredits(); return; }
      const vp = $('creditsViewport'), h = vp.clientHeight || 400;
      creditsY = creditsStop(h);
      if (!reducedMotion()) $('creditsRoll').style.transform = 'translate3d(0,' + Math.round(h - creditsY) + 'px,0)';
      finishCredits();
    }
    function finishCredits() {
      creditsDone = true;
      $('creditsBack').textContent = creditsFrom === 'progress' ? 'VOLVER A PROGRESO' : 'VOLVER AL MENÚ';
      $('creditsNext').hidden = !creditsPost;
      if (keyMode) focusPrimary('credits');
    }
    function leaveCredits() {
      if (creditsFrom === 'progress') showProgress();
      else cb.menu();
    }

    /* ---------- V60 · Pantalla de título ---------- */
    function titleProgress(frac) { const bar = $('titleBar'); if (bar) bar.style.width = Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%'; }
    function titleReady() {
      const b = $('titleStart'); if (!b) return;
      b.disabled = false; b.textContent = '▶  TOCA PARA EMPEZAR';
      const t = $('title'); if (t && t.classList) t.classList.add('ready');
      if (activePanel === 'title' && keyMode) focusPrimary('title');
    }

    function setLoading(text, ready) {
      const b = $('start'); b.textContent = text; b.disabled = !ready;
      playable = !!ready && text === 'JUGAR HISTORIA';
      paintStart();
      if (ready && activePanel === 'menu' && keyMode) focusPrimary('menu'); // el menú se muestra antes de terminar de cargar
    }

    /* ---------- Cableado de botones ---------- */
    function bind() {
      $('start').onclick = () => playSelected();
      if ($('titleVersion')) $('titleVersion').textContent = 'V' + C.version + ' · EDICIÓN CONSOLA 4K ULTRA';
      // V62 · Respaldo de partida: exporta un JSON o carga el de otro dispositivo.
      if ($('optExport')) $('optExport').onclick = () => { cb.click(); if (cb.exportSave) cb.exportSave(); };
      if ($('optImport')) $('optImport').onclick = () => { cb.click(); const f = $('optImportFile'); if (f) f.click(); };
      if ($('optImportFile')) $('optImportFile').onchange = (e) => {
        const file = e.target.files && e.target.files[0];
        if (file && cb.importSave) cb.importSave(file);
        e.target.value = '';
      };
      // V60 · logros, créditos y título.
      if ($('btnProgress')) $('btnProgress').onclick = () => { cb.click(); if (cb.duck) cb.duck(true); showProgress(); };
      if ($('progressBack')) $('progressBack').onclick = () => { (cb.back ? cb.back : cb.click)(); if (cb.duck) cb.duck(false); cb.menu(); };
      if ($('btnCredits')) $('btnCredits').onclick = () => { cb.click(); showCredits({ from: 'progress' }); };
      if ($('creditsBack')) $('creditsBack').onclick = () => { (cb.back ? cb.back : cb.click)(); skipCredits(); };
      if ($('creditsNext')) $('creditsNext').onclick = () => { cb.click(); cb.epilogue && cb.epilogue(); };
      if ($('titleStart')) $('titleStart').onclick = (ev) => { if (ev && ev.stopPropagation) ev.stopPropagation(); if (cb.titleStart) cb.titleStart(); };
      if ($('title')) $('title').onclick = () => { const b = $('titleStart'); if (b && !b.disabled && cb.titleStart) cb.titleStart(); };
      // V58: VER CINEMÁTICA reproduce el prólogo ARCHIVO 01 (si no está disponible, la cinemática anterior).
      // V60.3: PELÍCULA pasa toda la historia de corrido (V60.2 abría una lista de capítulos; antes, HISTORIA pasaba
      // el prólogo y empezaba el juego).
      $('btnStory').onclick = () => { cb.click(); if (cb.cine) cb.cine(); else if (!(cb.story && cb.story())) showCinematic(null); };
      $('cineCardNext').onclick = () => { cb.click(); cineCardGo(); };
      $('cineCardExit').onclick = () => { (cb.back ? cb.back : cb.click)(); cineCardQuit(); };
      $('btnHowto').onclick = () => { cb.click(); if (cb.duck) cb.duck(true); show('guide'); };
      $('guideBack').onclick = () => { (cb.back ? cb.back : cb.click)(); if (cb.duck) cb.duck(false); cb.menu(); };
      $('guidePlay').onclick = () => { cb.click(); if (cb.duck) cb.duck(false); playSelected(); };
      $('cineNext').onclick = () => { cb.click(); cinematicNext(); };
      $('cineSkip').onclick = () => { (cb.back ? cb.back : cb.click)(); cinematicFinish(); };
      $('bossCineNext').onclick = () => { cb.click(); bossCinematicNext(); };
      $('bossCineSkip').onclick = () => { (cb.back ? cb.back : cb.click)(); bossCinematicFinish(); };
      $('introNext').onclick = () => { cb.click(); introNext(); };
      $('introSkip').onclick = () => { (cb.back ? cb.back : cb.click)(); introSkip(); };
      // Tocar la pantalla (fuera de los botones) avanza/salta la cinemática.
      const tapAdvance = (panelId, fn) => {
        const el = $(panelId);
        if (!el) return;
        el.addEventListener('pointerdown', (e) => {
          if (e.target.closest('button')) return; // deja que el botón haga lo suyo
          e.preventDefault(); cb.click(); fn();
        });
      };
      tapAdvance('cinematic', cinematicNext);
      tapAdvance('bossCinematic', bossCinematicNext);
      tapAdvance('intro', introNext);
      $('optDiff').onclick = () => cb.option('difficulty');
      // V50: panel de opciones completo (desde el menú y desde la pausa).
      $('btnOptions').onclick = () => { cb.click(); if (cb.duck) cb.duck(true); showOptions('menu'); };
      if ($('btnShop')) $('btnShop').onclick = () => { cb.click(); if (cb.duck) cb.duck(true); showShop(); };
      if ($('shopBack')) $('shopBack').onclick = () => { (cb.back ? cb.back : cb.click)(); if (cb.duck) cb.duck(false); cb.menu(); };
      $('poptMore').onclick = () => { cb.click(); showOptions('pausePanel'); };
      $('optBack').onclick = () => { (cb.back ? cb.back : cb.click)(); if (optReturn === 'menu' && cb.duck) cb.duck(false); show(optReturn); if (optReturn === 'menu' && cb.opcionesListas) cb.opcionesListas(); };
      for (const b of document.querySelectorAll('#optionsPanel [data-opt]')) b.onclick = () => cb.option(b.dataset.opt);
      $('optReset').onclick = () => {
        const now = Date.now();
        if (now - resetArmed < 4000) { resetArmed = 0; $('optReset').textContent = 'BORRAR PROGRESO'; cb.resetProgress(); return; }
        resetArmed = now; $('optReset').textContent = '¿SEGURO? TOCA OTRA VEZ PARA BORRAR';
      };
      for (const pre of ['', 'p']) {
        if ($(pre + 'optMusic')) $(pre + 'optMusic').onclick = () => cb.option('music');
        if ($(pre + 'optSfx')) $(pre + 'optSfx').onclick = () => cb.option('sfx');
        if ($(pre + 'optVib')) $(pre + 'optVib').onclick = () => cb.option('vib');
      }
      $('pause').onclick = () => cb.togglePause();
      $('resumeBtn').onclick = () => cb.togglePause();
      $('restartBtn').onclick = () => cb.retryFromCheckpoint();
      $('quitBtn').onclick = () => { (cb.back ? cb.back : cb.click)(); cb.menu(); };
      $('nextSchoolMission').onclick = () => { cb.click(); cb.start(missionArg($('nextSchoolMission').dataset.mission), Number($('nextSchoolMission').dataset.tramo) || 0); };
      $('retry').onclick = () => ($('retry').dataset.mode === 'again' ? cb.start(missionArg($('retry').dataset.mission ?? MENU[selMission].start), Number($('retry').dataset.tramo) || 0) : cb.retry());
      $('back').onclick = () => { (cb.back ? cb.back : cb.click)(); cb.menu(); };
    }
    bind();

    /* V51 · Respaldo de toques. En Chromium/Android, un toque que llega poco después de un arrastre (soltar el
       joystick y tocar PAUSA, o REINTENTAR justo al morir) puede no generar `click`: el detector de gestos lo usa
       para "frenar" el gesto anterior (medido en QA: se perdía hasta ~400 ms después de un deslizamiento).
       Si un botón de la interfaz recibe un toque limpio (pointerdown + pointerup sin moverse) y el click nativo
       no llega en 90 ms, se dispara aquí; un click nativo tardío se descarta para no activar dos veces.
       No interviene si un panel se estaba desplazando (ese toque sirve para frenar el desplazamiento) ni en los
       controles de juego (data-key), que ya actúan en pointerdown. */
    (function installTapFallback() {
      let down = null, lastScroll = -1e9, guardBtn = null, guardUntil = 0;
      const now = () => performance.now();
      document.addEventListener('scroll', () => { lastScroll = now(); }, true);
      document.addEventListener('click', (e) => {
        if (e.isTrusted && guardBtn && now() < guardUntil && guardBtn.contains(e.target)) { e.stopPropagation(); e.preventDefault(); guardBtn = null; }
      }, true);
      document.addEventListener('pointerdown', (e) => {
        guardBtn = null; // un toque nuevo: cualquier click posterior ya es suyo, no un duplicado del anterior
        const b = e.pointerType === 'touch' && e.target.closest ? e.target.closest('button') : null;
        down = b && !b.dataset.key ? { b, id: e.pointerId, x: e.clientX, y: e.clientY, scrolling: now() - lastScroll < 150 } : null;
      }, true);
      document.addEventListener('pointercancel', () => { down = null; }, true);
      document.addEventListener('pointerup', (e) => {
        const d = down; down = null;
        if (!d || e.pointerId !== d.id || d.scrolling || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
        let clicked = false;
        const mark = (ev) => { if (d.b.contains(ev.target)) clicked = true; };
        document.addEventListener('click', mark, true);
        setTimeout(() => {
          document.removeEventListener('click', mark, true);
          if (clicked || d.b.disabled || !d.b.isConnected || d.b.offsetParent === null || now() - lastScroll < 150) return;
          guardBtn = d.b; guardUntil = now() + 700;
          d.b.click();
        }, 90);
      }, true);
    })();

    return { STAR_STEP, bossCard, bossDown, showCineCard, achievement, menuNotice, placeToast, showProgress, showCredits, titleProgress, titleReady, show, toast, chapter, sign, itemCard, hurtFlash, tick, sueltaNivel, clearOverlays, hud, paintMenu, paintOpts, showIntro, showCinematic, showBossCinematic, bossCinematicIndex: kind => BOSS_CINEMATICS[kind]?.saveIndex, showOptions, bossCinematicActive: () => activePanel === 'bossCinematic', activePanel: () => activePanel, showGuide: () => show('guide'), showGameOver, showVictory, showChaseResult, showCrossResult, showShop, setLoading, setPlaying, fmtTime, paintPause, padNav, usingPad, goBack };
  }

  NS.UI = { createUI };
})(typeof globalThis !== 'undefined' ? globalThis : window);

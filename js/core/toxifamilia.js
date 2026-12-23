/* LA TOXIFAMILIA — manifiesto narrativo del modo historia.
   FUENTE (V58): «ARCHIVO 01: LA TOXI FAMILIA · EL PRÓLOGO A LA LEYENDA», guion v3.0 (Director's Cut, conexión de
   universos), entregado por el autor en el chat del proyecto. Se adapta escena por escena sin inventar diálogos:
   las frases entre comillas son las del guion. El PDF «La_Toxifamilia_Historia_Completa.pdf» sigue SIN transcribir
   (su enlace no deja leer las páginas); nada de aquí se le atribuye.
   Cada escena: id, tag, title, text, background (ruta o lista de rutas: varias capas CSS), durationMs, cast[], fx.
   cast: [{name, sprite, x (0-100), bottom (0-100), scale, entrance}]. fx: lluvia | monitores | hud | apagon | legend.
   La última escena del prólogo indica nextMission: {mission, tramo}. EPILOGUE es la escena post-créditos: solo se
   desbloquea al terminar el juego con las seis llaves (ver Game.finishVictory → postCredits).
   V58.2 · MARINO (llegada al mar): escenas con layout 'dialogo' (cuadro de diálogo arriba, líneas una por una con
   quién habla), fx en lista (recuerdo = tono sepia de memoria; burbujas) y reparto animado (ver validActor). */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};
  const ST = 'assets/player/sofia/', CAT = 'assets/companions/', CINE = 'assets/cinematica/';
  const GDL = 'assets/parallax/guadalajara/';
  // V58.8.40: Estoker y Doña Tóxica con su arte real (antes, siluetas SVG provisionales). Doña Tóxica: hoja del autor de
  // 30 poses, recortada en lienzos comunes con la cadera al centro y los pies en la misma línea (no saltan entre cuadros).
  const ESTOKER = { name: 'ESTOKER (FELIPE)', sprite: 'assets/cinematica/llegadas/estoker_original.webp', x: 28, bottom: 14, scale: 1.15, entrance: 'enter-left' };
  const TOX = 'assets/cinematica/toxica/toxica_';
  const TOX_PIE = [0, 1, 2, 3].map((i) => TOX + 'pie_0' + i + '.webp');          // reposo, reposo, parpadeo, sonrisa de medio lado
  const TOX_COMBO = [0, 1, 2, 3, 4, 5].map((i) => TOX + 'combo_0' + i + '.webp');  // guardia, patada alta, patada lateral, puñetazo, defensa, reposo
  const TOX_RETRATO = [TOX + 'retrato_00.webp', TOX + 'retrato_01.webp'];
  // De pie: reposo, una sonrisa con los ojos cerrados (en la hoja esa pose inclina la cabeza: se sostiene como gesto,
  // no como parpadeo rápido, que se vería como un tirón) y su sonrisa de medio lado.
  const TOX_REPOSO = [{ f: [0], ms: 2600 }, { f: [2], ms: 1100 }, { f: [1], ms: 2100 }, { f: [3], ms: 1900 }];
  const TOXICA = { name: 'DOÑA TÓXICA (VIRIDIANA)', frames: TOX_PIE, anim: TOX_REPOSO, loop: true, fitWidth: true, x: 74, bottom: 14, scale: 1.29, entrance: 'enter-right' };
  /** Doña Tóxica por radio: su retrato en la esquina mientras dura la llamada (se atenúa cuando habla otro). Los dos
      cuadros del retrato tienen la cabeza alineada (registro sobre el pelo), así el parpadeo no mueve la cabeza. */
  const TOXICA_RADIO = { name: 'DOÑA TÓXICA', voice: 'DOÑA TÓXICA', portrait: true, radio: true, label: false, frames: TOX_RETRATO,
    anim: [{ f: [0], ms: 3200 }, { f: [1], ms: 170 }], loop: true, x: 13, bottom: 0, scale: 1.0, entrance: 'enter-fade' };
  const SOFIA = (o) => Object.assign({ name: 'SOFÍA · LA NIÑA TÓXICA', sprite: ST + 'idle_01.png', x: 50, bottom: 16, scale: 1.2, entrance: 'enter-rise' }, o || {});
  const LUNA = (o) => Object.assign({ name: 'LUNA', sprite: CAT + 'luna.png', x: 22, bottom: 58, scale: 0.6, entrance: 'enter-left' }, o || {});
  const MORITA = (o) => Object.assign({ name: 'MORITA', sprite: CAT + 'morita.png', x: 80, bottom: 60, scale: 0.6, entrance: 'enter-right' }, o || {});
  /* V58.8.30 · En Guadalajara, la isla y el epílogo Sofía lleva su ropa de calle: la de la opción del menú (ORIGINAL o
     ROSA), igual que al jugar (Render.outfitFor). El uniforme solo en la escuela; el astronauta, en la Luna. */
  const RS = 'assets/player/variants/rosa/';
  const CALLE = (f) => ({ original: [ST + f + '.png'], rosa: [RS + f + '.png'] });

  const SCENES = [
    /* V58.6 · Apertura en penumbra: al principio solo se ven las dos siluetas, a contraluz de los monitores; luego
       hablan (subtítulos abajo) y quien habla se ilumina. Las frases son las del guion, partidas por oraciones. */
    { id: 'e1_sombras', tag: 'ARCHIVO 01 · GUADALAJARA · BASE DE LA TOXI FAMILIA', title: 'LA CUENTA REGRESIVA', layout: 'sombras', text: '',
      background: 'assets/scenes/generated/guadalajara_colonia_noche.webp', fx: ['monitores', 'niebla'], introMs: 3200,
      cast: [Object.assign({}, ESTOKER, { x: 32, bottom: 0, scale: 1.7, fitWidth: true, entrance: 'enter-fade', label: false, voice: 'ESTOKER' }),
        Object.assign({}, TOXICA, { x: 68, bottom: 0, scale: 1.8, entrance: 'enter-fade', label: false, voice: 'DOÑA TÓXICA' })],
      lines: [
        { who: 'ESTOKER', tone: 'estoker', text: 'El bloque C de Puente Grande está a punto de caer, pero si iniciamos el motín sin los códigos de anulación, será una masacre.' },
        { who: 'ESTOKER', tone: 'estoker', text: 'Los custodios tienen orden de tirar a matar.' },
        { who: 'DOÑA TÓXICA', tone: 'toxica', text: 'La niña tóxica los trae. Pero se le fue la Ruta 6.' },
        { who: 'DOÑA TÓXICA', tone: 'toxica', text: 'La Calzada Olímpica es un hervidero de patrullas y cárteles locales.' },
        { who: 'ESTOKER', tone: 'estoker', text: 'Si no llega antes de la medianoche, la leyenda termina antes de empezar.' }
      ] },
    /* V61 · De vuelta en el salón (mismo fondo que la primera escena): el objetivo se enciende antes de subir a la azotea.
       Antes esta escena iba en la puerta de la escuela, y del portón se saltaba a la azotea. El HUD (fx 'hud') ya escribe
       el objetivo y «INSERT COIN / PRESS START»: el recuadro no lo repite ni narra el efecto. */
    { id: 'e3_start', tag: 'ESCUELA · EL SALÓN', title: 'EL FRENTE CONJUNTO',
      text: 'Sofía truena los nudillos.',
      background: 'assets/scenes/school_pro/01_aulas_superiores.webp' /* V71: distinto del inicio */, layout: 'dialogo', durationMs: 9000, fx: ['noche', 'hud'],
      cast: [SOFIA({ sprite: 'assets/player/variants/uniforme/idle_01.png', scale: 1.25, x: 50, label: false }), LUNA({ bottom: 0, x: 30, label: false }), MORITA({ bottom: 0, x: 70, label: false })],   // V58.6: en la escuela, uniforme
      }
  ];

  /* V61 · Llegada al centro (guion, escena 2): Sofía ya trae ropa de calle y llueve, así que estas tres escenas van al
     llegar a Guadalajara (después de cambiarse en el camión) y no en el prólogo, donde saltaban de la escuela al mercado
     y de vuelta a la escuela. «Los objetos que perdí en la huida» ya pasó: los perdió bajando por la escuela. */
  const LLEGADA_MERCADO = [
    { id: 'e2_mercado', tag: 'MERCADO SAN JUAN DE DIOS · CALLE ALDAMA', title: 'LA ODISEA URBANA', layout: 'dialogo',
      text: 'Lluvia intensa sobre el mercado. Sofía, empapada pero con mirada desafiante, ajusta las correas de su mochila. Siluetas de pandilleros bloquean los callejones. Sobre los tejados, Luna y Morita brillan con un aura sutil: listas para interceptar francotiradores o activar trampas del entorno.',
      background: [GDL + 'mercado_parque/02_arquitectura_anclada.webp', GDL + 'mercado_parque/01_nubes_reales.webp', GDL + 'mercado_parque/00_cielo_degradado.webp'],
      durationMs: 10000, fx: ['lluvia', 'noche'], cast: [SOFIA({ looks: CALLE('idle_01') }), LUNA({ x: 16, perch: true, entrance: 'enter-fade' }), MORITA({ x: 83, perch: true, entrance: 'enter-fade' })] },
    { id: 'e2_voz', tag: 'SOFÍA · VOZ EN OFF', title: 'NO SABEN LO QUE LLEVO', layout: 'dialogo',
      text: '«Piensan que solo soy una estudiante que perdió el camión. No saben lo que llevo en la mochila.»',
      background: 'assets/scenes/generated/mercado_tapatio_amanecer.webp' /* V71: propio */,
      durationMs: 8000, fx: ['lluvia', 'noche'], cast: [SOFIA({ looks: CALLE('land_01'), scale: 1.35, entrance: 'enter-rise' })] },
    { id: 'e2_usb', tag: 'SOFÍA · LA MOCHILA', title: 'SEIS LLAVES ENCRIPTADAS', layout: 'dialogo',
      text: '«Seis memorias USB. Seis llaves encriptadas. Recuperar los objetos que perdí en la huida no es capricho… es la única forma de abrir las puertas de máxima seguridad.»',
      background: 'assets/scenes/generated/terminal_guadalajara_amanecer.webp' /* V71: propio */,
      durationMs: 11000, fx: ['lluvia', 'noche'], cast: [SOFIA({ looks: CALLE('run_02'), x: 46, entrance: 'enter-left' }), LUNA({ bottom: 14, x: 18 }), MORITA({ bottom: 14, x: 78 })] }
  ];

  const EPILOGUE = [
    // V58.8.30: acomodo de diálogo (texto arriba): antes la caja grande tapaba a Sofía, a Estoker y a Doña Tóxica.
    { id: 'pc_reja', tag: 'ESCENA POST-CRÉDITOS · A 500 METROS DEL MURO DE PUENTE GRANDE', title: 'JUSTO A TIEMPO', layout: 'dialogo',
      text: 'Sofía llega exhausta, cubierta de rasguños, a la entrada del alcantarillado. Al fondo, Doña Tóxica despacha a dos guardias de élite con un combo devastador. Estoker abre una pesada reja de acero y recibe la mochila.\nESTOKER: «Justo a tiempo, niña tóxica.»',
      background: [GDL + 'barrios_inferiores/02_arquitectura_anclada.webp', GDL + 'barrios_inferiores/00_cielo_degradado.webp'],
      // V58.8.30: Estoker con su arte real (el mismo Papito Estoker de Parafalls y del recuerdo del mar).
      // V58.8.40: al fondo, Doña Tóxica remata a los guardias con su combo (guardia, patada alta, patada lateral, puñetazo).
      durationMs: 11000, fx: 'lluvia', cast: [ESTOKER, SOFIA({ looks: CALLE('land_01'), x: 52 }),
        Object.assign({}, TOXICA, { frames: TOX_COMBO, x: 82, scale: 1.8, loop: true,
          anim: [{ f: [0], ms: 650 }, { f: [1], ms: 230 }, { f: [2], ms: 300 }, { f: [0], ms: 320 }, { f: [3], ms: 280 }, { f: [4], ms: 520 }, { f: [5], ms: 900 }] })] },
    { id: 'pc_apagon', tag: 'EL PANEL MAESTRO', title: 'SE ABRIERON LAS JAULAS', layout: 'dialogo',
      text: 'Estoker conecta las seis USB en el panel maestro. Un estruendo sordo hace temblar todo. Las luces de emergencia de Puente Grande se apagan a la vez y la fortaleza queda en absoluta oscuridad. Desde adentro, los gritos de victoria de los reclusos.\nDOÑA TÓXICA (sonriendo de medio lado): «Se abrieron las jaulas. Ahora nos toca a nosotros.»',
      background: 'assets/scenes/generated/guadalajara_colonia_noche.webp' /* V71: apagón propio */,
      // V58.8.38: Estoker con su arte real; V58.8.40: Doña Tóxica también, con su sonrisa de medio lado del guion.
      durationMs: 12000, fx: 'apagon', cast: [Object.assign({}, ESTOKER, { entrance: 'enter-rise' }),
        Object.assign({}, TOXICA, { entrance: 'enter-rise', anim: [{ f: [3], ms: 2600 }, { f: [2], ms: 900 }, { f: [3], ms: 2200 }, { f: [0], ms: 900 }] })] },
    { id: 'pc_legend', tag: '¡SE ME FUE EL CAMIÓN! → …', title: 'LEGEND OF PRESOS',
      text: 'LA VERDADERA BATALLA COMIENZA AHORA…', background: null, durationMs: 9000, fx: 'legend', cast: [] }
  ];

  /* V58.2 · LLEGADA AL MAR: Sofía llega a la isla sorprendida y confundida; un recuerdo la lleva a los paseos con su
     papito Estoker en esa misma playa cuando era más pequeña, y él le platica los peligros del mar. Se ve la primera
     vez que se empieza la misión 3 (y desde el menú, ya vista). Los consejos son los del juego (FOE_TIPS de main.js).
     Arte: paquetes aportados (paseo de la mano, Estoker platicando/explicando, Sofía asombrada en los 3 vestuarios,
     franjas ilustradas de playa, costa, descenso y santuario) + la isla del mar V4 + los atlas de enemigos marinos. */
  const MAR = 'assets/cinematica/marino/';
  const seq = (name, n) => Array.from({ length: n }, (_, i) => MAR + name + '_' + String(i).padStart(2, '0') + '.webp');
  const CAT_WALK = (cat) => [1, 2, 3, 4].map((i) => CAT + cat + '_walk_v38_0' + i + '.png');
  const CAT_IDLE = (cat) => [1, 2, 3, 4, 5, 6].map((i) => CAT + cat + '_idle_v38_0' + i + '.png');
  const KID = 'assets/enemies/v50/kid_buzo/';
  const CHEER = (dir) => ['cheer_01', 'cheer_02', 'cheer_03'].map((f) => dir + f + '.png');
  const SOFIA_HOY = 'SOFÍA', SOFIA_NINA = 'SOFÍA PEQUEÑA', PAPITO = 'PAPITO ESTOKER';
  const ESTOKER_NARRA = { portrait: true, name: PAPITO, frames: seq('estoker_explica', 7), fps: 2.4, x: 13, bottom: 0, scale: 1.4, entrance: 'enter-left' };
  const MARINO = [
    { id: 'm1_isla', tag: 'MISIÓN 3 · EL SUBMARINO · LA ISLA', title: '¿DÓNDE ESTOY?', layout: 'dialogo',
      background: MAR + 'fondo_isla_cima.webp', text: '',
      cast: [
        { name: 'MORITA', frames: [...CAT_WALK('morita'), ...CAT_IDLE('morita')], x: 6, bottom: 4, scale: 0.6, entrance: 'enter-fade',
          anim: [{ f: [0, 1, 2, 3], fps: 9, ms: 2900, to: 64 }, { f: [4, 5, 6, 7, 8, 9], fps: 5, ms: 60000 }] },
        { name: SOFIA_HOY, looks: { original: seq('sofia_original_asombro', 6), uniforme: seq('sofia_uniforme_asombro', 6), rosa: seq('sofia_rosa_asombro', 6) },
          x: 4, bottom: 4, scale: 1.25, entrance: 'enter-fade',
          anim: [{ f: [1, 2, 3, 4, 5], fps: 8, ms: 3100, to: 42 }, { f: [0], ms: 1300 }, { f: [5], ms: 1000, flip: true },
            { f: [0], ms: 700 }, { f: [5], ms: 1000 }, { f: [0], ms: 60000 }] },
        { name: 'LUNA', frames: [...CAT_WALK('luna'), ...CAT_IDLE('luna')], x: 0, bottom: 4, scale: 0.6, entrance: 'enter-fade',
          anim: [{ f: [0, 1, 2, 3], fps: 9, ms: 3200, to: 22 }, { f: [4, 5, 6, 7, 8, 9], fps: 5, ms: 60000 }] }
      ],
      lines: [
        { who: SOFIA_HOY, tone: 'sofia', text: '¿Eh? ¿Dónde estoy? ¡Hay mar por todos lados!' },
        { who: SOFIA_HOY, tone: 'sofia', text: 'Este lugar se me hace conocido… ¿Ya había venido aquí?' }
      ] },
    { id: 'm2_recuerdo', tag: 'RECUERDO · CUANDO SOFÍA ERA MÁS PEQUEÑA', title: 'LOS PASEOS CON PAPITO ESTOKER', layout: 'dialogo',
      background: MAR + 'fondo_costa.webp', fx: 'recuerdo', text: '',
      cast: [{ name: 'PAPITO Y SOFÍA', frames: seq('paseo_mano', 12), x: 10, bottom: 3, scale: 1.75, entrance: 'enter-fade',
        anim: [{ f: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], fps: 8, ms: 14000, to: 62 }, { f: [0], ms: 60000 }] }],
      lines: [
        { who: PAPITO, tone: 'estoker', text: 'Mira, princesa: esta es nuestra isla. Aquí venimos a pasear tú y yo.' },
        { who: SOFIA_NINA, tone: 'sofia', text: '¡Papito! ¿Y qué hay debajo del mar?' },
        { who: PAPITO, tone: 'estoker', text: 'Un reino escondido… pero el camino no es fácil. Escucha bien.' }
      ] },
    { id: 'm3_tiburones', tag: 'RECUERDO · PAPITO ESTOKER LE PLATICA LOS PELIGROS', title: 'LOS TIBURONES', layout: 'dialogo',
      background: MAR + 'fondo_playa.webp' /* V71 */, fx: 'recuerdo', text: '',
      cast: [{ name: 'PAPITO Y SOFÍA', frames: seq('estoker_platica', 12), fps: 2.4, x: 50, bottom: 3, scale: 1.6, entrance: 'enter-rise' }],
      lines: [
        { who: PAPITO, tone: 'estoker', text: 'Allá abajo hay tiburones. Cuando uno te embista, esquívalo y espera.' },
        { who: PAPITO, tone: 'estoker', text: 'Al terminar su carrera se queda mareado: ¡ese es el momento de pegarle!' },
        { who: SOFIA_NINA, tone: 'sofia', text: '¿¡Tiburones, papito!? ¡Qué miedo!' },
        { who: PAPITO, tone: 'estoker', text: 'Mantén la calma, princesa. Te enseñaré a esquivarlos.' },
        { who: PAPITO, tone: 'estoker', text: 'Y cuidado con las corrientes: si ves flechas en el agua, nada hacia arriba o abajo para salir… o usa tu DASH.' }
      ] },
    { id: 'm4_criaturas', tag: 'RECUERDO · LO QUE VIVE BAJO EL AGUA', title: 'PIRAÑAS, PULPOS Y CANGREJOS', layout: 'dialogo',
      background: MAR + 'fondo_descenso.webp', fx: ['recuerdo', 'burbujas'], text: '',
      cast: [
        { name: 'TIBURÓN', frames: seq('tiburon_nado', 7), x: 100, bottom: 32, scale: 1.0, float: true, entrance: 'enter-fade', loop: true,
          anim: [{ f: [0, 1, 2, 3, 4, 5, 6], fps: 10, ms: 7500, to: -12, flip: true }, { f: [0, 1, 2, 3, 4, 5, 6], fps: 10, ms: 7500, to: 112 }] },
        { name: 'PIRAÑA', frames: seq('pirana_nado', 7), x: 34, bottom: 34, scale: 0.85, float: true, entrance: 'enter-fade', loop: true,
          anim: [{ f: [0, 1, 2, 3, 4, 5, 6], fps: 12, ms: 1500, to: 54 }, { f: [0, 1, 2, 3, 4, 5, 6], fps: 12, ms: 1700, to: 30, flip: true }] },
        { name: 'PULPO', frames: [...seq('pulpo_flota', 6), ...seq('pulpo_tinta', 6)], x: 76, bottom: 10, scale: 1.3, float: true, entrance: 'enter-rise', loop: true,
          anim: [{ f: [0, 1, 2, 3, 4, 5], fps: 7, ms: 2600, flip: true }, { f: [6, 7, 8, 9, 10, 11], fps: 8, ms: 760, flip: true }, { f: [11], ms: 600, flip: true }] },
        ESTOKER_NARRA
      ],
      lines: [
        { who: PAPITO, tone: 'estoker', text: 'Las pirañas vigilan el agua y se lanzan en carrera: no te quedes quieta.' },
        { who: PAPITO, tone: 'estoker', text: 'El pulpo se infla antes de escupir tinta. Esquívala… o rómpela con tu DASH.' },
        { who: PAPITO, tone: 'estoker', text: 'Y en las rocas hay cangrejos que corren de lado: písalos, patéalos o usa el DASH.' }
      ] },
    { id: 'm5_templo', tag: 'RECUERDO · EL TEMPLO DEL FONDO DEL MAR', title: 'POSEIDÓN, REY DEL MAR', layout: 'dialogo',
      background: MAR + 'fondo_santuario.webp', fx: ['recuerdo', 'burbujas'], text: '',
      cast: [
        // V58.8.30: arte nuevo de Poseidón (paquete «RECURSOS_CURADOS_V1»), el mismo con el que se pelea en el abismo.
        { name: 'POSEIDÓN', frames: seq('poseidon_rey', 6), x: 54, bottom: 8, scale: 2.6, float: true, entrance: 'enter-rise', loop: true,
          anim: [{ f: [0], ms: 1600 }, { f: [1, 2], fps: 5, ms: 800 }, { f: [3, 4], fps: 5, ms: 800 }, { f: [5], ms: 700 }] },
        { name: 'NIÑO BUZO', frames: [...['idle_01', 'idle_02', 'idle_03', 'idle_04', 'throw_prepare', 'throw_windup', 'throw_release', 'throw_projectile', 'throw_recovery'].map((n) => KID + n + '.webp')],
          x: 86, bottom: 3, scale: 1.05, flip: true, entrance: 'enter-right', loop: true,
          anim: [{ f: [0, 1, 2, 3], fps: 5, ms: 2400 }, { f: [4, 5, 6, 7, 8], fps: 6, ms: 900 }] },
        ESTOKER_NARRA
      ],
      lines: [
        { who: PAPITO, tone: 'estoker', text: 'En el templo del fondo vive Poseidón. Embiste con su tridente y lanza olas.' },
        { who: PAPITO, tone: 'estoker', text: 'Si te cierra el paso, pégale cuando quede mareado.' },
        { who: PAPITO, tone: 'estoker', text: '¡Ah! Y cuidado con el niño de las piedras: hasta con traje de buzo te las avienta.' },
        { who: SOFIA_NINA, tone: 'sofia', text: '¡Yo no le tengo miedo, papito!' }
      ] },
    { id: 'm6_bucear', tag: 'DE VUELTA AL PRESENTE', title: '¡A BUCEAR!', layout: 'dialogo',
      background: MAR + 'fondo_isla_orilla.webp', text: '',
      cast: [
        { name: 'LUNA', frames: CAT_IDLE('luna'), fps: 5, x: 22, bottom: 4, scale: 0.6, entrance: 'enter-left' },
        { name: SOFIA_HOY, looks: { original: CHEER(ST), uniforme: CHEER('assets/player/variants/uniforme/'), rosa: CHEER('assets/player/variants/rosa/') },
          x: 48, bottom: 4, scale: 1.25, entrance: 'enter-rise', anim: [{ f: [0, 1, 2, 1], fps: 5, ms: 60000 }] },
        { name: 'MORITA', frames: CAT_IDLE('morita'), fps: 5, x: 74, bottom: 4, scale: 0.6, flip: true, entrance: 'enter-right' }
      ],
      lines: [
        { who: SOFIA_HOY, tone: 'sofia', text: '¡Ya me acordé! Papito me traía a pasear aquí y me contó todos los peligros.' },
        { who: SOFIA_HOY, tone: 'sofia', text: 'Tiburones, pirañas, pulpos… y Poseidón. ¡Gracias, papito! Luna, Morita: ¡al agua!' }
      ] }
  ];

  /* Transición visual solicitada: escuela → camión → centro de Guadalajara.
     Las tres primeras escenas no forman parte del guion fuente ni añaden diálogo; reutilizan fondos y sprites activos.
     V61: les siguen las escenas del mercado del guion (LLEGADA_MERCADO), ya con ropa de calle.
     V61: todo el trayecto es la misma noche (salida 21:40) y los fondos son de atardecer: llevan fx 'noche'. */
  const GDL_TRANSITION = [
    // V58.8.38: formato de diálogo (texto arriba): el recuadro grande de abajo tapaba a Sofía y a Luna en la reja.
    { id: 'gdl_salida', tag: 'TRANSICIÓN · ESCUELA BENITO JUÁREZ', title: 'SALIDA DE LA ESCUELA', layout: 'dialogo',
      background: 'assets/scenes/school_pro/school_exit_facade.webp', fx: 'noche', text: '', durationMs: 4200,
      cast: [
        { name: 'SOFÍA', frames: ['assets/player/variants/uniforme/run_01.png', 'assets/player/variants/uniforme/run_02.png',
          'assets/player/variants/uniforme/run_03.png', 'assets/player/variants/uniforme/run_04.png'],
          x: 32, bottom: 3, scale: 1.05, entrance: 'enter-left',
          anim: [{ f: [0, 1, 2, 3], fps: 9, ms: 2500, to: 65 }, { f: [0], ms: 1500 }] },
        LUNA({ x: 17, bottom: 2, scale: 0.52 }), MORITA({ x: 82, bottom: 2, scale: 0.52 })
      ] },
    { id: 'gdl_camion', tag: 'TRAYECTO · RUMBO AL CENTRO', title: 'RUMBO A GUADALAJARA', layout: 'dialogo',
      background: 'assets/scenes/guadalajara_pro_v2/transit_street.webp', fx: 'noche',
      backgroundMotion: 'travel', text: '', durationMs: 5000,
      cast: [{ name: 'CAMIÓN ESCOLAR', frames: ['assets/scenes/school_pro/school_bus.png'], label: false,
        x: 3, bottom: 3, scale: 2.05, entrance: 'enter-left',
        anim: [{ f: [0], ms: 4800, to: 93 }] }] },
    { id: 'gdl_llegada', tag: 'DESTINO · CENTRO DE GUADALAJARA', title: '¡AL CENTRO!', layout: 'dialogo',
      background: 'assets/scenes/guadalajara_pro_v2/bg_centro_historico_pro_v2.webp' /* V71: llegada propia */, fx: 'noche',
      // V58.8.30: en el camión se cambia el uniforme por su ropa de calle, la misma con la que se juega Guadalajara.
      text: 'En el camión, Sofía cambió el uniforme por su ropa de calle: en el centro nadie debe reconocerla.', durationMs: 4600,
      cast: [
        SOFIA({ looks: CALLE('idle_01'), x: 49, bottom: 3, scale: 1.3, entrance: 'enter-rise' }),
        LUNA({ x: 25, bottom: 2, scale: 0.62 }), MORITA({ x: 74, bottom: 2, scale: 0.62 })
      ] }
  ];

  /* ADAPTACIÓN de los tableros conceptuales Roblox (37163/37165/37166): conserva solo los beats del portal;
     no se presenta como guion canónico. Sofía, Luna y Morita salen de los atlas Roblox activos. */
  const PF = 'assets/cinematica/parafalls/';
  const ARR = 'assets/cinematica/llegadas/';
  const transform = (name, steps) => steps.map(n => ARR + name + '_' + n + '.webp');
  const papi = (o) => Object.assign({ name: 'PAPITO ESTOKER', x: 24, scale: 1.25, label: false, entrance: 'enter-fade' }, o);
  const hija = (o) => Object.assign({ name: 'SOFÍA', x: 62, scale: 1.12, label: false, entrance: 'enter-fade' }, o);
  const SOFIA_ROBLOX = Array.from({ length: 12 }, (_, i) => PF + 'sofia_roblox_' + String(i + 1).padStart(2, '0') + '.webp');
  const PARAFALLS = [
    /* V58.8.30 · Escena puente (de esta versión, no sale de los tableros): une el final de la Luna con el bosque de
       Parafalls. Explica por qué Papito Estoker está con ella y por qué cambia el traje espacial por la ropa rosa con la
       que aparece en el arte del portal. */
    { id: 'pf_regreso', tag: 'MISIÓN PARAFALLS · EL REGRESO', title: 'DE VUELTA EN LA TIERRA', layout: 'dialogo', text: '',
      background: 'assets/scenes/waterfalls/parafalls_v2/scene_01.webp' /* V71 */, introMs: 300,
      cast: [papi({ sprite: ARR + 'estoker_original.webp', x: 30 }),
        hija({ sprite: 'assets/player/astronauta/idle.webp', x: 64, scale: 1.05 })],
      lines: [
        { who: 'NARRADOR', tone: 'narra', text: 'El módulo de regreso cae en un bosque lleno de cascadas.', ms: 3400 },
        { who: 'PAPITO ESTOKER', tone: 'estoker', text: '¡Sofi! Seguí la señal de tu cápsula. Te traje tu ropa rosa.', ms: 4200 },
        { who: 'SOFÍA', tone: 'sofia', text: '¡Papito! ¡Le gané al Emperador Marciano!', ms: 3600 }
      ] },
    { id: 'pf_luz', tag: 'PARAFALLS · ADAPTACIÓN DEL ARTE CONCEPTUAL', title: 'UNA LUZ ENTRE LAS CASCADAS',
      layout: 'dialogo', text: '', background: 'assets/scenes/waterfalls/parafalls_v2/scene_02.webp' /* V71 */, introMs: 350,
      cast: [papi({ sprite: ARR + 'estoker_original.webp' }), hija({ sprite: ARR + 'sofia_02.webp' })],
      lines: [{ who: 'SOFÍA', tone: 'sofia', text: '¡Papá... mira eso! ¿Qué es esa luz?' }] },
    { id: 'pf_portal', tag: 'PARAFALLS · ADAPTACIÓN DEL ARTE CONCEPTUAL', title: 'EL PORTAL', layout: 'dialogo', text: '',
      background: PF + 'portal_reveal.webp',
      cast: [papi({ sprite: ARR + 'estoker_original.webp' }),
        // V58.8.28: hoja aportada de 12 cuadros: Sofía camina, toca la luz y se transforma al estilo Roblox.
        hija({ frames: SOFIA_ROBLOX, x: 40, anim: [{ f: [0, 1], fps: 4, ms: 1800, to: 58 }, { f: [2, 3], fps: 2, ms: 1400 },
          { f: [4, 5], fps: 3, ms: 1300 }, { f: [6, 7, 8, 9, 10, 11], fps: 2.4, ms: 2600 }, { f: [11], ms: 60000 }] })],
      lines: [{ who: 'PAPITO ESTOKER', tone: 'estoker', text: 'Parece un portal... ¡Vamos a ver!' },
        { who: 'NARRADOR', tone: 'narra', text: 'Al acercarse, una fuerza los absorbió de repente.' }] },
    { id: 'pf_guardianes', tag: 'MISIÓN PARAFALLS · LOS GUARDIANES', title: 'DEL OTRO LADO', layout: 'dialogo', text: '',
      background: PF + 'forest_approach.webp' /* V71: distinto del portal */,
      cast: [papi({ frames: transform('estoker', ['original','00','04','08','11']),
        anim: [{ f: [0], ms: 700 }, { f: [1,2,3,4], fps: 2, ms: 2000 }, { f: [4], ms: 60000 }] }),
        hija({ sprite: SOFIA_ROBLOX[11] })],
      lines: [{ who: 'PAPITO ESTOKER', tone: 'estoker', text: 'Mira mis manos, Sofi. Los niños que se quedaron jugando aquí ahora vigilan las cascadas.' },
        { who: 'SOFÍA', tone: 'sofia', text: 'Voy a cruzar con Luna y Morita. Encontraremos a los niños, papá.' }] },
    // V61: los textos que ve la jugadora dicen «mundo de bloques» / «Blox», sin la marca; arte, ids y archivos igual.
    { id: 'pf_llegada', tag: 'MISIÓN PARAFALLS · MUNDO DE BLOQUES', title: 'LA PRIMERA CASCADA',
      layout: 'dialogo', text: '', background: 'assets/scenes/waterfalls/parafalls_v2/scene_03.webp' /* V71 */,
      // V58.8.30: Sofía con el diseño oficial (el final de su hoja de transformación), no el del atlas jugable anterior.
      cast: [papi({ sprite: ARR + 'estoker_11.webp', x: 16 }), hija({ sprite: SOFIA_ROBLOX[11], x: 48, scale: 1.12 }),
        { name: 'LUNA', frames: [PF + 'luna_idle_00.png', PF + 'luna_idle_01.png'], x: 72, scale: .55, fps: 3, label: false, entrance: 'enter-fade' },
        { name: 'MORITA', frames: [PF + 'morita_idle_00.png', PF + 'morita_idle_01.png'], x: 90, scale: .55, fps: 3, label: false, entrance: 'enter-fade' }],
      lines: [{ who: 'SOFÍA', tone: 'sofia', text: '¡Wow! ¡Estamos dentro del mundo de bloques!' }] }
  ];

  /* V58.8.24 · MISIÓN ESPECIAL · LA CALZADA. Une el final de Guadalajara (Plaza de las Jacarandas) con el mar: Sofía
     alcanza por fin la Ruta 6, pero el retén de la Calzada Olímpica —«un hervidero de patrullas», como dice Doña
     Tóxica en el prólogo— la detiene. Doña Tóxica le avisa por radio que le dejó algo junto al Parque Agua Azul: su
     moto. Los nueve cuadros de esa escena son el arte aportado para esta misión (assets/calzada/cine, animación
     «la moto de mi mamá»); el retén usa el panorama de Mi Macro Calzada (assets/calzada/fondos). Al final la moto
     salta la barranca y cae a la presa: la corriente la lleva a la isla donde empieza la misión 3 («¿Dónde estoy?»). */
  const BUS_SIDE = 'assets/vehicles/camion_frame_02.png';
  // V58.8.42: el vuelo sobre la barranca usa la pose de caballito de la moto azul (la misma que en el salto final del juego).
  const CZ = 'assets/calzada/', MOTO_RIDE = CZ + 'moto/sofia_moto_azul_vuelo.webp';
  const panel = (n) => CZ + 'cine/moto_mama_' + String(n).padStart(2, '0') + '.webp';
  // Cada cuadro de la animación aportada se muestra completo (backgroundFit: 'contain').
  const CALZADA = [
    { id: 'cz_alcance', tag: 'MISIÓN ESPECIAL · PLAZA DE LAS JACARANDAS', title: '¡POR FIN, LA RUTA 6!', layout: 'dialogo', text: '',
      background: 'assets/scenes/generated/plaza_jacarandas_noche.webp',
      cast: [
        { name: 'RUTA 6', frames: [BUS_SIDE], label: false, x: -30, bottom: 2, scale: 1.7, entrance: 'enter-left', anim: [{ f: [0], ms: 2600, to: 60 }, { f: [0], ms: 60000 }] },
        SOFIA({ sprite: ST + 'run_02.png', x: 18, bottom: 2, scale: 1.05, entrance: 'enter-left' }),
        LUNA({ x: 8, bottom: 2, scale: 0.5 }), MORITA({ x: 28, bottom: 2, scale: 0.5, entrance: 'enter-left' })
      ],
      lines: [
        { who: 'SOFÍA', tone: 'sofia', text: '¡Ahí está! ¡Espéreme, chofer! ¡Luna, Morita, súbanse!' },
        { who: 'NARRADOR', tone: 'narra', text: 'Después de cruzar toda Guadalajara, Sofía alcanza la Ruta 6 en la Plaza de las Jacarandas.' }
      ] },
    { id: 'cz_reten', tag: 'MISIÓN ESPECIAL · MI MACRO CALZADA', title: 'EL RETÉN', layout: 'dialogo', text: '',
      background: CZ + 'fondos/macro_calzada.webp', backgroundMotion: 'travel',
      cast: [TOXICA_RADIO],   // Doña Tóxica habla por radio: V58.8.40, su retrato en la esquina
      lines: [
        { who: 'EL CHOFER', tone: 'narra', text: '¡Hasta aquí llego! Con ese retén la Ruta 6 no pasa. ¡Bájense!' },
        { who: 'DOÑA TÓXICA', tone: 'toxica', text: 'Niña tóxica, te habla Doña Tóxica. La Calzada está tomada: patrullas y la banda de Los Zopilotes.' },
        { who: 'DOÑA TÓXICA', tone: 'toxica', text: 'Y cuidado: El Maestro Enojón y el niño de las piedras se unieron a la banda. Andan en moto.' },
        // V58.8.37: la señora del scooter rosa es otro personaje (no es Doña Tóxica); Doña Tóxica la presenta por radio.
        { who: 'DOÑA TÓXICA', tone: 'toxica', text: 'Y en la obra te espera la Señora de la Cuchara en su scooter rosa: cuídate de sus cucharazos.' },
        { who: 'DOÑA TÓXICA', tone: 'toxica', text: 'Camina hasta el Parque Agua Azul. Ahí te dejé algo.' }
      ] },
    { id: 'cz_moto_1', tag: 'MISIÓN ESPECIAL · PARQUE AGUA AZUL', title: 'JUNTO AL PARQUE', layout: 'dialogo', text: '', background: panel(1), backgroundFit: 'contain', cast: [],
      lines: [{ who: 'NARRADOR', tone: 'narra', text: 'Sofía camina con su mochila frente al Parque Agua Azul. Junto a la reja hay una moto azul estacionada.' }] },
    { id: 'cz_moto_2', tag: 'MISIÓN ESPECIAL · PARQUE AGUA AZUL', title: '¿ESA MOTO…?', layout: 'dialogo', text: '', background: panel(2), backgroundFit: 'contain', cast: [],
      lines: [{ who: 'SOFÍA', tone: 'sofia', text: '¡Esa moto…!' }] },
    { id: 'cz_moto_3', tag: 'MISIÓN ESPECIAL · UN RECUERDO', title: 'YO CONOZCO ESA MOTO', layout: 'dialogo', text: '', background: panel(3), backgroundFit: 'contain', cast: [],
      lines: [{ who: 'SOFÍA', tone: 'sofia', text: 'Yo conozco esa moto…' }] },
    { id: 'cz_moto_4', tag: 'MISIÓN ESPECIAL · UN RECUERDO', title: 'LA MOTO DE MI MAMÁ', layout: 'dialogo', text: '', background: panel(4), backgroundFit: 'contain', fx: 'recuerdo', cast: [],
      lines: [{ who: 'SOFÍA', tone: 'sofia', text: 'La moto de mi mamá… Doña Tóxica… la Viridiana…' }] },
    { id: 'cz_moto_5', tag: 'MISIÓN ESPECIAL · PARQUE AGUA AZUL', title: 'ME LA DEJÓ A MÍ', layout: 'dialogo', text: '', background: panel(5), backgroundFit: 'contain', cast: [],
      lines: [{ who: 'SOFÍA', tone: 'sofia', text: 'Mamá me la dejó aquí… para que llegue a tiempo.' }] },
    { id: 'cz_moto_6', tag: 'MISIÓN ESPECIAL · PARQUE AGUA AZUL', title: 'DE UN SALTO', layout: 'dialogo', text: '', background: panel(6), backgroundFit: 'contain', cast: [],
      lines: [{ who: 'NARRADOR', tone: 'narra', text: 'Sofía se sube de un salto. Luna y Morita se acomodan en el asiento de atrás.' }] },
    { id: 'cz_moto_7', tag: 'MISIÓN ESPECIAL · PARQUE AGUA AZUL', title: 'AGÁRRENSE', layout: 'dialogo', text: '', background: panel(7), backgroundFit: 'contain', cast: [],
      lines: [{ who: 'SOFÍA', tone: 'sofia', text: 'Luna, Morita: agárrense fuerte.' }] },
    { id: 'cz_moto_8', tag: 'MISIÓN ESPECIAL · PARQUE AGUA AZUL', title: 'LA LLAVE', layout: 'dialogo', text: '', background: panel(8), backgroundFit: 'contain', cast: [],
      lines: [{ who: 'NARRADOR', tone: 'narra', text: 'Gira la llave. El motor ruge.' }] },
    { id: 'cz_moto_9', tag: 'MISIÓN ESPECIAL · LA CALZADA', title: '¡VÁMONOS!', layout: 'dialogo', text: '', background: panel(9), backgroundFit: 'contain', cast: [TOXICA_RADIO],
      lines: [
        { who: 'SOFÍA', tone: 'sofia', text: '¡Vámonos por la Calzada!' },
        // V58.8.30: promesa que sí se cumple (Doña Tóxica la espera en Puente Grande, ver el epílogo).
        { who: 'DOÑA TÓXICA', tone: 'toxica', text: 'No te detengas y no dejes que te encierren. Cruza la barranca y sigue hacia Puente Grande: ahí te espero.' },
        { who: 'CONTROLES', tone: 'narra', text: 'LA PALANCA (↑ ↓) CAMBIA DE CARRIL · SOSTÉN ACELERAR (→) · TURBO (SHIFT) · PATADA (X) · GATAS (C)' }
      ] }
  ];
  const CALZADA_FIN = [
    { id: 'czf_vuelo', tag: 'LA CALZADA · EL PUENTE DE LA BARRANCA', title: 'EL VUELO', layout: 'dialogo', text: '',
      background: 'assets/scenes/generated/barranca_verde.webp' /* V71: vuelo propio, no marino */, fx: 'niebla',
      cast: [{ name: 'SOFÍA EN LA MOTO', frames: [MOTO_RIDE], label: false, x: -20, bottom: 40, scale: 0.95, entrance: 'enter-left', anim: [{ f: [0], ms: 3400, to: 70, toB: 6 }, { f: [0], ms: 60000 }] }],
      lines: [
        { who: 'NARRADOR', tone: 'narra', text: 'La moto de mamá vuela sobre la barranca… y cae al agua de la presa.' },
        { who: 'SOFÍA', tone: 'sofia', text: '¡Luna! ¡Morita! ¡No se suelten!' }
      ] },
    { id: 'czf_corriente', tag: 'LA CALZADA · RÍO ABAJO', title: 'LA CORRIENTE', layout: 'dialogo', text: '',
      background: 'assets/cinematica/llegadas/gruta_cascada.webp' /* V71: poza de la barranca */, fx: ['burbujas', 'recuerdo'],
      cast: [TOXICA_RADIO],
      lines: [
        { who: 'DOÑA TÓXICA', tone: 'toxica', text: '¿Niña tóxica? ¡Sofía! ¿Me escuchas…? ¡Sofíaaa…!' },
        { who: 'NARRADOR', tone: 'narra', text: 'La corriente arrastra a Sofía y a sus gatitas río abajo, muy lejos, hasta el mar.' },
        { who: 'NARRADOR', tone: 'narra', text: 'Cuando abre los ojos, está en una isla que le parece conocida…' }
      ] }
  ];

  /* V61.1 · PUENTE GRANDE: el salto desde Parafalls al desafío de supervivencia y su cierre jugable. */
  const PUENTE_GRANDE = [
    { id: 'pg_llegada', tag: 'PUENTE GRANDE · ANTES DE LA HORDA', title: 'LA CALLE QUEDÓ EN SILENCIO', text: '', layout: 'dialogo',
      background: 'assets/puente_grande/backgrounds/atlas_parallax_calle.webp' /* V71: calle propia de Puente */, fx: ['lluvia', 'noche'], durationMs: 10800,
      cast: [SOFIA({ looks: CALLE('land_01'), x: 48, bottom: 3, scale: 1.25 }), Object.assign({}, TOXICA, { x: 78, bottom: 3, scale: 1.35 }), Object.assign({}, ESTOKER, { x: 20, bottom: 3, scale: 1.05 })],
      lines: [
        { who: 'NARRADOR', tone: 'narra', text: 'La señal del portal deja a Sofía en una calle vacía, frente a los muros de Puente Grande.' },
        { who: 'DOÑA TÓXICA', tone: 'toxica', text: 'Niña tóxica, llegaste. Las puertas están cerradas y la calle se va a llenar.' },
        { who: 'ESTOKER', tone: 'estoker', text: 'Quédate en el centro, Sofi. Cada horda trae más enemigos, pero también deja monedas y armas.' },
        { who: 'SOFÍA', tone: 'sofia', text: 'No vine hasta aquí para retroceder. ¡Luna, Morita: aguantamos juntas!' }
      ] },
    { id: 'pg_hordas', tag: 'PUENTE GRANDE · 15 MINUTOS', title: 'CADA MINUTO CUENTA', text: '', layout: 'dialogo',
      background: 'assets/scenes/generated/plaza_jacarandas_noche.webp' /* V71 */, fx: ['lluvia', 'noche'], durationMs: 9800,
      cast: [SOFIA({ looks: CALLE('idle_01'), x: 50, bottom: 3, scale: 1.18 }), TOXICA_RADIO],
      lines: [
        { who: 'DOÑA TÓXICA', tone: 'toxica', text: 'La primera horda ya viene. Levanta la pistola, recoge las monedas y compra mejoras entre ataques.' },
        { who: 'SOFÍA', tone: 'sofia', text: 'Estoker, si desbloqueo a Viridiana y al niño de las piedras, podrán cubrirme.' },
        { who: 'ESTOKER', tone: 'estoker', text: 'Exacto. No luchas sola: cada horda abre una parte de la Toxifamilia.' }
      ] },
    { id: 'pg_cierre', tag: 'PUENTE GRANDE · DESPUÉS DE SOBREVIVIR', title: 'LA PUERTA SE ABRE', text: '', layout: 'dialogo',
      background: 'assets/scenes/generated/azoteas_colonia.webp' /* V71 */, fx: ['lluvia', 'noche'], durationMs: 11200,
      cast: [SOFIA({ looks: CALLE('cheer_01'), x: 50, bottom: 3, scale: 1.2 }), Object.assign({}, TOXICA, { x: 78, bottom: 3, scale: 1.35 }), Object.assign({}, ESTOKER, { x: 21, bottom: 3, scale: 1.05 })],
      lines: [
        { who: 'NARRADOR', tone: 'narra', text: 'La novena horda cae. Las armas se apagan y el último eco rebota contra los muros.' },
        { who: 'ESTOKER', tone: 'estoker', text: 'Lo lograste, princesa. La calle está libre y las seis llaves llegaron intactas.' },
        { who: 'DOÑA TÓXICA', tone: 'toxica', text: 'Ahora sí, niña tóxica: vamos por el panel maestro de Puente Grande.' },
        { who: 'SOFÍA', tone: 'sofia', text: 'Entonces terminemos la misión. Nadie vuelve a encerrarnos.' }
      ] },
    /* V112 · Continuación pedida por Viridiana («continua la cinematica»): tras sobrevivir, la familia
       llega al panel maestro con las seis llaves y amanece frente al muro. Canon intacto: Estoker es el
       papá de Sofía, no corredor ni trabajador de la pista; Viridiana es el amor de su vida. */
    { id: 'pg_panel', tag: 'PUENTE GRANDE · EL PANEL MAESTRO', title: 'SEIS LLAVES, UNA PUERTA', text: '', layout: 'dialogo',
      background: ['assets/puente_grande/backgrounds/atlas_parallax_calle.webp', 'assets/parallax/guadalajara/barrios_inferiores/00_cielo_degradado.webp'], fx: ['lluvia', 'noche'],
      cast: [SOFIA({ looks: CALLE('idle_01'), x: 48, bottom: 3, scale: 1.22 }), Object.assign({}, TOXICA, { x: 78, bottom: 3, scale: 1.35 }), Object.assign({}, ESTOKER, { x: 20, bottom: 3, scale: 1.05 })],
      lines: [
        { who: 'NARRADOR', tone: 'narra', text: 'Frente al panel maestro, la lluvia por fin afloja. Las seis llaves encajan una por una.' },
        { who: 'ESTOKER', tone: 'estoker', text: 'La última es tuya, princesa. Tú cruzaste la ciudad entera para traerla.' },
        { who: 'SOFÍA', tone: 'sofia', text: 'Perdí el camión, papá… pero encontré el camino de regreso a ustedes.' },
        { who: 'DOÑA TÓXICA', tone: 'toxica', text: 'Gírala, niña tóxica. Que Puente Grande escuche quién manda ahora.' }
      ] },
    { id: 'pg_amanecer', tag: 'PUENTE GRANDE · AMANECER', title: 'LA CALLE VUELVE A SER NUESTRA', text: '', layout: 'dialogo',
      background: 'assets/scenes/generated/mercado_tapatio_amanecer.webp', fx: ['noche'],
      cast: [SOFIA({ looks: CALLE('cheer_01'), x: 50, bottom: 3, scale: 1.2 }), Object.assign({}, TOXICA, { x: 77, bottom: 3, scale: 1.35 }), Object.assign({}, ESTOKER, { x: 22, bottom: 3, scale: 1.05 }), LUNA({ x: 36, bottom: 3 }), MORITA({ x: 64, bottom: 3 })],
      lines: [
        { who: 'NARRADOR', tone: 'narra', text: 'Las puertas se abren con el primer sol. Nadie dispara. La calle respira otra vez.' },
        { who: 'DOÑA TÓXICA', tone: 'toxica', text: 'Te conocí pasando en moto, Estoker. Y míranos: la familia completa, de pie.' },
        { who: 'ESTOKER', tone: 'estoker', text: 'El amor de mi vida y mi princesa. No necesito otra ruta.' },
        { who: 'SOFÍA', tone: 'sofia', text: 'Se me fue el camión… y se me escapó otra vez. Pero ya llegué a casa.' }
      ] }
  ];

  const ESPACIO = [
    /* V58.8.24 · Puente entre el mar y la Luna: la escotilla que custodiaba Poseidón era la entrada a una cápsula de la
       Toxifamilia. Escena nueva de esta versión (no sale del guion fuente); usa fondos ya incluidos. */
    { id: 'esp_capsula', tag: 'MISIÓN 4 · LA ESCOTILLA DE RESCATE', title: 'UNA CÁPSULA EN EL FONDO DEL MAR',
      layout: 'dialogo', text: '', background: MAR + 'fondo_santuario.webp', fx: 'burbujas', cast: [],
      lines: [
        { who: 'NARRADOR', tone: 'narra', text: 'La escotilla que cuidaba Poseidón no daba a la superficie: era la puerta de una cápsula escondida de la Toxifamilia.' },
        { who: 'SOFÍA', tone: 'sofia', text: '¿Un cohete? Papito Estoker decía que la Toxifamilia tenía una base en la Luna… ¡era verdad!' },
        { who: 'NARRADOR', tone: 'narra', text: 'La cápsula despega con Sofía, Luna y Morita rumbo a la estación lunar.' }
      ] },
    { id: 'orbita_estacion', tag: 'MISIÓN 4 · ÓRBITA LUNAR', title: 'LA ESTACIÓN SOBRE EL CRÁTER',
      layout: 'dialogo', text: '', background: ARR + 'estacion_lunar.webp', cast: [TOXICA_RADIO],
      lines: [
        // V58.8.30: el jefe de la Luna se presenta antes de la misión (por radio, como en la Calzada).
        { who: 'DOÑA TÓXICA', tone: 'toxica', text: 'Niña tóxica, ¿me escuchas? El Emperador Marciano tomó la base de la Luna.' },
        { who: 'DOÑA TÓXICA', tone: 'toxica', text: 'Él custodia el módulo de regreso: tendrás que vencerlo para volver a la Tierra.' },
        { who: 'SOFÍA', tone: 'sofia', text: 'Desde aquí se ve toda la Luna. Luna, Morita… ¿listas para salir por la esclusa?' }
      ] }
  ];
  // El último plano usa el fondo, el vestuario, las compañeras y la colisión del primer tramo jugable.
  function arrival(id, mission, title, text) {
    return { id, arrival: mission, tag: 'LLEGADA · ' + ['ESCUELA','GUADALAJARA','EL SUBMARINO','ESPACIO','PARAFALLS'][mission],
      title, text, layout: 'dialogo', durationMs: 4300, cast: [] };
  }
  // V61 · Horario canónico (posada larga): la campana suena a las 21:22, el portón cierra a las 21:30, la última Ruta 6
  // sale a las 21:40 y a las 21:45 la Toxifamilia ya sabe que «se le fue la Ruta 6» (reloj de la base). Medianoche: Puente Grande.
  SCENES.unshift({ id: 'esc_aula_inicio', tag: 'VIERNES · 21:22 · FIN DE LA POSADA', title: '¡SONÓ LA CAMPANA!', layout: 'dialogo',
    background: 'assets/backgrounds/secretos/aula_escolar_oculta.webp', fx: 'noche', durationMs: 5200, text: 'La posada de la escuela se alargó. Sofía sale del salón con Luna y Morita: tiene que alcanzar la Ruta 6.',
    cast: [
      { name: 'SOFÍA', frames: ['idle_01','run_01','run_02','run_03','run_04'].map(f=>'assets/player/variants/uniforme/'+f+'.png'), x: 26, bottom: 0, scale: 1.1, entrance: 'enter-fade', anim: [{f:[0],ms:850},{f:[1,2,3,4],fps:7,ms:2700,to:65},{f:[0],ms:60000}] },
      { name:'LUNA', frames:[...CAT_WALK('luna'),...CAT_IDLE('luna')], x:12,bottom:0,scale:.48,entrance:'enter-fade',anim:[{f:[0,1,2,3],fps:7,ms:3550,to:51},{f:[4,5,6,7,8,9],fps:4,ms:60000}] },
      { name:'MORITA', frames:[...CAT_WALK('morita'),...CAT_IDLE('morita')], x:40,bottom:0,scale:.48,entrance:'enter-fade',anim:[{f:[0,1,2,3],fps:7,ms:3550,to:79},{f:[4,5,6,7,8,9],fps:4,ms:60000}] }
    ] });
  SCENES.push(Object.assign(arrival('esc_azotea', 0, 'LA AZOTEA DE LA ESCUELA', 'Por la escalera no llega a tiempo. Sofía sube a la azotea y busca el columpio junto a la barda.'), { nextMission: { mission: 0, tramo: 0 } }));
  GDL_TRANSITION.push(...LLEGADA_MERCADO);
  GDL_TRANSITION.push(arrival('gdl_terraza', 1, 'SOBRE EL CENTRO', 'Ya en el centro, Sofía sale a la terraza. La primera bajada pasa sobre los arcos.'));
  MARINO.push(arrival('mar_orilla', 2, 'A LA ORILLA', 'Sofía se detiene en la roca con las gatas. El traje de buceo entra en acción al sumergirse.'));
  ESPACIO.push(arrival('orbita_cubierta', 3, 'PRIMEROS PASOS EN LA LUNA', 'Sofía pisa la cubierta con el traje espacial. Desde aquí puede bajar a las pasarelas en gravedad lunar.'));
  PARAFALLS.push(arrival('pf_repisa', 4, 'LA REPISA DEL MIRADOR', 'El agua cae entre las repisas. Los guardianes recorren las más anchas y dejan libre el mirador.'));

  // Coordenadas de las franjas pisables en el arte, en píxeles de la imagen. El encuadre conserva ese suelo al girar.
  const CONTACTS = {
    esc_aula_inicio: [1520,855,285,1450,764],
    e2_mercado: [1536,864,80,1450,841], e2_voz: [1536,864,100,1436,841],
    e2_usb: [1536,864,70,1466,816], e3_start: [1520,855,285,1450,764],
    pc_reja: [1536,864,90,1446,816], pc_apagon: [1536,864,90,1446,816],
    m1_isla: [971,405,161,490,272], m2_recuerdo: [1600,667,35,317,491],
    m3_tiburones: [1600,667,1100,1510,413], m6_bucear: [971,405,311,469,246],
    gdl_salida: [1521,365,110,1410,353], gdl_camion: [1920,900,20,1900,828], gdl_llegada: [1920,900,130,1790,800],
    pf_regreso: [2816,1584,855,2030,1430], pf_luz: [2816,1584,855,2030,1430], pf_portal: [2816,1584,1290,2480,1390],
    pf_guardianes: [2816,1584,1300,2460,1390], pf_llegada: [2816,1584,710,2130,1440]
  };

  const SOURCE = Object.freeze({
    title: 'ARCHIVO 01: LA TOXI FAMILIA · El prólogo a la leyenda',
    document: 'Guion v3.0 · Director\'s Cut (Conexión de Universos) — entregado en el chat del proyecto',
    status: 'adapted_from_chat_script',
    adapted: true,
    pdf: { document: 'La_Toxifamilia_Historia_Completa.pdf', url: 'https://us.wps.com/cms/docs/d/cbQa2t5UwooBsaYA', status: 'pending_pdf_text' }
  });
  const assetPattern = /^assets\/[a-zA-Z0-9_./-]+\.(png|webp|jpg|jpeg|svg)$/;
  function validAsset(path) {
    return typeof path === 'string' && assetPattern.test(path) &&
      !path.split('/').includes('..');
  }
  // V61: 'noche' gradúa de noche un fondo pintado de día (horario canónico: la escuela se deja después de las 21:22).
  const FX = new Set(['lluvia', 'monitores', 'hud', 'apagon', 'legend', 'recuerdo', 'burbujas', 'niebla', 'noche']);
  const BACKGROUND_MOTIONS = new Set(['travel']);
  // V58.6: 'sombras' = apertura en penumbra (siluetas a contraluz, subtítulos abajo, se ilumina quien habla).
  const LAYOUTS = new Set(['dialogo', 'sombras']);
  const TONES = new Set(['sofia', 'estoker', 'narra', 'toxica']);
  const LOOKS = ['original', 'uniforme', 'rosa'];
  const num = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
  /** Tiempo en pantalla de una línea de diálogo: base + lectura (≈18 letras por segundo). */
  const lineMs = (l) => (l.ms != null ? l.ms : Math.round(Math.max(2800, Math.min(7000, 1400 + 55 * l.text.length))));
  function frameList(list, who) {
    if (!Array.isArray(list) || !list.length || list.length > 16 || !list.every(validAsset)) throw new Error('cuadros inválidos: ' + who);
    return Object.freeze(list.slice());
  }
  /** V58.2 · Reparto animado: cuadros (o cuadros por vestuario de Sofía) y una línea de tiempo de pasos
      {f: índices, fps, ms, to: x final, toB: altura final, flip}. Sin `anim`, los cuadros se repiten a `fps`. */
  function validActor(a, sid) {
    if (!a || typeof a.name !== 'string' || !a.name.trim()) throw new Error('actor sin nombre: ' + sid);
    if (a.sprite != null && !validAsset(a.sprite)) throw new Error('sprite inválido: ' + a.name);
    for (const k of ['x', 'bottom', 'scale']) {
      if (a[k] != null && !Number.isFinite(Number(a[k]))) throw new Error('coordenada inválida: ' + a.name);
    }
    const out = Object.assign({}, a);
    let n = 1;
    if (a.frames != null) { out.frames = frameList(a.frames, a.name); n = out.frames.length; }
    if (a.looks != null) {
      if (typeof a.looks !== 'object' || !a.looks.original || Object.keys(a.looks).some((k) => !LOOKS.includes(k))) throw new Error('vestuarios inválidos: ' + a.name);
      const looks = {};
      for (const k of Object.keys(a.looks)) looks[k] = frameList(a.looks[k], a.name);
      n = looks.original.length;
      if (Object.values(looks).some((l) => l.length !== n)) throw new Error('vestuarios con distinto número de cuadros: ' + a.name);
      out.looks = Object.freeze(looks);
    }
    if (a.fps != null && !num(a.fps, 0.5, 24)) throw new Error('fps inválido: ' + a.name);
    for (const k of ['flip', 'float', 'loop', 'label', 'fitWidth', 'portrait', 'radio']) if (a[k] != null && typeof a[k] !== 'boolean') throw new Error(k + ' invalido: ' + a.name);
    // V58.6: `voice` = el nombre con el que habla en las líneas (se ilumina cuando habla).
    if (a.voice != null && (typeof a.voice !== 'string' || !a.voice.trim() || a.voice.length > 32)) throw new Error('voz inválida: ' + a.name);
    if (a.anim != null) {
      if (!Array.isArray(a.anim) || !a.anim.length || a.anim.length > 12) throw new Error('animación inválida: ' + a.name);
      out.anim = Object.freeze(a.anim.map((st) => {
        if (!st || !Array.isArray(st.f) || !st.f.length || st.f.length > 16 || !st.f.every((i) => Number.isInteger(i) && i >= 0 && i < n)) throw new Error('paso inválido: ' + a.name);
        if (!num(st.ms, 100, 60000) || (st.fps != null && !num(st.fps, 0.5, 24)) || (st.to != null && !num(st.to, -40, 140)) ||
            (st.toB != null && !num(st.toB, -30, 100)) || (st.flip != null && typeof st.flip !== 'boolean')) throw new Error('paso inválido: ' + a.name);
        return Object.freeze(Object.assign({}, st, { f: Object.freeze(st.f.slice()) }));
      }));
    }
    return Object.freeze(out);
  }
  function validate(scenes) {
    if (!Array.isArray(scenes)) throw new TypeError('scenes debe ser un arreglo');
    const ids = new Set();
    return scenes.map((s, i) => {
      if (!s || typeof s !== 'object' || Array.isArray(s)) throw new TypeError('escena inválida: ' + i);
      if (typeof s.id !== 'string' || !/^[a-z0-9_-]+$/i.test(s.id) || ids.has(s.id)) throw new Error('id repetido o inválido: ' + i);
      ids.add(s.id);
      if (typeof s.title !== 'string' || !s.title.trim() || typeof s.text !== 'string') throw new Error('título/texto inválido: ' + s.id);
      const bgs = s.background == null ? [] : Array.isArray(s.background) ? s.background : [s.background];
      if (bgs.length > 4 || !bgs.every(validAsset)) throw new Error('fondo inválido: ' + s.id);
      if (s.backgroundMotion != null && !BACKGROUND_MOTIONS.has(s.backgroundMotion)) throw new Error('movimiento de fondo inválido: ' + s.id);
      if (s.backgroundFit != null && s.backgroundFit !== 'contain') throw new Error('ajuste de fondo inválido: ' + s.id);
      if (s.arrival != null && (!Number.isInteger(s.arrival) || s.arrival < 0 || s.arrival > 4)) throw new Error('mundo de llegada inválido');
      const fxs = s.fx == null ? [] : Array.isArray(s.fx) ? s.fx : [s.fx];
      if (fxs.length > 3 || !fxs.every((f) => FX.has(f))) throw new Error('efecto inválido: ' + s.id);
      if (s.layout != null && !LAYOUTS.has(s.layout)) throw new Error('acomodo inválido: ' + s.id);
      let lines = null, text = s.text, durationMs;
      // V58.6: `introMs` = silencio antes de la primera línea (solo se ven los personajes).
      if (s.introMs != null && !num(s.introMs, 0, 8000)) throw new Error('intro inválida: ' + s.id);
      if (s.lines != null) {
        if (!Array.isArray(s.lines) || !s.lines.length || s.lines.length > 8) throw new Error('diálogo inválido: ' + s.id);
        let at = s.introMs || 0;
        lines = Object.freeze(s.lines.map((l) => {
          if (!l || typeof l.who !== 'string' || !l.who.trim() || l.who.length > 32 || !TONES.has(l.tone) ||
              typeof l.text !== 'string' || !l.text.trim() || l.text.length > 200 || (l.ms != null && !num(l.ms, 1500, 12000))) throw new Error('línea inválida: ' + s.id);
          const ms = lineMs(l), line = Object.freeze({ who: l.who, tone: l.tone, text: l.text, at, ms });
          at += ms;
          return line;
        }));
        durationMs = at + (s.introMs ? 900 : 0);   // con apertura, la última línea se queda un momento
        if (!text) text = lines.map((l) => l.who + ': «' + l.text + '»').join('\n');
      } else durationMs = s.durationMs == null ? 6500 : Number(s.durationMs);
      if (!Number.isFinite(durationMs) || durationMs < 2000 || durationMs > 60000) throw new Error('duración inválida: ' + s.id);
      const cast = s.cast == null ? [] : s.cast;
      if (!Array.isArray(cast) || cast.length > 12) throw new Error('reparto inválido: ' + s.id);
      const actors = cast.map((a) => validActor(a, s.id));
      if (s.nextMission != null &&
          (!Number.isInteger(s.nextMission.mission) || !Number.isInteger(s.nextMission.tramo) ||
           s.nextMission.mission < 0 || s.nextMission.tramo < 0)) throw new Error('misión inválida: ' + s.id);
      return Object.freeze(Object.assign({}, s, { backgrounds: bgs, fxList: Object.freeze(fxs.slice()), text, lines, durationMs, cast: Object.freeze(actors) }));
    });
  }
  /** Todos los archivos de un conjunto de escenas (fondos y cuadros de todos los vestuarios): para precarga y caché. */
  function assetsOf(scenes) {
    const out = new Set();
    for (const s of scenes) {
      const bgs = s.background == null ? [] : Array.isArray(s.background) ? s.background : [s.background];
      bgs.forEach((b) => out.add(b));
      for (const a of s.cast || []) {
        if (a.sprite) out.add(a.sprite);
        (a.frames || []).forEach((f) => out.add(f));
        if (a.looks) Object.values(a.looks).forEach((l) => l.forEach((f) => out.add(f)));
      }
    }
    return [...out];
  }
  NS.TOXIFAMILIA = { SOURCE, SCENES, EPILOGUE, MARINO, GDL_TRANSITION, CALZADA, CALZADA_FIN, PUENTE_GRANDE, ESPACIO, PARAFALLS, CONTACTS, validate, validAsset, assetsOf, lineMs, get ready() { return SCENES.length > 0; } };
})(typeof globalThis !== 'undefined' ? globalThis : window);

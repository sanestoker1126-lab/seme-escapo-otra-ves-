/* ¡Se me fue el camión! — historia y textos narrativos.
   Todo el texto vive aquí para poder revisarlo, traducirlo o ampliarlo sin tocar la lógica. */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};

  const INTRO = [
    {
      tag: 'VIERNES · 21:22',   // V61 · horario canónico (posada larga): campana 21:22, portón 21:30, última Ruta 6 21:40
      title: 'LA POSADA SE ALARGÓ',
      text: 'La posada de la escuela terminó tarde. Sofía subió a la azotea por su mochila y, desde arriba, vio la parada vacía. Luna y Morita la esperaban junto a la puerta.'
    },
    {
      tag: 'RUTA 6 · ÚLTIMA SALIDA',
      title: '¡SE ME FUE EL CAMIÓN!',
      text: 'El último camión de la ruta 6 ya dobló la esquina. Cruzará el centro de Guadalajara y esperará cinco minutos en la terminal de las Arcadas.'
    },
    {
      tag: 'EL PLAN',
      title: 'BAJAR POR DONDE SEA',
      text: 'Por la escalera no llega. Tiene que bajar por balcones, techos y callejones, cortar camino por sótanos y alcantarillas, y alcanzar el camión antes de que arranque. Sus dos gatitas conocen cada rincón de la escuela.'
    },
    {
      tag: 'POR EL CAMINO',
      title: 'LO QUE SE LE CAYÓ',
      text: 'En la carrera se le salieron seis cosas de la mochila. Puede recuperarlas en las zonas escondidas... si se atreve a desviarse.'
    }
  ];

  /* Un capítulo por tramo. `line` aparece al entrar; `driver` es lo que se oye del camión a lo lejos. */
  const CHAPTERS = [
    { title: 'AZOTEAS Y AULAS', line: 'Sofía, Luna y Morita buscan el camino hacia el patio. Cruza la barda con el columpio y baja por los balcones.', driver: 'A lo lejos: ¡Ruta 6, ya nos vamos!' },
    { title: 'EL CENTRO DE GUADALAJARA', line: 'Los Zopilotes cambiaron los letreros de la Ruta 6 y cerraron el corredor. Reactiva las paradas azules para reconstruir el recorrido.', driver: 'Se oye el claxon en la avenida. ¡La ruta está siendo desviada!' },
    { title: 'EL PATIO ESCOLAR', line: 'Cruza los patios y las canchas. El niño de las piedras anda cerca; usa las gatitas para abrirte camino.', driver: 'El camión se detuvo en el semáforo. ¡Más rápido!' },
    { title: 'CALLES BAJAS DE JALISCO', line: 'Ya oscureció. Los cables chispean y las palomas no duermen.', driver: '¡Ahí va! Dobló hacia las Arcadas.' },
    { title: 'AZOTEAS DE LA COLONIA', line: 'Por la calle no llega: cruza de azotea en azotea. Al fondo asoman las torres de la Catedral y pasa el tren de la Línea 3. Ojo: las tejas viejas se desmoronan.', driver: 'Desde arriba se alcanza a ver el camión en el semáforo.' },
    { title: 'CONSERJERÍA Y SALIDA', line: 'Empieza a llover. Baja hasta el portón y esquiva los ataques del Maestro Enojón para alcanzar el camión.', driver: '¡Ruta 6! Última llamada.' },
    { title: 'CENTRO HISTÓRICO', line: 'Las torres de la Catedral aparecen entre las azoteas. El centro es un laberinto: usa la música, los puestos y los huacales para abrirte paso.', driver: 'El camión avanza por la avenida. ¡No pierdas el paso!' },
    { title: 'LOS PORTALES', line: 'Los portales siguen iluminados y el kiosco brilla. Alguien conocido la está esperando…', driver: 'El camión rodea la plaza. ¡Por los portales es más corto!' },
    { title: 'ZAPOPAN · PLAZA DE LAS AMÉRICAS', line: 'La ruta corta por Zapopan. La Basílica está iluminada y las gatitas conocen el camino.', driver: 'El motor espera al otro lado de la plaza.' },
    { title: 'LAS ARCADAS DE CANTERA', line: 'Cae la noche sobre las arcadas y la terminal está abajo. El chofer ya encendió el motor.', driver: '¡Último aviso para la ruta 6!' },
    // V64.2: la estación en hora pico (cuatro vías con trenes que no se detienen y la cochera del jefe).
    { title: 'LÍNEA 3 · HORA PICO', line: 'Es hora pico y los trenes cruzan cuatro vías sin detenerse. Lee los semáforos, escóndete en los fosos verdes y surfea el techo de los trenes locales para volver a la calle.', driver: 'Arriba retumba la avenida: el camión todavía no arranca.' },
    // V58.8.30: sin horas que choquen con la historia (todo pasa esa noche, antes de la medianoche).
    { title: 'MERCADO TAPATÍO', line: 'Ya de noche, los últimos puestos bajan sus toldos. Corta camino entre los carritos antes de que cierren.', driver: '¡La ruta 6 salió de la terminal!' },
    { title: 'PARQUE METROPOLITANO', line: 'Cruza el parque junto al lago: el camión sigue su ruta por la avenida.', driver: '¡Última vuelta antes de la Plaza de las Jacarandas!' },
    { title: 'TLAQUEPAQUE', line: 'San Pedro Tlaquepaque: sombrillas de colores cuelgan sobre el callejón rumbo a El Parián. ¡Rebota en ellas para cruzar!', driver: 'El chofer se detuvo por un café de olla. ¡Aprovecha!' },
    { title: 'ANDÉN DEL TREN LIGERO', line: 'La estación es solo vías y los trenes vienen de frente. Lee el semáforo: verde, vía libre; ámbar y bocina, al foso verde o al andén.', driver: '¡La terminal está muy cerca!' },
    { title: 'BARRANCA DE HUENTITÁN', line: 'Noche cerrada en la Barranca de Huentitán, donde termina la ciudad: el atajo baja entre raíces, repisas y el cauce que brilla; al fondo corre el río Santiago. Sigue las lianas y vuelve al camino que lleva a la Plaza.', driver: '¡La Ruta 6 ya entra a la plaza! Sigue bajando.' },
    { title: 'PLAZA DE LAS JACARANDAS', line: 'Todas las señales apuntan a la plaza. El último guardián protege el desvío: derrótalo y devuelve la Ruta 6 a su recorrido.', driver: '¡Corre, el camión está por arrancar!' },
    // V53 · Misiones adicionales (17 submarino, 18 espacial).
    { title: 'LA ISLA', line: 'La ruta hacia el fondo marino empieza arriba, en la isla. Baja por sus cascadas y escaleras hasta la roca grande y salta al mar.', driver: 'Burbujas y un claxon lejano bajo el agua…' },
    { title: 'LUNA HUECA', line: 'Ni el espacio la detiene: baja de la estación por las cavernas de cristal. Al fondo, el Emperador Marciano custodia el módulo de regreso.', driver: 'La estación avisa: el módulo de regreso espera en la base.' },
    { title: 'CASCADAS DEL CIELO · INICIO', line: 'La primera repisa marca el comienzo del descenso. Usa los apoyos de roca que ya forman parte del paisaje.', driver: 'El rugido del agua cubre los sonidos de la ciudad.' },
    { title: 'CASCADAS DEL CIELO · TRAMO MEDIO', line: 'La ruta baja entre cascadas y plataformas de piedra. La bandera señala el siguiente punto seguro.', driver: 'La corriente cae entre los acantilados.' },
    { title: 'CASCADAS DEL CIELO · LLEGADA', line: 'Sigue las repisas visibles hasta la plataforma circular de llegada.', driver: 'El agua se abre alrededor de la plataforma final.' },
    {title:'LA CIUDAD HUNDIDA',line:'Bucea junto a la casa-piña, cruza las brechas de los puentes de coral y baja hacia las cúpulas.',driver:'Las corrientes empujan entre las ruinas.'},
    {title:'EL ABISMO',line:'Baja junto a la estatua de Poseidón y los barcos hundidos hasta su santuario: él guarda la escotilla de rescate.',driver:'Un tridente brilla en la oscuridad.'}
  ];

  /* Objetos perdidos: uno por tramo, en su zona inferior. */
  const ITEMS = [
    // V58 · ARCHIVO 01: cada objeto esconde una de las seis memorias USB encriptadas que necesita Estoker.
    { id: 'credencial', name: 'CREDENCIAL ESCOLAR', text: 'Sin ella no la dejan entrar el lunes. En la funda: LLAVE USB 1 DE 6.' },
    { id: 'tarjeta', name: 'TARJETA DEL CAMIÓN', text: 'Con saldo para toda la semana. Pegada atrás: LLAVE USB 2 DE 6.' },
    { id: 'cuaderno', name: 'CUADERNO DE DIBUJO', text: 'Los bocetos del mural de la posada… y en el lomo, la LLAVE USB 3 DE 6.' },
    { id: 'audifonos', name: 'AUDÍFONOS', text: 'Todavía suena la playlist. En el estuche: LLAVE USB 4 DE 6.' },
    { id: 'sueter', name: 'SUÉTER DE LA POSADA', text: 'Con renos bordados por su abuela. Cosida al forro: LLAVE USB 5 DE 6.' },
    { id: 'llavero', name: 'LLAVERO DE LA CASA', text: 'Las llaves de casa y, colgando, la LLAVE USB 6 DE 6.' }
  ];

  /* Letreros del mundo. Los del tramo 1 enseñan los controles sin detener la partida. */
  const SIGNS = {
    tutorial: [
      { at: 'start', text: 'MANTÉN SALTAR PARA SALTAR MÁS ALTO; SUÉLTALO PARA UN SALTITO.' },
      { at: 'stairs', text: 'BAJAR ATRAVIESA PELDAÑOS Y TARIMAS. LAS CORNISAS DE PIEDRA NO.' },
      { at: 'mid', text: 'DASH (✦) ROMPE CAJAS Y DERROTA RATAS. TAMBIÉN EN EL AIRE, UNA VEZ POR SALTO.' },
      { at: 'low', text: 'CAER DE MUY ALTO DUELE. SIGUE EL ANILLO VERDE: MARCA DÓNDE VAS A CAER.' },
      { at: 'side', text: 'LAS TRAMPILLAS (↓) LLEVAN A ZONAS ESCONDIDAS. PULSA BAJAR ENCIMA.' }
    ],
    story: [
      'AVISO: HOY EL PORTÓN SE CIERRA A LAS 21:30.',
      'RUTA 6 → ARCADAS DE CANTERA. ÚLTIMA SALIDA 21:40.',
      'SE BUSCA PERRO BLANCO. NO MUERDE (CASI).',
      'PELIGRO: CABLES CON CORRIENTE. ESPERA A QUE SE APAGUEN.',
      'TEJAS FLOJAS: NO TE QUEDES PARADA ENCIMA. SALTA ANTES DE QUE SE CAIGAN.',
      'ESCUELA CLAUSURADA. PROHIBIDO EL PASO (¿Y POR LOS TECHOS?).',
      'CENTRO HISTÓRICO: LOS PORTALES GUARDAN EL ATAJO.',
      'GUADALAJARA, JALISCO: EL KIOSCO MARCA LA MITAD DEL CAMINO.',
      'ZAPOPAN: LA BASÍLICA MARCA EL CAMINO A CASA.',
      'TERMINAL ARCADAS: ¡AQUÍ ESPERA LA RUTA 6!',
      'LÍNEA 3 · HORA PICO: LOS TRENES NO SE DETIENEN. ¡NO TE QUEDES PARADA EN LA VÍA!',
      'MERCADO: ¡CUIDADO CON LOS PUESTOS Y LOS CARRITOS!',
      'PARQUE: SIGUE EL SENDERO HASTA LA SALIDA.',
      'TLAQUEPAQUE: LAS SOMBRILLAS AGUANTAN (CASI) TODO. ¡REBOTA!',
      'ANDÉN DEL TREN LIGERO: SEMÁFORO VERDE = VÍA LIBRE · ÁMBAR = ¡VIENE DE FRENTE!',
      'BARRANCA: USA LAS REPISAS Y LAS LIANAS; LAS RAMAS SECAS NO AGUANTAN.',
      'PLAZA FINAL: VENCE AL GUARDIÁN Y SIGUE AL CAMIÓN.',
      'FONDO MARINO: USA ↓ PARA BUCEAR. LAS PIRAÑAS ATACAN SOLO EN AGUA Y AVISAN ANTES.',
      'ESTACIÓN ORBITAL: LOS DRONES MARCAN SU DISPARO; ESQUIVA O ROMPE EL PLASMA CON DASH.',
      'CASCADAS DEL CIELO', 'CASCADAS DEL CIELO', 'CASCADAS DEL CIELO',
      'CIUDAD HUNDIDA: BUCEA POR LAS BRECHAS DE LOS PUENTES.', 'EL ABISMO: ESQUIVA EL TRIDENTE Y CONTRAATACA.'
    ],
    /* V72 · Letrero de mitad de tramo POR LUGAR (antes storyIndex % 6: el Mercado anunciaba peces
       trampolín y Zapopan vehículos sin vehículos). 14 únicos: lugar + pieza + siguiente destino. */
    midById: {
      guadalajara: 'CENTRO · LOS ARCOS: SIGUE LAS PARADAS AZULES HACIA LAS COLONIAS.',
      gdl_noche: 'COLONIAS DE NOCHE · CABLE CON CORRIENTE: ESPERA A QUE DEJE DE PARPADEAR Y SIGUE A LAS AZOTEAS.',
      azoteas: 'AZOTEAS · TENDEDERO QUE REBOTA Y TEJAS FLOJAS: EL VIENTO AVISA CON HOJAS · SIGUE AL CENTRO.',
      centro_historico: 'CENTRO HISTÓRICO · LAS TORRES DE LA CATEDRAL MARCAN EL CAMINO A LOS PORTALES.',
      portales: 'LOS PORTALES · CRUZA LA ARCADA HACIA ZAPOPAN.',
      zapopan: 'ZAPOPAN · LA BASÍLICA ILUMINADA: SIGUE A LA TERMINAL DE LAS ARCADAS.',
      arcadas: 'TERMINAL · LAS ARCADAS: ABAJO ESTÁ LA LÍNEA 3 DEL METRO.',
      metro: 'LÍNEA 3 · SEMÁFORO VERDE = VÍA LIBRE · SI VIENE EL TREN, AL FOSO VERDE.',
      mercado_tapatio: 'MERCADO TAPATÍO · TOLDOS QUE REBOTAN ENTRE PUESTOS · SIGUE AL PARQUE.',
      parque_metropolitano: 'PARQUE METROPOLITANO · EL LAGO, LOS PERROS Y EL SENDERO A TLAQUEPAQUE.',
      tlaquepaque: 'TLAQUEPAQUE · SOMBRILLAS DEL CALLEJÓN QUE REBOTAN · SIGUE A LA ESTACIÓN.',
      anden_tren_ligero: 'ESTACIÓN · TRENES DE FRENTE: FOSO VERDE O ANDÉN SEGURO · SIGUE A LA BARRANCA.',
      barranca_verde: 'BARRANCA DE HUENTITÁN · HOJAS QUE REBOTAN Y LA CORRIENTE DEL RÍO · SIGUE A LA PLAZA.',   // V116.1: el nombre de la V68.1
      plaza_jacarandas: 'PLAZA DE LAS JACARANDAS · LA ROTONDA Y EL DEGOLLADO: ALCANZA LA RUTA 6.'
    },
    // V58 · Letreros de la parada intermedia (inicio de la mitad nueva de cada nivel).
    mid: [
      'PARADA INTERMEDIA. SI TE CAES, VUELVES AQUÍ. ¡SIGUE BAJANDO!',
      'TIROLESAS: SALTA BAJO EL CABLE O SAL POR LA ORILLA Y TE CUELGAS SOLA.',
      'LOS VEHÍCULOS VAN Y VIENEN: SÚBETE O SALTA EL HUECO CON CARRERA.',
      'BOTÓN GATAS (C): LUNA ATACA AL ENEMIGO MÁS CERCANO; SIN ENEMIGOS, MORITA TRAE CRISTALES.',
      'LAS FILAS LARGAS SON PARA CORRER: PATEA, PISA Y USA DASH CONTRA LOS ENEMIGOS.',
      'SOMBRILLAS Y PECES TRAMPOLÍN: CAE SOBRE ELLOS Y SALES DISPARADA.'
    ]
  };

  const MESSAGES = {
    keyGot: 'LLAVE DEL CONSERJE: ABRE UNA REJA DE ESTE TRAMO',
    gateLocked: 'REJA CERRADA · LA LLAVE ESTÁ EN LA ZONA ESCONDIDA',
    gateOpen: '¡REJA ABIERTA!',
    checkpoint: 'PARADA ALCANZADA · AQUÍ REAPARECES',
    /* V76: el nombre del cuarto sale de ROOM_IDENTITIES (levels.js); esto es solo respaldo. */
    roomEnter: { sotano: 'SÓTANO DE LA ESCUELA', alcantarilla: 'ZONA ESCONDIDA', gruta: 'GRUTA ESCONDIDA' },
    roomExit: 'DE VUELTA A LA RUTA',
    secretHint: '¿UN BRILLO EN LA ROCA? PÁRATE AHÍ Y PULSA BAJAR',   // V58.7: junto a la grieta de una zona secreta
    dropDenied: 'LA PIEDRA NO SE ATRAVIESA · BUSCA UN BORDE O UN PELDAÑO',
    hardLanding: '¡CAÍDA DURA!',
    fallHurt: '¡AUCH! CAÍDA DEMASIADO ALTA',
    shieldBroken: '¡ESCUDO ROTO!',
    busWaiting: '¡AHÍ ESTÁ EL CAMIÓN! ¡CORRE A LA PUERTA!',
    bossDefeated: '¡JEFE DERROTADO!',
    // V58
    midCheckpoint: 'PARADA INTERMEDIA · AQUÍ REAPARECES',
    zipHint: '¡TIROLESA! BAJA SOLA · SALTAR SUELTA CON IMPULSO · BAJAR TE DEJA CAER',
    catsAttack: '¡LUNA AL ATAQUE!',
    catsFetch: 'MORITA TRAE {n} CRISTALES',
    catsNothing: 'MORITA NO ENCUENTRA NADA CERCA',
    catsTired: 'LAS GATITAS RECUPERAN EL ALIENTO…'
  };

  /* V58.8.30 · Cierre de cada misión sin objetos de mochila: enlaza con la cinemática de la siguiente. */
  const MISSION_END = {
    submarino: 'Poseidón se hunde en el abismo y la escotilla de rescate se abre. Adentro no hay salida a la superficie: hay una cápsula de la Toxifamilia.',
    espacial: 'El Emperador Marciano cae y el módulo de regreso enciende sus motores. Sofía, Luna y Morita despegan rumbo a la Tierra.',
    parafalls: 'Los guardianes de las cascadas vuelven a ser niños y el portal se apaga. Papito Estoker se adelanta: «Te espero en la reja de Puente Grande, princesa. Llega antes de la medianoche.»'
  };
  /** Final según objetos recuperados; las rutas sin colección usan un cierre neutral (con su enlace de historia). */
  function ending(itemsFound, total, livesLeft, missionId) {
    if (total <= 0) {
      return {
        title: '¡MISIÓN<br><span>COMPLETADA!</span>',
        text: MISSION_END[missionId] || 'Llegaste al final de este recorrido. Los seis objetos de la mochila se buscan en la historia principal; su progreso se conserva.'
      };
    }
    // Guadalajara: Sofía alcanza la Ruta 6 en la Plaza de las Jacarandas; adelante la espera la Calzada.
    const calzada = ' Pero adelante, en la Calzada, ya se ven luces de patrulla…';
    if (itemsFound >= total) {
      return {
        title: '¡LLEGASTE<br><span>CON TODO!</span>',
        text: 'Sofía sube a la Ruta 6 con todo lo que se le cayó en el camino. Luna y Morita se acomodan a sus pies y el chofer sonríe: “Te esperé un minuto más, eh”.' + calzada
      };
    }
    if (itemsFound >= Math.ceil(total / 2)) {
      return {
        title: '¡LLEGASTE<br><span>AL CAMIÓN!</span>',
        text: 'Sofía se deja caer en el último asiento, sin aliento. Luna y Morita ronronean junto a ella. Todavía faltan cosas en la mochila: puede volver por ellas desde el menú.' + calzada
      };
    }
    return {
      title: '¡JUSTO<br><span>A TIEMPO!</span>',
      text: (livesLeft <= 1
        ? 'Raspada, despeinada y con la mochila casi vacía, Sofía alcanza la puerta en el último segundo. Luna y Morita saltan detrás de ella.'
        : 'La puerta se cierra detrás de Sofía. Luna y Morita se asoman por la ventana. Casi todo lo que se le cayó sigue escondido en sótanos y alcantarillas.') + calzada
    };
  }

  NS.STORY = { INTRO, CHAPTERS, ITEMS, SIGNS, MESSAGES, ending };
})(typeof globalThis !== 'undefined' ? globalThis : window);

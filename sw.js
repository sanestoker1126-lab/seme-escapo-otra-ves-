// ¡Se me fue el camión! — service worker (V116.5.0 · NIVELES ABIERTOS Y DIBUJO LIGERO).
// V116.5.0: en Android el lienzo lo dibuja el procesador (js/app/lienzo.js, nuevo), contra los cuadritos negros y de colores
//          que salían en el teléfono. Todos los niveles abiertos. Caché 116.5.0; el HTML y CODE coinciden.
// V116.3.0: mandos nuevos en La Calzada y Puente Grande, menú principal y de Zona Cero en una sola pantalla, finales, penal y
//          pistas de Cross pintados. Caché 116.3.0; guarda también las pinturas nuevas (finales, penal, portadas, Cross).
// V116.2.0: fuera la estática y los puntos negros (asfalto de La Calzada, Zona Cero y Puente Grande); fondos pintados a la
//          vista y teléfono con la nitidez de la V67. Caché 116.2.0; los tres atlas de Puente Grande cambiaron por dentro.
// V116.1.1: Puente Grande nítido, con puntería, golpes y vida de enemigos revisados; calidad automática para todos. Al
//          instalarse pregunta al servidor si cada archivo cambió (cache: 'no-cache'), para no guardar dibujos viejos.
// V116.1.0: une la V68.1.0 (Guadalajara reconocible, 4K, rivales y aros del Cross) con la V116.0.0 de la línea
//          Sofevi-toxic (Metro subterráneo, Barranca viva, Zona Cero V52 tras La Calzada, cadena de La Calzada,
//          HUD del Cross para teléfono). Caché 116.1.0; CODE se regenera desde las etiquetas del HTML; precarga las
//          3 imágenes nuevas de la V116 (metro, barranca y portada vertical del capítulo 3).
// --- Historia de la V68.1 (esta rama) ---
// V68.1.0: los tramos de Guadalajara se ven de Guadalajara: monumentos del Centro en el horizonte, viaducto y letreros
//          de la Línea 3, Tlaquepaque y la Barranca de Huentitán (js/app/gdl_paisaje.js, nuevo); paralaje corregido.
//          Caché 68.1.0; el HTML y CODE coinciden.
// V68.0.0: une la principal (64.5.0), La Calzada nueva (64.4.0, rama hopeful-babbage, con js/app/chase_scene.js) y las
//          mejoras de la 67.0.0 publicada; Zona Cero acomodada en teléfono. Caché 68.0.0; el HTML y CODE coinciden.
// V64.5.0: campaña original intacta; misión extra «Sofía: Zona Cero» con página WebGL autónoma, retorno a misiones y progreso compartido.
// V64.4.0: toast evita HUD/banner y el HUD Cross reserva espacio; zoom móvil accesible y menos blur en paisaje.
// --- Historia de la línea Sofevi-toxic (V82 a V113; la V116 no traía sw.js) ---
// V113.0.0: Zona Cero sincronizado a la V52 standalone (Viridiana: Continua; en cola tras V112 cinematica/Puente Grande). Arena y entrada del jefe de cada barrio (ovalo/medallon, arco al sur con emblema y motivo: campana, banderines, senal del tren, neon, flor de glorieta, papel picado, cantaro; crece en .9 s, solo visual) sobre piso continuo V51 y vehiculos V50. Entrada legible: franja superior reservada para el boton volver, que tapaba el titulo. Candado tras La Calzada, x/7, +50 por zona una vez, guardados separados, puente y regla V107 intactos. Renueva zona_cero, ui y config. Sin APK hasta el final, sin push (Sofevi-toxic en V98).
// V112.0.0: Continuacion de la cinematica y pulido del ultimo nivel (Viridiana: continua la cinematica i pule mas el ultimo nivel; en cola tras V111). Dos escenas nuevas tras sobrevivir Puente Grande (pg_panel: las seis llaves en el panel maestro; pg_amanecer: la familia frente al muro al amanecer, canon Estoker/Viridiana intacto, frames reales), saltables. Puente Grande: mural grande de agave y sol, alambre de puas y garitas sobre el muro, grafiti sin texto, charcos que reflejan reflectores, amanecer que crece con el progreso sin lavar la noche y fuera la indicacion grande sobre el juego. Solo capas verdaderas, nada tapando. Renueva toxifamilia, main, puente y config. Sin APK hasta el final, sin push (Sofevi-toxic en V98).
// V111.0.0: Pulido de mundos (Viridiana: continua puliendo los mundos; auditoria fresca 40 encuadres tras V110: tarjeta de capitulo negra pura lum 7,9, Barranca/Huentitan sat 22-26 con cuerpos beige planos, Colonias lum 66,9 con puesto de tacos caja cafe, arcoiris de Parafalls en circulos tapando el juego, rover blanco plano, muro de Puente sat 26). Tarjeta con arte verdadero por capitulo, roca de barranca viva sin banda soleada ni azulejo, frente de puesto vivo, arco translucido, rover con lamina dorada, mural en el muro de Puente, noche de escuela un punto mas legible. Solo capas verdaderas, nada tapando, escala/guardado/canon intactos. Renueva guadalajara_scene, render, ui, main, css de cine, puente y config. Sin APK hasta el final, sin push (Sofevi-toxic en V98).
// V107.0.0: Sin pill slim (Viridiana: «Quita tambien la pill slim de arriba»): ningun aviso emergente sobre el gameplay en ningun nivel/modo; toast solo en menus/pausa (errores criticos ya pausados), Cross sin callouts ni pill de combo (puntaje en HUD), Zona Cero sin notice ni frase de Sofia en juego. Informacion en HUD permanente, selector, pausa y fin de tramo. Geometria/enemigos/jefes/economia/par/guardado/canon intactos. Renueva ui, motocross_render, zona_cero, css y config. Sin APK hasta el final, sin push (Sofevi-toxic en V98).
// V106.0.0: Calzada noche viva (Viridiana: «Continua»; auditoria fresca: acto final del trailer el peor medido, lum 31 y 43% oscuro): noche levantada sin lavar (mul #7d8cba, vineta 0.38), asfalto mojado que devuelve la ciudad (estelas de farol/neon, charcos con reflejo del cielo, reflectores de guarnicion), linea amarilla de orilla y resplandor de Guadalajara tras la barranca. Geometria/economia/guardado intactos. Renueva chase_scene y config. Sin APK hasta el final, sin push (Sofevi-toxic en V98).
// V104.0.0: Multifamiliares a escala real (Viridiana: «Solucionalo» al limite V101 de altura comprimida): 38 u=1 m, piso 2,9 m, edificio 5 pisos 14,5 m=551 u detras del plano de juego con la plataforma como azotea, portal 2,15 m mas alto que Sofia (62 u); ruta/enemigos delante, apagon sigue apagon, solo capas verdaderas. Renueva guadalajara_scene y config. Sin APK ni zip de itch hasta el final.
// V103.0.0: Sincronizacion Zona Cero V42->V49 standalone (orden de Viridiana): suelo/esquinas con identidad visibles en gameplay real, sombras segun la hora, infectados y pickups del barrio y frames propios de los 7 jefes (112 frames). Candado tras La Calzada, progreso x/7, +50 por zona, guardados separados y puente intactos; fachadas taparias V78 selectivas con atlas POT. Renueva zona_cero.html y ui. Sin APK ni zip de itch hasta el final.
// V102.0.0: Cambios reales y visibles en cada nivel (orden de Viridiana): prop protagonista grande y animado con identidad del lugar en Escuela x3, Guadalajara x14, Submarino x3, Espacio, Parafalls x3, Huentitan y Metro L3 (render, anclado a superficies de la ruta, tras plataformas/enemigos/Sofia), Calzada x5 actos en la banqueta lejana, Cross x3 pistas tras el terreno y Puente Grande con reflectores de torre y helicoptero tras las entidades. Geometria/enemigos/economia/par/guardado intactos, Zona Cero integrada V42 intacta entonces. Renueva render/chase_render/motocross_render y puente_grande_sobrevive. Sin APK ni zip de itch hasta el final.
// V100.0.0: Solo capas verdaderas (Viridiana: quita las antiguas capas que quedaron por debajo): fuera vineta CSS duplicada, cielo/sol/luna bajo la imagen propia de Guadalajara, velo interior duplicado e hito fantasma sobre la foto, atmosfera V56, ambiente en mosaico sobre laminas, fachada terminal sobre la Plaza, cielo y relieve viejos en Cross y codigo muerto de fachadas; respaldos solo si falta la imagen verdadera. Renueva render, guadalajara_scene, motocross_render y game.css. Sin APK ni zip de itch hasta el final.
// V96.0.0: Patio de la secundaria vivo de noche (siguiente tramo peor tras re-auditar 50 capturas: entrada escuela_vecina lum 66,0 centro 78,0, lo peor; causa triple velo apilado sobre la lamina pintada: grado nocturno y vineta escuela suavizados, reflectores calidos y guirnalda de focos de posada tras la ruta, acotado a escuela_vecina, sin regenerar la escena ni lavar la noche); renueva render. Sin APK ni zip de itch hasta el final.
// V95.0.0: Plaza de las Jacarandas entrada viva (siguiente tramo peor tras re-auditar 50 capturas: entrada lum 65,2 oscuro 31,5 %, pie lum 34,6 banda casi negra; franja de suelo viva desde la entrada en Colonias/Plaza/Zapopan sin piso falso, copas con filo de luz, guirnalda alta y bajo cornisa, faroles mas altos, cantera calida, Rotonda/Degollado 0,44; sin lavar la noche); renueva guadalajara_scene. Sin APK ni zip de itch hasta el final.
// V94.0.0: Zona Cero sincronizado a la V42 standalone (backgrounds nuevos autorizados por Viridiana en las 7 zonas, sustituyen los V39; conservados candado tras La Calzada, progreso x/7, puente +50 por zona una vez, guardado separado, fachadas tapatias V78 selectivas con atlas POT y banner que no tapa); renueva config y ui. Sin APK ni zip de itch hasta el final.
// V93.0.0: Metro vivo Linea 3 Guadalajara (estacion iluminada: azulejo claro, franja magenta/dorada, letrero y mapa de linea, carteles abstractos, banda tactil, foso-refugio legible; mitad lum 63,0->medido en CAMBIOS_V93); renueva guadalajara_scene, render y config. Sin APK ni zip de itch hasta el final.
// V93.0.0: Plaza de las Jacarandas viva de noche (cielo violeta, imagen propia levantada solo en el tramo, Rotonda/Degollado legibles, faroles con guirnalda de focos, bancas y petalos cayendo, suelo plaza_noche; entrada lum 56,0->66,7 oscuro 42,4%->30,7%); renueva guadalajara_scene y config. Sin APK ni zip de itch hasta el final.
// Correccion sin banner en cinematica Cross (sobre V87.0.0 sin publicar, sin bump): banner de tramo y aviso A RAMPEAR esperan a que acabe/salte el flashback V86 y la llegada V85; borde verdoso limpio en la celda presente_cuenta de la hoja flashback. Renueva main (?v=112.0.0) y la hoja; CACHE con sufijo para que el cambio llegue a instalaciones V87. Sin APK ni zip de itch hasta el final.
// V87.0.0: efectos especiales y sonidos de moto Cross (motor motocross procedural ligado a gas/velocidad/aire/marchas, petardeo, zanja con salpicadura de lodo y motor que se ahoga, pool de particulas por calidad/calma); renueva audio, motocross, motocross_render, main y config. Sobre V86 flashback y V85 cinematica. Sin APK ni zip de itch hasta el final.
// V87.0.0: flashback de Papito Stoker en Cross (papa de Sofia, banderero de la pista, no corredor: cuenta la historia de los rivales y la carrera, 12 frames con dialogos, saltable, primera vez, antes de la llegada V85); renueva motocross_render, main y config. Sobre V85 cinematica de llegada. Sin APK ni zip de itch: quedan para el final, cuando Viridiana diga que el juego esta terminado.
// V83.0.0: nada tapa el juego (banner slim bajo el HUD, toast/bubble/card en zona segura, controles Cross mas bajos, giro/resize robusto con visualViewport y auto-sanacion, selector vertical sin JUGAR sobre la descripcion, tarjetas bloqueadas legibles, desbloqueo Zona Cero acotado, pausa/resultados con scroll); renueva config, progress, game, ui, main y css/v65_premium. Sin APK ni zip de itch: quedan para el final, cuando Viridiana diga que el juego esta terminado.
// V82.0.0: Zona Cero actualizado a la V41 standalone (barrio vivo por nivel V41 sobre interactivos/fondos V39 y secretos/retos/medallas V40) conservando jefes/modos V38, fachadas tapatias V78 en Centro/Tlaquepaque con atlas POT y puente/banner V77; renueva config.
// V62.3.0: pulido de La Calzada, caché renovado para persecución, audio y render; precarga dinámica del código que declara el HTML (script/link), del extra «Puente Grande: Sobrevive» y del
// enlace entre ambos. Antes la lista CODE se quedaba atrás cuando el HTML subía ?v= y el extra no estaba en el caché:
// sin conexión fallaban archivos recién versionados y el modo Sobrevive. Las navegaciones ignoran la query al buscar.
// V61.0.0: EL INICIO. Prólogo en la escuela de noche (posada larga: campana 21:22, Ruta 6 21:40), menú en el orden de
// la historia con fila EXTRAS · DESAFÍOS, JUGAR fijo en teléfono, textos sin la marca Roblox; precarga
// css/v61_inicio.css y renueva config.js, story.js, levels.js, toxifamilia.js, game.js, parafalls_builds.js,
// parafalls_roblox.js, render.js, ui.js, toxifamilia_cinematic.js y css/toxifamilia.css. El fondo
// assets/backgrounds/secretos/aula_escolar_oculta.webp cambia de contenido (misma ruta: lo renueva el CACHE nuevo).
// V60.6.1: WebP de Azoteas, Metro y Tlaquepaque en el precache; conservan fondos procedurales de respaldo.
// V60.6.0: imagen PNG original de Barranca y WebP optimizado precargado; se conserva el fondo procedural como respaldo.
// V60.4.0: arte del Drive: banqueta y tráfico de fondo en La Calzada, planetas y meteoritos pintados en la Luna,
// corrientes, ballenas y leviatán en el mar; precarga sus 6 hojas y renueva config.js, depth_layers.js y chase_render.js.
// V60.3.0: capas de profundidad (js/app/depth_layers.js: planetas y asteroides en la Luna, corrientes, luz y peces en
// el mar, bruma, pájaros y hojas); la película va de corrido; sin la capa vieja de meteoritos; renueva render.js.
// V60.2.0: selector de paradas con detalle y LA PELÍCULA (todas las cinemáticas en orden); precarga css/v60_2_cine.css
// y renueva config.js, contracts.js, ui.js, main.js y toxifamilia_cinematic.js.
// V60.1.0: acabado de los mundos pintados (cámara entre los muros en el mar, la Luna y Parafalls; cielo y nubes de
// Parafalls), Guadalajara sin losa en los muros y polvo al aterrizar; renueva config.js, game.js y render.js.
// V60.0.0: pantalla de título, menú nuevo, continuar, logros y estadísticas, créditos, dibujo interpolado (más fluido)
// y golpes con pausa breve; precarga js/core/progress.js, js/core/interp.js y css/v60_pro.css.
// V59.2.0: audio parejo por Web Audio y bucle nuevo de calle; fuera de la precarga 2 pistas que nada usaba; texto grande.
// V59.1.0: Guadalajara con su imagen completa por tramo y fundido en las uniones; cielo de los lados sin sol; mando.
// V64.3.0: se juntan las dos ramas (desafíos de Cross de la rama principal + nivel del tren); renueva config,
// motocross, motocross_render, ui y main.
// V63.6.0: ceremonia de estrellas en los resultados; renueva config.js, ui.js, main.js y game.css.
// V64.2.0: nivel del tren (Línea 3 · Hora pico): trenes con semáforo en cuatro vías y la cochera, fosos de refugio, vagones
// estacionados, exprés, techo surfeable y palanca contra el jefe; renueva config, obstacles, world, levels,
// huentitan_metro, contracts, game, guadalajara_tapatio, interp, story, render, audio y ui.
// V64.1.0: app Android (APK): Atrás del sistema, exportar partida con «Guardar como» y sin service worker dentro de
// la app; renueva config, ui y main.
// V64.0.0: presentación épica de jefes (barra grande, tarjeta de entrada, sello ¡VENCIDO!) y logo nuevo; renueva
// config, render, audio, ui, main y añade css/v64_epico.css.
// V63.7.0: jefe final de Cascadas del Cielo (El Gran Guardián de la Cascada); renueva enemies, levels, contracts, game,
//          render, audio, ui, main, config y game.css.
// V63.5.0: tarjetas de tramo de La Calzada con panorámica; renueva config.js, ui.js, main.js y game.css.
// V63.4.0: saltar al empezar un tramo ya no reprueba el tramo de arriba; el letrero espera a la tarjeta del tramo;
// renueva config.js, game.js y ui.js.
// V63.3.0: La Calzada con arte aportado: patrulla, sedán, taxi y vocho recortados del fondo blanco y llama de nitro;
// renueva chase_render.js y config.js y precarga assets/calzada/vehiculos/*.webp y assets/calzada/fx/nitro_llama.webp.
// V63.3.0 (de la rama principal, entra en V64.3.0): Cross con desafíos únicos por pista, progreso visible, bonus de repetición y resultado detallado.
// V63.2.0: Cross con suspensión real (resorte amortiguado y rebote leve) y ejes calibrados (inclinación analógica,
// RT acelerador, LT reversa); renueva config.js, motocross.js, interp.js, motocross_render.js, input.js, audio.js y main.js.
// V63.1.0: pasos por superficie, tono vivo de efectos, encuadre de jefes, pausa al desconectar el mando y
// opciones nuevas; renueva game.js, audio.js, main.js, ui.js, render.js y el HTML de Opciones.
// V63.0.0: pulido profesional (física, controles, audio y cine por mundo); renueva config.js, physics.js, game.js,
// render.js, input.js, audio.js y main.js. CODE se regenera desde las etiquetas del HTML: corrige toxifamilia.js y
// toxifamilia_cinematic.js, que el HTML pedía en ?v=61.1.0 y el precache guardaba en ?v=61.0.0 (sin conexión no coincidían).
// V59.0.0: salto de versión a V59 (mismo juego que V58.8.43); CACHE nuevo para que las instalaciones se actualicen.
// V58.8.42: el mar vuelve a sus láminas (isla, ciudad hundida y abismo) y Sofía maneja la moto azul con 21 poses.
// V58.8.41: La Escuela en 2.5D (cámara que se acerca e inclina, primer plano con paralaje, sombras en la pared, luz y bruma).
// V58.8.40: Doña Tóxica con su arte (cinemáticas, retrato de radio y tienda); fuera las siluetas SVG.
// V58.8.39: acabado visual (bordes de panel difuminados, brillo de cristales, avisos y HUD) y panel pintado más ligero.
// V58.8.38: menú sin encimarse, fondos de Guadalajara con la ciudad lejana limpia (franja nueva), portada del espacio recortada.
// V58.8.37: la Señora de la Cuchara en su scooter rosa, jefa del tramo 3 de la Calzada (hoja nueva en el precache).
// V58.8.36: poses de daño de la Sofía cúbica (sofia_atlas.png crece a 2048 × 1280 en la misma ruta: lo renueva el CACHE nuevo).
// V58.8.35: capas de ambiente con suavizado ligero (render.js), aviso bajo el letrero (ui.js) y combo de Sofía Roblox.
// V58.8.34: cuadros de la transformación de Sofía a Roblox con la exportación más nítida (mismas rutas: los renueva el CACHE nuevo).
// V58.8.33: atlas de la Sofía cúbica oficial en Parafalls (el PNG cambia de contenido: lo renueva el CACHE nuevo).
// V58.8.32: Parafalls con la Sofía Roblox oficial (hoja de transformación) en toda su cinemática.
// V58.8.31: calidad adaptable en la Calzada, motor de la moto y cortinilla de jefes.
// V58.8.30: historia consolidada (vestuario de Sofía igual que al jugar, jefes nuevos en cinemáticas) y llantas que giran en la Calzada.
// V58.8.29: jefes de «RECURSOS_CURADOS_V1» (Poseidón, Pulpo Rey, Emperador Marciano y El Maestro en moto roja).
// V58.8.28: enemigos secretos extra (robot centinela, murciélago alienígena, piraña furiosa y medusa eléctrica).
// V58.8.27: banco de cristales, tienda de mejoras, calificación por misión y reparto protagonista por tramo.
// V58.8.26: perseguidores en moto en La Calzada (el niño de las piedras y El Maestro Enojón).
// V58.8.25: La Calzada en la moto de Doña Tóxica, panoramas de la Calzada y cinemática «la moto de mi mamá».
// V58.8.24: misión especial LA CALZADA (persecución en el camión de la Ruta 6) y sus cinemáticas; contratos de
// tramo (cada tramo es una misión con objetivo, opcional y efecto: noche, lluvia o viento).
// Precarga el juego completo (código versionado, fondos de los niveles —incluidos submarino y espacial—, sprites y audio) para jugar sin red.
// Cachés anteriores: camion-v55-parallax-real (V55), camion-v57-thematic-villains (V57), camion-v58-mundos-al-doble (V58),
// camion-v58-1-mundos-pintados (V58.1). Se invalidan al activar esta versión (V58.2: mar submarino, enemigos marinos
// con atlas, cuerdas para columpiarse y la cinemática de la llegada al mar), camion-v58-2-llegada-al-mar (V58.2).
// V58.3: Sofía buceando solo dentro del agua del mar y la banda sonora de fondo del mundo marino (camion-v58-3-buceo-y-banda-mar).
// V58.4: corrientes marinas fuertes en el mar y lluvia de asteroides en la Luna (camion-v58-4-corrientes-asteroides).
// V58.5: correcciones de la revisión completa (cinemática del mar, textos del menú) y entrega empaquetada (camion-v58-5-entrega).
// V58.6: menú compacto, apertura en penumbra, ropa por nivel y la barda con vidrios que se cruza con el columpio
// (camion-v58-6-menu-columpio).
// V58.7: zonas secretas del mar y de la Luna, sus enemigos, el Pulpo del Abismo y El Maestro Enojón.
// V58.8.11: canal a 2× nativo, colisiones retocadas y parallax transparente de plancton/burbujas.
// V58.8.12: parallax ambiental Guadalajara V58.4.1 adaptado (cielo + ciudad lejana; mapas intactos).
// Cada instalación mantiene el caché de su propia carpeta.
const SCOPE = self.registration.scope;
const CACHE_PREFIX = 'camion-web:' + SCOPE + '|';
const CACHE = CACHE_PREFIX + '116.5.0';
const CODE=["css/game.css?v=116.5.0", "css/toxifamilia_style.css?v=58.8.17", "css/toxifamilia.css?v=61.0.0", "css/release_visual.css?v=116.5.0", "css/v60_pro.css?v=116.5.0", "css/v60_2_cine.css?v=116.5.0", "css/v61_inicio.css?v=116.5.0", "css/v62_premium.css?v=62.3.0", "css/v64_epico.css?v=64.0.0", "css/v65_console4k.css?v=116.5.0", "css/v65_premium.css?v=116.5.0", "css/v116_menu.css?v=116.5.0", "js/core/util.js?v=58.8.1", "js/core/config.js?v=116.5.0", "js/core/parafalls_data.js?v=58.8.13", "js/core/levels.js?v=116.5.0", "js/core/story.js?v=116.5.0", "js/core/toxifamilia_style.js?v=68.1.0", "js/core/toxifamilia.js?v=116.5.0", "js/core/physics.js?v=116.5.0", "js/core/enemies.js?v=116.5.0", "js/core/obstacles.js?v=72.0.0", "js/core/contracts.js?v=72.0.0", "js/core/upgrades.js?v=68.0.0", "js/core/progress.js?v=116.5.0", "js/core/world.js?v=116.5.0", "js/core/parafalls_builds.js?v=61.0.0", "js/core/parafalls_roblox.js?v=116.5.0", "js/core/espacial_orbital.js?v=116.5.0", "js/core/escuela_posada.js?v=68.0.0", "js/core/guadalajara_tapatio.js?v=116.5.0", "js/core/submarino_abisal.js?v=68.0.0", "js/core/huentitan_metro.js?v=116.5.0", "js/core/game.js?v=116.5.0", "js/core/chase.js?v=116.5.0", "js/core/motocross.js?v=116.5.0", "js/core/interp.js?v=116.5.0", "js/app/lienzo.js?v=116.5.0", "js/app/art_data.js?v=116.5.0", "js/app/art_secretos.js?v=58.8.6", "js/app/art_extra.js?v=58.8.29", "js/app/art_production.js?v=58.8.1", "assets/player/sofia_roblox/sofia_atlas_data.js?v=58.8.36", "assets/player/sofia_roblox/sofia_parafalls_adapter.js?v=58.8.36", "js/app/parafalls_roblox_atlases.js?v=58.8.14", "js/app/fx_nextgen.js?v=116.5.0", "js/app/gdl_paisaje.js?v=116.5.0", "js/app/render.js?v=116.5.0", "js/app/guadalajara_scene.js?v=116.5.0", "js/app/depth_layers.js?v=116.5.0", "js/app/chase_scene.js?v=116.5.0", "js/app/chase_render.js?v=116.5.0", "js/app/motocross_render.js?v=116.5.0", "js/app/input.js?v=116.5.0", "js/app/audio.js?v=116.5.0", "js/app/ui.js?v=116.5.0", "js/app/main.js?v=116.5.0", "js/app/toxifamilia_cinematic.js?v=61.1.0", "js/app/puente_grande_bridge.js?v=116.5.0"];
const SHELL=['Se_Me_Fue_El_Camion.html','index.html','zona_cero.html','assets/zona_cero/menu_centro.webp','assets/zona_cero/entrada_arcos.webp','assets/zona_cero/desbloqueo_minerva.webp','assets/zona_cero/fachadas_guadalajara.webp','manifest.webmanifest','icon-192.png','icon-512.png','icon-512-maskable.png','assets/audio/cancion_fondo_v40.mp3','assets/audio/ambiente_escuela_v24.mp3','assets/audio/ambiente_calles_guadalajara_v59_2.mp3','assets/audio/luna_maullido_v24.mp3','assets/audio/morita_maullido_v24.mp3','assets/audio/luna_ronroneo_v31.mp3','assets/audio/morita_ronroneo_v31.mp3','assets/audio/luna_alerta_v31.mp3','assets/audio/morita_alerta_v31.mp3','assets/audio/sofia_otro_gato_usuario_v38.mp3','assets/audio/mar_chinos_de_seda_fondo_v58_3.mp3','assets/audio/motor_camion_guadalajara_v25.mp3','assets/audio/boss_intro_v37.mp3','assets/audio/boss_windup_v37.mp3','assets/audio/boss_hit_v37.mp3','assets/audio/boss_defeat_v37.mp3','assets/vehicles/camion_frame_01.png','assets/vehicles/camion_frame_02.png','assets/vehicles/camion_frame_03.png','assets/vehicles/camion_frame_04.png','assets/companions/luna.png','assets/companions/luna_shoulder.png','assets/companions/morita.png','assets/companions/morita_shoulder.png'];
const SCENES=["assets/scenes/generated/anden_tren_ligero_guadalajara.webp", "assets/scenes/generated/guadalajara_colonia_noche.webp", "assets/scenes/generated/mercado_tapatio_amanecer.webp", "assets/scenes/generated/parque_metropolitano_atardecer.webp", "assets/scenes/generated/barranca_verde.webp", "assets/scenes/generated/azoteas_colonia.webp", "assets/scenes/generated/metro_linea3.webp", "assets/scenes/generated/tlaquepaque_callejon.webp", "assets/scenes/generated/plaza_jacarandas_noche.webp", "assets/scenes/generated/terminal_guadalajara_amanecer.webp", "assets/scenes/generated/zapopan_basilica_noche.webp", "assets/scenes/guadalajara_pro_v2/bg_guadalajara_pro_v2.webp", "assets/scenes/guadalajara_pro_v2/nubes_guadalajara.webp", "assets/scenes/finales/ciudad_calle.webp", "assets/scenes/finales/espacial_piso.webp", "assets/scenes/finales/espacial_nave.webp", "assets/scenes/guadalajara_pro_v2/transit_street.webp", "assets/scenes/guadalajara_pro_v2/bg_portales_pro_v2.webp", "assets/scenes/guadalajara_pro_v2/bg_centro_historico_pro_v2.webp", "assets/scenes/guadalajara_pro_v2/architecture_guadalajara_pro_v2.png", "assets/scenes/guadalajara_pro_v2/architecture_portales_pro_v2.png", "assets/scenes/guadalajara_pro_v2/architecture_centro_historico_pro_v2.png", "assets/scenes/school_miguel_hidalgo/01_aulas_superiores.webp", "assets/scenes/school_miguel_hidalgo/02_patio_escolar.webp", "assets/scenes/school_miguel_hidalgo/03_conserjeria_entrada.webp", "assets/scenes/generated/metro_subterraneo_v116.webp", "assets/scenes/generated/barranca_bosque_lago_v116.webp", "assets/scenes/generated/terminal_guadalajara_amanecer_p.webp"];
const ART=["assets/player/sofia/air_01.png", "assets/player/sofia/cheer_01.png", "assets/player/sofia/cheer_02.png", "assets/player/sofia/cheer_03.png", "assets/player/sofia/dive_01.png", "assets/player/sofia/idle_01.png", "assets/player/sofia/kick_01.png", "assets/player/sofia/kick_02.png", "assets/player/sofia/kick_03.png", "assets/player/sofia/kick_04.png", "assets/player/sofia/land_01.png", "assets/player/sofia/run_01.png", "assets/player/sofia/run_02.png", "assets/player/sofia/run_03.png", "assets/player/sofia/run_04.png", "assets/player/sofia/jump_01.png", "assets/player/sofia/fall_01.png", "assets/player/sofia/jump_00.png", "assets/player/sofia/jump_02.png", "assets/player/sofia/air_02.png", "assets/player/sofia/fall_02.png", "assets/player/sofia/land_00.png", "assets/player/sofia/land_02.png", "assets/player/sofia/hurt_01.png", "assets/player/sofia/dead_01.png", "assets/player/sofia/climb_01.png", "assets/player/sofia/hang_01.png", "assets/platforms/brick.png", "assets/platforms/concrete.png", "assets/platforms/hazard.png", "assets/platforms/scaffold.png", "assets/platforms/stone_long.png", "assets/platforms/stone_moss.png", "assets/platforms/stone_rocks.png", "assets/platforms/stone_slim.png", "assets/platforms/stone_small.png", "assets/platforms/tiles_a.png", "assets/platforms/tiles_b.png", "assets/platforms/wood_table.png", "assets/platforms/plank.png", "assets/player/sofia/swim_atlas.png", "assets/enemies/v50/dog/alert_02.png", "assets/enemies/v50/dog/alert_03.png", "assets/enemies/v50/dog/dead_01.png", "assets/enemies/v50/dog/walk_02.png", "assets/enemies/v50/dog/walk_03.png", "assets/enemies/v50/dog/walk_04.png", "assets/enemies/v50/kid/alert_01.png", "assets/enemies/v50/kid/alert_02.png", "assets/enemies/v50/kid/alert_03.png", "assets/enemies/v50/kid/alert_04.png", "assets/enemies/v50/kid/alert_05.png", "assets/enemies/v50/kid/dead_02.png", "assets/enemies/v50/kid/hurt_01.png", "assets/enemies/v50/kid/hurt_02.png", "assets/enemies/v50/kid/hurt_03.png", "assets/enemies/v50/kid/idle_01.png", "assets/enemies/v50/kid/idle_02.png", "assets/enemies/v50/kid/idle_03.png", "assets/enemies/v50/kid/idle_04.png", "assets/enemies/v50/kid/idle_05.png", "assets/enemies/v50/kid/idle_06.png", "assets/enemies/v50/kid/walk_01.png", "assets/enemies/v50/kid/walk_02.png", "assets/enemies/v50/kid/walk_03.png", "assets/enemies/v50/kid/walk_04.png", "assets/enemies/v50/kid/walk_05.png", "assets/enemies/v50/kid/walk_06.png", "assets/enemies/v50/rat/alert_01.png", "assets/enemies/v50/rat/alert_02.png", "assets/enemies/v50/rat/alert_04.png", "assets/enemies/v50/rat/dead_01.png", "assets/enemies/v50/rat/hurt_01.png", "assets/enemies/v50/rat/hurt_02.png", "assets/enemies/v50/rat/hurt_03.png", "assets/enemies/v50/rat/hurt_04.png", "assets/enemies/v50/rat/walk_01.png", "assets/enemies/v50/rat/walk_02.png", "assets/enemies/v50/rat/walk_03.png", "assets/backgrounds/atlas_parallax_city.webp"];
const CAT_FRAMES=['luna','morita'].flatMap(cat=>['idle','walk'].flatMap(action=>Array.from({length:action==='idle'?6:4},(_,i)=>`assets/companions/${cat}_${action}_v38_0${i+1}.png`)));
// V53 · gatitas submarinas (6 idle + 4 walk + hombro por gata).
const SUB_FRAMES=['luna','morita'].flatMap(cat=>[...Array.from({length:6},(_,i)=>`assets/companions/sub/${cat}_idle_sub_0${i+1}.png`),...Array.from({length:4},(_,i)=>`assets/companions/sub/${cat}_walk_sub_0${i+1}.png`),`assets/companions/sub/${cat}_shoulder_sub.png`]);
// V53 + V60.14 · variantes de aspecto de Sofía (uniforme escolar y rosa): los 21 frames completos.
const NINA_VARIANTS=['uniforme','rosa'].flatMap(v=>['idle_01','run_01','run_02','run_03','run_04','air_01','land_01','dive_01','kick_01','kick_02','kick_03','kick_04','cheer_01','cheer_02','cheer_03','jump_01','fall_01','jump_00','jump_02','air_02','fall_02','land_00','land_02','hurt_01','dead_01','climb_01','hang_01'].map(f=>`assets/player/variants/${v}/${f}.png`));
// V58: fondos del tamaño del nivel (capas aportadas), mar, órbita y siluetas de la cinemática ARCHIVO 01.
const V58_ART=["assets/cinematica/toxica/toxica_pie_00.webp", "assets/cinematica/toxica/toxica_pie_01.webp", "assets/cinematica/toxica/toxica_pie_02.webp", "assets/cinematica/toxica/toxica_pie_03.webp", "assets/cinematica/toxica/toxica_combo_00.webp", "assets/cinematica/toxica/toxica_combo_01.webp", "assets/cinematica/toxica/toxica_combo_02.webp", "assets/cinematica/toxica/toxica_combo_03.webp", "assets/cinematica/toxica/toxica_combo_04.webp", "assets/cinematica/toxica/toxica_combo_05.webp", "assets/cinematica/toxica/toxica_retrato_00.webp", "assets/cinematica/toxica/toxica_retrato_01.webp", "assets/parallax/guadalajara/azoteas/00_cielo_degradado.webp", "assets/parallax/guadalajara/azoteas/01_nubes_reales.webp", "assets/parallax/guadalajara/azoteas/02_arquitectura_anclada.webp", "assets/parallax/guadalajara/azoteas/03_reflejos_luces.webp", "assets/parallax/guadalajara/azoteas/04_bruma_frontal.webp", "assets/parallax/guadalajara/barrios_inferiores/00_cielo_degradado.webp", "assets/parallax/guadalajara/barrios_inferiores/01_nubes_reales.webp", "assets/parallax/guadalajara/barrios_inferiores/02_arquitectura_anclada.webp", "assets/parallax/guadalajara/barrios_inferiores/03_reflejos_luces.webp", "assets/parallax/guadalajara/barrios_inferiores/04_bruma_frontal.webp", "assets/parallax/guadalajara/mercado_parque/00_cielo_degradado.webp", "assets/parallax/guadalajara/mercado_parque/01_nubes_reales.webp", "assets/parallax/guadalajara/mercado_parque/02_arquitectura_anclada.webp", "assets/parallax/guadalajara/mercado_parque/03_reflejos_luces.webp", "assets/parallax/guadalajara/mercado_parque/04_bruma_frontal.webp", "assets/parallax/guadalajara_v584/00_cielo_atardecer_sin_sol.webp", "assets/parallax/guadalajara_v584/00_cielo_atardecer.webp", "assets/parallax/guadalajara_v584/01_ciudad_lejana_franja.webp"];
// V58.8.42: el mar vuelve a sus láminas (isla, ciudad hundida y abismo) y la arena del santuario; Luna conserva sus páginas V5.
const DEPTH_ART=["assets/parallax/espacial/depth_v6/cielo_luna.webp", "assets/parallax/marino/depth_v5/corrientes.webp", "assets/parallax/marino/depth_v5/fauna.webp", "assets/parallax/marino/abyss_v7/01_marino_base_isla.webp", "assets/parallax/marino/abyss_v7/02_marino_base_ciudad.webp", "assets/parallax/marino/abyss_v7/03_marino_base_abismo.webp", "assets/parallax/marino/abyss_v7/04_santuario_poseidon.webp", "assets/parallax/espacial/depth_v5/background/page_01.webp", "assets/parallax/espacial/depth_v5/background/page_02.webp", "assets/parallax/espacial/depth_v5/background/page_03.webp", "assets/parallax/espacial/depth_v5/layers/01_estrellas_lejanas.png", "assets/parallax/espacial/depth_v5/layers/04_naves_satelites.png", "assets/parallax/espacial/depth_v5/layers/06_polvo_caverna.png", "assets/parallax/espacial/depth_v5/layers/07_luz_cristales.png", "assets/parallax/marino/depth_v4/layers/05_plancton_flotante.png", "assets/parallax/marino/depth_v4/layers/06_burbujas_ligeras.png"]
// V58.8.13 · Parafalls PRO V2: tres escenas más sus seis capas ambientales.
const ROBLOX_PARAFALLS_ART=['assets/player/sofia_roblox/sofia_atlas.png','assets/companions/roblox_parafalls/luna/atlas.png','assets/companions/roblox_parafalls/morita/atlas.png'];
// V58.8.24: La Calzada (moto de Doña Tóxica, panoramas y cinemática «la moto de mi mamá»).
// V58.8.28: enemigos secretos extra (atlas limpios).
const EXTRA_FOES_ART=['assets/enemies/extra/robot_centinela.webp','assets/enemies/extra/murcielago_alienigena.webp','assets/enemies/extra/pirana_furiosa.webp','assets/enemies/extra/medusa_electrica.webp','assets/enemies/extra/marciano_v2.webp','assets/enemies/extra/poseidon_v2.webp','assets/enemies/extra/pulpo_rey.webp','assets/enemies/extra/emperador_marciano.webp'];
const CALZADA_ART=["assets/motocross/pista_cross.webp", "assets/motocross/pista_canon.webp", "assets/motocross/pista_volcan.webp", "assets/motocross/tierra.webp", "assets/motocross/moto_cross_sheet.webp", "assets/motocross/moto_cross_sheet_v2.webp", "assets/motocross/cross_flashback_sheet.webp", "assets/motocross/cross_intro_sheet.webp", "assets/calzada/parallax/traffic_cars.webp", "assets/calzada/parallax/sidewalk_people.webp", "assets/calzada/parallax/jacarandas.webp", "assets/calzada/parallax/faroles.webp", "assets/calzada/cine/moto_mama_01.webp", "assets/calzada/cine/moto_mama_02.webp", "assets/calzada/cine/moto_mama_03.webp", "assets/calzada/cine/moto_mama_04.webp", "assets/calzada/cine/moto_mama_05.webp", "assets/calzada/cine/moto_mama_06.webp", "assets/calzada/cine/moto_mama_07.webp", "assets/calzada/cine/moto_mama_08.webp", "assets/calzada/cine/moto_mama_09.webp", "assets/calzada/enemigos/maestro_11.webp", "assets/calzada/enemigos/maestro_12.webp", "assets/calzada/enemigos/maestro_13.webp", "assets/calzada/enemigos/maestro_21.webp", "assets/calzada/enemigos/maestro_22.webp", "assets/calzada/enemigos/maestro_23.webp", "assets/calzada/enemigos/maestro_31.webp", "assets/calzada/enemigos/maestro_32.webp", "assets/calzada/enemigos/maestro_33.webp", "assets/calzada/enemigos/maestro_41.webp", "assets/calzada/enemigos/maestro_42.webp", "assets/calzada/enemigos/maestro_43.webp", "assets/calzada/enemigos/maestro_jefe_moto.webp", "assets/calzada/enemigos/senora_cuchara_scooter.webp", "assets/calzada/enemigos/nino_11.webp", "assets/calzada/enemigos/nino_12.webp", "assets/calzada/enemigos/nino_13.webp", "assets/calzada/enemigos/nino_21.webp", "assets/calzada/enemigos/nino_22.webp", "assets/calzada/enemigos/nino_23.webp", "assets/calzada/enemigos/nino_31.webp", "assets/calzada/enemigos/nino_32.webp", "assets/calzada/enemigos/nino_33.webp", "assets/calzada/enemigos/nino_41.webp", "assets/calzada/enemigos/nino_42.webp", "assets/calzada/enemigos/nino_43.webp", "assets/calzada/fondos/agua_azul.webp", "assets/calzada/fondos/macro_calzada.webp", "assets/calzada/fondos/mercado_san_juan.webp", "assets/calzada/fondos/morelos.webp", "assets/calzada/moto/sofia_moto_azul.webp", "assets/calzada/moto/sofia_moto_azul_vuelo.webp", "assets/calzada/vehiculos/patrulla_persecucion.webp", "assets/calzada/vehiculos/trafico_sedan.webp", "assets/calzada/vehiculos/trafico_taxi.webp", "assets/calzada/vehiculos/trafico_vocho.webp", "assets/calzada/vehiculos/suv_zopilotes.webp", "assets/calzada/vehiculos/trafico_pickup.webp", "assets/calzada/vehiculos/trafico_microbus.webp", "assets/calzada/vehiculos/trailer_zopilotes.webp", "assets/calzada/fx/nitro_llama.webp", "assets/calzada/tarjetas/arranque.webp", "assets/calzada/tarjetas/rampas.webp", "assets/calzada/tarjetas/trailer.webp"];
const PARAFALLS_CINEMATIC=['assets/cinematica/parafalls/sofia_roblox_01.webp','assets/cinematica/parafalls/sofia_roblox_02.webp','assets/cinematica/parafalls/sofia_roblox_03.webp','assets/cinematica/parafalls/sofia_roblox_04.webp','assets/cinematica/parafalls/sofia_roblox_05.webp','assets/cinematica/parafalls/sofia_roblox_06.webp','assets/cinematica/parafalls/sofia_roblox_07.webp','assets/cinematica/parafalls/sofia_roblox_08.webp','assets/cinematica/parafalls/sofia_roblox_09.webp','assets/cinematica/parafalls/sofia_roblox_10.webp','assets/cinematica/parafalls/sofia_roblox_11.webp','assets/cinematica/parafalls/sofia_roblox_12.webp','assets/cinematica/parafalls/forest_approach.webp','assets/cinematica/parafalls/portal_reveal.webp','assets/cinematica/parafalls/estoker_roblox.webp','assets/cinematica/parafalls/luna_idle_00.png','assets/cinematica/parafalls/luna_idle_01.png','assets/cinematica/parafalls/morita_idle_00.png','assets/cinematica/parafalls/morita_idle_01.png'];
const PARAFALLS_ART=['assets/scenes/waterfalls/parafalls_v2/scene_01.webp','assets/scenes/waterfalls/parafalls_v2/scene_02.webp','assets/scenes/waterfalls/parafalls_v2/scene_03.webp','assets/scenes/waterfalls/parafalls_v2/depth/atmosphere_01.webp','assets/scenes/waterfalls/parafalls_v2/depth/foreground_01.webp','assets/scenes/waterfalls/parafalls_v2/depth/atmosphere_02.webp','assets/scenes/waterfalls/parafalls_v2/depth/foreground_02.webp','assets/scenes/waterfalls/parafalls_v2/depth/atmosphere_03.webp','assets/scenes/waterfalls/parafalls_v2/depth/foreground_03.webp','assets/scenes/waterfalls/parafalls_v2/depth/clouds_back.webp','assets/scenes/waterfalls/parafalls_v2/depth/clouds_front.webp'];
// V58.1: personajes con traje (atlas aportados): Sofía y gatitas astronautas, niño gordito astronauta y buzo.
const CAST=["assets/player/astronauta/climb.webp", "assets/player/astronauta/dash.webp", "assets/player/astronauta/dead.webp", "assets/player/astronauta/down.webp", "assets/player/astronauta/fall.webp", "assets/player/astronauta/hang.webp", "assets/player/astronauta/hurt.webp", "assets/player/astronauta/idle.webp", "assets/player/astronauta/jetpack.webp", "assets/player/astronauta/jump.webp", "assets/player/astronauta/kick_1.webp", "assets/player/astronauta/kick_2.webp", "assets/player/astronauta/land.webp", "assets/player/astronauta/rise.webp", "assets/player/astronauta/victory_1.webp", "assets/player/astronauta/victory_2.webp", "assets/player/astronauta/victory_3.webp", "assets/player/astronauta/walk_a.webp", "assets/player/astronauta/walk_b.webp", "assets/companions/space/luna_idle.webp", "assets/companions/space/luna_jump.webp", "assets/companions/space/luna_walk_a.webp", "assets/companions/space/luna_walk_b.webp", "assets/companions/space/morita_idle.webp", "assets/companions/space/morita_jump.webp", "assets/companions/space/morita_walk_a.webp", "assets/companions/space/morita_walk_b.webp", "assets/enemies/v50/kid_astronauta/guard.webp", "assets/enemies/v50/kid_astronauta/hurt.webp", "assets/enemies/v50/kid_astronauta/idle_01.webp", "assets/enemies/v50/kid_astronauta/idle_02.webp", "assets/enemies/v50/kid_astronauta/idle_03.webp", "assets/enemies/v50/kid_astronauta/idle_04.webp", "assets/enemies/v50/kid_astronauta/jump_air.webp", "assets/enemies/v50/kid_astronauta/jump_prepare.webp", "assets/enemies/v50/kid_astronauta/land.webp", "assets/enemies/v50/kid_astronauta/throw_prepare.webp", "assets/enemies/v50/kid_astronauta/throw_projectile.webp", "assets/enemies/v50/kid_astronauta/throw_recovery.webp", "assets/enemies/v50/kid_astronauta/throw_release.webp", "assets/enemies/v50/kid_astronauta/throw_windup.webp", "assets/enemies/v50/kid_astronauta/victory.webp", "assets/enemies/v50/kid_astronauta/walk_01.webp", "assets/enemies/v50/kid_astronauta/walk_02.webp", "assets/enemies/v50/kid_astronauta/walk_03.webp", "assets/enemies/v50/kid_astronauta/walk_04.webp", "assets/enemies/v50/kid_astronauta/walk_05.webp", "assets/enemies/v50/kid_buzo/guard.webp", "assets/enemies/v50/kid_buzo/hurt.webp", "assets/enemies/v50/kid_buzo/idle_01.webp", "assets/enemies/v50/kid_buzo/idle_02.webp", "assets/enemies/v50/kid_buzo/idle_03.webp", "assets/enemies/v50/kid_buzo/idle_04.webp", "assets/enemies/v50/kid_buzo/jump_air.webp", "assets/enemies/v50/kid_buzo/jump_prepare.webp", "assets/enemies/v50/kid_buzo/land.webp", "assets/enemies/v50/kid_buzo/throw_prepare.webp", "assets/enemies/v50/kid_buzo/throw_projectile.webp", "assets/enemies/v50/kid_buzo/throw_recovery.webp", "assets/enemies/v50/kid_buzo/throw_release.webp", "assets/enemies/v50/kid_buzo/throw_windup.webp", "assets/enemies/v50/kid_buzo/victory.webp", "assets/enemies/v50/kid_buzo/walk_01.webp", "assets/enemies/v50/kid_buzo/walk_02.webp", "assets/enemies/v50/kid_buzo/walk_03.webp", "assets/enemies/v50/kid_buzo/walk_04.webp", "assets/enemies/v50/kid_buzo/walk_05.webp", "assets/enemies/v50/kid_piedra.webp"];
// V58.2: atlas de los enemigos marinos (tiburón, piraña, pulpo y Poseidón) y la cinemática de la llegada al mar.
const MAR='assets/cinematica/marino/',marSeq=(n,c)=>Array.from({length:c},(_,i)=>MAR+n+'_'+String(i).padStart(2,'0')+'.webp');
const V582=[...['tiburon','tiburon_fx','pirana','pirana_fx','pulpo','poseidon','poseidon_fx'].map(f=>'assets/enemies/marinos/'+f+'.webp'),
 ...['fondo_isla_cima','fondo_isla_orilla','fondo_playa','fondo_costa','fondo_descenso','fondo_santuario'].map(f=>MAR+f+'.webp'),
 ...['original','uniforme','rosa'].flatMap(l=>marSeq('sofia_'+l+'_asombro',6)),...marSeq('paseo_mano',12),...marSeq('estoker_platica',12),
 ...marSeq('estoker_explica',7),...marSeq('tiburon_nado',7),...marSeq('pirana_nado',7),...marSeq('pulpo_flota',6),...marSeq('pulpo_tinta',6),
 ...marSeq('poseidon_rey',6),
 // V58.8.30: el Poseidón nuevo y el Emperador Marciano también en las cinemáticas (recuerdo del templo y presentaciones).
 ...[0,1,2].map(i=>'assets/cinematica/espacio/emperador_0'+i+'.webp')];
// V58.7: atlas limpios de los enemigos secretos y de los jefes nuevos, y los fondos de las dos zonas secretas.
const V587=[...['pulpito','buzito','marciano','astronino'].map(f=>'assets/enemies/secretos/'+f+'.webp'),
 ...['maestro','pulpo_abismo'].map(f=>'assets/enemies/jefes/'+f+'.webp'),
 ...['marino_oculto','espacial_oculto'].map(f=>'assets/backgrounds/secretos/'+f+'.webp')];
const PRODUCTION_ASSETS=["assets/production/luna_space/atlas.json","assets/production/luna_space/atlas.png","assets/production/luna_sub/atlas.json","assets/production/luna_sub/atlas.png","assets/production/maestro_enojon/atlas.json","assets/production/maestro_enojon/atlas.png","assets/production/marciano_espacial/atlas.json","assets/production/marciano_espacial/atlas.png","assets/production/morita_space/atlas.json","assets/production/morita_space/atlas.png","assets/production/morita_sub/atlas.json","assets/production/morita_sub/atlas.png","assets/production/nino_espacial/atlas.json","assets/production/nino_espacial/atlas.png","assets/production/nino_marino/atlas.json","assets/production/nino_marino/atlas.png","assets/production/pulpo_abismo/atlas.json","assets/production/pulpo_abismo/atlas.png","assets/production/pulpo_marino/atlas.json","assets/production/pulpo_marino/atlas.png","assets/production/sofia_astronauta/atlas.json","assets/production/sofia_astronauta/atlas.png","assets/production/sofia_buceadora/atlas.json","assets/production/sofia_buceadora/atlas.png","assets/production/tiburon_feroz/atlas.json","assets/production/tiburon_feroz/atlas.png"];
const EXTRA_ASSETS = [
  'assets/ui/worlds_v21/escuela.webp',
  'assets/ui/worlds_v21/espacial.webp',
  'assets/ui/worlds_v21/guadalajara.webp',
  'assets/ui/worlds_v21/luna.webp',
  'assets/ui/worlds_v21/morita.webp',
  'assets/ui/worlds_v21/parafalls.webp',
  'assets/ui/worlds_v21/sofia.webp',
  'assets/ui/worlds_v21/submarino.webp',
  // V116.3 · el menú: una pintura grande por mundo y las tarjetas de La Calzada y los cuatro extras.
  ...['calzada','motocross','puente_grande','huentitan','metro_l3'].map(n=>'assets/ui/worlds_v21/'+n+'.webp'),
  ...['escuela','guadalajara','calzada','submarino','espacial','parafalls'].map(n=>'assets/ui/portadas/'+n+'.webp'),

  'assets/scenes/school_pro/room_archivo.webp',
  'assets/scenes/school_pro/room_conserjeria.webp',
  'assets/scenes/school_pro/room_laboratorio.webp',
  'assets/backgrounds/secretos/aula_escolar_oculta.webp',
  'assets/scenes/school_pro/01_aulas_superiores.webp',
  'assets/scenes/school_pro/02_patio_escolar.webp',
  'assets/scenes/school_pro/03_conserjeria_entrada.webp',
  'assets/scenes/school_pro/school_signs.json',
  'assets/scenes/school_pro/school_signs.png',
  'assets/scenes/school_pro/school_furniture.png',
  'assets/scenes/school_pro/school_furniture.json',
  'assets/scenes/school_pro/street_material.webp',
  'assets/scenes/school_pro/school_exit_facade.webp',
  'assets/scenes/school_pro/school_bus.png',
  'assets/parallax/marino/abyss_v7/marine_objects.png',
  'assets/parallax/marino/abyss_v7/marine_objects.json',
  'assets/player/sofia/sofia_submarina_complementaria.png',
  'assets/fx/release_fx_rgba.png',
  'assets/fx/release_fx_rgba.json',
  'assets/fx/combat_hd.png',
  'assets/fx/combat_hd.json',
  'assets/fx/water_energy_hd.png',
  'assets/fx/water_energy_hd.json',
  'assets/ui/pickups_pro.png',
  'assets/ui/pickups_pro.json',
  'assets/ui/jump.svg',
  'assets/ui/kick.svg',
  'assets/ui/dash.svg',
  'assets/ui/down.svg',
  'assets/ui/cats.svg',
  'assets/ui/acelerar.svg', 'assets/ui/golpe.svg', 'assets/ui/sierra.svg', 'assets/ui/boom.svg',
];
const LLEGADAS = [
  "assets/cinematica/llegadas/estacion_lunar.webp",
  "assets/cinematica/llegadas/estoker_00.webp",
  "assets/cinematica/llegadas/estoker_04.webp",
  "assets/cinematica/llegadas/estoker_08.webp",
  "assets/cinematica/llegadas/estoker_11.webp",
  "assets/cinematica/llegadas/estoker_original.webp",
  "assets/cinematica/llegadas/gruta_cascada.webp",
  "assets/cinematica/llegadas/sofia_02.webp",
  "assets/cinematica/llegadas/sofia_04.webp",
  "assets/cinematica/llegadas/sofia_06.webp",
  "assets/cinematica/llegadas/sofia_08.webp",
  "assets/cinematica/llegadas/sofia_10.webp",
  "assets/cinematica/llegadas/sofia_11.webp"
];
const EXTRA_CODE = ['js/core/parafalls_builds.js?v=61.0.0', 'js/app/spatial_grid.js?v=116.0.0', 'js/app/puente_mando.js?v=116.5.0', 'js/app/puente_ui.js?v=116.5.0', 'css/puente_grande.css?v=116.5.0', 'js/app/puente_grande_bridge.js?v=116.5.0', 'css/v62_premium.css?v=62.3.0', 'css/v64_epico.css?v=64.0.0', 'css/v65_premium.css?v=116.5.0', 'puente_grande_sobrevive.html'];
// V75 · Atlas de Puente Grande en el precache (antes solo el HTML: sin conexión
// el desafío final podía abrir sin fondo ni sprites).
const PUENTE_ART = ['assets/puente_grande/backgrounds/atlas_parallax_calle.webp',
  'assets/puente_grande/enemies/atlas_enem2.webp', 'assets/puente_grande/enemies/atlas_asilo.webp', 'assets/puente_grande/fx/atlas_powers.webp',
  'assets/puente_grande/player/atlas_player.webp', 'assets/puente_grande/player/aliados.webp', 'assets/puente_grande/props/atlas_city2.webp',
  'assets/puente_grande/props/atlas_props2.webp', 'assets/puente_grande/road/atlas_road.webp',
  ...['cielo', 'muro', 'fachada', 'hojas', 'torre', 'pabellon'].map((n) => `assets/puente_grande/penal/${n}.webp`)];
const PRECACHE = [...new Set([
  ...CODE, ...EXTRA_CODE, ...LLEGADAS, ...SHELL, ...SCENES, ...ART, ...CAT_FRAMES, ...SUB_FRAMES, ...NINA_VARIANTS,
  ...V58_ART, ...DEPTH_ART, ...PARAFALLS_ART, ...ROBLOX_PARAFALLS_ART, ...PARAFALLS_CINEMATIC, ...CALZADA_ART, ...EXTRA_FOES_ART,
  ...CAST, ...V582, ...V587, ...PRODUCTION_ASSETS, ...EXTRA_ASSETS, ...PUENTE_ART
])];
const INDEX = new URL('index.html', SCOPE).href;
const GAME = new URL('Se_Me_Fue_El_Camion.html', SCOPE).href;

/* V62 · La lista CODE se escribe a mano y puede quedar atrás cuando el HTML sube ?v=. Esto lee el HTML real (y el del
   extra) y devuelve exactamente los .js/.css que declara, para que el modo sin conexión use las mismas versiones. */
async function htmlCodeUrls() {
  const out = new Set();
  const pages = [GAME, new URL('puente_grande_sobrevive.html', SCOPE).href, new URL('zona_cero.html', SCOPE).href];
  for (const page of pages) {
    try {
      const res = await fetch(page, { cache: 'no-store' });
      if (!res.ok) continue;
      const text = await res.text();
      const re = /<(?:script[^>]+src|link[^>]+href)\s*=\s*["']([^"']+\.(?:js|css)(?:\?[^"']*)?)["']/gi;
      let m;
      while ((m = re.exec(text))) out.add(new URL(m[1], page).href);
    } catch (_) { /* sin red durante la instalación: queda la lista fija */ }
  }
  return [...out];
}

/* V67 · Núcleo obligatorio (HTML, código versionado y shell: sin esto no hay juego sin red) +
   resto tolerante: un arte que falle ya no tira la instalación entera de ~71 MiB; lo que falte
   lo completa la caché en tiempo de ejecución (fetch) la primera vez que se pide con red. */
const CORE = [...new Set([...CODE, ...EXTRA_CODE, 'Se_Me_Fue_El_Camion.html', 'index.html',
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-512-maskable.png'])];
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    /* V116.1.1 · Pregunta al servidor si cada archivo cambió. Con cache.add(url) a secas el navegador podía entregar la copia
       vieja de su propia caché HTTP (servidores sin Cache-Control, como el de INICIAR_JUEGO) y la versión nueva se quedaba
       con dibujos viejos. Si el archivo es el mismo, el servidor contesta 304 y no se vuelve a descargar. */
    const fresco = (url) => new Request(url, { cache: 'no-cache' });
    // Cientos de respuestas abiertas a la vez pueden atascar la instalación en WebView.
    const batchSize = 4;
    const addAll = async (list, strict) => {
      for (let i = 0; i < list.length; i += batchSize) {
        const group = list.slice(i, i + batchSize);
        if (strict) await Promise.all(group.map(url => cache.add(fresco(url))));
        else await Promise.allSettled(group.map(url => cache.add(fresco(url))));
      }
    };
    try {
      await addAll(CORE, true);
      for (const url of await htmlCodeUrls()) await cache.add(fresco(url)).catch(() => {});
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
    const coreSet = new Set(CORE);
    await addAll(PRECACHE.filter(url => !coreSet.has(url)), false);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(CACHE_PREFIX) && key !== CACHE) await caches.delete(key);
      // La 58.8.17 dejaba un caché vacío cuando fallaba la precarga.
      if (key === 'camion-v58-8-17-parafalls-results') {
        const legacy = await caches.open(key);
        if (!(await legacy.keys()).length) await caches.delete(key);
      }
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(SCOPE)) return;
  const url = new URL(request.url);
  const path = url.origin + url.pathname;
  const navigation = request.mode === 'navigate';
  let key = request;
  if (navigation) key = new Request(path);   // V62: el extra se abre como ?integrado=1 y debe encontrar el HTML precargado
  if (navigation && (path === SCOPE || path === INDEX)) key = INDEX;
  if (navigation && path === GAME) key = GAME;
  const networkFirst = navigation || /\.(html|json|js|css|webmanifest)$/.test(url.pathname);
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (!networkFirst) {
      const hit = await cache.match(key);
      if (hit) return hit;
    }
    try {
      const response = await fetch(request);
      if (response.status === 200 && !request.headers.has('Range')) {
        event.waitUntil(cache.put(key, response.clone()).catch(() => {}));
      }
      return response;
    } catch (error) {
      const hit = await cache.match(key);
      if (hit) return hit;
      throw error;
    }
  })());
});

# CHANGELOG — Legend of Presos · El Escape de Puente Grande

Formato: lo más reciente arriba. Solo se anota lo comprobado con archivos o pruebas; lo no verificado lleva `TODO: VERIFICAR`.

## 2026-12-24b (13.ª entrega) · Agarres como los de Clark y golpes de peso como los de Ralf

Pedido: «También añade agarres como los de Clark de KOF y también golpes en estilos de pelea como los de Ralf, también de KOF».
Son movimientos propios con nombres genéricos de lucha: no hay arte, audio ni nombres de KOF. Resultados en `qa/runs/2026-12-24b/`.

### 1. Agarres de verdad, en los 41
Antes 29 de 41 compartían el mismo agarre y 12 no tenían ninguno; ninguno de ellos cargaba ni azotaba al rival.
- Cada luchador trae ahora **dos agarres normales distintos, una llave de comando, un súper agarre y un remate en el piso**, repartidos por su estilo
  entre 16 coreografías (azotón, suplex, martinete, gigante, quebradora, huracarrana, rodillazos…): lo carga, lo gira, lo azota y pega varias veces.
- **Cómo:** botón **LLAVE** del teléfono (nuevo) o GUARD + Puño; con ← o GUARD + Patada, el segundo. ← + Especial = llave (1 carga). ← + Súper = súper
  agarre (2). Puño o Patada con el rival azotado = remate. De lejos sale el golpe de siempre.
- Al que agarran con uno normal se zafa con LLAVE en los primeros 7 cuadros; de las llaves que cuestan, no. La rodada ya se puede agarrar y a quien va por el aire ya
  no (antes se le bajaba de golpe). Contra la pared los dos quedan dentro del escenario. El K.O. cae en el último golpe, no a media llave.
- **Provisional:** nadie tiene dibujos de «ser cargado»; se usan sus propios cuadros de caído, girados. La Sofi y La Bichota van encogidas.
- Todos comparten la misma base de daño por tipo de agarre; lo que cambia es la coreografía y el poder de cada quien.

### 2. Golpes de peso, en los 41
- **Ráfaga de puños** al machacar Puño junto al rival: desde ≈5 toques por segundo sale siempre; a menos de 4, nunca. Sigue mientras machaques.
- **Puño en picada**: Especial en el aire (1 carga). No se cubre agachado; al caer sacude el piso.
- →↘↓↙← + Patada (1 carga): 19 ligeros **embisten a puñetazos** y 20 pesados sueltan un **puñetazo cargado**. Tobi y El Rabaneli conservan el suyo.
- Los puños de en medio sacan una chispa chica, para no tapar la pelea.

### 3. En el teléfono
- **Botón LLAVE**: un dedo solo pulsa un botón a la vez y GUARD + Puño pedía dos. Con ← se perdonan 16 px, los pasos que das mientras llega el pulgar.
- Un toque más corto que un cuadro ya cuenta también como guardia.
- Con los botones al tamaño máximo y el teléfono parado quedaban encima de la palanca (venía de antes): ahora se ajustan al ancho.

### 4. CPU y equilibrio
- La CPU agarra, remata, machaca, cae en picada y a veces se zafa. Agarres por luchador y ronda, CPU contra CPU: Fácil 0.75, Normal 1.0, Difícil 0.9.
- Contra una persona agarra la mitad en Fácil y el 60 % en Normal, porque con los agarres quedaba más dura. Jugador simulado, 12.ª → 13.ª: principiante en Fácil
  80 → 79 %, medio en Normal 68 → 72 %, medio en Difícil 16 → 29 %, bueno en Difícil 80 → 80 %.
- Daños retocados en 12 luchadores (−16 % a +11 %). En Difícil, con peleas no usadas en el ajuste, 1 de 41 fuera de 40–60 % (El Mecánico, 38 %).
- Reto Bluetooth: `VERSION = 6`. Los dos teléfonos necesitan esta APK.

### 5. Pruebas
`tools/agarres_test.mjs` (los 164 agarres por los dos lados, paredes, zafarse, K.O., remate, costo, ráfaga, picada, una chispa y un sonido por golpe, CPU) detecta
40 de 40 errores metidos a propósito. `tools/agarres_navegador.mjs` (Chromium real) toca LLAVE con el dedo, hace agarrar a los 41 y revisa los botones en 16 pantallas.
**No probado en un teléfono.**

## 2026-12-24 (12.ª entrega) · Más movimientos por luchador, estados completos y los cuadros que estaban en el Drive

Pedidos: «que tengan más movimientos cada personaje, porque solo se ve que dan dos o tres diferentes» y «revisa el drive para ver si
tenemos frames de los personajes que podamos agregarles para que tengan completos sus movimientos; revisa también el catálogo que
tenemos público». Resultados en `qa/runs/2026-12-24/`.

### 1. Era cierto: se veían dos o tres golpes
| Medido en los 41, por ronda (`tools/variedad.mjs`) | 11.ª | 12.ª |
|---|---|---|
| Golpes con dibujo distinto, jugando con Golpe, Patada y Especial sin comandos | 5.9 | **10.4** |
| … los tres más repetidos son | 80 % | 52 % |
| Golpes con dibujo distinto, la CPU en Normal | 5.7 | **9.8** |
| … los tres más repetidos son | 85 % | 53 % |

- **221 golpes nuevos con dibujos que ya estaban en las hojas** y el juego no usaba (`tools/golpes_propios.py`). Los nombres son
  descriptivos: `TODO: VERIFICAR` con el usuario.
- **Cadena de 4 toques:** Puño × 4 o Patada × 4 da cuatro golpes distintos y el último tira al rival; con →, ↓ o el otro botón en medio
  sale otro. Los golpes 2 a 4 pegan menos (`config.chain.damage`: 1, 0.6, 0.6, 0.75). Los cuatro conectan en **82 de 82** cadenas,
  pegados, a 60 px, en la esquina y contra la guardia; en mi primera versión solo 46: si el primer golpe salía «de cerca» se saltaba uno, y el
  paso al frente no contaba lo que el rival resbala.
- **Golpes de cerca** (`inputs.near`, `inputs.forwardClose`), solo si de verdad alcanzan. **Especial con →, ↓ o ←** elige cuál; solo,
  va cambiando entre los que llegan.
- 11 patadas fuertes pegaban cuando el dibujo ya había vuelto a la guardia y varios puños fuertes no enseñaban ningún puño: corregidos.
- La CPU encadena y elige entre todos sus golpes. Pantalla **Comandos** al día: agachado, de cerca, cadenas (con su
  daño real) y Especial con dirección.

### 2. Estados que estaban mal dibujados
`tools/cuadros_estado.py`: 468 clips en los 41 y los 3 trajes.
- **Omar Harfucho peleaba de espaldas al rival** en todas las entregas: sus cuatro hojas miran a la izquierda y el motor supone derecha.
- La guardia de pie se dibujaba agachada en 40 de 41; la rodada era un solo cuadro del salto congelado; caminar hacia atrás usaba los
  pasos hacia adelante (ahora van al revés).
- Cachorro se levantaba festejando y con la cabeza cortada; Wasirris y La Bichota se agachaban acostándose; El Pinto, Morado Urbano y
  Negrito Nito salían tirados al recibir un golpe de pie; El Gordo Chanclas corría con cuadros de darse la vuelta; El Fanta tenía
  cuadros de otra persona (El Gordo Tacos).
- Al soltar un especial, un súper o el oculto, nueve luchadores se dibujaban **levantándose del piso**: ahora posan de pie.
- Quien no tiene arte de un estado usa **cuadros suyos girados o doblados**, marcados `_derivado` en su `char.json`: provisionales.

### 3. Lo que salió del Drive, de los repositorios y del catálogo
Originales y procedencia: `sources/cuadros_2026-12-24/README.md`.
- **Tobi, Semillas, El Armandito, Regente y El Rabaneli**: guardia, rodada, retroceso, caídas y golpes nuevos.
- **8 especiales nuevos** con esos cuadros: Tobi (golpe con impulso, torbellino, azote a la tierra), Regente (Corte Sombrío, Patada
  Voladora), El Rabaneli (Terremoto, Cuerpo Pesado) y **El Gordo Tacos, que ya lanza tacos** (su lanzamiento estaba en la hoja de El
  Fanta). Atacan a distancia 31 de 41.
- Cachorro y Omar: lo del Drive es lo mismo que ya traía el juego. El catálogo público no tiene ninguna hoja que falte aquí (y está
  atrasado: 31 luchadores).
- **Marta Tere, Chimuelo, El Dengue, El Prisionero y El Patrón** no tienen cuadros de caminar, recibir, caer ni levantarse en ningún
  lado: hay que dibujarlos.
- Los archivos de más de 10 MB del Drive no se pudieron abrir desde aquí.

### 4. Combate
- Golpeado agachado, el cuerpo mide 118 px y no 96 (`hurtbox.crouchHitH`): 106 de 664 golpes de pie le pasaban por encima a mitad del
  combo; quedan 4.
- El golpe nuevo de adelante + botón conserva el paso al frente del que sustituye; la CPU cuenta ese paso al medir a dónde llega.
- El juego creía que los golpes que avanzan llegan 5–24 px más lejos de lo que llegan (no contaba la fricción): corregido en `reachOf`,
  que usan la CPU, el botón Especial y las cadenas. Ahora ±8 px.
- Daños recalibrados (`balance.chars`). En Difícil, con peleas no usadas en el ajuste, 0 de 41 fuera de 40–60 % de victorias (de 42.5 a 59.4 %); la 11.ª, 3 de 41.
- Dificultad parecida a la 11.ª, con Normal algo más fácil para quien ya juega (jugador simulado: principiante en Fácil 80 % (igual), medio en Normal 68 % (antes 52), medio en Difícil 16 % (13), bueno en Difícil 80 % (84)).
- Reto Bluetooth: `VERSION = 5`. Los dos teléfonos necesitan esta APK.

### 5. Pruebas
`tools/variedad_test.mjs` (nueva) detecta 28 de 28 errores metidos a propósito. Las pruebas de rutas de Tobi y Diego apagan la cadena y los
golpes de cerca para poder pedir cada golpe por su nombre. **No probado en un teléfono.**

## 2026-12-22c (11.ª entrega) · Ataques a distancia, el botón Especial siempre responde y la CPU deja de temblar

Pedidos: «No arroja ataques a distancia i tampoco realista ataques especiales» y «Continua mejorando el juego en sus totalidad».

Lo medí en los 41 luchadores antes de tocar nada, contra la 10.ª tal como se entregó. Era cierto, y por muchas causas a la vez.
Los resultados y los programas que los miden están en `qa/runs/2026-12-22c/`.

### 1. Por qué no salían los especiales
| Qué pasaba | 10.ª | 11.ª | Evidencia |
|---|---|---|---|
| **Con GUARD sostenida no salía ningún golpe** (ni puño, ni patada, ni Especial, ni Súper). En el teléfono GUARD está pegado a P y ESP | 0 de 41 | 41 de 41 | `guardia_botones.txt` |
| Situaciones en las que el botón Especial responde (de pie, agachado, saltando, en la rodada, levantándote, bloqueando, en pleno golpe…) | 7 de 19 | **19 de 19** | `botones_situacion.txt` |
| Especial o Súper apretados durante tu propio golpe se perdían | 65 % | 0 % | `distancia_test` C |
| Especial no encadenaba después de un puño que conecta | 0 de 41 | 41 (Súper 40) | `distancia_test` C |
| ↓↘→ viniendo de caminar o de cubrirte sacaba otra cosa (el gancho) | 47 de 144 | 0 de 145 | `lector_comandos.txt` |
| Cubrirte agachado (↙) y pegar gastaba una carga sin querer | los 41 | ninguno | `lector_agachado.txt` |
| El Oculto por su comando con la barra llena, como dice la pantalla Comandos | 0 de 41 | 41 de 41 | `oculto_comando.txt` |
| Sin carga no pasaba nada y tampoco se explicaba | — | letrero y botón apagado | `distancia_test` D |

- **Un golpe apretado mientras te cubres suelta la guardia y ataca**, como en KOF. Si no puede salir (sin carga), sigues cubierto.
- Especial y Súper se guardan 40 cuadros si los aprietas en pleno golpe, en el aire, en la rodada o en el paso atrás
  (`timing.specialHoldFrames`); un golpe normal dura más que los 8 cuadros de antes.
- Especial elige solo: de cerca el primero de la lista; de lejos, uno que llegue. Una llave no sale si no agarra. Con tu bola en
  camino no gasta otra carga al aire.
- Los botones ESP y SÚP se ven apagados si no alcanza la carga, y dicen «oculto» cuando lo sueltan. Aviso arriba:
  «Sin carga: conecta golpes» / «Súper: te falta carga».
- En la pantalla **Comandos** del teléfono se lee qué botón tocar, no teclas de teclado, y avisa que ESP funciona solo.

### 2. Ataques a distancia
- **25 de 41 no tenían ninguno; ahora los tienen 30 de 41.** Trece ya traían la bola (o la media luna) dibujada y nunca la soltaban:
  Gasu, Omar Harfucho, El Aedillo, Marta Tere, Chimuelo, El Dengue, El Prisionero, Diego, Wasirris, Warriza Wasa, Wasita, La
  Tapia y Don Garras (este, con un golpe nuevo, «Zarpa volante», nombre provisional).
  Pegado al rival, el proyectil nace en él y también le pega (antes nacía detrás y se perdía).
- **La Sofi** lanza una estrella en su forma normal y, en **Modo Vestía**, cinco ataques propios: garra voladora, embestida,
  onda de garras, remolino y un súper de columna. Con cuadros que ya estaban en su paquete (`sources/sofi_vestia_2026-11-08/`);
  no dibujé ninguno nuevo.
- Quien lanza queda libre a los 26 cuadros de soltar la bola (antes 56) y puede volver a moverse.
- El súper de El Pinto, Pocheche Tijeras y El Fanta con su propia bola en pantalla gastaba 2 cargas y no lanzaba nada. Corregido.
- **11 siguen sin ataque a distancia** porque no hay arte para eso y no lo inventé: Tobi, Mateo, El Armandito, Don Garravas, El
  Gordo Chanclas, El Mecánico, Negrito Nito, El Paisa Sistem, El Gordo Tacos, Peleadora y El Patrón.

### 3. Golpes que no llegaban o atravesaban al rival
- **21 especiales, súpers y ganchos se quedaban cortos** (el «Pisotón» de El Patrón no conectaba a ninguna distancia; el «Pisoteo»
  de El Prisionero, solo a 56 px). Ahora dan un paso al pegar (`tools/alcance_especiales.py`). El daño no cambia.
- **11 golpes atravesaban a un rival pegado** (17 en la 10.ª): su caja empezaba más allá del cuerpo. Ahora toda caja empieza en el
  cuerpo de quien pega (`hit.nearX`); el alcance máximo es el mismo (`zonas_muertas.txt`).
- **Golpes de salto:** se sostienen pegando y bajan hasta la rodilla. Momentos del salto en que conectan, en promedio de los 41:
  patada a un rival de pie 34 → 62 % y a uno agachado 20 → 59 %; puño 21 → 56 % y 11 → 48 %. En la 10.ª, 14 luchadores no
  tocaban nunca a un agachado con el puño aéreo; ahora ninguno (`salto.txt`).
- La respuesta rápida de la 10.ª (tus golpes salen al apretar) recortaba hasta 50 px el avance de los especiales. Devuelto: ≤ 2 px.

### 4. La CPU
- **Temblaba en el sitio.** Sorteaba la dirección en cada cuadro y la carrera moría al siguiente. Contra un rival quieto, Fácil
  pasaba así el 19 % del tiempo; ahora 0 % en los tres niveles (`cpu_pies.txt`). Decide con pasos sostenidos y corre a propósito.
- **Lanza proyectiles** (casi nunca lo hacía) y guarda cargas para lanzar de lejos: quien tiene con qué lanzaba 0.05 por ronda en Normal; ahora 0.97 (`lejos.txt`).
- **Entra saltando** a propósito (una decisión por acercamiento, `ai.levels.*.leap`). Al quitarle el temblor casi había dejado de
  saltar: lo detectó la prueba en Chromium antes de entregar. Saltos por minuto y luchador en Fácil / Normal / Difícil: 1.3 / 2.8 /
  4.5 en la 10.ª y 1.4 / 2.4 / 3.5 ahora, y el golpe pega el doble de veces.
- Elige golpes que alcanzan y no gasta la carga en especiales que no llegan. Contragolpe y Media distancia pasaban parados el
  30 % y el 18 % de la pelea frente a una persona; ahora 8 %.
- Las cargas se llenan 50 % más rápido para todos (`meter.gainHitMul` 0.8 → 1.2), muy por debajo de los 3.97 especiales por ronda
  de cuando pediste la barra (CPU en Normal: 1.2 → 2.1 por ronda).

### 5. Pantallas en el teléfono
- **«Pelear» quedaba fuera de la pantalla** con el teléfono acostado en Arcade, Entrenamiento y Equipos (ya pasaba en la 10.ª).
  Corregido y probado con toques reales en 6 tamaños (`tools/pantallas_navegador.mjs`, 24 pantallas).
- Títulos, tarjetas y pestañas que se salían o se encimaban en vertical.

### 6. Equilibrio y dificultad
- Daños recalibrados con CPU contra CPU en Difícil (`balance.chars`, `equilibrio.txt`): con peleas nuevas, no usadas en el ajuste, quedan **3 de 41** fuera
  de 40–60 % de victorias por poco (Regente 61 %, Don Garravas 61 %, Wasirris 38 %). La 10.ª, medida igual, dejaba **29** (Mateo 3 %, Wasita 99 %): el
  equilibrio viejo era de antes de la barra de cargas y no lo había vuelto a medir. Más daño que antes: Don Garravas, Mateo,
  Tobi; menos: Wasita, Warriza, Cachorro
- **Las rondas CPU contra CPU duran menos**: Fácil 90 → 41 s, Normal 67 → 42 s, Difícil 53 → 39 s (`saltos_cpu.txt`): ya no pierde tiempo temblando.
- Dificultad contra la CPU, un jugador simulado de la 10.ª → ahora: novato contra Fácil gana 81 → 80 %; medio contra
  Normal 61 → 52 % y contra Difícil 18 → 13 %; bueno contra Normal 91 → 100 % y contra Difícil 71 → 84 %. El salto de Fácil a
  Normal para un novato (80 % → 0 %) sigue siendo enorme, como en la 10.ª
- Reto Bluetooth: protocolo 4. Los dos teléfonos necesitan esta misma APK; si no, la sala no arranca y lo dice.

### Comprobado
- 31 de 31 suites (25 en Node y 6 en Chromium real), con `estilos_test` completo: `qa/runs/2026-12-22c/RESUMEN.txt`.
- 53 errores metidos a propósito, 53 detectados: `mutantes_distancia.txt`. En una ronda anterior 14 «detectados» lo eran por un choque de
  archivos temporales; se repitió bien y 4 que se escapaban tienen ahora su comprobación.
- La prueba de pantallas **falla** con la 10.ª, como tiene que ser: `pantallas_en_la_10a.txt`.
- La prueba en Chromium pescó dos cosas antes de entregar: la CPU casi había dejado de saltar (corregido) y una comprobación mía de la
  pantalla Comandos estaba vieja (era la prueba, no el juego).

### No comprobado / autocrítica
- **No lo probé en un teléfono real.** Todo es Chromium y simulación.
- El equilibrio es CPU contra CPU: 3 de 41 fuera de rango. Una persona puede sentirlo distinto.
- La regla «golpe durante la guardia = suelta la guardia» es como KOF, pero quien machaque botones mientras se cubre va a comerse
  golpes que antes bloqueaba.
- Los números y nombres nuevos de Sofi son provisionales (`TODO: VERIFICAR jugando`). Al transformarse sola gana 1 carga: se
  aparta de «solo se llena pegando» (`autoTransform.charges: 0` lo quita).
- El cometa de Semillas es el de la librería recoloreado, no arte propio.

## 2026-12-22b (10.ª entrega) · Los golpes responden al apretar y Sofi entra sola al Modo Vestía a media vida

Pedidos: «Ahora se sienten muy tardados en responder los golpes» y «También vas a agregar a Sofía modo vestía, busca en
los otros chat las frames, la agregas a media sangre».

### 1. Respuesta de los golpes
Medí antes de tocar. Había cuatro causas; todas son cosas que ya traía el juego o que metí yo en entregas pasadas:

1. **La preparación alargada** (`config.tempo`, 2026-12-15) sumada al 80 % de velocidad (7.ª entrega). El puño de Tobi tardaba
   208 ms en llegar y su patada fuerte 375.
2. **El dibujo salía siempre un cuadro tarde** (así venía desde el primer ZIP): el reloj propio de Pixi dibujaba antes de
   que el juego avanzara. 0 de 180 cuadros enseñaban su propio estado.
3. **La calidad Alta de fábrica (9.ª entrega, mía):** donde la gráfica no alcanza, el botón tardaba 130-141 ms en verse.
4. **El primer golpe de cada tipo** subía hasta 7 imágenes a la gráfica en plena pelea.

Qué cambió:
- **Tus golpes salen al apretar** (`tempo.human`; `engine/pg_sim.js` `quickAdd`). Los normales pegan en el paso exacto de sus
  datos; en especiales y súpers queda un cuarto de la preparación. **La CPU conserva la suya**: sus golpes se siguen viendo
  venir. El golpe no se ve más rápido: se quitó la espera de antes, no el movimiento, y la velocidad sigue en 80 %.
  A 80 %, del botón al impacto (`qa/runs/2026-12-22b/golpes.txt`):

  | | Puño | Patada | Puño fuerte | Patada fuerte | Especial |
  |---|---|---|---|---|---|
  | Tobi | 208 → 125 ms | 292 → 167 | 375 → 188 | 375 → 188 | 479 → 271 |
  | La Tapia | 167 → 125 | 250 → 167 | 313 → 188 | 396 → 229 | 417 → 271 |
  | Mateo | 167 → 125 | 250 → 167 | 313 → 188 | 313 → 188 | 458 → 292 |

- Opciones › Partida › **Respuesta de tus golpes**: Rápida (de fábrica) / Con preparación (como antes).
- **El dibujo sale en el mismo cuadro** en que el juego avanza: 181 de 181. Pixi ya no lleva reloj propio; el bucle hace
  calidad → pasos → escena → dibujo.
- **Calidad gráfica «Automática», nueva de fábrica** (`engine/pg_quality.js`, clase `Auto`): primero la respuesta. Arranca en
  lo más barato y solo sube si el teléfono demuestra, en la presentación de la ronda, que aguanta más. Peleando nunca sube, y
  si baja de 55 cuadros/s unos 2 s, afloja. En el Reto Bluetooth no prueba. Alta, Media y Ahorro siguen, iguales a la 9.ª.
  Una «Alta» guardada pasa a Automática **una sola vez**: no se puede distinguir si era la de fábrica o elegida a mano.
- **Las imágenes de los dos luchadores se suben antes de pelear** (`PGLoader.warm`), con tope de 16 millones de píxeles
  (64 MB). Alcanza completo para el 80 % de las parejas; lo que no cabe se sube al dibujarse, como antes.
- **Opciones › Pantalla › Medidor de respuesta** (apagado de fábrica): cuadros por segundo, nitidez y milisegundos del botón
  al dibujo **en el teléfono de quien juega**.

Resultado en Chromium (dibuja con el procesador: compara versiones, no predice un teléfono): de la tecla al primer cuadro del
ataque, 130-141 ms en la 9.ª → 16-27 ms en la 10.ª, cada una como sale de fábrica (`latencia.txt`).

**La CPU se compensó** (`ai.vsHuman`): con tus golpes más rápidos el juego se volvía regalado (un jugador IA medio pasaba de
ganarle 56 % a 90 % a la CPU Normal). Ahora la CPU se cubre y ataca más, **sin** que sus golpes salgan más rápido: 61 %. Contra
Difícil queda en 18 % (antes 8 %) para el medio y 71 % (antes 50 %) para el bueno. Fácil no se compensó, a propósito
(`equilibrio.txt`; IA contra IA, no personas).

### 2. Sofi: Modo Vestía a media vida
- **De dónde salió el arte:** el que ya estaba en el juego es, byte por byte, el del repositorio King (los otros chats). El
  paquete original trae 103 cuadros válidos; rescaté **8 que nadie usaba** (`sources/sofi_vestia_2026-11-08/`, con SHA-256):
  guardia de pie (3), mareo (2) y salto con zarpazo / patada voladora (3). Las 54 celdas de antes no se tocaron
  (`tools/sofi_vestia_extra.py --check`). No inventé ni generé ningún dibujo.
- **A la mitad de la vida se transforma sola**, gratis, una vez por ronda, en cuanto pisa el suelo y puede moverse. Empieza
  cada ronda en su forma normal. El comando con 2 cargas sigue: sirve para transformarse antes.
- Queda transformada en el cuadro donde el dibujo cambia de ropa: si la golpean después, ya no pierde el modo (antes sí).
- **Golpes aéreos solo en Modo Vestía:** Zarpazo aéreo y Patada voladora. En su forma normal no tiene cuadros para eso.
- Presentación propia en violeta («★ TRANSFORMACIÓN · LA SOFI ★»), sin el destello blanco ni el coro del Arcano.
- La pantalla Comandos dice «sola y gratis al 50 % de vida» y marca qué golpes son del Modo Vestía.
- **Como sub-jefa del Arcade queda igual de difícil** que en la 9.ª (un jugador IA medio le gana 5 %; antes 6 %; uno bueno 66 %,
  antes 68 %). Como rival normal es más dura: 28 % contra 40 % (`sofi_equilibrio.txt`).

### 3. Reto Bluetooth
Las dos cosas cambian la simulación, así que los teléfonos se avisan (`qk: 1`) y solo se usan si los dos las conocen. Contra un
teléfono con la 9.ª, los dos juegan con las reglas de antes y la sala lo dice. Probado contra el **código real** de la 9.ª, en
los dos sentidos y con golpes conectando: sin desincronizar (`reto_versiones.txt`). El protocolo sigue en 3.

### Comprobado
- `tools/respuesta_test.mjs` (nueva, 102 comprobaciones, 1 s) y `tools/respuesta_navegador.mjs` (nueva, Chromium real, 30 s).
- `vestia_test` pasa de 9 a 35 comprobaciones; `reto_bt_navegador` suma 2 casos con Sofi.
- 49 errores metidos a propósito: los 49 detectados (`mutantes.txt`). En la primera vuelta 6 se escaparon: 4 eran huecos de las
  pruebas (ya cubiertos) y 2, guardias repetidas en el código.
- Las reglas de antes siguen intactas: 60 peleas de Sofi y 13 parejas más dan la misma huella que la 9.ª (`huella.txt`).
- `correr_todo` ahora corre las de Node hasta 4 a la vez (≈25 s; antes ≈70); las de Chromium, de una en una.

### No comprobado
Nada de esto se midió ni se jugó en un teléfono. `TODO: VERIFICAR` con el Medidor de respuesta.

## 2026-12-22 (9.ª entrega) · Calidad gráfica: imagen nítida, luz del escenario en los luchadores, sombras y marcador con relieve

Pedido: «Continúa mejorándolo hasta hacerlo un juego premium con gráficos de consola de última generación». Aviso dado al
usuario: gráficos como los de una consola actual no salen de estos dibujos 2D de tamaño fijo (los juegos de pelea de consola
de hoy suelen usar modelos 3D y captura de movimiento). Con código sí se puede mejorar el acabado sin volver a tapar la pelea. Todo es
**solo dibujo**: simulación, IA, red y huella no cambian (12 combates completos dan la misma huella que la 8.ª entrega).

**Lo que más se notaba: la imagen salía borrosa por la resolución.** Hasta la 8.ª entrega el lienzo se dibujaba siempre a
densidad 1 (`app.init` sin `resolution`). En un teléfono de densidad 2.75 (873×393 CSS) se dibujaban 873×393 píxeles y
el navegador los estiraba 2.75 veces. Ahora hay Opciones › Pantalla › **Calidad gráfica** (`engine/pg_quality.js`,
`data/config.json` → `render.quality`):
- **Alta (de fábrica):** lienzo a la densidad real con tope 2 (1746×786 en ese teléfono), luz de escenario y silueta.
- **Media:** ×1.5, con silueta y sin luz de escenario.
- **Ahorro:** ×1 como antes, sin luz ni silueta. La mancha suave y el marcador con relieve van en los tres niveles: cuestan
  lo mismo que antes.
De paso, el filtro del destello negativo (`pg_fx.js`) ya dibuja a la resolución del lienzo. Con la resolución 1 de
fábrica emborronaba lo que tocaba.

**Luz del escenario en los luchadores** (`engine/pg_render.js`, sombreador `RIM_FRAG`): cada luchador recibe un borde de
luz con la dirección y el color de las lámparas que ya tenía cada fondo (`data/stages.json` → `lights`). Encima va un
tinte leve (≤ 10 %) con el tono de la imagen, medido con la nueva `tools/luz_luchadores_fondos.py`
(`stages.json` → `ambient`, los 11 escenarios; `--check` comprueba que sigue al día).
- Solo se enciende el borde que da a la lámpara: en un cuadrado de prueba solo se ilumina ese lado.
- Con la lámpara arriba, la luz se debilita hacia los pies.
- La primera versión sí se veía como contorno: la bajé a fuerza 0.34 y 1.5 px. Sobre el luchador real, en su recuadro,
  cambia de forma notoria (más de 24 de 255) el 0.8 % de los píxeles (0.7 % en otra corrida).
- Si la gráfica del teléfono no acepta el sombreador, la luz se apaga sola con un aviso en consola. Los luchadores nunca
  quedan invisibles.

**Sombras:** una mancha suave bajo los pies en los tres niveles (degradado, mismo tamaño que la elipse de antes). En Alta
y Media, además, la **silueta** del luchador: su cuadro actual en negro, volteado hacia el frente, al 26 % de alto e
inclinado lejos de la luz. Se desvanece al saltar.
- Las dos van **debajo del reflejo del piso mojado** (lo tienen los 11 escenarios): oscurecen el piso y el reflejo queda
  encima. Hasta la 8.ª entrega la elipse iba encima y lo apagaba en parte.
- Medido en Puente Grande: el piso bajo los pies queda 17-21 % más oscuro; el piso lejos de los luchadores, igual (±1 %).
- Revisión propia antes de entregar: mi primera versión ponía la silueta ENCIMA del reflejo y apagaba el de los tenis de
  Tobi (se vio en un acercamiento a los pies). Está corregido y tiene prueba.

**Marcador con relieve:** vida, daño reciente y poder con degradado vertical, con los mismos colores.

**Red de seguridad:** la nitidez cuesta. Chromium sin tarjeta gráfica (este contenedor, dibuja con el procesador) da
17-19 cuadros/s en Alta, 31-34 en Media y 56-60 en Ahorro (3 corridas). La luz de escenario no se distingue del ruido:
Alta sin luz da 17-20.
- Si el combate va a menos de 55 cuadros/s durante ≈5 s seguidos, prueba el escalón siguiente (2 con luz → 1.5 con luz →
  1.5 → 1). Un especial pesado de 2-3 s no basta para dispararla.
- Se queda en ese escalón si llega a 55 o mejora ×1.12. Si sigue lenta, otros ≈5 s y prueba el siguiente.
- Si no mejoró, prueba el siguiente enseguida. Si ninguno mejora (teléfono con tope de 30 por ahorro de batería, o cuello
  en el procesador), regresa y no vuelve a probar.
- Nunca sube sola.
- Lo aprendido se guarda en el teléfono (`localStorage` `pg_gfx_red_v1`, por nivel y densidad de pantalla) para no repetir
  la prueba en cada arranque. Caduca a los 7 días del último cambio, y tocar un nivel en Opciones (aunque sea el mismo)
  lo olvida.
- `?diag=1` muestra el nivel, la resolución, la luz y el registro de la red.

**Comprobado**
- `tools/acabado_test.mjs` (nueva, `npm run test:acabado`): 112 comprobaciones.
  - Config = código; escalones por densidad (1, 1.5, 2, 2.75, 3 e inválidas).
  - La red con tiempos de cuadro sintéticos: rápido, 120 Hz, débil, medio, tope de 30, procesador, especiales de 3 s,
    7 s seguidos, sincronía 16.7/33.3 ms, recolector de basura, pestaña oculta y calentamiento.
  - Memoria: caduca, otra pantalla u otro nivel, registro roto, almacenamiento que falla.
  - El código real de `pg_game.js` en vm: escribe en el teléfono solo al cambiar (3 veces en toda la bajada), reabrir
    arranca en lo recordado y tocar la opción lo olvida.
  - Luz (dirección, continuidad entre lámparas, fuerza), sombreador y renderizador real con PIXI simulado (silueta,
    inclinación, salto, y el orden de capas: fondo < sombras < reflejo mojado < aura).
  - La **huella de la simulación**: 12 combates CPU contra CPU completos, iguales al commit `5f33293`.
- `tools/acabado_navegador.mjs` (nueva, `npm run test:acabado-navegador`, entra en `correr_todo --navegador`): Chromium
  real en un teléfono simulado (873×393, densidad 2.75).
  - Lienzo de 1746×786 en 873×393 CSS; sombreador compilado y encendido; el borde se enciende solo hacia la lámpara
    (izquierda y arriba); cambio leve sobre el luchador; Ahorro a ×1.
  - Red con un teléfono lento simulado: baja en 22-24 s (prueba 1 → ayudó 1 → prueba 2 → ayudó 2 → prueba 3 → se queda 3).
    La siguiente pelea y el juego reabierto arrancan ya en ×1, y tocar «Alta» lo olvida.
  - Sin errores de consola (los 4 avisos «GL Driver Message» de siempre se cuentan aparte).
- Mutantes (`qa/runs/2026-12-22/mutantes_acabado.txt`): 32 versiones rotas a propósito (red, memoria, bucle, sombreador,
  silueta, capas, marcador, config, tono ambiente, carga y la simulación). `acabado_test` (Node) detecta las 32. Las 8
  marcadas para Chromium también las detecta `acabado_navegador` (8 de 8).
- Cuadros por segundo en Chromium sin GPU (`qa/runs/2026-12-22/medir_calidad.txt`, 3 corridas, misma pelea con
  entradas fijas):

  | Nivel | cuadros/s |
  |---|---|
  | Alta | 17-19 |
  | Alta sin luz | 17-20 |
  | Media | 31-34 |
  | Ahorro | 56-60 |

  Con la red encendida, Alta baja sola a ×1 en las 3 corridas y termina a 59-60. No es lo que dará un teléfono: aquí
  se dibuja con el procesador.
- Antes y después, misma escena con la 8.ª entrega y con esta en Alta (`antes_despues_escena.jpg`,
  `antes_despues_luchadores.jpg`, `antes_despues_marcador.jpg`).
- `correr_todo --navegador --guardar qa/runs/2026-12-22`: las 23 suites de Node y las 3 de Chromium pasan (`RESUMEN.txt`;
  `navegador_humo` 201 s, `reto_bt_navegador` 33 s, `acabado_navegador` 68 s).
- APK debug (`qa/runs/2026-12-22/apk.txt`): 115 636 177 bytes, mismo `applicationId`, versión y firma `584ad313…`;
  723 entradas en `assets/` (+ `engine/pg_quality.js`), todas iguales byte a byte al proyecto. **No probado en un teléfono.**

**No comprobado:** en un teléfono real, cuántos cuadros da Alta, si la red baja cuando debe, cómo se ve la luz en su
pantalla y cuánta batería gasta. `TODO: VERIFICAR`.

**Lo que esto NO es:** gráficos de consola de última generación. Los cuadros de los 41 luchadores miden de 120 a 320 px
de alto (mediana 192). En un teléfono de densidad 2.75, sin los controles en pantalla, el recuadro de Tobi ocupa unos 430
píxeles reales de alto (313 medidos a ×2): sus cuadros de 120 px se amplían unas 3.6 veces, y uno de 192 px, unas 2.2.
Más nitidez de lienzo ya no agrega detalle que el dibujo no tiene.
Verse como un juego actual pide arte nuevo a más resolución (o modelos 3D) y animación hecha por artistas; eso no sale de
código.

## 2026-12-21 (8.ª entrega) · Sin tirón a 80 %, dibujo al ritmo del combate y Reto Bluetooth entre versiones

Pedido: «Mejóralo». Lo tomé como arreglar los puntos débiles reportados al cerrar la 7.ª entrega: el tirón al caminar o
saltar con 80 % y el Reto Bluetooth entre versiones distintas. No se tocó lo que el usuario decidió (80 % de fábrica,
destellos blancos, aura/estelas y luces del Oculto). Todo es solo dibujo y sala, salvo la versión del protocolo.

**Suavizado** (`engine/pg_game.js`: `lerpBegin/lerpCommit/lerpApply/lerpRestore`; `data/config.json` →
`gameSpeed.smooth`): a 80 % hay 48 pasos por segundo y la pantalla pinta 60, así que 1 de cada 5 cuadros repetía la
posición. Con velocidad < 100 % ahora se dibuja entre el paso anterior y el actual según el tiempo acumulado. Solo
posiciones: luchadores, proyectiles y la cámara de la simulación. Se ponen justo antes de dibujar y se devuelven exactas
justo después, así que simulación, IA, red y huella no cambian. No se mezcla un salto de más de 64 px en un paso, un
cambio de ronda ni un valor que se movió fuera del paso. Costo: lo dibujado va hasta 1 paso atrás (≤ 21 ms a 80 %).
A 100 % no hay suavizado.

**Reloj del dibujo** (`engine/pg_render.js` → `timeK`): partículas, resorte de la cámara dinámica, director de partículas
y efectos de pantalla reciben `dt × velocidad`. **Corrección de la 7.ª entrega:** ahí escribí «todo va igual de pausado»
(ayuda de la opción y `_doc`), y no era exacto: esas cuatro cosas iban a ritmo real. Ahora sí van pausadas. Siguen sin
alargarse la música, las voces y el destello negativo del impacto (2-3 cuadros de pantalla).

**Reto Bluetooth** (`engine/pg_net.js`, `engine/pg_frontend.js`): el protocolo seguía en `VERSION = 2` aunque la 6.ª
entrega cambió la simulación (barra de 3 cargas); ahora es 3. El aviso de versión distinta solo iba a la consola, que
en el teléfono no se ve (el README decía «reciben aviso»): ahora sale en la sala. Cada teléfono anuncia `sp: 1` en
`pick`/`ready`/`hi` («aplico la velocidad del anfitrión»); si el invitado no lo anuncia, el anfitrión manda 100 %.
Falso aviso conocido: las APK de la 6.ª y 7.ª entrega simulan igual pero dicen 2.

**Comprobado**
- `tools/suavizado_test.mjs` (nueva, `npm run test:suavizado`): funciones reales (mitad exacta, restauración bit a bit,
  recortes, saltos, rondas, valores movidos fuera del paso, doble búfer para el paso fallido en red); **una pelea completa
  de 3209 pasos suavizada en cada paso termina idéntica a la normal** (107 cortes de estado completos; un control sin
  restaurar sí cambia); el bucle; el renderizador real recibe dt 0.8 / 0.9 / 1.0. 22 mutantes: Node detecta 20, y los 2
  de la interfaz de la sala los detecta Chromium (`qa/runs/2026-12-21d/mutantes_suavizado.txt`).
- `tools/reto_bt_navegador.mjs` (nueva, `npm run test:retobt`): dos pestañas con el transporte de prueba `?net=test`.
  Misma versión: los dos a 90 % del anfitrión, al mismo ritmo, sin desincronizar. Invitado sin la opción: aviso y 100 %
  los dos. Protocolo 2: aviso visible, y desaparece al reconectar. La misma prueba sobre la 7.ª entrega falla 6
  comprobaciones (`reto_bt_control_beab261.txt`).
- Chromium a 80 % (`suavizado_navegador.txt`): cuadros sin avanzar al caminar 16.3 % / 16.7 % → 0 %; variación de la
  velocidad dibujada 47-48 % → 0 %; salto 20.7 % → 0 % de cuadros congelados en el aire; 107.5 px/s con y sin
  suavizado (no adelanta ni frena); 80 % ÷ 100 % = 0.800; la simulación ve siempre pasos de 2.24 px. Consola limpia.
- `correr_todo --navegador --guardar qa/runs/2026-12-21d`: las 22 suites de Node y las 2 de Chromium pasan.
- Capturas para revisar a ojo (`sala_aviso_*.jpg`, `opcion_velocidad_ayuda*.jpg`): a 780×360 (teléfono acostado) el
  aviso de 3 líneas aplastaba las fichas de la sala; quedó en 2 líneas con letra compacta en pantallas bajas.

**No comprobado:** en un teléfono (feel, 90/120 Hz, latencia), ni el Reto con dos teléfonos por Bluetooth real.

## 2026-12-21 (7.ª entrega) · Combate 20 % más pausado y sin número de golpes encima del rival

Pedido: «Los ataques siguen siendo muy rápidos, hazlos un poco más lentos para que se alcancen a apreciar; también quita
efectos especiales que tapen la pelea» (transcrito). Decisiones del usuario a las preguntas: **todo el juego más lento**
(no solo los golpes), **20 %**, y de los efectos, quitar **solo el número de golpes que sale encima del rival**
(los destellos blancos, el aura/estelas y las luces del Oculto se quedan como en la 6.ª entrega).

**Velocidad del combate** (`engine/pg_game.js`, `data/config.json` → `gameSpeed`): Opciones › Partida › Velocidad del
combate: 100 % / 90 % / **80 % (de fábrica)**. El bucle da 60 × nivel pasos de simulación por segundo real (80 % → un
paso cada 20.8 ms en vez de 16.7). **La simulación es la misma cuadro a cuadro**: combos, ventajas, daños, la IA y la
huella no cambian; solo corre más pausada, todo por igual (golpes, saltos, caminar, cinemáticas y el reloj: los 99 del
reloj duran 124 s reales). La música y las voces no se alargan. En el Reto Bluetooth el anfitrión manda su velocidad en el
mensaje de inicio; si su versión no la manda, se juega al 100 % (como antes) para no desincronizar el ritmo.

**Número de golpes sobre el rival**: apagado (`render.hitCount.enabled: false`). Queda el contador del costado del HUD
(«2 GOLPES · 31 DE DAÑO»). Se vuelve a encender con `true`.

**Comprobado**
- `tools/velocidad_test.mjs` (nueva, `npm run test:velocidad`): config, `speedFactor` real (valores, basura, límites),
  bucle con `G.stepMs`, Reto Bluetooth, opción, misma huella con 100 % y 80 %, y el renderizador real sin número (y con
  número si se enciende). Detecta 12 de 12 mutantes (`qa/runs/2026-12-21c/mutantes_velocidad.txt`; uno solo por
  revisión de texto porque es equivalente en conducta, explicado ahí).
- Chromium real (`velocidad_navegador.txt`): **48.1 / 54.1 / 60.2 pasos por segundo real** con 80 / 90 / 100 % (80 contra
  100 en la misma corrida: ×0.80). Con la ruta Puño → Patada de `tobi_combo_test` conectando: 0 números sobre el rival;
  el mismo guion contra la entrega anterior (`28e54b7`) mostraba hasta 2 (`velocidad_navegador_control_28e54b7.txt`,
  `numero_antes_despues.jpg`). Consola limpia.

- `tools/correr_todo.mjs --navegador`: las 21 suites y la prueba en Chromium pasan (`qa/runs/2026-12-21c/`).
- APK debug compilado (`qa/runs/2026-12-21c/apk.txt`): misma firma, paquete y versión; sus 722 archivos de `assets/`
  iguales al proyecto. **No probado en un teléfono.**

**No probado**: cómo se siente al 80 % en un teléfono (`TODO: VERIFICAR` jugando) y el Reto Bluetooth con dos teléfonos.

## 2026-12-21 (6.ª entrega) · Barra de 3 cargas (los especiales cuestan) y menos resplandores

Pedido: «Baja un poco los efectos especiales, ya que demasiados resplandores tapan el juego; y también los especiales son
muy constantes: que dependan de cargar el MAX, y el MAX debe llenarse al conectar golpes y solo acumularse 3 veces, y si
se activan cuando las 3 estén acumuladas, soltar el especial oculto» (transcrito del mensaje del usuario). Decisiones del
usuario a las preguntas: **Especial 1 carga · Súper 2 · Oculto 3**, y **con las 3 llenas, Especial o Súper sueltan el
Oculto**.

**Esto SÍ cambia el combate (a petición):** la huella determinista de las peleas es otra que en `7a97a12`. Lo de los
resplandores es solo dibujo (la medición de la barra da exactamente lo mismo antes y después de tocar el dibujo).

**Barra de poder** (`engine/pg_sim.js`, `data/config.json` → `meter`)
- Tope 300 = 3 cargas de 100. **Solo se llena al conectar golpes** (`gainHitMul` 0.8) **y agarres** (`grab.meterGain`
  16). Bloquear, fallar y los proyectiles no dan barra (`gainBlock` 0; antes las ráfagas bloqueadas daban al menos 1:
  arreglado).
- El costo sale del **papel** del movimiento en `inputs` del personaje (no del `meterCost` de cada golpe): `specials`
  1 carga (las llaves de comando cobran solo si agarran), `supers` 2, `hidden` 3. Las etapas 2 y 3 de una secuencia no
  cobran. Sin barra suficiente el movimiento no sale.
- **Con la barra llena, Especial o Súper sueltan el Oculto** y gastan las 3 cargas; con menos sale el especial o súper
  normal. Dentro de una secuencia (Rekka) Especial sigue la secuencia y **solo Súper** suelta el Oculto (si no, la
  secuencia se cortaba sola al llenar la barra). Se puede cancelar un golpe al Oculto con la barra llena.
- **El botón Súper solo** (sin movimiento de palanca) lanza el primer súper que alcance. Antes no hacía nada: los 46
  súpers piden ↓↘→↓↘→ + P/K.
- Modo MAX (P+Especial) cuesta 1 carga; cancelar la guardia, 1 carga. La barra **pasa de un round al siguiente** en
  peleas por rounds (`carryRounds`; en equipos manda `team.carryMeter`, como antes).
- Modo Vestía de Sofi está en su lista de súpers: ahora pide **2 cargas** (antes, la barra llena de 100).

**CPU** (`engine/pg_ai.js`): los costos los pregunta al motor (`PGSim.moveCost`); con la barra llena pulsa Súper para
el Oculto; en Difícil «ahorra» en la mitad de los rounds (sorteo con su propia semilla) para poder llegar a 3 cargas.
Sin eso la CPU nunca juntaba 2 cargas y no había Ocultos.

**HUD y pantalla de comandos**: la barra se dibuja en 3 segmentos con su texto («★ ESPECIAL / MAX», «★★ SÚPER LISTO»,
«★★★ OCULTO: ESP o SÚP», «⚡ MAX · OCULTO LISTO»). La pantalla de comandos muestra cuántas cargas cuesta cada grupo.

**Resplandores (solo dibujo)**: Opciones › Pantalla › **Resplandores**: Normales / **Bajos (de fábrica)** / Mínimos
(1 · 0.6 · 0.3, en `data/config.json` → `render.glow`). Con Bajos:
- las manchas de luz aditivas de impacto (`glow`, `burst`, `ring`, `star`) bajan a 0.6 de opacidad y 0.88 de tamaño;
  chispas, rayos, cortes, humo, sangre y los sprites de la librería de FX **no cambian**;
- el **negativo de pantalla completa** queda solo para el K.O. (2 cuadros); en súpers y ocultos ya no;
- aura de MAX/Súper/Oculto, estelas, halo de proyectiles, destello blanco, borde de color, líneas de velocidad, halo
  del Oculto y pilar/plumas angelicales bajan con el mismo factor (aura de MAX estando quieto, ×0.75 más);
- ya no se dibujan ecos de estela encima del cuerpo (< 6 px): en MAX, estando quieto, salía un segundo Tobi con una
  pose vieja.

**Medido** (`qa/runs/2026-12-21b/barra_cargas.txt`, `resplandor.txt`, `resplandor_antes_despues.jpg`)
| | Antes (`7a97a12`) | Ahora |
|---|---|---|
| Especiales por luchador y round (176 peleas CPU) | 3.97 | 0.77 |
| Súpers / Ocultos por luchador y round | 0.03 / 0.05 | 0.03 / 0.04 |
| Rounds que no terminan en K.O. | 8.0 % | 10.5 % |
| Duración media de la pelea | 114.4 s | 113.1 s |
| Pantalla aclarada en el remate del súper (Chromium) | 82.9 % (negativo) | 3.0 % |
| Pantalla aclarada, media de las otras 14 capturas | 4.6 % | 3.5 % |

**Comprobado**
- `tools/barra_cargas_test.mjs` (nueva, `npm run test:barra`): costos por papel, barra llena → Oculto con Especial y
  con Súper, secuencias, llaves, botón Súper solo, paso de round, CPU en 88 peleas (ningún movimiento sin pagar, barra
  nunca fuera de 0-300). Detecta 21 de 23 mutantes (`mutantes_barra.txt`; los 2 que no: uno equivalente y «la CPU
  ignora el costo», que el motor igual no deja pasar).
- `tools/resplandor_test.mjs` (nueva, `npm run test:resplandor`) y `max_aura_taunts_test` §4: detectan 23 de 23
  mutantes (`mutantes_resplandor.txt`). Dos de ellos («la partida ignora la opción», «partículas sin glowK») solo los
  caza una revisión de texto del código, no una ejecución.
- `tools/correr_todo.mjs --navegador`: las 20 suites y la prueba en Chromium pasan (`qa/runs/2026-12-21b/`).
- La opción en Chromium real (`opcion_resplandores.mjs`): aparece, marca «Bajos» de fábrica, guarda los 3 valores y la
  partida siguiente los usa; consola limpia. A 960×540 queda al pie del panel (hay que desplazarlo, como ya pasaba con
  «Cajas de golpe al iniciar»).

- APK debug compilado (`apk.txt`): misma firma, paquete y versión; sus 722 archivos de `assets/` iguales al proyecto.
  **No probado en un teléfono.**

**Cambiado (pruebas, por las reglas nuevas; ninguna comprobación quitada)**: las suites que lanzaban especiales,
súpers u ocultos sin barra ahora cargan la que piden las reglas (`vestia`, `golpes_nuevos`, `tempo`, `tobi_combo`,
`toker_combo`, `special_flurry`, `sequence_audio`, `impact_vfx`, `max_aura_taunts`), y suman comprobaciones nuevas (sin
barra no sale; con la barra llena sale el Oculto). `chispa_sonido_test`: tope por pelea de 5 a 7 min (una pelea pasó de
5). `voces_test`: la variedad de golpes se comprueba por tipo de golpe presente. `estilos_test`: «Media distancia»
ahora iguala la distancia de «Equilibrado» (97.8 contra 97.9 px), la prueba lo acepta y queda como riesgo.

**TODO: VERIFICAR jugando**: `gainHitMul` 0.8 (cuánto tarda en llenarse), el ahorro de la CPU y el nivel «Bajos» de
resplandores.

## 2026-12-21 (5.ª entrega) · Los 10 efectos que faltaban del paquete Audio v2

Pedido: «Integra también los 10 efectos que quedaron sin usar». Son los efectos generales del paquete (no de golpe):
`menu_mover`, `menu_confirmar`, `seleccion_personaje`, `campana_round`, `round_start`, `hueso_crujido`, `salto`,
`aterrizaje`, `levantarse` y `ambiente_patio_noche` (WAV mono 44.1 kHz, pico −0.4 dBFS, sin recorte; sintetizados por
procedimiento según el catálogo del paquete). Con ellos se usan los 27 efectos. **Valen para todo el reparto** (a
diferencia de los 17 de golpe, que son solo de los 8 del paquete). **La simulación no cambia** (huella igual con y sin
audio). Nada se ha **escuchado**: volúmenes medidos (**TODO: VERIFICAR** de oído).

**Dónde suena cada uno**

| Original del paquete | Archivo del juego | Cuándo | Antes |
|---|---|---|---|
| `menu_mover` | `assets/audio/ui.wav` | moverse por menús y botones | bip sintetizado |
| `menu_confirmar` | `confirm.wav` | confirmar | dos tonos sintetizados |
| `seleccion_personaje` | `pick.wav` (nuevo) | elegir una carta de luchador (Versus/Arcade, Arcade por equipos, Equipos, Torneo, Reto Bluetooth); quitarla del equipo sigue con `ui` | `ui` |
| `campana_round` | `round.wav` | pantalla VS, créditos, campeón del Torneo y, si falta el «Fight!», el inicio de la pelea | campanita sintetizada |
| `round_start` | `roundstart.wav` (nuevo) | junto con cada «Fight!» del anunciador | nada |
| `hueso_crujido` | `counter.wav` | cada golpe COUNTER | chasquido + tono sintetizados |
| `salto` | `jump.wav` (nuevo) | al despegar un salto | nada |
| `aterrizaje` | `land.wav` (nuevo) | al caer de un salto o de pie tras un golpe en el aire | nada |
| `levantarse` | `getup.wav` (nuevo) | al levantarse del suelo | nada |
| `ambiente_patio_noche` | `ambiente/patio_noche.wav` (nuevo) | en bucle en `patio_verde` y `penal_puente_grande` (los dos patios de noche) | nada |

**Añadido**
- `tools/build_audio.py` → sección `efectos_v2` de `tools/audio/receta.json`: perfil `sfx` y una ganancia `db` medida por
  archivo; el ambiente se arma como **bucle de 6.000 s**: el tramo 0.5-7.5 s del original (que entra y sale con
  fundido y no se puede repetir tal cual) con su último segundo fundido a igual potencia sobre el principio (unión
  continua: salto en la costura 714 contra un paso máximo de la señal de 10 716, en enteros de 16 bit). Un `.wav` de la raíz de `assets/audio/`
  que la receta ya no produce se avisa y no se borra. `ambiente/` entra en la limpieza de obsoletos.
- Los 10 originales, archivados sin cambios en `sources/audio_usuario/v2/sfx/` con su SHA-256 en `tools/audio/fuentes.json`.
- `data/sonidos_extra.json` (nuevo, a mano): `movimiento.enabled`, `inicioRonda.enabled` y `ambiente` (`escenarios`,
  `gain` 0.16, `fadeIn` 1.5 s, `fadeOut` 0.6 s). Sin ese archivo siguen movimiento y campanada y no hay ambiente.
- `engine/pg_audio.js`:
  - claves `pick`, `jump`, `land`, `getup`, `roundstart`; sin archivo, `pick` suena como `ui` y las otras **callan**
    (antes, una clave desconocida caía en un ruido genérico);
  - salto/aterrizaje/levantarse leídos del MatchState en `watch()` (solo lee), sin vibración;
  - `PGAudio.ambience(idEscenario | null)` por el bus de música (lo regula el volumen de música): el mismo ambiente no se
    reinicia (revancha), otro escenario o `null` lo apagan con fundido, un cambio mientras carga no deja bucle suelto;
    `PGAudio.getExtraStats()` para las pruebas.
- `engine/pg_game.js`: enciende el ambiente del escenario al empezar el combate y lo apaga en `stopMatch()` (resultados,
  salir al menú, reto Bluetooth cortado).
- `engine/pg_frontend.js`: `pick` en las 5 pantallas donde se elige luchador.
- `tools/efectos_v2_test.mjs` (`npm run test:efectos2`, 18.ª suite, 45 comprobaciones): datos y archivos; 3 peleas IA
  contra IA donde cada salto, aterrizaje, levantada y counter suena **en el mismo paso** que pide el MatchState, doble
  campanada con cada «Fight!», nada vibra, huella igual con y sin audio; interruptores en `false`; JSON ausente;
  archivos ausentes; el ambiente y sus 6 casos.
- `tools/navegador_humo.mjs` (paso 2d, Chromium real): decodifica los 10; clic en una carta → `pick`; pelea en el patio
  → ambiente en bucle, doble campanada y un salto/aterrizaje/levantada real; salir o cambiar de escenario lo apaga; con
  OfflineAudioContext (la misma cadena de buses), silencio = 0 exacto y los 10 a ±1 dB de su volumen (medidos: ±0.2).

**Arreglado**
- `engine/pg_audio.js` → `buildDistCurve`: la curva del saturador de impactos (siempre conectado) tenía 256 puntos y
  ninguno en 0, así que el silencio salía como −0.006 y dejaba **una componente continua de −41.5 dB** en la salida aunque
  no sonara nada (medido con OfflineAudioContext: −0.0084 constante). Ahora tiene 257 puntos, simétrica: silencio = 0.
  Venía de antes; podía oírse como un «clic» al silenciar o cambiar el volumen. **Este arreglo sí toca a todo el audio**:
  los golpes que pasan por ese saturador pierden ese desvío de −0.006 (inaudible por sí solo).

**Volumen (medido en Chromium a la salida del motor, ventana máxima de 10 ms; `qa/runs/2026-12-21/niveles_efectos.txt`)**
- `ui`, `confirm`, `round`, `counter` = su sintetizado de antes (−38.1 / −25.9 / −21.0 / −26.9 dB); `pick` = `confirm`;
  `jump` y `getup` = `light.wav` −10 dB; `land` = `down.wav` −8 dB; `roundstart` = 6 dB bajo el «Fight!»; ambiente:
  RMS unos 15 dB bajo la música de pelea (−37.2 contra −22.4 dB). Dos pasadas (el compresor maestro no es lineal);
  todos quedaron a ±0.2 dB.
- **Ojo:** igualar el pico no iguala la sensación. `confirm`, `round` y `counter` duran más que los sintetizados (RMS 7-10
  dB mayor con el mismo pico): pueden sentirse más fuertes. **TODO: VERIFICAR** de oído.

**Comprobado**
- La entrega anterior completa (motor, datos y audio de `1216a98`) contra esta, paso a paso, en 5 peleas: quitando de la
  lista nueva los 5 archivos nuevos que se tocan en combate, **las dos listas son idénticas** (qué suena, en qué paso, con
  qué tono y desfase). Por pelea suenan de 26 a 85 sonidos más (`comparacion_efectos.txt`).
- 18 motores rotos a propósito (sin salto, aterrizaje mal leído, sin caer de pie, aterrizaje también de lanzado,
  levantarse en cada cuadro, movimiento con vibración, sin campanada, interruptores ignorados, sin tabla de respaldo,
  JSON ausente que calla todo, y 6 del ambiente): **los 18 fallan** la prueba (`mutantes_efectos.txt`). Quitar el apagado
  del ambiente en `pg_game.js` lo detecta el paso 2d de Chromium (comprobado a mano).
- Hallazgo que cambió el diseño: de 61 vueltas al suelo tras un salto, 16 eran de pie tras un golpe en el aire (estado
  HITSTUN) y quedaban mudas mientras un salto limpio sonaba (`aterrizajes.txt`); ahora también suenan. La caída de un
  lanzado (ya suena `down`/rodada) y la del K.O. no.
- `build_audio.py --check` y `build_audio_index.py --check`: «al día». Las 18 suites de Node y la de Chromium: OK
  (`qa/runs/2026-12-21/RESUMEN.txt`).
- APK debug desde una copia limpia: 115 610 820 bytes, misma firma y `applicationId`; las 722 entradas de `assets/`
  iguales byte a byte al proyecto (`android_compilacion.txt`). **No se instaló en un teléfono.**

**Cambiado**
- `docs/LICENCIAS_AUDIO.md` (la fila de efectos del paquete: 27), `assets/audio/LEEME.txt`, `README.md`,
  `CONTINUAR_AQUI.md` (18 suites; `test:efectos2`; la auditoría revisa 169 JSON), `docs/PROJECT_STATUS.md` (riesgos 19-21).

## 2026-12-20 (4.ª entrega) · Voces propias para 8 personajes (paquete Audio v2) y sonidos de sus ataques

Pedido: «Integra las voces a los principales personajes y los sonidos a sus ataques», con `Audio_v2_parte_1_1.zip` y
`Audio_v2_parte_2_1.zip` (SHA-256 en `sources/audio_usuario/v2/ORIGEN_SHA256.txt`; 11 personajes × 10 frases y 27
efectos). Según el catálogo del propio paquete, las voces son **síntesis de voz (TTS)**, no actores, y los efectos están
**sintetizados por procedimiento**; los MP3 de voz traen además metadatos XMP (`trainedAlgorithmicMedia`, sistema
«Muse» v1, editor «Meta»), anotados en `tools/audio/fuentes.json`. **La simulación no cambia** (todo es presentación; huella igual con y sin audio) y
**el resto del reparto suena igual que antes** (comprobado paso a paso, ver «Comprobado»). Nada de esto se ha
**escuchado**: volúmenes y recortes se eligieron midiendo (**TODO: VERIFICAR** de oído).

**Quién usa qué voz** (`data/voices.json` → `characters`; la voz anterior queda anotada en `_nota`)

| Personaje del juego | Voz del paquete | Por qué |
|---|---|---|
| `el_prisionero` | El Prisionero | mismo nombre |
| `el_patron` | El Patrón | mismo nombre |
| `gasu_harlequin` | El Verde | decisión del usuario del 2026-12-14 (El Verde = Gasu redibujado; vale para sus dos trajes) |
| `luchador_v2` | El de la Chaqueta | decisión del usuario del 2026-12-14 (= Omar redibujado) |
| `chimuelo` | El Naranja | decisión del usuario del 2026-12-14 (= Chimuelo redibujado) |
| `el_dengue` | El Limpiador | **por el diseño** (conserje de overol con trapeador; súper «¡Inundación total!») · **TODO: VERIFICAR** |
| `marta_tere` | La Santa Muerte | **por el diseño** (cara de calavera; voz de mujer) · **TODO: VERIFICAR** |
| `el_aedillo` | El de las Vendas | **por el diseño** (barba, vendas rojas en las manos, chamarra negra) · **TODO: VERIFICAR** |

Sin personaje del juego (no se archivaron; esperan decisión del usuario): La Jefa, La Halcona y El Sicario.

**Añadido**
- `assets/audio/voces/v2_*/` (8 bancos, 96 MP3) y `assets/audio/golpes_v2/` (17 WAV), generados por
  `tools/build_audio.py` desde `sources/audio_usuario/v2/` (solo los 97 originales que se usan, con su SHA-256 en
  `tools/audio/fuentes.json`). Cada banco: `fuerte` (frase de ataque), `esp` (especial), `super` (DM), `dolor`, `dolor_f`,
  `ko` (caída), `derrota`, `victoria`, `burla`, `seleccion` e `intro`.
  - `dolor` = solo la interjección con que empiezan las frases de «daño» y «caída»: se corta a la mitad de la primera
    pausa (< −35 dB, ≥ 80 ms) y antes de la palabra siguiente; un reconocedor de voz (Vosk, español) confirmó que los 16
    recortes contienen solo la interjección. `dolor_f` = la frase de daño completa.
  - Volumen: perfil `frase` (−16 dB RMS activo, pico −1.5 dBFS) y banco a 0.8 (medido: en ventanas de 400 ms quedaban
    ~2 dB por encima de las voces genéricas).
- `data/sonidos_ataque.json` (nuevo, se edita a mano): qué efecto suena en cada golpe de **esos 8** (tabla en
  `assets/audio/LEEME.txt`): ligero/medio/fuerte por daño; codazo, rodillazo o patada si el nombre del movimiento lo
  dice; bloqueo o impacto en guardia; agarre y caída del lanzamiento; silbido al aire de cada golpe normal; especial,
  DM y explosión en el remate del súper; K.O. Sin sintetizador debajo y a 0.6 de volumen (medido: 3-5 dB más fuertes que
  los golpes genéricos). Si un archivo no carga, suena el golpe genérico.
- `engine/pg_audio.js`:
  - `PGAudio.voiceLine(ids, evento)`: frase suelta de menú (selección, VS). La nueva corta la anterior, «Round»/«Fight!»
    la apagan y se descarta si el archivo llega más de 1.5 s tarde.
  - Frases largas: en los bancos de frases, una de más de 0.9 s no la corta otra menos importante (sí el súper, el K.O.
    o el dolor sobre un ataque) y derrota/K.O./victoria no se cortan nunca. Separación mínima por categoría
    (`receta.json` → `espaciado`): fuerte 2 s, especial 2.5 s, dolor completo 8 s, burla 15 s.
  - Final de la pelea: quien pierde dice `derrota` (por K.O. o por tiempo) y el ganador dice `victoria` en su pose,
    0.25 s después de que calle el perdedor (máximo 2.5 s de espera). En los bancos de frases no hay microvariación de tono.
  - Para las pruebas: `PGAudio.getAtkStats()` y `getVoiceStats()` con frases, retenciones y la última voz.
- `engine/pg_frontend.js`: frase de selección al elegir (carta o «Al azar») y de presentación en la VS (la del 1P; si no
  tiene, la del rival).
- `tools/voces_v2_test.mjs` (`npm run test:voces2`, 17.ª suite): 4 peleas pack contra pack con duraciones reales de los
  archivos (huella igual con y sin audio; cada uno solo con su banco; derrota y victoria en orden; burla al activar MAX;
  espaciado; ninguna frase larga cortada por algo menos importante; velocidad 1), una pelea que acaba por tiempo, 13
  casos de la regla de muestra por golpe, 6 eventos sin chispa, personajes sin pack sin cambios, selección/VS/«Round 1».
- `tools/chispa_sonido_test.mjs`: un atacante del paquete suena con su muestra propia; los demás, con la genérica.
- `tools/navegador_humo.mjs` (paso 2c, Chromium real): decodifica los 113 archivos v2; clic real en la carta de
  `el_patron` → su frase de selección; un personaje sin paquete no dice nada; «Pelear» → VS con la presentación y el
  combate arranca; pelea CPU `el_patron` vs `el_prisionero` → suenan muestras de `golpes_v2/`, solo de atacantes del
  paquete, y las voces salen del banco v2. (Se comprueba que el sonido se programa en el WebAudio del navegador; nadie lo
  escucha.) El chequeo de voces del barrido 3 ahora cuenta desde su propio inicio (antes sumaba lo del paso 2c).

**Comprobado**
- Motor anterior contra el nuevo, paso a paso (qué archivo suena, cuándo y con qué tono), en 5 peleas sin personajes del
  paquete (tobi–calavera, valentina_niebla–garravas, mateo–sofi, cadena–regente, semillas–cochibomba): **idénticas**
  (`qa/runs/2026-12-20d/comparacion_motor.txt`; en el_patron–tobi cambian solo los sonidos de el_patron).
  Al principio no lo eran y se corrigió: la microvariación de tono alcanzaba a `derrota` (cambiaba el tono del K.O. final
  de los bancos viejos) y la regla de frase larga actuaba sobre bancos viejos con clips de más de 0.9 s (en mateo–sofi se
  perdían 2 voces de especial). Las dos quedaron limitadas a los bancos de frases.
- 10 motores rotos a propósito (sin prioridad de frase larga, sin espaciado, sin derrota, victoria sin esperar, regla de
  codazo rota, evento con el lado equivocado, microvariación en frases, «Round» que no apaga la presentación, sonidos
  propios para todos, golpe propio ignorado): las 12 combinaciones mutante-prueba **fallan**, como deben
  (`qa/runs/2026-12-20d/mutantes.txt`).
- `build_audio.py`: antes de escribir se corrió en seco: solo cambian los archivos nuevos y `data/voices.json`; todo lo
  generado antes sale con los mismos bytes. Después, `--check` dio «al día» (`qa/runs/2026-12-20d/regenerar_audio.txt`).
- Las 17 suites de Node y la de Chromium: todas OK (`qa/runs/2026-12-20d/RESUMEN.txt`).
- APK debug compilado desde una copia limpia: 114 667 684 bytes, misma firma y `applicationId`; las 711 entradas de
  `assets/` iguales byte a byte al proyecto (`android_compilacion.txt`). **No se instaló en un teléfono.**

**Hallazgos (no cambiados)**
- Cada categoría del paquete tiene **una sola frase**: en peleas CPU contra CPU la misma frase de especial se repitió
  hasta 35 veces en una pelea (con la separación mínima de 2.5 s). En KOF es normal que el especial siempre diga lo
  mismo, pero puede cansar: se ajusta en `receta.json` → `espaciado.esp`. **TODO: VERIFICAR** jugando.
- Los golpes ligeros de estos 8 no dicen nada (el paquete no trae frase para ellos; `atk` vacío): se oye solo el silbido.
- Sus especiales «de proyectil» no crean proyectiles en la simulación (no hay evento `energy`): el efecto `proyectil` no
  suena en peleas reales (solo en la prueba con el evento directo).
- La `victoria` puede seguir sonando cuando aparece la pantalla de resultados, y la presentación de la VS sigue durante
  el encuentro previo hasta que «Round 1» la apaga (la más larga, la de El Patrón, dura 3.7 s).

**Cambiado**
- `tools/build_audio.py`: categorías nuevas, opciones por banco (`frases`, `espaciado`, `gain`, `rate`), perfiles
  `frase` y `sfx`, sección `sfx_v2` → `golpes_v2/`; las fuentes del usuario conservan su subcarpeta.
  `tools/audio/receta.json` se edita a mano desde esta entrega.
- `docs/LICENCIAS_AUDIO.md` (una fila por personaje del paquete y una de efectos; aviso de TTS; redacción sin suponer el
  género del usuario), `assets/audio/LEEME.txt`, `README.md`, `CONTINUAR_AQUI.md` (17 suites; `test:voces2`; la
  auditoría revisa 168 JSON con el nuevo `data/sonidos_ataque.json`).

## 2026-12-20 (3.ª entrega) · Música del usuario con bucles, voces sin silencio inicial y prueba de chispa + sonido por golpe

Pedido: «Continúa» (pendiente de audio de la guía: corregir DC/clipping/bucles, regenerar los índices y prueba de
chispa + sonido por golpe). **La simulación no cambia** (todo es presentación; huella igual con y sin audio). Nada de
esto se ha **escuchado**: los puntos de bucle se eligieron midiendo (**TODO: VERIFICAR** de oído).

**Añadido**
- Música desde archivo: `music_menu.mp3`, `music_fight.mp3`, `music_boss.mp3` (MP3 192 kbps estéreo) hechas de los
  `music_*.ogg` del usuario (`sudio.zip`; originales en `sources/audio_usuario/`). `tools/build_musica.py`
  (`npm run musica` / `musica:check`) las genera según `tools/audio/musica.json` y escribe `data/music.json`:
  - pelea: intro 0–23.71 s una vez y bucle 23.71 → 76.07 s (52.36 s = 96 tiempos a 110 BPM); jefe: intro 0–23.75 s y
    bucle 23.75 → 70.71 s. Elegidos por armonía (croma) y ritmo (ataques) contra 600 pares al azar: en los dos
    superan el percentil 99 de los pares al azar. El punto se afina ±20 ms por ataques y ±2 ms por la forma de onda del
    bajo; en la costura se copia lo que sigue al punto de regreso y se funde 120 ms (diferencia medida −31.5 dB y
    −38.9 dB).
  - menú: **sin bucle limpio** (el mejor candidato tenía la armonía pero no el ritmo, y un salto de 2–5 dB): se repite
    la canción completa (59.8 s), así que en cada vuelta se oye su final desvanecido.
  - las tres: pasa-altos 20 Hz (componente continua de hasta 0.0067 → 0.0000) y volumen a −1 dBTP (los originales
    llegaban a +1.5…+2.8 dBTP: 59 a 652 muestras por encima de 1.0 al decodificar). Se usa MP3 escrito a archivo
    (con cabecera Info/LAME) para que el largo decodificado sea exacto y los puntos de bucle caigan donde deben.
- `engine/pg_audio.js`: lee `data/music.json` y aplica `loopStart`/`loopEnd`; carga **solo** la pista que se pide y
  suelta la anterior (una pista decodificada ocupa 20-28 MiB; las tres juntas, 70-76 MiB); pedir
  la pista que ya suena o que se está cargando no la reinicia; fundido de 150 ms al cambiar; si se pide otra pista antes
  de que termine de cargar la primera, suena la última. La música ya no se precarga al arrancar. Sin archivo, el
  sintetizador de siempre. `PGAudio.getMusicStats()` para las pruebas.
- `tools/musica_test.mjs` (`npm run test:musica`, 14 comprobaciones; probada con 3 motores rotos a propósito: los
  detecta).
- `tools/chispa_sonido_test.mjs` (`npm run test:chispa`): 21 peleas IA vs IA de los 41 jugables; en cada paso con daño
  hay chispa y sonido; toda chispa tiene sonido y todo sonido de golpe tiene chispa; la chispa se puede dibujar (sprite
  de `fx_library.json` con la regla de `PGRenderer._fxAnim`, o destello de PGFx en bloqueo/choque); cada golpe hace
  sonar su muestra real en el mismo instante. Probada con 4 motores rotos a propósito (sin sonido de cabeza, bloqueo sin
  chispa, sin sprite, muestra retrasada 0.12 s): los 4 fallan.
- `tools/navegador_humo.mjs`: en Chromium real el menú suena desde su archivo; cada pista decodificada mide lo que dice
  `data/music.json` (exacto a la muestra), no satura y su costura es continua; en la pelea suena la pista de pelea con
  su bucle y el menú se suelta de la memoria.

**Cambiado**
- `README.md`, `CONTINUAR_AQUI.md`: scripts nuevos (`test:musica`, `test:chispa`, `musica`, `musica:check`); la auditoría
  revisa 167 JSON (nuevo `data/music.json`); `npm run test:todo` corre 16 suites en Node.
- `docs/LICENCIAS_AUDIO.md` y `assets/audio/LEEME.txt`: la música y sus 3 archivos de origen.

**Arreglado**
- Las 136 voces empezaban con **25 ms de silencio** de más y decodificadas medían 33–48 ms de más: `ffmpeg` escribía el MP3 a una tubería y
  así no puede poner la cabecera Info/LAME que le dice al decodificador cuánto relleno quitar (medido en Chromium: con
  cabecera el primer sonido cae en la muestra 0; sin ella, en la 1105). `tools/build_audio.py` ahora escribe a archivo.
  Ejemplo: `voces/h_grito_a/atk_1.mp3` pasa de 0.366 s (primer sonido a 35 ms) a 0.315 s (a 10 ms).

**Hallazgos medidos (no cambiados)**
- En 21 peleas IA vs IA, 1949 de los 2265 golpes que conectan (86 %) son «a la cabeza» y suenan con `head.wav`, **un solo
  archivo** (el del usuario; sin variantes): puede sonar repetitivo. `TODO: VERIFICAR` jugando.
- El impacto de súper no tiene archivo propio (`super.wav`): suena solo el sintetizador (58 impactos en esas peleas).
- La ruptura de guardia no salió en esas 21 peleas; su muestra se comprueba con el evento directo.

## 2026-12-20 (2.ª entrega) · Voces de personaje estilo KOF, anunciador y golpes con sonido real

Pedido: «añádele las voces y los sonidos de los impactos… como los de KOF / MUGEN». **No se usó audio de KOF, MUGEN
ni de ningún juego comercial** (derechos de SNK; el repositorio es público): todo es CC0 salvo 3 archivos del usuario.
Créditos, licencias y cómo regenerar: `docs/LICENCIAS_AUDIO.md`. **La simulación no cambia**: misma huella de
determinismo con y sin audio (`tools/voces_test.mjs`). Los clips se eligieron **midiendo** (duración, pico, RMS, sílabas,
espectrogramas): **nadie los ha escuchado todavía** (`TODO: VERIFICAR` de oído).

**Añadido**
- Golpes con muestra real (`assets/audio/`, WAV 16 bit mono): `light` ×5 y `heavy` ×5 (Kenney «Impact Sounds»),
  `crush` ×3 (Kenney, cristal), `head`, `block` y `down` (archivos del usuario de `sudio.zip`). El motor alterna las
  variantes y deja el sintetizador debajo al 35 % (`audio.synthUnderSample` en `data/config.json`; 0 = solo muestra).
- Anunciador (`assets/audio/anunciador/`): Round 1/2/3, Fight!, K.O., Double K.O. y Time over — «Fight Voiceover» de
  dynajinn, un paquete CC0 hecho para MUGEN. «Fight!» sustituye la campanita y «Time over» los metales del tiempo.
- Voces de personaje (`assets/audio/voces/`, 136 MP3): 8 bancos (6 de hombre, 2 de mujer) con gritos de golpe débil,
  fuerte, especial, súper, dolor, dolor fuerte y K.O. `data/voices.json` asigna banco y tono a los 43 ids del roster.
  Capa nueva `PGAudio.watch(match, defs)` en `engine/pg_audio.js`: **solo lee** el combate (no escribe nada), una voz
  por luchador, con pausas para no gritar en cada golpe (1 paso = 1/60 s): súper siempre; especial si pasaron ≥ 6 pasos
  desde su última voz; fuerte 3 de cada 4 (≥ 10 pasos); débil 1 de cada 2 (≥ 16 pasos); dolor fuerte ≥ 8 pasos; dolor
  leve 2 de cada 3 (≥ 20 pasos).
- `tools/audio/descargar_fuentes.py` (baja las 85 fuentes CC0 y verifica su SHA-256), `tools/build_audio.py` (corta,
  limpia DC y clics, normaliza; `--check`), `tools/build_audio_index.py` (`npm run audio` / `audio:check`),
  `tools/audio/fuentes.json` (88 fuentes con SHA-256, autor, página y licencia) y `tools/audio/receta.json`.
- `tools/voces_test.mjs` (`npm run test:voces`): determinismo con y sin audio, 0 escrituras al combate, voces y
  anunciador en cada ronda, K.O., Double K.O., Time over, los 43 personajes con banco válido y 0 archivos faltantes.
- `tools/navegador_humo.mjs`: en Chromium real comprueba que se decodifican golpes, anunciador y voces y que suenan en
  un combate.
- `docs/LICENCIAS_AUDIO.md`; `sources/audio_usuario/` (los 3 archivos del usuario que se usan).

**Cambiado**
- `engine/pg_audio.js`: variantes por clave (`light_2.wav`…), bus de voces, anunciador y `watch`; `engine/pg_game.js`:
  llama `PGAudio.watch` después de los eventos (en local y en el Reto Bluetooth). `assets/audio/LEEME.txt` al día.
- `README.md`: decía «155 JSON»; la auditoría revisa hoy 166.

**Arreglado**
- `gradlew` y `tools/build_android.sh` estaban en git sin permiso de ejecución (venían así en el ZIP): en un clon de
  Linux/Mac `./gradlew` daba «Permission denied». Ahora son ejecutables.

**Límites conocidos (no resueltos)**
- El paquete del anunciador no trae «Round 4», «Round 5» ni «Final round»: en la ronda extra y en las rondas 4-5 de
  Equipos solo se oye «Fight!». «Perfect» sigue sintetizado.
- Los gritos de ataque de cada banco son de una sola persona, pero en 7 de 8 bancos el dolor o el K.O. son de otra:
  puede notarse el cambio de voz. Varios personajes comparten banco con otro tono (no son voces de actor propias).
- Voz de mujer provisional para Peleadora, Marta Tere, La Sofi (el arte es una niña: no hay voz infantil CC0) y Nina
  KOF; «El Armandito» (`nadia`) con voz de hombre por el nombre. `TODO: VERIFICAR` (lista en `data/voices.json`).
- Música (menú, pelea, jefe) y los demás efectos (energía, súper, mareo, contragolpe, menús) siguen sintetizados.
- APK compilado con el audio dentro, **no instalado ni probado en un teléfono**.

## 2026-12-20 · Rama `puente-grande-leyendas-de-presos-26` (base: ZIP «el mero bueno», 19-dic-2026 21:21)

Origen: ZIP subido en 4 partes, unido y comprobado (`unzip -t`: sin errores, 613 entradas). SHA-256 del ZIP unido:
`5ca6b47a0aa6c3393dc6a6f054ddc7460c579b9cfdc58c2eb3997225f85f76cb`.
**No se tocó jugabilidad, datos de combate, nombres, historia ni arte.** Cambios:

**Arreglado**
- `app/build.gradle`: `assembleDebug` fallaba en una copia limpia (`Keystore file '…/debug.keystore' not found for
  signing config 'debugConfig'`; probado). `debug.keystore` es de cada máquina y no viene en el proyecto. Ahora, si
  falta, se firma con `android/firma-prueba.keystore` (la llave de prueba que ya usa `android/app/build.gradle`).
  `applicationId`, `versionCode` y llaves sin cambios. Evidencia: `qa/runs/2026-12-20/android_compilacion.txt`.
- `index.html` volvió a ser idéntico a `game.html` (le faltaba la limpieza de cachés del APK añadida el 2026-12-18;
  `AI_STUDIO_IMPORT.md` dice que deben ser iguales).
- `MANIFEST_SHA256.txt` regenerado: el anterior no cuadraba (14 archivos cambiados, 35 sin listar —26 sin contar la
  caché `.gradle/`—, 1 inexistente:
  `sources/entregas_2026-12-14/Ligero_parte_2.zip`). Ahora lista solo lo que existe y se comprueba con
  `npm run manifest:check` o `sha256sum -c MANIFEST_SHA256.txt`.
- `.gitignore`: fuera cachés y salidas de Gradle (`.gradle/`, `build/`), `local.properties`, `*.apk`, `*.aab` y el
  `debug.keystore` de cada máquina. Se quitó del proyecto la carpeta `.gradle/` (caché binaria de la compilación de AI
  Studio; Gradle la regenera).

**Añadido**
- `tools/navegador_humo.mjs` (`npm run test:navegador`): primera prueba en un **Chromium real** (todas las demás usan un
  DOM falso). Arranque sin errores/404, Enter hasta el menú, los 41 jugables y los 11 escenarios cargan y arrancan
  combate, un golpe real conecta, y en teléfono emulado aparecen los controles táctiles y Puño llega al controlador.
- `tools/correr_todo.mjs` (`npm run test:todo`): corre todas las suites y guarda salida + `RESUMEN.txt`.
- `tools/manifest.mjs` (`npm run manifest` / `manifest:check`).
- `package.json`: scripts para las 7 suites que existían sin script (`test:tobi`, `test:toker`, `test:rafagas`,
  `test:audio`, `test:aura`, `test:cache`, `test:vfx`).
- `CONTINUAR_AQUI.md`, `docs/PROJECT_STATUS.md`, este `docs/CHANGELOG.md`.
- `qa/runs/2026-12-20/`: salida real de las 14 suites y de la compilación Android.

## 2026-12-18 / 2026-12-19 · Trabajo en Google AI Studio (según los archivos y `qa/runs/` que trae el ZIP)
- Auditoría inicial (`docs/AUDIT_INITIAL_AI_STUDIO.md`, `qa/runs/2026-12-18/fase0_fase1_resultados.txt`).
- Ritmo `tempo` + `comboRamp` para Tobi y Toker (`tobi.char.json`, `diego_cancha.char.json`): neutral de menos a
  más y aceleración desde el 4.º golpe conectado. Marcado `TODO: VERIFICAR jugando en Android`.
- Ráfagas multigolpe en especiales/súper/oculto, audio dinámico por golpe, aura MAX ceñida al cuerpo y burlas de
  activación (`data/activation_taunts.json`), partículas de impacto por estilo, limpieza de caché del WebView/APK.
- Compilación Android desde la raíz (`settings.gradle`, `build.gradle`, `app/build.gradle`, wrapper Gradle 9.3.1).
- Pruebas nuevas: `tobi_combo_test`, `toker_combo_test`, `special_flurry_test`, `sequence_audio_test`,
  `max_aura_taunts_test`, `cache_uncaught_test`, `impact_vfx_test`.
- Quedó **sin aprobar ni aplicar** un plan para el ritmo de La Tapia (`.aistudio/artifacts/brain/…/implementation_plan.md`).

## 2026-12-13 y anteriores
Ver `CAMBIOS_2026-12-13.md` y `README.md` (Edición Consolidada sobre `sanestoker1126-lab/King`).

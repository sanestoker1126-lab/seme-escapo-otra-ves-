# Licencias y créditos del audio

El anunciador, los golpes genéricos y las voces genéricas son **CC0 1.0 (dominio público)**. Lo demás lo subió el dueño del proyecto: tres golpes y la música (3 pistas) de `sudio.zip`, y el paquete **Audio v2** (voces de 8 personajes y 17 efectos de golpe). Según el catálogo del propio paquete, sus voces son **síntesis de voz (TTS)**, no actores, y sus efectos están **sintetizados por procedimiento**; el paquete no trae los términos del sintetizador de voz (**TODO: VERIFICAR** que permitan usarlas en un juego publicado). Los propios MP3 de voz traen metadatos XMP que dicen `trainedAlgorithmicMedia`, sistema «Muse» (versión 1) y editor «Meta»: son los términos de ese servicio los que hay que revisar. **No se usó ningún audio de KOF, MUGEN ni de otro juego comercial** (los sonidos de SNK tienen derechos de autor y este repositorio es público). El estilo KOF/MUGEN se buscó con material libre: un anunciador CC0 hecho para MUGEN, gritos cortos de pelea y golpes secos.

CC0 no exige dar crédito; aun así se acredita a cada autor. Cada archivo de origen está en `tools/audio/fuentes.json` con su SHA-256, la página de la obra y la URL exacta del archivo; `tools/build_audio.py` verifica ese SHA-256 antes de usarlo. Las fuentes NO se suben al repositorio (solo el resultado procesado en `assets/audio/`), excepto las del usuario en `sources/audio_usuario/`.

Licencia CC0 1.0: http://creativecommons.org/publicdomain/zero/1.0/

| Obra | Autor | Sitio | Archivos usados | Licencia | Para qué se usa |
|---|---|---|---|---|---|
| [Girl_Scream_Short.wav](https://freesound.org/people/tcrocker68/sounds/235590/) | tcrocker68 | Freesound | 1 | CC0 1.0 | voz: m_grito_b/ko |
| [Fight Voiceover - round1.wav](https://freesound.org/people/dynajinn/sounds/276252/) | dynajinn | Freesound | 1 | CC0 1.0 | anunciador: round1 |
| [Fight Voiceover - ko.wav](https://freesound.org/people/dynajinn/sounds/276253/) | dynajinn | Freesound | 1 | CC0 1.0 | anunciador: ko |
| [Fight Voiceover - fight.wav](https://freesound.org/people/dynajinn/sounds/276254/) | dynajinn | Freesound | 1 | CC0 1.0 | anunciador: fight |
| [Fight Voiceover - dblKo.wav](https://freesound.org/people/dynajinn/sounds/276255/) | dynajinn | Freesound | 1 | CC0 1.0 | anunciador: dblko |
| [Fight Voiceover - timeover.wav](https://freesound.org/people/dynajinn/sounds/276256/) | dynajinn | Freesound | 1 | CC0 1.0 | anunciador: timeover |
| [Fight Voiceover - round3.wav](https://freesound.org/people/dynajinn/sounds/276257/) | dynajinn | Freesound | 1 | CC0 1.0 | anunciador: round3 |
| [Fight Voiceover - round2.wav](https://freesound.org/people/dynajinn/sounds/276258/) | dynajinn | Freesound | 1 | CC0 1.0 | anunciador: round2 |
| [[Requested] Female voice sample: Talking, Fighting noises](https://freesound.org/people/BlueSiren/sounds/379301/) | BlueSiren | Freesound | 1 | CC0 1.0 | voz: m_grito_b/atk, m_grito_b/dolor, m_grito_b/dolor_f, m_grito_b/esp, m_grito_b/fuerte, m_grito_b/super |
| [R21-14-Man Grunts and Struggles.wav](https://freesound.org/people/craigsmith/sounds/481753/) | craigsmith | Freesound | 1 | CC0 1.0 | voz: h_grito_b/dolor, h_grito_b/dolor_f, h_grito_d/dolor, h_grito_d/dolor_f, h_grunido/dolor_f, h_grunido/ko, h_punos/dolor, h_punos/dolor_f, h_punos/ko |
| [R21-15-Female Fighting Grunts.wav](https://freesound.org/people/craigsmith/sounds/482814/) | craigsmith | Freesound | 1 | CC0 1.0 | voz: m_grito_a/atk, m_grito_a/dolor, m_grito_a/dolor_f, m_grito_a/esp, m_grito_a/fuerte, m_grito_a/ko, m_grito_a/super |
| [Male Fight Grunts](https://freesound.org/people/ale-batec/sounds/511023/) | ale-batec | Freesound | 1 | CC0 1.0 | voz: h_grunido/atk, h_grunido/esp, h_grunido/fuerte, h_grunido/super |
| [ShoutingPunches_Male](https://freesound.org/people/BaggoNotes/sounds/718967/) | BaggoNotes | Freesound | 1 | CC0 1.0 | voz: h_punos/atk, h_punos/esp, h_punos/fuerte, h_punos/super |
| [Impact Sounds](https://kenney.nl/assets/impact-sounds) | Kenney (kenney.nl) | kenney.nl | 13 | CC0 1.0 | golpe: crush, heavy, light |
| [Hurt Sound Effects](https://opengameart.org/content/hurt-sound-effects) | EZduzziteh | OpenGameArt | 3 | CC0 1.0 | voz: h_grito_a/dolor, h_grito_a/dolor_f, h_grito_c/dolor, h_grito_c/dolor_f, h_grunido/dolor |
| [Male Gruntyelling Sounds](https://opengameart.org/content/male-gruntyelling-sounds) | HaelDB | OpenGameArt | 56 | CC0 1.0 (doble licencia CC0 / OGA-BY 3.0; se usa CC0) | voz: h_grito_a/atk, h_grito_a/esp, h_grito_a/fuerte, h_grito_a/ko, h_grito_a/super, h_grito_b/atk, h_grito_b/esp, h_grito_b/fuerte, h_grito_b/ko, h_grito_b/super, h_grito_c/atk, h_grito_c/esp, h_grito_c/fuerte, h_grito_c/ko, h_grito_c/super, h_grito_d/atk, h_grito_d/esp, h_grito_d/fuerte, h_grito_d/ko, h_grito_d/super |
| music_boss.ogg; music_fight.ogg; music_menu.ogg; sfx_block.ogg; sfx_derribo_caida.mp3; sfx_head.ogg | el usuario (dueño del proyecto) | subido por el usuario | 6 | del usuario (TODO: VERIFICAR origen) | golpe: block, down, head; música: boss, fight, menu |
| Audio v2 — voces de El Prisionero (10 frases) | el usuario (dueño del proyecto) | subido por el usuario (Audio v2: voz TTS) | 10 | del usuario (TODO: VERIFICAR origen y términos del sintetizador) | voz: v2_el_prisionero/burla, v2_el_prisionero/derrota, v2_el_prisionero/dolor, v2_el_prisionero/dolor_f, v2_el_prisionero/esp, v2_el_prisionero/fuerte, v2_el_prisionero/intro, v2_el_prisionero/ko, v2_el_prisionero/seleccion, v2_el_prisionero/super, v2_el_prisionero/victoria |
| Audio v2 — voces de El Patrón (10 frases) | el usuario (dueño del proyecto) | subido por el usuario (Audio v2: voz TTS) | 10 | del usuario (TODO: VERIFICAR origen y términos del sintetizador) | voz: v2_el_patron/burla, v2_el_patron/derrota, v2_el_patron/dolor, v2_el_patron/dolor_f, v2_el_patron/esp, v2_el_patron/fuerte, v2_el_patron/intro, v2_el_patron/ko, v2_el_patron/seleccion, v2_el_patron/super, v2_el_patron/victoria |
| Audio v2 — voces de El Verde (10 frases) | el usuario (dueño del proyecto) | subido por el usuario (Audio v2: voz TTS) | 10 | del usuario (TODO: VERIFICAR origen y términos del sintetizador) | voz: v2_el_verde/burla, v2_el_verde/derrota, v2_el_verde/dolor, v2_el_verde/dolor_f, v2_el_verde/esp, v2_el_verde/fuerte, v2_el_verde/intro, v2_el_verde/ko, v2_el_verde/seleccion, v2_el_verde/super, v2_el_verde/victoria |
| Audio v2 — voces de El de la Chaqueta (10 frases) | el usuario (dueño del proyecto) | subido por el usuario (Audio v2: voz TTS) | 10 | del usuario (TODO: VERIFICAR origen y términos del sintetizador) | voz: v2_el_de_la_chaqueta/burla, v2_el_de_la_chaqueta/derrota, v2_el_de_la_chaqueta/dolor, v2_el_de_la_chaqueta/dolor_f, v2_el_de_la_chaqueta/esp, v2_el_de_la_chaqueta/fuerte, v2_el_de_la_chaqueta/intro, v2_el_de_la_chaqueta/ko, v2_el_de_la_chaqueta/seleccion, v2_el_de_la_chaqueta/super, v2_el_de_la_chaqueta/victoria |
| Audio v2 — voces de El Naranja (10 frases) | el usuario (dueño del proyecto) | subido por el usuario (Audio v2: voz TTS) | 10 | del usuario (TODO: VERIFICAR origen y términos del sintetizador) | voz: v2_el_naranja/burla, v2_el_naranja/derrota, v2_el_naranja/dolor, v2_el_naranja/dolor_f, v2_el_naranja/esp, v2_el_naranja/fuerte, v2_el_naranja/intro, v2_el_naranja/ko, v2_el_naranja/seleccion, v2_el_naranja/super, v2_el_naranja/victoria |
| Audio v2 — voces de El Limpiador (10 frases) | el usuario (dueño del proyecto) | subido por el usuario (Audio v2: voz TTS) | 10 | del usuario (TODO: VERIFICAR origen y términos del sintetizador) | voz: v2_el_limpiador/burla, v2_el_limpiador/derrota, v2_el_limpiador/dolor, v2_el_limpiador/dolor_f, v2_el_limpiador/esp, v2_el_limpiador/fuerte, v2_el_limpiador/intro, v2_el_limpiador/ko, v2_el_limpiador/seleccion, v2_el_limpiador/super, v2_el_limpiador/victoria |
| Audio v2 — voces de La Santa Muerte (10 frases) | el usuario (dueño del proyecto) | subido por el usuario (Audio v2: voz TTS) | 10 | del usuario (TODO: VERIFICAR origen y términos del sintetizador) | voz: v2_la_santa_muerte/burla, v2_la_santa_muerte/derrota, v2_la_santa_muerte/dolor, v2_la_santa_muerte/dolor_f, v2_la_santa_muerte/esp, v2_la_santa_muerte/fuerte, v2_la_santa_muerte/intro, v2_la_santa_muerte/ko, v2_la_santa_muerte/seleccion, v2_la_santa_muerte/super, v2_la_santa_muerte/victoria |
| Audio v2 — voces de El de las Vendas (10 frases) | el usuario (dueño del proyecto) | subido por el usuario (Audio v2: voz TTS) | 10 | del usuario (TODO: VERIFICAR origen y términos del sintetizador) | voz: v2_el_de_las_vendas/burla, v2_el_de_las_vendas/derrota, v2_el_de_las_vendas/dolor, v2_el_de_las_vendas/dolor_f, v2_el_de_las_vendas/esp, v2_el_de_las_vendas/fuerte, v2_el_de_las_vendas/intro, v2_el_de_las_vendas/ko, v2_el_de_las_vendas/seleccion, v2_el_de_las_vendas/super, v2_el_de_las_vendas/victoria |
| Audio v2 — efectos de golpe (17) | el usuario (dueño del proyecto) | subido por el usuario (Audio v2: efectos sintetizados) | 17 | del usuario (TODO: VERIFICAR origen y términos del sintetizador) | golpe-v2: agarre, bloqueo, caida_suelo, codazo, dm_super, especial, explosion_especial, golpe_fuerte, golpe_ligero, golpe_medio, impacto_guardia, ko, patada, proyectil, rodillazo, whiff_patada, whiff_puno |

Notas de licencia verificadas a mano (página de cada obra, 2026-12-20):

- Freesound: se abrió la página de cada sonido y se confirmó el enlace de licencia `publicdomain/zero/1.0` antes de descargar. Se usa la vista previa HQ (MP3) que sirve Freesound sin cuenta, no el WAV original (que exige iniciar sesión).
- *Male Gruntyelling Sounds* (HaelDB, OpenGameArt) tiene **doble licencia CC0 / OGA-BY 3.0**; se usa bajo CC0.
- Se descartó *thatbennyguy* (Freesound 203976): es una modificación de 11linda/168724, cuya página no mostraba licencia.
- Se descartaron paquetes de OpenGameArt con licencia CC-BY-SA (obligarían a compartir el juego con la misma licencia).
- Los 6 archivos del usuario (golpes `sfx_block.ogg`, `sfx_head.ogg`, `sfx_derribo_caida.mp3`; música `music_menu.ogg`, `music_fight.ogg`, `music_boss.ogg`) vienen de `sudio.zip`; su origen no se pudo confirmar (**TODO: VERIFICAR** que sean del usuario o de uso libre; si la música es de otra persona, este repositorio público la estaría redistribuyendo).
- **Audio v2** (`Audio_v2_parte_1_1.zip` y `Audio_v2_parte_2_1.zip`; SHA-256 en `sources/audio_usuario/v2/ORIGEN_SHA256.txt`): se archivaron solo los 97 archivos que se usan (80 voces + 17 efectos) y el catálogo `catalogo_sonidos.json`. Quedaron fuera las voces de La Jefa, La Halcona y El Sicario (aún sin personaje del juego), 10 efectos sin uso, las copias mp3/ogg repetidas, la carpeta de muestras, el README y la demo HTML (el README nombra a una tercera persona; no se publica). Qué personaje del juego usa cada voz: `data/voices.json` → `characters` (tres de ellos por diseño, **TODO: VERIFICAR con el usuario**).

## Cómo se regenera

```
python3 tools/audio/descargar_fuentes.py DIR       # baja las 85 fuentes externas a DIR y verifica su SHA-256
python3 tools/build_audio.py --fuentes DIR          # corta, limpia y normaliza; escribe assets/audio/ y data/voices.json
python3 tools/build_audio.py --fuentes DIR --check  # no escribe; sale con 1 si algo generado no coincide
python3 tools/build_musica.py [--check]             # música: sources/audio_usuario/music_*.ogg + tools/audio/musica.json -> assets/audio/music_*.mp3 y data/music.json
python3 tools/build_audio_index.py [--check]        # solo audio-index.json y offline_assets.json
```

Las fuentes del usuario (`usuario/...` en fuentes.json) no se descargan: `build_audio.py` las toma de `sources/audio_usuario/` (o de `DIR/usuario/` si existen ahí) y también verifica su SHA-256.

Probado el 2026-12-20 desde una carpeta vacía: las 85 descargas coinciden con su SHA-256 y `--check` dio "al día" (mismos bytes que los del repositorio).

El proceso es determinista (ffmpeg con `-bitexact`): con las mismas fuentes y las mismas versiones produce los mismos bytes. Comprobado con ffmpeg 6.1.1 y numpy 2.5.3; con otra versión de ffmpeg/LAME los MP3 pueden salir distintos en bytes (`--check` lo avisa) aunque suenen igual.

# Licencias y créditos del audio

Las voces, el anunciador y los golpes son **CC0 1.0 (dominio público)**, salvo tres golpes que subió el dueño del proyecto; la música (3 pistas) también la subió él. **No se usó ningún audio de KOF, MUGEN ni de otro juego comercial** (los sonidos de SNK tienen derechos de autor y este repositorio es público). El estilo KOF/MUGEN se buscó con material libre: un anunciador CC0 hecho para MUGEN, gritos cortos de pelea y golpes secos.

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

Notas de licencia verificadas a mano (página de cada obra, 2026-12-20):

- Freesound: se abrió la página de cada sonido y se confirmó el enlace de licencia `publicdomain/zero/1.0` antes de descargar. Se usa la vista previa HQ (MP3) que sirve Freesound sin cuenta, no el WAV original (que exige iniciar sesión).
- *Male Gruntyelling Sounds* (HaelDB, OpenGameArt) tiene **doble licencia CC0 / OGA-BY 3.0**; se usa bajo CC0.
- Se descartó *thatbennyguy* (Freesound 203976): es una modificación de 11linda/168724, cuya página no mostraba licencia.
- Se descartaron paquetes de OpenGameArt con licencia CC-BY-SA (obligarían a compartir el juego con la misma licencia).
- Los 6 archivos del usuario (golpes `sfx_block.ogg`, `sfx_head.ogg`, `sfx_derribo_caida.mp3`; música `music_menu.ogg`, `music_fight.ogg`, `music_boss.ogg`) vienen de `sudio.zip`; su origen no se pudo confirmar (**TODO: VERIFICAR** que sean del usuario o de uso libre; si la música es de otra persona, este repositorio público la estaría redistribuyendo).

## Cómo se regenera

```
python3 tools/audio/descargar_fuentes.py DIR       # baja las 85 fuentes externas a DIR y verifica su SHA-256
python3 tools/build_audio.py --fuentes DIR          # corta, limpia y normaliza; escribe assets/audio/ y data/voices.json
python3 tools/build_audio.py --fuentes DIR --check  # no escribe; sale con 1 si algo generado no coincide
python3 tools/build_musica.py [--check]             # música: sources/audio_usuario/music_*.ogg + tools/audio/musica.json -> assets/audio/music_*.mp3 y data/music.json
python3 tools/build_audio_index.py [--check]        # solo audio-index.json y offline_assets.json
```

Probado el 2026-12-20 desde una carpeta vacía: las 85 descargas coinciden con su SHA-256 y `--check` dio "al día" (mismos bytes que los del repositorio).

El proceso es determinista (ffmpeg con `-bitexact`): con las mismas fuentes y las mismas versiones produce los mismos bytes. Comprobado con ffmpeg 6.1.1 y numpy 2.5.3; con otra versión de ffmpeg/LAME los MP3 pueden salir distintos en bytes (`--check` lo avisa) aunque suenen igual.

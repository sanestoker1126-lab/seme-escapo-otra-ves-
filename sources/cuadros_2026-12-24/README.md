# Cuadros encontrados el 2026-12-24

Arte **original, sin tocar** (SHA-256 abajo). Salió del Drive y de los repositorios públicos del propio usuario, a petición suya
(«revisa el drive para ver si tenemos frames de los personajes»). `tools/cuadros_estado.py` recorta, limpia y escala desde aquí las
hojas `assets/combat/<id>/<id>_cuadros.png` (estados) y `<id>_hallados.png` (golpes); nada se dibujó a mano ni se generó.

| Archivo | Es de | De dónde | SHA-256 |
|---|---|---|---|
| `tobi_atlas_01.webp` | Tobi | repositorio NV-de-Legend-of-presos | `c0770662622bc71fc3a1738276b978d8a47cc715061bd8319a4f9c26615e9647` |
| `semillas_atlas_01.webp` | Semillas | ídem | `419b46cdcb804dce459649968a5419aff095ea3f0dbf340d9a929cf1f2c76c34` |
| `nadia_atlas_02.webp` | El Armandito (`nadia`) | ídem | `a525ede4a0bd5c2f0122fa2871d16d6c4ad3faf97d2b493770217599f38d6fff` |
| `regente_atlas_02.webp` | Regente | ídem | `a5194f701d969d0643d734e76efb7d5f648fabc35c425f01efa7da8a7c7f06b0` |
| `rabaneli_hd_atlas_00.webp` | El Rabaneli (`pocheche`); allá la carpeta se llama `gordo` | ídem | `0d9ffe08560c73f31907f09ba3c717c4d2aedfad88ab45487ffadeff6add560a` |
| `regente_especiales_120.png` | Regente | Drive, paquete de 120×120 | `ef5869866bc8c179ddf4e8d087d590801f96a97fb450d61edb0aafdf6fc19dfe` |
| `rabaneli_especiales_120.png` | El Rabaneli; allá la carpeta se llama `cochi_bombis` | Drive, paquete de 120×120 | `9c07476f160e1d9c45c67ac4c893bc7b47eb2653e3434e292178230c1d68edbd` |
| `luchador_v2_{atlas,melee_attacks,result_poses,combo_sequences}.png` | Omar Harfucho | las cuatro hojas que ya traía el juego, **mirando a la izquierda** | ver `tools/cuadros_estado.py` (`ESPEJO`) |

- **Omar Harfucho**: el motor supone que toda hoja mira a la derecha. Estas cuatro miraban a la izquierda, así que peleaba de espaldas
  al rival. En `assets/` están ahora volteadas; aquí, como llegaron.
- **El Gordo Tacos**: su lanzamiento de tacos estaba dentro de la hoja de El Fanta (`assets/combat/gordo`, celdas 109-113).
- Los nombres «Corte Sombrío», «Patada Voladora», «Terremoto» y «Cuerpo Pesado» vienen del paquete del Drive. Los demás nombres de los
  golpes nuevos son descriptivos: `TODO: VERIFICAR` con el usuario.
- No se usaron, por ser **otro cuerpo** (no se pueden mezclar): `mateo` y `garravas` del repositorio, `el_oscuro` y los sueltos del Drive.

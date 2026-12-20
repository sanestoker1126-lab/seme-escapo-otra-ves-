# Ritmo y Combos de La Tapia (Estilo Presión)

Diseño y ajuste del sistema de ritmo neutral, aceleración progresiva en combo y ventanas de cancelación de **La Tapia** (ID interno `calavera`), siguiente luchadora canónica después de Tobi y Toker, respetando su identidad de presión frontal, sus ráfagas multigolpe activas y el arte HD existente sin alterar hitboxes ni inventar contenido.

---

## Decisiones Confirmadas y Puntos de Revisión

> [!IMPORTANT]
> Se eligió a **La Tapia (`calavera`)** por ser la siguiente luchadora en el orden canónico confirmado justo después de Tobi y Toker, además de aportar un tercer arquetipo distinto (**Presión**) frente a **Equilibrado** (Tobi) y **Velocidad** (Toker). Si prefieres empezar en su lugar por **El Cachorro** (`personaje_08`) o **Semillas** (`semillas`), indícalo antes de aprobar este plan.

- **Personaje y estilo**: **La Tapia** (ID interno `calavera`, mujer, alias *Ánima roja*, estilo **Presión**: acorrala al rival y cierra salidas). Su ID interno, nombre canónico y arte HD existente se mantienen sin cambios.
- **Misma regla de oro de ritmo que Tobi y Toker**:
  - Golpes desde neutral más pausados y marcados que la curva global, estrictamente de menos a más (`ligero < fuerte < especial < súper`).
  - Los **3 primeros golpes conectados** del combo mantienen ritmo controlado sin acelerar; a partir del **4º golpe conectado** se dispara la aceleración progresiva de ráfaga.
  - Al golpear en **guardia/bloqueo**, nunca acelera.
- **Sin cambios destructivos**: No se alteran cajas de colisión, daños base ni sprites; la ventaja en neutral (al golpear y al bloquear) permanece idéntica. Todos los ajustes de ritmo quedan marcados como diseño sujeto a `TODO: VERIFICAR jugando en Android`.

---

## 1. Visión General y Concepto

- **Qué logra**: Dotar a La Tapia de un tacto propio y fluido en combate donde cada golpe en neutral se lee con peso, sus 5 especiales y su cadena Rekka de 3 pasos enlazan sin cortarse, y sus combos largos aceleran de forma sostenida para asfixiar al oponente en la esquina.
- **Diferenciación frente a Tobi y Toker**:
  - **Tobi (Equilibrado)**: neutral firme y aceleración intermedia tras el 3er golpe.
  - **La Tapia (Presión)**: neutral ligeramente más ágil que Tobi y aceleración sostenida de acoso tras el 3er golpe, con más rutas de entrada gracias a sus dos embestidas (*Ánima Carmesí* y *Ánima Roja*), su barrida baja y su doble zarpazo (*Corte Sepulcral*).
  - **Toker (Velocidad)**: conserva la punta más veloz en neutral y en aceleración máxima tras el 3er golpe.
- **Integración con sistemas ya activos**: Funciona de forma nativa con las ráfagas multigolpe (`specialFlurry`), el audio dinámico por golpe, las partículas carmesí/violetas y las burlas de activación de especiales y oculto MAX.

---

## 2. Experiencia de Combate y Rutas de Combo

### Sensación en Neutral y en Cadena

1. **Neutral legible de menos a más**:
   - **Puño / Patada** salen con una preparación breve y clara para presionar a corta distancia sin sentirse instantáneos.
   - **Golpe de Ánima** y **Guadaña de Callejón** muestran una carga firme antes del impacto.
   - **Especiales** (*Corte Sepulcral*, *Gancho Ascendente*, *Ánima Carmesí*, *Barrida Sísmica*, *Ánima Roja* y la cadena *Sombra de la Tapia I*) telegrafían su arranque y conservan intacta su recuperación castigable si fallan o se bloquean.
   - **Juicio de Huesos** (Súper) y **Ánima Celestial** (Oculto MAX) destacan con arranque más marcado en neutral y entrada rápida dentro de combo avanzado.
2. **Progresión de ritmo en combo (regla de 3 golpes)**:
   - **Golpes 1, 2 y 3**: ritmo contenido dentro del `hitstun` real del rival para dar peso al arranque de la presión (sin aceleración prematura).
   - **Golpe 4 en adelante**: la velocidad aumenta con cada golpe conectado adicional (hasta un tope controlado, siempre respetando al menos 1 cuadro de arranque), haciendo que los enlaces hacia *Fuego de Calavera II*, *Muro de Muerte III* y remates Súper/Oculto se sientan contundentes y fluidos.
   - **En bloqueo**: las cancelaciones de presión sobre guardia mantienen pausa controlada y jamás aceleran, evitando presión infinita injusta.
3. **Rutas de combo habilitadas y verificadas**:
   - **Básicas (2–3 golpes sin acelerar)**: `Puño → Patada`, `Puño → Golpe de Ánima`, `Puño → Corte Sepulcral`, `Puño → Ánima Carmesí`, `Puño → Ánima Roja`, `Puño → Juicio de Huesos`, `Puño → Patada → Golpe de Ánima`.
   - **Aceleración tras 3 golpes (4–5 golpes)**: `Puño → Patada → Golpe de Ánima → Corte Sepulcral` y `Puño → Patada → Golpe de Ánima → Guadaña de Callejón → Ánima Roja`.
   - **Cadena Rekka completa (6 pasos)**: `Puño → Patada → Golpe de Ánima → Sombra de la Tapia I → Fuego de Calavera II → Muro de Muerte III`.
   - **Extensiones desde especiales (5 pasos)**:
     - `Ánima Carmesí → Fuego de Calavera II → Muro de Muerte III`
     - `Ánima Roja → Fuego de Calavera II → Muro de Muerte III`
     - `Barrida Sísmica → Fuego de Calavera II → Muro de Muerte III`
     - `Gancho Ascendente → Fuego de Calavera II → Muro de Muerte III`
   - **Remates MAX (7 pasos)**: Cancelación desde `Muro de Muerte III` hacia **Juicio de Huesos** (Súper) y hacia **Ánima Celestial** (Oculto MAX).

---

## 3. Decisiones Clave de Producto y Compromisos

- **Corregir ventanas de cancelación faltantes en *Ánima Carmesí* y *Barrida Sísmica***:
  - *Enfoque elegido*: Declarar explícitamente `cancelFrames` en ambos especiales para alinearlos con `cancelInto` y `seqNext` ya existentes en la ficha de La Tapia.
  - *Por qué*: Actualmente ambos movimientos declaran cancelación hacia *Fuego de Calavera II*, *Juicio de Huesos* y *Ánima Celestial*, pero carecen de ventana explícita en cuadros de simulación; agregarla habilita sus rutas reales sin alterar sus tiempos de arranque, fase activa ni recuperación.
  - *Alternativa descartada*: Dejar esos dos especiales sin ventana explícita (dejaría rutas rotas o inconsistentes frente a *Corte Sepulcral* y *Ánima Roja*).
- **Curva de Presión intermedia entre Equilibrado (Tobi) y Velocidad (Toker)**:
  - *Enfoque elegido*: Ubicar el neutral y la aceleración en combo de La Tapia entre Tobi y Toker (`speedPerHit` y tope de aceleración por encima de Tobi y por debajo de Toker).
  - *Por qué*: Respeta la identidad de los tres arquetipos y evita que todos los personajes se sientan iguales al encadenar golpes.
  - *Alternativa descartada*: Copiar idénticos los parámetros de Tobi o Toker.
- **Preservar intacto el arte HD y la integración previa**:
  - *Enfoque elegido*: Añadir exclusivamente la configuración de ritmo/aceleración y las dos ventanas de cancelación faltantes en la ficha de combate de La Tapia, sin tocar sus referencias de clips, atlas HD ni hitboxes.
  - *Por qué*: Evita regresiones visuales y conserva 100% de compatibilidad con la entrega HD existente.

---

## 4. Arquitectura Técnica y Estrategia de Verificación

### Diagrama de Flujo del Ritmo y Cancelaciones de La Tapia

```text
┌────────────────────────────────────┐
│  Ficha de La Tapia (calavera)      │
│  • tempo (neutral: ligero→súper)   │
│  • comboRamp (freno 1–3, acel. 4+) │
│  • cancelFrames en 5 especiales    │
└─────────────────┬──────────────────┘
                  ▼
┌────────────────────────────────────┐     ┌──────────────────────────────────┐
│  Simulación Determinista a 60 Hz   │────▶│  Ráfagas Multigolpe + Remates    │
│  • Neutral: pausa progresiva       │     │  • specialFlurry lee tempo real  │
│  • Hits 1–3: ritmo controlado      │     │  • Rekka I→II→III sin drops      │
│  • Hit 4+: aceleración Presión     │     │  • MAX → Súper / Oculto          │
│  • Bloqueo: sin aceleración        │     │  • Mismo SHA-1 entre corridas    │
└─────────────────┬──────────────────┘     └──────────────────────────────────┘
                  ▼
┌────────────────────────────────────┐
│  Suite Dedicada + Regresión Total  │
│  • 14 movimientos con frames       │
│  • Todas las rutas de combo        │
│  • Identidad Tobi < Tapia < Toker  │
│  • 13/13 suites + APK Android      │
└────────────────────────────────────┘
```

### Validación Prevista

- **Nueva prueba dedicada para La Tapia**: Verificará a 60 Hz la curva neutral ascendente, la ventaja intacta en neutral (golpe y bloqueo), los 14 movimientos con `frames`, la diferenciación de velocidad frente a Tobi y Toker, todas las rutas reales de 2 a 7 pasos (incluyendo *Ánima Carmesí*, *Ánima Roja*, *Barrida Sísmica*, *Gancho Ascendente*, Rekka y cancelaciones MAX a *Juicio de Huesos* y *Ánima Celestial*), bloqueo sin aceleración y determinismo exacto por SHA-1.
- **Regresión completa**: Ejecución de todas las suites existentes (auditoría de los 41 personajes, Tobi, Toker, ráfagas multigolpe, audio dinámico, partículas cinemáticas, aura/burlas MAX, caché/uncaught, tempo, Vestía, golpes nuevos y trajes) más compilación del APK Android debug y verificación de los archivos empaquetados.
- **Límites documentados**: Las pruebas en Android físico y Chromium en vivo quedarán explícitamente registradas como no ejecutadas (`TODO: VERIFICAR jugando en Android`).

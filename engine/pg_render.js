/* PGRender — dibuja un MatchState con PixiJS. NO modifica el estado (spec 4.1).
   Mapea el espacio lógico del combate (PGSim.ARENA) a la pantalla y escala. */
(function (global) {
  "use strict";
  const A = () => PGSim.ARENA;
  function _mix(a,b,k){ k=Math.max(0,Math.min(1,k));
    const ar=(a>>16)&255,ag=(a>>8)&255,ab=a&255, br=(b>>16)&255,bg=(b>>8)&255,bb=b&255;
    const r=Math.round(ar+(br-ar)*k), g=Math.round(ag+(bg-ag)*k), bl=Math.round(ab+(bb-ab)*k);
    return (r<<16)|(g<<8)|bl; }
  // textos fijos del HUD (tablas, no cadenas armadas por frame)
  const NOTICE_TXT = {
    counter:"Contragolpe", crush:"Guardia rota", tech:"Recuperación", escape:"Escape",
    gc:"Cancelación de guardia", dizzy:"Mareado",
    hidden:"¡Arcano Oculto!", seq2:"Secuencia ×2", seq3:"¡Remate ×3!", vestia:"¡Modo Vestía!",
    nocharge:"Sin carga: conecta golpes", nosuper:"Súper: te falta carga"      // solo a quien juega (pg_sim: match.human)
  };
  const NOTICE_COL = { crush:0xa8d8ff, vestia:0xd98cff, nocharge:0xc3ccd8, nosuper:0xc3ccd8 };
  const BANNER_END = { ko:0, time:1, double:2, draw:3 }, BANNER_CAUSE = ["K.O.", "Tiempo", "Doble K.O.", "Tiempo"];

  const ATTACKING = Object.freeze({ ATTACK:1, AIR_ATTACK:1, SPECIAL:1, SUPER:1, THROW:1, MAXACT:1 });
  // golpe al cuerpo dentro de un agarre con guion (piso: 0): su chispa es la de un golpe; contra el piso, la del impacto en la tierra
  const tipoChispa=fx=>fx.kind==='grab' && fx.piso===0 ? (fx.fuerte?'heavy':'light') : fx.kind;
  const CENTRO=[0,70];   // centro de un cuerpo de pie (px sobre los pies) para los dibujos sin clip.centro
  // FX procedurales que son manchas de luz grandes: su opacidad sigue a "Resplandores" (guardia y choque quedan igual)
  const GLOW_PROC = Object.freeze({ angelic_burst:1, angelic_feathers:1, seq_flash:1, hidden_particle:1, max:1 });
  // ---- ACABADO (2026-12-22 · Opciones › Pantalla › "Calidad gráfica"; engine/pg_quality.js). Solo dibujo. ----
  // Texturas compartidas (una vez por sesión, como el halo de pg_stage): mancha de contacto SUAVE bajo los pies (antes
  // una elipse negra de borde duro) y relieve vertical de las barras de vida y poder (el tinte sigue mandando el color).
  // Sin canvas 2D (pruebas en Node con PIXI simulado) devuelven null y todo queda como antes.
  let BLOB = null, BARG = null, RIM_OK = null;
  function canvasTex(w, h, paint){
    if (typeof document === "undefined" || !document.createElement || !PIXI.Texture || typeof PIXI.Texture.from !== "function") return null;
    try { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext && c.getContext("2d");
      if (!g || !g.createRadialGradient) return null; paint(g); return PIXI.Texture.from(c); }
    catch (e){ return null; }
  }
  function blobTexture(){ return BLOB || (BLOB = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(0.5, "rgba(0,0,0,.72)"); gr.addColorStop(0.82, "rgba(0,0,0,.2)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); })); }
  function barTexture(){ return BARG || (BARG = canvasTex(2, 32, (g) => { const gr = g.createLinearGradient(0, 0, 0, 32);
    gr.addColorStop(0, "#ffffff"); gr.addColorStop(0.2, "#ffffff"); gr.addColorStop(0.58, "#d9d9d9"); gr.addColorStop(1, "#8f8f8f");
    g.fillStyle = gr; g.fillRect(0, 0, 2, 32); })); }
  // mancha suave: tamaño y opacidad equivalentes a la elipse de antes (radio 34x10.2) con el borde degradado
  const BLOB_SX = (2 * 34 * 1.3) / 64, BLOB_SY = (2 * 10.2 * 1.3) / 64, BLOB_A = 1.3;
  // LUZ DE ESCENARIO (borde): por cada píxel del luchador mira 1 y 2 "pasos" hacia la lámpara; lo que ahí sea MÁS
  // transparente que el píxel (c.a - a) es el borde que da a la luz y se le suma su color. (Con "1 - a" se encendía todo
  // el contorno: los bordes del dibujo escalado son semitransparentes a lo largo.) Lo mismo, más tenue, con la luz de
  // arriba (cielo/ambiente). El color propio se multiplica apenas por el tono ambiente. La alfa no cambia.
  const RIM_VERT = `in vec2 aPosition;
out vec2 vTextureCoord;
uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
vec4 filterVertexPosition(void){
    vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
    position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0*uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
    return vec4(position, 0.0, 1.0);
}
vec2 filterTextureCoord(void){ return aPosition * (uOutputFrame.zw * uInputSize.zw); }
void main(void){ gl_Position = filterVertexPosition(); vTextureCoord = filterTextureCoord(); }
`;
  // (uDir y uTopPx en píxeles REALES del lienzo, con uInputPixel: uInputSize también está en el vértice con otra
  // precisión y el programa no enlaza si el fragmento lo declara)
  const RIM_FRAG = `in vec2 vTextureCoord;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uInputPixel;
uniform vec4 uInputClamp;
uniform vec2 uDir;
uniform vec3 uRimCol;
uniform float uRimK;
uniform vec3 uTopCol;
uniform float uTopK;
uniform float uTopPx;
uniform float uFall;
uniform vec3 uAmb;
float aAt(vec2 o){ return texture(uTexture, clamp(vTextureCoord + o * uInputPixel.zw, uInputClamp.xy, uInputClamp.zw)).a; }
void main(void){
    vec4 c = texture(uTexture, vTextureCoord);
    if (c.a < 0.004){ finalColor = c; return; }
    float e1 = clamp(c.a - (0.65 * aAt(uDir) + 0.35 * aAt(uDir * 2.0)), 0.0, 1.0);
    float e2 = clamp(c.a - aAt(vec2(0.0, -uTopPx)), 0.0, 1.0);
    // lámpara alta: la luz cae con la distancia (cabeza y hombros más que las piernas); ny = 0 arriba, 1 en los pies
    float ny = clamp(vTextureCoord.y / max(uInputClamp.w, 0.0001), 0.0, 1.0);
    float fall = 1.0 - uFall * smoothstep(0.18, 0.85, ny);
    vec3 rgb = c.rgb * uAmb + (uRimCol * (uRimK * e1) + uTopCol * (uTopK * e2)) * fall;
    finalColor = vec4(min(rgb, vec3(c.a)), c.a);
}
`;
  // ¿compila este sombreador en ESTA gráfica? Se prueba una vez con WebGL directo (mismas cabeceras que pone PixiJS):
  // si un teléfono no lo acepta, la luz de escenario queda apagada en vez de dejar invisibles a los luchadores.
  function rimSupported(renderer){
    if (RIM_OK !== null) return RIM_OK;
    RIM_OK = false;
    try {
      const gl = renderer && renderer.type === 1 && renderer.gl;
      if (!gl || !PIXI.Filter || typeof PIXI.Filter.from !== "function" || !PIXI.GlProgram || typeof PIXI.GlProgram.from !== "function") return RIM_OK;
      const prog = PIXI.GlProgram.from({ vertex: RIM_VERT, fragment: RIM_FRAG, name: "pg-luz-escenario" });
      const mk = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return sh; };
      const a = mk(gl.VERTEX_SHADER, prog.vertex), b = mk(gl.FRAGMENT_SHADER, prog.fragment), pr = gl.createProgram();
      gl.attachShader(pr, a); gl.attachShader(pr, b); gl.linkProgram(pr);
      RIM_OK = !!(gl.getShaderParameter(a, gl.COMPILE_STATUS) && gl.getShaderParameter(b, gl.COMPILE_STATUS) && gl.getProgramParameter(pr, gl.LINK_STATUS));
      if (!RIM_OK) console.warn("Luz de escenario apagada: esta gráfica no acepta el sombreador (" + String(gl.getShaderInfoLog(b) || gl.getShaderInfoLog(a) || gl.getProgramInfoLog(pr) || "?").trim().slice(0, 160) + ")");
      gl.deleteProgram(pr); gl.deleteShader(a); gl.deleteShader(b);
    } catch (e){ RIM_OK = false; console.warn("Luz de escenario apagada: " + (e && e.message)); }
    return RIM_OK;
  }
  function rimFilter(){
    try {
      return PIXI.Filter.from({ gl: { vertex: RIM_VERT, fragment: RIM_FRAG, name: "pg-luz-escenario" }, resolution: "inherit", padding: 8,
        resources: { rimU: { uDir: { value: new Float32Array([0, -2]), type: "vec2<f32>" }, uRimCol: { value: new Float32Array([1, 1, 1]), type: "vec3<f32>" },
          uRimK: { value: 0, type: "f32" }, uTopCol: { value: new Float32Array([1, 1, 1]), type: "vec3<f32>" }, uTopK: { value: 0, type: "f32" },
          uTopPx: { value: 1.5, type: "f32" }, uFall: { value: 0, type: "f32" }, uAmb: { value: new Float32Array([1, 1, 1]), type: "vec3<f32>" } } } });
    } catch (e){ console.warn("Luz de escenario apagada: " + (e && e.message)); return null; }
  }
  // Modo Vestía: estados que su hoja no dibuja -> el más parecido de los suyos
  const VESTIA_ALT = { roll:"jump_mobility_vestia", backdash:"jump_mobility_vestia", hurt_body:"hurt_vestia", hurt_crouch:"hurt_vestia", ko_fall:"damage_fall_vestia", walk_back:"walk_vestia" };
  class PGRender {
    constructor(app, loadedChars, opts){
      opts = opts || {};
      this.app = app; this.chars = loadedChars; // [p0, p1] objetos de loadGridCharacter
      this.debug = false;
      // Normalización de escala: cada atlas tiene tamaño de celda distinto (120, 213, ...).
      // Escalamos cada luchador para que su ALTO en pantalla sea consistente (lectura justa).
      this._targetH = opts.targetFrameH || 180;
      this.rscale = this.chars.map(ch=>this._scaleOf(ch));
      // EQUIPOS: [[{id,name,ch}×3],[…]] (marcadores del HUD); null = pelea por rondas
      this.team = opts.teams || null;
      // escenario (engine/pg_stage.js, datos de data/stages.json): arte + luces + lluvia + relámpagos + piso mojado
      this.stage = new PGStage(opts.stageDef || null, opts.stageTex || null);
      // Opciones › Pantalla › "Sacudida y destellos": 1 normal · 0.45 suave · 0 apagado (solo dibujo; la simulación no cambia)
      this.fxK = (opts.fxK != null) ? opts.fxK : 1; this.stage.flashK = this.fxK;
      // Opciones › Pantalla › "Resplandores": 1 normales · 0.6 bajos (de fábrica) · 0.3 mínimos. Solo dibujo:
      // auras, estelas, halos de proyectil, destello blanco, pilares/plumas de Oculto y manchas de luz de impacto.
      this.glowK = (opts.glowK != null) ? Math.max(0, Math.min(1, +opts.glowK || 0)) : 1;
      // Opciones › Partida › "Velocidad del combate": el reloj del DIBUJO (partículas, resorte de cámara, efectos de pantalla)
      // corre al ritmo de la simulación (0.8 a 80 %). Así las chispas y la cámara van tan pausadas como los golpes. 1 = como antes.
      this.timeK = (opts.timeK != null && +opts.timeK > 0) ? Math.max(0.5, Math.min(1, +opts.timeK)) : 1;
      // Opciones › Pantalla › "Calidad gráfica" (engine/pg_quality.js; data/config.json render.quality): opts.gfx =
      // { cfg, rim, sil } lo arma pg_game.js. Sin opts.gfx (pruebas, combate.html) todo queda como antes de 2026-12-22.
      this.gfx = opts.gfx || null; this._rimOn = false; this._rimF = null;
      this._qC = (this.gfx && global.PGQuality) ? PGQuality.conf(this.gfx.cfg) : null;
      this._rimQ = (this._qC) ? [PGQuality.rimOut(), PGQuality.rimOut()] : null; this._litW = [];
      this.fxLib = opts.fx || null;          // PGLoader.loadFxLibrary(): anims de sprite (null => solo procedural)
      this.root = new PIXI.Container();
      this.world = new PIXI.Container();
      // reflejo de los luchadores en el piso mojado (solo si el escenario lo declara)
      this.reflLayer = new PIXI.Container();
      this.refl = [ new PIXI.Sprite(), new PIXI.Sprite() ];
      for (const r of this.refl){ r.visible=false; this.reflLayer.addChild(r); }
      this.fxLayer = new PIXI.Container();
      this.fxBack = new PIXI.Container();    // FX detrás de los luchadores (auras de suelo, ondas, pilares de luz)
      this.auraLayer = new PIXI.Container();
      // SOMBRAS DEL PISO, DEBAJO del reflejo del piso mojado: oscurecen el piso y el reflejo queda encima, como en la calle
      // mojada (encima, la mancha apagaba el reflejo de los pies). Aquí van la mancha suave de contacto (en _pool) y la
      // SOMBRA DE SILUETA (Calidad Alta/Media): el cuadro vivo del luchador en negro, aplastado y volteado hacia el frente
      // (las lámparas del fondo están detrás), inclinado lejos de la luz.
      this.floorLayer = new PIXI.Container();
      this.silSh = [ new PIXI.Sprite(), new PIXI.Sprite() ];
      for (const sh of this.silSh){ sh.visible = false; sh.tint = 0x000000; this.floorLayer.addChild(sh); }
      this.fxQuality = opts.fxQuality || (this.fxLib ? "full" : "simple");
      this.fxPart = global.PGFx ? new PGFx.Particles(this.fxQuality) : null;
      if (this.fxPart) this.fxPart.bloodPref = opts.blood || "full";   // Opciones › Sangre: full | low | off
      if (this.fxPart) this.fxPart.glowK = this.glowK;
      this.fxDir = this.fxPart ? new PGFx.Director(this.fxPart) : null;
      if(this.fxDir) this.fxDir.shotTint = p => { const A=this._shotAnim(p); return A && A.glow!=null ? A.glow : null; };   // la estela, del color de cada proyectil
      this.fxCam = global.PGFx ? new PGFx.Camera() : null;
      this._lastNow = performance.now();
      this.trailLayer = new PIXI.Container(); // Estelas / sombras de velocidad estilo KOF (especiales, secuencias, súpers, ocultos)
      this.trails = [[], []];
      this._hist = [[], []];
      for (let i = 0; i < 2; i++){
        for (let k = 0; k < 5; k++){
          const ts = new PIXI.Sprite(); ts.visible = false; ts.anchor.set(0.5, 1.0);
          this.trails[i].push(ts); this.trailLayer.addChild(ts);
        }
      }
      this.dbg = new PIXI.Graphics();
      this.sprites = [ new PIXI.Sprite(), new PIXI.Sprite() ];
      for (const s of this.sprites){ s.anchor.set(0.5,1.0); }
      // ORDEN DE DIBUJO (legibilidad, KOF): el que ataca va DELANTE. Estado de VISTA, no de simulación: J2 delante al empezar
      this._front = 1; this._wasAtk = [false, false];
      this.world.addChild(this.stage.back, this.floorLayer, this.reflLayer, this.auraLayer);
      if (this.fxPart && this.fxPart.layers.decal) this.world.addChild(this.fxPart.layers.decal);   // manchas de sangre sobre el piso, detrás de los luchadores
      if (this.fxPart) this.world.addChild(this.fxPart.layers.back, this.fxPart.layers.backAdd);
      this.world.addChild(this.fxBack, this.trailLayer, this.sprites[0], this.sprites[1], this.fxLayer);
      if (this.fxPart) this.world.addChild(this.fxPart.layers.front, this.fxPart.layers.frontAdd);
      this.countLayer = new PIXI.Container(); this._cntSeen = new WeakSet(); this._cnt = [];   // conteo de golpes en el punto de impacto
      this.world.addChild(this.stage.front, this.countLayer, this.dbg);
      // luces/oscurecimiento/flash/efectos de pantalla (espacio de pantalla): bajo el HUD
      this.overlay = new PIXI.Container();
      this.ovDim = new PIXI.Sprite(PIXI.Texture.WHITE); this.ovDim.tint = 0x000000;
      this.ovFlash = new PIXI.Sprite(PIXI.Texture.WHITE);
      this.ovDim.visible = this.ovFlash.visible = false; this.overlay.addChild(this.ovDim, this.ovFlash);
      this.fxScreen = global.PGFx ? new PGFx.Screen(this.overlay, this.fxQuality) : null;
      if (this.fxScreen) this.fxScreen.glowK = this.glowK;
      this.hud = new PIXI.Container();
      this.names = opts.names || ["P1","P2"]; this.cpu = !!opts.cpu;
      // letreros de resultado: en un espejo (mismo luchador) "Gana Tobi" no dice quién ganó -> se marca el lado
      this._bannerNames();
      this.touchHud = !!opts.touch;   // controles táctiles visibles: barras de poder ARRIBA (fuera de la zona de pulgares) y texto mayor
      this._buildHud();
      // ENCUENTRO (ronda 1): ficha de cada luchador [{name, alias, style, line}] que manda el orquestador. Solo dibujo.
      this.encData = opts.encounter || null; this._encDx = [0, 0]; this._buildEncounter();
      // BURLAS / ALARDEO DE ACTIVACIÓN (especiales, súpers y ocultos MAX): 2-5 cuadros existentes (data/activation_taunts.json)
      this.taunts = opts.activationTaunts || null;
      this.root.addChild(this.world, this.overlay, this.hud, this.encBox);
      app.stage.addChild(this.root);
      this._onResize=()=>this._layout(); this._layout(); window.addEventListener("resize",this._onResize);
      this._fpsT=performance.now(); this._fps=60; this._frames=0;
      if (this.gfx && this.gfx.rim) this.setRim(true);
    }
    _lastUp(T){ for(let k=T.cur+1;k<T.status.length;k++) if(T.status[k]!=="out") return false; return true; }
    _scaleOf(ch){
      if (ch.def && ch.def.renderScale) return ch.def.renderScale;      // override manual de arte
      const fh = (ch.frameSize && ch.frameSize.h) || (ch.def && ch.def.frameSize && ch.def.frameSize.h) || 120;
      return this._targetH / fh;
    }
    // letreros de resultado: en un espejo (mismo luchador) "Gana Tobi" no dice quién ganó -> se marca el lado
    _bannerNames(){ const n=this.names; this.bannerNames = n[0]===n[1] ? [n[0]+" (J1)", n[1]+(this.cpu?" (CPU)":" (J2)")] : [n[0], n[1]]; }
    // EQUIPOS: entra otro integrante en el lado i (lo llama el orquestador al cambiar teams[i].cur). Solo dibujo.
    setFighter(i, ch, name){
      this.chars[i]=ch; this.rscale[i]=this._scaleOf(ch); this.names[i]=name; this._bannerNames(); this._bk=-1;
      const T=this.txt; if(i===0) T.n0.text=name; else T.n1.text=name+(this.cpu?"  ·  CPU":"");
      this._setPortrait(i, ch.portrait);
    }
    _setPortrait(i, tex){
      const L=this.L, {W}=A(); let sp=this.hudPor[i];
      if(!tex){ if(sp) sp.visible=false; return; }
      if(!sp){ sp=new PIXI.Sprite(tex); this.hud.addChildAt(sp, this.hud.getChildIndex(this.hudStatic)+1); this.hudPor[i]=sp; }
      sp.texture=tex; sp.visible=true; sp.scale.set(1); sp.width=L.pw; sp.height=L.pw; sp.x = i===0 ? 16 : W-16; sp.y=12;
      if(i===1) sp.scale.x=-Math.abs(sp.scale.x);
    }
    destroy(){
      // sin try/catch mudo (§9): se quita el listener (antes quedaba vivo y llamaba _layout sobre objetos destruidos)
      window.removeEventListener("resize",this._onResize);
      if (this.fxScreen) this.fxScreen.destroy(this.world);
      if (this.fxPart) this.fxPart.destroy();
      if(this.root.parent) this.root.parent.removeChild(this.root);
      for (let i = 0; i < 2; i++) this.sprites[i].filters = null;
      if (this._rimF) for (const F of this._rimF) if (F && F.destroy) F.destroy();
      this._rimF = null; this._rimOn = false;
      this.root.destroy({children:true});   // texturas de atlas NO se destruyen (las comparte la caché de precarga)
    }
    // LUZ DE ESCENARIO (Calidad gráfica Alta). La red de seguridad de pg_game.js la apaga si el teléfono no aguanta.
    // Devuelve si quedó encendida (no se enciende sin opts.gfx, sin WebGL o si la gráfica no compila el sombreador).
    setRim(on){
      on = !!on && !!this._qC;
      if (on && !this._rimF){ const ok = rimSupported(this.app && this.app.renderer); this._rimF = ok ? [rimFilter(), rimFilter()] : [null, null]; }
      if (on && !(this._rimF[0] && this._rimF[1])) on = false;
      this._rimOn = on;
      for (let i = 0; i < 2; i++) this.sprites[i].filters = on ? [this._rimF[i]] : null;
      return on;
    }
    // por cuadro: dirección/color de la luz de cada luchador (también orienta la sombra de silueta) y uniformes del filtro
    _gfxUpdate(match){
      const C = this._qC; if (!C || !(this._rimOn || this.gfx.sil)) return;
      const st = this.stage, LI = st.lightInfo || [], b = st.back, Wl = this._litW;
      // lámparas en coordenadas del mundo (el fondo puede ir ampliado alrededor del suelo: zoomBack)
      for (let k = 0; k < LI.length; k++){ const l = LI[k], o = Wl[k] || (Wl[k] = { x: 0, y: 0, r: 0, a: 0, tint: 0 });
        o.x = (l.x - b.pivot.x) * b.scale.x + b.position.x; o.y = (l.y - b.pivot.y) * b.scale.y + b.position.y; o.r = l.r * b.scale.x; o.a = l.a; o.tint = l.tint; }
      Wl.length = LI.length;
      const rr = (this.app && this.app.renderer && this.app.renderer.resolution) || 1;
      const ws = Math.abs(this.world.scale.x) || 1, px = C.rim.px * ws * rr, chest = this._targetH * 0.55;
      for (let i = 0; i < 2; i++){
        const f = match.fighters[i], q = PGQuality.rimFor(C, Wl, st.ambient, f.x + (this._encDx[i] || 0), f.y - chest, this._rimQ[i]);
        const F = this._rimOn && this._rimF[i]; if (!F) continue;
        const u = F.resources.rimU.uniforms;
        u.uDir[0] = q.dx * px; u.uDir[1] = q.dy * px; u.uRimK = q.k; u.uTopK = q.topK; u.uTopPx = C.rim.topPx * ws * rr;
        u.uRimCol[0] = q.col[0]; u.uRimCol[1] = q.col[1]; u.uRimCol[2] = q.col[2];
        u.uTopCol[0] = q.top[0]; u.uTopCol[1] = q.top[1]; u.uTopCol[2] = q.top[2];
        u.uAmb[0] = q.amb[0]; u.uAmb[1] = q.amb[1]; u.uAmb[2] = q.amb[2];
        u.uFall = C.rim.fall * Math.max(0, -q.dy);   // solo si la luz viene de arriba
        F.padding = Math.ceil((2 * px) / rr + 3);   // (padding en px CSS)
      }
    }
    // ZONA LIBRE de controles táctiles (px CSS a los lados): la arena se escala y centra ENTRE el joystick y los botones,
    // así ningún control tapa a los luchadores. 0,0 = pantalla completa. Solo dibujo: la simulación no cambia.
    setSafe(l, r){ l=Math.max(0,l|0); r=Math.max(0,r|0); const k=this.app.renderer.width/Math.max(1,window.innerWidth);
      this.safe={l:l*k, r:r*k}; this._layout(); }
    _layout(){
      const {W,H}=A(); const vw=this.app.renderer.width, vh=this.app.renderer.height, sf=this.safe||{l:0,r:0};
      const aw=Math.max(W*0.25, vw-sf.l-sf.r);
      const s=Math.min(aw/W, vh/H); this._scale=s; this._cx=sf.l+aw/2;
      const clear=(sf.l>0||sf.r>0) && H*s<vh-2;
      // despejada: la arena se apoya ABAJO (sin franja de piso vacío) y el HUD queda arriba de la pantalla
      this._cy = clear ? vh-H*s/2 : vh/2;
      const hx=this._cx-W*s/2, hy=this._cy-H*s/2;
      this.world.scale.set(s); this.world.pivot.set(W/2,H/2); this.world.position.set(this._cx,this._cy); this.world.rotation=0;
      this.hud.scale.set(s); this.hud.x=hx; this.hud.y=clear?0:hy;
      this._mob = this._mobileFrame(vw, vh, sf);
      if(this._mob){ const M=this._mob; this.hud.scale.set(M.hs); this.hud.x=(vw-W*M.hs)/2; this.hud.y=M.hudY; }
      // fondo: si la pantalla muestra más que el arte (arena angosta entre controles), se amplía alrededor del suelo
      // (la línea del piso no se mueve). Margen = lo que puede desplazarse la cámara al acercarse.
      const st=this.stage, ab=st&&st.artBounds?st.artBounds():null;
      if(ab && st.zoomBack){ const {GROUND}=A(), cam=(this.cfgCam||1.18), pan=W/2-W/(2*cam);
        const halfView=Math.max(this._cx, vw-this._cx)/s + pan, room=Math.min(W/2-ab.minX, ab.maxX-W/2);
        const topView=(this._cy-H*s/2)/s + GROUND, roomUp=GROUND - 0;
        st.zoomBack(Math.max(1, halfView/Math.max(1,room), topView/Math.max(1,roomUp)), W/2, GROUND); }
    }
    // ENCUADRE DE TELÉFONO (2026-12-14, solo dibujo): con los controles táctiles en pantalla, la arena ya no se encoge
    // para caber ENTRE ellos (en un teléfono acostado quedaba de ~535 px de ancho y los luchadores salían diminutos).
    // La cámara usa toda la pantalla y se acerca lo que permita la distancia entre los dos luchadores, centrándolos en la
    // zona libre: acostado = entre el joystick y los botones; parado = arriba, con los controles abajo sobre el piso.
    // config.render.mobile: margin (px de arena a cada lado de los luchadores), jump (alto de arena que se reserva arriba
    // del piso para los saltos), maxFighterFrac (alto máximo de un luchador / alto libre), ease.
    _mobileFrame(vw, vh, sf){
      const pad=document.getElementById("pad"), C=(this._cfgMobile||{});
      if(!this.touchHud || C.enabled===false || !pad || pad.classList.contains("hidden")) return null;
      const {W,H}=A(), k=vw/Math.max(1,window.innerWidth), portrait=vh>vw*1.05;
      if(!portrait){
        const hs=Math.min(vw/W, vh/H)*0.92;
        return { portrait:false, hs, hudY:0, freeL:sf.l, freeR:vw-sf.r, groundY:vh*0.965, topY:0 };
      }
      // parado: el piso va justo arriba del control más alto (joystick o botones)
      let top=vh;
      for(const q of [".pg-btns", ".pg-stick-base"]){ const e=pad.querySelector(q); if(e){ const r=e.getBoundingClientRect(); if(r.height>0) top=Math.min(top, r.top*k); } }
      const hs=vw/W, hudY=Math.round(vh*0.035);
      const groundY=Math.max(vh*0.42, Math.min(vh*0.78, top - 8*k));
      return { portrait:true, hs, hudY, freeL:0, freeR:vw, groundY, topY:hudY + 70*hs };
    }
    _mobileCamera(match, cam, cEff, dt){
      const M=this._mob, {W,H,GROUND}=A(), C=this._cfgMobile||{}, f0=match.fighters[0], f1=match.fighters[1];
      const margin=C.margin||110, jump=C.jump||400, maxFrac=C.maxFighterFrac||0.62, e=Math.min(1,(C.ease||0.12)*dt);
      const x0=f0.x+(this._encDx[0]||0), x1=f1.x+(this._encDx[1]||0), span=Math.abs(x1-x0), mid=(x0+x1)/2;
      const freeW=Math.max(60, M.freeR-M.freeL), availH=Math.max(60, M.groundY-(M.portrait?M.topY:0));
      const fh=C.fighterH||180;   // alto de un luchador en px de arena (el elenco se normaliza a ~150-180)
      let zt=Math.min(freeW/(span+2*margin), availH/jump, availH*maxFrac/Math.max(80,fh));
      if(this._mz==null || match.frame<2){ this._mz=zt; this._mmid=mid; }
      this._mz += (zt-this._mz)*e; this._mmid += (mid-this._mmid)*e;
      const src=cEff||cam, fz=(cam.f&&cam.f.zoom)||1, r=Math.max(1,(src.zoom||1)/fz), kk=Math.min(1,(r-1)/0.45);
      const sc=Math.min(this._mz*r, availH*0.92/Math.max(80,fh));
      const wx=this._mmid+(src.x-this._mmid)*kk, wy=GROUND+((src.y||GROUND)-GROUND)*kk;
      const sx=(M.freeL+M.freeR)/2, sy=M.groundY+(((M.portrait?M.topY:0)+M.groundY)/2-M.groundY)*kk;
      let ox=0, oy=0;
      if(cEff){ ox=(cEff.ox||0)*sc; oy=(cEff.oy||0)*sc; }
      else { const sh=(match.shake||0)*this.fxK, fr=(match.frame||0)+(match.hitstop||0)*7, jx=Math.sin(fr*12.9898)*43758.5453, jy=Math.sin(fr*78.233)*43758.5453;
        ox=((jx-Math.floor(jx))-.5)*sh*sc; oy=((jy-Math.floor(jy))-.5)*sh*sc; }
      this.world.pivot.set(wx, wy); this.world.position.set(sx+ox, sy+oy); this.world.scale.set(sc); this.world.rotation=(cEff&&cEff.rot)||0;
      // el fondo cubre lo que se vea (se amplía alrededor del suelo; la línea del piso no se mueve)
      const st=this.stage, ab=st&&st.artBounds?st.artBounds():null;
      if(ab && st.zoomBack){ const vw=this.app.renderer.width, vh=this.app.renderer.height;
        const L=wx-sx/sc, R=wx+(vw-sx)/sc, T=wy-sy/sc, B=wy+(vh-sy)/sc;
        const need=Math.max(1, (W/2-L)/Math.max(1,W/2-ab.minX), (R-W/2)/Math.max(1,ab.maxX-W/2), (GROUND-T)/Math.max(1,GROUND), (B-GROUND)/Math.max(1,(ab.maxY||H)-GROUND));
        const zb=Math.ceil(need*50)/50; if(zb!==this._mzb){ this._mzb=zb; st.zoomBack(zb, W/2, GROUND); } }
    }
    _spriteFor(i, f){
      const ch=this.chars[i]; let clip=ch.clips[f.clip]?f.clip:"idle";
      if(f.transformed){   // Modo Vestía persistente: moveset morado; guardia de pie y mareo con su propio dibujo (la simulación usa los clips de respaldo)
        const st=f.state, own=(st==="BLOCK"||st==="BLOCKSTUN")&&!f.crouch ? "guard_stand_vestia" : st==="DIZZY" ? "dizzy_vestia" : null;
        if(own && ch.clips[own]) clip=own; else if(ch.clips[clip+"_vestia"]) clip=clip+"_vestia";
        else { const alt=VESTIA_ALT[clip]; if(alt && ch.clips[alt]) clip=alt; } }   // nunca su dibujo normal mientras está transformada
      // 2026-12-13: ENTRADA del primer round con su propio arte (clip "intro", si el personaje lo trae). Solo dibujo.
      let t=f.clipTime; const M=this._m;
      const enc = (M && global.PGCinematics && PGCinematics.encounterInfo) ? PGCinematics.encounterInfo(M) : null;
      this._encDx[i]=0;
      if(enc){
        // ENCUENTRO: entran caminando (con su clip de caminar real) y, cuando la cámara los presenta, hacen su pose de
        // entrada (intro) o su burla si la traen; si no, su guardia. Nada de arte nuevo. La x de la simulación no cambia.
        if(enc.walk>0 && ch.clips.walk && ch.def.clips.walk){ clip="walk"; t=enc.e;
          this._encDx[i] = -(f.facing>=0?1:-1) * ((M.cfg.encounter.walkDist)||0) * enc.walk; }
        else if(enc.focus===i){ const P=["intro","taunt","extra_taunt"].find(k=>ch.clips[k] && ch.def.clips[k]); if(P){ clip=P; t=enc.local; } }
      } else if(M && M.phase==="intro" && M.round===1 && !M.encounter && f.state==="IDLE" && ch.clips.intro && ch.def.clips.intro){
        clip="intro"; t=((M.cfg&&M.cfg.timing&&M.cfg.timing.roundIntro)||75)-M.phaseT; }
      const def=ch.def.clips[clip]||ch.def.clips.idle;
      let idx=PGSim.clipFrameIndex(def, t);
      // RETROCEDER sin arte propio (walk_back): los mismos pasos, al revés (antes caminaba "hacia delante" resbalando para atrás)
      if(!enc && f.state==="WALK_B" && (clip==="walk"||clip==="walk_vestia")) idx=def.frames.length-1-idx;
      if(!enc){
        const act = PGRender.resolveActivationPose(ch.def, f, M, this.taunts);
        if(act && ch.clips[act.clip] && ch.clips[act.clip][act.frameIdx]){
          clip = act.clip; idx = act.frameIdx;
        }
      }
      const tex=(ch.clips[clip]||ch.clips.idle)[idx];
      const spr=this.sprites[i];
      if(tex){ spr.texture=tex; const an=tex.pgAnchor||ch.anchor; if(an) spr.anchor.set(an.x,an.y); } // pie en el suelo (baseline)
      spr.x=f.x+this._encDx[i]; spr.y=f.y;
      // AGARRE CON GUION (13.ª): el cuerpo gira sobre f.piv (0 = sus pies · 1 = el centro de su dibujo · 70 = x, y−70 es el centro del cuerpo).
      // clip.centro = [x, y] del centro del dibujo respecto a los pies · clip.giro = cuánto hay que girarlo para que quede "de pie" (uno acostado: 90)
      const gir=this._gir||(this._gir=[0,0]); gir[i]=0;
      if((f.state==="THROW"||f.state==="THROWN"||(f.state==="SPECIAL" && f.rot)) && (f.piv||f.rot||def.giro)){
        const lado=f.facing>=0?1:-1, z=f.transformed?1.15:1, c=def.centro||CENTRO, propio=f.piv||def.giro, a=propio?c[0]*z*lado:0, p=propio?c[1]*z:0;
        const cx=f.piv>1?f.x:f.x+a, th=(f.rot+(def.giro||0)*lado)*Math.PI/180, C=Math.cos(th), Z=Math.sin(th); let cy=f.piv>1?f.y-f.piv:f.y-p;
        if(def.medio) cy=Math.min(cy, A().GROUND-(Math.abs(C)*def.medio[1]+Math.abs(Z)*def.medio[0])*z*0.85);   // un cuerpo encogido no se hunde en el piso (clip.medio = media anchura y media altura)
        gir[i]=th; spr.x=cx-(a*C+p*Z)+this._encDx[i]; spr.y=cy-(a*Z-p*C); }
      // VIBRACIÓN DEL GOLPEADO durante la pausa de impacto (hitstop): el que recibe tiembla en su sitio, el que pega queda
      // congelado en la pose de impacto. Solo dibujo (la x de la simulación no cambia) y determinista (paridad del hitstop).
      const HS=this._hs, HK=this._hitShake;
      if(HS>0 && HK){ const st=f.state;
        const amp = (st==="HITSTUN"||st==="LAUNCHED"||st==="KO"||st==="GUARD_CRUSH") ? (HK.px||0) : st==="BLOCKSTUN" ? (HK.blockPx||0) : 0;
        if(amp) spr.x += ((HS&1)?amp:-amp)*this.fxK*Math.min(1, HS/(HK.fade||4)); }
      const rs=(this.rscale[i]||1)*(f.transformed?1.15:1);   // Modo Vestía: ~1.15x más imponente (la hurtbox también crece en pg_sim)
      spr.scale.x=(f.facing>=0?rs:-rs); spr.scale.y=rs;
      // tinte: MAX dorado · golpe = parpadeo rojo · guardia rota = parpadeo blanco-azulado (se distingue del golpe)
      spr.tint = f.maxMode ? 0xffe0a0 : (f.state==="HITSTUN" && (f.stateFrame%4<2)) ? 0xff8888 : (f.state==="GUARD_CRUSH" && (f.stateFrame%6<3)) ? 0xa8d8ff : 0xffffff;
    }
    render(match){
      const {W,H,GROUND}=A();
      const vw=this.app.renderer.width, vh=this.app.renderer.height;
      const nowMs=performance.now(), dt=Math.max(0.5, Math.min(2.0, (nowMs - (this._lastNow||nowMs)) / 16.6667)) * (this.timeK||1);
      this._lastNow = nowMs;
      // DIRECTOR DE PARTÍCULAS + CÁMARA DINÁMICA (solo presentación; nunca altera MatchState)
      const cam=match.camera||{x:W/2,y:H/2,zoom:1,dim:0,flash:0};
      const fxDefs = this._fxDefs || (this._fxDefs = [null, null]);
      fxDefs[0] = this.chars[0] && this.chars[0].def;
      fxDefs[1] = this.chars[1] && this.chars[1].def;
      const fxEv = this.fxDir ? this.fxDir.observe(match, dt, fxDefs) : null;
      const cEff = this.fxCam ? this.fxCam.update(match, cam, dt, this.fxK, fxEv) : null;
      const cx=(this._cx!=null?this._cx:vw/2), cy=(this._cy!=null?this._cy:vh/2);
      const RC=match.cfg&&match.cfg.render; if(RC && RC.mobile!==this._cfgMobile){ this._cfgMobile=RC.mobile; this._layout(); }
      if(this._mob) this._mobileCamera(match, cam, cEff, dt);
      else if(cEff){
        const eff=this._scale*(cEff.zoom||1);
        this.world.pivot.set(cEff.x, cEff.y);
        this.world.position.set(cx + (cEff.ox||0)*this._scale, cy + (cEff.oy||0)*this._scale);
        this.world.scale.set(eff);
        this.world.rotation = cEff.rot || 0;
      } else {
        const eff=this._scale*(cam.zoom||1), sh=(match.shake||0)*this.fxK;
        const fr=(match.frame||0)+(match.hitstop||0)*7;
        const jx=Math.sin(fr*12.9898)*43758.5453, jy=Math.sin(fr*78.233)*43758.5453;
        this.world.pivot.set(cam.x, cam.y);
        this.world.position.set(cx + ((jx-Math.floor(jx))-.5)*sh*this._scale, cy + ((jy-Math.floor(jy))-.5)*sh*this._scale);
        this.world.scale.set(eff);
        this.world.rotation = 0;
      }
      this._hs = match.hitstop||0; this._hitShake = (match.cfg && match.cfg.render && match.cfg.render.hitShake) || null;
      this._m=match; for(let i=0;i<2;i++) this._spriteFor(i, match.fighters[i]);
      this._gfxUpdate(match);
      this._encounter(match);
      // el último que EMPEZÓ un ataque (normal, aéreo, especial, súper, agarre, MAX) queda delante hasta que el otro empiece
      // uno: así el golpe nunca queda tapado por el cuerpo del que lo recibe (antes J2 iba siempre encima de J1)
      for(let i=0;i<2;i++){ const st=match.fighters[i].state, a=ATTACKING[st]===1;
        if(a && !this._wasAtk[i]) this._front=i; this._wasAtk[i]=a; }
      for(let i=0;i<2;i++){ const T=match.fighters[i]._throw; if(T && T.g) this._front = match.fighters[1-i].frente ? 1-i : i; }   // en un agarre lo dice su guion
      if((this.world.getChildIndex(this.sprites[1])>this.world.getChildIndex(this.sprites[0])) !== (this._front===1))
        this.world.swapChildren(this.sprites[0], this.sprites[1]);
      // MAREADO: vaivén lento desde los pies (el ancla está en el piso) — legible aunque el personaje no tenga clip de mareo
      const tk=match.tick||0;
      for(let i=0;i<2;i++){ const f=match.fighters[i]; this.sprites[i].rotation = f.state==="DIZZY" ? Math.sin(tk*0.11+i*1.7)*0.05 : this._gir[i]; }
      this.stage.update(match.tick||0, cEff || cam);     // parallax suave con la cámara dinámica
      // Partículas físicas: cámara lenta dramática durante el hitstop para acentuar el peso del golpe
      if(this.fxPart){
        const pDt = (match.hitstop||0) > 0 ? dt * 0.22 : (match.superFreeze||0) > 0 ? dt * 0.55 : dt;
        this.fxPart.update(pDt);
      }
      this._hitCounts(match, dt);
      // reflejo en el piso mojado: el mismo cuadro del luchador, volteado bajo sus pies y más tenue cuanto más alto esté
      const wa=this.stage.wetAlpha;
      for(let i=0;i<2;i++){ const r=this.refl[i];
        if(!wa){ r.visible=false; continue; }
        const sp=this.sprites[i], f=match.fighters[i], lift=Math.max(0,GROUND-f.y), k=Math.max(0,1-lift/170);
        r.visible = k>0.02; if(!r.visible) continue;
        r.texture=sp.texture; r.anchor.set(sp.anchor.x, sp.anchor.y); r.x=sp.x; r.y=GROUND+(this._gir[i] ? GROUND-sp.y : lift);
        r.scale.x=sp.scale.x; r.scale.y=-sp.scale.y*0.92; r.rotation=-sp.rotation; r.tint=sp.tint; r.alpha=wa*k; }
      // --- POOL de Graphics y silueta de aura (sin crear basura por frame; DoD §8). Init perezoso. ---
      if(!this._pool){
        const mk=(rx,ry,col,L)=>{ const g=new PIXI.Graphics(); g.ellipse(0,0,rx,ry).fill({color:col}); (L||this.auraLayer).addChild(g); return g; };
        // Aura de silueta (6 sprites aditivos por luchador): copia el cuadro vivo del peleador para ceñirse a su cuerpo sin dibujar bola/óvalo
        const mkAura=()=>{ const arr=[]; for(let k=0;k<6;k++){ const s=new PIXI.Sprite(); s.visible=false; s.blendMode="add"; this.auraLayer.addChild(s); arr.push(s); } return arr; };
        // sombra de contacto: mancha SUAVE (textura degradada) si hay canvas 2D; si no, la elipse de siempre. En la capa
        // del piso (bajo el reflejo mojado)
        const BT = blobTexture(), mkSh = () => { if (!BT) return mk(34,10.2,0x000000,this.floorLayer);
          const s = new PIXI.Sprite(BT); s.anchor.set(0.5); s._blob = true; this.floorLayer.addChild(s); return s; };
        this._pool={ shadow:[mkSh(),mkSh()], aura:[mkAura(),mkAura()], fx:[], proj:[] };
        // estrellas del mareo: 3 por luchador, dibujadas una vez; por frame solo se mueven
        const star=()=>{ const g=new PIXI.Graphics(); g.star(0,0,5,6.5,2.8).fill({color:0xffe27a}).stroke({color:0x2a1d05,width:1.2}); g.visible=false; this.fxLayer.addChild(g); return g; };
        this._pool.stars=[[star(),star(),star()],[star(),star(),star()]];
      }
      const P=this._pool;
      // sombras al suelo: se encogen y aclaran con la altura del salto
      for(let i=0;i<2;i++){ const f=match.fighters[i]; const g=P.shadow[i];
        const airLift=Math.max(0,(GROUND-f.y));
        const sw=34-Math.min(16,airLift*0.03), sa=0.42-Math.min(0.3,airLift*0.0007);
        g.x=f.x+(this._encDx[i]||0); g.y=GROUND-4;
        const kx=Math.max(10,sw)/34, ky=Math.max(4,sw*0.3)/10.2;
        if(g._blob){ g.scale.set(kx*BLOB_SX, ky*BLOB_SY); g.alpha=Math.min(1, Math.max(0.08,sa)*BLOB_A); }
        else { g.scale.set(kx, ky); g.alpha=Math.max(0.08,sa); }
      }
      // sombra de silueta (Calidad Alta/Media): se desvanece al saltar; se inclina lejos de la luz calculada en _gfxUpdate
      { const on = !!(this.gfx && this.gfx.sil && this._qC), S = on ? this._qC.sil : null;
        for(let i=0;i<2;i++){ const s=this.silSh[i], sp=this.sprites[i], f=match.fighters[i];
          const lift=Math.max(0,GROUND-f.y), k = (on && sp.texture && sp.texture!==PIXI.Texture.EMPTY) ? Math.max(0, 1-lift/S.fade)*Math.max(0, Math.cos(this._gir[i])) : 0;   // de cabeza o acostado en el aire no hay silueta que valga
          s.visible = k>0.02; if(!s.visible) continue;
          const dx = this._rimQ[i].dx;
          s.texture=sp.texture; s.anchor.set(sp.anchor.x, sp.anchor.y); s.x=sp.x; s.y=GROUND;
          s.scale.x=sp.scale.x; s.scale.y=-sp.scale.y*S.h; s.rotation=-sp.rotation;
          if(s.skew) s.skew.x = -Math.sign(dx) * Math.min(S.lean, Math.abs(dx) * S.lean);
          s.alpha=S.a*k; } }
      // estrellas girando sobre la cabeza del MAREADO (adelante opacas, atrás tenues: se lee la vuelta)
      { const top=(match.cfg&&match.cfg.hurtbox&&match.cfg.hurtbox.h)||140;
        for(let i=0;i<2;i++){ const f=match.fighters[i], on=f.state==="DIZZY", st=P.stars[i];
          for(let k=0;k<3;k++){ const g=st[k]; g.visible=on; if(!on) continue;
            const a=tk*0.13+k*2.0944; g.x=f.x+Math.cos(a)*24; g.y=f.y-top-12+Math.sin(a)*6; g.alpha=Math.sin(a)>0?1:0.5; g.rotation=a*0.5; } } }
      // aura de MAX / Oculto / Súper / Secuencial: contorno luminoso ceñido a la silueta real del peleador (sin esfera ni óvalo)
      for(let i=0;i<2;i++){
        const f=match.fighters[i], shells=P.aura[i], sp=this.sprites[i];
        const def=this.chars[i]&&this.chars[i].def, mv=def&&f.move&&def.moves[f.move];
        const isTr = !!(mv && mv.transformsInto);   // TRANSFORMACIÓN (Sofi, Modo Vestía): su violeta, no la luz del Arcano
        const isHid = !!(mv && mv.hidden) && !isTr, isSup = f.state==="SUPER", isSeq = !!(mv && mv.seqStage>=2);
        const auraOn = !!(f.maxMode || isHid || isSup || isSeq) && !!sp.texture && sp.texture !== PIXI.Texture.EMPTY;
        if(!auraOn){
          for(let k=0;k<shells.length;k++) shells[k].visible=false;
        } else {
          const pulse = 0.5 + 0.5*Math.sin(tk*0.24 + i*1.3);
          const colMain = isTr ? 0xb44dff : isHid ? 0xfff5c0 : isSup ? 0xff4060 : isSeq ? 0xffb830 : 0xffcf4d;
          const colEdge = isTr ? 0xff4fd8 : isHid ? 0xb8f4ff : isSup ? 0xffc048 : isSeq ? 0xffe484 : 0xfff2a8;
          const rimPx = (isHid ? 3.1 : isSup ? 2.7 : 2.2) + 0.55*pulse;
          const rise = 1.4 + 1.1*pulse;
          // MAX quieto (sin súper/oculto/secuencia) baja más: el contorno dorado doble leía como un segundo peleador
          const maxOnly = !(isHid || isSup || isSeq), gk = this.glowK * (maxOnly && this.glowK < 1 ? 0.75 : 1);
          const baseA = ((isHid ? 0.34 : isSup ? 0.28 : 0.23) + 0.08*pulse) * Math.max(0.35, this.fxK) * gk;
          const setSh = (sh, dx, dy, sc, col, al) => {
            sh.visible = true; sh.texture = sp.texture; sh.anchor.set(sp.anchor.x, sp.anchor.y);
            sh.x = sp.x + dx; sh.y = sp.y + dy; sh.scale.set(sp.scale.x * sc, sp.scale.y * sc);
            sh.rotation = sp.rotation; sh.tint = col; sh.alpha = al;
          };
          setSh(shells[0], -rimPx, -0.5, 1.0, colMain, baseA);
          setSh(shells[1],  rimPx, -0.5, 1.0, colMain, baseA);
          setSh(shells[2],  0, -rimPx - 0.6, 1.0, colEdge, baseA * 0.95);
          setSh(shells[3],  0,  rimPx * 0.45, 1.0, colMain, baseA * 0.72);
          setSh(shells[4],  0, -rise, 1.032, colEdge, baseA * 0.68);
          setSh(shells[5],  0, -rise * 0.5, 1.015, 0xffffff, baseA * 0.48);
        }
        // Estelas (Afterimages / Sombras de velocidad KOF — 5 ecos con aditivo en Súpers, Ocultos y Remates ×3)
        const raf = !!(mv && mv.rafaga && (f.state==="ATTACK" || f.state==="SPECIAL"));   // RÁFAGA: se ven los puños anteriores, sin tinte ni brillo
        const showTrail = !!(raf || isHid || isSup || isSeq || f.state==="SPECIAL" || f.state==="ROLL" || f.state==="DASH" || f.maxMode);
        const H = this._hist[i], T = this.trails[i];
        if ((match.hitstop||0) === 0 && (match.superFreeze||0) === 0 && sp.texture){
          H.unshift({ tex:sp.texture, r:sp.rotation, x:sp.x, y:sp.y, sx:sp.scale.x, sy:sp.scale.y, ax:sp.anchor.x, ay:sp.anchor.y });
          if (H.length > 11) H.length = 11;
        }
        const addTrail = isHid || isSup || (mv && mv.seqStage >= 3);
        // Con "Resplandores" reducidos un eco que cae encima del cuerpo (< 6 px del cuadro actual) no se dibuja:
        // no es estela de movimiento, solo un doble brillo sobre el peleador (pasaba con MAX estando quieto).
        const cur = H[0], minD = this.glowK < 1 ? 6 : -1;
        for (let k = 0; k < 5; k++){
          const tr = T[k], hIdx = (k + 1) * 2;
          if (!showTrail || !H[hIdx]){ tr.visible = false; continue; }
          const snap = H[hIdx];
          if (raf ? (k > 2 || snap.tex === sp.texture) : (minD > 0 && cur && Math.abs(snap.x - cur.x) + Math.abs(snap.y - cur.y) < minD)){ tr.visible = false; continue; }
          tr.visible = true; tr.texture = snap.tex;
          tr.anchor.set(snap.ax, snap.ay);
          tr.x = snap.x; tr.y = snap.y; tr.rotation = snap.r||0;
          tr.scale.set(snap.sx, snap.sy);
          tr.blendMode = addTrail ? "add" : "normal";
          tr.alpha = (0.46 - k * 0.08) * Math.max(0.35, this.fxK) * (0.5 + 0.5 * this.glowK);
          if (raf){ tr.blendMode = "normal"; tr.tint = 0xffffff; tr.alpha = 0.42 - k * 0.1; continue; }
          tr.tint = isTr ? (k % 2 === 0 ? 0xb44dff : 0xff4fd8) : isHid ? (k % 2 === 0 ? 0xfff4b8 : 0x88f0ff)
                  : isSup ? (k % 2 === 0 ? 0xff3855 : 0xffb840)
                  : isSeq ? (k % 2 === 0 ? 0xffc44d : 0xff2a3c)
                  : (f.maxMode ? 0xffe088 : 0x55ccff);
        }
      }
      // ---- FX: sprites de la librería (pool) o procedural (pool de Graphics) ----
      const fxs=match.fx||[]; let ns=0, nb=0, ng=0, ngb=0;
      for(let k=0;k<fxs.length;k++){ const fx=fxs[k];
        const A=this._fxAnim(fx);
        if(A){ const back=!!fx.back; const spr=this._poolSprite(back?'fxb':'fx', back?nb++:ns++, back?this.fxBack:this.fxLayer);
          this._placeFx(spr, A, fx, match); }
        else {
          const back=!!fx.back;
          const g=this._poolGraphics(back?'fxb':'fx', back?ngb++:ng++, back?this.fxBack:this.fxLayer);
          this._drawProcFx(g, fx, match);
          g.alpha = GLOW_PROC[fx.kind] ? this.glowK : 1;   // pilar/plumas de Oculto, destello Rekka, partículas, MAX
        }
      }
      this._hideFrom('fx', ns); this._hideFrom('fxb', nb); this._hideFrom('g_fx', ng); this._hideFrom('g_fxb', ngb);
      // ---- PROYECTILES (+ halo luminoso dinámico detrás de cada proyectil) ----
      const prs=match.projectiles||[]; let np=0, npg=0, npl=0;
      const pTex = global.PGFx ? PGFx.textures().glow : null;
      for(let k=0;k<prs.length;k++){ const p=prs[k];
        const A=this._shotAnim(p);
        if(pTex){
          const gl=this._poolSprite('projGlow', npl++, this.fxBack);
          gl.texture=pTex; gl.anchor.set(0.5); gl.blendMode="add";
          gl.x=p.x; gl.y=p.ground?(GROUND-18):p.y;
          const sz=Math.max(p.w||36, p.h||36)*2.4;
          gl.width=sz; gl.height=sz;
          gl.tint=(A && A.glow!=null) ? A.glow : p.kind==="heavy"?0xffa030:p.kind==="energy"?0x66ddff:0xffe49c;   // el color de su propio dibujo, si lo trae
          gl.alpha=0.52*this.glowK;
        }
        if(A){ const spr=this._poolSprite('proj', np++, this.fxLayer);
          const age=(p.life0||p.life)-p.life, n=A.tex.length, idx=Math.floor(age*A.fps/60)%n;
          const sc=A.scales[idx]*(p.h0?p.h0/A.h:1), an=A.anchors[idx];
          spr.texture=A.tex[idx]; spr.anchor.set(an[0],an[1]); spr.x=p.x; spr.y=p.ground?GROUND:p.y;   // ondas de suelo: pie en el piso
          spr.scale.set(p.vx<0?-sc:sc, sc); spr.alpha=1; spr.visible=true; }
        else { const g=this._poolGraphics('proj', npg++, this.fxLayer); g.clear(); g.visible=true;
          const col=p.kind==="heavy"?0xffa030:p.kind==="energy"?0x66ddff:0xffffff;
          g.ellipse(p.x,p.y,p.w*0.9,p.h*0.7).fill({color:col,alpha:0.85});
          g.ellipse(p.x-Math.sign(p.vx)*p.w*0.6,p.y,p.w*0.5,p.h*0.4).fill({color:0xffffff,alpha:0.5}); }
      }
      this._hideFrom('proj', np); this._hideFrom('g_proj', npg); this._hideFrom('projGlow', npl);
      // debug
      this.dbg.clear();
      if(this.debug){
        for(let i=0;i<2;i++){
          const f=match.fighters[i];
          const hb=PGSim.hurtboxOf(f);
          this.dbg.rect(hb.x,hb.y,hb.w,hb.h).stroke({color:0x33ff66,width:1.5,alpha:.9});
          const hit=PGSim.hitboxActive(f, this.chars[i].def);
          if(hit) this.dbg.rect(hit.x,hit.y,hit.w,hit.h).fill({color:0xff0000,alpha:.28}).stroke({color:0xff2222,width:2});
          this.dbg.circle(f.x,f.y,3).fill(0x00ffff);
        }
        for(const p of (match.projectiles||[])) this.dbg.rect(p.x-p.w/2,p.y-p.h/2,p.w,p.h).stroke({color:0xffee33,width:2});
      }
      // LUCES / cinemática / efectos especiales de pantalla (bajo el HUD)
      const dim=Math.max(cam.dim||0, this._roundFade(match)), fl=(cam.flash||0)*this.fxK*this.glowK, oD=this.ovDim, oF=this.ovFlash;
      oD.visible = dim>0; if(oD.visible){ oD.width=vw; oD.height=vh; oD.alpha=dim; }
      oF.visible = fl>0;  if(oF.visible){ oF.width=vw; oF.height=vh; oF.alpha=Math.min(1,fl); }
      if(this.fxScreen) this.fxScreen.update(match, this.world, vw, vh, dt, this.fxK, fxEv);
      this._updateHud(match);
    }
    // marcadores de equipo: se redibujan solo cuando cambia algún estado (clave numérica en base 3, sin basura por cuadro)
    _teamHud(match){
      let key=0, mul=1;
      for(let s=0;s<2;s++){ const st=match.teams[s].status; for(let k=0;k<st.length;k++){ key += mul*(st[k]==="active"?1:st[k]==="out"?2:0); mul*=3; } }
      if(key===this._teamKey) return; this._teamKey=key;
      for(let s=0;s<2;s++){ const st=match.teams[s].status, col=s===0?0xf0a83a:0x6fd3b8;
        for(let k=0;k<this.teamMk[s].length;k++){ const M=this.teamMk[s][k], g=M.g, a=st[k]==="active", o=st[k]==="out";
          M.sp.alpha = o ? 0.22 : a ? 1 : 0.7; g.clear();
          g.rect(M.x-1,M.y-1,M.S+2,M.S+2).stroke({color: a?col:0x425469, width: a?2:1});
          if(o){ g.moveTo(M.x+2,M.y+2).lineTo(M.x+M.S-2,M.y+M.S-2).moveTo(M.x+M.S-2,M.y+2).lineTo(M.x+2,M.y+M.S-2).stroke({color:0xe04a3c,width:2}); } } }
    }
    // fundido entre rondas (0..1): a negro al final de la secuencia de K.O. y de regreso al empezar la ronda siguiente.
    // Solo lee el estado. No hay fundido al terminar la pelea (ahí siguen los resultados).
    _roundFade(match){
      const C=match.cfg||{}, n=(C.render&&C.render.roundFade)||0; if(!n) return 0;
      if(match.phase==="ko" && !match.over && match.hitstop<=0 && match.phaseT<n) return 1-match.phaseT/n;
      if(match.phase==="intro" && match.round>1){ const T=(C.timing&&C.timing.roundIntro)||75, t=T-match.phaseT; if(t<n) return 1-t/n; }
      return 0;
    }
    // ---------- pools (crecen bajo demanda; el sobrante se oculta: cero basura por frame) ----------
    _poolSprite(key, i, layer){ const P=this._sp||(this._sp={}); const arr=P[key]||(P[key]=[]);
      let s=arr[i]; if(!s){ s=new PIXI.Sprite(); arr[i]=s; layer.addChild(s); } s.visible=true; return s; }
    _poolGraphics(key, i, layer){ const P=this._sp||(this._sp={}); const arr=P['g_'+key]||(P['g_'+key]=[]);
      let g=arr[i]; if(!g){ g=new PIXI.Graphics(); arr[i]=g; layer.addChild(g); } g.visible=true; return g; }
    _hideFrom(key, n){ const arr=this._sp&&this._sp[key]; if(!arr) return; for(let k=n;k<arr.length;k++) arr[k].visible=false; }
    // anim de un FX: la declarada (fx.anim) o la del hitspark por TIPO (fx_library.hitsparks[kind])
    // animación de un proyectil; un traje puede traer la de SU dibujo (fxAlias en su char.json: { anim del golpe: anim propia })
    _shotAnim(p){ const L=this.fxLib; if(!L || !p.anim) return null;
      const ch=this.chars[p.owner], al=ch && ch.def && ch.def.fxAlias;
      return (al && L.anims[al[p.anim]]) || L.anims[p.anim] || null; }
    _fxAnim(fx){ const L=this.fxLib; if(!L) return null;
      if(fx.anim && L.anims[fx.anim]) return L.anims[fx.anim];
      if(fx.t==='hit'){ const hs=L.hitsparks[tipoChispa(fx)]; if(hs && hs.anim && L.anims[hs.anim]) return L.anims[hs.anim]; }
      return null; }
    _placeFx(spr, A, fx, match){
      const n=A.tex.length, life0=fx.life0||fx.life, age=life0-fx.life;
      const idx = A.loop ? Math.floor(age*A.fps/60)%n : Math.min(n-1, Math.floor((age/Math.max(1,life0))*n));
      let x=fx.x, y=fx.y, face=fx.facing||1;
      if(fx.owner>=0){ const F=match.fighters[fx.owner]; face=F.facing; x=F.x+face*(fx.ox||0); y=F.y+(fx.oy||0); }
      // alto objetivo: el del FX (h), el del hitspark por tipo, o el de la anim
      let H=A.h; if(fx.h) H=fx.h; else if(fx.t==='hit' && !fx.anim){ const hs=this.fxLib.hitsparks[tipoChispa(fx)]; if(hs&&hs.h) H=hs.h; }
      const sc=A.scales[idx]*(H/A.h)*(fx.scale||1), an=A.anchors[idx];
      spr.texture=A.tex[idx]; spr.anchor.set(an[0],an[1]); spr.x=x; spr.y=y;
      spr.scale.set(face<0?-sc:sc, sc);
      const tail=life0*0.3; spr.alpha = (!A.loop && fx.life<tail) ? Math.max(0,fx.life/tail) : 1;
    }
    // FX procedurales: pilar y plumas angelicales (Ocultos), destello de secuencia (Rekka), guardia, choque, MAX, disipación
    _drawProcFx(g, fx, match){
      g.clear(); const life0=fx.life0||12, k=Math.max(0,fx.life/life0), x=fx.x, y=fx.y, d=fx.facing||1;
      if(fx.kind==='angelic_burst'){
        // PILAR DE LUZ CELESTIAL + HALO SAGRADO + RAYOS DIVINOS (detrás del luchador al activar su Especial Oculto)
        let px=x, py=y;
        if(fx.owner>=0 && match.fighters[fx.owner]){ px=match.fighters[fx.owner].x; py=match.fighters[fx.owner].y; }
        const age=life0-fx.life, t=1-k;
        const beamW = (52 + 44*Math.sin(t*Math.PI)) * (0.65 + 0.35*k);
        // Columna vertical de luz divina desde el cielo hasta el suelo
        g.rect(px - beamW, py - 460, beamW*2, 470).fill({color:0xfff4b8, alpha:0.22*k});
        g.rect(px - beamW*0.55, py - 460, beamW*1.1, 470).fill({color:0xffffff, alpha:0.38*k});
        g.rect(px - beamW*0.22, py - 460, beamW*0.44, 470).fill({color:0xb8f4ff, alpha:0.52*k});
        // Halo geométrico sagrado detrás del torso
        const cy = py - 78, hr = 46 + 26*t;
        g.circle(px, cy, hr*1.25).stroke({color:0xffd466, width:2.5, alpha:0.55*k});
        g.circle(px, cy, hr).stroke({color:0xffffff, width:3.5, alpha:0.85*k});
        g.circle(px, cy, hr*0.68).stroke({color:0x9fe8ff, width:2, alpha:0.7*k});
        // 8 Rayos de luz giratorios
        for(let r=0;r<8;r++){
          const ang = age*0.045 + r*(Math.PI/4);
          const r0 = hr*0.4, r1 = hr*(1.55 + 0.25*Math.sin(age*0.2+r));
          g.moveTo(px+Math.cos(ang)*r0, cy+Math.sin(ang)*r0)
           .lineTo(px+Math.cos(ang)*r1, cy+Math.sin(ang)*r1)
           .stroke({color:r%2===0?0xfff2b0:0xffffff, width:2.5, alpha:0.65*k});
        }
        // Ondas expansivas en el piso
        const gr = 32 + 125*t;
        g.ellipse(px, py-3, gr, gr*0.24).stroke({color:0xffe484, width:4*k, alpha:0.8*k});
        g.ellipse(px, py-3, gr*0.65, gr*0.16).stroke({color:0xffffff, width:2.5*k, alpha:0.9*k});
      } else if(fx.kind==='angelic_feathers'){
        // PLUMAS DE LUZ Y DESTELLOS DIAMANTE ASCENDENTES (alrededor del luchador durante el Oculto)
        let px=x, py=y;
        if(fx.owner>=0 && match.fighters[fx.owner]){ px=match.fighters[fx.owner].x; py=match.fighters[fx.owner].y - 72; }
        const age=life0-fx.life, seed=fx.seed||77;
        const hash=(i)=>{ const z=Math.sin(seed*12.9898+i*78.233)*43758.5453; return z-Math.floor(z); };
        for(let i=0;i<26;i++){
          const q1=hash(i), q2=hash(i+19), q3=hash(i+43);
          const sway = Math.sin(age*0.11 + q1*6.28) * (18 + q2*34);
          const xx = px + (q1 - 0.5)*130 + sway;
          const yy = py + 65 - (q2*90 + age*(1.6 + q3*2.2));
          const sz = (2.8 + q3*3.6) * (0.5 + 0.5*k);
          const col = i%3===0 ? 0xffffff : i%3===1 ? 0xffe694 : 0x9fe8ff;
          const al = Math.max(0, Math.min(1, k * (0.55 + 0.45*q1)));
          // Halo suave + pluma/estrella de 4 puntas
          g.circle(xx, yy, sz*2.1).fill({color:col, alpha:al*0.22});
          g.star(xx, yy, 4, sz*1.6, sz*0.45, age*0.06 + i).fill({color:col, alpha:al});
        }
      } else if(fx.kind==='seq_flash'){
        // DESTELLO DE ESPECIAL SECUENCIAL (Rekka Etapa 2 y Etapa 3)
        let px=x, py=y, face=d;
        if(fx.owner>=0 && match.fighters[fx.owner]){ const F=match.fighters[fx.owner]; face=F.facing; px=F.x+face*26; py=F.y-68; }
        const stg = fx.stage||2, t = 1-k, col = stg>=3 ? 0xff2a3c : 0xffc44d;
        const r = 18 + (stg>=3 ? 54 : 38)*t;
        g.circle(px, py, r).stroke({color:col, width:4*k, alpha:0.9*k});
        g.circle(px, py, r*0.65).stroke({color:0xffffff, width:2.5*k, alpha:k});
        g.star(px, py, stg>=3?8:6, r*0.85, r*0.25, t*1.8).fill({color:col, alpha:0.55*k});
      } else if(fx.kind==='hidden_particle'){
        // Partículas deterministas: misma semilla + mismo frame = misma silueta, sin Math.random.
        let px=fx.x, py=fx.y, face=fx.facing||1;
        if(fx.owner>=0){ const F=match.fighters[fx.owner]; face=F.facing; px=F.x+face*(fx.ox||0); py=F.y+(fx.oy||0); }
        const age=life0-fx.life, t=Math.max(0,Math.min(1,age/life0)), n=fx.count||10, pal=fx.palette||[0xfff4c2,0xffd15c,0xffffff];
        const hash=(i)=>{ const z=Math.sin((fx.seed||1)*12.9898+i*78.233)*43758.5453; return z-Math.floor(z); };
        const style=fx.style||'angelic', base=fx.angle||0, spread=fx.spread||0.9, orbit=fx.orbit||0;
        for(let i=0;i<n;i++){
          const q=hash(i), q2=hash(i+31), a=base+(i/n-0.5)*spread+Math.sin(age*0.12+i)*0.08+orbit*t;
          const travel=fx.radius*(0.18+0.82*t)+age*fx.speed*(0.55+q*0.7);
          let xx=px+face*Math.cos(a)*travel, yy=py+Math.sin(a)*travel+fx.gravity*age*age;
          const sz=Math.max(0.8,fx.size*(0.65+q2*0.85)*(0.7+0.3*k)), col=pal[i%pal.length];
          const alpha=Math.max(0,k*(0.5+q*0.5));
          if(style==='angelic'){
            g.circle(xx,yy,sz*2.2).fill({color:col,alpha:alpha*0.25});
            g.star(xx,yy,4,sz*1.6,sz*0.45,age*0.08+i).fill({color:0xffffff,alpha:Math.min(1,alpha+0.15)});
          } else if(style==='mist'){
            g.circle(xx,yy,sz*(1.8+0.8*q)).fill({color:col,alpha:alpha*0.22});
            g.circle(xx,yy,sz).fill({color:col,alpha:alpha*0.55});
          } else if(style==='glitch'){
            g.rect(xx-sz,yy-sz*0.45,sz*2.4,sz*0.9).fill({color:col,alpha});
          } else if(style==='chain_arc'||style==='clock_ring'||style==='violet_orbit'){
            g.circle(xx,yy,sz).fill({color:col,alpha});
            if(i%3===0) g.arc(px,py,travel, a-0.18, a+0.18).stroke({color:col,width:Math.max(1,sz*0.55),alpha:alpha*0.65});
          } else if(style==='blade'||style==='slash'||style==='electric'||style==='zigzag'){
            const tail=sz*(2.2+q*2.2), tx=xx-face*Math.cos(a)*tail, ty=yy-Math.sin(a)*tail;
            g.moveTo(tx,ty).lineTo(xx,yy).stroke({color:col,width:Math.max(1,sz*0.75),alpha});
            g.circle(xx,yy,sz*0.55).fill({color:0xffffff,alpha:Math.min(1,alpha+0.2)});
          } else {
            g.circle(xx,yy,sz*(1.7+fx.glow)).fill({color:col,alpha:alpha*0.25});
            g.star(xx,yy,4,sz*1.35,sz*0.45,age*0.05+i).fill({color:col,alpha});
          }
        }
      } else if(fx.kind==='block'){
        const r=16+18*(1-k), a0=d>0?Math.PI*0.62:-Math.PI*0.38, a1=a0+Math.PI*0.76;   // arco que mira al atacante
        g.arc(x-d*4,y,r,a0,a1).stroke({color:0x9fdcff,width:5,alpha:0.9*k});
        g.arc(x-d*4,y,r*0.62,a0,a1).stroke({color:0xffffff,width:2,alpha:k}); }
      else if(fx.kind==='clash'){ g.star(x,y,8,26*(0.6+0.4*k),9).fill({color:0xfff2b0,alpha:k}); g.circle(x,y,30*(1-k)+6).stroke({color:0xffffff,width:3,alpha:k}); }
      else if(fx.kind==='max'){
        // Estallido vertical ceñido al cuerpo del peleador al activar MAX (sin bola redonda envolvente)
        const px = (fx.owner>=0 && match.fighters[fx.owner]) ? match.fighters[fx.owner].x : x;
        const py = (fx.owner>=0 && match.fighters[fx.owner]) ? match.fighters[fx.owner].y : (y + 70);
        const t = 1 - k;
        const gr = 20 + 34*t;
        g.ellipse(px, py - 3, gr, gr*0.22).stroke({color:0xffcf4d, width:Math.max(0.5, 3.5*k), alpha:0.9*k});
        g.ellipse(px, py - 3, gr*0.62, gr*0.14).stroke({color:0xffffff, width:Math.max(0.5, 2*k), alpha:k});
        const ribs = [-16, -8, 0, 8, 16];
        for(let r=0;r<ribs.length;r++){
          const rx = px + ribs[r]*(1 - 0.18*t);
          const h0 = py - 8 - t*(24 + (r%2)*14);
          const h1 = h0 - (68 + (r===2?34:r%2?18:8))*k;
          g.moveTo(rx, h0).lineTo(rx, h1).stroke({color:r===2?0xffffff:0xffdf78, width:Math.max(0.5, (r===2?3.2:2.1)*k), alpha:0.82*k});
        }
      }
      else if(fx.kind==='fizzle'){ g.circle(x,y,6+10*(1-k)).fill({color:0xffffff,alpha:0.5*k}); }
      else {
        // Chispa de impacto mejorada (onda expansiva + estrella direccional + núcleo brillante)
        const isSup = fx.kind==="super", isLnc = fx.kind==="launch"||fx.kind==="head", isHvy = fx.kind==="heavy"||isSup||isLnc;
        const col = fx.kind==="energy"?0x66ddff : isSup?0xffc44d : isLnc?0xff3344 : isHvy?0xff9922 : 0xfff4d0;
        const rRing = (isSup?46 : isHvy?32 : 20) * (1 - k*0.65);
        g.circle(x,y,rRing).stroke({color:col,width:isHvy?3.5:2,alpha:0.85*k});
        if(isHvy) g.circle(x,y,rRing*0.6).stroke({color:0xffffff,width:2,alpha:0.9*k});
        g.star(x,y,isSup?10:isHvy?8:6,(isSup?26:isHvy?19:13)*k+5,5,(1-k)*0.8).fill({color:col,alpha:k});
        g.circle(x,y,(isHvy?7:4.5)*k).fill({color:0xffffff,alpha:k});
      }
    }
    // ===================================================== HUD TÁCTICO + CUT-IN CINEMATOGRÁFICO (JALISCO NOIR / KOF)
    _txt(size, color, family, weight, stroke){ const st={ fontFamily: family||'"Inter PG", system-ui, sans-serif', fontSize:size, fill:color, fontWeight:weight||"600" };
      if(stroke) st.stroke={ color:0x05070b, width:stroke, join:"round" };
      return new PIXI.Text({ text:"", style:st }); }
    // ---------- ENCUENTRO: franjas de cine + ficha del luchador presentado + aviso de "saltar" ----------
    _buildEncounter(){
      const {W,H}=A(), DISP='"Heros Cn","Arial Narrow",sans-serif', B=this.encBox=new PIXI.Container(); B.visible=false;
      const g=this.encBars=new PIXI.Graphics(); g.rect(0,0,W,46).fill({color:0x000000}); g.rect(0,H-46,W,46).fill({color:0x000000}); B.addChild(g);
      const P=this.encPanel=new PIXI.Container(), bg=this.encBg=new PIXI.Graphics(); P.addChild(bg);
      const E=this.encTxt={ style:this._txt(13,0xffc44d,null,"800",3), name:this._txt(46,0xf5efe6,DISP,"700",6),
        alias:this._txt(16,0xd9d2c4,null,"700",3), line:this._txt(14,0xf5efe6,null,"600",3) };
      E.line.style.fontStyle="italic"; E.line.style.wordWrap=true; E.line.style.wordWrapWidth=360;
      E.style.y=0; E.name.y=16; E.alias.y=66; E.line.y=90;
      P.addChild(E.style,E.name,E.alias,E.line); B.addChild(P);
      const sk=this.encSkip=this._txt(12,0x9aa6b5,null,"700",3); sk.text="Cualquier botón: saltar"; sk.anchor.set(1,0.5); sk.x=W-24; sk.y=H-23; B.addChild(sk);
      this._encShown=-1;
    }
    _encounter(match){
      const B=this.encBox; if(!B) return;
      const enc = global.PGCinematics && PGCinematics.encounterInfo ? PGCinematics.encounterInfo(match) : null;
      B.visible=!!enc; this.hud.alpha = enc ? 0 : 1;
      if(!enc) return;
      B.scale.copyFrom(this.hud.scale); B.position.copyFrom(this.hud.position);
      const {W,H}=A(), P=this.encPanel, D=this.encData, k=enc.focus;
      // teléfono: las franjas cubren TODA la pantalla (el HUD es más angosto/alto que la pantalla); antes quedaban cortas
      // o a media pantalla en vertical
      { const vw=this.app.renderer.width, vh=this.app.renderer.height, hs=this.hud.scale.x||1, hx=this.hud.x, hy=this.hud.y;
        const key=this._mob ? [vw,vh,hs,hx,hy].join(",") : "std";
        if(this._encBarsKey!==key){ this._encBarsKey=key; const g=this.encBars; g.clear();
          if(this._mob){ const L=-hx/hs, R=(vw-hx)/hs, T=-hy/hs, Bt=(vh-hy)/hs, bh=Math.max(46, vh*0.07/hs);
            g.rect(L,T,R-L,bh).fill({color:0x000000}); g.rect(L,Bt-bh,R-L,bh).fill({color:0x000000});
            this.encSkip.x=R-24; this.encSkip.y=T+bh+16; }
          else { g.rect(0,0,W,46).fill({color:0x000000}); g.rect(0,H-46,W,46).fill({color:0x000000}); this.encSkip.x=W-24; this.encSkip.y=H-23; } } }
      // franjas: entran en los primeros frames y salen al final del encuentro
      const inK=Math.min(1,enc.e/10), outK=Math.min(1,(enc.E-enc.e)/12), bk=Math.min(inK,outK); this.encBars.alpha=bk; this.encSkip.alpha=bk*0.9;
      if(k<0 || !D || !D[k]){ P.visible=false; return; }
      P.visible=true;
      if(this._encShown!==k){ this._encShown=k; const d=D[k], E=this.encTxt, col=k===0?0xf0a83a:0x6fd3b8;
        E.style.text=(d.style||"").toUpperCase(); E.name.text=d.name||""; E.alias.text=d.alias||""; E.line.text=d.line?("«"+d.line+"»"):"";
        this._fill(E.style,col); E.name.scale.set(1); if(E.name.width>380) E.name.scale.set(380/E.name.width);
        E.alias.y = 16+E.name.height+2; E.line.y = E.alias.y + (d.alias?24:0);
        const wd=Math.max(E.style.width,E.name.width,E.alias.width,E.line.width)+36, ht=E.line.y+(d.line?E.line.height:0)+16;
        const bg=this.encBg; bg.clear(); bg.rect(-18,-12,wd,ht).fill({color:0x05070b,alpha:0.72}); bg.rect(k===0?-18:wd-22,-12,4,ht).fill({color:col});
        for(const t of [E.style,E.name,E.alias,E.line]){ t.anchor.set(k===0?0:1,0); t.x = k===0 ? 0 : wd-36; }
        P._wd=wd; P._ht=ht; }
      // entra deslizándose desde su lado y se desvanece al terminar su turno
      const a=Math.min(1, enc.local/8), z=Math.min(1,(enc.len-enc.local)/8), sl=(1-a)*60;
      const ps=(this._mob&&this._mob.portrait)?1.6:1; P.scale.set(ps);   // teléfono parado: la ficha se lee (HUD a ~0.43x)
      P.alpha=Math.min(a,z); P.y=H-46-P._ht*ps-14;
      P.x = k===0 ? 58 - sl : W-22-P._wd*ps + sl;   // borde del recuadro a 40 px del lado
    }
    // MARCADOR DE GOLPES (2026-12-15b): en el punto de cada impacto CONECTADO sale el número de golpes que lleva el combo
    // (1, 2, 3...): brota grande, se asienta, sube un poco y se desvanece; crece y se calienta de color con el conteo. Al
    // conectar el siguiente, el anterior se apaga rápido para no amontonarse. Solo dibujo: lee fx.combo de la simulación.
    _hitCounts(match, dt){
      const L=this.countLayer; if(!L) return; const fxs=match.fx||[];
      // 2026-12-21: apagado por config (render.hitCount.enabled:false) porque tapaba la pelea; queda el contador del HUD
      const HC=match.cfg&&match.cfg.render&&match.cfg.render.hitCount; if(HC && HC.enabled===false){ for(const c of this._cnt) c.box.visible=false; return; }
      for(let i=0;i<fxs.length;i++){ const fx=fxs[i]; if(fx.t!=="hit" || !fx.combo || this._cntSeen.has(fx)) continue; this._cntSeen.add(fx);
        for(const c of this._cnt) if(c.life>8) c.life=8;
        let c=this._cnt.find(o=>o.life<=0);
        if(!c){ if(this._cnt.length>=8) c=this._cnt[0]; else { c={ box:new PIXI.Container(), num:this._txt(40,0xffffff,'"Heros Cn","Arial Narrow",sans-serif',"700",7), lab:this._txt(13,0xffffff,null,"800",4) };
          c.num.anchor.set(0.5,1); c.lab.anchor.set(0.5,0); c.box.addChild(c.num,c.lab); L.addChild(c.box); this._cnt.push(c); } }
        const n=fx.combo, COL=[0xffffff,0xffffff,0xffe08a,0xffc04d,0xffb347,0xff8a2a,0xff6a2a,0xff3344];
        c.num.text=String(n); c.lab.text=n===1?"GOLPE":"GOLPES"; c.lab.y=2;
        const col=COL[Math.min(n,COL.length-1)]; this._fill(c.num,col); this._fill(c.lab,n>=3?col:0xd9d2c4);
        c.base=Math.min(1.9, 0.82+0.13*(n-1)) * (fx.kind==="super"?1.25:1);
        c.x=fx.x + (fx.facing||1)*18; c.y=fx.y-26; c.life=c.life0=46; c.box.visible=true; }
      for(const c of this._cnt){ if(c.life<=0){ c.box.visible=false; continue; }
        c.life-=dt; const age=c.life0-c.life, pop=age<6 ? 1.75-0.75*(age/6) : 1;
        c.box.scale.set(c.base*pop); c.box.x=c.x; c.box.y=c.y-Math.min(18, age*0.6);
        c.box.alpha=c.life<14 ? Math.max(0,c.life/14) : 1; if(c.life<=0) c.box.visible=false; }
    }
    _fill(t,c){ if(t._pgFill!==c){ t._pgFill=c; t.style.fill=c; } }
    // grad = relieve vertical (vida y poder): textura degradada en vez de blanco liso; el tinte sigue dando el color
    _bar(color, grad){ const t=(grad && barTexture()) || PIXI.Texture.WHITE; const sp=new PIXI.Sprite(t); sp.tint=color; this.hud.addChild(sp); return sp; }
    _buildHud(){
      const {W,H}=A(); const H_=this.hud, DISP='"Heros Cn","Arial Narrow",sans-serif';
      const C=this.touchHud;
      const L=this.L={ pw:48, bx:72, by:16, bw:W/2-72-44, bh:18, mw:C?200:224, mh:C?9:10, nameY:38, my:C?62:H-24, fs:C?16:13.5, ms:C?13:11 };
      const st=new PIXI.Graphics(); H_.addChild(st); this.hudStatic=st;
      // Marcos de retrato, barras de vida y de poder (estética oscura Penal de Puente Grande)
      for(let i=0;i<2;i++){
        const pCol = i===0 ? 0xe61e2e : 0xe5a93b;
        const sx = i===0 ? 15 : W-15-L.pw;
        st.rect(sx-3,12-3,L.pw+6,L.pw+6).fill({color:0x06080d,alpha:.94}).stroke({color:pCol,width:2.2});
        const bx = i===0 ? L.bx : W-L.bx-L.bw;
        st.rect(bx-2,L.by-2,L.bw+4,L.bh+4).fill({color:0x06080d,alpha:.92}).stroke({color:0x2b3646,width:1.5});
        st.rect(bx-2,L.by+L.bh,L.bw+4,2).fill({color:pCol,alpha:.85});
        const mx = i===0 ? (C?L.bx:16) : W-(C?L.bx:16)-L.mw; this.L['mx'+i]=mx;
        st.rect(mx-2,L.my-2,L.mw+4,L.mh+4).fill({color:0x06080d,alpha:.90}).stroke({color:0x2b3646,width:1.5});
      }
      // Marco central del reloj
      st.rect(W/2-32,8,64,44).fill({color:0x06080d,alpha:.95}).stroke({color:0x384659,width:1.5});
      st.rect(W/2-32,8,64,3).fill({color:0xe61e2e,alpha:.95});
      // Retratos de filiación
      this.hudPor=[null,null];
      for(let i=0;i<2;i++) this._setPortrait(i, this.chars[i].portrait);
      // EQUIPOS
      this.teamMk=null; this._teamKey=-1;
      if(this.team){ const S=C?22:15, G=3; this.teamMk=[[],[]];
        for(let s=0;s<2;s++) for(let k=0;k<this.team[s].length;k++){
          const x = s===0 ? (L.bx+L.bw-S-k*(S+G)) : (W-L.bx-L.bw+k*(S+G)), y=L.by+L.bh+5, por=this.team[s][k].ch.portrait;
          const sp=new PIXI.Sprite(por||PIXI.Texture.WHITE); sp.width=S; sp.height=S; sp.x=x; sp.y=y; if(!por) sp.tint=0x243140;
          if(s===1){ sp.scale.x=-Math.abs(sp.scale.x); sp.x=x+S; }
          const g=new PIXI.Graphics(); H_.addChild(sp); H_.addChild(g); this.teamMk[s].push({ sp, g, x, y, S }); } }
      // Barras dinámicas (vida diferida en rojo sangre, vida actual, poder y modo MAX)
      this.hpRed=[this._bar(0xb81422,1),this._bar(0xb81422,1)]; this.hpFill=[this._bar(0xf4efe6,1),this._bar(0xf4efe6,1)];
      this.mFill=[this._bar(0xe61e2e,1),this._bar(0xe5a93b,1)]; this.mMax=[this._bar(0xfff099),this._bar(0x9fe8ff)];
      for(let i=0;i<2;i++){ this.hpRed[i].height=this.hpFill[i].height=L.bh; this.hpRed[i].y=this.hpFill[i].y=L.by;
        this.mFill[i].height=L.mh; this.mFill[i].y=L.my; this.mMax[i].height=3; this.mMax[i].y = this.touchHud ? L.my+L.mh+3 : L.my-6; }
      // Marcas divisorias tácticas (25%, 50%, 75%) y brillo superior sobre las barras de vida
      const ticks=new PIXI.Graphics();
      for(let i=0;i<2;i++){
        const bx = i===0 ? L.bx : W-L.bx-L.bw;
        ticks.rect(bx, L.by, L.bw, 4).fill({color:0xffffff, alpha:0.14});
        for(let q=1;q<=3;q++){
          const tx = bx + (L.bw*q)/4;
          ticks.rect(tx, L.by, 1, L.bh).fill({color:0x06080d, alpha:0.55});
        }
      }
      H_.addChild(ticks); this.hudTicks=ticks;
      this._hpShown=[null,null]; this._hpRedV=[null,null]; this._hpHold=[0,0]; this._tickPrev=-1;

      // BANNER CUT-IN CINEMATOGRÁFICO (para Súpers, Llaves de Comando y Arcanos Ocultos)
      this.cutBox = new PIXI.Container(); this.cutBox.visible = false;
      this.cutBg = new PIXI.Graphics();
      this.cutPor = new PIXI.Sprite(PIXI.Texture.WHITE); this.cutPor.width = 64; this.cutPor.height = 64;
      this.cutBox.addChild(this.cutBg, this.cutPor);
      H_.addChild(this.cutBox);

      // Textos del HUD
      const T=this.txt={};
      T.timer=this._txt(30,0xf5efe6,DISP,"700",4); T.timer.anchor.set(0.5,0.5); T.timer.x=W/2; T.timer.y=30;
      T.n0=this._txt(L.fs,0xf5efe6,null,"800",3); T.n0.x=L.bx; T.n0.y=L.by+L.bh+4;
      T.n1=this._txt(L.fs,0xf5efe6,null,"800",3); T.n1.anchor.set(1,0); T.n1.x=W-L.bx; T.n1.y=L.by+L.bh+4;
      T.n0.text="1P · "+this.names[0]; T.n1.text=this.names[1]+(this.cpu?" · CPU":" · 2P");
      T.m0=this._txt(L.ms,0x9aa7b4,null,"700",2); T.m1=this._txt(L.ms,0x9aa7b4,null,"700",2);
      if(C){ T.m0.anchor.set(0,0.5); T.m0.x=L.mx0+L.mw+8; T.m0.y=L.my+L.mh/2; T.m1.anchor.set(1,0.5); T.m1.x=L.mx1-8; T.m1.y=L.my+L.mh/2; }
      else { T.m0.x=16; T.m0.y=L.my-20; T.m1.anchor.set(1,0); T.m1.x=W-16; T.m1.y=L.my-20; }
      T.c0=this._txt(36,0xffc44d,DISP,"700",5); T.c0.x=18; T.c0.y=148;
      T.c1=this._txt(36,0x6fd3b8,DISP,"700",5); T.c1.anchor.set(1,0); T.c1.x=W-18; T.c1.y=148;
      T.cd0=this._txt(13,0xf4efe6,null,"700",3); T.cd0.x=18; T.cd0.y=188; T.cd1=this._txt(13,0xf4efe6,null,"700",3); T.cd1.anchor.set(1,0); T.cd1.x=W-18; T.cd1.y=188;
      T.center=this._txt(74,0xf5efe6,DISP,"700",7); T.center.anchor.set(0.5,0.5); T.center.x=W/2; T.center.y=H*0.42;
      T.cutSub=this._txt(11,0xffe484,null,"800",3); T.cutSub.anchor.set(0.5,0.5); T.cutSub.x=W/2; T.cutSub.y=92;
      T.cut=this._txt(38,0xffffff,DISP,"700",6); T.cut.anchor.set(0.5,0.5); T.cut.x=W/2; T.cut.y=118;
      T.dbg=this._txt(12,0x6fd3b8,'monospace',"600"); T.dbg.x=18; T.dbg.y=232;
      T.nt0=this._txt(C?20:19,0xffc44d,DISP,"700",4); T.nt0.x=18; T.nt0.y=212;
      T.nt1=this._txt(C?20:19,0xffc44d,DISP,"700",4); T.nt1.anchor.set(1,0); T.nt1.x=W-18; T.nt1.y=212;
      // etiqueta fija del Modo Vestía (sobre la barra de poder del lado transformado)
      T.vt0=this._txt(C?14:13,0xd98cff,DISP,"700",3); T.vt0.x=16; T.vt0.y=L.my-40; T.vt0.text="MODO VESTÍA"; T.vt0.visible=false;
      T.vt1=this._txt(C?14:13,0xd98cff,DISP,"700",3); T.vt1.anchor.set(1,0); T.vt1.x=W-16; T.vt1.y=L.my-40; T.vt1.text="MODO VESTÍA"; T.vt1.visible=false;
      T.adv=this._txt(C?22:20,0xe8e3d6,DISP,"700",4); T.adv.anchor.set(0.5,0); T.adv.x=W/2; T.adv.y=74;
      T.advSub=this._txt(C?13:12,0x9aa7b4,null,null,3); T.advSub.anchor.set(0.5,0); T.advSub.x=W/2; T.advSub.y=98;
      for(const k in T) H_.addChild(T[k]);
      this.pips=new PIXI.Graphics(); H_.addChild(this.pips); this._pipKey="";
      this.gdBack=[this._bar(0x06080d),this._bar(0x06080d)]; this.gdFill=[this._bar(0x9aa7b4),this._bar(0x9aa7b4)];
      for(let i=0;i<2;i++){ this.gdBack[i].height=4; this.gdBack[i].y=L.by-7; this.gdBack[i].width=L.bw*0.6; this.gdBack[i].x = i===0 ? L.bx : W-L.bx-L.bw*0.6;
        this.gdFill[i].height=2; this.gdFill[i].y=L.by-6; }
      this.training=null; this._advKey=""; this._ntKind=["",""]; this._ntFrame=[-1,-1];
      this._comboShow=[0,0]; this._lastCombo=[0,0]; this._lastComboDmg=[0,0]; this._timerVal=-1; this._bk=-1; this._cutKey="";
    }
    _updateHud(match){
      const {W}=A(), L=this.L, T=this.txt, F=match.fighters;
      const tk=match.tick||0, dt=this._tickPrev<0 ? 1 : Math.max(0, Math.min(5, tk-this._tickPrev)); this._tickPrev=tk;
      for(let i=0;i<2;i++){
        const f=F[i], k=Math.max(0,f.hp/f.maxHp);
        if(this._hpShown[i]===null){ this._hpShown[i]=k; this._hpRedV[i]=k; }
        if(k<this._hpShown[i]) this._hpHold[i]=40;
        if(k>this._hpShown[i]) this._hpRedV[i]=k;
        this._hpShown[i]=k;
        for(let s=0;s<dt;s++){ if(this._hpHold[i]>0) this._hpHold[i]--; else if(this._hpRedV[i]>k) this._hpRedV[i]=Math.max(k,this._hpRedV[i]-Math.max(0.004,(this._hpRedV[i]-k)*0.08)); }
        const fw=L.bw*k, rw=L.bw*this._hpRedV[i];
        const fill=this.hpFill[i], red=this.hpRed[i];
        fill.width=fw; red.width=rw;
        if(i===0){ fill.x=L.bx; red.x=L.bx; } else { fill.x=W-L.bx-fw; red.x=W-L.bx-rw; }
        fill.tint = k<0.30 ? ((tk%12<6)?0xe61e2e:0xffc44d) : (k<0.60 ? 0xf5b841 : 0xf4efe6);
        // poder + MAX
        const mk=Math.max(0,f.meter/f.maxMeter), mw=L.mw*mk, mf=this.mFill[i];
        const m0 = i===0 ? L.mx0 : L.mx1;
        mf.width=mw; mf.x = i===0 ? m0 : m0+L.mw-mw;
        mf.tint = f.maxMode ? 0xffe484 : (mk>=1 ? (i===0?0xff3344:0xffc44d) : (i===0?0xc91828:0xd99b26));
        const mm=this.mMax[i]; const maxK = f.maxMode ? Math.max(0,f.maxT/(match.cfg.timing.maxDur||360)) : 0;
        mm.visible=!!f.maxMode; mm.width=L.mw*maxK; mm.x = i===0 ? m0 : m0+L.mw-L.mw*maxK;
        // BARRA EN CARGAS (2026-12-21, config meter.stock): divisiones por carga y letrero con lo que alcanza
        // (1 especial / MAX · 2 súper · 3 = oculto con Especial o Súper). Sin meter.stock: el letrero de antes.
        const MS=(match.cfg.meter&&match.cfg.meter.stock)||0, nSt=MS?Math.floor(f.meter/MS+1e-6):0, full=mk>=1;
        if(MS && !this._mDiv){ const nTot=Math.max(1,Math.round(f.maxMeter/MS)), g=new PIXI.Graphics();
          for(let s2=0;s2<2;s2++){ const x0=s2===0?L.mx0:L.mx1; for(let q=1;q<nTot;q++) g.rect(x0+L.mw*q/nTot-1,L.my,2,L.mh).fill({color:0x06080d,alpha:0.9}); }
          this.hud.addChild(g); this._mDiv=g; }
        const oc = MS && full && PGSim.hiddenReady(f, this.chars[i].def, match.cfg);   // Sofi sin transformar no lo tiene: no se anuncia
        const mt = MS ? (f.maxMode ? (oc ? "⚡ MAX · OCULTO LISTO" : "⚡ MODO MAX") :
                         oc ? "★★★ OCULTO: ESP o SÚP" : full ? "★★★ SÚPER LISTO" : nSt>=2 ? "★★ SÚPER LISTO" : nSt>=1 ? "★ ESPECIAL / MAX" : "PODER")
                     : (f.maxMode ? "⚡ MODO MAX · ARCANO LISTO" : (mk>=1 ? "★ SÚPER / MAX LISTO" : (mk>=0.5 ? "★ MAX LISTO (P+ESP)" : "PODER")));
        const tt=i===0?T.m0:T.m1; if(tt.text!==mt) tt.text=mt;
        this._fill(tt, f.maxMode ? 0xfff099 : MS ? (full ? 0xffc44d : nSt>=2 ? 0xf0b440 : nSt>=1 ? 0xe5a93b : 0x8c99a8)
                                             : (mk>=1 ? 0xffc44d : (mk>=0.5 ? 0xe5a93b : 0x8c99a8)));
        // combos
        const cc=f.comboCount, ct=i===0?T.c0:T.c1, cd=i===0?T.cd0:T.cd1;
        if(cc>1){ this._comboShow[i]=55; this._lastCombo[i]=cc; this._lastComboDmg[i]=f.comboDamage; }
        if(this._comboShow[i]>0){ this._comboShow[i]=Math.max(0,this._comboShow[i]-dt);
          if(ct._pgN!==this._lastCombo[i]){ ct._pgN=this._lastCombo[i]; ct.text=this._lastCombo[i]+" GOLPES"; }
          if(cd._pgN!==this._lastComboDmg[i]){ cd._pgN=this._lastComboDmg[i]; cd.text=this._lastComboDmg[i]+" DE DAÑO"; }
          ct.visible=cd.visible=true; ct.alpha=cd.alpha=Math.min(1,this._comboShow[i]/12); }
        else { ct.visible=cd.visible=false; }
      }
      const tv=Math.ceil(match.timer/60); if(tv!==this._timerVal){ this._timerVal=tv; T.timer.text = tv>99 ? "∞" : String(tv); }
      this._fill(T.timer, (tv<=10 && match.phase==="fight") ? 0xe61e2e : 0xf5efe6);
      const wins=match.wins||[0,0], toWin=(match.cfg&&match.cfg.timing.roundsToWin)||2, pk=wins[0]*10000+wins[1]*100+toWin;
      if(this.teamMk && match.teams) this._teamHud(match);
      else if(pk!==this._pipKey){ this._pipKey=pk; const g=this.pips; g.clear();
        for(let r=0;r<toWin;r++){ const d=(x,on,col)=>g.poly([x,56,x+5,61,x,66,x-5,61]).fill({color:on?col:0x1b232e}).stroke({color:0x3b4859,width:1});
          d(W/2-12-r*13, r<wins[0], 0xe61e2e); d(W/2+12+r*13, r<wins[1], 0xe5a93b); } }
      // CUT-IN CINEMATOGRÁFICO (con retrato del luchador y franja diagonal)
      let cut="", cutSub="", cutActor=-1, cutKind="";
      if(match.cinematic){
        const a=match.cinematic.actor, f=F[a], def=this.chars[a]&&this.chars[a].def;
        const llave=f&&f.state==="THROW"&&f._throw&&f._throw.def, mv=llave||(def&&f&&f.move&&def.moves[f.move]);
        const isTr = !!(mv && mv.transformsInto), isHid = !isTr && (!!(mv && mv.hidden) || match.cinematic.kind==="hidden");
        cutActor = a; cutKind = isTr ? "transform" : isHid ? "hidden" : (match.cinematic.kind||"super");
        cut = (mv&&mv.name) ? mv.name.toUpperCase() : (cutKind==='grab' ? "LLAVE DE COMANDO" : isHid ? "ARCANO OCULTO" : "SÚPER ESPECIAL");
        cutSub = isTr ? "★ TRANSFORMACIÓN · " + this.names[a].toUpperCase() + " ★"
               : isHid ? "★ ARCANO OCULTO CELESTIAL · " + this.names[a].toUpperCase() + " ★"
               : llave && mv.super ? "⚡ SÚPER AGARRE · " + this.names[a].toUpperCase() + " ⚡"
               : cutKind==='grab' ? "✦ LLAVE DE COMANDO · " + this.names[a].toUpperCase() + " ✦"
               : "⚡ SÚPER ESPECIAL · " + this.names[a].toUpperCase() + " ⚡";
      }
      const cKey = cut ? (cutActor+":"+cutKind+":"+cut) : "";
      if(cKey!==this._cutKey){
        this._cutKey=cKey;
        T.cut.text=cut; T.cutSub.text=cutSub;
        if(cut){
          const isHid = cutKind==="hidden", isTr = cutKind==="transform";
          const bCol = isTr ? 0xb44dff : isHid ? 0xffe484 : (cutActor===0 ? 0xe61e2e : 0xe5a93b);
          this._fill(T.cut, isHid ? 0xffffff : 0xfff4e0);
          this._fill(T.cutSub, isTr ? 0xd98cff : isHid ? 0x9fe8ff : 0xffc44d);
          const cg = this.cutBg; cg.clear();
          cg.poly([W*0.14, 76, W*0.88, 76, W*0.84, 138, W*0.10, 138]).fill({color:0x05070c, alpha:0.90}).stroke({color:bCol, width:2.5});
          cg.poly([W*0.14, 76, W*0.88, 76, W*0.875, 81, W*0.135, 81]).fill({color:bCol, alpha:0.95});
          const por = this.chars[cutActor] && this.chars[cutActor].portrait;
          if(por){
            this.cutPor.texture = por; this.cutPor.visible = true;
            this.cutPor.width = 56; this.cutPor.height = 56;
            this.cutPor.y = 79;
            if(cutActor===0){ this.cutPor.scale.x = Math.abs(this.cutPor.scale.x); this.cutPor.x = W*0.15; }
            else { this.cutPor.scale.x = -Math.abs(this.cutPor.scale.x); this.cutPor.x = W*0.85; }
          } else { this.cutPor.visible = false; }
        }
      }
      this.cutBox.visible = T.cut.visible = T.cutSub.visible = !!cut;
      // letreros de fase. Clave NUMÉRICA: el texto solo se arma cuando cambia (antes "Ronda "+n cada frame = basura).
      // K.O.: primero la CAUSA (K.O. / Tiempo / Doble K.O.), luego "Perfecto" si aplica, luego el RESULTADO mientras posa.
      // (antes la última ronda mostraba "Gana X" desde el frame del golpe, sin K.O., y ganar por tiempo decía "K.O.")
      let bk=0;
      if(match.phase==="intro"){ const TM=match.cfg.timing, need=TM.roundsToWin-1, maxR=TM.roundsToWin*2-1+(TM.extraRounds||0);
        // "Ronda final": por rondas, los dos a una ronda de ganar o ya no quedan rondas; por equipos, los dos en su último integrante
        const fin = match.teams ? (this._lastUp(match.teams[0]) && this._lastUp(match.teams[1]))
                                : ((match.wins[0]===need && match.wins[1]===need) || match.round>=maxR);
        bk = (match.encounter && match.round===1 && match.phaseT>TM.roundIntro) ? 0 : match.phaseT>20 ? (fin ? 99 : 100+match.round) : 1; }
      else if(match.phase==="ko"){ const TM=match.cfg.timing, since=TM.koFreeze-match.phaseT, wp=TM.winPoseDelay||0;
        if(since<wp) bk = 10+(BANNER_END[match.roundEnd]||0);
        else if(match.perfect && since<wp+(TM.perfectFrames||0)) bk=20;
        else if(match.over) bk = match.winner<0 ? 30 : (match.teams ? 51 : 31)+match.winner;
        else bk = match.roundWinner<0 ? 30 : 41+match.roundWinner; }
      if(bk!==this._bk){ this._bk=bk; let s="", col=0xe8e3d6;
        if(bk>=100) s="Ronda "+(bk-100); else if(bk===99) s="Ronda final"; else if(bk===1) s="¡Pelea!";
        else if(bk>=10 && bk<20){ s=BANNER_CAUSE[bk-10]; col=0xe04a3c; }
        else if(bk===20){ s="Perfecto"; col=0xffd36b; }
        else if(bk===30) s="Empate";
        else if(bk===31||bk===32){ const w=bk-31; s="Gana "+this.bannerNames[w]; col=w?0x6fd3b8:0xf0a83a; }
        else if(bk===41||bk===42){ const w=bk-41; s="Ronda para "+this.bannerNames[w]; col=w?0x6fd3b8:0xf0a83a; }
        else if(bk===51||bk===52){ const w=bk-51; s = w===0 ? "Gana el equipo de J1" : (this.cpu ? "Gana el equipo de la CPU" : "Gana el equipo de J2"); col=w?0x6fd3b8:0xf0a83a; }
        const t=T.center; t.text=s; this._fill(t,col); t.visible=!!s;
        // nombres largos: se reduce para que quepa en la arena (solo cuando cambia el letrero)
        t.scale.set(1); if(s){ const mw=W*0.9; if(t.width>mw) t.scale.set(mw/t.width); } }
      // guardia
      for(let i=0;i<2;i++){ const f=F[i], k=f.maxGuard?f.guard/f.maxGuard:1, vis=k<0.999 && match.phase==="fight";
        this.gdBack[i].visible=this.gdFill[i].visible=vis;
        if(vis){ const gw=L.bw*0.6*k, gf=this.gdFill[i]; gf.width=gw; gf.x = i===0 ? L.bx+1 : W-L.bx-gw-1;
          gf.tint = k<0.25 ? ((match.frame%8<4)?0xe04a3c:0xf0a83a) : 0x9aa7b4; } }
      // Modo Vestía: etiqueta con pulso lento mientras dure la transformación
      for(let i=0;i<2;i++){ const t=i===0?T.vt0:T.vt1, on=!!F[i].transformed && match.phase!=="intro"; t.visible=on; if(on) t.alpha=0.72+0.28*Math.sin(match.frame*0.09); }
      // letreros de sistema: 50 frames desde que el simulador los emitió (match.notice, sin basura)
      // (sin cadenas por frame: se compara tipo + frame del letrero; antes se concatenaban cada frame)
      const N=match.notice;
      for(let i=0;i<2;i++){ const t=i===0?T.nt0:T.nt1, on = !!(N && N.side===i && NOTICE_TXT[N.kind] && match.frame-N.frame<50);
        const kind = on ? N.kind : "", fr = on ? N.frame : -1;
        if(kind!==this._ntKind[i] || fr!==this._ntFrame[i]){ this._ntKind[i]=kind; this._ntFrame[i]=fr; t.text = on ? NOTICE_TXT[kind] : ""; this._fill(t, NOTICE_COL[kind]||0xffc76b); }
        t.visible=on; if(on) t.alpha=Math.min(1,(50-(match.frame-N.frame))/12); }
      // ventaja al frame (solo Entrenamiento)
      const TR=this.training;
      if(TR && TR.last && TR.last.valid){ const Lt=TR.last, key=Lt.frame+":"+Lt.adv;
        if(key!==this._advKey){ this._advKey=key;
          T.adv.text = "Ventaja " + (Lt.adv>0?"+":"") + Lt.adv;
          this._fill(T.adv, Lt.adv>0 ? 0x6fd3b8 : Lt.adv<0 ? 0xe04a3c : 0xe8e3d6);
          T.advSub.text = ({hit:"al golpe", block:"en guardia", crush:"guardia rota"}[Lt.kind]||Lt.kind) + (Lt.hits>1 ? " · combo de "+Lt.hits : "") + (Lt.side===1 ? " · del maniquí" : ""); }
        T.adv.visible=T.advSub.visible=true; }
      else { T.adv.visible=T.advSub.visible=!!TR; if(TR && this._advKey!=="none"){ this._advKey="none"; T.adv.text="Ventaja —"; this._fill(T.adv,0x9aa7b4); T.advSub.text="golpea al maniquí para medir"; } }
      // fps / lectura de depuración (modo F)
      this._frames++; const now=performance.now();
      if(now-this._fpsT>=500){ this._fps=Math.round(this._frames*1000/(now-this._fpsT)); this._frames=0; this._fpsT=now; }
      if(this.debug){ const f0=F[0], f1=F[1];
        T.dbg.text=`FPS ${this._fps}  frame ${match.frame}  hitstop ${match.hitstop}\nP1 ${f0.state} clip ${f0.clip} t${Math.round(f0.clipTime)} hp ${f0.hp}\nP2 ${f1.state} clip ${f1.clip} t${Math.round(f1.clipTime)} hp ${f1.hp}`;
        T.dbg.visible=true; } else T.dbg.visible=false;
    }
  }
  // Resuelve la animación de burla/alardeo (2-5 cuadros existentes) al activar especiales, súpers u ocultos MAX.
  // Función pura de presentación: nunca modifica MatchState ni hitboxes.
  PGRender.resolveActivationPose = function(def, f, match, tauntsCfg){
    if(!def || !f || !match || !f.move) return null;
    const mv = def.moves && def.moves[f.move]; if(!mv) return null;
    if(mv.transformsInto || mv.type==="throw" || mv.type==="command_grab") return null;
    if(mv.noTaunt) return null;   // 2026-12-22c: el golpe ya trae dibujada su propia preparación (la bola o la estrella en las manos): la burla la tapaba
    const defsCfg = (tauntsCfg && tauntsCfg.defaults) || {};
    const entry = tauntsCfg && tauntsCfg.characters && tauntsCfg.characters[def.id];
    let kind = null, p = 0;
    const cine = match.cinematic;
    if((match.superFreeze||0) > 0 && cine && cine.actor === f.side && (mv.super || mv.hidden)){
      kind = mv.hidden ? "hidden" : "super";
      const totalFrz = Math.max(1, (cine.t||0) + (match.superFreeze||0));
      const holdFrac = kind==="hidden" ? (defsCfg.hiddenHoldFinal!=null?defsCfg.hiddenHoldFinal:0.25) : (defsCfg.superHoldFinal!=null?defsCfg.superHoldFinal:0.28);
      const rawP = Math.max(0, Math.min(1, (cine.t||0) / totalFrz));
      p = Math.min(0.9999, rawP / Math.max(0.25, 1 - holdFrac));
    } else if(mv.special && !mv.super && !mv.hidden && !(mv.seqStage && mv.seqStage>=2) && mv.frames && f.state==="SPECIAL"){
      const S0 = mv.frames.startup||0, totalS = S0 + (f.tempoAdd||0);
      const minS = defsCfg.specialMinStartup!=null ? defsCfg.specialMinStartup : 7;
      if(totalS < minS || f.moveFrame > S0) return null;
      const portion = defsCfg.specialPortion!=null ? defsCfg.specialPortion : 0.72;
      const span = Math.max(2, Math.floor(totalS * portion));
      const curT = Math.max(1, f.tempoT||f.moveFrame||1);
      if(curT > span) return null;
      kind = "special";
      p = Math.max(0, Math.min(0.9999, (curT - 1) / Math.max(1, span)));
    } else {
      return null;
    }
    let spec = entry && entry[kind];
    if(!spec || !spec.clip || !Array.isArray(spec.frames) || !spec.frames.length){
      const order = kind==="hidden"
        ? ["max_pose","modo_vestia","extra_taunt","intro","result_victory","victory_pose","taunt","hidden_special","atk_DM","recovery_pose","atk_super","idle"]
        : ["taunt","extra_taunt","intro","victory_pose","result_victory","max_pose","recovery_pose","atk_DM","atk_super","atk_especial1","idle"];
      const cName = order.find(k=>def.clips && def.clips[k] && def.clips[k].frames && def.clips[k].frames.length>=2)
        || order.find(k=>def.clips && def.clips[k] && def.clips[k].frames && def.clips[k].frames.length>=1);
      if(!cName) return null;
      const cl = def.clips[cName], n = cl.frames.length, want = kind==="hidden" ? 5 : kind==="super" ? 4 : 3;
      const fr = n<=want ? Array.from({length:n},(_,k)=>k) : Array.from({length:want},(_,k)=>Math.round(k*(n-1)/(want-1)));
      spec = { clip:cName, frames:fr };
    }
    let clipName = spec.clip;
    if(f.transformed && def.clips && def.clips[clipName+"_vestia"]) clipName = clipName + "_vestia";
    const clipDef = def.clips && def.clips[clipName];
    if(!clipDef || !clipDef.frames || !clipDef.frames.length) return null;
    const seq = spec.frames;
    const stepIdx = Math.min(seq.length - 1, Math.floor(p * seq.length));
    const frameIdx = Math.max(0, Math.min(clipDef.frames.length - 1, seq[stepIdx]|0));
    return { kind, clip: clipName, frameIdx, stepIdx, totalFrames: seq.length };
  };
  global.PGRender = PGRender;
})(window);

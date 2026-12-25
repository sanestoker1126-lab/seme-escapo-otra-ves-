/* pg_game.js — ORQUESTADOR del juego completo. Posee el app PIXI y conecta el
   front-end (título/selección/pausa/resultados) con el ciclo de vida de la partida.
   Bucle de PASO FIJO 1/60 (acumulador + clamp). Enruta inputs: P1 teclado+mando,
   P2 teclado+mando (versus) o IA (arcade/entrenamiento). NO modifica la simulación
   determinista (pg_sim.js), solo la alimenta y la dibuja. Modular. */
(function (global) {
  "use strict";
  var STEP_MS = 1000/60, MAX_STEPS = 5;   // STEP_MS = paso al 100 %; la partida usa G.stepMs (Opciones › Partida › Velocidad)

  var G = {
    app:null, cfgBase:null, roster:null, fe:null,
    match:null, render:null, defs:null, pre:null, stats:null,
    mode:"arcade", difficulty:2, dummy:0, infMeter:false, trainDizzy:false, train:null, tournament:null, arcadeCampaign:null,
    running:false, paused:false, stage:0,
    p1ctl:null, p2ctl:null, acc:0, last:0, rafId:0, resultShown:false
  };

  // teclado + mando del mismo jugador. Objeto REUTILIZADO por lado (antes uno nuevo por frame = basura); el simulador lo copia.
  var MERGED = [{}, {}];
  function mergeInputs(a, b, side){
    if (!a) return b; if (!b) return a;
    var o = MERGED[side|0];
    o.x = a.x || b.x || 0;
    o.down = !!(a.down||b.down); o.block = !!(a.block||b.block); o.up = !!(a.up||b.up);
    o.upPress = !!(a.upPress||b.upPress);
    o.punchPress = !!(a.punchPress||b.punchPress); o.kickPress = !!(a.kickPress||b.kickPress);
    o.specialPress = !!(a.specialPress||b.specialPress); o.superPress = !!(a.superPress||b.superPress);
    return o;
  }
  var BLANK = { x:0,down:false,block:false,upPress:false,punchPress:false,kickPress:false,specialPress:false,superPress:false };

  // PixiJS v8 solo enlaza Texture.EMPTY en las unidades 0..15 al iniciar WebGL; en GPUs/emuladores Android con
  // MAX_TEXTURE_IMAGE_UNITS=32 (uTextures[32]), las unidades 16..31 quedan vacías y Chromium emite
  // "RENDER WARNING: there is no texture bound to the unit N" en cada cuadro. Enlazamos todas las unidades.
  function patchWebGLTextureUnits(app){
    try {
      var r = app && app.renderer, tex = r && r.texture, gl = (r && r.gl) || (tex && tex._gl);
      if (!tex || !gl || typeof tex.bind !== "function" || !PIXI.Texture || !PIXI.Texture.EMPTY || !PIXI.Texture.EMPTY.source) return;
      var fillAll = function(glCtx){
        try {
          var g = glCtx || r.gl || tex._gl;
          if (!g || !tex._gl || !tex._renderer || (typeof g.isContextLost === "function" && g.isContextLost())) return;
          var lim = r.limits || {};
          var rawMax = Math.max(
            lim.maxTextures || 0,
            lim.maxBatchableTextures || 0,
            (typeof g.getParameter === "function" ? (g.getParameter(g.MAX_TEXTURE_IMAGE_UNITS) || 0) : 0),
            16
          );
          var maxU = Math.min(32, Math.max(16, rawMax | 0));
          var bound = tex._boundTextures;
          for (var u = 0; u < maxU; u++){
            if (!bound || !bound[u]) tex.bind(PIXI.Texture.EMPTY, u);
          }
        } catch (e){ console.warn("patchWebGLTextureUnits.fillAll:", e && e.message); }
      };
      fillAll(gl);
      if (!tex._pgPatchedUnits){
        if (typeof tex.contextChange === "function"){
          var origCC = tex.contextChange.bind(tex);
          tex.contextChange = function(newGl){
            var res = origCC(newGl);
            fillAll(newGl);
            return res;
          };
        }
        if (typeof tex.unbind === "function"){
          var origUnbind = tex.unbind.bind(tex);
          tex.unbind = function(t){
            var res = origUnbind(t);
            try {
              var g = r.gl || tex._gl;
              if (!g || !tex._gl || !tex._renderer || (typeof g.isContextLost === "function" && g.isContextLost())) return res;
              if (!t || t === PIXI.Texture.EMPTY || (t.source === PIXI.Texture.EMPTY.source)) return res;
              var bound = tex._boundTextures;
              if (bound){
                var lim = Math.min(32, bound.length);
                for (var s = 0; s < lim; s++){
                  if (!bound[s]) tex.bind(PIXI.Texture.EMPTY, s);
                }
              }
            } catch (e){ console.warn("patchWebGLTextureUnits.unbind:", e && e.message); }
            return res;
          };
        }
        tex._pgPatchedUnits = true;
      }
    } catch (e){ console.warn("patchWebGLTextureUnits:", e && e.message); }
  }

  async function init(){
    var app = new PIXI.Application();
    // NITIDEZ (2026-12-22, Opciones › Pantalla › Calidad gráfica): el lienzo a la densidad real de la pantalla con tope
    // (antes siempre 1: en un teléfono de densidad 2.75 el navegador estiraba la imagen). Al empezar cada pelea se ajusta
    // con data/config.json (gfxSetup); aquí, con los valores de fábrica de engine/pg_quality.js.
    await app.init({ background:"#0f0b16", resizeTo:window, antialias:false, roundPixels:true, resolution: gfxBootRes(), autoDensity: true });
    patchWebGLTextureUnits(app);
    document.getElementById("game").appendChild(app.canvas);
    G.app = app;

    G.cfgBase = await (await fetch("data/config.json",{cache:"no-store"})).json();
    G.roster = await (await fetch("data/roster.json",{cache:"no-store"})).json();
    G.stages = await (await fetch("data/stages.json",{cache:"no-store"})).json();   // escenarios (§4.6): motor e interfaz leen lo mismo
    G.campaigns = await (await fetch("data/campaigns.json",{cache:"no-store"})).json();   // Arcade 1v1 y 3v3 (datos, no código)
    // historia entre combates (data/story.json) y cinemáticas individuales de los 33 luchadores (data/fighter_cinematics.json).
    try { G.story = await (await fetch("data/story.json",{cache:"no-store"})).json(); } catch (e){ G.story = null; console.warn("Historia no disponible: " + e.message); }
    try { G.fighterCines = await (await fetch("data/fighter_cinematics.json",{cache:"no-store"})).json(); } catch (e){ G.fighterCines = null; console.warn("Cinemáticas de luchadores no disponibles: " + e.message); }
    try { G.activationTaunts = await (await fetch("data/activation_taunts.json",{cache:"no-store"})).json(); } catch (e){ G.activationTaunts = null; console.warn("Burlas de activación no disponibles: " + e.message); }

    // audio: sincronizar con opciones guardadas
    if (global.PGAudio){ PGAudio.init(G.cfgBase.audio); PGAudio.setVolume(PGStore.get("volume")); PGAudio.setMusicVolume(PGStore.get("musicVolume")); PGAudio.setMuted(PGStore.get("muted")); }

    // fuentes de la interfaz/HUD antes de crear textos PIXI (si fallan se usa la fuente del sistema y se avisa)
    if (document.fonts && document.fonts.load){
      await Promise.all(['700 32px "Heros Cn"','400 16px "Inter PG"','600 16px "Inter PG"','800 16px "Inter PG"'].map(function(f){ return document.fonts.load(f); }))
        .catch(function(e){ console.warn("Fuentes del juego no disponibles, se usa la del sistema: " + e.message); });
    }
    app.ticker.stop();          // el reloj de Pixi no se usa: el combate dibuja en su propio bucle (startLoop); en menús no se dibuja nada
    G.fe = new PGFrontend(document.getElementById("ui"), { roster:G.roster, stages:G.stages.stages, campaigns:G.campaigns, fighterCines:G.fighterCines, aiStyles:(G.cfgBase && G.cfgBase.ai) || null, store:window.PGStore, audio:global.PGAudio, emit:onFE, preload:preloadMatch });
    wireGlobalKeys();
    // reanudar audio con el primer gesto (política de autoplay)
    var resume = function(){ if (global.PGAudio) PGAudio.resume(); window.removeEventListener("pointerdown",resume); window.removeEventListener("keydown",resume); };
    window.addEventListener("pointerdown", resume); window.addEventListener("keydown", resume);

    G.fe.title();
    window.__PGGAME = G; window.__READY = true;
  }

  // RETO BLUETOOTH: si el otro teléfono se desconecta o la pelea pierde la sincronía, se corta el combate y se avisa
  if (global.PGNet){
    PGNet.on("state", function(d){ if ((d.state === "closed" || d.state === "error") && G.mode === "net" && G.match){ PGNet.end(); stopMatch(); G.fe.netMenu({ notice: d.state === "error" ? (d.message || "Error de Bluetooth") : (d.bye ? "Tu rival abandonó el reto." : "Se perdió la conexión con tu rival.") }); } });
    PGNet.on("desync", function(d){ if (G.mode === "net" && G.match){ PGNet.close(); stopMatch(); G.fe.netMenu({ notice: "La pelea perdió la sincronía en el cuadro " + d.frame + " y se detuvo. Vuelvan a conectarse." }); } });
  }
  // ---- acciones emitidas por el front-end ----
  function onFE(action, payload){
    if (action==="start") startMatch(payload);
    else if (action==="resume") resumeMatch();
    else if (action==="rematch") rematch();
    else if (action==="stop"){ G.tournament=null; G.arcadeCampaign=null; stopMatch(); }
    else if (action==="optionsChanged") { /* se aplican en el próximo combate */ }
    else if (action==="tournamentStart") tournamentStart(payload);
    else if (action==="tournamentNext") tournamentNextMatch();
    else if (action==="tournamentRetry") tournamentNextMatch();
    else if (action==="arcadeStart") arcadeStart(payload);
    else if (action==="netStart") startMatch(payload);
    else if (action==="netLeave"){ PGNet.end(); stopMatch(); }
    else if (action==="arcadeNext") arcadeNextMatch();
    else if (action==="arcadeRetry") arcadeRetry();
    else if (action==="arcadeEnding") arcadeEnding();
  }

  // ---- ARCADE (campañas en data/campaigns.json: 1v1 y 3v3, con sub-jefa y jefe final) ----
  // Rivales que entran SOLOS (reemplazos, torneo): jugables que no son provisionales ni ocultos.
  function autoPool(){ return G.roster.characters.filter(function(c){ return c.status==="playable" && !c.provisional && !c.hidden; }).map(function(c){ return c.id; }); }
  function copyBattle(b, extra){ var o = { difficulty:b.difficulty, stage:b.stage, boss:!!b.boss, midBoss:!!b.midBoss, tag:b.tag||null,
      mods:b.mods ? { hp:b.mods.hp||1, damage:b.mods.damage||1 } : null, unlocks:b.unlocks||null, memberMods:null };
    // memberMods (Equipos): modificador de UN integrante del equipo rival, por id (el jefe final: solo Garravas con más vida/daño)
    // capítulo de historia de esta batalla: su posición ORIGINAL en data/campaigns.json (no cambia aunque se salten combates)
    var CA = G.campaigns.arcade, n = CA.solo.indexOf(b), kind = "solo"; if (n < 0){ n = CA.teams.indexOf(b); kind = "teams"; }
    o.storyKey = n >= 0 ? kind + "." + n : null;
    if (b.memberMods){ o.memberMods = {}; Object.keys(b.memberMods).forEach(function(id){ var x = b.memberMods[id] || {};
      o.memberMods[resolveAlias(id)] = { hp:x.hp||1, damage:x.damage||1 }; }); }
    return Object.assign(o, extra); }
  function arcadeStart(p){
    var C = G.campaigns.arcade;
    if (p && (p.team || p.team1)){
      var yourTeam = (p.team1||[]).map(resolveAlias);
      var available = autoPool().filter(function(id){ return yourTeam.indexOf(id) < 0; });
      var battles = [];
      C.teams.forEach(function(b){
        var opp = b.opponentTeam.map(resolveAlias);
        // sub-jefe: si está en tu equipo, esa batalla no se juega (no se reemplaza a una sub-jefa por otro con doble vida)
        if (b.midBoss && opp.some(function(id){ return yourTeam.indexOf(id) >= 0; })) return;
        // el JEFE (integrante con memberMods) nunca se reemplaza: si también está en tu equipo se pelea el espejo
        var keep = b.memberMods ? Object.keys(b.memberMods).map(resolveAlias) : [];
        for (var i=0; i<opp.length; i++){
          if (yourTeam.indexOf(opp[i]) >= 0 && keep.indexOf(opp[i]) < 0){
            var repl = available.find(function(a){ return opp.indexOf(a) < 0; });
            if (repl) opp[i] = repl;
          }
        }
        battles.push(copyBattle(b, { opponentTeam:opp }));
      });
      G.arcadeCampaign = { isTeam:true, yourTeam:yourTeam, yourId:yourTeam[0], battles:battles, idx:0, length:battles.length, status:"active" };
      arcadeNextMatch();
      return;
    }
    var you = resolveAlias(p && p.yourId);
    // se salta la batalla cuyo rival eres tú (p. ej. la sub-jefa si ya la juegas), SALVO el jefe final: el Arcade nunca termina
    // sin su jefe; si elegiste a Garravas, el jefe final es el espejo (antes esa batalla desaparecía y el Arcade acababa en Nadia)
    var battles = C.solo.filter(function(b){ return b.boss || resolveAlias(b.opponent) !== you; }).map(function(b){ return copyBattle(b, { opponent:resolveAlias(b.opponent) }); });
    G.arcadeCampaign = { isTeam:false, yourId:you, yourTraje:(p && p.yourTraje) || null, battles:battles, idx:0, length:battles.length, status:"active" };
    arcadeNextMatch();
  }
  // Capítulo de historia que va ANTES de la batalla b (data/story.json), o null. Los de relleno (placeholder) solo se
  // muestran en modo borrador (showPlaceholders o game.html?story=draft). Una vez por combate: no se repite al reintentar.
  function storyBeat(A, b){
    var S = G.story; if (!S || S.enabled === false || !b.storyKey || A.beatShown === A.idx) return null;
    var k = b.storyKey.split("."), T = S.arcade || {}, tbl = T[k[0]]; if (typeof tbl === "string") tbl = T[tbl];
    var beat = tbl && tbl[k[1]]; if (!beat) return null;
    var draft = !!S.showPlaceholders || (global.location && /[?&]story=draft\b/.test(global.location.search || ""));
    if (beat.placeholder && !draft) return null;
    return beat;
  }
  function arcadeNextMatch(){
    var A=G.arcadeCampaign; if(!A || A.idx>=A.length) return;
    var b=A.battles[A.idx], s=G.fe.sel;
    if (A.isTeam){
      s.mode="team"; s.team1=A.yourTeam; s.team2=b.opponentTeam; s.teamVs=false;
    } else {
      s.mode="arcade"; s.p1=A.yourId; s.p2=b.opponent; s.trajes=[A.yourTraje || null, null];
    }
    s.difficulty=b.difficulty; s.stage=b.stage % G.stages.stages.length;
    s.tag="Combate "+(A.idx+1)+" de "+A.length+(b.boss ? " · JEFE FINAL" : b.tag ? " · " + b.tag : "");
    s.track=(b.boss || b.midBoss) ? "boss" : null;
    s.mods=null;   // el rival (lado 1) con la vida/daño de la batalla; en Equipos, además, el de cada integrante (memberMods)
    if (b.mods || (A.isTeam && b.memberMods)){
      var side = { hp:b.mods ? b.mods.hp : 1, damage:b.mods ? b.mods.damage : 1 };
      if (A.isTeam && b.memberMods) side.members = b.opponentTeam.map(function(id){ return b.memberMods[id] || null; });
      s.mods = [ { hp:1, damage:1 }, side ];
    }
    var beat = storyBeat(A, b);
    if (beat && G.fe.storyBeat){ A.beatShown = A.idx; G.fe.storyBeat(beat, function(){ G.fe.vs(); }); }
    else G.fe.vs();
  }
  function arcadeEnding(){
    var A=G.arcadeCampaign; if(!A || A.status!=="won") return;
    if (global.PGAudio){ PGAudio.sfx("boss"); PGAudio.music("menu"); }
    G.fe.campaignEnding({ yourId:A.yourId, yourTeam:A.yourTeam, isTeam:!!A.isTeam, length:A.length });
  }
  function arcadeRetry(){
    var A=G.arcadeCampaign; if(!A) return;
    if (A.status==="won") A.idx=A.length-1;
    A.status="active"; arcadeNextMatch();
  }

  // ---- TORNEO (escalera arcade) ----
  function resolveAlias(id){ var a=G.roster.aliases||{}; return a[id]||id; }
  function tournamentStart(p){
    var playable = autoPool();   // los rivales del torneo salen solos: nunca provisionales ni ocultos
    if (p && (p.team || p.team1)){
      var yourTeam = (p.team1||[]).map(resolveAlias);
      var pool = playable.filter(function(id){return yourTeam.indexOf(id)<0;});
      var n = Math.min(p.length||5, 7);
      var opponentTeams = [];
      for (var k=0; k<n; k++){
        for (var i=pool.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=pool[i];pool[i]=pool[j];pool[j]=t; }
        opponentTeams.push(pool.slice(0, 3));
      }
      var difficulties = opponentTeams.map(function(_,i){ return Math.min(3, 1 + Math.floor(i*3/n)); });
      G.tournament = { isTeam:true, yourTeam:yourTeam, yourId:yourTeam[0], opponentTeams:opponentTeams, difficulties:difficulties, idx:0, length:n };
      G.fe.tournamentLadder(G.tournament);
      return;
    }
    var you = resolveAlias(p.yourId);
    var pool = playable.filter(function(id){return id!==you;});
    // barajar determinista-suficiente (es presentación, no simulación)
    for (var i=pool.length-1;i>0;i--){ var j=Math.floor(Math.random()*(i+1)); var t=pool[i];pool[i]=pool[j];pool[j]=t; }
    var n = Math.min(p.length, Math.max(1, pool.length));
    var opponents = pool.slice(0,n);
    var difficulties = opponents.map(function(_,i){ return Math.min(3, 1 + Math.floor(i*3/n)); });
    G.tournament = { isTeam:false, yourId:you, opponents:opponents, difficulties:difficulties, idx:0, length:n };
    G.fe.tournamentLadder(G.tournament);
  }
  // cada combate del torneo pasa por su cinemática propia (apertura / gran final) y la pantalla VS
  function tournamentNextMatch(){
    var T=G.tournament; if(!T) return;
    var s=G.fe.sel;
    var oppId = T.isTeam ? T.opponentTeams[T.idx][0] : T.opponents[T.idx];
    var isFinal = T.idx === T.length - 1 && T.length > 1;
    if (T.isTeam){
      s.mode="team"; s.team1=T.yourTeam; s.team2=T.opponentTeams[T.idx]; s.teamVs=false;
    } else {
      s.mode="arcade"; s.p1=T.yourId; s.p2=oppId; s.trajes=null;
    }
    s.difficulty=T.difficulties[T.idx]; s.stage=(T.idx % G.stages.stages.length);
    s.tag = isFinal ? ("GRAN FINAL · Combate " + (T.idx+1) + " de " + T.length) : ("Torneo · Combate " + (T.idx+1) + " de " + T.length);
    s.track = isFinal ? "boss" : null; s.mods=null;
    if (T.idx === 0 && !T.introShown && G.fe.fighterCinematic){
      T.introShown = true;
      G.fe.fighterCinematic(T.yourId, { mode:"intro", rivalId:oppId, label:"APERTURA DEL TORNEO" }, function(){ G.fe.vs(); });
    } else if (isFinal && !T.finalShown && G.fe.fighterCinematic){
      T.finalShown = true;
      G.fe.fighterCinematic(T.yourId, { mode:"final", rivalId:oppId, label:"GRAN FINAL DEL TORNEO" }, function(){ G.fe.vs(); });
    } else {
      G.fe.vs();
    }
  }

  function buildConfig(){
    var c = JSON.parse(JSON.stringify(G.cfgBase));
    c.timing.roundsToWin = PGStore.get("roundsToWin");
    c.timing.roundTime  = PGStore.get("roundTime");
    return c;
  }
  // reglas del MODO sobre la configuración. Antes solo las aplicaba startMatch: "Reiniciar" (o R) en Entrenamiento
  // creaba la partida sin ellas y el maniquí volvía a tener reloj de 99 s y podía caer K.O.
  // opciones del MatchState: equipos (si los hay) y modificadores de la batalla (G.mods, si los hay)
  // ENCUENTRO: ficha de cada luchador con textos que YA existen (roster: nombre y alias; fighter_cinematics: la frase de
  // su expediente; config.ai: su estilo de pelea). Sin datos, ese renglón queda vacío (no se inventa nada).
  function encounterCards(chars, cfg){
    var AI = (cfg && cfg.ai) || {}, FS = AI.fighterStyle || {}, ST = AI.styles || {}, FC = (G.fighterCines && G.fighterCines.fighters) || {};
    return chars.map(function(c, i){ if (!c) return null; var pf = c.perfil || {}, fs = FS[c.id], st = fs && ST[fs.style], fc = FC[c.id];
      return { name: G.names[i] || c.name, alias: pf.alias && pf.alias !== c.name ? pf.alias : "", style: st ? "Estilo: " + st.label : "",
               line: (fc && fc.intro && fc.intro.title) || "" }; });
  }
  // RESPUESTA DE TUS GOLPES (2026-12-22; Opciones › Partida; data/config.json tempo.human): lados que maneja una PERSONA. Sus
  // golpes salen sin la preparación alargada de `tempo`; los de la CPU la conservan (se ven venir). null = todos como antes.
  // Reto Bluetooth: manda el anfitrión (netCfg.quick), y solo si el otro teléfono también la conoce: los dos simulan igual.
  function humans(){
    if (G.mode === "net") return (G.netCfg && G.netCfg.quick) ? [true, true] : null;
    if (PGStore.get("hitResponse") === "slow") return null;
    return [true, G.mode === "versus" || !!G.teamVs];
  }
  function matchOpts(teams){ var o = {}, h = humans(); if (teams) o.teams = teams; if (G.mods) o.mods = G.mods; if (h) o.human = h;
    if (G.mode === "net" && !(G.netCfg && G.netCfg.vestia)) o.vestiaAuto = false;   // Reto contra un teléfono con la versión anterior: Sofi con sus reglas de antes
    return Object.keys(o).length ? o : null; }
  function matchConfig(){
    var cfg = buildConfig();
    if (G.mode==="net" && G.netCfg){ cfg.timing.roundsToWin = G.netCfg.roundsToWin; cfg.timing.roundTime = G.netCfg.roundTime; }   // reglas del anfitrión
    if (G.mode==="training" && cfg.encounter) cfg.encounter.enabled = false;   // Entrenamiento: directo al maniquí
    if (G.mode==="training" && cfg.training){ cfg.timing.roundTime = cfg.training.roundTime; cfg.fighters.minHp = cfg.training.minHp;
      if (cfg.stun) cfg.stun.enabled = !!G.trainDizzy; }   // reloj ∞, sin K.O., mareo solo si se activa en la pausa
    return cfg;
  }

  // Carga TODO lo del combate (datos, atlas, FX) mientras la pantalla VS se presenta. Informa progreso real.
  function stageOf(i){ var L = G.stages.stages; return L[((i|0) % L.length + L.length) % L.length]; }
  // luchadores de una selección: por rondas [p1, p2]; por EQUIPOS los 3 + 3 (en su orden de entrada)
  function teamsOf(sel){ return sel.mode==="team" ? [sel.team1.map(resolveAlias), sel.team2.map(resolveAlias)] : null; }
  function idsOf(sel){ var T = teamsOf(sel); return T ? T[0].concat(T[1]) : [resolveAlias(sel.p1), resolveAlias(sel.p2)]; }
  // TRAJES (roster: trajes[]; tools/integrar_ligero_20261214.py): SOLO VISUAL. sel.trajes = [id del traje de 1P, de 2P] o
  // null. Un traje es otro char.json con el MISMO id, golpes, cajas y tiempos: la simulación no cambia; solo se cargan
  // otras hojas. Equipos y reto Bluetooth van sin traje (el otro teléfono no lo sabría).
  function trajeOf(c, tid){ return (tid && c && c.trajes) ? (c.trajes.find(function(t){ return t.id === tid; }) || null) : null; }
  function trajesOf(sel){
    if (sel.mode==="team" || sel.mode==="net" || !sel.trajes) return [null, null];
    var R = G.roster.characters, ids = [resolveAlias(sel.p1), resolveAlias(sel.p2)];
    return ids.map(function(id, i){ return trajeOf(R.find(function(c){ return c.id === id; }), sel.trajes[i]); });
  }
  function keysOf(sel){ var ids = idsOf(sel), t = trajesOf(sel); return ids.map(function(id, i){ return t[i] ? id + "#" + t[i].id : id; }); }
  function preloadKey(sel){ return [keysOf(sel).join(","), sel.mode==="team" ? "team" : "duo", PGStore.get("fxQuality"), stageOf(sel.stage).id].join("|"); }
  async function preloadMatch(sel, onProgress){
    var key = preloadKey(sel);
    if (G.pre && G.pre.key === key) { if (onProgress) onProgress(1); return G.pre; }
    var byId = {}; G.roster.characters.forEach(function(c){ byId[c.id]=c; });
    var ids = idsOf(sel), keys = keysOf(sel), uniq = keys.filter(function(k, i){ return keys.indexOf(k) === i; });
    var TR = trajesOf(sel), srcOf = function(k){ var i = keys.indexOf(k), id = ids[i]; return (i < 2 && TR[i]) || byId[id]; };
    uniq.forEach(function(k){ if (!byId[k.split("#")[0]]) throw new Error("luchador desconocido: " + k); });
    var done = 0, total = uniq.length*2 + 2; var tick = function(){ done++; if (onProgress) onProgress(done/total); };
    var getDef = function(c){ return fetch(c.dir+c.char,{cache:"no-store"}).then(function(r){ if(!r.ok) throw new Error(c.dir+c.char+" ("+r.status+")"); return r.json(); }); };
    PGLoader.beginUse();      // lo que este combate pida se queda en memoria; lo de combates anteriores se libera al final
    var defs = await Promise.all(uniq.map(function(k){ return getDef(srcOf(k)).then(function(d){ tick(); return d; }); }));
    var hiddenParticleFx = await PGLoader.loadHiddenParticleFx('data/hidden_particle_fx.json');
    defs.forEach(function(d){
      var own = hiddenParticleFx && hiddenParticleFx.characters ? hiddenParticleFx.characters[d.id] : null;
      d.hiddenParticles = own ? Object.assign({}, hiddenParticleFx.defaults || {}, own) : null;
    });
    var loaded = await Promise.all(uniq.map(function(k, i){ return PGLoader.loadGridCharacter(defs[i], srcOf(k).dir).then(function(x){ tick(); return x; }); }));
    var chars = {}; uniq.forEach(function(id, i){ chars[id] = loaded[i]; });   // (los datos no se modifican en juego: un mismo luchador en los dos lados comparte objeto)
    var fx = PGStore.get("fxQuality") === "simple" ? null : await PGLoader.loadFxLibrary("data/fx_library.json", loaded.map(function(x){ return x.def; }));
    tick();
    var stageDef = stageOf(sel.stage), stageTex = await PGLoader.loadStageArt(stageDef);
    tick();
    var freed = PGLoader.releaseUnused();
    if (freed) console.info("Memoria: " + freed + " imágenes de combates anteriores liberadas.");
    var T = teamsOf(sel), a0 = T ? T[0][0] : ids[0], b0 = T ? T[1][0] : ids[1], k0 = T ? a0 : keys[0], k1 = T ? b0 : keys[1];
    G.pre = { key:key, ids:ids, teams:T, byId:byId, chars:chars, c1:byId[a0], c2:byId[b0], p0:chars[k0], p1:chars[k1],
              trajes: T ? null : TR.map(function(t){ return t ? t.id : null; }),
              fx:fx, stageDef:stageDef, stageTex:stageTex };
    return G.pre;
  }

  async function startMatch(sel){
    stopMatch();
    G.mode = sel.mode; G.difficulty = sel.difficulty || PGStore.get("difficulty"); G.stage = sel.stage||0;
    G.track = sel.track || ((sel.tag && sel.tag.indexOf("JEFE FINAL") >= 0) ? "boss" : "fight");
    G.mods = sel.mods || null;   // modificadores de la batalla (sub-jefa: doble vida y daño); los conserva el reinicio
    G.teamVs = !!(sel.mode==="team" && sel.teamVs);     // equipos: rival CPU (por defecto) o jugador 2
    var pre = await preloadMatch(sel);           // instantáneo si la VS ya lo cargó
    var p0 = pre.p0, p1 = pre.p1;
    G.defs = [p0.def, p1.def];
    G.names = [pre.c1.name, pre.c2.name]; G.ids = [pre.c1.id, pre.c2.id]; G.trajes = pre.trajes;
    if (sel.mode === "net"){ G.netCfg = sel.cfg || null; G.names[sel.side] += " (Tú)"; } else G.netCfg = null;
    // EQUIPOS: luchadores ya cargados de cada lado, en orden; el integrante activo lo dice el MatchState (teams[s].cur)
    G.teams = pre.teams ? pre.teams.map(function(ids){ return ids.map(function(id){ return { id:id, name:pre.byId[id].name, ch:pre.chars[id] }; }); }) : null;
    G.teamCur = [0, 0];

    var cfg = matchConfig();
    // RETO BLUETOOTH: la semilla y las reglas las manda el anfitrión (los dos teléfonos simulan exactamente lo mismo)
    G.match = PGSim.createMatch(sel.mode === "net" ? (sel.seed >>> 0) : (Math.random()*1e9)>>>0, cfg, matchOpts(pre.teams));
    if (sel.mode === "net"){ G.netSide = sel.side; PGNet.begin(sel.side); }
    // VELOCIDAD DEL COMBATE: misma simulación, menos pasos por segundo. Reto Bluetooth: la del anfitrión (o 100 % si no la manda)
    G.speed = speedFactor(cfg, sel.mode === "net" ? ((G.netCfg && G.netCfg.gameSpeed) || "100") : PGStore.get("gameSpeed"));
    G.stepMs = STEP_MS / G.speed;
    // SUAVIZADO del dibujo (solo con velocidad < 100 %; config gameSpeed.smooth=false lo apaga): ver lerpApply
    G.smooth = G.speed < 1 && !(cfg.gameSpeed && cfg.gameSpeed.smooth === false);
    G.lerpA = lerpNew(); G.lerpB = lerpNew();
    var gfx = gfxSetup(cfg);   // resolución del lienzo + luz de escenario + sombra de silueta (solo dibujo)
    // FX de sprite: solo las páginas que usan estos dos luchadores + hitsparks genéricos (memoria acotada en Android)
    G.render = new PGRender(G.app, [p0, p1], { gfx: gfx, targetFrameH: (cfg.render&&cfg.render.targetFrameH)||180, stageDef: pre.stageDef, stageTex: pre.stageTex, fx: pre.fx,
      names: G.names, cpu: G.mode==="arcade" || G.mode==="training" || (G.mode==="team" && !G.teamVs), touch: padWanted(), fxK: shakeFactor(), glowK: glowFactor(cfg), timeK: G.speed,
      fxQuality: PGStore.get("fxQuality") || "full", blood: PGStore.get("blood") || "full", teams: G.teams, encounter: encounterCards([pre.c1, pre.c2], cfg),
      activationTaunts: G.activationTaunts });
    G.render.debug = !!PGStore.get("showBoxes");
    if (gfx && global.PGQuality && PGQuality.state) PGQuality.state.rim = !!G.render._rimOn;   // la que de verdad quedó
    // Entrenamiento: medición de ventaja al frame (pg_training.js solo LEE el MatchState)
    G.train = (G.mode==="training" && global.PGTraining) ? PGTraining.create() : null;
    if (G.train) PGTraining.reset(G.train, G.match);
    G.render.training = G.train; G._trainIdle = 0;
    warmUp(null);
    meterSetup();
    if (global.PGAudio){ PGAudio.music(G.track || "fight");
      // ambiente en bucle del escenario (data/sonidos_extra.json; solo presentación): el patio de noche, p. ej.
      if (PGAudio.ambience) PGAudio.ambience(pre.stageDef && pre.stageDef.id || null); }
    resetStats();

    // controles (desengancha los anteriores para no acumular listeners)
    if (G.p1ctl && G.p1ctl.detach) G.p1ctl.detach();
    if (G.p2ctl && G.p2ctl.detach) G.p2ctl.detach();
    G.p1ctl = new PGInput.Controller(G.fe._keymap(1)); G.p1ctl.attachKeyboard(window);     // teclas reasignables (Opciones › Teclas)
    if (global.PGTouch) PGTouch.mount(document.getElementById("pad"), G.p1ctl);
    if (G.mode==="versus" || G.teamVs){ G.p2ctl = new PGInput.Controller(G.fe._keymap(2)); G.p2ctl.attachKeyboard(window); }
    else G.p2ctl = null;

    G.resultShown = false; G.paused = false;
    document.getElementById("topbar").classList.remove("hidden");
    showPad(true);
    startLoop();
  }
  // Hojas de los luchadores en pantalla y de sus efectos a la memoria de video ANTES de pelear (PGLoader.warm): si no, el primer
  // golpe de cada tipo da su tirón al pegar. prev = luchadores que había (relevo de equipo): los que ya no están se sueltan.
  function warmUp(prev){
    if (!G.render || !PGLoader.warm) return;
    var L = PGLoader.matchSources(G.render.chars, G.pre && G.pre.fx, global.PGFx && PGFx.textures ? PGFx.textures() : null), mx = G.cfgBase && G.cfgBase.render ? +G.cfgBase.render.warmMpx : NaN;
    if (prev) PGLoader.cool(PGLoader.matchSources(prev, null), L);
    G.warm = PGLoader.warm(G.app.renderer, L, isFinite(mx) ? mx : 16);
  }
  // MEDIDOR DE RESPUESTA (Opciones › Pantalla, apagado de fábrica; PGQuality.Meter): solo LEE la pelea ya dibujada
  var CAN_HIT = { IDLE:1, WALK_F:1, WALK_B:1, CROUCH:1, JUMP:1 }, HITTING = { ATTACK:1, AIR_ATTACK:1, SPECIAL:1, SUPER:1 };
  function meterSetup(){
    var el = document.getElementById("pg-meter"), on = !!PGStore.get("meter") && !!(global.PGQuality && PGQuality.Meter) && !!G.match;
    if (!on){ G.meter = null; if (el) el.remove(); return; }
    if (!el){ el = document.createElement("div"); el.id = "pg-meter"; document.body.appendChild(el); }
    if (!G.meter){ G.meter = new PGQuality.Meter(); el.textContent = "midiendo…"; }
    G.meterEl = el;
  }
  function meterFrame(ms){
    var m = G.match, f = m && m.fighters[G.mode === "net" ? G.netSide : 0]; if (!f) return;
    if (G.meter.frame(ms, performance.now(), m.phase === "fight" && !m.hitstop && !!CAN_HIT[f.state], !!HITTING[f.state], G.p1ctl ? G.p1ctl.tapAt : 0))
      G.meterEl.textContent = G.meter.text(G.app.renderer.resolution);
  }
  // botones táctiles Especial / Súper / MAX: ¿le alcanza la barra a quien juega en este teléfono?
  G.padCharge = function(){ var m = G.match, s = G.mode === "net" ? G.netSide : 0, f = m && m.fighters[s]; if (f && global.PGTouch) PGTouch.charge(f.meter, m.cfg.meter, PGSim.hiddenReady(f, G.defs[s], m.cfg)); };
  // sacudida de cámara y destellos de pantalla (accesibilidad): preferencia, o "reducir movimiento" del sistema
  function shakeFactor(){
    var v = PGStore.get("shake");
    if (v == null) v = (global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches) ? "soft" : "full";
    return v === "off" ? 0 : v === "soft" ? 0.45 : 1;
  }
  // "Velocidad del combate" (Opciones › Partida): factor del ritmo real; niveles en data/config.json gameSpeed
  function speedFactor(cfg, v){
    var g = cfg && cfg.gameSpeed, L = (g && g.levels) || { "100": 1, "90": 0.9, "80": 0.8 };
    if (L[v] == null) v = (g && g.default) || "80";
    var k = +L[v]; return (isFinite(k) && k > 0) ? Math.max(0.5, Math.min(1, k)) : 1;
  }
  // CALIDAD GRÁFICA (Opciones › Pantalla; engine/pg_quality.js, data/config.json render.quality). Solo dibujo: la
  // simulación, la red y la huella no la ven. AUTOMÁTICA (de fábrica, G.qAuto): empieza en lo más barato y solo sube si el
  // teléfono demuestra en la presentación de la ronda que le sobra. Alta/Media: la red de seguridad (G.qGov) baja escalones
  // si el combate no aguanta y regresa si no sirvió; nunca sube sola. En las dos, lo aprendido pasa de pelea en pelea
  // (G.qSess) y se guarda en el teléfono (PGQuality.remember; caduca, y elegir otra vez el nivel lo olvida). Estado para
  // ?diag=1 y para el medidor de respuesta: PGQuality.state.
  function gfxBootRes(){
    if (!global.PGQuality) return 1;
    var dpr = global.devicePixelRatio || 1, lad = PGQuality.ladder(null, dpr);
    return lad[PGQuality.startIndex(null, PGStore.get("gfx"), dpr)].res;
  }
  function gfxStore(){ try { return global.localStorage || null; } catch (e) { return null; } }
  function gfxSetup(cfg){
    G.qGov = G.qAuto = null; if (!global.PGQuality) return null;
    var Q = PGQuality, lv = Q.level(cfg, PGStore.get("gfx")), dpr = global.devicePixelRatio || 1, lad = Q.ladder(cfg, dpr);
    var start = Q.startIndex(cfg, lv, dpr), S = G.qSess, au = Q.isAuto(cfg, lv);
    if (S && S.level === lv && S.n === lad.length && S.dpr === dpr && S.resets === Q.resetCount()){
      if (G.qLog && G.qLog.length) S.log = S.log.concat(G.qLog).slice(-12);     // lo de la pelea anterior
    } else {
      var M = Q.recall(gfxStore(), cfg, lv, dpr, lad, Date.now());
      S = G.qSess = { level: lv, n: lad.length, dpr: dpr, resets: Q.resetCount(), idx: !M ? start : au ? M.idx : Math.max(start, M.idx),
                      locked: !!(M && M.mode === "locked"), log: [], from: M ? "recordado" : "nuevo",
                      ceil: M ? M.ceil : 0, fails: {}, drops: 0, fps: 0 };      // esta línea: solo Automática (PGQuality.Auto)
    }
    G.qLad = lad;
    if (au) G.qAuto = new Q.Auto(cfg, lad, S); else G.qGov = new Q.Governor(cfg, lad.length, S.idx, S.locked ? "locked" : "watch");
    G.qLog = (G.qAuto || G.qGov).log;
    gfxRes(lad[S.idx].res); gfxState(lad[S.idx].rim);
    return { cfg: cfg, rim: lad[S.idx].rim, sil: Q.silFor(cfg, lv), level: lv };
  }
  function gfxRes(res){ var r = G.app && G.app.renderer; if (r && r.resolution !== res) r.resize(r.width, r.height, res); }
  function gfxState(rim, idx, k){
    var S = G.qSess, Q = G.qGov || G.qAuto, r = G.app && G.app.renderer; if (!S || !Q) return;
    PGQuality.state = { level: S.level, res: r ? r.resolution : null, rim: !!rim, mode: Q.mode, idx: idx == null ? S.idx : idx, n: S.n, from: S.from, k: k || 1, log: S.log.concat(Q.log) };
  }
  // otro escalón: resolución (×k mientras Automática prueba) y luz de escenario YA (los textos del HUD se rehacen solos)
  function gfxStep(idx, k){
    var st = G.qLad && G.qLad[idx]; if (!st) return;
    gfxRes(k > 1 ? Math.round(st.res * k * 100) / 100 : st.res);
    var rim = (G.render && G.render.setRim) ? G.render.setRim(st.rim) : false;
    gfxState(rim, idx, k); gfxSync();
  }
  // Cada cuadro, ANTES de simular y dibujar: cambiar la resolución vacía el lienzo, así que el cambio se dibuja en el mismo
  // cuadro. Solo cuadros de pelea en curso (ni pausa ni resultados). Automática prueba a subir en la presentación de la ronda;
  // en el Reto Bluetooth no (si este teléfono se atrasa, el otro lo espera): ahí solo vigila.
  function gfxFeed(frameMs){
    if (G.paused || G.resultShown) return;
    if (G.qAuto){
      var m = G.match, calm = (m && m.phase === "intro" && G.mode !== "net") ? m.phaseT * (G.stepMs || STEP_MS) : 0, r = G.qAuto.feed(frameMs, calm);
      if (r) gfxStep(r.idx, r.k); else gfxSync();
    } else if (G.qGov){ var qn = G.qGov.feed(frameMs); if (qn >= 0) gfxStep(qn); else gfxSync(); }
  }
  // lo COMPROBADO por la red pasa a la sesión y al teléfono, solo cuando cambia (se llama cada cuadro: sin basura)
  function gfxSync(){
    var A = G.qAuto, Q = G.qGov, S = G.qSess; if (!S) return;
    if (A){
      if (PGQuality.state && PGQuality.state.mode !== A.mode) PGQuality.state.mode = A.mode;
      if (A.dirty){ A.dirty = false; PGQuality.remember(gfxStore(), S.level, S.dpr, G.qLad, S.idx, "watch", Date.now(), S.ceil); }
      return;
    }
    if (!Q) return;
    var lk = Q.mode === "locked";
    if (S.idx === Q.ok && S.locked === lk){ if (PGQuality.state && PGQuality.state.mode !== Q.mode) PGQuality.state.mode = Q.mode; return; }
    S.idx = Q.ok; S.locked = lk;
    PGQuality.remember(gfxStore(), S.level, S.dpr, G.qLad, S.idx, lk ? "locked" : "watch", Date.now());
    if (PGQuality.state){ PGQuality.state.mode = Q.mode; PGQuality.state.log = S.log.concat(Q.log); }
  }
  // "Resplandores" (Opciones › Pantalla): factor de dibujo de auras/halos/destellos; niveles en data/config.json render.glow
  function glowFactor(cfg){
    var g = cfg && cfg.render && cfg.render.glow, L = (g && g.levels) || { full: 1, low: 0.6, min: 0.3 };
    var v = PGStore.get("glow"); if (L[v] == null) v = (g && g.default) || "low";
    var k = +L[v]; return isFinite(k) ? Math.max(0, Math.min(1, k)) : 1;
  }
  // controles táctiles: Automático (solo pantallas táctiles) / Siempre / Ocultos
  // ¿se muestran los controles táctiles? (preferencia "auto" = solo con puntero grueso, p.ej. teléfonos)
  function padWanted(){ return !!(global.PGTouch && PGTouch.wanted()); }
  function showPad(on){ document.getElementById("pad").classList.toggle("hidden", !(on && padWanted())); applySafe(); }
  // pantalla "despejada" (por defecto): la arena va entre los controles táctiles; "inmersiva": pantalla completa con los
  // controles encima. Sin controles visibles, siempre pantalla completa.
  function applySafe(){
    if (!G.render || !G.render.setSafe) return;
    // con controles táctiles en uso, la arena conserva su lugar también en la pausa (antes saltaba a pantalla completa)
    var shown = padWanted() && !!G.match;
    var ins = (shown && PGStore.get("touchArena") !== "immersive" && global.PGTouch) ? PGTouch.insets() : { l: 0, r: 0 };
    G.render.setSafe(ins.l, ins.r);
  }
  window.addEventListener("pgtouch:insets", applySafe);
  // ---- estadísticas REALES del combate (para la pantalla de resultados) ----
  function resetStats(){ G.stats = [ {damage:0,maxCombo:0,specials:0,throws:0}, {damage:0,maxCombo:0,specials:0,throws:0} ]; G._prevHp=null; G._prevSt=["",""]; }
  function trackStats(m){
    var S = G.stats; if (!S) return;
    var h0 = m.fighters[0].hp, h1 = m.fighters[1].hp, P = G._prevHp;     // (sin arreglo nuevo por paso)
    if (P){
      if (P[1] - h1 > 0) S[0].damage += P[1] - h1;      // daño que cada uno le hizo al rival
      if (P[0] - h0 > 0) S[1].damage += P[0] - h0;
      // vibración al recibir golpes (jugador 1)
      var got = P[0] - h0;
      // en el APK vibra el puente nativo por evento (PGAudio); aquí solo el navegador, para no vibrar dos veces
      if (got > 0 && PGStore.get("vibrate") && navigator.vibrate && !global.AndroidBridge) navigator.vibrate(Math.min(60, 12 + got*2));
      P[0] = h0; P[1] = h1;
    } else G._prevHp = [h0, h1];
    for (var j=0;j<2;j++){ var f = m.fighters[j];
      if (f.comboCount > S[j].maxCombo) S[j].maxCombo = f.comboCount;
      if ((f.state==="SPECIAL"||f.state==="SUPER") && G._prevSt[j]!==f.state) S[j].specials++;
      if (f.state==="THROW" && G._prevSt[j]!=="THROW") S[j].throws++;
      G._prevSt[j] = f.state; }
  }

  // ORDEN DE UN CUADRO (2026-12-22b): calidad → pasos de simulación → escena → DIBUJO, todo en la misma vuelta. Antes dibujaba el
  // reloj propio de Pixi, que corría ANTES que este bucle: la pantalla enseñaba siempre el cuadro anterior (1 cuadro tarde,
  // 16.7 ms a 60 cuadros/s; más si el teléfono va lento). Medido en qa/runs/2026-12-22b/orden.txt.
  function startLoop(){
    if (G.running) return;
    G.running = true; G.acc = 0; G.last = performance.now();
    var loop = function(now){
      if (!G.running){ return; }
      G.rafId = requestAnimationFrame(loop);
      var frameMs = now - G.last;
      gfxFeed(frameMs);
      if (!G.paused){
        G.acc += now - G.last;
        var steps = 0;
        var stepMs = G.stepMs || STEP_MS;
        while (G.acc >= stepMs && steps < MAX_STEPS){
          if (G.smooth) lerpBegin(G.lerpB, G.match);
          if (simStep() === false){ G.acc = Math.min(G.acc, stepMs * 2); break; }   // RETO BLUETOOTH: falta la entrada del rival
          if (G.smooth){ var lt = G.lerpA; G.lerpA = G.lerpB; G.lerpB = lt; lerpCommit(G.lerpA, G.match); }
          G.acc -= stepMs; steps++; }
        if (steps === MAX_STEPS) G.acc = 0;
      } else { G.last = now; }
      G.last = now;
      if (G.render){
        var lu = G.smooth ? lerpApply(G.lerpA, G.match, G.acc / (G.stepMs || STEP_MS)) : 0;
        try { G.render.render(G.match); } finally { if (lu) lerpRestore(G.lerpA); }   // la simulación recupera sus valores EXACTOS
        G.app.render();
        if (G.meter && !G.paused) meterFrame(frameMs);
        if (G.padCharge) G.padCharge();
      }
      checkOver();
    };
    G.rafId = requestAnimationFrame(loop);
  }

  // SUAVIZADO DEL DIBUJO (velocidad < 100 %). A 80 % hay 48 pasos/s y la pantalla pinta 60 cuadros/s: 1 de cada 5 cuadros
  // repetía la posición (tirón al caminar o saltar). Aquí se dibuja ENTRE el paso anterior y el actual según el tiempo
  // acumulado (a = acc/paso). Solo posiciones: luchadores x/y, proyectiles x/y y la cámara de la simulación (x/y/zoom).
  // Los valores se cambian justo antes de dibujar y se devuelven EXACTOS justo después: simulación, IA, red y huella no cambian.
  // Costo: lo dibujado va hasta 1 paso atrás de la simulación (≤ 21 ms a 80 %). TODO: VERIFICAR jugando en Android.
  var LERP_MAX = 64;   // px en un paso: más que eso es un salto real (teletransporte, acomodo) y se dibuja tal cual
  function lerpNew(){ return { m: null, n: 0, tn: 0, round: 0, o: [], k: [], p: [], c: [], s: [] }; }
  function lerpPut(L, n, o, k){ if (o && typeof o[k] === "number"){ L.o[n] = o; L.k[n] = k; L.p[n] = o[k]; return n + 1; } return n; }
  function lerpBegin(L, m){   // antes de un paso: valores "anteriores" (en el búfer de reserva; el activo queda intacto)
    var n = 0, F = (m && m.fighters) || [], cam = m && m.camera, P = (m && m.projectiles) || [], i;
    for (i = 0; i < F.length; i++){ n = lerpPut(L, n, F[i], "x"); n = lerpPut(L, n, F[i], "y"); n = lerpPut(L, n, F[i], "rot"); }
    if (cam){ n = lerpPut(L, n, cam, "x"); n = lerpPut(L, n, cam, "y"); n = lerpPut(L, n, cam, "zoom");
      if (cam.f){ n = lerpPut(L, n, cam.f, "x"); n = lerpPut(L, n, cam.f, "y"); n = lerpPut(L, n, cam.f, "zoom"); } }
    for (i = 0; i < P.length; i++){ n = lerpPut(L, n, P[i], "x"); n = lerpPut(L, n, P[i], "y"); }
    L.tn = n; L.round = m ? m.round : 0;
  }
  function lerpCommit(L, m){  // después de un paso que SÍ ocurrió: valores "actuales". Cambio de ronda = sin mezcla
    L.m = m; if (!m || m.round !== L.round){ L.n = 0; return; }
    for (var i = 0; i < L.tn; i++){ L.c[i] = L.o[i][L.k[i]]; L.s[i] = 0; }
    L.n = L.tn;
  }
  function lerpApply(L, m, a){   // pone la posición intermedia; devuelve cuántos valores cambió (0 = nada que restaurar)
    if (!L || L.m !== m || !L.n) return 0;
    a = !(a > 0) ? 0 : a > 1 ? 1 : a;
    var used = 0;
    for (var i = 0; i < L.n; i++){ var o = L.o[i], k = L.k[i], c = L.c[i], d = c - L.p[i];
      // solo si nadie lo movió fuera del paso (p. ej. reinicio de Entrenamiento en pausa) y no es un salto real
      if (o[k] !== c || d === 0 || !(d <= LERP_MAX && d >= -LERP_MAX)){ L.s[i] = 0; continue; }
      o[k] = L.p[i] + d * a; L.s[i] = 1; used++; }
    return used;
  }
  function lerpRestore(L){ for (var i = 0; i < L.n; i++) if (L.s[i]){ L.o[i][L.k[i]] = L.c[i]; L.s[i] = 0; } }

  function simStep(){
    var m = G.match; if (!m) return;
    if (G.mode === "net"){   // lockstep: cada teléfono simula todo; solo se intercambian los botones de cada cuadro
      return PGNet.tick(function(){ return mergeInputs(G.p1ctl.snapshot(), global.PGGamepad ? PGGamepad.snapshot(0) : null, 0); },
        function(i0, i1){ PGSim.step(m, G.defs, [i0, i1]); trackStats(m);
          if (m.events.length){ if (global.PGAudio) PGAudio.events(m.events, m, G.defs); m.events.length = 0; }
          if (global.PGAudio && PGAudio.watch) PGAudio.watch(m, G.defs); }, m);
    }
    // P1
    var in0 = mergeInputs(G.p1ctl.snapshot(), global.PGGamepad?PGGamepad.snapshot(0):null, 0);
    // P2
    var in1;
    if (G.mode==="versus" || G.teamVs) in1 = mergeInputs(G.p2ctl?G.p2ctl.snapshot():null, global.PGGamepad?PGGamepad.snapshot(1):null, 1);
    else if (G.mode==="training") in1 = dummyInput(m);
    else in1 = PGAI.decide(m, m.fighters[1], m.fighters[0], G.difficulty, G.defs[1]);
    PGSim.step(m, G.defs, [in0, in1]);
    if (m.teams) syncTeams(m);
    if (G.train) trainingStep(m);
    trackStats(m);
    if (m.events.length){ if (global.PGAudio) PGAudio.events(m.events, m, G.defs); m.events.length = 0; }
    if (global.PGAudio && PGAudio.watch) PGAudio.watch(m, G.defs);   // voces/anunciador: solo LEE el estado (presentación)
  }

  // EQUIPOS: cuando la simulación hace entrar al siguiente integrante (al terminar el K.O.), el orquestador cambia los
  // datos que le pasa al simulador y el luchador que dibuja el render. El simulador no conoce atlas: solo ids y orden.
  function syncTeams(m){
    var prev = null;
    for (var s = 0; s < 2; s++){ var cur = m.teams[s].cur; if (cur === G.teamCur[s]) continue;
      if (!prev && G.render) prev = G.render.chars.slice();
      var mem = G.teams[s][cur]; G.teamCur[s] = cur; G.defs[s] = mem.ch.def; G.names[s] = mem.name; G.ids[s] = mem.id;
      if (G.render) G.render.setFighter(s, mem.ch, mem.name); }
    if (prev) warmUp(prev);
  }
  function checkOver(){
    var m = G.match; if (!m || !m.over || G.resultShown) return;
    // esperar a que termine el congelamiento del K.O. final antes de mostrar resultados
    if (m.phase==="ko" && m.phaseT>0) return;
    G.resultShown = true;
    var w = m.winner;
    if (G.mode==="net"){   // RETO BLUETOOTH: resultado y de vuelta a la sala (la conexión sigue abierta para la revancha)
      var st = PGNet.stats(), you = G.netSide, nm = G.names.slice();
      PGNet.end(); stopMatch();
      G.fe.netLobby({ result: { winner: w, you: you, wins: m.wins.slice(), names: nm, frames: st ? st.frame : 0, stalls: st ? st.stalls : 0, desync: st ? st.desync : -1 } });
      return;
    }
    // CAMPAÑA ARCADE: el jugador es el lado 0; conserva el estado entre combates
    if (G.arcadeCampaign){
      var A=G.arcadeCampaign, battle=A.battles[A.idx], campaignData={ index:A.idx, total:A.length, boss:!!(battle&&battle.boss), opponent:battle&&(battle.opponent || (battle.opponentTeam&&battle.opponentTeam[0])), complete:false };
      if (w===0){
        // DESBLOQUEO: ganarle a una batalla con `unlocks` (datos) deja a ese personaje seleccionable en este dispositivo
        if (battle && battle.unlocks && !PGStore.isUnlocked(battle.unlocks)){
          PGStore.unlock(battle.unlocks);
          var uc = G.roster.characters.find(function(c){ return c.id===battle.unlocks; });
          campaignData.unlocked = { id:battle.unlocks, name:uc ? uc.name : battle.unlocks };
        }
        A.idx++;
        if (A.idx>=A.length){ A.status="won"; campaignData.complete=true; campaignData.status="won"; }
        else { campaignData.status="next"; campaignData.nextOpponent=A.isTeam ? A.battles[A.idx].opponentTeam[0] : A.battles[A.idx].opponent; campaignData.nextBoss=!!A.battles[A.idx].boss; }
      } else { campaignData.status="retry"; }
      var arcadeNames=[nameOf(G.defs[0]),nameOf(G.defs[1])], arcadeStats=G.stats;
      var teams = m.teams ? m.teams.map(function(T){ return { ids:T.ids.slice(), status:T.status.slice() }; }) : null;
      stopMatch();
      G.fe.results({ winner:w, winnerName:(w<0?null:arcadeNames[w]), wins:m.wins, names:arcadeNames, ids:G.ids, stats:arcadeStats,
        teams:teams, teamVs:false, modeName:A.isTeam ? "Arcade (Equipos)" : "Arcade", campaign:campaignData, yourId:A.yourId, yourTeam:A.yourTeam });
      return;
    }
    // TORNEO: el jugador es el lado 0; avanzar o eliminar
    if (G.tournament){
      var T=G.tournament;
      var teams = m.teams ? m.teams.map(function(X){ return { ids:X.ids.slice(), status:X.status.slice() }; }) : null;
      if (w===0){ // ganó el combate
        T.idx++;
        if (T.idx>=T.length){
          var champData = { yourId:T.yourId, yourTeam:T.yourTeam, isTeam:!!T.isTeam, length:T.length, teams:teams };
          stopMatch(); G.tournament=null;
          if (G.fe.fighterCinematic){
            G.fe.fighterCinematic(champData.yourId, { mode:"ending", length:champData.length }, function(){ G.fe.tournamentChampion(champData); });
          } else { G.fe.tournamentChampion(champData); }
        }
        else { stopMatch(); G.fe.tournamentLadder(T); }
      } else { // perdió o empate = eliminado
        var byId=T.isTeam ? (T.opponentTeams[T.idx] && T.opponentTeams[T.idx][0]) : T.opponents[T.idx];
        var oppTeam = T.isTeam ? T.opponentTeams[T.idx] : null;
        var idx=T.idx; var len=T.length; stopMatch();
        G.fe.tournamentGameOver({ byId:byId, oppTeam:oppTeam, isTeam:!!T.isTeam, idx:idx, length:len });
      }
      return;
    }
    var names = [ nameOf(G.defs[0]), nameOf(G.defs[1]) ];
    var stats = G.stats, teams = m.teams ? m.teams.map(function(T){ return { ids:T.ids.slice(), status:T.status.slice() }; }) : null;
    var lastSel = m.teams ? { mode:"team", team1:m.teams[0].ids.slice(), team2:m.teams[1].ids.slice(), teamVs:G.teamVs, difficulty:G.difficulty, stage:G.stage }
                          : { mode:G.mode, p1:G.ids[0], p2:G.ids[1], trajes:G.trajes || null, difficulty:G.difficulty, stage:G.stage };
    stopMatch();
    G.fe.results({ winner: w, winnerName: (w<0?null:names[w]), wins: m.wins, names: names, ids: G.ids, stats: stats, teams: teams, teamVs: G.teamVs,
                   modeName: { arcade:"Arcade", versus:"Versus", training:"Entrenamiento", team:"Equipos" }[G.mode] || "" });
    G.lastSel = lastSel;
  }
  function nameOf(def){ var c = G.roster.characters.find(function(x){ return x.id===def.id; }); return c?c.name:(def.displayName||def.id); }

  function resumeMatch(){ if (!G.match) return; G.paused=false;
    if (global.PGTouch && G.p1ctl) PGTouch.mount(document.getElementById("pad"), G.p1ctl);   // aplica lo cambiado en Opciones › Controles
    if (global.PGAudio) PGAudio.music(G.track || "fight"); document.getElementById("topbar").classList.remove("hidden"); showPad(true);
    meterSetup(); }
  // en el RETO BLUETOOTH no se congela la pelea (el otro teléfono seguiría esperando): se ofrece seguir o abandonar
  function pauseMatch(){ if (!G.running || G.resultShown) return; if (G.mode==="net"){ G.fe.netPause(); return; } G.paused=true; showPad(false); G.fe.pause(); }
  function rematch(){
    if (!G.match){ if (G.lastSel) return startMatch(G.lastSel); return; }   // desde Resultados el combate ya se cerró
    var T = G.match.teams;   // equipos: la revancha empieza otra vez con los primeros de cada equipo
    G.match = PGSim.createMatch((Math.random()*1e9)>>>0, matchConfig(), matchOpts(T ? T.map(function(x){ return x.ids; }) : null));
    if (T) syncTeamsReset();
    G.resultShown=false; G.paused=false; resetStats(); G._trainIdle = 0;
    document.getElementById("topbar").classList.remove("hidden"); showPad(true);
    if (!G.running) startLoop();
  }
  function syncTeamsReset(){
    var prev = G.render ? G.render.chars.slice() : null;
    for (var s = 0; s < 2; s++){ var mem = G.teams[s][0]; G.teamCur[s] = 0; G.defs[s] = mem.ch.def; G.names[s] = mem.name; G.ids[s] = mem.id;
      if (G.render) G.render.setFighter(s, mem.ch, mem.name); }
    if (prev) warmUp(prev);
  }
  function stopMatch(){
    G.running=false; G.paused=false; if (G.rafId) cancelAnimationFrame(G.rafId);
    if (G.render){ G.render.destroy(); G.render=null; }
    if (G.p1ctl && G.p1ctl.detach) G.p1ctl.detach();
    if (G.p2ctl && G.p2ctl.detach) G.p2ctl.detach();
    G.p1ctl=null; G.p2ctl=null;
    G.match=null; G.meter=null; meterSetup();
    if (global.PGAudio && PGAudio.ambience) PGAudio.ambience(null);
    document.getElementById("topbar").classList.add("hidden");
    showPad(false);
  }


  function wireGlobalKeys(){
    document.addEventListener("keydown", function(e){
      if (G.fe && G.fe.isCapturing && G.fe.isCapturing()) return;   // Opciones › Teclas está esperando una tecla
      var k = e.key.toLowerCase();
      // Mute: siempre disponible
      if (k==="m"){ var mu=!PGStore.get("muted"); PGStore.set("muted",mu); if (global.PGAudio) PGAudio.setMuted(mu); return; }
      // --- navegación de MENÚ cuando el overlay está visible ---
      if (G.fe && G.fe.isVisible()){
        if (k==="arrowup"){ G.fe.navFocus("up"); e.preventDefault(); }
        else if (k==="arrowdown"){ G.fe.navFocus("down"); e.preventDefault(); }
        else if (k==="arrowleft"){ G.fe.navFocus("left"); e.preventDefault(); }
        else if (k==="arrowright"){ G.fe.navFocus("right"); e.preventDefault(); }
        else if (k==="enter"||k===" "){ G.fe.actFocus(); e.preventDefault(); }
        else if (k==="escape"||k==="backspace"){ G.fe.back(); e.preventDefault(); }
        return;
      }
      // --- hotkeys de COMBATE ---
      if (k==="escape"){ if (G.running && !G.paused && !G.resultShown) pauseMatch(); return; }
      if (!G.running) return;
      if (k==="f" && G.render){ G.render.debug = !G.render.debug; showToast(G.render.debug ? "Cajas de golpe visibles" : "Cajas de golpe ocultas"); }
      if (G.mode==="training"){
        if (k==="b"){ G.infMeter = !G.infMeter; showToast(G.infMeter ? "Barra infinita" : "Barra normal"); }
        if (k==="g"){ G.setDummy(G.dummy+1); showToast("Maniquí: "+DUMMY_LABEL[G.dummy]); }
        if (k==="r") rematch();
      }
    }, true);

    // poller de MENÚ por mando (siempre activo)
    function menuPoll(){
      requestAnimationFrame(menuPoll);
      if (!global.PGGamepad) return;
      // START del mando abre la pausa durante el combate (mismo bucle rAF; antes era un setInterval aparte)
      if (G.running && !G.resultShown && G.fe && !G.fe.isVisible()){ if (PGGamepad.anyStart()) pauseMatch(); return; }
      if (!G.fe || !G.fe.isVisible()) return;
      var s = PGGamepad.menuSnapshot(0); if (!s) return;
      if (s.up) G.fe.navFocus("up"); else if (s.down) G.fe.navFocus("down");
      else if (s.left) G.fe.navFocus("left"); else if (s.right) G.fe.navFocus("right");
      if (s.confirm) G.fe.actFocus(); if (s.back) G.fe.back();
    }
    requestAnimationFrame(menuPoll);

    var db=document.getElementById("btn-debug"); if(db) db.onclick=function(){ if(G.render) G.render.debug=!G.render.debug; };
    var pb=document.getElementById("btn-pause"); if(pb) pb.onclick=function(){ pauseMatch(); };
  }

  // ---- Entrenamiento: medición + recargas (reglas del MODO, fuera de la simulación de combate) ----
  // Tras config.training.refillIdle frames sin intercambio (nadie aturdido), la vida de ambos se rellena; con "barra
  // infinita" (tecla B) la barra de P1 se mantiene llena. Banco de pruebas: no corre en Arcade/Versus/Torneo.
  function trainingStep(m){
    PGTraining.observe(G.train, m);
    var F = m.fighters, free = PGTraining.FREE, idle = (m.cfg.training && m.cfg.training.refillIdle) || 45;
    if (!G.train.on && free[F[0].state] && free[F[1].state]){ if (++G._trainIdle >= idle){ F[0].hp = F[0].maxHp; F[1].hp = F[1].maxHp; } }
    else G._trainIdle = 0;
    if (G.infMeter) F[0].meter = F[0].maxMeter;
  }
  // ---- maniquí de entrenamiento + aviso efímero ----
  var DUMMY_MODES = ["stand","block","crouch","cpu"];
  var DUMMY_LABEL = ["Parado","Bloquea","Agachado","IA"];
  // entradas fijas REUTILIZADAS (antes un objeto nuevo por frame)
  var D_BLOCK = { x:0,down:false,block:true,upPress:false,punchPress:false,kickPress:false,specialPress:false,superPress:false };
  var D_CROUCH = { x:0,down:true,block:false,upPress:false,punchPress:false,kickPress:false,specialPress:false,superPress:false };
  // "Bloquea": se cubre agachado ante golpes y arrojadizos BAJOS y de pie ante el resto (antes solo de pie: los bajos
  // le pegaban y no se podía medir su ventaja en guardia). Es el maniquí del modo práctica: puede mirar el ataque del rival.
  function incomingLow(m){
    var a = m.fighters[0], mv = a.move && G.defs[0].moves[a.move];
    if (mv && mv.guardType === "low") return true;
    var P = m.projectiles; for (var i = 0; i < P.length; i++) if (P[i].owner === 0 && P[i].guardType === "low") return true;
    return false;
  }
  function dummyInput(m){
    switch(DUMMY_MODES[G.dummy]){
      case "block":  D_BLOCK.down = incomingLow(m); return D_BLOCK;
      case "crouch": return D_CROUCH;
      case "cpu":    return PGAI.decide(m, m.fighters[1], m.fighters[0], G.difficulty, G.defs[1]);
      default:       return BLANK;
    }
  }
  // ajustes del entrenamiento (los usa la pausa: así también se cambian en el teléfono, sin teclas G/B)
  G.dummyLabels = DUMMY_LABEL;
  G.setDummy = function(i){ G.dummy = ((i|0) % DUMMY_MODES.length + DUMMY_MODES.length) % DUMMY_MODES.length; };
  G.setTrainDizzy = function(on){ G.trainDizzy = !!on; if (G.match && G.mode==="training" && G.match.cfg.stun) G.match.cfg.stun.enabled = G.trainDizzy; };
  // aviso efímero: la vida del aviso la lleva una animación CSS (sin setTimeout); reiniciarla = quitar clase + reflow
  function showToast(txt){
    var t=document.getElementById("pg-toast");
    if(!t){ t=document.createElement("div"); t.id="pg-toast"; t.setAttribute("role","status"); document.body.appendChild(t); }
    t.textContent=txt; t.classList.remove("show"); void t.offsetWidth; t.classList.add("show");
  }

  window.addEventListener("error", function(e){ window.__PGC_ERR = String(e.message||e.error); });
  init().catch(function(e){ window.__PGC_ERR = String(e&&e.stack||e); window.__READY = true; });
})(window);

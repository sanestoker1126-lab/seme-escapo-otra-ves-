/* QA V94 Zona Cero V42 dentro de Se me escapó como nivel tras La Calzada: candado, tarjeta de desbloqueo, entrada al iframe,
   primeros segundos sin mensaje tapando y vuelta al menú. Uso: node tests/qa_v94_cdp.js [capturas] */
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const ROOT = process.env.QA_ROOT || path.join(__dirname, '..');
const OUT = process.argv[2] || '/tmp/qa-v94';
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.txt': 'text/plain' };
const policyPath = '/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt';
const policySha = crypto.createHash('sha256').update(fs.readFileSync(policyPath)).digest('hex');
const chrome = spawn('/opt/meta-chromium/chrome',
  ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-sandbox',
   '--user-data-dir=/tmp/qa-v94-perfil', '--disable-dev-shm-usage', '--mute-audio','--use-angle=swiftshader','--enable-unsafe-swiftshader',
   '--hatch-webgl-allowed-domains-file=' + policyPath,
   '--hatch-webgl-allowed-domains-sha256=' + policySha],
  { stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'] });
chrome.stdio[3].on('error', () => {}); chrome.stdio[4].on('error', () => {});
let buf = '', nextId = 1; const pending = new Map(); const errors = [];
chrome.stdio[4].on('data', (d) => {
  buf += d.toString();
  let i; while ((i = buf.indexOf('\0')) >= 0) {
    const raw = buf.slice(0, i); buf = buf.slice(i + 1);
    if (!raw) continue;
    let m; try { m = JSON.parse(raw); } catch { continue; }
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
    else if (m.method === 'Fetch.requestPaused') fulfill(m.params);
    else if (m.method === 'Runtime.exceptionThrown') errors.push('exception: ' + (m.params.exceptionDetails.text || '') + ' ' + ((m.params.exceptionDetails.exception || {}).description || ''));
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error')
      errors.push('console: ' + m.params.args.map((a) => a.value || a.description || '').join(' '));
  }
});
let sessionId = null;
function send(method, params = {}, session = true) {
  const id = nextId++;
  const msg = { id, method, params };
  if (session && sessionId) msg.sessionId = sessionId;
  return new Promise((res, rej) => { pending.set(id, { res, rej }); chrome.stdio[3].write(JSON.stringify(msg) + '\0'); });
}
async function fulfill(p) {
  try {
    const u = new URL(p.request.url);
    if (u.hostname !== 'game.local') { await send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }); return; }
    const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      await send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 404, body: '' }); return;
    }
    const body = fs.readFileSync(file).toString('base64');
    await send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: MIME[path.extname(file)] || 'application/octet-stream' }], body });
  } catch (e) { /* la página pudo cerrarse */ }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('evaluate: ' + JSON.stringify(r.exceptionDetails).slice(0, 600) + ' en: ' + expr.slice(0, 160));
  return r.result.value;
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, name), Buffer.from(r.data, 'base64'));
  console.log('captura', name);
}
async function viewport(w, h, dsf) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dsf, mobile: dsf > 1 });
  await sleep(300);
}

const fallos=[];
function umbral(n,ok,d){console.log((ok?'✓ ':'✗ ')+n+' · '+d); if(!ok)fallos.push(n+': '+d);}
(async()=>{
  const t=await send('Target.createTarget',{url:'about:blank'},false);
  const a=await send('Target.attachToTarget',{targetId:t.targetId,flatten:true},false);
  sessionId=a.sessionId;
  for(const d of ['Page','Runtime','Network']) await send(d+'.enable');
  await send('Fetch.enable',{patterns:[{urlPattern:'*'}]});
  await viewport(1280,720,1);
  await send('Page.navigate',{url:'http://game.local/Se_Me_Fue_El_Camion.html?qa=1&manual=1'});
  for(let i=0;i<100;i++){ if(await ev('!!(window.CAMION_QA&&CAMION_QA.G)').catch(()=>false))break; await sleep(200); }
  await sleep(1500);
  // 1) Bloqueado: sin pasar La Calzada
  await ev(`localStorage.removeItem('camion-zona-cero-anunciado'); CAMION_QA.G.save.cleared={}; CAMION_QA.G.save.chase={wins:0}; CAMION_QA.opt.cinematics=false; CAMION_QA.menu(); true`);
  await sleep(600);
  let card=await ev(`(()=>{const b=document.querySelector('[data-m="zona_cero"]');return b?{disabled:b.disabled,text:b.textContent}:null})()`);
  umbral('tarjeta bloqueada sin pasar La Calzada',!!card&&card.disabled&&/ATRÁPAME/.test(card.text),JSON.stringify(card));
  await shot('01_selector_bloqueado_v94.png');
  // 2) Desbloqueo al pasar La Calzada + tarjeta anuncio
  await ev(`CAMION_QA.G.save.cleared={calzada:1}; CAMION_QA.menu(); true`);
  await sleep(700);
  let unlock=await ev(`!!document.getElementById('zonaUnlockCard')`);
  umbral('tarjeta de desbloqueo al volver al menú',unlock,'zonaUnlockCard='+unlock);
  await shot('02_desbloqueo_v94.png');
  await ev(`document.querySelector('[data-zona-later]').click(); true`);
  await sleep(300);
  card=await ev(`(()=>{const b=document.querySelector('[data-m="zona_cero"]'); b.click(); return {disabled:b.disabled,text:b.textContent,title:document.getElementById('worldTitle').textContent}})()`);
  await sleep(600);
  umbral('tarjeta abierta y seleccionable',!!card&&!card.disabled&&/ZONA CERO/.test(card.title),JSON.stringify(card));
  let art=await ev(`(()=>{const b=document.querySelector('[data-m="zona_cero"]');const cs=getComputedStyle(b);return{bg:cs.backgroundImage.slice(0,120),cardArt:cs.getPropertyValue('--cardArt')}})()`);
  umbral('tarjeta Zona Cero con arte',/menu_centro/.test(art.bg+art.cardArt),JSON.stringify(art));
  await shot('03_selector_zona_cero_v94.png');
  // 3) Entrar: iframe con Zona Cero completo (guardado V41 previo: migra intacto a V42)
  await ev(`localStorage.setItem('sofia-zona-cero-v16-progress',JSON.stringify({unlocked:2,completed:[false,false,false,false,false,false,false],best:[777,0,0,0,0,0,0],bosses:[true,false,false,false,false,false,false],secrets:[[true,false,false],[false,false,false],[false,false,false],[false,false,false],[false,false,false],[false,false,false],[false,false,false]],challenges:[true,false,false,false,false,false,false],medals:[2,0,0,0,0,0,0],modes:{survival:{bestTime:60,bestWave:3,bestScore:500},timeattack:{best:[90,0,0,0,0,0,0],bestScore:400},melee:{bestScore:300,bestKills:20,bestTime:80}}})); true`);
  await ev(`CAMION_QA.start('zona_cero',0,true); true`);
  await sleep(3500);
  let inside=await ev(`(()=>{const ov=document.getElementById('zonaCeroOverlay');const fr=ov&&ov.querySelector('iframe');let inner=null;try{inner=fr.contentDocument.title+'|'+fr.contentDocument.title.length>0}catch(e){inner='err:'+e.message}return{overlay:!!ov,src:fr&&fr.getAttribute('src'),inner}})()`);
  umbral('Zona Cero jugándose dentro (iframe)',inside.overlay&&inside.src==='zona_cero.html',JSON.stringify(inside));
  for(let i=0;i<24;i++){ if(!await ev(`!!document.getElementById('zonaCeroLoading')`))break; await sleep(500); }
  let backBtn=await ev(`(()=>{const b=document.querySelector('#zonaCeroOverlay button');const r=b.getBoundingClientRect();return{h:Math.round(r.height),loading:!!document.getElementById('zonaCeroLoading')}})()`);
  umbral('botón volver >=44px y carga terminada',backBtn.h>=44&&!backBtn.loading,JSON.stringify(backBtn));
  let bankBefore=await ev(`CAMION_QA.G.save.bank|0`);
  await ev(`window.postMessage({type:'zona-cero:progress',cleared:7},'*'); true`);
  await sleep(500);
  let bankAfter=await ev(`CAMION_QA.G.save.bank|0`);
  umbral('postMessage ajeno no paga cristales',bankAfter===bankBefore,JSON.stringify({bankBefore,bankAfter}));
  let v42=null;
  for(let i=0;i<20;i++){ v42=await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const w=fr.contentWindow;const g=w.web3dGame;if(!g)return{web3d:false,title:fr.contentDocument.title};g.selectLevel(0);/* V116.3: abre en la zona más lejana; el secreto del guardado está en la primera */return{web3d:true,title:fr.contentDocument.title,frames:g.sprite.frames,fachadas:g.artInfo.fachadas||null,state:g.state,mode:g.mode,bosses:g.levels.map(l=>l.boss&&l.boss.name),modeBtns:fr.contentDocument.querySelectorAll('#levelSelect .level-btn').length,progressBosses:g.progress.bosses,progressModes:Object.keys(g.progress.modes),best0:g.progress.best[0],secretsTotal:g.secrets.total,secretDefs:Object.values(g.secrets.defs).reduce((a,b)=>a+b.length,0),challengeDefs:Object.keys(g.challenges.defs).length,medals:g.progress.medals,challenges:g.progress.challenges,interKinds:g.interactives.kinds,lifeKinds:Object.values(g.life.defs).map(c=>c.kind),lifeLabels:Object.values(g.life.defs).map(c=>c.label),bgCount:g.backgrounds?g.backgrounds.count:null,bgEmbedded:g.backgrounds?g.backgrounds.embedded:null,bgFiles:g.backgrounds?g.backgrounds.files:null,bgLoaded:g.backgrounds?g.backgrounds.loaded:null,bgTex:g.backgrounds?g.backgrounds.texCount:null,artBg:g.artInfo.backgrounds||null,selectorText:fr.contentDocument.getElementById('panel').textContent/* V116.3: los secretos se leen en la ficha de la zona */}})()`);
    if(v42.web3d&&v42.fachadas)break; await sleep(500); }
  umbral('Zona Cero V42 dentro (titulo, 228 frames, jefes y modos)',v42.web3d&&/V42/.test(v42.title)&&v42.frames===228&&v42.bosses.length===7&&v42.bosses.every(Boolean)&&v42.modeBtns>=10,JSON.stringify(v42));
  umbral('atlas fachadas V78 cargado (POT, no negro)',v42.fachadas==='cargadas',JSON.stringify({fachadas:v42.fachadas}));
  umbral('secretos/retos/medallas e interactivos V39-V40 dentro',v42.secretDefs===21&&v42.challengeDefs===7&&v42.interKinds.length===7&&v42.interKinds.includes('tren')&&/Secretos 1\/3/.test(v42.selectorText),JSON.stringify({secretDefs:v42.secretDefs,challengeDefs:v42.challengeDefs,interKinds:v42.interKinds}));
  umbral('guardado V41 migra intacto a V42 (secretos/retos/medallas conservados)',v42.best0===777&&v42.progressBosses[0]===true&&v42.secretsTotal===1&&v42.medals[0]===2&&v42.challenges[0]===true,JSON.stringify({best0:v42.best0,bosses:v42.progressBosses,secretsTotal:v42.secretsTotal,medals:v42.medals,challenges:v42.challenges}));
  umbral('barrio vivo V41 conservado: 7 detalles por zona',JSON.stringify(v42.lifeKinds)===JSON.stringify(['palomas','vapor','semaforo','ondas','chorros','papel','humo']),JSON.stringify({lifeKinds:v42.lifeKinds,lifeLabels:v42.lifeLabels}));
  umbral('backgrounds nuevos V42 embebidos y cargando (7 zonas)',v42.bgCount===7&&v42.bgEmbedded===true&&Array.isArray(v42.bgFiles)&&v42.bgFiles.every(f=>/_v42\.webp$/.test(f))&&/V42/.test(v42.artBg||''),JSON.stringify({bgCount:v42.bgCount,bgEmbedded:v42.bgEmbedded,bgFiles:v42.bgFiles,bgLoaded:v42.bgLoaded,bgTex:v42.bgTex,artBg:v42.artBg}));
  await shot('04_zona_cero_dentro_v94.png');
  await shot('04b_selector_secretos_medallas_v94.png');
  // 4) Primeros segundos de partida: banner pequeño arriba, no tapa
  await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const d=fr.contentDocument;const btn=[...d.querySelectorAll('button')].find(b=>/ENTRAR|JUGAR|CENTRO/i.test(b.textContent)&&b.offsetParent);if(btn)btn.click();return btn?btn.textContent.trim():'sin boton'})()`);
  await sleep(1200);
  let banner=await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const d=fr.contentDocument;const b=d.getElementById('bigBanner');if(!b)return null;const r=b.getBoundingClientRect();return{show:b.classList.contains('show'),top:Math.round(r.top),h:Math.round(r.height),vh:fr.clientHeight,title:(d.getElementById('bigBannerTitle')||{}).textContent}})()`);
  umbral('mensaje inicial no tapa (arriba, pequeño)',!banner||!banner.show||(banner.top<banner.vh*0.2&&banner.h<banner.vh*0.25),JSON.stringify(banner));
  await shot('05_primeros_segundos_v94.png');
  await sleep(2500);
  await shot('05b_edificios_fachadas_v94.png');
  let centro=await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const g=fr.contentWindow.web3dGame;g.progress.unlocked=7;g.selectLevel(0);g.reset();g.start();g.spawnClock=1000;g.zombies.length=0;return{state:g.state,level:g.level.id}})()`);
  await sleep(1500);
  let fronts=await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const g=fr.contentWindow.web3dGame;const f=g.scene.filter(e=>e.tag==='facade'&&e.tex&&e.tex[0]>=48).length;const d=g.levels[0].boss;g.spawnZombie(d.type,true,d);const b=g.zombies[g.zombies.length-1];return{fronts:f,boss:b&&b.bossName,bossHp:b&&b.hp}})()`);
  umbral('Centro jugable con frentes tapatios y jefe',centro.state==='play'&&fronts.fronts>0&&fronts.boss==='El Campanero de la Catedral',JSON.stringify({centro,...fronts}));
  await shot('05c_centro_fachadas_jefe_v94.png');
  let palomas=await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const g=fr.contentWindow.web3dGame;return{kind:g.life.kind(),drawn:g.life.drawn,fleeing:g.life.fleeing}})()`);
  umbral('barrio vivo en Centro: palomas de la plaza dibujadas',palomas.kind==='palomas'&&palomas.drawn>0,JSON.stringify(palomas));
  await shot('05h_centro_palomas_v94.png');
  await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const g=fr.contentWindow.web3dGame;g.selectLevel(5);g.reset();g.start();g.spawnClock=1000;g.zombies.length=0;return true})()`);
  await sleep(1500);
  let papel=await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const g=fr.contentWindow.web3dGame;return{level:g.level.id,kind:g.life.kind(),drawn:g.life.drawn,fronts:g.scene.filter(e=>e.tag==='facade'&&e.tex&&e.tex[0]>=48).length}})()`);
  umbral('barrio vivo en Tlaquepaque: papel picado y frentes casa',papel.level==='tlaquepaque'&&papel.kind==='papel'&&papel.drawn>0&&papel.fronts>0,JSON.stringify(papel));
  await shot('05i_tlaquepaque_papel_v94.png');
  await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const g=fr.contentWindow.web3dGame;g.selectLevel(3);g.reset();g.start();g.spawnClock=1000;g.zombies.length=0;return true})()`);
  await sleep(1500);
  let juarez=await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const g=fr.contentWindow.web3dGame;return{level:g.level.id,fronts:g.scene.filter(e=>e.tag==='facade'&&e.tex&&e.tex[0]>=48).length}})()`);
  umbral('Juarez conserva identidad V37 sin frentes coloniales',juarez.level==='juarez'&&juarez.fronts===0,JSON.stringify(juarez));
  await shot('05d_juarez_neon_v94.png');
  await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const g=fr.contentWindow.web3dGame;g.selectLevel(2);g.reset();g.start();g.spawnClock=1000;g.zombies.length=0;g.train.forceWarn();return true})()`);
  await sleep(900);
  let tren=await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const g=fr.contentWindow.web3dGame;const d=fr.contentDocument;const b=d.getElementById('bigBanner');const r=b?b.getBoundingClientRect():null;return{level:g.level.id,phase:g.train.phase,side:g.train.side,bannerShow:!!(b&&b.classList.contains('show')),bannerTop:r?Math.round(r.top):null,vh:fr.clientHeight}})()`);
  umbral('tren ligero Calzada avisa sin tapar controles',tren.level==='calzada'&&(tren.phase==='warn'||tren.phase==='run')&&(!tren.bannerShow||tren.bannerTop<tren.vh*0.25),JSON.stringify(tren));
  await shot('05f_calzada_tren_v94.png');
  await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const g=fr.contentWindow.web3dGame;g.train.tick(3.4);g.train.tick(0.8);return true})()`);
  await sleep(700);
  let trenRun=await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const g=fr.contentWindow.web3dGame;return{phase:g.train.phase,z:Math.round(g.train.z)}})()`);
  umbral('tren ligero pasa por su carril',trenRun.phase==='run',JSON.stringify(trenRun));
  await shot('05g_calzada_tren_pasa_v94.png');
  let surv=await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const g=fr.contentWindow.web3dGame;g.showMenu();g.setMode('survival');g.reset();g.start();return{mode:g.mode,state:g.state}})()`);
  await sleep(1200);
  umbral('modo Supervivencia jugable dentro del nivel',surv.mode==='survival'&&surv.state==='play',JSON.stringify(surv));
  await shot('05e_supervivencia_v94.png');
  // 5) Progreso -> cristales una vez; volver al menú
  let bank0=await ev(`CAMION_QA.G.save.bank|0`);
  await ev(`localStorage.setItem('sofia-zona-cero-v16-progress',JSON.stringify({unlocked:2,completed:[true,false,false,false,false,false,false],best:[100,0,0,0,0,0,0],bosses:[true,false,false,false,false,false,false],modes:{survival:{bestTime:60,bestWave:3,bestScore:500},timeattack:{best:[90,0,0,0,0,0,0],bestScore:400},melee:{bestScore:300,bestKills:20,bestTime:80}}})); true`);
  await sleep(2200);
  let prog=await ev(`({bank:CAMION_QA.G.save.bank|0,cleared:CAMION_QA.G.save.cleared.zona_cero,rewarded:CAMION_QA.G.save.zonaCeroRewarded})`);
  umbral('zona liberada paga +50 ◆ una vez',prog.bank===bank0+50&&prog.cleared===1&&prog.rewarded===1,JSON.stringify({bank0,...prog}));
  await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const b=document.querySelector('#zonaCeroOverlay button');b.click();b.click();/* V116.3: a media partida el primer toque pregunta y el segundo sale */return true})()`);
  await sleep(700);
  let back=await ev(`({overlay:!!document.getElementById('zonaCeroOverlay'),menu:document.getElementById('menu').offsetParent!==null||getComputedStyle(document.getElementById('menu')).display!=='none'})`);
  umbral('volver al menú de Se me escapó',!back.overlay,JSON.stringify(back));
  await shot('06_vuelta_menu_v94.png');
  // 6) Teléfono vertical: selector con Zona Cero
  await viewport(390,844,2);
  await ev(`CAMION_QA.menu(); const b=document.querySelector('[data-m="zona_cero"]'); if(b)b.click(); true`);
  await sleep(700);
  await shot('07_telefono_v94.png');
  // 7) Teléfono dentro de Zona Cero (Centro, background nuevo): vertical, giro a horizontal y vuelta
  await ev(`CAMION_QA.start('zona_cero',0,true); true`);
  await sleep(3000);
  for(let i=0;i<24;i++){ if(!await ev(`!!document.getElementById('zonaCeroLoading')`))break; await sleep(500); }
  await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const g=fr.contentWindow.web3dGame;g.progress.unlocked=7;g.selectLevel(0);g.reset();g.start();g.spawnClock=1000;g.zombies.length=0;return true})()`);
  await sleep(1500);
  let phoneV=await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const d=fr.contentDocument;const b=d.getElementById('bigBanner');const r=b?b.getBoundingClientRect():null;const back=document.querySelector('#zonaCeroOverlay button').getBoundingClientRect();return{state:fr.contentWindow.web3dGame.state,level:fr.contentWindow.web3dGame.level.id,bannerShow:!!(b&&b.classList.contains('show')),bannerH:r?Math.round(r.height):0,vh:fr.clientHeight,backH:Math.round(back.height)}})()`);
  umbral('telefono vertical en Centro V42 sin tapar juego/controles',phoneV.state==='play'&&phoneV.level==='centro'&&phoneV.backH===0/* V116.3: jugando, el botón de volver se guarda */&&(!phoneV.bannerShow||phoneV.bannerH<phoneV.vh*0.25),JSON.stringify(phoneV));
  await shot('08_telefono_vertical_centro_v94.png');
  await viewport(844,390,2);
  await sleep(900);
  let phoneH=await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');const d=fr.contentDocument;const b=d.getElementById('bigBanner');const r=b?b.getBoundingClientRect():null;return{state:fr.contentWindow.web3dGame.state,level:fr.contentWindow.web3dGame.level.id,bannerShow:!!(b&&b.classList.contains('show')),bannerH:r?Math.round(r.height):0,vh:fr.clientHeight}})()`);
  umbral('giro a horizontal en Centro V42 sigue jugando sin tapar',phoneH.state==='play'&&phoneH.level==='centro'&&(!phoneH.bannerShow||phoneH.bannerH<phoneH.vh*0.3),JSON.stringify(phoneH));
  await shot('09_telefono_horizontal_centro_v94.png');
  await viewport(390,844,2);
  await sleep(900);
  let phoneV2=await ev(`(()=>{const fr=document.querySelector('#zonaCeroOverlay iframe');return{state:fr.contentWindow.web3dGame.state,level:fr.contentWindow.web3dGame.level.id}})()`);
  umbral('giro de vuelta a vertical sigue jugando',phoneV2.state==='play'&&phoneV2.level==='centro',JSON.stringify(phoneV2));
  await shot('10_telefono_vertical_otra_vez_v94.png');
  console.log('errores JS:',errors.length,errors.slice(0,5));
  if(errors.length)fallos.push('errores JS: '+errors.join(' | '));
  console.log(fallos.length?('FALLOS: '+fallos.join(' ;; ')):'QA V94 OK');
  chrome.kill(); process.exit(fallos.length?2:0);
})().catch(e=>{console.error(e);chrome.kill();process.exit(2);});

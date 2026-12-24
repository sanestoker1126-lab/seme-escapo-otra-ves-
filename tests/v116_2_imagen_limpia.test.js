/* V116.2 · Imagen limpia. Cuida lo que se veía como «estática y puntos negros» en el teléfono (APK 116.1.1):
   - La Calzada: el asfalto se rehacía entero, con ruido nuevo, en cada cambio de zoom. Aquí se dibuja la calle con 60 zooms
     distintos sobre un lienzo de mentira y se cuenta cuántas veces se vuelve a fabricar la textura.
   - Adornos dibujados con código (puestos, letreros, edificios, clima, motas): apagados de fábrica y con su opción.
   - Teléfono con la nitidez de la V67; Puente Grande suavizado, con sombras de orilla suave y el mural detrás de la puerta.
   Rápida y sin navegador. Zona Cero la cuidan v78 a v82, v94 y v103. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const RAIZ = process.env.ARBOL || path.join(__dirname, '..');   // ARBOL=<carpeta>: sirve para comprobar que falla con el código viejo
const R = (p) => fs.readFileSync(path.join(RAIZ, p), 'utf8');
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) { pass++; console.log('✓ ' + n); } else { fail++; console.log('✗ ' + n); } };
const puente = R('puente_grande_sobrevive.html'), main = R('js/app/main.js'), render = R('js/app/render.js'), escena = R('js/app/chase_scene.js');
const html = R('Se_Me_Fue_El_Camion.html');

/* 1 · La textura del asfalto no se vuelve a fabricar con el zoom */
{ let hechos = 0, ruido = 0;
  const lienzo = () => { const c = { width: 0, height: 0 };
    const cx = new Proxy({ canvas: c, globalAlpha: 1 }, { set: (o, k, v) => { o[k] = v; return true; }, get: (o, k) => {
      if (k in o) return o[k];
      if (k === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      if (k === 'createPattern') return () => ({ setTransform() {} });
      if (/^create.*Gradient$/.test(String(k))) return () => ({ addColorStop() {} });
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'getImageData') return (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(4 * Math.min(4096, w * h)) });
      if (k === 'putImageData') return () => { ruido++; };
      return () => {}; } });
    c.getContext = () => cx; return c; };
  const ctx = { console, Math, Date, performance: { now: () => 0 }, DOMMatrix: class { constructor(m) { this.m = m; } },
    document: { createElement: () => { hechos++; return lienzo(); } } };
  ctx.globalThis = ctx; ctx.window = ctx; ctx.self = ctx; vm.createContext(ctx);
  for (const f of ['js/core/config.js', 'js/app/chase_scene.js']) vm.runInContext(R(f), ctx, { filename: f });
  const CS = ctx.CAMION.ChaseScene, pinta = lienzo().getContext('2d'), W = 915, H = 412;
  const cuadro = (zoom, x) => { const k = W / 1250 * zoom, far = H * 0.32, near = H * 0.78, laneY = (l) => far + (near - far) * (0.2 + 0.3 * l), laneS = (l) => 0.84 + 0.08 * l;
    const S = { cam: { x, y: 0 }, P: { v: 700, x: x + 150, lane: 1 }, t: x / 700, sec: 0 }, L = { W, H, dpr: 1.8, portrait: false, k, far, near, laneY, laneS, laneScale: laneS, uPerM: 38, sx: (u) => W * 0.3 + (u - (x + 150)) * k, zoom, anchorFrac: 0.3, x1: x + 150 - W * 0.3 / k - 300, x2: x + 150 + W * 0.7 / k + 300 };
    CS.frame && CS.frame(S, L, x / 700); CS.road(pinta, S, L, x / 700); };
  cuadro(1.72, 1000); cuadro(1.72, 1012); const antes = hechos, r0 = ruido;
  for (let i = 0; i < 60; i++) cuadro(1.72 - 0.4 * Math.abs(Math.sin(i / 9)), 1024 + i * 12);
  ok(hechos - antes <= 2, 'La Calzada: 60 zooms distintos y la textura del asfalto se fabrica ' + (hechos - antes) + ' veces (antes, una por zoom)');
  ok(ruido === r0 && r0 === 0, 'La Calzada: el asfalto no lleva ruido por píxel (' + ruido + ')');
  ok(!/Goteo de aceite|leafSprite|\/\/ Baches/.test(escena) && /const kFijo = \(L\) =>/.test(escena), 'La Calzada: sin goteo, baches ni mancha de hojas; lo que viaja con la distancia usa la escala sin zoom'); }

/* 2 · «Adornos dibujados»: apagado de fábrica, con botón en Opciones y conectado a las tres pantallas */
ok(/data-opt="adornos"/.test(html) && /adornos: \[false, true\]/.test(main), 'Opciones trae «Adornos dibujados»');
ok(/adornos: false \}/.test(render) && /let adornos = false;/.test(R('js/app/chase_render.js')) && /let ADORNOS = false;/.test(escena), 'los adornos arrancan apagados en los niveles y en La Calzada');
ok(/if \(!ropt\.adornos \|\| !G\.world \|\| G\.room\) return;/.test(render) && /const count = ropt\.adornos \?/.test(render), 'utilería y motas que vuelan: solo con la opción encendida');

/* 3 · Nitidez en teléfono: la de la V67 */
ok(/touch \? \(mem > 4 \? 2600000 : 1200000\)/.test(render) && /Math\.min\(touch \? 2\.2 : 2,/.test(render), 'teléfono con 2,6 / 1,2 millones de píxeles y tope 2,2');

/* 4 · Puente Grande */
ok(/CX\.imageSmoothingEnabled = true;\n  CX\.miterLimit/.test(puente) && (puente.match(/CX\.imageSmoothingEnabled = false/g) || []).length === 1 && /CX\.imageSmoothingEnabled = false/.test(puente.slice(puente.indexOf('function pgHaz('), puente.indexOf('function pgHaz(') + 1800)), 'Puente Grande amplía los dibujos con suavizado (menos la luz difusa de los reflectores, que ya sale a su medida)');
ok(/function pgSuave\(/.test(puente) && !/CX\.fillStyle = 'rgba\(0,0,0,\s*0?\.\d+\)';\s*(CX\.beginPath\(\); )?\n?\s*CX\.beginPath\(\); CX\.ellipse/.test(puente), 'sombras de orilla suave, sin óvalos negros de borde duro');
{ const i = puente.indexOf('  pgDrawMuro112(horizon);\n  pgDrawGate('), f = puente.slice(puente.indexOf('function pgDrawMuro112('), puente.indexOf('function pgDrawVida112('));
  ok(i > 0 && /mural grande: sol pintado/.test(f) && /alambre de puas/.test(f), 'el mural y el alambre se pintan con el muro, detrás de la puerta y del letrero'); }

console.log(`v116_2_imagen_limpia: ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);

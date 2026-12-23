'use strict';
/* V116.3 · Menú de Sofía: Zona Cero compacto, moderno y fluido (petición: «compactes más el menú del juego de Zona Cero, que lo
   sigas más moderno y hermético y fluido»). Revisa lo que se puede ver sin abrir el navegador; lo demás, con toques de verdad, está
   en tests/navegador_zona_cero.js.
   Uso: node tests/v116_3_zona_menu.test.js */
const fs = require('fs'), path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0, fail = 0;
function test(name, fn) { n++; try { fn(); console.log('✓ ' + name); } catch (e) { fail++; console.log('✗ ' + name + ' · ' + e.message); } }
function assert(c, m) { if (!c) throw new Error(m || 'assert'); }
const crudo = read('zona_cero.html'), z = crudo.replace(/data:[a-z]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/g, 'data:'), main = read('js/app/main.js');
const marco = z.slice(z.indexOf('<body>'), z.indexOf('<script>')), hoja = z.slice(z.indexOf('<style>'), z.indexOf('</style>')), guion = z.slice(z.indexOf('<script>'));

test('una sola hoja de estilos y un solo marcador (antes había tres hojas apiladas)', () => {
  assert(z.split('<style').length === 2, (z.split('<style').length - 1) + ' hojas');
  const ids = [...marco.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]), rep = ids.filter((v, i) => ids.indexOf(v) !== i);
  assert(!rep.length, 'id repetido: ' + rep.join(', '));
});
test('todo lo que el juego busca en la página existe', () => {
  const ids = new Set([...z.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1])); ids.add('avance');   // el resumen del avance lo crea el menú
  const faltan = [...new Set([...guion.matchAll(/\$\('([A-Za-z][\w-]*)'\)/g)].map((m) => m[1]))].filter((v) => !ids.has(v));
  assert(!faltan.length, 'faltan: ' + faltan.join(', '));
  const iconos = new Set([...marco.matchAll(/<symbol id="i-([\w-]+)"/g)].map((m) => m[1]));
  const usados = [...marco.matchAll(/href="#i-([\w-]+)"/g)].map((m) => m[1]).concat([...guion.matchAll(/\b(?:ico|dato)\('([\w-]+)'/g)].map((m) => m[1]));
  const sin = [...new Set(usados)].filter((v) => !iconos.has(v)); assert(!sin.length, 'iconos sin dibujo: ' + sin.join(', '));
});
test('siete zonas, cinco modos y ENTRAR en una sola pantalla, sin nada que recorrer', () => {
  assert(/const MODOS=\[\['campaign'.*'free'.*'survival'.*'timeattack'.*'melee'/.test(guion), 'modos');
  assert(guion.includes('LEVELS.forEach((lv,i)=>{const b=document.createElement(') && hoja.includes('grid-template-columns:repeat(7,minmax(0,1fr)) auto'), 'zonas');
  const reglas = hoja.match(/[^{}]+\{[^{}]*overflow-y:(?:auto|scroll)[^{}]*\}/g) || []; assert(reglas.length === 1 && /^\s*\.hoja\{/.test(reglas[0].replace(/\/\*[\s\S]*?\*\//g, '')), 'solo la ayuda y los ajustes se pueden recorrer');
});
test('los botones se arman una vez: al cambiar de zona no se rehace la lista (parpadeaba)', () => {
  assert(guion.includes('if(MENU.armado)return;MENU.armado=true;'), 'se vuelve a armar');
  const f = guion.slice(guion.indexOf('function pintaFicha(){'), guion.indexOf('function pintaPausa(){')); assert(!f.includes("$('levelSelect').innerHTML") && !f.includes('createElement'), 'pintaFicha crea botones');
});
test('detrás del menú y de la pausa la calle no se dibuja', () => {
  assert(guion.includes("if(state==='play'||MENU.porDibujar>0||(renderClock>=1/30&&(state==='levelcomplete'||state==='over')))"), 'sigue dibujando');
});
test('reiniciar o salir a media partida piden un segundo toque', () => {
  assert(guion.includes("$('menuBtn').addEventListener('click',()=>conSeguro($('menuBtn'),showMenu))") && guion.includes("$('restart').addEventListener('click',()=>conSeguro($('restart')"), 'sin seguro en la pausa');
  assert(main.includes("back.textContent = '¿SALIR? PIERDES LA PARTIDA';") && main.includes('ev.stopImmediatePropagation();'), 'sin seguro en el botón de volver');
});
test('el botón de volver se guarda al jugar, solo lo mueve la página de Zona Cero y regresa solo si deja de avisar', () => {
  assert(guion.includes("{type:'zona-cero:estado',jugando:s==='play'"), 'la página no avisa');
  const m = main.slice(main.indexOf("if (d.type === 'zona-cero:estado')"), main.indexOf("if (d.type === 'zona-cero:progress')", main.indexOf("if (d.type === 'zona-cero:estado')")));
  assert(/if \(!zonaFrame \|\| e\.source !== zonaFrame\.contentWindow\) return;/.test(m), 'acepta avisos de cualquiera');
  assert(/zonaBackT = setTimeout\(\(\) => zonaBoton\(true\), 5000\)/.test(main), 'podría quedarse sin salida');
});
test('ATRÁS del teléfono lo atiende primero la página', () => {
  assert(guion.includes('globalThis.ZC_ATRAS=atras;') && main.indexOf('ZC_ATRAS()') < main.indexOf('if (zonaOverlay) { closeZonaCero(); return true; }'), 'cierra la partida sin preguntar');
});
test('«Solo a golpes»: el botón grande golpea y así lo dice', () => {
  assert(guion.includes("function shoot(){if(mode==='melee'){golpeCerca();return}") && guion.includes("const label=golpe?'GOLPE'"), 'FUEGO sin efecto');
});
test('enfocar una hoja no arrastra el menú', () => { assert(guion.includes('b.focus({preventScroll:true})') && !/\.focus\(\)/.test(guion.slice(guion.indexOf('const MENU='), guion.indexOf('function consejo()'))), 'focus() sin preventScroll'); });
console.log('\nv116_3_zona_menu: ' + (n - fail) + '/' + n);
process.exit(fail ? 1 : 0);

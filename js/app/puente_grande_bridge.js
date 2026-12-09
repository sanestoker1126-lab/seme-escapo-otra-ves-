/* Puente Grande: Sobrevive · enlace entre la misión Canvas y el juego principal. */
(function(root){
  'use strict';
  const panel = () => document.getElementById('survivePanel');
  const frame = () => document.getElementById('surviveFrame');
  let settled = false;
  let skipArrival = false;
  const callbacks = { onVictory: null, onGameover: null, onReady: null, onClose: null };

  function playArrival(done) {
    const player = root.CAMION && root.CAMION.ToxiPlayer;
    const opts = { set: 'puente_grande', ids: ['pg_llegada', 'pg_hordas'], finishLabel: '¡A RESISTIR!', onDone: done };
    if (!player || !player.play(opts)) done(false);
  }
  function open(){
    const p=panel(), f=frame(); if(!p||!f) return false;
    settled = false;
    p.hidden=false; document.body.classList.add('surviveOn');
    const launch = () => { p.hidden=false; document.body.classList.add('surviveOn'); f.src='puente_grande_sobrevive.html?integrado=1'; };
    if (skipArrival) launch(); else playArrival(launch);
    return true;
  }
  function close(options){
    const p=panel(), f=frame(); if(!p||!f) return;
    const notify = !options || options.notify !== false;
    f.src='about:blank'; p.hidden=true; document.body.classList.remove('surviveOn');
    if (notify && typeof callbacks.onClose === 'function') callbacks.onClose();
  }
  function onMessage(event) {
    const f = frame();
    if (!f || event.source !== f.contentWindow || !event.data || typeof event.data.type !== 'string') return;
    const data = event.data;
    if (data.type === 'puente_grande_ready') {
      if (typeof callbacks.onReady === 'function') callbacks.onReady(data);
      return;
    }
    // V62 · El aviso «gira el teléfono» del extra permite volver a las misiones sin salir de la app.
    if (data.type === 'puente_grande_close') { close(); return; }
    if (data.type !== 'puente_grande_victory' && data.type !== 'puente_grande_gameover') return;
    if (settled) return;
    settled = true;
    close({ notify: false });
    const cb = data.type === 'puente_grande_victory' ? callbacks.onVictory : callbacks.onGameover;
    if (typeof cb === 'function') cb(data.stats || {});
  }
  root.CAMION = root.CAMION || {};
  root.CAMION.IntegratedSurvive = {
    open, close,
    get skipArrival() { return skipArrival; },
    set skipArrival(value) { skipArrival = !!value; },
    setCallbacks(next) { Object.assign(callbacks, next || {}); },
    onClose: null,
    onVictory: null,
    onGameover: null,
    onReady: null
  };
  callbacks.onClose = () => {
    const api = root.CAMION.IntegratedSurvive;
    if (typeof api.onClose === 'function') api.onClose();
  };
  callbacks.onVictory = (stats) => {
    const api = root.CAMION.IntegratedSurvive;
    if (typeof api.onVictory === 'function') api.onVictory(stats);
  };
  callbacks.onGameover = (stats) => {
    const api = root.CAMION.IntegratedSurvive;
    if (typeof api.onGameover === 'function') api.onGameover(stats);
  };
  callbacks.onReady = (data) => {
    const api = root.CAMION.IntegratedSurvive;
    if (typeof api.onReady === 'function') api.onReady(data);
  };
  window.addEventListener('message', onMessage);
  root.dispatchEvent(new CustomEvent('camion:survive-ready'));
  document.addEventListener('DOMContentLoaded',()=>{ const b=document.getElementById('surviveBack'); if(b) b.addEventListener('click',()=>close()); });
})(typeof globalThis!=='undefined'?globalThis:window);

/* Sofía: Zona Cero · puente para integrar la campaña 3D sin reemplazar el juego principal. */
(function (root) {
  'use strict';
  const panel = () => document.getElementById('zonaCeroPanel');
  const frame = () => document.getElementById('zonaCeroFrame');
  let settled = false;
  const callbacks = { onVictory: null, onClose: null };

  function open() {
    const p = panel(), f = frame();
    if (!p || !f) return false;
    settled = false;
    p.hidden = false;
    document.body.classList.add('zonaCeroOn');
    f.src = 'zona_cero.html?integrado=1';
    return true;
  }

  function close(options) {
    const p = panel(), f = frame();
    if (!p || !f) return;
    const notify = !options || options.notify !== false;
    f.src = 'about:blank';
    p.hidden = true;
    document.body.classList.remove('zonaCeroOn');
    if (notify && typeof callbacks.onClose === 'function') callbacks.onClose();
  }

  function onMessage(event) {
    const f = frame();
    if (!f || event.source !== f.contentWindow || !event.data || typeof event.data.type !== 'string') return;
    const localOrigin = root.location && root.location.origin;
    if (event.origin !== localOrigin && event.origin !== 'null') return;
    if (event.data.type !== 'zona_cero_victory' || event.data.mission !== 'zona_cero' || event.data.zone !== 'tonala' || settled) return;
    settled = true;
    if (typeof callbacks.onVictory === 'function') callbacks.onVictory(event.data.stats || {});
  }

  const api = {
    open,
    close,
    onClose: null,
    onVictory: null,
    setCallbacks(next) { Object.assign(callbacks, next || {}); }
  };
  callbacks.onClose = () => { if (typeof api.onClose === 'function') api.onClose(); };
  callbacks.onVictory = (stats) => { if (typeof api.onVictory === 'function') api.onVictory(stats); };
  root.CAMION = root.CAMION || {};
  root.CAMION.IntegratedZonaCero = api;
  root.addEventListener('message', onMessage);
  root.dispatchEvent(new CustomEvent('camion:zona-cero-ready'));
  document.addEventListener('DOMContentLoaded', () => {
    const back = document.getElementById('zonaCeroBack');
    if (back) back.addEventListener('click', () => close());
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);

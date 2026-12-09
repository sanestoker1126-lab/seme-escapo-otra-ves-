/* Parafalls · construcción en las grutas existentes.
   Recursos separados de los cristales; las piezas construidas usan W.platforms y la física normal. */
(function (root) {
  'use strict';
  const NS = root.CAMION = root.CAMION || {};
  const MAX_PARTS = 4;
  const PLANS = [
    { id: 'bridge', label: 'PUENTE BLOX', cost: 2 },
    { id: 'lift', label: 'ELEVADOR BLOX', cost: 3 },
    { id: 'passage', label: 'PASADIZO SECRETO', cost: 2 }
  ];

  function sortPlatforms(W) {
    for (const p of W.platforms) p.sortY = p.y;
    W.platforms.sort((a, b) => a.sortY - b.sortY);
    W.platformsSorted = true;
    W._dynPlatforms = null;
    W._dynN = -1;
  }

  function installPlatform(W, spec) {
    if (W.platforms.some((p) => p.builderId === spec.builderId)) return;
    const p = Object.assign({
      kind: 'thin', drop: true, h: 9, theme: 'gruta', hidden: false, painted: false,
      dx: 0, dy: 0, prevY: spec.y, occupied: [], builder: true, region: 'main'
    }, spec, { w: spec.x2 - spec.x1, sortY: Number.isFinite(spec.sortY) ? spec.sortY : spec.y });
    W.platforms.push(p);
    sortPlatforms(W);
  }

  function addStructure(W, site) {
    const r = site.room, x = r.x1, y = r.y1;
    if (site.type === 'bridge') {
      installPlatform(W, {
        id: site.id + ':plank', builderId: site.id, scene: r.scene, region: r.id,
        x1: x + 400, x2: x + 575, y: y + 192, kind: 'thin', drop: true, h: 10, skin: 'plank'
      });
    } else if (site.type === 'lift') {
      installPlatform(W, {
        id: site.id + ':lift', builderId: site.id, scene: r.scene, region: r.id,
        x1: x + 250, x2: x + 350, y: y + 190, kind: 'moving', drop: false, h: 14,
        baseX1: x + 250, baseX2: x + 350, baseY: y + 190,
        range: 170, vrange: 34, speed: 0.62, phase: 0, sortY: y + 190
      });
    } else if (site.type === 'passage') {
      installPlatform(W, {
        id: site.id + ':passage-a', builderId: site.id + ':a', scene: r.scene, region: r.id,
        x1: x + 385, x2: x + 545, y: y + 272, kind: 'thin', drop: true, h: 10, skin: 'plank'
      });
      installPlatform(W, {
        id: site.id + ':passage-b', builderId: site.id + ':b', scene: r.scene, region: r.id,
        x1: x + 525, x2: x + 695, y: y + 332, kind: 'thin', drop: true, h: 10, skin: 'plank'
      });
    }
  }

  function create(W, saved) {
    if (!W || !Array.isArray(W.rooms) || !Array.isArray(W.platforms)) return null;
    const rooms = W.rooms.filter((r) => r.theme === 'gruta' && /^t\d+:zona$/.test(r.id)).sort((a, b) => a.scene - b.scene);
    if (!rooms.length) return null;
    const savedBuilt = new Set(saved && Array.isArray(saved.built) ? saved.built : []);
    const savedGot = new Set(saved && Array.isArray(saved.got) ? saved.got : []);
    const sites = [];
    const materials = [];
    for (const room of rooms) {
      const base = W.platforms.filter((p) => p.region === room.id && p.scene === room.scene && (p.kind === 'floor' || p.kind === 'thin'));
      const anchor = base.find((p) => Math.abs(p.y - (room.y1 + 232)) < 4 && p.x1 < room.x1 + 310 && p.x2 > room.x1 + 420);
      if (!anchor) continue;
      const plan = PLANS[room.scene] || PLANS[0];
      const site = {
        id: 'parafalls-' + plan.id + '-' + room.scene,
        type: plan.id, label: plan.label, cost: plan.cost, scene: room.scene,
        room, region: room.id, x: room.x1 + 360, y: anchor.y, anchor
      };
      sites.push(site);
      const ledges = base.slice().sort((a, b) => a.y - b.y);
      ledges.slice(0, 4).forEach((p, index) => {
        const id = 'parafalls-plank-' + room.scene + '-' + index;
        materials.push({ id, scene: room.scene, region: room.id, x: p.x1 + (p.x2 - p.x1) * 0.58, y: p.y - 18, got: savedGot.has(id), requiresBuilt: null });
      });
      if (plan.id === 'passage') {
        const id = 'parafalls-cache-' + room.scene;
        materials.push({ id, scene: room.scene, region: room.id, x: room.x1 + 635, y: room.y1 + 310, got: savedGot.has(id), requiresBuilt: site.id });
      }
      if (savedBuilt.has(site.id)) addStructure(W, site);
    }
    const state = {
      max: MAX_PARTS,
      parts: Math.max(0, Math.min(MAX_PARTS, Number(saved && saved.parts) || 0)),
      materials, sites, built: savedBuilt, currentSite: null, fullT: 0
    };
    return state;
  }

  function nearestSite(state, P, region) {
    if (!state || !P || !P.ground) return null;
    const foot = P.y + P.h / 2;
    return state.sites.find((s) => s.region === region && P.ground === s.anchor && Math.abs(P.x - s.x) <= 54 && Math.abs(foot - s.y) <= 10) || null;
  }

  function update(W, P, state, region, dt) {
    if (!state) return [];
    const events = [];
    state.fullT = Math.max(0, state.fullT - (dt || 0));
    state.currentSite = nearestSite(state, P, region);
    const magnetPointY = P.y + P.h * 0.12;
    for (const m of state.materials) {
      if (m.got || (m.requiresBuilt && !state.built.has(m.requiresBuilt)) || m.region !== region) continue;
      if (Math.abs(P.x - m.x) > 34 || Math.abs(magnetPointY - m.y) > 42) continue;
      if (state.parts >= state.max) {
        if (state.fullT <= 0) { events.push({ type: 'full', pickup: m }); state.fullT = 2; }
        continue;
      }
      m.got = true;
      state.parts++;
      events.push({ type: 'material', pickup: m, parts: state.parts });
    }
    state.currentSite = nearestSite(state, P, region);
    return events;
  }

  function tryBuild(W, P, state, region) {
    const site = nearestSite(state, P, region);
    if (!site) return { handled: false };
    if (state.built.has(site.id)) return { handled: false, type: 'already', site };
    if (state.parts < site.cost) return { handled: true, type: 'missing', site, missing: site.cost - state.parts };
    state.parts -= site.cost;
    state.built.add(site.id);
    addStructure(W, site);
    return { handled: true, type: 'built', site, parts: state.parts };
  }

  function snapshot(state) {
    if (!state) return null;
    return {
      parts: state.parts,
      got: state.materials.filter((m) => m.got).map((m) => m.id),
      built: [...state.built]
    };
  }

  NS.ParafallsBuilds = { MAX_PARTS, PLANS, create, update, tryBuild, snapshot, nearestSite };
})(typeof globalThis !== 'undefined' ? globalThis : window);

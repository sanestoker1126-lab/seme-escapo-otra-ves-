/*
 * SpatialGrid — filtro espacial para enemigos y proyectiles.
 *
 * No modifica el timestep ni decide por sí sola una colisión. La cuadrícula
 * sólo devuelve candidatos cercanos; la prueba geométrica final sigue siendo
 * responsabilidad del juego.
 *
 * Uso rápido:
 *   const grid = new SpatialGrid(128);
 *   grid.rebuild(enemies, e => ({
 *     x: e.x, y: e.y, radius: e.r || e.h * 0.3
 *   }));
 *   grid.forEachProjectileHit(bullet, enemy => {
 *     if (segmentCircleHit(...)) damageEnemy(enemy, bullet.dmg, false);
 *   });
 */
(function (root, factory) {
  'use strict';
  const SpatialGrid = factory();
  if (typeof module === 'object' && module.exports) module.exports = SpatialGrid;
  if (root) root.SpatialGrid = SpatialGrid;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_CELL_SIZE = 128;
  const EPSILON = 1e-9;

  function finite(value, fallback) {
    return Number.isFinite(value) ? value : fallback;
  }

  function segmentCircleHit(x1, y1, x2, y2, cx, cy, radius) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length2 = dx * dx + dy * dy;
    let u = 0;
    if (length2 > EPSILON) {
      u = ((cx - x1) * dx + (cy - y1) * dy) / length2;
      u = Math.max(0, Math.min(1, u));
    }
    const px = x1 + dx * u;
    const py = y1 + dy * u;
    return (cx - px) ** 2 + (cy - py) ** 2 <= radius * radius;
  }

  class SpatialGrid {
    constructor(cellSize = DEFAULT_CELL_SIZE) {
      this.cellSize = Math.max(16, finite(Number(cellSize), DEFAULT_CELL_SIZE));
      this.cells = new Map();
      this.items = [];
      this.itemIds = new WeakMap();
      this.nextId = 1;
      this.queryStamp = 0;
      this.seenStamp = new WeakMap();
      this.boundsStore = new WeakMap(); // V114: la caja insertada se conserva para la prueba exacta
      this.stats = { inserted: 0, cells: 0, queries: 0, candidates: 0 };
    }

    clear() {
      this.cells.clear();
      this.items.length = 0;
      this.stats.inserted = 0;
      this.stats.cells = 0;
      this.stats.queries = 0;
      this.stats.candidates = 0;
    }

    _cellX(x) { return Math.floor(x / this.cellSize); }
    _cellY(y) { return Math.floor(y / this.cellSize); }
    _key(cx, cy) { return cx + ',' + cy; }

    _id(item) {
      if (!item || (typeof item !== 'object' && typeof item !== 'function')) return 0;
      let id = this.itemIds.get(item);
      if (!id) {
        id = this.nextId++;
        this.itemIds.set(item, id);
      }
      return id;
    }

    _bounds(item, boundsFn) {
      // V114: sin boundsFn se usa la caja guardada al insertar. Antes se leía
      // item.radius (undefined en enemigos = 0) y el centro en los pies: la
      // bala apuntaba al torso y la colisión medía un punto en el suelo.
      const b = boundsFn ? boundsFn(item) : (this.boundsStore.get(item) || item);
      const x = finite(Number(b.x), 0);
      const y = finite(Number(b.y), 0);
      const radius = Math.max(0, finite(Number(b.radius), 0));
      const halfW = Math.max(radius, finite(Number(b.halfW), radius));
      const halfH = Math.max(radius, finite(Number(b.halfH), radius));
      return { x, y, radius, minX: x - halfW, maxX: x + halfW, minY: y - halfH, maxY: y + halfH };
    }

    insert(item, boundsFn) {
      if (!item) return 0;
      const b = this._bounds(item, boundsFn);
      this.boundsStore.set(item, b);
      const minX = this._cellX(b.minX);
      const maxX = this._cellX(b.maxX);
      const minY = this._cellY(b.minY);
      const maxY = this._cellY(b.maxY);
      const id = this._id(item);
      if (!this.items.includes(item)) this.items.push(item);
      for (let cy = minY; cy <= maxY; cy++) {
        for (let cx = minX; cx <= maxX; cx++) {
          const key = this._key(cx, cy);
          let bucket = this.cells.get(key);
          if (!bucket) this.cells.set(key, bucket = []);
          bucket.push({ item, id });
        }
      }
      this.stats.inserted++;
      return id;
    }

    rebuild(items, boundsFn, filterFn) {
      this.clear();
      for (const item of items || []) {
        if (!item || (filterFn && !filterFn(item))) continue;
        this.insert(item, boundsFn);
      }
      this.stats.cells = this.cells.size;
      return this;
    }

    _forEachCell(minX, maxX, minY, maxY, callback) {
      const stamp = ++this.queryStamp;
      let count = 0;
      for (let cy = minY; cy <= maxY; cy++) {
        for (let cx = minX; cx <= maxX; cx++) {
          const bucket = this.cells.get(this._key(cx, cy));
          if (!bucket) continue;
          for (const entry of bucket) {
            if (this.seenStamp.get(entry.item) === stamp) continue;
            this.seenStamp.set(entry.item, stamp);
            count++;
            if (callback(entry.item) === false) return count;
          }
        }
      }
      return count;
    }

    queryAABB(minX, minY, maxX, maxY, callback) {
      this.stats.queries++;
      const count = this._forEachCell(
        this._cellX(minX), this._cellX(maxX),
        this._cellY(minY), this._cellY(maxY),
        callback
      );
      this.stats.candidates += count;
      return count;
    }

    queryRadius(x, y, radius, callback) {
      const r = Math.max(0, finite(Number(radius), 0));
      return this.queryAABB(x - r, y - r, x + r, y + r, item => {
        const b = this._bounds(item);
        if ((b.x - x) ** 2 + (b.y - y) ** 2 <= (r + b.radius) ** 2) return callback(item);
      });
    }

    querySegment(x1, y1, x2, y2, radius, callback) {
      const r = Math.max(0, finite(Number(radius), 0));
      const minX = Math.min(x1, x2) - r;
      const maxX = Math.max(x1, x2) + r;
      const minY = Math.min(y1, y2) - r;
      const maxY = Math.max(y1, y2) + r;
      return this.queryAABB(minX, minY, maxX, maxY, item => callback(item));
    }

    forEachProjectileHit(projectile, callback, options = {}) {
      if (!projectile) return 0;
      const x1 = finite(Number(options.x1), finite(Number(projectile.prevX), projectile.x));
      const y1 = finite(Number(options.y1), finite(Number(projectile.prevY), projectile.y));
      const x2 = finite(Number(options.x2), finite(Number(projectile.x), x1));
      const y2 = finite(Number(options.y2), finite(Number(projectile.y), y1));
      const projectileRadius = Math.max(0, finite(Number(projectile.r), 6));
      const tested = [];
      this.querySegment(x1, y1, x2, y2, projectileRadius, item => {
        const b = this._bounds(item);
        const hitRadius = projectileRadius + b.radius;
        if (segmentCircleHit(x1, y1, x2, y2, b.x, b.y, hitRadius)) {
          tested.push(item);
          if (callback(item) === false) return false;
        }
      });
      return tested.length;
    }

    resolveEnemySeparation(enemies, options = {}) {
      const cellRadius = Math.max(1, finite(Number(options.radius), this.cellSize));
      const strength = finite(Number(options.strength), 0.6);
      const dt = finite(Number(options.dt), 1);
      const boundsFn = options.boundsFn;
      let pairs = 0;
      for (const enemy of enemies || []) {
        if (!enemy) continue;
        const eb = this._bounds(enemy, boundsFn);
        this.queryRadius(eb.x, eb.y, cellRadius + eb.radius, other => {
          if (other === enemy) return;
          const a = this._id(enemy);
          const b = this._id(other);
          if (b <= a) return;
          const ob = this._bounds(other, boundsFn);
          const dx = eb.x - ob.x;
          const dy = eb.y - ob.y;
          const minDistance = eb.radius + ob.radius;
          const distance2 = dx * dx + dy * dy;
          if (distance2 <= EPSILON || distance2 >= minDistance * minDistance) return;
          const distance = Math.sqrt(distance2);
          const push = (minDistance - distance) / distance * strength * dt;
          enemy.x += dx * push;
          enemy.y += dy * push;
          other.x -= dx * push;
          other.y -= dy * push;
          pairs++;
        });
      }
      return pairs;
    }

    getStats() {
      return { ...this.stats, items: this.items.length, cells: this.cells.size, cellSize: this.cellSize };
    }
  }

  SpatialGrid.segmentCircleHit = segmentCircleHit;
  SpatialGrid.DEFAULT_CELL_SIZE = DEFAULT_CELL_SIZE;
  return SpatialGrid;
});

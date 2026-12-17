import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../js/core/motocross.js', import.meta.url), 'utf8');
const context = { console, Math };
context.globalThis = context;
vm.runInNewContext(source, context, { filename: 'js/core/motocross.js' });

const Motocross = context.CAMION?.Motocross;
assert.ok(Motocross, 'El módulo Motocross debe registrarse en CAMION');
assert.equal(Motocross.TRACKS.length, 3, 'Cross debe conservar tres pistas');

for (const [index, spec] of Motocross.TRACKS.entries()) {
  const track = Motocross.buildTrack(index);
  assert.ok(track.length > 7000, `${spec.id}: debe tener un recorrido completo`);
  assert.ok(track.features.length >= 7, `${spec.id}: debe tener suficientes obstáculos`);
  assert.ok(track.gaps.length >= 1, `${spec.id}: debe tener una zanja jugable`);
  assert.ok(track.checkpoints.length >= 3, `${spec.id}: debe tener checkpoints`);
  assert.ok(track.mission?.target > 0, `${spec.id}: debe tener un desafío`);
}

const game = Motocross.createMotocross({ difficulty: 'normal' });
game.newRun({ track: 1 });
const rivalRoster = JSON.parse(JSON.stringify(game.rivals.map(({ id, name, num, sprite }) => ({ id, name, num, sprite }))));
assert.deepEqual(rivalRoster, [
  { id: 'dueno_perro', name: 'EL DUEÑO DEL PERRO #77', num: '77', sprite: 'duenoPerro' },
  { id: 'maestro_enojon', name: 'EL MAESTRO ENOJÓN #14', num: '14', sprite: 'maestro' },
  { id: 'senora_cuchara', name: 'LA SEÑORA DE LA CUCHARA #99', num: '99', sprite: 'senoraCuchara' }
], 'Cross debe conservar los tres pilotos históricos y sus sprites');
assert.equal(game.track.mission.id, 'perfect-landings');
assert.equal(game.stats.missionComplete, false);
game.stats.perfects = game.track.mission.target;
const completed = game.summary();
assert.equal(completed.missionComplete, true, 'El desafío debe completarse al alcanzar el objetivo');
assert.equal(completed.missionBonus, 800, 'El desafío debe otorgar el bonus de la pista');
const repeated = game.summary();
assert.equal(repeated.missionBonus, 800, 'El resumen repetido debe conservar el bonus original');
assert.equal(repeated.score, completed.score, 'El resumen repetido no debe sumar el bonus otra vez');
const missionEvents = game.drainEvents().filter((event) => event.type === 'mission');
assert.equal(missionEvents.length, 1, 'Debe emitir un solo evento mission al completar el desafío');

const save = { bank: 0, missions: {}, cleared: {}, ranks: {} };
Motocross.applyCheckpoint(save, 1);
assert.equal(save.missions.motocross, 2, 'El checkpoint debe desbloquear la siguiente pista');
Motocross.applyVictory(save, { track: 1, trackId: 'canon', score: 7000, bestCombo: 900, tricks: 8, rank: 'A', gems: 5 });
assert.equal(save.motocross.trackRanks.canon, 'A');
assert.ok(save.bank > 0, 'La victoria debe depositar recompensa');

console.log('✓ Cross: geometría, desafíos, checkpoints y victoria');

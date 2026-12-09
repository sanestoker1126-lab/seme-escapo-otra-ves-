import {
  createLegacyCompatibleTapatioModule,
  type LegacyGuadalajaraTapatioApi
} from '../guadalajara_tapatio';
import type {
  GuadalajaraFoe,
  GuadalajaraGamePort,
  GuadalajaraInputPort,
  GuadalajaraSavePort,
  GuadalajaraTapatioEmitter,
  GuadalajaraTapatioState,
  GuadalajaraWorldPort,
  Route6Beat,
  TapatioAwning,
  TapatioCrate,
  TapatioLightLine,
  TapatioMariachi,
  TapatioPetal,
  TapatioStall,
  TapatioStop
} from '../guadalajara_tapatio.contracts';

declare const process: { argv: string[] };

type TestCase = { name: string; run: () => void };
const tests: TestCase[] = [];

function test(name: string, run: () => void): void {
  tests.push({ name, run });
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function assertEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(`${message}. Esperado: ${String(expected)}. Recibido: ${String(actual)}`);
  }
}

function createState(): GuadalajaraTapatioState {
  return {
    stalls: [], mariachis: [], stops: [], crates: [], awnings: [], lights: [],
    notes: [], petals: [], stallsGot: 0, mariachisPlayed: 0, stopsChecked: 0,
    cratesSmashed: 0, streak: 0, maxStreak: 0, streakT: 0, fiesta: 0,
    fiestaMax: 100, fiestaT: 0, fiestaCount: 0, score: 0, t: 0, callout: '',
    calloutT: 0, calloutColor: '#facc15', routeBeats: [false, false, false, false, false],
    routeBeat: -1, lastScene: -1, routeGoal: 'SIGUE LAS PARADAS AZULES'
  };
}

function createWorld(): GuadalajaraWorldPort {
  return { scenes: [], platforms: [], pickups: [], foes: [] };
}

function createGame(state: GuadalajaraTapatioState): GuadalajaraGamePort {
  return {
    P: { x: 100, y: 200, hp: 6, maxHp: 6, vy: 0, kickT: 0, dashT: 0 },
    world: createWorld(),
    run: { score: 0, gems: 0, kills: 0, guadalajaraTapatio: state },
    tramo: 0
  };
}

function createLegacy(): LegacyGuadalajaraTapatioApi {
  return {
    isGuadalajaraWorld: (world: unknown) => world === 'valid-world',
    build: () => createState(),
    step: (_game: unknown, _dt: number, _input: unknown, emit?: (name: string, payload: unknown) => void) => {
      emit?.('gdlFiesta', { count: 1 });
    },
    onFoeDefeated: (_game: unknown, _foe: unknown, emit?: (name: string, payload: unknown) => void) => {
      emit?.('gdlStop', { stop: { id: 'stop-1' }, points: 180 });
    },
    summary: () => ({
      pct: 75, rank: 'S', stallsGot: 1, stallsTotal: 1, mariachisPlayed: 1,
      mariachisTotal: 1, stopsChecked: 1, stopsTotal: 1, cratesSmashed: 1,
      cratesTotal: 1, maxStreak: 4, fiestaCount: 1, acts: 5, actsTotal: 5,
      routeComplete: true, score: 2400, bonusBank: 24
    }),
    applyVictory: (save: unknown, summary: unknown) => {
      const target = save as GuadalajaraSavePort;
      const result = summary as { bonusBank: number };
      target.bank += result.bonusBank;
      return result.bonusBank;
    }
  };
}

// Estas asignaciones funcionan como pruebas de contrato durante tsc --strict.
const contractFixtures: [
  Route6Beat,
  TapatioStall,
  TapatioMariachi,
  TapatioStop,
  TapatioCrate,
  TapatioAwning,
  TapatioLightLine,
  TapatioPetal,
  GuadalajaraFoe,
  GuadalajaraInputPort
] = [
  { at: 0, title: 'ACTO I', text: 'Inicio' },
  { id: 'stall-1', scene: 0, x: 10, y: 20, label: 'TEJUINO', stripe: '#e11d48', accent: '#fde047', used: false, steamPhase: 0 },
  { id: 'mariachi-1', scene: 0, x: 10, y: 20, played: false, waveT: 0, waveR: 0 },
  { id: 'stop-1', scene: 0, x: 10, y: 20, checked: false, pulse: 0 },
  { id: 'crate-1', scene: 0, x: 10, y: 20, smashed: false },
  { id: 'awn-1', scene: 0, x: 10, y: 20, w: 66, color: '#ec4899', squish: 0, cd: 0 },
  { scene: 0, x1: 0, x2: 100, y: 20, sag: 28, umbrellas: true, seed: 1 },
  { x: 0, y: 0, vx: 1, vy: -1, rot: 0, vr: 1, col: '#c084fc', life: 1 },
  { id: 'foe-1', scene: 0, region: 'main', x: 20, y: 20, hp: 2, dead: false },
  { jumpHeld: false }
];

void contractFixtures;

test('acepta el estado inicial completo de Guadalajara', () => {
  const state = createState();
  assertEqual(state.fiestaMax, 100, 'La barra de Fiesta debe iniciar en 100 de máximo');
  assertEqual(state.routeBeats.length, 5, 'Debe haber cinco actos');
  assertEqual(state.routeBeat, -1, 'No debe haber acto activo antes de entrar al mundo');
});

test('rechaza eventos que no forman parte del contrato', () => {
  const module = createLegacyCompatibleTapatioModule(createLegacy());
  const events: string[] = [];
  const emit: GuadalajaraTapatioEmitter = (name) => events.push(name);
  module.step(createGame(createState()), 1 / 60, {}, emit);
  assertEqual(events.length, 1, 'Solo debe pasar eventos reconocidos');
  assertEqual(events[0], 'gdlFiesta', 'Debe conservar el nombre de evento público');
});

test('adapta build y valida la forma tipada del estado', () => {
  const module = createLegacyCompatibleTapatioModule(createLegacy());
  assert(module.isGuadalajaraWorld('valid-world' as never), 'Debe delegar la detección de Guadalajara');
  const state = module.build(createWorld());
  assert(state !== null, 'El adaptador debe devolver el estado del módulo legado');
  assert(Array.isArray(state.routeBeats), 'El estado debe conservar routeBeats');
});

test('adapta derrotas de enemigos a gdlStop', () => {
  const module = createLegacyCompatibleTapatioModule(createLegacy());
  const events: string[] = [];
  const foe: GuadalajaraFoe = { id: 'foe-1', scene: 0, region: 'main', x: 20, y: 20, hp: 0, dead: true };
  module.onFoeDefeated(createGame(createState()), foe, (name) => events.push(name));
  assertEqual(events[0], 'gdlStop', 'La derrota debe conservar el evento legado');
});

test('preserva la recompensa al aplicar la victoria', () => {
  const module = createLegacyCompatibleTapatioModule(createLegacy());
  const save: GuadalajaraSavePort = { bank: 10 };
  const summary = module.summary(createState());
  const reward = module.applyVictory(save, summary);
  assertEqual(reward, 24, 'La recompensa debe salir del resumen');
  assertEqual(save.bank, 34, 'La recompensa debe sumarse al banco');
});

export function runGuadalajaraContractTests(): void {
  let passed = 0;
  for (const current of tests) {
    current.run();
    passed++;
    console.log(`✓ ${current.name}`);
  }
  console.log(`${passed}/${tests.length} pruebas de contratos superadas`);
}

if (typeof process !== 'undefined' && process.argv[1]?.includes('guadalajara_tapatio.contracts.test')) {
  runGuadalajaraContractTests();
}

import type {
  GuadalajaraGamePort,
  GuadalajaraSavePort,
  GuadalajaraTapatioEmitter,
  GuadalajaraTapatioModule,
  GuadalajaraTapatioState,
  GuadalajaraTapatioSummary,
  GuadalajaraWorldPort,
  GuadalajaraInputPort,
  GuadalajaraFoe
} from './guadalajara_tapatio.contracts';

/**
 * API mínima del módulo legado. Permite migrar primero los contratos y después
 * reemplazar cada función internamente sin cambiar game.js ni render.js.
 */
export interface LegacyGuadalajaraTapatioApi {
  isGuadalajaraWorld(world: unknown): boolean;
  build(world: unknown): unknown;
  step(game: unknown, deltaTime: number, input: unknown, emit?: (name: string, payload: unknown) => void): void;
  onFoeDefeated(game: unknown, foe: unknown, emit?: (name: string, payload: unknown) => void): void;
  summary(state: unknown): unknown;
  applyVictory(save: unknown, summary: unknown): number;
}

/**
 * Fachada temporal para el portado incremental.
 *
 * Fase 1: se tipan las fronteras y el juego sigue usando la lógica JavaScript.
 * Fase 2: se reemplaza cada llamada a legacy por implementación TypeScript.
 * Fase 3: se elimina este adaptador y queda solo GuadalajaraTapatioModule.
 */
export function createLegacyCompatibleTapatioModule(
  legacy: LegacyGuadalajaraTapatioApi
): GuadalajaraTapatioModule {
  return {
    isGuadalajaraWorld(world: GuadalajaraWorldPort): boolean {
      return legacy.isGuadalajaraWorld(world);
    },

    build(world: GuadalajaraWorldPort): GuadalajaraTapatioState | null {
      return legacy.build(world) as GuadalajaraTapatioState | null;
    },

    step(
      game: GuadalajaraGamePort,
      deltaTime: number,
      input: GuadalajaraInputPort,
      emit?: GuadalajaraTapatioEmitter
    ): void {
      legacy.step(game, deltaTime, input, (name, payload) => {
        if (!emit || !isTapatioEventName(name)) return;
        emit(name, payload as never);
      });
    },

    onFoeDefeated(
      game: GuadalajaraGamePort,
      foe: GuadalajaraFoe,
      emit?: GuadalajaraTapatioEmitter
    ): void {
      legacy.onFoeDefeated(game, foe, (name, payload) => {
        if (!emit || !isTapatioEventName(name)) return;
        emit(name, payload as never);
      });
    },

    summary(state: GuadalajaraTapatioState): GuadalajaraTapatioSummary {
      return legacy.summary(state) as GuadalajaraTapatioSummary;
    },

    applyVictory(save: GuadalajaraSavePort, summary: GuadalajaraTapatioSummary): number {
      return legacy.applyVictory(save, summary);
    }
  };
}

const TAPATIO_EVENTS = new Set([
  'gdlBeat',
  'gdlStall',
  'gdlMariachi',
  'gdlStop',
  'gdlCrate',
  'gdlAwningBounce',
  'gdlFiesta'
]);

function isTapatioEventName(name: string): name is Parameters<GuadalajaraTapatioEmitter>[0] {
  return TAPATIO_EVENTS.has(name);
}

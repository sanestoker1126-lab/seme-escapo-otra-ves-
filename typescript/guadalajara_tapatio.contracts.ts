/* Contratos TypeScript para migrar js/core/guadalajara_tapatio.js sin cambiar todavía el runtime. */

export type SceneId = string;
export type EnemyId = string;
export type TapatioColor = `#${string}`;

export interface Vec2 {
  x: number;
  y: number;
}

export interface PlatformRef {
  id: string;
  scene: number;
  region: 'main' | 'secret' | string;
  x1: number;
  x2: number;
  y: number;
  w: number;
  drop?: boolean;
}

export interface GuadalajaraSceneRef {
  index: number;
  id: SceneId;
  startY: number;
  endY: number;
  x0: number;
  drawW: number;
}

export interface GuadalajaraWorldPort {
  scenes: GuadalajaraSceneRef[];
  platforms: PlatformRef[];
  pickups: GuadalajaraPickup[];
  foes: GuadalajaraFoe[];
}

export type PickupType = 'gem' | 'item' | string;

export interface GuadalajaraPickup {
  id: string;
  type: PickupType;
  x: number;
  y: number;
  scene: number;
  region: 'main' | 'secret' | string;
  got: boolean;
}

export interface GuadalajaraPlayerPort {
  x: number;
  y: number;
  h?: number;
  hp: number;
  maxHp: number;
  ground?: unknown;
  groundV?: number;
  vy: number;
  kickT: number;
  dashT: number;
  airDashes?: number;
  fiestaTapatia?: boolean;
}

export interface GuadalajaraFoe {
  id: EnemyId;
  scene: number;
  region: 'main' | 'secret' | string;
  x: number;
  y: number;
  hp: number;
  maxHp?: number;
  dead: boolean;
  hurtT?: number;
  stunT?: number;
  isBoss?: boolean;
}

export interface GuadalajaraRunPort {
  score: number;
  gems: number;
  kills: number;
  guadalajaraTapatio: GuadalajaraTapatioState;
}

export interface GuadalajaraGamePort {
  P: GuadalajaraPlayerPort;
  world: GuadalajaraWorldPort;
  run: GuadalajaraRunPort;
  tramo: number;
  room?: unknown;
}

export interface GuadalajaraInputPort {
  jumpHeld?: boolean;
}

export type GuadalajaraTapatioEventName =
  | 'gdlBeat'
  | 'gdlStall'
  | 'gdlMariachi'
  | 'gdlStop'
  | 'gdlCrate'
  | 'gdlAwningBounce'
  | 'gdlFiesta';

export interface GuadalajaraTapatioEventMap {
  gdlBeat: { beat: number; scene: number; chapter: Route6Beat };
  gdlStall: { stall: TapatioStall; gift: string; points: number };
  gdlMariachi: { mariachi: TapatioMariachi; stunned: number; points: number };
  gdlStop: { stop: TapatioStop; points: number };
  gdlCrate: { crate: TapatioCrate; hits: number; points: number };
  gdlAwningBounce: { awning: TapatioAwning; points: number };
  gdlFiesta: { count: number };
}

export type GuadalajaraTapatioEmitter = <K extends GuadalajaraTapatioEventName>(
  event: K,
  payload: GuadalajaraTapatioEventMap[K]
) => void;

export interface Route6Beat {
  at: number;
  title: string;
  text: string;
}

export interface TapatioStall {
  id: string;
  scene: number;
  x: number;
  y: number;
  label: 'TEJUINO' | 'TORTAS AHOGADAS' | 'ELOTES' | string;
  stripe: TapatioColor;
  accent: TapatioColor;
  used: boolean;
  steamPhase: number;
}

export interface TapatioMariachi {
  id: string;
  scene: number;
  x: number;
  y: number;
  played: boolean;
  waveT: number;
  waveR: number;
}

export interface TapatioStop {
  id: string;
  scene: number;
  x: number;
  y: number;
  checked: boolean;
  pulse: number;
}

export interface TapatioCrate {
  id: string;
  scene: number;
  x: number;
  y: number;
  smashed: boolean;
}

export interface TapatioAwning {
  id: string;
  scene: number;
  x: number;
  y: number;
  w: number;
  color: TapatioColor;
  squish: number;
  cd: number;
}

export interface TapatioLightLine {
  scene: number;
  x1: number;
  x2: number;
  y: number;
  sag: number;
  umbrellas: boolean;
  seed: number;
}

export interface GuadalajaraTapatioState {
  stalls: TapatioStall[];
  mariachis: TapatioMariachi[];
  stops: TapatioStop[];
  crates: TapatioCrate[];
  awnings: TapatioAwning[];
  lights: TapatioLightLine[];
  notes: TapatioNote[];
  petals: TapatioPetal[];
  stallsGot: number;
  mariachisPlayed: number;
  stopsChecked: number;
  cratesSmashed: number;
  streak: number;
  maxStreak: number;
  streakT: number;
  fiesta: number;
  fiestaMax: number;
  fiestaT: number;
  fiestaCount: number;
  score: number;
  t: number;
  callout: string;
  calloutT: number;
  calloutColor: TapatioColor;
  routeBeats: boolean[];
  routeBeat: number;
  lastScene: number;
  routeGoal: string;
}

export interface TapatioNote extends Vec2 {
  vx: number;
  vy: number;
  sym: string;
  life: number;
}

export interface TapatioPetal extends Vec2 {
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  col: TapatioColor;
  life: number;
}

export interface GuadalajaraTapatioSummary {
  pct: number;
  rank: 'C' | 'B' | 'A' | 'S';
  stallsGot: number;
  stallsTotal: number;
  mariachisPlayed: number;
  mariachisTotal: number;
  stopsChecked: number;
  stopsTotal: number;
  cratesSmashed: number;
  cratesTotal: number;
  maxStreak: number;
  fiestaCount: number;
  acts: number;
  actsTotal: number;
  routeComplete: boolean;
  score: number;
  bonusBank: number;
}

export interface GuadalajaraTapatioModule {
  isGuadalajaraWorld(world: GuadalajaraWorldPort): boolean;
  build(world: GuadalajaraWorldPort): GuadalajaraTapatioState | null;
  step(game: GuadalajaraGamePort, deltaTime: number, input: GuadalajaraInputPort, emit?: GuadalajaraTapatioEmitter): void;
  onFoeDefeated(game: GuadalajaraGamePort, foe: GuadalajaraFoe, emit?: GuadalajaraTapatioEmitter): void;
  summary(state: GuadalajaraTapatioState): GuadalajaraTapatioSummary;
  applyVictory(save: GuadalajaraSavePort, summary: GuadalajaraTapatioSummary): number;
}

export interface GuadalajaraSavePort {
  bank: number;
  guadalajaraTapatio?: {
    bestPct?: number;
    bestStalls?: number;
    bestMariachis?: number;
    bestStops?: number;
    bestCrates?: number;
    bestStreak?: number;
    bestRank?: 'C' | 'B' | 'A' | 'S';
  };
}

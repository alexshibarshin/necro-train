export type SoulId = 'common' | 'swift' | 'wrath';
export type WagonId = 'mortar' | 'coil' | 'harpoon';
export type SectionId = 'locomotive' | WagonId;
export type EnemyKind = 'hound' | 'boarder' | 'blockade' | 'flyer' | 'boss';
export type EnemyFaction = 'monsters' | 'pirates' | 'elementals';
export type Direction = 'left' | 'right';
export type TargetPosition = 'head' | 'middle' | 'rear';
export type StageVariantId = 'monsterlands' | 'ironRoad' | 'spiritStorm';
export type GamePhase = 'briefing' | 'running' | 'paused' | 'intel' | 'victory' | 'defeat';
export type SpeedZone = 'low' | 'green' | 'fast' | 'red';

export interface FurnaceState {
  fuel: number;
  fuelCapacity: number;
  stage: number;
  effects: SoulId[];
  flash: number;
}

export interface SectionState {
  id: SectionId;
  hit: number;
  furnace: FurnaceState;
}

export interface LocomotiveState extends SectionState {
  id: 'locomotive';
  cooldown: number;
  flash: number;
}

export interface WagonState extends SectionState {
  id: WagonId;
  cooldown: number;
  flash: number;
  aimAngle: number;
  targetAngle: number;
  idleTime: number;
}

export interface EnemyState {
  uid: number;
  kind: EnemyKind;
  faction: EnemyFaction;
  direction: Direction;
  waveIndex: number;
  target: SectionId;
  hp: number;
  maxHp: number;
  longitudinal: number;
  lateral: number;
  worldSpeed: number;
  attackWindup: number;
  attacking: boolean;
  attackAnimation: number;
  retreating: boolean;
  hit: number;
  leaked: boolean;
}

export interface CombatFx {
  uid: number;
  kind: 'coil' | 'mortarBlast' | 'harpoonImpact' | 'drop' | 'muzzle' | 'trainImpact' | 'damage' | 'soulFeed' | 'pistol';
  x: number;
  y: number;
  fromX?: number;
  fromY?: number;
  color: string;
  label?: string;
  soul?: SoulId;
  targetStorageIndex?: number;
  collected?: boolean;
  remaining: number;
  duration?: number;
}

export interface ProjectileState {
  uid: number;
  kind: 'mortar' | 'harpoon' | 'pistol';
  source: SectionId;
  targetUid: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  remaining: number;
  duration: number;
  damage: number;
  splashRadius: number;
  factionDamageType: 'physical' | 'elemental';
}

export interface GameState {
  phase: GamePhase;
  previousPhase: GamePhase;
  order: WagonId[];
  seed: number;
  rng: number;
  stageVariant: StageVariantId;
  routeWaves: RouteWave[];
  supplies: SupplyEvent[];
  distance: number;
  totalDistance: number;
  elapsed: number;
  speed: number;
  cargo: number;
  maxCargo: number;
  locomotive: LocomotiveState;
  wagons: WagonState[];
  storage: (SoulId | null)[];
  selectedStorage: number | null;
  overflow: { id: SoulId; remaining: number } | null;
  enemies: EnemyState[];
  activatedSpawns: string[];
  claimedSupplies: number[];
  effects: CombatFx[];
  projectiles: ProjectileState[];
  nextSoulDropIn: number;
  wave: number;
  kills: number;
  soulsCollected: number;
  leaks: number;
  bossKilled: boolean;
  bossEscaped: boolean;
  bossReward: number;
  message: string;
  messageTime: number;
  nextUid: number;
  debugSpeed: number;
}

export interface SpawnPoint {
  id: string;
  distance: number;
  direction: Direction;
  groups: WaveGroup[];
}

export interface WaveGroup {
  kind: EnemyKind;
  count: number;
  target: TargetPosition;
  longitudinalOffset?: number;
}

export interface RouteWave {
  id: string;
  name: string;
  faction: EnemyFaction;
  start: number;
  end: number;
  spawns: SpawnPoint[];
  finale: boolean;
}

export interface SupplyEvent {
  distance: number;
  soul: SoulId;
}

export interface PlacementPreview {
  canAccept: boolean;
  kind: 'locomotive' | 'wagon';
  kicker: string;
  result: string;
  detail: string;
  stage: number;
  burnMultiplier: number;
  fuelSeconds: number;
  newEffect: SoulId | null;
}

export interface WagonReadout {
  active: boolean;
  damageMultiplier: number;
  attackRateMultiplier: number;
  turnMultiplier: number;
  projectileMultiplier: number;
  arc: number;
  range: number;
  fuelSeconds: number;
}

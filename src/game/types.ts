export type TrophyId = 'bone' | 'fang' | 'ichor' | 'soul';
export type WagonId = 'mortar' | 'coil' | 'harpoon';
export type SectionId = 'locomotive' | WagonId;
export type EnemyKind = 'hound' | 'flyer' | 'boarder' | 'blockade' | 'boss';
export type Direction = 'left' | 'right' | 'front' | 'rear';
export type TargetPosition = 'locomotive' | 'head' | 'middle' | 'rear';
export type RecipeId = 'shrapnel' | 'echo' | 'fury' | 'aim';
export type PerkId =
  | 'recipeShrapnel' | 'recipeEcho' | 'recipeFury' | 'recipeAim'
  | 'affinityMortarBone' | 'affinityCoilSoul' | 'affinityHarpoonFang'
  | 'powerBone' | 'powerFang' | 'powerIchor' | 'powerSoul'
  | 'boostMortar' | 'boostCoil' | 'boostHarpoon'
  | 'cargoArmor' | 'engineTuning';
export type GamePhase = 'briefing' | 'running' | 'paused' | 'perk' | 'victory' | 'defeat';

export interface TimedTrophy {
  id: TrophyId;
  remaining: number;
  max: number;
}

export interface FuelState extends TimedTrophy {
  thrust: number;
}

export interface SectionState {
  id: SectionId;
  hit: number;
}

export interface WagonState extends SectionState {
  id: WagonId;
  slots: (TimedTrophy | null)[];
  cooldown: number;
  flash: number;
}

export interface EnemyState {
  uid: number;
  kind: EnemyKind;
  direction: Direction;
  target: SectionId;
  hp: number;
  maxHp: number;
  progress: number;
  attackCooldown: number;
  attached: boolean;
  carrier: boolean;
  trophy: TrophyId;
  wave: number;
  hit: number;
}

export interface CombatFx {
  uid: number;
  kind: 'mortar' | 'coil' | 'harpoon' | 'drop' | 'impact' | 'cargo';
  x: number;
  y: number;
  fromX?: number;
  fromY?: number;
  color: string;
  label?: string;
  remaining: number;
}

export interface GameState {
  phase: GamePhase;
  previousPhase: GamePhase;
  order: WagonId[];
  distance: number;
  totalDistance: number;
  elapsed: number;
  speed: number;
  cargo: number;
  maxCargo: number;
  locomotive: SectionState;
  wagons: WagonState[];
  fuels: (FuelState | null)[];
  storage: (TrophyId | null)[];
  selectedStorage: number | null;
  overflow: { id: TrophyId; remaining: number } | null;
  fragments: Record<TrophyId, number>;
  enemies: EnemyState[];
  waveSpawnTimers: Record<string, number>;
  wavePulses: Record<string, number>;
  activatedWaves: string[];
  claimedSupplies: number[];
  effects: CombatFx[];
  xp: number;
  xpMax: number;
  level: number;
  perks: PerkId[];
  perkChoices: PerkId[];
  unlockedRecipes: RecipeId[];
  affinities: Partial<Record<WagonId, TrophyId>>;
  wave: number;
  kills: number;
  trophiesCollected: number;
  message: string;
  messageTime: number;
  nextUid: number;
  debugSpeed: number;
}

export interface WaveGroup {
  kind: EnemyKind;
  count: number;
  target: TargetPosition;
  trophy: TrophyId;
  carrier?: boolean;
}

export interface RouteWave {
  name: string;
  start: number;
  end: number;
  direction: Direction;
  focus: TargetPosition;
  trophy: TrophyId;
  spawnEverySec: number;
  groups: WaveGroup[];
}

export interface SupplyEvent {
  distance: number;
  trophy: TrophyId;
}

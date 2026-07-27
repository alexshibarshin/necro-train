export type TrophyId = 'bone' | 'fang' | 'claw' | 'eye' | 'heart' | 'carapace';
export type WagonId = 'mortar' | 'coil' | 'harpoon';
export type SectionId = 'locomotive' | WagonId;
export type EnemyKind = 'hound' | 'flyer' | 'boarder' | 'blockade' | 'boss';
export type Direction = 'left' | 'right' | 'rear';
export type TargetPosition = 'locomotive' | 'head' | 'middle' | 'rear';
export type RecipeId = 'shrapnel' | 'echo' | 'fury' | 'aim' | 'execution' | 'breach';
export type StageVariantId = 'flanks' | 'pursuit' | 'heavy';
export type PerkId =
  | 'recipeShrapnel' | 'recipeEcho' | 'recipeFury' | 'recipeAim' | 'recipeExecution' | 'recipeBreach'
  | 'affinityMortarBone' | 'affinityCoilEye' | 'affinityHarpoonFang'
  | 'powerBone' | 'powerFang' | 'powerClaw' | 'powerEye' | 'powerHeart' | 'powerCarapace'
  | 'boostMortar' | 'boostCoil' | 'boostHarpoon'
  | 'cargoArmor' | 'engineTuning';
export type GamePhase = 'briefing' | 'running' | 'paused' | 'intel' | 'perk' | 'victory' | 'defeat';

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
  aimAngle: number;
  targetAngle: number;
  idleTime: number;
}

export interface EnemyState {
  uid: number;
  kind: EnemyKind;
  direction: Direction;
  target: SectionId;
  hp: number;
  maxHp: number;
  progress: number;
  spawnOffset: number;
  attackCooldown: number;
  attached: boolean;
  carrier: boolean;
  trophy: TrophyId | null;
  wave: number;
  hit: number;
  attackAnimation: number;
  exposedRemaining: number;
  exposedDamageBonus: number;
}

export interface CombatFx {
  uid: number;
  kind: 'coil' | 'mortarBlast' | 'harpoonImpact' | 'drop' | 'impact' | 'cargo' | 'muzzle' | 'enemyMuzzle' | 'trainImpact' | 'damage';
  x: number;
  y: number;
  fromX?: number;
  fromY?: number;
  color: string;
  label?: string;
  trophy?: TrophyId;
  targetStorageIndex?: number;
  remaining: number;
  duration?: number;
}

export interface ProjectileState {
  uid: number;
  kind: 'mortar' | 'harpoon';
  source: WagonId;
  targetUid: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  remaining: number;
  duration: number;
  damage: number;
  splashRadius: number;
  exposureBonus: number;
  label?: string;
}

export interface EnemyProjectileState {
  uid: number;
  kind: 'spit' | 'soulBolt';
  sourceUid: number;
  target: SectionId;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  remaining: number;
  duration: number;
  damage: number;
}

export interface GameState {
  phase: GamePhase;
  previousPhase: GamePhase;
  order: WagonId[];
  seed: number;
  stageVariant: StageVariantId;
  routeWaves: RouteWave[];
  supplies: SupplyEvent[];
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
  trophyBag: TrophyId[];
  trophyBagCycle: number;
  selectedStorage: number | null;
  overflow: { id: TrophyId; remaining: number } | null;
  enemies: EnemyState[];
  waveSpawnTimers: Record<string, number>;
  wavePulses: Record<string, number>;
  activatedWaves: string[];
  claimedSupplies: number[];
  effects: CombatFx[];
  projectiles: ProjectileState[];
  enemyProjectiles: EnemyProjectileState[];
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
  autoCombatEnabled: boolean;
  autoActionCooldown: number;
  debugSpeed: number;
}

export interface WaveGroup {
  kind: EnemyKind;
  count: number;
  target: TargetPosition;
  carrier?: boolean;
}

export interface RouteWave {
  name: string;
  start: number;
  end: number;
  direction: Direction;
  focus: TargetPosition;
  spawnEverySec: number;
  groups: WaveGroup[];
}

export interface SupplyEvent {
  distance: number;
  trophy: TrophyId;
}

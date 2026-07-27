import { GAME_CONFIG } from '../config';
import type {
  CombatFx,
  Direction,
  EnemyProjectileState,
  EnemyState,
  FuelState,
  GamePhase,
  GameState,
  PerkId,
  ProjectileState,
  RecipeId,
  RouteWave,
  SectionId,
  StageVariantId,
  SupplyEvent,
  TargetPosition,
  TrophyId,
  WagonId,
  WagonState,
} from './types';

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;
const normalizeAngle = (angle: number) => ((angle % 360) + 360) % 360;
const angleDelta = (from: number, to: number) => ((to - from + 540) % 360) - 180;
const angleTo = (from: { x: number; y: number }, to: { x: number; y: number }) =>
  normalizeAngle(Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI);

const DIRECTION_LABELS: Record<Direction, string> = {
  left: 'СЛЕВА',
  right: 'СПРАВА',
  rear: 'С ХВОСТА',
};

const DIRECTION_SYMBOLS: Record<Direction, string> = {
  left: '◀',
  right: '▶',
  rear: '▲',
};

function seeded(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function freshSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
}

function variantFor(seed: number): StageVariantId {
  const variants: StageVariantId[] = ['flanks', 'pursuit', 'heavy'];
  return variants[seed % variants.length];
}

function buildRoute(seed: number, variantId: StageVariantId): RouteWave[] {
  const random = seeded(seed);
  const variant = GAME_CONFIG.stageVariants[variantId];
  const focusChoices: TargetPosition[] = ['head', 'middle', 'rear'];

  return GAME_CONFIG.routeWaves.map((source, index) => {
    const direction = variant.directions[index % variant.directions.length];
    const startJitter = Math.round((random() - 0.5) * 130);
    const lengthJitter = 0.9 + random() * 0.2;
    const start = Math.max(300, source.start + startJitter);
    const duration = (source.end - source.start) * variant.lengthMultiplier * lengthJitter;
    const end = Math.min(GAME_CONFIG.route.totalDistance - 120, Math.round(start + duration));
    const focus: TargetPosition = direction === 'rear'
      ? (random() > 0.28 ? 'rear' : 'middle')
      : focusChoices[Math.floor(random() * focusChoices.length)];
    const groups = source.groups.map((group, groupIndex) => {
      let kind = group.kind;
      let count = group.count;
      if (variantId === 'heavy' && groupIndex === 0 && index % 3 !== 0 && kind !== 'boss') {
        kind = 'blockade';
        count = 1;
      }
      if (variantId === 'flanks' && (kind === 'hound' || kind === 'flyer')) count += 1;
      if (variantId === 'pursuit' && groupIndex === 0 && kind !== 'boss') kind = index % 2 ? 'boarder' : 'hound';
      const target = direction === 'rear'
        ? (groupIndex === 0 ? 'rear' : 'middle')
        : (groupIndex === 0 ? focus : group.target);
      return { ...group, kind, count, target };
    });

    return {
      ...source,
      start,
      end,
      direction,
      focus,
      spawnEverySec: source.spawnEverySec * variant.spawnMultiplier * (0.92 + random() * 0.16),
      groups,
    };
  });
}

function buildSupplies(seed: number): SupplyEvent[] {
  const random = seeded(seed ^ 0x91e10da5);
  let bag: TrophyId[] = [];
  const draw = () => {
    if (!bag.length) {
      bag = [...GAME_CONFIG.trophies.order];
      for (let index = bag.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(random() * (index + 1));
        [bag[index], bag[swap]] = [bag[swap], bag[index]];
      }
    }
    return bag.shift()!;
  };
  return GAME_CONFIG.route.supplies.map((supply) => ({
    distance: Math.round(clamp(supply.distance + (random() - 0.5) * 180, 220, GAME_CONFIG.route.totalDistance - 180)),
    trophy: draw(),
  }));
}

function drawTrophy(game: GameState) {
  if (!game.trophyBag.length) {
    const random = seeded(game.seed ^ Math.imul(game.trophyBagCycle + 1, 0x9e3779b1));
    game.trophyBag = [...GAME_CONFIG.trophies.order];
    for (let index = game.trophyBag.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(random() * (index + 1));
      [game.trophyBag[index], game.trophyBag[swap]] = [game.trophyBag[swap], game.trophyBag[index]];
    }
    game.trophyBagCycle += 1;
  }
  return game.trophyBag.shift()!;
}

function setMessage(game: GameState, message: string, seconds = 2.2) {
  game.message = message;
  game.messageTime = seconds;
}

function sectionY(game: GameState, id: SectionId) {
  if (id === 'locomotive') return 22;
  const index = game.order.indexOf(id);
  return 40 + index * 16;
}

function sectionIndex(game: GameState, id: SectionId) {
  return id === 'locomotive' ? 0 : game.order.indexOf(id) + 1;
}

function resolveTarget(game: GameState, position: TargetPosition): SectionId {
  if (position === 'locomotive') return 'locomotive';
  if (position === 'head') return game.order[0];
  if (position === 'middle') return game.order[1];
  return game.order[2];
}

function section(game: GameState, id: SectionId) {
  return id === 'locomotive' ? game.locomotive : game.wagons.find((wagon) => wagon.id === id)!;
}

function wagonOrigin(game: GameState, id: WagonId) {
  return { x: 50, y: sectionY(game, id) };
}

export function directionLabel(direction: Direction) {
  return DIRECTION_LABELS[direction];
}

export function directionSymbol(direction: Direction) {
  return DIRECTION_SYMBOLS[direction];
}

export function enemyPosition(game: GameState, enemy: EnemyState) {
  const y = sectionY(game, enemy.target);
  const wobble = ((enemy.uid * 17) % 9) - 4;
  const approach = clamp(enemy.progress, 0, 1);
  const sideScatter = enemy.spawnOffset * lerp(7, 3, approach);
  if (enemy.direction === 'left') return { x: 2 + enemy.progress * 18, y: y + wobble + sideScatter };
  if (enemy.direction === 'right') return { x: 98 - enemy.progress * 18, y: y + wobble + sideScatter };
  const rearScatter = enemy.spawnOffset * lerp(20, 7, approach);
  return { x: 50 + rearScatter, y: 98 - enemy.progress * 10 };
}

export function projectilePosition(projectile: ProjectileState) {
  const progress = clamp(1 - projectile.remaining / projectile.duration, 0, 1);
  const arc = projectile.kind === 'mortar' ? Math.sin(progress * Math.PI) * 12 : 0;
  return {
    x: lerp(projectile.fromX, projectile.toX, progress),
    y: lerp(projectile.fromY, projectile.toY, progress) - arc,
    progress,
  };
}

export function enemyProjectilePosition(projectile: EnemyProjectileState) {
  const progress = clamp(1 - projectile.remaining / projectile.duration, 0, 1);
  const arc = Math.sin(progress * Math.PI) * (projectile.kind === 'spit' ? 5 : 9);
  return {
    x: lerp(projectile.fromX, projectile.toX, progress),
    y: lerp(projectile.fromY, projectile.toY, progress) - arc,
    progress,
  };
}

export function currentThreat(game: GameState) {
  return game.routeWaves.find((wave) => game.distance >= wave.start && game.distance <= wave.end) ?? null;
}

export function relevantThreat(game: GameState) {
  return currentThreat(game) ?? game.routeWaves.find((wave) => wave.start > game.distance) ?? null;
}

export function speedZone(speed: number) {
  if (speed >= GAME_CONFIG.train.redZone) return 'red' as const;
  if (speed >= GAME_CONFIG.train.greenZone[0] && speed <= GAME_CONFIG.train.greenZone[1]) return 'green' as const;
  if (speed > GAME_CONFIG.train.greenZone[1]) return 'fast' as const;
  return 'low' as const;
}

function engineTargetSpeed(game: GameState, addedThrust = 0) {
  const activeThrust = game.fuels.reduce((sum, fuel) => sum + (fuel?.thrust ?? 0), 0);
  return clamp(GAME_CONFIG.train.baseSpeed + activeThrust + addedThrust, GAME_CONFIG.train.minSpeed, GAME_CONFIG.train.maxSpeed);
}

export interface TrophyEffect {
  extraTargets: number;
  damageBonus: number;
  attackSpeedBonus: number;
  turnSpeedBonus: number;
  exposureBonus: number;
  woundedDamageBonus: number;
  armorDamageBonus: number;
  favorite: boolean;
  label: string;
}

export function trophyEffect(game: GameState, id: TrophyId, wagon?: WagonState): TrophyEffect {
  const powerMultiplier = game.perks.includes(`power${id[0].toUpperCase()}${id.slice(1)}` as PerkId)
    ? GAME_CONFIG.combat.trophyPowerMultiplier
    : 1;
  let extraTargets = id === 'bone' ? 1 : 0;
  let damageBonus = id === 'fang' ? 0.3 * powerMultiplier : 0;
  let attackSpeedBonus = id === 'claw' ? 0.3 * powerMultiplier : 0;
  let turnSpeedBonus = 0;
  let exposureBonus = id === 'eye' ? 0.2 * powerMultiplier : 0;
  let woundedDamageBonus = id === 'heart' ? 0.45 * powerMultiplier : 0;
  let armorDamageBonus = id === 'carapace' ? 0.6 * powerMultiplier : 0;
  const favorite = Boolean(wagon && game.affinities[wagon.id] === id);

  if (favorite) {
    extraTargets *= 2;
    damageBonus *= 2;
    attackSpeedBonus *= 2;
    turnSpeedBonus *= 2;
    exposureBonus *= 2;
    woundedDamageBonus *= 2;
    armorDamageBonus *= 2;
  }

  const label = id === 'bone'
    ? `+${extraTargets} ${extraTargets === 1 ? 'цель' : extraTargets < 5 ? 'цели' : 'целей'}`
    : id === 'fang'
      ? `+${Math.round(damageBonus * 100)}% урона`
      : id === 'claw'
        ? `+${Math.round(attackSpeedBonus * 100)}% скорости`
        : id === 'eye'
          ? `Уязвимость +${Math.round(exposureBonus * 100)}%`
          : id === 'heart'
            ? `+${Math.round(woundedDamageBonus * 100)}% раненым`
            : `+${Math.round(armorDamageBonus * 100)}% по броне`;

  return {
    extraTargets,
    damageBonus,
    attackSpeedBonus,
    turnSpeedBonus,
    exposureBonus,
    woundedDamageBonus,
    armorDamageBonus,
    favorite,
    label,
  };
}

export function activeRecipe(game: GameState, wagon: WagonState) {
  const ids = wagon.slots.filter(Boolean).map((slot) => slot!.id);
  if (ids.length !== 2 || ids[0] === ids[1]) return null;
  const recipeId = GAME_CONFIG.recipes.order.find((id) => {
    if (!game.unlockedRecipes.includes(id)) return false;
    const pair = GAME_CONFIG.recipes.definitions[id].pair;
    return pair.every((component) => ids.includes(component));
  });
  if (!recipeId) return null;
  const recipe = GAME_CONFIG.recipes.definitions[recipeId];
  return { id: recipeId, name: recipe.name, effect: recipe.effect };
}

function initialAffinities(): Partial<Record<WagonId, TrophyId>> {
  if (!GAME_CONFIG.rules.affinitiesStartUnlocked) return {};
  return { mortar: 'bone', coil: 'eye', harpoon: 'fang' };
}

export function createInitialGame(
  order: WagonId[] = ['mortar', 'coil', 'harpoon'],
  seed = freshSeed(),
): GameState {
  const stageVariant = variantFor(seed);
  const wagons = order.map((id, index) => {
    const aimAngle = GAME_CONFIG.wagons[id].defaultAimAngle;
    return {
      id,
      hit: 0,
      slots: [null, null],
      cooldown: index * 0.18,
      flash: 0,
      aimAngle,
      targetAngle: aimAngle,
      idleTime: 0,
    };
  }) satisfies WagonState[];

  return {
    phase: 'briefing',
    previousPhase: 'running',
    order: [...order],
    seed,
    stageVariant,
    routeWaves: buildRoute(seed, stageVariant),
    supplies: buildSupplies(seed),
    distance: 0,
    totalDistance: GAME_CONFIG.route.totalDistance,
    elapsed: 0,
    speed: GAME_CONFIG.train.initialSpeed,
    cargo: GAME_CONFIG.train.maxCargo,
    maxCargo: GAME_CONFIG.train.maxCargo,
    locomotive: { id: 'locomotive', hit: 0 },
    wagons,
    fuels: [null, null],
    storage: [...GAME_CONFIG.trophies.initialStorage],
    trophyBag: [],
    trophyBagCycle: 0,
    selectedStorage: null,
    overflow: null,
    enemies: [],
    waveSpawnTimers: {},
    wavePulses: {},
    activatedWaves: [],
    claimedSupplies: [],
    effects: [],
    projectiles: [],
    enemyProjectiles: [],
    xp: 0,
    xpMax: GAME_CONFIG.progression.initialXpMax,
    level: 0,
    perks: [],
    perkChoices: [],
    unlockedRecipes: [],
    affinities: initialAffinities(),
    wave: 0,
    kills: 0,
    trophiesCollected: 0,
    message: 'Прозрачные конусы показывают текущие сектора огня',
    messageTime: 5,
    nextUid: 1,
    autoCombatEnabled: false,
    autoActionCooldown: 0,
    debugSpeed: 1,
  };
}

function receiveTrophy(game: GameState, id: TrophyId, source = 'Трофей') {
  const free = game.storage.indexOf(null);
  if (free >= 0) {
    game.storage[free] = id;
    game.trophiesCollected += 1;
    setMessage(game, `${source}: ${GAME_CONFIG.trophies.definitions[id].short}`);
    return free;
  }
  if (!game.overflow) {
    game.overflow = { id, remaining: GAME_CONFIG.trophies.overflowWarningSec };
    setMessage(game, 'Хранилище заполнено — используйте трофей', 1.8);
  }
  return null;
}

function addFuel(game: GameState, id: TrophyId) {
  const definition = GAME_CONFIG.trophies.definitions[id].fuel;
  const thrustMultiplier = game.perks.includes('engineTuning') ? 1.2 : 1;
  const fuel: FuelState = {
    id,
    max: definition.duration,
    remaining: definition.duration,
    thrust: definition.thrust * thrustMultiplier,
  };
  const empty = game.fuels.indexOf(null);
  if (empty >= 0) game.fuels[empty] = fuel;
}

function damageCargo(game: GameState, rawDamage: number, target: SectionId, showFx = true) {
  const reduction = game.perks.includes('cargoArmor') ? GAME_CONFIG.train.armorReduction : 0;
  const damage = rawDamage * (1 - reduction);
  game.cargo = Math.max(0, game.cargo - damage);
  section(game, target).hit = 0.42;

  if (showFx) {
    game.effects.push({
      uid: game.nextUid++,
      kind: 'trainImpact',
      x: 50,
      y: sectionY(game, target),
      color: '#ff6546',
      label: `${Math.ceil(damage)} ГРУЗ`,
      remaining: 0.85,
    });
  }

  if (game.cargo <= 0) {
    game.phase = 'defeat';
    setMessage(game, 'Груз уничтожен');
  }
}

function spawnPulse(game: GameState, wave: RouteWave, waveIndex: number) {
  const key = String(waveIndex);
  const pulse = game.wavePulses[key] ?? 0;
  const group = wave.groups[pulse % wave.groups.length];
  const definition = GAME_CONFIG.enemies[group.kind];
  const variant = GAME_CONFIG.stageVariants[game.stageVariant];
  const scale = (1 + waveIndex * GAME_CONFIG.combat.waveHealthScale) * variant.healthMultiplier;
  const target = resolveTarget(game, group.target);

  for (let index = 0; index < group.count; index += 1) {
    const uid = game.nextUid++;
    const randomBits = (Math.imul(uid, 2654435761) ^ game.seed ^ Math.imul(waveIndex + 1, 2246822519)) >>> 0;
    const carrier = group.kind === 'boss' || Boolean(index === 0 && group.carrier && pulse % 2 === 0);
    const trophy = carrier ? drawTrophy(game) : null;
    game.enemies.push({
      uid,
      kind: group.kind,
      direction: wave.direction,
      target,
      hp: definition.hp * scale,
      maxHp: definition.hp * scale,
      progress: Math.max(-0.1, 0.01 - index * 0.055),
      spawnOffset: randomBits / 4294967295 * 2 - 1,
      attackCooldown: definition.attackRate,
      attached: false,
      carrier,
      trophy,
      wave: waveIndex,
      hit: 0,
      attackAnimation: 0,
      exposedRemaining: 0,
      exposedDamageBonus: 0,
    });
  }

  game.wavePulses[key] = pulse + 1;
  game.wave = Math.max(game.wave, waveIndex + 1);
}

function spawnDueWaves(game: GameState, dt: number) {
  game.routeWaves.forEach((wave, waveIndex) => {
    if (game.distance < wave.start || game.distance > wave.end) return;
    const key = String(waveIndex);
    if (!game.activatedWaves.includes(key)) {
      game.activatedWaves.push(key);
      game.waveSpawnTimers[key] = 0;
      setMessage(game, `${directionSymbol(wave.direction)} ${wave.name} · ${directionLabel(wave.direction)}`, 2.4);
    }

    game.waveSpawnTimers[key] = (game.waveSpawnTimers[key] ?? 0) - dt;
    if (game.waveSpawnTimers[key] <= 0) {
      spawnPulse(game, wave, waveIndex);
      game.waveSpawnTimers[key] += wave.spawnEverySec;
    }
  });
}

function launchEnemyProjectile(game: GameState, enemy: EnemyState) {
  const definition = GAME_CONFIG.enemies[enemy.kind];
  if (definition.attackType === 'melee') return;
  const origin = enemyPosition(game, enemy);
  const duration = definition.projectileDuration;
  game.enemyProjectiles.push({
    uid: game.nextUid++,
    kind: definition.attackType,
    sourceUid: enemy.uid,
    target: enemy.target,
    fromX: origin.x,
    fromY: origin.y,
    toX: 50,
    toY: sectionY(game, enemy.target),
    remaining: duration,
    duration,
    damage: definition.damage,
  });
  game.effects.push({
    uid: game.nextUid++,
    kind: 'enemyMuzzle',
    x: origin.x,
    y: origin.y,
    color: definition.attackType === 'soulBolt' ? '#d36cff' : '#9cff5c',
    remaining: 0.42,
  });
}

function updateEnemies(game: GameState, dt: number) {
  const survivors: EnemyState[] = [];
  for (const enemy of game.enemies) {
    enemy.hit = Math.max(0, enemy.hit - dt);
    enemy.attackAnimation = Math.max(0, enemy.attackAnimation - dt);
    enemy.exposedRemaining = Math.max(0, enemy.exposedRemaining - dt);
    if (enemy.exposedRemaining <= 0) enemy.exposedDamageBonus = 0;
    const definition = GAME_CONFIG.enemies[enemy.kind];
    const wave = game.routeWaves[enemy.wave];
    const leaving = game.distance > wave.end;

    if (leaving) {
      enemy.attached = false;
      enemy.progress -= GAME_CONFIG.route.retreatRate * dt;
      if (enemy.progress <= -0.08) {
        if (enemy.carrier && enemy.trophy) {
          game.trophyBag.unshift(enemy.trophy);
        }
        continue;
      }
      survivors.push(enemy);
      continue;
    }

    if (!enemy.attached && enemy.progress < definition.attackAt) {
      const speedDelta = Math.max(0, game.speed - GAME_CONFIG.train.baseSpeed);
      const pursuitReduction = clamp(
        speedDelta / (GAME_CONFIG.train.maxSpeed - GAME_CONFIG.train.baseSpeed) * GAME_CONFIG.combat.pursuitSpeedReductionMax,
        0,
        GAME_CONFIG.combat.pursuitSpeedReductionMax,
      );
      enemy.progress += definition.speed * (1 - pursuitReduction) * dt;
    }
    enemy.progress = clamp(enemy.progress, -0.1, definition.attackAt);

    if (enemy.progress >= definition.attackAt) {
      if (definition.attackAt >= 1 && enemy.progress >= 1) {
        enemy.progress = 1;
        enemy.attached = true;
      }
      enemy.attackCooldown -= dt;
      if (enemy.attackCooldown <= 0) {
        enemy.attackAnimation = definition.attackType === 'melee' ? 0.36 : 0.5;
        if (definition.attackType === 'melee') {
          damageCargo(game, definition.damage, enemy.target);
        } else {
          launchEnemyProjectile(game, enemy);
        }
        enemy.attackCooldown = definition.attackRate;
      }
    }
    survivors.push(enemy);
  }
  game.enemies = survivors;
}

function updateEnemyProjectiles(game: GameState, dt: number) {
  const active: EnemyProjectileState[] = [];
  for (const projectile of game.enemyProjectiles) {
    projectile.remaining -= dt;
    if (projectile.remaining > 0) {
      active.push(projectile);
      continue;
    }
    damageCargo(game, projectile.damage, projectile.target);
  }
  game.enemyProjectiles = active;
}

function sectionFactor(game: GameState, wagon: WagonState, target: SectionId) {
  const distance = Math.abs(sectionIndex(game, wagon.id) - sectionIndex(game, target));
  return Math.pow(GAME_CONFIG.combat.sectionFalloff, distance);
}

interface AttackStats {
  damage: number;
  rate: number;
  targets: number;
  range: number;
  turnSpeedMultiplier: number;
  exposureBonus: number;
  woundedDamageBonus: number;
  armorDamageBonus: number;
  extraTargetDamageMultiplier: number;
  recipe: ReturnType<typeof activeRecipe>;
}

function attackStats(game: GameState, wagon: WagonState): AttackStats {
  const definition = GAME_CONFIG.wagons[wagon.id];
  let damageBonus = 0;
  let attackSpeedBonus = 0;
  let turnSpeedBonus = 0;
  let exposureBonus = 0;
  let woundedDamageBonus = 0;
  let armorDamageBonus = 0;
  let extraTargets = 0;

  wagon.slots.filter(Boolean).forEach((slot) => {
    const effect = trophyEffect(game, slot!.id, wagon);
    damageBonus += effect.damageBonus;
    attackSpeedBonus += effect.attackSpeedBonus;
    turnSpeedBonus += effect.turnSpeedBonus;
    exposureBonus += effect.exposureBonus;
    woundedDamageBonus += effect.woundedDamageBonus;
    armorDamageBonus += effect.armorDamageBonus;
    extraTargets += effect.extraTargets;
  });

  if (game.perks.includes(`boost${wagon.id[0].toUpperCase()}${wagon.id.slice(1)}` as PerkId)) {
    damageBonus += GAME_CONFIG.combat.wagonPerkDamageBonus;
  }

  const recipe = activeRecipe(game, wagon);
  if (recipe?.id === 'shrapnel') extraTargets += GAME_CONFIG.combat.recipeShrapnelExtraTargets;
  if (recipe?.id === 'fury') attackSpeedBonus += GAME_CONFIG.combat.recipeFuryAttackSpeedBonus;
  if (recipe?.id === 'execution') woundedDamageBonus += GAME_CONFIG.combat.recipeExecutionDamageBonus;
  if (recipe?.id === 'breach') armorDamageBonus += GAME_CONFIG.combat.recipeBreachDamageBonus;
  const hasTrophies = wagon.slots.some(Boolean);

  return {
    damage: definition.damage * (1 + damageBonus) * (hasTrophies ? 1 : GAME_CONFIG.combat.emptyWagonDamageMultiplier),
    rate: definition.rate / (1 + attackSpeedBonus),
    targets: definition.baseTargets + extraTargets,
    range: definition.range,
    turnSpeedMultiplier: 1 + turnSpeedBonus,
    exposureBonus,
    woundedDamageBonus,
    armorDamageBonus,
    extraTargetDamageMultiplier: game.perks.includes('powerBone') && wagon.slots.some((slot) => slot?.id === 'bone')
      ? GAME_CONFIG.combat.poweredExtraTargetDamageMultiplier
      : GAME_CONFIG.combat.extraTargetDamageMultiplier,
    recipe,
  };
}

export function wagonReadout(game: GameState, wagon: WagonState) {
  const stats = attackStats(game, wagon);
  return {
    damage: Math.round(stats.damage),
    rate: Number(stats.rate.toFixed(1)),
    targets: Math.max(1, Math.round(stats.targets)),
    range: Math.round(stats.range),
    turn: GAME_CONFIG.wagons[wagon.id].turnSpeed,
    efficiency: wagon.slots.some(Boolean) ? 1 : GAME_CONFIG.combat.emptyWagonDamageMultiplier,
    arc: GAME_CONFIG.wagons[wagon.id].arcDegrees,
    recipe: stats.recipe,
  };
}

function targetScore(game: GameState, wagon: WagonState, enemy: EnemyState) {
  const definition = GAME_CONFIG.wagons[wagon.id];
  const positionScore = enemy.progress * 70;
  const reachScore = sectionFactor(game, wagon, enemy.target) * 30;
  if (definition.attackType === 'harpoon') return positionScore + reachScore + enemy.maxHp / 12;
  if (definition.attackType === 'mortar') {
    const origin = enemyPosition(game, enemy);
    const cluster = game.enemies.filter((other) => {
      if (other.hp <= 0 || other.direction !== enemy.direction) return false;
      const position = enemyPosition(game, other);
      return Math.hypot(position.x - origin.x, position.y - origin.y) <= definition.splashRadius;
    }).length;
    return positionScore + reachScore + cluster * 18;
  }
  return positionScore + reachScore;
}

function eligibleTargets(game: GameState, wagon: WagonState, stats: AttackStats) {
  const origin = wagonOrigin(game, wagon.id);
  return game.enemies
    .filter((enemy) => {
      if (enemy.hp <= 0) return false;
      const position = enemyPosition(game, enemy);
      return Math.hypot(position.x - origin.x, position.y - origin.y) <= stats.range;
    })
    .sort((a, b) => targetScore(game, wagon, b) - targetScore(game, wagon, a));
}

function trackableTargets(game: GameState, wagon: WagonState, stats: AttackStats) {
  const origin = wagonOrigin(game, wagon.id);
  return game.enemies
    .filter((enemy) => {
      if (enemy.hp <= 0) return false;
      const current = enemyPosition(game, enemy);
      const contact = enemyPosition(game, { ...enemy, progress: 1 });
      const currentDistance = Math.hypot(current.x - origin.x, current.y - origin.y);
      const contactDistance = Math.hypot(contact.x - origin.x, contact.y - origin.y);
      return Math.min(currentDistance, contactDistance) <= stats.range;
    })
    .sort((a, b) => targetScore(game, wagon, b) - targetScore(game, wagon, a));
}

function damageEnemy(game: GameState, enemy: EnemyState, damage: number) {
  if (enemy.hp <= 0) return;
  const actualDamage = Math.min(enemy.hp, damage);
  enemy.hp -= damage;
  enemy.hit = 0.18;
  const position = enemyPosition(game, enemy);
  game.effects.push({
    uid: game.nextUid++,
    kind: 'damage',
    x: position.x,
    y: position.y - 2,
    color: '#fff0c7',
    label: `${Math.max(1, Math.round(actualDamage))}`,
    remaining: 0.72,
  });
}

function exposeEnemy(enemy: EnemyState, bonus: number) {
  if (bonus <= 0 || enemy.hp <= 0) return;
  enemy.exposedRemaining = GAME_CONFIG.combat.eyeExposureDurationSec;
  enemy.exposedDamageBonus = Math.max(enemy.exposedDamageBonus, bonus);
}

function pushMuzzle(game: GameState, wagon: WagonState) {
  const origin = wagonOrigin(game, wagon.id);
  game.effects.push({
    uid: game.nextUid++,
    kind: 'muzzle',
    x: origin.x,
    y: origin.y,
    color: GAME_CONFIG.wagons[wagon.id].color,
    remaining: 0.28,
  });
}

function launchProjectile(
  game: GameState,
  wagon: WagonState,
  target: EnemyState,
  damage: number,
  label?: string,
  exposureBonus = 0,
) {
  const definition = GAME_CONFIG.wagons[wagon.id];
  const origin = wagonOrigin(game, wagon.id);
  const position = enemyPosition(game, target);
  const duration = definition.attackType === 'mortar' ? 0.72 : 0.42;
  game.projectiles.push({
    uid: game.nextUid++,
    kind: definition.attackType as 'mortar' | 'harpoon',
    source: wagon.id,
    targetUid: target.uid,
    fromX: origin.x,
    fromY: origin.y,
    toX: position.x,
    toY: position.y,
    remaining: duration,
    duration,
    damage: damage * sectionFactor(game, wagon, target.target),
    splashRadius: definition.splashRadius,
    exposureBonus,
    label,
  });
}

function fireCoil(
  game: GameState,
  wagon: WagonState,
  targets: EnemyState[],
  stats: AttackStats,
) {
  const definition = GAME_CONFIG.wagons.coil;
  let from = wagonOrigin(game, wagon.id);
  targets.forEach((target, index) => {
    const position = enemyPosition(game, target);
    const targetMultiplier = conditionalDamageMultiplier(target, stats);
    const extraTargetMultiplier = index === 0 ? 1 : stats.extraTargetDamageMultiplier;
    const damage = stats.damage * sectionFactor(game, wagon, target.target) * Math.pow(0.82, index) * targetMultiplier * extraTargetMultiplier;
    damageEnemy(game, target, damage);
    exposeEnemy(target, stats.exposureBonus);
    game.effects.push({
      uid: game.nextUid++,
      kind: 'coil',
      x: position.x,
      y: position.y,
      fromX: from.x,
      fromY: from.y,
      color: definition.color,
      label: index === 0 ? stats.recipe?.name : undefined,
      remaining: 0.32,
    });
    from = position;
  });
}

function conditionalDamageMultiplier(target: EnemyState, stats: AttackStats) {
  let multiplier = 1;
  if (target.hp / target.maxHp <= 0.5) multiplier += stats.woundedDamageBonus;
  if (GAME_CONFIG.enemies[target.kind].armored) multiplier += stats.armorDamageBonus;
  if (target.exposedRemaining > 0) multiplier += target.exposedDamageBonus;
  if (stats.recipe?.id === 'aim' && target.progress <= GAME_CONFIG.combat.aimFarProgress) {
    multiplier += GAME_CONFIG.combat.aimFarDamageBonus;
  }
  return multiplier;
}

function updateAim(wagon: WagonState, desired: number, dt: number, returning = false, speedMultiplier = 1) {
  const definition = GAME_CONFIG.wagons[wagon.id];
  wagon.targetAngle = normalizeAngle(desired);
  const delta = angleDelta(wagon.aimAngle, wagon.targetAngle);
  const speed = definition.turnSpeed * speedMultiplier * (returning ? definition.returnSpeedMultiplier : 1);
  const step = speed * dt;
  wagon.aimAngle += Math.abs(delta) <= step ? delta : Math.sign(delta) * step;
}

function updateWagons(game: GameState, dt: number) {
  for (const wagon of game.wagons) {
    wagon.hit = Math.max(0, wagon.hit - dt);
    wagon.flash = Math.max(0, wagon.flash - dt);
    wagon.cooldown -= dt;
    const stats = attackStats(game, wagon);
    const tracked = trackableTargets(game, wagon, stats);
    const candidates = eligibleTargets(game, wagon, stats);

    if (!tracked.length) {
      wagon.idleTime += dt;
      if (wagon.idleTime > 0.35) updateAim(wagon, GAME_CONFIG.wagons[wagon.id].defaultAimAngle, dt, true);
      continue;
    }

    wagon.idleTime = 0;
    const origin = wagonOrigin(game, wagon.id);
    const desiredAngle = angleTo(origin, enemyPosition(game, tracked[0]));
    updateAim(wagon, desiredAngle, dt, false, stats.turnSpeedMultiplier);
    if (!candidates.length) continue;
    if (wagon.cooldown > 0) continue;

    const definition = GAME_CONFIG.wagons[wagon.id];
    const aimedTargets = candidates.filter((enemy) => {
      const targetAngle = angleTo(origin, enemyPosition(game, enemy));
      return Math.abs(angleDelta(wagon.aimAngle, targetAngle)) <= definition.arcDegrees / 2;
    });
    if (!aimedTargets.length) continue;
    const count = Math.max(1, Math.round(stats.targets));
    const selected = aimedTargets.slice(0, count);
    pushMuzzle(game, wagon);

    if (definition.attackType === 'coil') {
      fireCoil(game, wagon, selected, stats);
    } else {
      selected.forEach((target, index) => launchProjectile(
        game,
        wagon,
        target,
        stats.damage * conditionalDamageMultiplier(target, stats)
          * (index === 0 ? 1 : stats.extraTargetDamageMultiplier)
          * (definition.attackType === 'harpoon' && GAME_CONFIG.enemies[target.kind].armored
          ? 1 + definition.armorBonus
          : 1),
        index === 0 ? stats.recipe?.name : undefined,
        stats.exposureBonus,
      ));
    }

    if (stats.recipe?.id === 'echo' && selected.length) {
      if (definition.attackType === 'coil') {
        fireCoil(game, wagon, selected, { ...stats, damage: stats.damage * GAME_CONFIG.combat.echoDamageMultiplier });
      } else {
        selected.forEach((target, index) => launchProjectile(
          game,
          wagon,
          target,
          stats.damage * conditionalDamageMultiplier(target, stats)
            * GAME_CONFIG.combat.echoDamageMultiplier
            * (index === 0 ? 1 : stats.extraTargetDamageMultiplier)
            * (definition.attackType === 'harpoon' && GAME_CONFIG.enemies[target.kind].armored
              ? 1 + definition.armorBonus
              : 1),
          index === 0 ? 'ЭХО' : undefined,
          stats.exposureBonus,
        ));
      }
    }

    wagon.flash = 0.18;
    wagon.cooldown = stats.rate;
  }
}

function updateProjectiles(game: GameState, dt: number) {
  const active: ProjectileState[] = [];
  for (const projectile of game.projectiles) {
    const target = game.enemies.find((enemy) => enemy.uid === projectile.targetUid && enemy.hp > 0);
    if (target) {
      const position = enemyPosition(game, target);
      projectile.toX = position.x;
      projectile.toY = position.y;
    }
    projectile.remaining -= dt;
    if (projectile.remaining > 0) {
      active.push(projectile);
      continue;
    }

    if (projectile.kind === 'mortar') {
      game.effects.push({
        uid: game.nextUid++,
        kind: 'mortarBlast',
        x: projectile.toX,
        y: projectile.toY,
        color: GAME_CONFIG.wagons.mortar.color,
        label: projectile.label,
        remaining: 0.72,
      });
      game.enemies.forEach((enemy) => {
        if (enemy.hp <= 0) return;
        const position = enemyPosition(game, enemy);
        const distance = Math.hypot(position.x - projectile.toX, position.y - projectile.toY);
        if (distance <= projectile.splashRadius) {
          damageEnemy(game, enemy, projectile.damage * (distance < 7 ? 1 : 0.72));
          exposeEnemy(enemy, projectile.exposureBonus);
        }
      });
    } else {
      if (target) {
        damageEnemy(game, target, projectile.damage);
        exposeEnemy(target, projectile.exposureBonus);
        target.progress = Math.max(0, target.progress - GAME_CONFIG.wagons.harpoon.knockback);
        target.attached = false;
      }
      game.effects.push({
        uid: game.nextUid++,
        kind: 'harpoonImpact',
        x: projectile.toX,
        y: projectile.toY,
        color: GAME_CONFIG.wagons.harpoon.color,
        label: projectile.label,
        remaining: 0.5,
      });
    }
  }
  game.projectiles = active;
}

function rewardKills(game: GameState) {
  const survivors: EnemyState[] = [];
  for (const enemy of game.enemies) {
    if (enemy.hp > 0) {
      survivors.push(enemy);
      continue;
    }

    const definition = GAME_CONFIG.enemies[enemy.kind];
    game.kills += 1;
    game.xp += definition.xp;
    if (enemy.carrier && enemy.trophy) {
      const position = enemyPosition(game, enemy);
      const targetStorageIndex = receiveTrophy(game, enemy.trophy, 'Переработано');
      const duration = 1.2;
      game.effects.push({
        uid: game.nextUid++,
        kind: 'drop',
        x: position.x,
        y: position.y,
        color: GAME_CONFIG.trophies.definitions[enemy.trophy].color,
        label: GAME_CONFIG.trophies.definitions[enemy.trophy].symbol,
        trophy: enemy.trophy,
        targetStorageIndex: targetStorageIndex ?? undefined,
        remaining: duration,
        duration,
      });
    }
  }
  game.enemies = survivors;
}

function collectSupplies(game: GameState) {
  game.supplies.forEach((supply, index) => {
    if (game.distance < supply.distance || game.claimedSupplies.includes(index)) return;
    game.claimedSupplies.push(index);
    receiveTrophy(game, supply.trophy, 'Снабжение');
  });
}

function perkChoices(game: GameState) {
  const all = Object.keys(GAME_CONFIG.progression.perks) as PerkId[];
  const redundant = new Set<PerkId>();
  if (game.affinities.mortar) redundant.add('affinityMortarBone');
  if (game.affinities.coil) redundant.add('affinityCoilEye');
  if (game.affinities.harpoon) redundant.add('affinityHarpoonFang');
  const available = all.filter((id) => !game.perks.includes(id) && !redundant.has(id));
  const random = seeded(game.seed ^ ((game.level + 1) * 0x45d9f3b));
  return available
    .map((id) => ({ id, roll: random() }))
    .sort((a, b) => a.roll - b.roll)
    .slice(0, GAME_CONFIG.progression.perkChoiceCount)
    .map((entry) => entry.id);
}

function updateTimedResources(game: GameState, dt: number) {
  game.wagons.forEach((wagon) => {
    wagon.slots = wagon.slots.map((slot) => slot && slot.remaining - dt > 0
      ? { ...slot, remaining: slot.remaining - dt }
      : null);
  });
  game.fuels = game.fuels.map((fuel) => fuel && fuel.remaining - dt > 0
    ? { ...fuel, remaining: fuel.remaining - dt }
    : null);
  game.effects = game.effects
    .map((effect) => ({ ...effect, remaining: effect.remaining - dt }))
    .filter((effect) => effect.remaining > 0);
  game.locomotive.hit = Math.max(0, game.locomotive.hit - dt);
  game.messageTime = Math.max(0, game.messageTime - dt);

  if (game.overflow) {
    const free = game.storage.indexOf(null);
    if (free >= 0) {
      game.storage[free] = game.overflow.id;
      game.trophiesCollected += 1;
      game.overflow = null;
    } else {
      game.overflow.remaining -= dt;
      if (game.overflow.remaining <= 0) {
        setMessage(game, 'Трофей потерян: хранилище заполнено');
        game.overflow = null;
      }
    }
  }
}

function updateEngine(game: GameState, dt: number) {
  const target = engineTargetSpeed(game);
  const change = target > game.speed ? GAME_CONFIG.train.acceleration : GAME_CONFIG.train.drag;
  game.speed += clamp(target - game.speed, -change * dt, change * dt);

  if (game.speed >= GAME_CONFIG.train.redZone) {
    damageCargo(game, GAME_CONFIG.train.overspeedCargoDamagePerSec * dt, 'locomotive', false);
  }
}

interface AutoPlacement {
  storageIndex: number;
  target: SectionId;
  score: number;
}

function autoRecipeCompletion(game: GameState, wagon: WagonState, id: TrophyId) {
  const existingIds = wagon.slots.filter(Boolean).map((slot) => slot!.id);
  if (existingIds.includes(id)) return null;
  return GAME_CONFIG.recipes.order.find((recipeId) => {
    if (!game.unlockedRecipes.includes(recipeId)) return false;
    const pair = GAME_CONFIG.recipes.definitions[recipeId].pair;
    return pair.some((component) => component === id)
      && pair.every((component) => component === id || existingIds.includes(component));
  }) ?? null;
}

function autoRecipeWagonBonus(recipeId: RecipeId, wagonId: WagonId) {
  if (recipeId === 'shrapnel') return wagonId === 'mortar' ? 18 : wagonId === 'coil' ? 10 : -8;
  if (recipeId === 'echo') return wagonId === 'coil' ? 16 : wagonId === 'mortar' ? 10 : 4;
  if (recipeId === 'fury') return wagonId === 'harpoon' ? 12 : 7;
  if (recipeId === 'aim' || recipeId === 'execution' || recipeId === 'breach') {
    return wagonId === 'harpoon' ? 18 : 2;
  }
  return 0;
}

function bestAutoPlacement(game: GameState): AutoPlacement | null {
  const activeWave = currentThreat(game);
  const nextWave = activeWave ?? game.routeWaves.find((wave) => wave.start > game.distance) ?? null;
  const secondsToWave = activeWave
    ? 0
    : nextWave
      ? Math.max(0, nextWave.start - game.distance) / Math.max(1, game.speed)
      : Number.POSITIVE_INFINITY;
  const liveEnemies = game.enemies.filter((enemy) => enemy.hp > 0);
  const threatRelevant = liveEnemies.length > 0 || secondsToWave <= GAME_CONFIG.autoCombat.threatLookaheadSec;
  const threatKinds = liveEnemies.length
    ? liveEnemies.map((enemy) => enemy.kind)
    : (nextWave?.groups.flatMap((group) => Array.from({ length: group.count }, () => group.kind)) ?? []);
  const crowdPressure = threatKinds.length;
  const armoredPressure = threatKinds.filter((kind) => GAME_CONFIG.enemies[kind].armored).length;
  const elitePressure = threatKinds.filter((kind) => kind === 'boarder' || kind === 'blockade' || kind === 'boss').length;
  const woundedPressure = liveEnemies.filter((enemy) => enemy.hp < enemy.maxHp * 0.5).length;
  const occupiedStorage = game.storage.filter(Boolean).length;
  const storagePressure = game.overflow ? 90 : occupiedStorage === game.storage.length ? 22 : 0;
  if (!threatRelevant && !game.overflow) return null;
  const candidates: AutoPlacement[] = [];

  game.storage.forEach((id, storageIndex) => {
    if (!id) return;
    const fuelPreview = previewPlacement(game, id, 'locomotive');
    if (fuelPreview.canAccept) {
      const fuel = GAME_CONFIG.trophies.definitions[id].fuel;
      const thrust = fuel.thrust * (game.perks.includes('engineTuning') ? 1.2 : 1);
      const currentTarget = engineTargetSpeed(game);
      const projectedTarget = engineTargetSpeed(game, thrust);
      if (projectedTarget < GAME_CONFIG.train.redZone) {
        let score = storagePressure;
        if (threatRelevant && currentTarget < GAME_CONFIG.train.greenZone[0]) {
          score += 60 + (GAME_CONFIG.train.greenZone[0] - currentTarget) * 2.2;
        } else if (threatRelevant && currentTarget <= GAME_CONFIG.train.greenZone[1]) {
          score += 29;
        } else {
          score += 5;
        }
        if (projectedTarget > GAME_CONFIG.train.greenZone[1]) score -= 18;
        if (game.cargo < 40) score -= 8;
        candidates.push({ storageIndex, target: 'locomotive', score });
      }
    }

    game.wagons.forEach((wagon) => {
      const preview = previewPlacement(game, id, wagon.id);
      if (!preview.canAccept) return;
      const duplicate = wagon.slots.find((slot) => slot?.id === id);
      let score = storagePressure + (threatRelevant ? 24 : 5);

      if (duplicate) {
        if (duplicate.remaining > GAME_CONFIG.autoCombat.refreshBelowSec) return;
        score += 12 + (GAME_CONFIG.autoCombat.refreshBelowSec - duplicate.remaining) * 2;
      }

      const affinity = game.affinities[wagon.id] === id;
      if (affinity) score += 30;
      if (game.perks.includes(`power${id[0].toUpperCase()}${id.slice(1)}` as PerkId)) score += 9;
      if (game.perks.includes(`boost${wagon.id[0].toUpperCase()}${wagon.id.slice(1)}` as PerkId)) score += 5;

      if (id === 'bone') {
        score += Math.min(22, crowdPressure * 2.5);
        score += wagon.id === 'mortar' ? 15 : wagon.id === 'coil' ? 9 : -10;
      } else if (id === 'fang') {
        score += 14 + elitePressure * 2;
        if (wagon.id === 'harpoon') score += 22;
      } else if (id === 'claw') {
        score += 17;
        if (wagon.id === 'coil') score += 6;
      } else if (id === 'eye') {
        score += 13 + Math.min(10, crowdPressure * 1.5);
        if (wagon.id === 'coil') score += 22;
      } else if (id === 'heart') {
        score += 9 + woundedPressure * 7 + elitePressure * 1.5;
        if (wagon.id === 'harpoon') score += 10;
      } else if (id === 'carapace') {
        score += armoredPressure > 0 ? 36 + armoredPressure * 6 : -28;
        if (armoredPressure > 0 && wagon.id === 'harpoon') score += 24;
      }

      const recipeId = autoRecipeCompletion(game, wagon, id);
      if (recipeId) score += 68 + autoRecipeWagonBonus(recipeId, wagon.id);

      const targetFactors = liveEnemies.length
        ? liveEnemies.map((enemy) => sectionFactor(game, wagon, enemy.target))
        : (nextWave?.groups.map((group) => sectionFactor(game, wagon, resolveTarget(game, group.target))) ?? []);
      if (targetFactors.length) {
        score += targetFactors.reduce((sum, factor) => sum + factor, 0) / targetFactors.length * 12;
      }

      candidates.push({ storageIndex, target: wagon.id, score });
    });
  });

  const best = candidates.sort((a, b) => b.score - a.score || a.storageIndex - b.storageIndex)[0] ?? null;
  if (!best) return null;
  const minimum = storagePressure > 0 ? 20 : GAME_CONFIG.autoCombat.minimumPlacementScore;
  return best.score >= minimum ? best : null;
}

function updateAutoCombat(game: GameState, dt: number) {
  if (!game.autoCombatEnabled) return;
  game.autoActionCooldown = Math.max(0, game.autoActionCooldown - dt);
  if (game.autoActionCooldown > 0 || game.selectedStorage !== null) return;
  game.autoActionCooldown = GAME_CONFIG.autoCombat.decisionIntervalSec;
  const placement = bestAutoPlacement(game);
  if (placement) applyTrophyPlacement(game, placement.storageIndex, placement.target, true);
}

export function stepGame(current: GameState, rawDt: number): GameState {
  if (current.phase !== 'running') return current;
  // Only copy branches that the simulation mutates. structuredClone duplicated
  // the complete route/config-shaped state 20+ times a second and also destroyed
  // referential equality for static React subtrees.
  const game: GameState = {
    ...current,
    locomotive: { ...current.locomotive },
    wagons: current.wagons.map((wagon) => ({ ...wagon })),
    storage: [...current.storage],
    trophyBag: [...current.trophyBag],
    enemies: current.enemies.map((enemy) => ({ ...enemy })),
    waveSpawnTimers: { ...current.waveSpawnTimers },
    wavePulses: { ...current.wavePulses },
    activatedWaves: [...current.activatedWaves],
    claimedSupplies: [...current.claimedSupplies],
    projectiles: current.projectiles.map((projectile) => ({ ...projectile })),
    enemyProjectiles: current.enemyProjectiles.map((projectile) => ({ ...projectile })),
    overflow: current.overflow ? { ...current.overflow } : null,
  };
  const placementScale = game.selectedStorage === null ? 1 : GAME_CONFIG.runtime.placementTimeScale;
  const dt = Math.min(rawDt, GAME_CONFIG.runtime.maxStepSec) * game.debugSpeed * placementScale;

  updateTimedResources(game, dt);
  updateEngine(game, dt);
  game.elapsed += dt;
  game.distance += game.speed * dt;
  game.xp += dt * GAME_CONFIG.progression.passiveXpPerSec;

  collectSupplies(game);
  spawnDueWaves(game, dt);
  updateEnemies(game, dt);
  updateWagons(game, dt);
  updateProjectiles(game, dt);
  updateEnemyProjectiles(game, dt);
  rewardKills(game);
  updateAutoCombat(game, dt);

  if (game.phase === 'defeat') return game;
  const choices = perkChoices(game);
  if (game.xp >= game.xpMax && choices.length) {
    game.xp -= game.xpMax;
    game.perkChoices = choices;
    game.phase = 'perk';
    return game;
  }
  if (game.distance >= game.totalDistance) {
    game.distance = game.totalDistance;
    game.phase = 'victory';
    game.selectedStorage = null;
  }
  return game;
}

export function startGame(current: GameState) {
  return {
    ...current,
    phase: 'running' as GamePhase,
    message: 'Довезите груз · соберите билд · выиграйте время',
    messageTime: 3.2,
  };
}

export function selectTrophy(current: GameState, index: number | null) {
  if (index !== null && !current.storage[index]) return current;
  return { ...current, selectedStorage: current.selectedStorage === index ? null : index };
}

export interface PlacementBonus {
  tone: 'favorite' | 'recipe';
  title: string;
  detail: string;
}

export interface PlacementPreview {
  canAccept: boolean;
  kind: 'fuel' | 'recipe' | 'favorite' | 'combo' | 'normal' | 'blocked';
  kicker: string;
  result: string;
  detail: string;
  bonuses: PlacementBonus[];
}

export function previewPlacement(game: GameState, id: TrophyId, target: SectionId): PlacementPreview {
  if (target === 'locomotive') {
    const canAccept = game.fuels.some((fuel) => !fuel);
    if (!canAccept) {
      return {
        canAccept,
        kind: 'blocked',
        kicker: 'ТОПКА ЗАНЯТА',
        result: '2 / 2',
        detail: 'Дождитесь окончания топлива',
        bonuses: [],
      };
    }
    const thrust = GAME_CONFIG.trophies.definitions[id].fuel.thrust * (game.perks.includes('engineTuning') ? 1.2 : 1);
    const projected = engineTargetSpeed(game, thrust);
    const zone = speedZone(projected);
    const zoneLabel = zone === 'green'
      ? 'ЗЕЛЁНАЯ ЗОНА'
      : zone === 'red'
        ? 'КРАСНАЯ · ГРУЗ СТРАДАЕТ'
        : zone === 'fast'
          ? 'ВЫШЕ ЗЕЛЁНОЙ'
          : 'РАЗГОН';
    return {
      canAccept,
      kind: 'fuel',
      kicker: '♨ СКОРОСТЬ',
      result: `${Math.round(game.speed)} → ${Math.round(projected)}`,
      detail: `${zoneLabel} · ${GAME_CONFIG.trophies.definitions[id].fuel.duration} С`,
      bonuses: [],
    };
  }

  const wagon = game.wagons.find((candidate) => candidate.id === target)!;
  const existing = wagon.slots.findIndex((slot) => slot?.id === id);
  const effect = trophyEffect(game, id, wagon);
  if (existing >= 0) {
    return {
      canAccept: true,
      kind: effect.favorite ? 'favorite' : 'normal',
      kicker: `${GAME_CONFIG.trophies.definitions[id].short} · ОБНОВИТЬ`,
      result: effect.label,
      detail: `Время действия снова ${GAME_CONFIG.trophies.slotDurationSec} С`,
      bonuses: effect.favorite ? [{
        tone: 'favorite',
        title: '★ ЛЮБИМЫЙ · ЭФФЕКТ ×2',
        detail: GAME_CONFIG.trophies.definitions[id].effect,
      }] : [],
    };
  }
  const empty = wagon.slots.indexOf(null);
  if (empty < 0) {
    return {
      canAccept: false,
      kind: 'blocked',
      kicker: 'СЛОТЫ ЗАНЯТЫ',
      result: '2 / 2',
      detail: 'Дождитесь окончания усиления',
      bonuses: [],
    };
  }

  const currentRecipe = activeRecipe(game, wagon);
  const preview = structuredClone(wagon);
  preview.slots[empty] = { id, remaining: GAME_CONFIG.trophies.slotDurationSec, max: GAME_CONFIG.trophies.slotDurationSec };
  const futureRecipe = activeRecipe(game, preview);
  const recipeChange = Boolean(futureRecipe && futureRecipe.id !== currentRecipe?.id);
  const bonuses: PlacementBonus[] = [];
  if (effect.favorite) {
    bonuses.push({
      tone: 'favorite',
      title: `★ ЛЮБИМЫЙ · ЭФФЕКТ ×2`,
      detail: `${GAME_CONFIG.trophies.definitions[id].effect} → эффект ×2`,
    });
  }
  if (recipeChange) {
    bonuses.push({
      tone: 'recipe',
      title: `✦ РЕЦЕПТ · ${futureRecipe!.name}`,
      detail: futureRecipe!.effect,
    });
  }

  return {
    canAccept: true,
    kind: effect.favorite && recipeChange ? 'combo' : recipeChange ? 'recipe' : effect.favorite ? 'favorite' : 'normal',
    kicker: GAME_CONFIG.trophies.definitions[id].short,
    result: effect.label,
    detail: GAME_CONFIG.wagons[target].role,
    bonuses,
  };
}

export function placeSelected(current: GameState, target: SectionId): GameState {
  if (current.selectedStorage === null) return current;
  const storageIndex = current.selectedStorage;
  const id = current.storage[storageIndex];
  if (!id) return { ...current, selectedStorage: null };
  const game = structuredClone(current);
  applyTrophyPlacement(game, storageIndex, target, false);
  return game;
}

function applyTrophyPlacement(game: GameState, storageIndex: number, target: SectionId, automatic: boolean) {
  const id = game.storage[storageIndex];
  if (!id) return false;
  const preview = previewPlacement(game, id, target);
  if (!preview.canAccept) {
    if (!automatic) setMessage(game, preview.detail);
    return false;
  }

  if (target === 'locomotive') {
    addFuel(game, id);
    setMessage(game, `${automatic ? 'AUTO · ' : ''}${GAME_CONFIG.trophies.definitions[id].short}: ${preview.result}`);
  } else {
    const wagon = game.wagons.find((candidate) => candidate.id === target)!;
    const existing = wagon.slots.findIndex((slot) => slot?.id === id);
    const slotIndex = existing >= 0 ? existing : wagon.slots.indexOf(null);
    const duration = GAME_CONFIG.trophies.slotDurationSec;
    wagon.slots[slotIndex] = { id, remaining: duration, max: duration };
    const summary = preview.bonuses.map((bonus) => bonus.title.replace(/[★✦] /g, '')).join(' + ');
    const result = summary || `${GAME_CONFIG.wagons[target].short}: ${preview.result}`;
    setMessage(game, `${automatic ? 'AUTO · ' : ''}${result}`);
  }

  game.storage[storageIndex] = null;
  game.selectedStorage = null;
  return true;
}

export function choosePerk(current: GameState, id: PerkId): GameState {
  const game = structuredClone(current);
  if (!game.perkChoices.includes(id)) return game;
  game.perks.push(id);
  game.level += 1;
  game.xpMax = Math.round(game.xpMax * GAME_CONFIG.progression.xpGrowth * 10) / 10;

  const recipeEntry = (Object.keys(GAME_CONFIG.recipes.perkFor) as RecipeId[])
    .find((recipeId) => GAME_CONFIG.recipes.perkFor[recipeId] === id);
  if (recipeEntry && !game.unlockedRecipes.includes(recipeEntry)) game.unlockedRecipes.push(recipeEntry);
  if (id === 'affinityMortarBone') game.affinities.mortar = 'bone';
  if (id === 'affinityCoilEye') game.affinities.coil = 'eye';
  if (id === 'affinityHarpoonFang') game.affinities.harpoon = 'fang';

  game.perkChoices = [];
  game.phase = 'running';
  setMessage(game, GAME_CONFIG.progression.perks[id].name, 2.5);
  return game;
}

export function togglePause(current: GameState): GameState {
  if (current.phase === 'running') return { ...current, previousPhase: 'running', phase: 'paused' };
  if (current.phase === 'paused') return { ...current, phase: current.previousPhase === 'paused' ? 'running' : current.previousPhase };
  return current;
}

export function toggleAutoCombat(current: GameState): GameState {
  const enabled = !current.autoCombatEnabled;
  return {
    ...current,
    autoCombatEnabled: enabled,
    autoActionCooldown: 0,
    selectedStorage: enabled ? null : current.selectedStorage,
    message: `Автобой ${enabled ? 'включён' : 'выключен'}`,
    messageTime: 1.8,
  };
}

import { GAME_CONFIG } from '../config';
import type {
  CombatFx,
  Direction,
  EnemyState,
  FuelState,
  GamePhase,
  GameState,
  PerkId,
  RecipeId,
  RouteWave,
  SectionId,
  TargetPosition,
  TrophyId,
  WagonId,
  WagonState,
} from './types';

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const DIRECTION_LABELS: Record<Direction, string> = {
  left: 'СЛЕВА',
  right: 'СПРАВА',
  front: 'С ФРОНТА',
  rear: 'С ХВОСТА',
};

const DIRECTION_SYMBOLS: Record<Direction, string> = {
  left: '◀',
  right: '▶',
  front: '▼',
  rear: '▲',
};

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
  if (enemy.direction === 'left') return { x: 2 + enemy.progress * 27, y: y + wobble };
  if (enemy.direction === 'right') return { x: 98 - enemy.progress * 27, y: y + wobble };
  if (enemy.direction === 'front') return { x: 50 + wobble * 1.8, y: 2 + enemy.progress * Math.max(8, y - 10) };
  return { x: 50 + wobble * 1.8, y: 98 - enemy.progress * Math.max(8, 90 - y) };
}

export function currentThreat(game: GameState) {
  return GAME_CONFIG.routeWaves.find((wave) => game.distance >= wave.start && game.distance <= wave.end) ?? null;
}

export function relevantThreat(game: GameState) {
  return currentThreat(game) ?? GAME_CONFIG.routeWaves.find((wave) => wave.start > game.distance) ?? null;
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
  rangeBonus: number;
  favorite: boolean;
  label: string;
}

export function trophyEffect(game: GameState, id: TrophyId, wagon?: WagonState): TrophyEffect {
  let extraTargets = id === 'bone' ? 1 + Number(game.perks.includes('powerBone')) : 0;
  let damageBonus = id === 'fang' ? 0.5 + (game.perks.includes('powerFang') ? 0.2 : 0) : 0;
  let attackSpeedBonus = id === 'ichor' ? 0.35 + (game.perks.includes('powerIchor') ? 0.2 : 0) : 0;
  let rangeBonus = id === 'soul' ? 0.35 + (game.perks.includes('powerSoul') ? 0.2 : 0) : 0;
  const favorite = Boolean(wagon && game.affinities[wagon.id] === id);

  if (favorite) {
    extraTargets *= 2;
    damageBonus *= 2;
    attackSpeedBonus *= 2;
    rangeBonus *= 2;
  }

  const label = id === 'bone'
    ? `+${extraTargets} ${extraTargets === 1 ? 'цель' : extraTargets < 5 ? 'цели' : 'целей'}`
    : id === 'fang'
      ? `+${Math.round(damageBonus * 100)}% урона`
      : id === 'ichor'
        ? `+${Math.round(attackSpeedBonus * 100)}% скорости атаки`
        : `+${Math.round(rangeBonus * 100)}% дальности`;

  return { extraTargets, damageBonus, attackSpeedBonus, rangeBonus, favorite, label };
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
  return { mortar: 'bone', coil: 'soul', harpoon: 'fang' };
}

export function createInitialGame(order: WagonId[] = ['mortar', 'coil', 'harpoon']): GameState {
  const wagons = order.map((id, index) => ({
    id,
    hit: 0,
    slots: [null, null],
    cooldown: index * 0.18,
    flash: 0,
  })) satisfies WagonState[];

  return {
    phase: 'briefing',
    previousPhase: 'running',
    order: [...order],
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
    selectedStorage: null,
    overflow: null,
    fragments: { bone: 0, fang: 0, ichor: 0, soul: 0 },
    enemies: [],
    waveSpawnTimers: {},
    wavePulses: {},
    activatedWaves: [],
    claimedSupplies: [],
    effects: [],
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
    message: 'Выберите трофей и сравните четыре цели',
    messageTime: 4,
    nextUid: 1,
    debugSpeed: 1,
  };
}

function receiveTrophy(game: GameState, id: TrophyId, source = 'Трофей') {
  const free = game.storage.indexOf(null);
  if (free >= 0) {
    game.storage[free] = id;
    game.trophiesCollected += 1;
    setMessage(game, `${source}: ${GAME_CONFIG.trophies.definitions[id].name}`);
    return;
  }
  if (!game.overflow) {
    game.overflow = { id, remaining: GAME_CONFIG.trophies.overflowWarningSec };
    setMessage(game, 'Хранилище заполнено — освободите ячейку', 1.8);
  }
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
  section(game, target).hit = 0.25;

  if (showFx) {
    game.effects.push({
      uid: game.nextUid++,
      kind: 'cargo',
      x: 50,
      y: sectionY(game, target),
      color: '#ff6546',
      label: `−${Math.ceil(damage)}`,
      remaining: 0.65,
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
  const scale = 1 + waveIndex * GAME_CONFIG.combat.waveHealthScale;
  const target = resolveTarget(game, group.target);

  for (let index = 0; index < group.count; index += 1) {
    game.enemies.push({
      uid: game.nextUid++,
      kind: group.kind,
      direction: wave.direction,
      target,
      hp: definition.hp * scale,
      maxHp: definition.hp * scale,
      progress: Math.max(-0.1, 0.01 - index * 0.055),
      attackCooldown: definition.attackRate,
      attached: false,
      carrier: Boolean(index === 0 && group.carrier && pulse === 0),
      trophy: group.trophy,
      wave: waveIndex,
      hit: 0,
    });
  }

  game.wavePulses[key] = pulse + 1;
  game.wave = Math.max(game.wave, waveIndex + 1);
}

function spawnDueWaves(game: GameState, dt: number) {
  GAME_CONFIG.routeWaves.forEach((wave, waveIndex) => {
    if (game.distance < wave.start || game.distance > wave.end) return;
    const key = String(waveIndex);
    if (!game.activatedWaves.includes(key)) {
      game.activatedWaves.push(key);
      game.waveSpawnTimers[key] = 0;
      setMessage(game, `${directionSymbol(wave.direction)} ${wave.name} · ${directionLabel(wave.direction)}`, 2.8);
    }

    game.waveSpawnTimers[key] = (game.waveSpawnTimers[key] ?? 0) - dt;
    if (game.waveSpawnTimers[key] <= 0) {
      spawnPulse(game, wave, waveIndex);
      game.waveSpawnTimers[key] += wave.spawnEverySec;
    }
  });
}

function updateEnemies(game: GameState, dt: number) {
  const survivors: EnemyState[] = [];
  for (const enemy of game.enemies) {
    enemy.hit = Math.max(0, enemy.hit - dt);
    const definition = GAME_CONFIG.enemies[enemy.kind];
    const wave = GAME_CONFIG.routeWaves[enemy.wave];
    const leaving = game.distance > wave.end;

    if (leaving) {
      enemy.attached = false;
      enemy.progress -= GAME_CONFIG.route.retreatRate * dt;
      if (enemy.progress <= -0.08) continue;
      survivors.push(enemy);
      continue;
    }

    if (!enemy.attached && enemy.progress < 1) {
      const speedDelta = Math.max(0, game.speed - GAME_CONFIG.train.baseSpeed);
      const pursuitReduction = clamp(
        speedDelta / (GAME_CONFIG.train.maxSpeed - GAME_CONFIG.train.baseSpeed) * GAME_CONFIG.combat.pursuitSpeedReductionMax,
        0,
        GAME_CONFIG.combat.pursuitSpeedReductionMax,
      );
      enemy.progress += definition.speed * (1 - pursuitReduction) * dt;
    }
    enemy.progress = clamp(enemy.progress, -0.1, 1);

    if (enemy.progress >= 1) {
      enemy.progress = 1;
      enemy.attached = enemy.kind === 'boarder';
      enemy.attackCooldown -= dt;
      if (enemy.attackCooldown <= 0) {
        damageCargo(game, definition.damage, enemy.target);
        enemy.attackCooldown = definition.attackRate;
      }
    }
    survivors.push(enemy);
  }
  game.enemies = survivors;
}

function coverageFactor(game: GameState, wagon: WagonState, direction: Direction, target: SectionId) {
  const definition = GAME_CONFIG.wagons[wagon.id];
  const arc = (definition.directions as readonly Direction[]).includes(direction) ? 1 : GAME_CONFIG.combat.outOfArcMultiplier;
  const distance = Math.abs(sectionIndex(game, wagon.id) - sectionIndex(game, target));
  return arc * Math.pow(GAME_CONFIG.combat.sectionFalloff, distance);
}

export function threatCoverage(game: GameState, wagon: WagonState, wave: RouteWave | null) {
  if (!wave) return { factor: 1, rating: 'ready' as const, label: 'НЕТ БЛИЖНЕЙ УГРОЗЫ' };
  const target = resolveTarget(game, wave.focus);
  const factor = coverageFactor(game, wagon, wave.direction, target);
  const rating = factor >= 0.7 ? 'strong' as const : factor >= 0.43 ? 'medium' as const : 'weak' as const;
  const label = rating === 'strong'
    ? `СИЛЬНО ${directionSymbol(wave.direction)}`
    : rating === 'medium'
      ? `НОРМАЛЬНО ${directionSymbol(wave.direction)}`
      : `СЛАБО ${directionSymbol(wave.direction)}`;
  return { factor, rating, label };
}

interface AttackStats {
  damage: number;
  rate: number;
  targets: number;
  acquireAt: number;
  recipe: ReturnType<typeof activeRecipe>;
}

function attackStats(game: GameState, wagon: WagonState): AttackStats {
  const definition = GAME_CONFIG.wagons[wagon.id];
  let damageBonus = 0;
  let attackSpeedBonus = 0;
  let rangeBonus = 0;
  let extraTargets = 0;

  wagon.slots.filter(Boolean).forEach((slot) => {
    const effect = trophyEffect(game, slot!.id, wagon);
    damageBonus += effect.damageBonus;
    attackSpeedBonus += effect.attackSpeedBonus;
    rangeBonus += effect.rangeBonus;
    extraTargets += effect.extraTargets;
  });

  if (game.perks.includes(`boost${wagon.id[0].toUpperCase()}${wagon.id.slice(1)}` as PerkId)) {
    damageBonus += 0.3;
  }

  const recipe = activeRecipe(game, wagon);
  if (recipe?.id === 'shrapnel') extraTargets += 2;
  if (recipe?.id === 'fury') attackSpeedBonus += 0.5;

  return {
    damage: definition.damage * (1 + damageBonus),
    rate: definition.rate / (1 + attackSpeedBonus),
    targets: definition.baseTargets + extraTargets,
    acquireAt: Math.max(0, definition.acquireAt - rangeBonus * GAME_CONFIG.combat.soulRangeScale),
    recipe,
  };
}

function strike(game: GameState, wagon: WagonState, target: EnemyState, rawDamage: number, label?: string) {
  if (target.hp <= 0) return;
  const factor = coverageFactor(game, wagon, target.direction, target.target);
  const recipe = activeRecipe(game, wagon);
  const aimBonus = recipe?.id === 'aim' && target.progress < GAME_CONFIG.combat.aimFarProgress
    ? 1 + GAME_CONFIG.combat.aimFarDamageBonus
    : 1;
  const damage = rawDamage * factor * aimBonus;
  target.hp -= damage;
  target.hit = 0.18;
  const position = enemyPosition(game, target);
  const origin = wagonOrigin(game, wagon.id);
  game.effects.push({
    uid: game.nextUid++,
    kind: wagon.id,
    x: position.x,
    y: position.y,
    fromX: origin.x,
    fromY: origin.y,
    color: GAME_CONFIG.wagons[wagon.id].color,
    label,
    remaining: 0.55,
  });
}

function updateWagons(game: GameState, dt: number) {
  for (const wagon of game.wagons) {
    wagon.hit = Math.max(0, wagon.hit - dt);
    wagon.flash = Math.max(0, wagon.flash - dt);
    wagon.cooldown -= dt;
    if (wagon.cooldown > 0) continue;

    const stats = attackStats(game, wagon);
    const targets = game.enemies
      .filter((enemy) => enemy.hp > 0 && enemy.progress >= stats.acquireAt)
      .sort((a, b) => {
        const aScore = a.progress * coverageFactor(game, wagon, a.direction, a.target);
        const bScore = b.progress * coverageFactor(game, wagon, b.direction, b.target);
        return bScore - aScore;
      });

    if (!targets.length) {
      wagon.cooldown = 0.12;
      continue;
    }

    const selected = targets.slice(0, Math.max(1, Math.round(stats.targets)));
    selected.forEach((target, index) => strike(game, wagon, target, stats.damage, index === 0 ? stats.recipe?.name : undefined));

    if (stats.recipe?.id === 'echo') {
      const echoTarget = targets.find((enemy) => !selected.includes(enemy));
      if (echoTarget) strike(game, wagon, echoTarget, stats.damage * GAME_CONFIG.combat.echoDamageMultiplier, 'ЭХО');
    }

    wagon.flash = 0.18;
    wagon.cooldown = stats.rate;
  }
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
    const position = enemyPosition(game, enemy);
    game.effects.push({
      uid: game.nextUid++,
      kind: 'drop',
      x: position.x,
      y: position.y,
      color: GAME_CONFIG.trophies.definitions[enemy.trophy].color,
      label: GAME_CONFIG.trophies.definitions[enemy.trophy].symbol,
      remaining: 1,
    });

    if (enemy.carrier || enemy.kind === 'boss') {
      receiveTrophy(game, enemy.trophy, 'Носитель');
    } else {
      game.fragments[enemy.trophy] += 1;
      if (game.fragments[enemy.trophy] >= GAME_CONFIG.trophies.fragmentThreshold) {
        game.fragments[enemy.trophy] -= GAME_CONFIG.trophies.fragmentThreshold;
        receiveTrophy(game, enemy.trophy, 'Собран трофей');
      }
    }
  }
  game.enemies = survivors;
}

function collectSupplies(game: GameState) {
  GAME_CONFIG.route.supplies.forEach((supply, index) => {
    if (game.distance < supply.distance || game.claimedSupplies.includes(index)) return;
    game.claimedSupplies.push(index);
    receiveTrophy(game, supply.trophy, 'Тайник маршрута');
  });
}

function perkChoices(game: GameState) {
  const row = GAME_CONFIG.progression.perkRows[game.level % GAME_CONFIG.progression.perkRows.length];
  const available = row.filter((id) => !game.perks.includes(id));
  const fallback = (Object.keys(GAME_CONFIG.progression.perks) as PerkId[]).filter((id) => !game.perks.includes(id));
  return [...available, ...fallback.filter((id) => !available.includes(id))].slice(0, GAME_CONFIG.progression.perkChoiceCount);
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

export function stepGame(current: GameState, rawDt: number): GameState {
  if (current.phase !== 'running') return current;
  const game = structuredClone(current);
  const placementScale = game.selectedStorage === null ? 1 : GAME_CONFIG.runtime.placementTimeScale;
  const dt = Math.min(rawDt, GAME_CONFIG.runtime.maxStepSec) * game.debugSpeed * placementScale;

  updateTimedResources(game, dt);
  updateEngine(game, dt);
  game.elapsed += dt;
  const travelled = game.speed * dt;
  game.distance += travelled;
  game.xp += travelled * GAME_CONFIG.progression.routeXpPerMeter;

  collectSupplies(game);
  spawnDueWaves(game, dt);
  updateEnemies(game, dt);
  updateWagons(game, dt);
  rewardKills(game);

  if (game.phase === 'defeat') return game;
  if (game.xp >= game.xpMax && perkChoices(game).length) {
    game.xp -= game.xpMax;
    game.perkChoices = perkChoices(game);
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
    message: 'Сохраните груз и выиграйте время',
    messageTime: 3,
  };
}

export function selectTrophy(current: GameState, index: number | null) {
  if (index !== null && !current.storage[index]) return current;
  return { ...current, selectedStorage: current.selectedStorage === index ? null : index };
}

export interface PlacementPreview {
  canAccept: boolean;
  kind: 'fuel' | 'recipe' | 'favorite' | 'strong' | 'normal' | 'blocked';
  kicker: string;
  result: string;
  detail: string;
}

export function previewPlacement(game: GameState, id: TrophyId, target: SectionId): PlacementPreview {
  if (target === 'locomotive') {
    const canAccept = game.fuels.some((fuel) => !fuel);
    if (!canAccept) return { canAccept, kind: 'blocked', kicker: 'ТОПКА ЗАНЯТА', result: '2 / 2', detail: 'Дождитесь окончания топлива' };
    const thrust = GAME_CONFIG.trophies.definitions[id].fuel.thrust * (game.perks.includes('engineTuning') ? 1.2 : 1);
    const projected = engineTargetSpeed(game, thrust);
    const zone = speedZone(projected);
    const zoneLabel = zone === 'green' ? 'ЗЕЛЁНАЯ ЗОНА' : zone === 'red' ? 'КРАСНАЯ: ГРУЗ СТРАДАЕТ' : zone === 'fast' ? 'ВЫШЕ ЗЕЛЁНОЙ' : 'РАЗГОН';
    return {
      canAccept,
      kind: 'fuel',
      kicker: '♨ СКОРОСТЬ',
      result: `${Math.round(game.speed)} → ${Math.round(projected)}`,
      detail: `${zoneLabel} · ${GAME_CONFIG.trophies.definitions[id].fuel.duration} СЕК`,
    };
  }

  const wagon = game.wagons.find((candidate) => candidate.id === target)!;
  const empty = wagon.slots.indexOf(null);
  if (empty < 0) return { canAccept: false, kind: 'blocked', kicker: 'СЛОТЫ ЗАНЯТЫ', result: '2 / 2', detail: 'Дождитесь окончания усиления' };

  const effect = trophyEffect(game, id, wagon);
  const currentRecipe = activeRecipe(game, wagon);
  const preview = structuredClone(wagon);
  preview.slots[empty] = { id, remaining: GAME_CONFIG.trophies.slotDurationSec, max: GAME_CONFIG.trophies.slotDurationSec };
  const futureRecipe = activeRecipe(game, preview);
  const recipeChange = Boolean(futureRecipe && futureRecipe.id !== currentRecipe?.id);
  const coverage = threatCoverage(game, wagon, relevantThreat(game));

  if (recipeChange) {
    return {
      canAccept: true,
      kind: 'recipe',
      kicker: `✦ РЕЦЕПТ · ${coverage.label}`,
      result: `${futureRecipe!.name} · ${futureRecipe!.effect}`,
      detail: `${GAME_CONFIG.wagons[target].role}`,
    };
  }
  if (effect.favorite) {
    return {
      canAccept: true,
      kind: 'favorite',
      kicker: `★ ЭФФЕКТ ×2 · ${coverage.label}`,
      result: effect.label,
      detail: GAME_CONFIG.wagons[target].role,
    };
  }
  return {
    canAccept: true,
    kind: coverage.rating === 'strong' ? 'strong' : 'normal',
    kicker: coverage.label,
    result: effect.label,
    detail: GAME_CONFIG.wagons[target].role,
  };
}

export function placeSelected(current: GameState, target: SectionId): GameState {
  if (current.selectedStorage === null) return current;
  const storageIndex = current.selectedStorage;
  const id = current.storage[storageIndex];
  if (!id) return { ...current, selectedStorage: null };
  const game = structuredClone(current);
  const preview = previewPlacement(game, id, target);
  if (!preview.canAccept) {
    setMessage(game, preview.detail);
    return game;
  }

  if (target === 'locomotive') {
    addFuel(game, id);
    setMessage(game, `${GAME_CONFIG.trophies.definitions[id].name}: ${preview.result}`);
  } else {
    const wagon = game.wagons.find((candidate) => candidate.id === target)!;
    const empty = wagon.slots.indexOf(null);
    const duration = GAME_CONFIG.trophies.slotDurationSec;
    wagon.slots[empty] = { id, remaining: duration, max: duration };
    const recipe = activeRecipe(game, wagon);
    setMessage(game, recipe ? `${recipe.name}: ${recipe.effect}` : `${GAME_CONFIG.wagons[target].short}: ${preview.result}`);
  }

  game.storage[storageIndex] = null;
  game.selectedStorage = null;
  return game;
}

export function choosePerk(current: GameState, id: PerkId): GameState {
  const game = structuredClone(current);
  if (!game.perkChoices.includes(id)) return game;
  game.perks.push(id);
  game.level += 1;
  game.xpMax = Math.round(game.xpMax * GAME_CONFIG.progression.xpGrowth);

  const recipeEntry = (Object.keys(GAME_CONFIG.recipes.perkFor) as RecipeId[])
    .find((recipeId) => GAME_CONFIG.recipes.perkFor[recipeId] === id);
  if (recipeEntry && !game.unlockedRecipes.includes(recipeEntry)) game.unlockedRecipes.push(recipeEntry);
  if (id === 'affinityMortarBone') game.affinities.mortar = 'bone';
  if (id === 'affinityCoilSoul') game.affinities.coil = 'soul';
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

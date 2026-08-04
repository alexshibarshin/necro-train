import { GAME_CONFIG } from '../config';
import type {
  CombatFx,
  Direction,
  EnemyFaction,
  EnemyState,
  FurnaceState,
  GamePhase,
  GameState,
  PlacementPreview,
  ProjectileState,
  RouteWave,
  SectionId,
  SoulId,
  SpawnPoint,
  SpeedZone,
  StageVariantId,
  TargetPosition,
  WagonId,
  WagonReadout,
  WagonState,
  WaveGroup,
} from './types';

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount;
const normalizeAngle = (angle: number) => ((angle % 360) + 360) % 360;
const angleDelta = (from: number, to: number) => ((to - from + 540) % 360) - 180;
const angleTo = (from: { x: number; y: number }, to: { x: number; y: number }) =>
  normalizeAngle(Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI);

function seeded(seed: number) {
  let value = seed >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let result = value;
    result = Math.imul(result ^ result >>> 15, result | 1);
    result ^= result + Math.imul(result ^ result >>> 7, result | 61);
    return ((result ^ result >>> 14) >>> 0) / 4294967296;
  };
}

function freshSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
}

function random(game: GameState) {
  game.rng = (Math.imul(game.rng, 1664525) + 1013904223) >>> 0;
  return game.rng / 4294967296;
}

function randomBetween(game: GameState, min: number, max: number) {
  return min + (max - min) * random(game);
}

function variantFor(seed: number): StageVariantId {
  const variants: StageVariantId[] = ['monsterlands', 'ironRoad', 'spiritStorm'];
  return variants[seed % variants.length];
}

function waveName(faction: EnemyFaction, index: number) {
  const names: Record<EnemyFaction, string[]> = {
    monsters: ['Голодная стая', 'Мясной прилив', 'Зубы пустоши', 'Живая свалка'],
    pirates: ['Железная погоня', 'Банда крюкачей', 'Броневой налёт', 'Ржавый караван'],
    elementals: ['Буря духов', 'Искровой фронт', 'Грозовой разлом', 'Хор эфира'],
  };
  return names[faction][index % names[faction].length];
}

function groupsFor(faction: EnemyFaction, index: number, pulse: number) {
  const target: TargetPosition = pulse % 3 === 0 ? 'head' : pulse % 3 === 1 ? 'middle' : 'rear';
  if (faction === 'monsters') {
    return [{ kind: 'hound' as const, count: 3 + Math.min(3, Math.floor(index / 3)) + pulse, target }];
  }
  if (faction === 'pirates') {
    return pulse === 0
      ? [{ kind: 'boarder' as const, count: 2 + Math.floor(index / 3), target }]
      : [
          { kind: 'blockade' as const, count: 1, target },
          { kind: 'boarder' as const, count: 1 + Math.floor(index / 4), target: target === 'head' ? 'middle' as const : 'rear' as const },
        ];
  }
  return pulse === 0
    ? [{ kind: 'flyer' as const, count: 2 + Math.floor(index / 4), target }]
    : [{ kind: 'flyer' as const, count: 2 + Math.floor(index / 5), target: target === 'rear' ? 'middle' as const : 'rear' as const }];
}

function finaleGroups(faction: EnemyFaction, pulse: number): WaveGroup[] {
  const target: TargetPosition = pulse === 0 ? 'middle' : pulse === 1 ? 'head' : 'rear';
  const boss = pulse === 0
    ? [{ kind: 'boss' as const, count: 1, target: 'middle' as const, longitudinalOffset: 42 }]
    : [];
  if (faction === 'monsters') {
    return [...boss, { kind: 'hound', count: 6 + pulse * 2, target }];
  }
  if (faction === 'pirates') {
    return [
      ...boss,
      { kind: 'blockade', count: 1 + pulse, target },
      { kind: 'boarder', count: 3 + pulse, target: target === 'rear' ? 'middle' : 'rear' },
    ];
  }
  return [...boss, { kind: 'flyer', count: 4 + pulse * 2, target }];
}

function buildRoute(seed: number, variantId: StageVariantId): RouteWave[] {
  const rng = seeded(seed ^ 0x91f7a53);
  const variant = GAME_CONFIG.stageVariants[variantId];
  return GAME_CONFIG.route.segmentRanges.map(([start, end], index) => {
    const finale = index === GAME_CONFIG.route.segmentRanges.length - 1;
    const faction = finale ? variant.factions.at(-1)! : variant.factions[index];
    const middle = Math.round(lerp(start, end, 0.54));
    const directions: Direction[] = rng() > 0.5 ? ['left', 'right'] : ['right', 'left'];
    const spawns: SpawnPoint[] = finale ? [
      {
        id: `${index}-a`,
        distance: start + 80,
        direction: directions[0],
        groups: finaleGroups(faction, 0),
      },
      {
        id: `${index}-b`,
        distance: Math.round(lerp(start, end, 0.43)),
        direction: directions[1],
        groups: finaleGroups(faction, 1),
      },
      {
        id: `${index}-c`,
        distance: Math.round(lerp(start, end, 0.72)),
        direction: directions[0],
        groups: finaleGroups(faction, 2),
      },
    ] : [
      {
        id: `${index}-a`,
        distance: start + 65,
        direction: directions[0],
        groups: groupsFor(faction, index, 0),
      },
      {
        id: `${index}-b`,
        distance: middle,
        direction: directions[1],
        groups: groupsFor(faction, index, 1),
      },
    ];
    if (!finale && end - start > 1020) {
      spawns.push({
        id: `${index}-c`,
        distance: end - 180,
        direction: directions[0],
        groups: groupsFor(faction, index, 2),
      });
    }
    return {
      id: `segment-${index}`,
      name: finale ? 'Последний штурм' : waveName(faction, index),
      faction,
      start,
      end,
      spawns,
      finale,
    };
  });
}

function createFurnace(): FurnaceState {
  return { fuel: 0, fuelCapacity: 0, stage: 0, effects: [], flash: 0 };
}

export function createInitialGame(
  seed = freshSeed(),
  order: WagonId[] = ['mortar', 'coil', 'harpoon'],
  forcedVariant?: StageVariantId,
): GameState {
  const stageVariant = forcedVariant ?? variantFor(seed);
  const wagons: WagonState[] = order.map((id) => ({
    id,
    hit: 0,
    furnace: createFurnace(),
    cooldown: 0,
    flash: 0,
    aimAngle: GAME_CONFIG.wagons[id].defaultAimAngle,
    targetAngle: GAME_CONFIG.wagons[id].defaultAimAngle,
    idleTime: 0,
  }));
  const [dropMin, dropMax] = GAME_CONFIG.souls.dropIntervalSec;
  const initialRng = seeded(seed ^ 0x4f1bbcdc);
  return {
    phase: 'briefing',
    previousPhase: 'running',
    order: [...order],
    seed,
    rng: (seed ^ 0xa5a5a5a5) >>> 0,
    stageVariant,
    routeWaves: buildRoute(seed, stageVariant),
    supplies: GAME_CONFIG.route.supplies.map((supply) => ({ ...supply })),
    distance: 0,
    totalDistance: GAME_CONFIG.route.totalDistance,
    elapsed: 0,
    speed: GAME_CONFIG.train.initialSpeed,
    cargo: GAME_CONFIG.train.maxCargo,
    maxCargo: GAME_CONFIG.train.maxCargo,
    locomotive: {
      id: 'locomotive',
      hit: 0,
      furnace: createFurnace(),
      cooldown: 0,
      flash: 0,
    },
    wagons,
    storage: [...GAME_CONFIG.storage.initial],
    selectedStorage: null,
    overflow: null,
    enemies: [],
    activatedSpawns: [],
    claimedSupplies: [],
    effects: [],
    projectiles: [],
    nextSoulDropIn: lerp(dropMin, dropMax, initialRng()),
    wave: 0,
    kills: 0,
    soulsCollected: 2,
    leaks: 0,
    bossKilled: false,
    bossEscaped: false,
    bossReward: 0,
    message: '',
    messageTime: 0,
    nextUid: 1,
    debugSpeed: 1,
  };
}

function sectionLongitudinal(game: GameState, id: SectionId) {
  if (id === 'locomotive') return 70;
  const index = game.order.indexOf(id);
  return [25, -20, -65][Math.max(0, index)] ?? -65;
}

function sectionOrigin(game: GameState, id: SectionId) {
  if (id === 'locomotive') return { x: 50, y: 19 };
  const index = Math.max(0, game.order.indexOf(id));
  return { x: 50, y: 32.1 + index * 18.25 };
}

export function sectionPosition(game: GameState, id: SectionId) {
  return sectionOrigin(game, id);
}

function allSectionIds(game: GameState): SectionId[] {
  return ['locomotive', ...game.order];
}

function closestSection(game: GameState, longitudinal: number) {
  return allSectionIds(game).sort((a, b) =>
    Math.abs(longitudinal - sectionLongitudinal(game, a)) - Math.abs(longitudinal - sectionLongitudinal(game, b)),
  )[0];
}

function resolveTarget(game: GameState, position: TargetPosition): SectionId {
  if (position === 'head') return game.order[0] ?? 'locomotive';
  if (position === 'middle') return game.order[1] ?? game.order[0] ?? 'locomotive';
  return game.order[2] ?? game.order.at(-1) ?? 'locomotive';
}

export function directionLabel(direction: Direction) {
  return direction === 'left' ? 'слева' : 'справа';
}

export function directionSymbol(direction: Direction) {
  return direction === 'left' ? '◀' : '▶';
}

export function enemyPosition(game: GameState, enemy: EnemyState) {
  const contactX = enemy.direction === 'left' ? 43 : 57;
  const outsideX = enemy.direction === 'left' ? 4 : 96;
  return {
    x: lerp(contactX, outsideX, clamp(enemy.lateral, 0, 1.25)),
    y: clamp(47.6 - enemy.longitudinal * 0.407, 8, 92),
  };
}

export function projectilePosition(projectile: ProjectileState) {
  const progress = clamp(1 - projectile.remaining / projectile.duration, 0, 1);
  const arc = projectile.kind === 'mortar' ? Math.sin(progress * Math.PI) * 13 : 0;
  return {
    x: lerp(projectile.fromX, projectile.toX, progress),
    y: lerp(projectile.fromY, projectile.toY, progress) - arc,
  };
}

export function currentThreat(game: GameState) {
  return game.routeWaves.find((wave) => game.distance >= wave.start && game.distance <= wave.end) ?? null;
}

export function engagedThreat(game: GameState) {
  const activeEnemy = game.enemies.find((enemy) => enemy.hp > 0 && !enemy.retreating);
  return activeEnemy ? game.routeWaves[activeEnemy.waveIndex] ?? null : null;
}

export function relevantThreat(game: GameState) {
  const engaged = engagedThreat(game);
  if (engaged) return engaged;
  const current = currentThreat(game);
  if (current && waveEnemyCounts(game, current).remaining > 0) return current;
  return game.routeWaves.find((wave) => wave.start > game.distance) ?? null;
}

export function waveEnemyCounts(game: GameState, wave: RouteWave) {
  const waveIndex = game.routeWaves.indexOf(wave);
  const alive = game.enemies.filter((enemy) => enemy.waveIndex === waveIndex && enemy.hp > 0 && !enemy.retreating).length;
  const pending = wave.spawns.reduce((sum, spawn) => {
    const key = `${wave.id}:${spawn.id}`;
    if (game.activatedSpawns.includes(key)) return sum;
    return sum + spawn.groups.reduce((count, group) => count + group.count, 0);
  }, 0);
  const total = wave.spawns.reduce((sum, spawn) => sum + spawn.groups.reduce((count, group) => count + group.count, 0), 0);
  return { alive, pending, remaining: alive + pending, total };
}

export function speedZone(speed: number): SpeedZone {
  if (speed >= GAME_CONFIG.train.redZone) return 'red';
  if (speed > GAME_CONFIG.train.greenZone[1]) return 'fast';
  if (speed >= GAME_CONFIG.train.greenZone[0]) return 'green';
  return 'low';
}

export function furnaceBurnMultiplier(stage: number) {
  if (stage <= 0) return 0;
  const curve = GAME_CONFIG.furnace.burnMultipliers;
  if (stage <= curve.length) return curve[stage - 1];
  return curve[curve.length - 1] * 1.6 ** (stage - curve.length);
}

export function furnaceBurnRate(furnace: FurnaceState) {
  return furnace.stage > 0 ? GAME_CONFIG.furnace.baseBurnPerSec * furnaceBurnMultiplier(furnace.stage) : 0;
}

function furnaceFuelSeconds(furnace: FurnaceState) {
  const rate = furnaceBurnRate(furnace);
  return rate > 0 ? furnace.fuel / rate : 0;
}

export function engineTargetSpeed(game: GameState, stageOverride?: number) {
  const rawStage = stageOverride ?? game.locomotive.furnace.stage;
  const stage = clamp(Math.floor(rawStage), 0, GAME_CONFIG.train.maxFurnaceStage);
  return GAME_CONFIG.train.speedByFurnaceStage[stage] ?? GAME_CONFIG.train.baseSpeed;
}

export function wagonReadout(_game: GameState, wagon: WagonState): WagonReadout {
  const active = wagon.furnace.fuel > 0 && wagon.furnace.stage > 0;
  return {
    active,
    damageMultiplier: active ? 1 + (wagon.furnace.stage - 1) * GAME_CONFIG.furnace.wagonDamagePerExtraStage : 0,
    attackRateMultiplier: wagon.furnace.effects.includes('swift') ? 1.5 : 1,
    turnMultiplier: wagon.furnace.effects.includes('swift') ? 5 : 1,
    projectileMultiplier: wagon.furnace.effects.includes('wrath') ? 2 : 1,
    arc: GAME_CONFIG.wagons[wagon.id].arcDegrees,
    range: GAME_CONFIG.wagons[wagon.id].range,
    fuelSeconds: furnaceFuelSeconds(wagon.furnace),
  };
}

function cloneGame(current: GameState): GameState {
  return {
    ...current,
    order: [...current.order],
    routeWaves: current.routeWaves,
    supplies: current.supplies,
    locomotive: {
      ...current.locomotive,
      furnace: { ...current.locomotive.furnace, effects: [...current.locomotive.furnace.effects] },
    },
    wagons: current.wagons.map((wagon) => ({
      ...wagon,
      furnace: { ...wagon.furnace, effects: [...wagon.furnace.effects] },
    })),
    storage: [...current.storage],
    overflow: current.overflow ? { ...current.overflow } : null,
    enemies: current.enemies.map((enemy) => ({ ...enemy })),
    activatedSpawns: [...current.activatedSpawns],
    claimedSupplies: [...current.claimedSupplies],
    effects: current.effects.map((effect) => ({ ...effect })),
    projectiles: current.projectiles.map((projectile) => ({ ...projectile })),
  };
}

function setMessage(game: GameState, message: string, seconds = 2.2) {
  game.message = message;
  game.messageTime = seconds;
}

function drawSoul(game: GameState): SoulId {
  const roll = random(game);
  if (roll < GAME_CONFIG.souls.dropWeights.common) return 'common';
  if (roll < GAME_CONFIG.souls.dropWeights.common + GAME_CONFIG.souls.dropWeights.swift) return 'swift';
  return 'wrath';
}

function resetDropDirector(game: GameState) {
  const [min, max] = GAME_CONFIG.souls.dropIntervalSec;
  game.nextSoulDropIn = randomBetween(game, min, max);
}

function receiveSoul(game: GameState, id: SoulId, source: string) {
  const free = game.storage.indexOf(null);
  if (free >= 0) {
    game.storage[free] = id;
    game.soulsCollected += 1;
    return free;
  }
  if (!game.overflow) {
    game.overflow = { id, remaining: GAME_CONFIG.storage.overflowWarningSec };
    game.soulsCollected += 1;
    setMessage(game, 'Запас полон · освободите место', 3);
    return null;
  }
  setMessage(game, `${GAME_CONFIG.souls.definitions[id].name} потеряна`, 2.5);
  return null;
}

function queueSoulDrop(game: GameState, id: SoulId, x: number, y: number) {
  const duration = 1.25;
  game.effects.push({
    uid: game.nextUid++,
    kind: 'drop',
    x,
    y,
    color: GAME_CONFIG.souls.definitions[id].color,
    soul: id,
    label: GAME_CONFIG.souls.definitions[id].symbol,
    remaining: duration,
    duration,
  });
}

function damageCargo(game: GameState, amount: number, target: SectionId, showImpact = true) {
  game.cargo = Math.max(0, game.cargo - amount);
  if (!showImpact) {
    if (game.cargo <= 0) {
      game.phase = 'defeat';
      game.selectedStorage = null;
    }
    return;
  }
  const section = target === 'locomotive'
    ? game.locomotive
    : game.wagons.find((wagon) => wagon.id === target)!;
  section.hit = 0.45;
  const origin = sectionOrigin(game, target);
  game.effects.push({
    uid: game.nextUid++,
    kind: 'trainImpact',
    x: origin.x,
    y: origin.y,
    color: '#ff6b4d',
    label: `−${Math.ceil(amount)}`,
    remaining: 0.65,
  });
  if (game.cargo <= 0) {
    game.phase = 'defeat';
    game.selectedStorage = null;
  }
}

function spawnPoint(game: GameState, wave: RouteWave, waveIndex: number, spawn: SpawnPoint) {
  spawn.groups.forEach((group, groupIndex) => {
    const target = resolveTarget(game, group.target);
    const targetLongitudinal = sectionLongitudinal(game, target);
    for (let index = 0; index < group.count; index += 1) {
      const definition = GAME_CONFIG.enemies[group.kind];
      const hpScale = 1 + waveIndex * GAME_CONFIG.combat.waveHealthScale;
      const longitudinalOffset = group.longitudinalOffset ?? ((index - (group.count - 1) / 2) * 14);
      game.enemies.push({
        uid: game.nextUid++,
        kind: group.kind,
        faction: group.kind === 'boss' ? wave.faction : definition.faction,
        direction: spawn.direction,
        waveIndex,
        target,
        hp: Math.round(definition.hp * hpScale),
        maxHp: Math.round(definition.hp * hpScale),
        longitudinal: targetLongitudinal + longitudinalOffset + randomBetween(game, -8, 8),
        lateral: 1 + randomBetween(game, 0, 0.12),
        worldSpeed: definition.worldSpeed + randomBetween(game, -2.5, 2.5),
        attackWindup: definition.attackWindup,
        attacking: false,
        attackAnimation: 0,
        retreating: false,
        hit: 0,
        leaked: false,
      });
    }
  });
  game.wave = Math.max(game.wave, waveIndex + 1);
  if (wave.spawns[0]?.id === spawn.id) {
    const faction = GAME_CONFIG.factions[wave.faction];
    setMessage(
      game,
      wave.finale ? `ПОСЛЕДНИЙ ШТУРМ · БОСС ЗА НАГРАДУ` : `${faction.short} · ${faction.hint}`,
      wave.finale ? 3.2 : 2.4,
    );
  }
}

function spawnDue(game: GameState) {
  game.routeWaves.forEach((wave, waveIndex) => {
    wave.spawns.forEach((spawn) => {
      const key = `${wave.id}:${spawn.id}`;
      if (game.distance >= spawn.distance && !game.activatedSpawns.includes(key)) {
        game.activatedSpawns.push(key);
        spawnPoint(game, wave, waveIndex, spawn);
      }
    });
  });
}

function updateEnemies(game: GameState, dt: number) {
  const active: EnemyState[] = [];
  for (const enemy of game.enemies) {
    const definition = GAME_CONFIG.enemies[enemy.kind];
    const wave = game.routeWaves[enemy.waveIndex];
    enemy.hit = Math.max(0, enemy.hit - dt);

    // Once the leap has started it always resolves, even if the train crosses
    // the segment boundary during the animation.
    if (enemy.attacking) {
      enemy.attackAnimation = Math.max(0, enemy.attackAnimation - dt);
      enemy.lateral = Math.max(0, enemy.lateral - 1.8 * dt);
      if (enemy.attackAnimation <= 0) {
        game.leaks += 1;
        damageCargo(game, definition.damage, enemy.target);
        if (enemy.kind === 'boss') {
          // The optional boss rams repeatedly instead of dying like a normal leak.
          // The knockback creates a readable recovery window before its next attempt.
          enemy.attacking = false;
          enemy.attackWindup = definition.attackWindup;
          enemy.lateral = 0.38;
          enemy.longitudinal -= 34;
          active.push(enemy);
        } else {
          enemy.leaked = true;
          const position = enemyPosition(game, enemy);
          if (random(game) < GAME_CONFIG.souls.leakDropChance) {
            queueSoulDrop(game, drawSoul(game), position.x, position.y);
          }
          enemy.hp = 0;
        }
      } else {
        active.push(enemy);
      }
      continue;
    }

    if (!enemy.retreating && wave && game.distance > wave.end) {
      enemy.retreating = true;
      enemy.attackWindup = definition.attackWindup;
    }

    if (enemy.retreating) {
      enemy.longitudinal += (enemy.worldSpeed * GAME_CONFIG.combat.retreatSpeedMultiplier - game.speed) * dt;
      enemy.lateral = Math.min(1.3, enemy.lateral + 0.16 * dt);
      if (enemy.longitudinal > GAME_CONFIG.combat.retreatDespawnBehind && enemy.lateral < 1.28) active.push(enemy);
      continue;
    }

    enemy.longitudinal += (enemy.worldSpeed - game.speed) * dt;
    enemy.target = closestSection(game, enemy.longitudinal);
    const longitudinalGap = Math.abs(enemy.longitudinal - sectionLongitudinal(game, enemy.target));
    const relativePursuit = clamp(0.35 + (enemy.worldSpeed - game.speed + 12) / 24, 0.12, 1);
    const approachFactor = (longitudinalGap < 90 ? 1 : 0.45) * relativePursuit;
    enemy.lateral = Math.max(0, enemy.lateral - definition.lateralSpeed * approachFactor * dt);

    const inContact = enemy.lateral <= GAME_CONFIG.combat.contactLateral
      && longitudinalGap <= GAME_CONFIG.combat.contactLongitudinal;
    if (inContact) {
      enemy.attackWindup -= dt;
      if (enemy.attackWindup <= 0) {
        enemy.attacking = true;
        enemy.attackAnimation = 0.32;
      }
    } else {
      enemy.attackWindup = definition.attackWindup;
    }

    const escapedBehind = enemy.kind === 'boss' ? -220 : -260;
    if (enemy.longitudinal < escapedBehind) {
      if (enemy.kind === 'boss' && !game.bossKilled && !game.bossEscaped) {
        game.bossEscaped = true;
        setMessage(game, 'БОСС ОТСТАЛ · НАГРАДА УПУЩЕНА', 2.8);
      }
      continue;
    }
    if (enemy.hp > 0) active.push(enemy);
  }
  game.enemies = active;
}

function factionDamageMultiplier(source: SectionId, damageType: 'physical' | 'elemental', target: EnemyState) {
  if (target.faction === 'pirates') return source === 'harpoon' ? 1 : GAME_CONFIG.combat.resistantDamageMultiplier;
  if (target.faction === 'elementals') return damageType === 'elemental' ? 1 : GAME_CONFIG.combat.resistantDamageMultiplier;
  return 1;
}

function damageEnemy(
  game: GameState,
  enemy: EnemyState,
  rawDamage: number,
  source: SectionId,
  damageType: 'physical' | 'elemental',
) {
  if (enemy.hp <= 0 || enemy.retreating) return;
  const damage = rawDamage * factionDamageMultiplier(source, damageType, enemy);
  enemy.hp -= damage;
  enemy.hit = 0.16;
  const position = enemyPosition(game, enemy);
  game.effects.push({
    uid: game.nextUid++,
    kind: 'damage',
    x: position.x,
    y: position.y,
    color: damageType === 'elemental' ? '#c6a7ff' : '#ffd49a',
    label: `${Math.max(1, Math.round(damage))}`,
    remaining: 0.55,
  });
}

function updateAim(wagon: WagonState, desired: number, dt: number, speedMultiplier: number, returning = false) {
  const definition = GAME_CONFIG.wagons[wagon.id];
  const speed = definition.turnSpeed * speedMultiplier * (returning ? definition.returnSpeedMultiplier : 1);
  const delta = angleDelta(wagon.aimAngle, desired);
  wagon.aimAngle = normalizeAngle(wagon.aimAngle + clamp(delta, -speed * dt, speed * dt));
  wagon.targetAngle = desired;
}

function distanceBetween(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function targetScore(game: GameState, enemy: EnemyState) {
  const definition = GAME_CONFIG.enemies[enemy.kind];
  return enemy.lateral * -55 + Math.abs(enemy.longitudinal) * -0.05 + definition.damage * 2 + (enemy.hp / enemy.maxHp) * -4;
}

function trackableEnemies(game: GameState, wagon: WagonState) {
  const definition = GAME_CONFIG.wagons[wagon.id];
  const origin = sectionOrigin(game, wagon.id);
  return game.enemies
    .filter((enemy) => enemy.hp > 0 && !enemy.retreating)
    .filter((enemy) => distanceBetween(origin, enemyPosition(game, enemy)) <= definition.range)
    .sort((a, b) => targetScore(game, b) - targetScore(game, a));
}

function eligibleEnemies(game: GameState, wagon: WagonState) {
  const definition = GAME_CONFIG.wagons[wagon.id];
  const origin = sectionOrigin(game, wagon.id);
  return trackableEnemies(game, wagon).filter((enemy) => {
    const desired = angleTo(origin, enemyPosition(game, enemy));
    return Math.abs(angleDelta(wagon.aimAngle, desired)) <= definition.arcDegrees / 2;
  });
}

function launchProjectile(
  game: GameState,
  kind: 'mortar' | 'harpoon' | 'pistol',
  source: SectionId,
  target: EnemyState,
  damage: number,
  splashRadius: number,
  damageType: 'physical' | 'elemental',
  duplicateIndex = 0,
) {
  const origin = sectionOrigin(game, source);
  const position = enemyPosition(game, target);
  const duration = kind === 'mortar' ? 0.72 + duplicateIndex * 0.05 : kind === 'harpoon' ? 0.32 + duplicateIndex * 0.035 : GAME_CONFIG.train.pistol.projectileDuration;
  game.projectiles.push({
    uid: game.nextUid++,
    kind,
    source,
    targetUid: target.uid,
    fromX: origin.x + (duplicateIndex ? 1.4 : 0),
    fromY: origin.y,
    toX: position.x,
    toY: position.y,
    remaining: duration,
    duration,
    damage,
    splashRadius,
    factionDamageType: damageType,
  });
}

function pushMuzzle(game: GameState, source: SectionId, color: string) {
  const origin = sectionOrigin(game, source);
  game.effects.push({
    uid: game.nextUid++,
    kind: source === 'locomotive' ? 'pistol' : 'muzzle',
    x: origin.x,
    y: origin.y,
    color,
    remaining: 0.32,
  });
}

function fireCoil(game: GameState, wagon: WagonState, targets: EnemyState[], damage: number, copies: number) {
  const definition = GAME_CONFIG.wagons.coil;
  const origin = sectionOrigin(game, wagon.id);
  const chain = targets.slice(0, definition.chainTargets);
  for (let copy = 0; copy < copies; copy += 1) {
    let from = origin;
    for (const target of chain) {
      const position = enemyPosition(game, target);
      game.effects.push({
        uid: game.nextUid++,
        kind: 'coil',
        x: position.x,
        y: position.y,
        fromX: from.x,
        fromY: from.y,
        color: definition.color,
        remaining: 0.3,
      });
      damageEnemy(game, target, damage, wagon.id, 'elemental');
      from = position;
    }
  }
}

function updateWagons(game: GameState, dt: number) {
  const greenMultiplier = speedZone(game.speed) === 'green' ? GAME_CONFIG.combat.greenZoneDamageMultiplier : 1;
  for (const wagon of game.wagons) {
    wagon.cooldown = Math.max(0, wagon.cooldown - dt);
    wagon.flash = Math.max(0, wagon.flash - dt);
    const readout = wagonReadout(game, wagon);
    if (!readout.active) continue;

    const definition = GAME_CONFIG.wagons[wagon.id];
    const tracked = trackableEnemies(game, wagon);
    if (!tracked.length) {
      wagon.idleTime += dt;
      updateAim(wagon, definition.defaultAimAngle, dt, readout.turnMultiplier, true);
      continue;
    }

    wagon.idleTime = 0;
    const origin = sectionOrigin(game, wagon.id);
    const desired = angleTo(origin, enemyPosition(game, tracked[0]));
    updateAim(wagon, desired, dt, readout.turnMultiplier);
    const eligible = eligibleEnemies(game, wagon);
    if (!eligible.length || wagon.cooldown > 0) continue;

    const primary = eligible[0];
    const damage = definition.damage * readout.damageMultiplier * greenMultiplier;
    wagon.cooldown = definition.rate / readout.attackRateMultiplier;
    wagon.flash = 0.18;
    pushMuzzle(game, wagon.id, definition.color);

    if (definition.attackType === 'coil') {
      const ordered = [primary, ...eligible.filter((enemy) => enemy.uid !== primary.uid)];
      fireCoil(game, wagon, ordered, damage, readout.projectileMultiplier);
      continue;
    }

    for (let copy = 0; copy < readout.projectileMultiplier; copy += 1) {
      launchProjectile(
        game,
        definition.attackType,
        wagon.id,
        primary,
        damage,
        definition.splashRadius,
        definition.damageType,
        copy,
      );
    }
  }
}

function updateLocomotiveGun(game: GameState, dt: number) {
  game.locomotive.cooldown = Math.max(0, game.locomotive.cooldown - dt);
  game.locomotive.flash = Math.max(0, game.locomotive.flash - dt);
  if (game.locomotive.cooldown > 0) return;
  const targets = game.enemies
    .filter((enemy) => enemy.hp > 0 && !enemy.retreating)
    .filter((enemy) => {
      const position = enemyPosition(game, enemy);
      return position.y >= 6 && position.y <= 94;
    })
    .sort((a, b) => targetScore(game, b) - targetScore(game, a));
  const target = targets[0];
  if (!target) return;
  const greenMultiplier = speedZone(game.speed) === 'green' ? GAME_CONFIG.combat.greenZoneDamageMultiplier : 1;
  game.locomotive.cooldown = GAME_CONFIG.train.pistol.rate;
  game.locomotive.flash = 0.16;
  pushMuzzle(game, 'locomotive', '#ffe3a8');
  launchProjectile(
    game,
    'pistol',
    'locomotive',
    target,
    GAME_CONFIG.train.pistol.damage * greenMultiplier,
    0,
    'physical',
  );
}

function updateProjectiles(game: GameState, dt: number) {
  const active: ProjectileState[] = [];
  for (const projectile of game.projectiles) {
    const target = game.enemies.find((enemy) => enemy.uid === projectile.targetUid && enemy.hp > 0 && !enemy.retreating);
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
        remaining: 0.65,
      });
      game.enemies
        .filter((enemy) => enemy.hp > 0 && !enemy.retreating)
        .filter((enemy) => distanceBetween(enemyPosition(game, enemy), { x: projectile.toX, y: projectile.toY }) <= projectile.splashRadius)
        .forEach((enemy) => damageEnemy(game, enemy, projectile.damage, projectile.source, projectile.factionDamageType));
      continue;
    }

    if (target) {
      damageEnemy(game, target, projectile.damage, projectile.source, projectile.factionDamageType);
      if (projectile.kind === 'harpoon') {
        target.longitudinal -= 14;
        target.lateral = Math.min(1.1, target.lateral + 0.07);
      }
    }
    game.effects.push({
      uid: game.nextUid++,
      kind: projectile.kind === 'harpoon' ? 'harpoonImpact' : 'pistol',
      x: projectile.toX,
      y: projectile.toY,
      color: projectile.kind === 'harpoon' ? GAME_CONFIG.wagons.harpoon.color : '#ffe3a8',
      remaining: 0.38,
    });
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
    if (enemy.leaked) continue;
    game.kills += 1;
    if (enemy.kind === 'boss') {
      game.bossKilled = true;
      game.bossReward = GAME_CONFIG.route.bossReward.amount;
      setMessage(game, `БОСС УНИЧТОЖЕН · ${GAME_CONFIG.route.bossReward.name} +${GAME_CONFIG.route.bossReward.amount}`, 3.4);
    }
    if (game.nextSoulDropIn <= 0) {
      const position = enemyPosition(game, enemy);
      queueSoulDrop(game, drawSoul(game), position.x, position.y);
      resetDropDirector(game);
    }
  }
  game.enemies = survivors;
}

function collectSupplies(game: GameState) {
  game.supplies.forEach((supply, index) => {
    if (game.distance < supply.distance || game.claimedSupplies.includes(index)) return;
    game.claimedSupplies.push(index);
    receiveSoul(game, supply.soul, 'Путевая жатва');
  });
}

function resetFurnace(furnace: FurnaceState) {
  furnace.fuel = 0;
  furnace.fuelCapacity = 0;
  furnace.stage = 0;
  furnace.effects = [];
}

function updateFurnace(furnace: FurnaceState, dt: number) {
  furnace.flash = Math.max(0, furnace.flash - dt);
  if (furnace.fuel <= 0 || furnace.stage <= 0) {
    resetFurnace(furnace);
    return;
  }
  furnace.fuel -= furnaceBurnRate(furnace) * dt;
  if (furnace.fuel <= 0) resetFurnace(furnace);
}

function updateResources(game: GameState, dt: number) {
  updateFurnace(game.locomotive.furnace, dt);
  game.wagons.forEach((wagon) => updateFurnace(wagon.furnace, dt));
  game.locomotive.hit = Math.max(0, game.locomotive.hit - dt);
  game.wagons.forEach((wagon) => { wagon.hit = Math.max(0, wagon.hit - dt); });
  game.messageTime = Math.max(0, game.messageTime - dt);
  game.nextSoulDropIn -= dt;

  if (game.overflow) {
    const free = game.storage.indexOf(null);
    if (free >= 0) {
      game.storage[free] = game.overflow.id;
      game.overflow = null;
    } else {
      game.overflow.remaining -= dt;
      if (game.overflow.remaining <= 0) {
        setMessage(game, 'Душа рассеялась: запас заполнен');
        game.overflow = null;
      }
    }
  }

  const kept: CombatFx[] = [];
  for (const effect of game.effects) {
    effect.remaining -= dt;
    if (effect.kind === 'drop' && effect.soul && !effect.collected && effect.remaining <= 0.45) {
      const targetIndex = receiveSoul(game, effect.soul, 'Получена душа');
      effect.targetStorageIndex = targetIndex ?? undefined;
      effect.collected = true;
    }
    if (effect.remaining > 0) kept.push(effect);
  }
  game.effects = kept;
}

function updateEngine(game: GameState, dt: number) {
  const target = engineTargetSpeed(game);
  const change = target > game.speed ? GAME_CONFIG.train.acceleration : GAME_CONFIG.train.drag;
  game.speed += clamp(target - game.speed, -change * dt, change * dt);
  if (speedZone(game.speed) === 'red') {
    // Continuous overspeed wear must not create an impact particle every frame.
    damageCargo(game, GAME_CONFIG.train.overspeedCargoDamagePerSec * dt, 'locomotive', false);
  }
}

function furnaceFor(game: GameState, target: SectionId) {
  return target === 'locomotive'
    ? game.locomotive.furnace
    : game.wagons.find((wagon) => wagon.id === target)!.furnace;
}

export function previewPlacement(game: GameState, id: SoulId, target: SectionId): PlacementPreview {
  const furnace = furnaceFor(game, target);
  const nextStage = furnace.fuel > 0 ? furnace.stage + 1 : 1;
  const stage = target === 'locomotive'
    ? Math.min(nextStage, GAME_CONFIG.train.maxFurnaceStage)
    : nextStage;
  const burnMultiplier = furnaceBurnMultiplier(stage);
  const newEffect = target !== 'locomotive' && id !== 'common' && !furnace.effects.includes(id) ? id : null;
  const projectedFuel = furnace.fuel + GAME_CONFIG.furnace.fuelPerSoul;
  const seconds = projectedFuel / (GAME_CONFIG.furnace.baseBurnPerSec * burnMultiplier);
  if (target === 'locomotive') {
    const projectedSpeed = engineTargetSpeed(game, stage);
    const zone = speedZone(projectedSpeed);
    const mode = stage === 1 ? 'ЭКОНОМНЫЙ ХОД' : stage === 2 ? 'БОЕВОЙ ХОД' : 'ПОБЕГ';
    const zoneLabel = zone === 'green' ? ' · УРОН +50%' : zone === 'red' ? ' · ГРУЗ ПОД РИСКОМ' : '';
    const currentTarget = engineTargetSpeed(game);
    return {
      canAccept: true,
      kind: 'locomotive',
      kicker: `ТЯГА · ${mode}`,
      result: currentTarget === projectedSpeed
        ? `${Math.round(projectedSpeed)} КМ/Ч · ПРОДЛИТЬ`
        : `${Math.round(currentTarget)} → ${Math.round(projectedSpeed)} КМ/Ч`,
      detail: `${Math.ceil(seconds)}С · РАСХОД ×${burnMultiplier}${zoneLabel}`,
      stage,
      burnMultiplier,
      fuelSeconds: seconds,
      newEffect: null,
    };
  }
  const damageMultiplier = 1 + (stage - 1) * GAME_CONFIG.furnace.wagonDamagePerExtraStage;
  const effectLabel = newEffect === 'swift'
    ? ' · ϟ ТЕМП +50%'
    : newEffect === 'wrath'
      ? ' · ×2 СНАРЯДЫ'
      : '';
  return {
    canAccept: true,
    kind: 'wagon',
    kicker: GAME_CONFIG.wagons[target].short,
    result: `УРОН ×${damageMultiplier.toFixed(2).replace('.00', '')}`,
    detail: stage === 1
      ? `ЕЩЁ ${Math.ceil(seconds)}С · ОРУДИЕ ВКЛ${effectLabel}`
      : `ЕЩЁ ${Math.ceil(seconds)}С · УРОН +${Math.round(GAME_CONFIG.furnace.wagonDamagePerExtraStage * 100)}%${effectLabel}`,
    stage,
    burnMultiplier,
    fuelSeconds: seconds,
    newEffect,
  };
}

function feedFurnace(game: GameState, id: SoulId, target: SectionId) {
  const furnace = furnaceFor(game, target);
  if (furnace.fuel <= 0) resetFurnace(furnace);
  const nextStage = Math.max(1, furnace.stage + 1);
  furnace.stage = target === 'locomotive'
    ? Math.min(nextStage, GAME_CONFIG.train.maxFurnaceStage)
    : nextStage;
  furnace.fuel += GAME_CONFIG.furnace.fuelPerSoul;
  furnace.fuelCapacity = furnace.fuel;
  furnace.flash = 0.5;
  if (target !== 'locomotive' && id !== 'common' && !furnace.effects.includes(id)) furnace.effects.push(id);
  const origin = sectionOrigin(game, target);
  game.effects.push({
    uid: game.nextUid++,
    kind: 'soulFeed',
    x: origin.x,
    y: origin.y,
    color: GAME_CONFIG.souls.definitions[id].color,
    soul: id,
    label: `×${furnaceBurnMultiplier(furnace.stage).toFixed(2).replace(/\.00$/, '')}`,
    remaining: 0.8,
  });
}

export function selectSoul(current: GameState, index: number | null) {
  if (index !== null && !current.storage[index]) return current;
  return { ...current, selectedStorage: current.selectedStorage === index ? null : index };
}

export function placeSelected(current: GameState, target: SectionId) {
  if (current.selectedStorage === null) return current;
  const storageIndex = current.selectedStorage;
  const id = current.storage[storageIndex];
  if (!id) return { ...current, selectedStorage: null };
  const game = cloneGame(current);
  const preview = previewPlacement(game, id, target);
  feedFurnace(game, id, target);
  game.storage[storageIndex] = null;
  game.selectedStorage = null;
  setMessage(game, `${GAME_CONFIG.souls.definitions[id].short} · ${preview.result}`);
  return game;
}

export function startGame(current: GameState) {
  return {
    ...current,
    phase: 'running' as GamePhase,
    message: '',
    messageTime: 0,
  };
}

export function togglePause(current: GameState) {
  if (current.phase === 'running') return { ...current, previousPhase: 'running' as GamePhase, phase: 'paused' as GamePhase };
  if (current.phase === 'paused') return { ...current, phase: 'running' as GamePhase };
  return current;
}

export function reorderWagon(current: GameState, id: WagonId, delta: -1 | 1) {
  if (current.phase !== 'briefing') return current;
  const index = current.order.indexOf(id);
  const nextIndex = clamp(index + delta, 0, current.order.length - 1);
  if (index === nextIndex) return current;
  const order = [...current.order];
  [order[index], order[nextIndex]] = [order[nextIndex], order[index]];
  const byId = new Map(current.wagons.map((wagon) => [wagon.id, wagon]));
  return { ...current, order, wagons: order.map((wagonId) => byId.get(wagonId)!) };
}

export function stepGame(current: GameState, rawDt: number): GameState {
  if (current.phase !== 'running') return current;
  const game = cloneGame(current);
  const placementScale = game.selectedStorage === null ? 1 : GAME_CONFIG.runtime.placementTimeScale;
  const dt = Math.min(rawDt, GAME_CONFIG.runtime.maxStepSec) * game.debugSpeed * placementScale;

  updateResources(game, dt);
  updateEngine(game, dt);
  if (game.phase === 'defeat') return game;
  game.elapsed += dt;
  game.distance += game.speed * dt;

  collectSupplies(game);
  spawnDue(game);
  updateEnemies(game, dt);
  updateLocomotiveGun(game, dt);
  updateWagons(game, dt);
  updateProjectiles(game, dt);
  rewardKills(game);

  if (game.distance >= game.totalDistance) {
    game.distance = game.totalDistance;
    if (!game.bossKilled) game.bossEscaped = true;
    game.phase = 'victory';
    game.selectedStorage = null;
  }
  return game;
}

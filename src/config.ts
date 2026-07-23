import type { Direction, EnemyKind, PerkId, RecipeId, RouteWave, SupplyEvent, TrophyId, WagonId } from './game/types';

/**
 * Единая точка настройки плейтест-гипотез.
 * Расстояния — метры, время — секунды, скорость — м/с.
 */
export const GAME_CONFIG = {
  meta: {
    title: 'NECRO TRAIN',
    chapter: 'МЁРТВЫЕ ПУСТОШИ',
    routeName: 'Путь к Бастионам Рассвета',
    targetTimeSec: 150,
    cargoStarThreshold: 70,
  },
  rules: {
    affinitiesStartUnlocked: false,
  },
  runtime: {
    tickMs: 50,
    maxStepSec: 0.12,
    placementTimeScale: 0.25,
    debugSpeedMin: 0.25,
    debugSpeedMax: 12,
  },
  route: {
    totalDistance: 7600,
    retreatRate: 0.24,
    supplies: [
      { distance: 300, trophy: 'soul' },
      { distance: 1240, trophy: 'fang' },
      { distance: 2050, trophy: 'ichor' },
      { distance: 3140, trophy: 'bone' },
      { distance: 4110, trophy: 'soul' },
      { distance: 5320, trophy: 'fang' },
      { distance: 6450, trophy: 'ichor' },
    ] satisfies SupplyEvent[],
  },
  train: {
    baseSpeed: 42,
    initialSpeed: 42,
    minSpeed: 36,
    maxSpeed: 82,
    acceleration: 3.2,
    drag: 2.3,
    greenZone: [58, 68] as [number, number],
    redZone: 72,
    overspeedCargoDamagePerSec: 1.1,
    maxCargo: 100,
    armorReduction: 0.2,
  },
  trophies: {
    slotDurationSec: 28,
    storageSize: 5,
    fragmentThreshold: 3,
    overflowWarningSec: 4,
    initialStorage: ['bone', 'ichor', null, null, null] as (TrophyId | null)[],
    order: ['bone', 'fang', 'ichor', 'soul'] as TrophyId[],
    definitions: {
      bone: {
        name: 'Кость', short: 'КОСТЬ', symbol: '✦', color: '#f3d59b',
        sprite: '/assets/trophies/bone.png', effect: '+1 цель',
        fuel: { thrust: 10, duration: 20 },
      },
      fang: {
        name: 'Клык', short: 'КЛЫК', symbol: '◆', color: '#ff9d45',
        sprite: '/assets/trophies/fang.png', effect: '+50% урона',
        fuel: { thrust: 20, duration: 8 },
      },
      ichor: {
        name: 'Ихор', short: 'ИХОР', symbol: 'ϟ', color: '#ff6b39',
        sprite: '/assets/trophies/ichor.png', effect: '+35% скорости атаки',
        fuel: { thrust: 15, duration: 11 },
      },
      soul: {
        name: 'Душа', short: 'ДУША', symbol: '◎', color: '#55e6ff',
        sprite: '/assets/trophies/soul.png', effect: '+35% дальности',
        fuel: { thrust: 12, duration: 15 },
      },
    } satisfies Record<TrophyId, {
      name: string;
      short: string;
      symbol: string;
      color: string;
      sprite: string;
      effect: string;
      fuel: { thrust: number; duration: number };
    }>,
  },
  wagons: {
    mortar: {
      name: 'Костяная мортира', short: 'МОРТИРА', sprite: '/assets/train/mortar-v2.png',
      damage: 28, rate: 1.75, baseTargets: 2, acquireAt: 0.08,
      color: '#f0c27b', role: 'Медленно · 2 цели', directions: ['front', 'left'],
    },
    coil: {
      name: 'Катушка душ', short: 'КАТУШКА', sprite: '/assets/train/coil-v2.png',
      damage: 13, rate: 0.62, baseTargets: 1, acquireAt: 0.22,
      color: '#a87cff', role: 'Быстро · круговой охват', directions: ['left', 'right'],
    },
    harpoon: {
      name: 'Гарпунная бойня', short: 'ГАРПУН', sprite: '/assets/train/harpoon-v2.png',
      damage: 42, rate: 1.45, baseTargets: 1, acquireAt: 0.38,
      color: '#ff7557', role: 'Тяжёлый удар · ближний бой', directions: ['right', 'rear'],
    },
  } satisfies Record<WagonId, {
    name: string;
    short: string;
    sprite: string;
    damage: number;
    rate: number;
    baseTargets: number;
    acquireAt: number;
    color: string;
    role: string;
    directions: Direction[];
  }>,
  enemies: {
    hound: { name: 'Костегончая', sprite: '/assets/enemies/hound.png', hp: 55, speed: 0.13, damage: 4, attackRate: 1.5, xp: 10 },
    flyer: { name: 'Прахокрыл', sprite: '/assets/enemies/flyer.png', hp: 72, speed: 0.1, damage: 5, attackRate: 1.8, xp: 12 },
    boarder: { name: 'Крюкач', sprite: '/assets/enemies/boarder.png', hp: 98, speed: 0.085, damage: 7, attackRate: 1.4, xp: 16 },
    blockade: { name: 'Костяной заслон', sprite: '/assets/enemies/blockade.png', hp: 260, speed: 0.045, damage: 12, attackRate: 2.5, xp: 28 },
    boss: { name: 'Пустынный оссуарий', sprite: '/assets/enemies/boss.png', hp: 720, speed: 0.055, damage: 10, attackRate: 2, xp: 75 },
  } satisfies Record<EnemyKind, {
    name: string;
    sprite: string;
    hp: number;
    speed: number;
    damage: number;
    attackRate: number;
    xp: number;
  }>,
  combat: {
    waveHealthScale: 0.07,
    outOfArcMultiplier: 0.5,
    sectionFalloff: 0.72,
    soulRangeScale: 0.32,
    echoDamageMultiplier: 0.65,
    aimFarProgress: 0.65,
    aimFarDamageBonus: 0.75,
    pursuitSpeedReductionMax: 0.32,
  },
  progression: {
    initialXpMax: 105,
    xpGrowth: 1.18,
    routeXpPerMeter: 0.017,
    perkChoiceCount: 3,
    perkRows: [
      ['recipeShrapnel', 'affinityMortarBone', 'powerFang'],
      ['recipeEcho', 'affinityCoilSoul', 'boostHarpoon'],
      ['recipeFury', 'affinityHarpoonFang', 'powerSoul'],
      ['recipeAim', 'boostMortar', 'engineTuning'],
      ['powerBone', 'boostCoil', 'cargoArmor'],
      ['powerIchor', 'powerFang', 'powerSoul'],
    ] as PerkId[][],
    perks: {
      recipeShrapnel: { name: 'ОТКРЫТЬ: ШКВАЛ', tag: 'РЕЦЕПТ', icon: '✦', description: 'КОСТЬ + ИХОР → ЕЩЁ +2 ЦЕЛИ' },
      recipeEcho: { name: 'ОТКРЫТЬ: ЭХО', tag: 'РЕЦЕПТ', icon: '◎', description: 'КОСТЬ + ДУША → ПОВТОР ПО ЦЕЛИ' },
      recipeFury: { name: 'ОТКРЫТЬ: ЯРОСТЬ', tag: 'РЕЦЕПТ', icon: 'ϟ', description: 'КЛЫК + ИХОР → ЕЩЁ +50% СКОРОСТИ' },
      recipeAim: { name: 'ОТКРЫТЬ: ПРИЦЕЛ', tag: 'РЕЦЕПТ', icon: '◉', description: 'КЛЫК + ДУША → +75% УРОНА ВДАЛИ' },
      affinityMortarBone: { name: 'МОРТИРА ЛЮБИТ КОСТЬ', tag: 'ЛЮБИМОЕ', icon: '★', description: 'ЭФФЕКТ КОСТИ В МОРТИРЕ ×2' },
      affinityCoilSoul: { name: 'КАТУШКА ЛЮБИТ ДУШУ', tag: 'ЛЮБИМОЕ', icon: '★', description: 'ЭФФЕКТ ДУШИ В КАТУШКЕ ×2' },
      affinityHarpoonFang: { name: 'ГАРПУН ЛЮБИТ КЛЫК', tag: 'ЛЮБИМОЕ', icon: '★', description: 'ЭФФЕКТ КЛЫКА В ГАРПУНЕ ×2' },
      powerBone: { name: 'КОСТЬ СИЛЬНЕЕ', tag: 'ТРОФЕЙ', icon: '✦', description: 'КОСТЬ ДАЁТ ЕЩЁ +1 ЦЕЛЬ' },
      powerFang: { name: 'КЛЫК СИЛЬНЕЕ', tag: 'ТРОФЕЙ', icon: '◆', description: 'КЛЫК ДАЁТ ЕЩЁ +20% УРОНА' },
      powerIchor: { name: 'ИХОР СИЛЬНЕЕ', tag: 'ТРОФЕЙ', icon: 'ϟ', description: 'ИХОР ДАЁТ ЕЩЁ +20% СКОРОСТИ' },
      powerSoul: { name: 'ДУША СИЛЬНЕЕ', tag: 'ТРОФЕЙ', icon: '◎', description: 'ДУША ДАЁТ ЕЩЁ +20% ДАЛЬНОСТИ' },
      boostMortar: { name: 'УСИЛИТЬ МОРТИРУ', tag: 'ВАГОН', icon: '✹', description: 'УРОН МОРТИРЫ +30%' },
      boostCoil: { name: 'УСИЛИТЬ КАТУШКУ', tag: 'ВАГОН', icon: 'ϟ', description: 'УРОН КАТУШКИ +30%' },
      boostHarpoon: { name: 'УСИЛИТЬ ГАРПУН', tag: 'ВАГОН', icon: '⌁', description: 'УРОН ГАРПУНА +30%' },
      cargoArmor: { name: 'УКРЕПИТЬ ГРУЗ', tag: 'ЗАЩИТА', icon: '▰', description: 'ВЕСЬ УРОН ГРУЗУ −20%' },
      engineTuning: { name: 'УСИЛИТЬ ТОПЛИВО', tag: 'ДВИГАТЕЛЬ', icon: '♨', description: 'ТЯГА ЛЮБОГО ТОПЛИВА +20%' },
    } satisfies Record<PerkId, { name: string; tag: string; icon: string; description: string }>,
  },
  recipes: {
    order: ['shrapnel', 'echo', 'fury', 'aim'] as RecipeId[],
    definitions: {
      shrapnel: { name: 'ШКВАЛ', pair: ['bone', 'ichor'], effect: '+2 цели' },
      echo: { name: 'ЭХО', pair: ['bone', 'soul'], effect: 'Повтор по цели' },
      fury: { name: 'ЯРОСТЬ', pair: ['fang', 'ichor'], effect: '+50% скорости атаки' },
      aim: { name: 'ПРИЦЕЛ', pair: ['fang', 'soul'], effect: '+75% урона вдали' },
    } satisfies Record<RecipeId, { name: string; pair: readonly [TrophyId, TrophyId]; effect: string }>,
    perkFor: {
      shrapnel: 'recipeShrapnel',
      echo: 'recipeEcho',
      fury: 'recipeFury',
      aim: 'recipeAim',
    } satisfies Record<RecipeId, PerkId>,
  },
  routeWaves: [
    {
      name: 'Пыльные гончие', start: 520, end: 1120, direction: 'rear', focus: 'rear', trophy: 'bone', spawnEverySec: 4.8,
      groups: [
        { kind: 'hound', count: 3, target: 'rear', trophy: 'bone', carrier: true },
        { kind: 'hound', count: 2, target: 'middle', trophy: 'bone' },
      ],
    },
    {
      name: 'Крылья справа', start: 1300, end: 1920, direction: 'right', focus: 'head', trophy: 'soul', spawnEverySec: 5.1,
      groups: [
        { kind: 'flyer', count: 3, target: 'head', trophy: 'soul', carrier: true },
        { kind: 'hound', count: 2, target: 'middle', trophy: 'fang' },
      ],
    },
    {
      name: 'Крюки слева', start: 2140, end: 2780, direction: 'left', focus: 'rear', trophy: 'ichor', spawnEverySec: 5,
      groups: [
        { kind: 'boarder', count: 2, target: 'rear', trophy: 'ichor', carrier: true },
        { kind: 'hound', count: 3, target: 'middle', trophy: 'fang' },
      ],
    },
    {
      name: 'Фронтальный заслон', start: 3180, end: 3820, direction: 'front', focus: 'locomotive', trophy: 'bone', spawnEverySec: 6.2,
      groups: [
        { kind: 'blockade', count: 1, target: 'locomotive', trophy: 'bone', carrier: true },
        { kind: 'flyer', count: 3, target: 'head', trophy: 'soul' },
      ],
    },
    {
      name: 'Налёт справа', start: 4070, end: 4690, direction: 'right', focus: 'middle', trophy: 'fang', spawnEverySec: 4.8,
      groups: [
        { kind: 'boarder', count: 3, target: 'middle', trophy: 'fang', carrier: true },
        { kind: 'hound', count: 2, target: 'rear', trophy: 'bone' },
      ],
    },
    {
      name: 'Пустынный оссуарий', start: 4920, end: 5790, direction: 'left', focus: 'middle', trophy: 'soul', spawnEverySec: 6.5,
      groups: [
        { kind: 'boss', count: 1, target: 'middle', trophy: 'soul', carrier: true },
        { kind: 'flyer', count: 3, target: 'head', trophy: 'soul' },
        { kind: 'hound', count: 3, target: 'rear', trophy: 'fang' },
      ],
    },
    {
      name: 'Разбитый мост', start: 6040, end: 6630, direction: 'front', focus: 'locomotive', trophy: 'ichor', spawnEverySec: 5.8,
      groups: [
        { kind: 'blockade', count: 1, target: 'locomotive', trophy: 'ichor', carrier: true },
        { kind: 'boarder', count: 2, target: 'head', trophy: 'fang' },
      ],
    },
    {
      name: 'Последняя погоня', start: 6740, end: 7540, direction: 'rear', focus: 'rear', trophy: 'fang', spawnEverySec: 4.2,
      groups: [
        { kind: 'hound', count: 4, target: 'rear', trophy: 'fang', carrier: true },
        { kind: 'boarder', count: 2, target: 'middle', trophy: 'ichor' },
        { kind: 'flyer', count: 3, target: 'head', trophy: 'soul' },
      ],
    },
  ] satisfies RouteWave[],
  assets: {
    background: '/assets/backgrounds/wasteland-track-v2.png',
    locomotive: '/assets/train/locomotive-v2.png',
  },
} as const;

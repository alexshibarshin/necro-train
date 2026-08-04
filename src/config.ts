import type {
  EnemyFaction,
  EnemyKind,
  SoulId,
  StageVariantId,
  SupplyEvent,
  WagonId,
} from './game/types';

export const GAME_CONFIG = {
  meta: {
    title: 'NECRO TRAIN',
    chapter: 'МЁРТВЫЕ ПУСТОШИ',
    routeName: 'Путь к Бастионам Рассвета',
    targetTimeSec: 210,
    cargoStarThreshold: 70,
  },
  runtime: {
    tickMs: 1000 / 30,
    maxStepSec: 0.12,
    placementTimeScale: 0.2,
    debugSpeedMin: 0.25,
    debugSpeedMax: 12,
  },
  assets: {
    locomotive: '/assets/train/locomotive-v2.png',
  },
  train: {
    baseSpeed: 42,
    initialSpeed: 42,
    minSpeed: 36,
    maxSpeed: 90,
    acceleration: 5.4,
    drag: 4.2,
    speedByFurnaceStage: [42, 52, 63, 78] as readonly number[],
    maxFurnaceStage: 3,
    greenZone: [58, 68] as [number, number],
    redZone: 72,
    overspeedCargoDamagePerSec: 0.6,
    maxCargo: 100,
    pistol: {
      damage: 6,
      rate: 1.15,
      projectileDuration: 0.2,
    },
  },
  furnace: {
    fuelPerSoul: 15,
    baseBurnPerSec: 1,
    burnMultipliers: [1, 1.75, 3, 5, 8] as readonly number[],
    wagonDamagePerExtraStage: 0.75,
  },
  storage: {
    size: 5,
    overflowWarningSec: 5,
    initial: ['common', 'common', null, null, null] as (SoulId | null)[],
  },
  souls: {
    order: ['common', 'swift', 'wrath'] as SoulId[],
    dropWeights: { common: 0.7, swift: 0.2, wrath: 0.1 } satisfies Record<SoulId, number>,
    dropIntervalSec: [5, 7] as [number, number],
    leakDropChance: 0.46,
    definitions: {
      common: {
        name: 'Обычная душа',
        short: 'ОБЫЧНАЯ',
        symbol: '◇',
        color: '#f4efe2',
        sprite: '/assets/souls/common.png',
        effect: 'Только топливо',
        description: '15 секунд топлива на первой стадии.',
      },
      swift: {
        name: 'Быстрая душа',
        short: 'БЫСТРАЯ',
        symbol: 'ϟ',
        color: '#6cf0a1',
        sprite: '/assets/souls/swift.png',
        effect: 'Доворот ×5 · темп +50%',
        description: 'Резко ускоряет медленное орудие.',
      },
      wrath: {
        name: 'Злая душа',
        short: 'ЗЛАЯ',
        symbol: '×2',
        color: '#ff6758',
        sprite: '/assets/souls/wrath.png',
        effect: 'Двойной выстрел',
        description: 'Дублирует каждый снаряд или разряд.',
      },
    } satisfies Record<SoulId, {
      name: string;
      short: string;
      symbol: string;
      color: string;
      sprite: string;
      effect: string;
      description: string;
    }>,
  },
  wagons: {
    mortar: {
      name: 'Костяная мортира',
      short: 'МОРТИРА',
      sprite: '/assets/train/mortar-v2.png',
      damage: 32,
      rate: 2.15,
      color: '#efbd72',
      role: 'КОНТРИТ ТОЛПУ МОНСТРОВ',
      summary: 'Медленный навесной снаряд взрывается по площади.',
      pattern: 'ФИЗИЧЕСКИЙ · ВЗРЫВ ПО ПЛОЩАДИ',
      turnSpeed: 30,
      returnSpeedMultiplier: 2.2,
      defaultAimAngle: 180,
      arcDegrees: 52,
      range: 68,
      attackType: 'mortar',
      damageType: 'physical',
      splashRadius: 17,
      chainTargets: 0,
    },
    coil: {
      name: 'Катушка преисподней',
      short: 'КАТУШКА',
      sprite: '/assets/train/coil-v2.png',
      damage: 17,
      rate: 0.82,
      color: '#b895ff',
      role: 'КОНТРИТ ЭЛЕМЕНТАЛЕЙ',
      summary: 'Мгновенный магический разряд перескакивает между целями.',
      pattern: 'ЭЛЕМЕНТАЛЬНЫЙ · ЦЕПНАЯ МОЛНИЯ',
      turnSpeed: 72,
      returnSpeedMultiplier: 1.8,
      defaultAimAngle: 0,
      arcDegrees: 38,
      range: 66,
      attackType: 'coil',
      damageType: 'elemental',
      splashRadius: 0,
      chainTargets: 3,
    },
    harpoon: {
      name: 'Гарпунная бойня',
      short: 'ГАРПУН',
      sprite: '/assets/train/harpoon-v2.png',
      damage: 54,
      rate: 1.72,
      color: '#ff7557',
      role: 'ПРОБИВАЕТ БРОНЮ ПИРАТОВ',
      summary: 'Тяжёлый бронебойный гарпун бьёт одну цель.',
      pattern: 'ФИЗИЧЕСКИЙ · БРОНЕБОЙНЫЙ',
      turnSpeed: 45,
      returnSpeedMultiplier: 2,
      defaultAimAngle: 90,
      arcDegrees: 24,
      range: 70,
      attackType: 'harpoon',
      damageType: 'physical',
      splashRadius: 0,
      chainTargets: 0,
    },
  } satisfies Record<WagonId, {
    name: string;
    short: string;
    sprite: string;
    damage: number;
    rate: number;
    color: string;
    role: string;
    summary: string;
    pattern: string;
    turnSpeed: number;
    returnSpeedMultiplier: number;
    defaultAimAngle: number;
    arcDegrees: number;
    range: number;
    attackType: 'mortar' | 'coil' | 'harpoon';
    damageType: 'physical' | 'elemental';
    splashRadius: number;
    chainTargets: number;
  }>,
  factions: {
    monsters: {
      name: 'МЯСНЫЕ МОНСТРЫ',
      short: 'МОНСТРЫ',
      color: '#db705d',
      symbol: '☣',
      counter: 'mortar',
      hint: 'ТОЛПА · НУЖЕН ВЗРЫВ',
    },
    pirates: {
      name: 'БРОНИРОВАННЫЕ ПИРАТЫ',
      short: 'ПИРАТЫ',
      color: '#e4a35c',
      symbol: '⬢',
      counter: 'harpoon',
      hint: 'БРОНЯ · НУЖЕН ГАРПУН',
    },
    elementals: {
      name: 'ЭЛЕМЕНТАЛИ',
      short: 'ЭЛЕМЕНТАЛИ',
      color: '#9c82ff',
      symbol: '✦',
      counter: 'coil',
      hint: 'МАГИЯ · НУЖНА КАТУШКА',
    },
  } satisfies Record<EnemyFaction, {
    name: string;
    short: string;
    color: string;
    symbol: string;
    counter: WagonId;
    hint: string;
  }>,
  enemies: {
    hound: {
      name: 'Мясная гончая', faction: 'monsters', sprite: '/assets/enemies/hound.png', hp: 48,
      worldSpeed: 51, lateralSpeed: 0.23, damage: 3, attackWindup: 0.72, size: 'small',
    },
    boarder: {
      name: 'Пират-крюкач', faction: 'pirates', sprite: '/assets/enemies/boarder.png', hp: 105,
      worldSpeed: 49, lateralSpeed: 0.18, damage: 6, attackWindup: 0.9, size: 'medium',
    },
    blockade: {
      name: 'Пиратский броневик', faction: 'pirates', sprite: '/assets/enemies/blockade.png', hp: 210,
      worldSpeed: 45, lateralSpeed: 0.14, damage: 10, attackWindup: 1.15, size: 'large',
    },
    flyer: {
      name: 'Искровой элементаль', faction: 'elementals', sprite: '/assets/enemies/flyer.png', hp: 68,
      worldSpeed: 54, lateralSpeed: 0.2, damage: 5, attackWindup: 0.82, size: 'medium',
    },
    boss: {
      name: 'Пожиратель состава', faction: 'elementals', sprite: '/assets/enemies/boss.png', hp: 520,
      worldSpeed: 62, lateralSpeed: 0.15, damage: 8, attackWindup: 1.45, size: 'large',
    },
  } satisfies Record<EnemyKind, {
    name: string;
    faction: EnemyFaction;
    sprite: string;
    hp: number;
    worldSpeed: number;
    lateralSpeed: number;
    damage: number;
    attackWindup: number;
    size: 'small' | 'medium' | 'large';
  }>,
  combat: {
    resistantDamageMultiplier: 0.5,
    greenZoneDamageMultiplier: 1.5,
    waveHealthScale: 0.045,
    contactLateral: 0.055,
    contactLongitudinal: 28,
    retreatSpeedMultiplier: 0.25,
    retreatDespawnBehind: -230,
  },
  route: {
    totalDistance: 11200,
    segmentRanges: [
      [700, 1350], [2250, 2900], [3800, 4500],
      [5400, 6100], [7000, 7700], [8600, 9200],
      [9400, 11200],
    ] as [number, number][],
    bossReward: {
      name: 'ПЕЧАТЬ ОХОТНИКА',
      amount: 1,
    },
    supplies: [
      { distance: 430, soul: 'common' },
      { distance: 1640, soul: 'common' },
      { distance: 2940, soul: 'swift' },
      { distance: 4210, soul: 'common' },
      { distance: 5600, soul: 'common' },
      { distance: 6940, soul: 'common' },
      { distance: 8300, soul: 'swift' },
      { distance: 9540, soul: 'common' },
      { distance: 11020, soul: 'wrath' },
    ] satisfies SupplyEvent[],
  },
  stageVariants: {
    monsterlands: {
      name: 'ЖИВАЯ ПУСТОШЬ',
      description: 'Маршрут кишит мясными стаями. Мортира часто будет самым экономным ответом.',
      intel: 'ЧАЩЕ АТАКУЮТ: МОНСТРЫ',
      factions: ['monsters', 'monsters', 'pirates', 'monsters', 'elementals', 'monsters', 'pirates', 'monsters'],
    },
    ironRoad: {
      name: 'ЖЕЛЕЗНЫЙ ТРАКТ',
      description: 'Броневики адских пиратов контролируют большую часть опасных зон.',
      intel: 'ЧАЩЕ АТАКУЮТ: ПИРАТЫ',
      factions: ['pirates', 'monsters', 'pirates', 'elementals', 'pirates', 'monsters', 'pirates', 'pirates'],
    },
    spiritStorm: {
      name: 'БУРЯ ДУХОВ',
      description: 'Элементали держатся небольшими группами и почти не боятся физических снарядов.',
      intel: 'ЧАЩЕ АТАКУЮТ: ЭЛЕМЕНТАЛИ',
      factions: ['elementals', 'monsters', 'elementals', 'pirates', 'elementals', 'monsters', 'elementals', 'elementals'],
    },
  } satisfies Record<StageVariantId, {
    name: string;
    description: string;
    intel: string;
    factions: EnemyFaction[];
  }>,
} as const;

import type {
  Direction,
  EnemyKind,
  PerkId,
  RecipeId,
  RouteWave,
  StageVariantId,
  SupplyEvent,
  TrophyId,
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
  rules: {
    affinitiesStartUnlocked: true,
  },
  runtime: {
    // Render/simulation cadence is aligned to the display by requestAnimationFrame.
    // 30 Hz is the mobile floor; CSS motion remains display-rate smooth.
    tickMs: 1000 / 30,
    maxStepSec: 0.12,
    placementTimeScale: 0.2,
    debugSpeedMin: 0.25,
    debugSpeedMax: 12,
  },
  autoCombat: {
    decisionIntervalSec: 3,
    threatLookaheadSec: 7,
    refreshBelowSec: 7,
    minimumPlacementScore: 42,
  },
  route: {
    totalDistance: 11200,
    retreatRate: 0.28,
    supplies: [
      { distance: 480, trophy: 'eye' },
      { distance: 1420, trophy: 'fang' },
      { distance: 2480, trophy: 'claw' },
      { distance: 3610, trophy: 'bone' },
      { distance: 4760, trophy: 'heart' },
      { distance: 5940, trophy: 'carapace' },
      { distance: 7120, trophy: 'eye' },
      { distance: 8320, trophy: 'claw' },
      { distance: 9550, trophy: 'heart' },
      { distance: 10480, trophy: 'carapace' },
    ] satisfies SupplyEvent[],
  },
  stageVariants: {
    flanks: {
      name: 'ФЛАНГОВЫЙ ШТОРМ',
      description: 'Много мелких целей с обоих бортов. Катушка быстро поворачивается и бьёт сразу несколько врагов.',
      intel: 'БОКА · МНОГО МЕЛКИХ ЦЕЛЕЙ',
      directions: ['left', 'right', 'left', 'right', 'left', 'right', 'left', 'right'],
      spawnMultiplier: 0.86,
      healthMultiplier: 1.12,
      lengthMultiplier: 0.95,
    },
    pursuit: {
      name: 'ХВОСТОВАЯ ОХОТА',
      description: 'Большинство атак идёт с хвоста. Последний вагон получает лучший угол и меньше теряет урона.',
      intel: 'ХВОСТ · БЫСТРЫЕ ПРОРЫВЫ',
      directions: ['rear', 'rear', 'left', 'rear', 'right', 'rear', 'left', 'rear'],
      spawnMultiplier: 0.94,
      healthMultiplier: 1.09,
      lengthMultiplier: 1.06,
    },
    heavy: {
      name: 'ТЯЖЁЛЫЙ КАРАВАН',
      description: 'Во многих волнах есть броня. Гарпун наносит бронированным врагам на 70% больше урона.',
      intel: 'БРОНЯ · ДОЛГИЕ УГРОЗЫ',
      directions: ['right', 'rear', 'left', 'right', 'rear', 'left', 'right', 'rear'],
      spawnMultiplier: 1.12,
      healthMultiplier: 1.18,
      lengthMultiplier: 1.14,
    },
  } satisfies Record<StageVariantId, {
    name: string;
    description: string;
    intel: string;
    directions: Direction[];
    spawnMultiplier: number;
    healthMultiplier: number;
    lengthMultiplier: number;
  }>,
  train: {
    baseSpeed: 42,
    initialSpeed: 42,
    minSpeed: 36,
    maxSpeed: 82,
    acceleration: 3.4,
    drag: 2.5,
    greenZone: [58, 68] as [number, number],
    redZone: 72,
    overspeedCargoDamagePerSec: 1.15,
    maxCargo: 100,
    armorReduction: 0.2,
  },
  trophies: {
    slotDurationSec: 30,
    storageSize: 5,
    overflowWarningSec: 5,
    initialStorage: ['bone', 'claw', null, null, null] as (TrophyId | null)[],
    order: ['bone', 'fang', 'claw', 'eye', 'heart', 'carapace'] as TrophyId[],
    definitions: {
      bone: {
        name: 'Кость',
        short: 'КОСТЬ',
        symbol: '✦',
        color: '#f3d59b',
        sprite: '/assets/trophies/bone.png',
        effect: '+1 цель',
        origin: 'Останок поверженного врага.',
        fuel: { thrust: 10, duration: 25 },
      },
      fang: {
        name: 'Клык',
        short: 'КЛЫК',
        symbol: '◆',
        color: '#ff9d45',
        sprite: '/assets/trophies/fang.png',
        effect: '+30% урона',
        origin: 'Останок поверженного врага.',
        fuel: { thrust: 20, duration: 13 },
      },
      claw: {
        name: 'Коготь',
        short: 'КОГОТЬ',
        symbol: 'ϟ',
        color: '#ff6b39',
        sprite: '/assets/trophies/claw.png',
        effect: '+30% скорости атаки',
        origin: 'Останок поверженного врага.',
        fuel: { thrust: 15, duration: 16 },
      },
      eye: {
        name: 'Кристальный глаз',
        short: 'ГЛАЗ',
        symbol: '◎',
        color: '#55e6ff',
        sprite: '/assets/trophies/eye.png',
        effect: 'Цель получает +20% урона 3 с',
        origin: 'Останок поверженного врага.',
        fuel: { thrust: 12, duration: 20 },
      },
      heart: {
        name: 'Мёртвое сердце',
        short: 'СЕРДЦЕ',
        symbol: '♥',
        color: '#d94b62',
        sprite: '/assets/trophies/heart.png',
        effect: '+45% урона раненым',
        origin: 'Останок поверженного врага.',
        fuel: { thrust: 14, duration: 22 },
      },
      carapace: {
        name: 'Обломок панциря',
        short: 'ПАНЦИРЬ',
        symbol: '⬢',
        color: '#8fc6a2',
        sprite: '/assets/trophies/carapace.png',
        effect: '+60% урона по броне',
        origin: 'Останок поверженного врага.',
        fuel: { thrust: 18, duration: 15 },
      },
    } satisfies Record<TrophyId, {
      name: string;
      short: string;
      symbol: string;
      color: string;
      sprite: string;
      effect: string;
      origin: string;
      fuel: { thrust: number; duration: number };
    }>,
  },
  wagons: {
    mortar: {
      name: 'Костяная мортира',
      short: 'МОРТИРА',
      sprite: '/assets/train/mortar-v2.png',
      damage: 34,
      rate: 2.1,
      baseTargets: 1,
      color: '#f0c27b',
      role: 'НАВЕСНОЙ ВЗРЫВ',
      summary: 'Снаряд летит с задержкой и взрывает плотную группу.',
      pattern: 'ПО ТОЛПЕ · ВЗРЫВ',
      turnSpeed: 33,
      returnSpeedMultiplier: 2.2,
      defaultAimAngle: 180,
      arcDegrees: 48,
      range: 60,
      attackType: 'mortar',
      splashRadius: 17,
      chainTargets: 0,
      armorBonus: 0,
      knockback: 0,
      favorite: 'bone',
    },
    coil: {
      name: 'Катушка душ',
      short: 'КАТУШКА',
      sprite: '/assets/train/coil-v2.png',
      damage: 14,
      rate: 0.72,
      baseTargets: 2,
      color: '#a87cff',
      role: 'ЦЕПНАЯ МОЛНИЯ',
      summary: 'Мгновенный разряд перескакивает между несколькими целями.',
      pattern: 'НЕСКОЛЬКО ЦЕЛЕЙ · МОЛНИЯ',
      turnSpeed: 75,
      returnSpeedMultiplier: 1.8,
      defaultAimAngle: 0,
      arcDegrees: 32,
      range: 60,
      attackType: 'coil',
      splashRadius: 0,
      chainTargets: 2,
      armorBonus: 0,
      knockback: 0,
      favorite: 'eye',
    },
    harpoon: {
      name: 'Гарпунная бойня',
      short: 'ГАРПУН',
      sprite: '/assets/train/harpoon-v2.png',
      damage: 48,
      rate: 1.65,
      baseTargets: 1,
      color: '#ff7557',
      role: 'ТЯЖЁЛЫЙ ГАРПУН',
      summary: 'Пробивает одну бронированную цель и отбрасывает её от состава.',
      pattern: 'ПРОТИВ БРОНИ · ОТБРАСЫВАНИЕ',
      turnSpeed: 47,
      returnSpeedMultiplier: 2,
      defaultAimAngle: 90,
      arcDegrees: 18,
      range: 60,
      attackType: 'harpoon',
      splashRadius: 0,
      chainTargets: 0,
      armorBonus: 0.7,
      knockback: 0.13,
      favorite: 'fang',
    },
  } satisfies Record<WagonId, {
    name: string;
    short: string;
    sprite: string;
    damage: number;
    rate: number;
    baseTargets: number;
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
    splashRadius: number;
    chainTargets: number;
    armorBonus: number;
    knockback: number;
    favorite: TrophyId;
  }>,
  enemies: {
    hound: { name: 'Костегончая', sprite: '/assets/enemies/hound.png', hp: 72, speed: 0.19, damage: 5, attackRate: 1.35, attackAt: 1, attackType: 'melee', attackWindup: 0.24, projectileDuration: 0, armored: false, xp: 0.15 },
    flyer: { name: 'Прахокрыл', sprite: '/assets/enemies/flyer.png', hp: 86, speed: 0.155, damage: 6, attackRate: 1.55, attackAt: 0.72, attackType: 'spit', attackWindup: 0.38, projectileDuration: 0.5, armored: false, xp: 0.2 },
    boarder: { name: 'Крюкач', sprite: '/assets/enemies/boarder.png', hp: 126, speed: 0.13, damage: 8, attackRate: 1.25, attackAt: 1, attackType: 'melee', attackWindup: 0.3, projectileDuration: 0, armored: false, xp: 0.3 },
    blockade: { name: 'Костяной заслон', sprite: '/assets/enemies/blockade.png', hp: 330, speed: 0.083, damage: 13, attackRate: 2.2, attackAt: 1, attackType: 'melee', attackWindup: 0.42, projectileDuration: 0, armored: true, xp: 0.7 },
    boss: { name: 'Пустынный оссуарий', sprite: '/assets/enemies/boss.png', hp: 900, speed: 0.08, damage: 11, attackRate: 1.8, attackAt: 0.66, attackType: 'soulBolt', attackWindup: 0.52, projectileDuration: 0.68, armored: true, xp: 1.2 },
  } satisfies Record<EnemyKind, {
    name: string;
    sprite: string;
    hp: number;
    speed: number;
    damage: number;
    attackRate: number;
    attackAt: number;
    attackType: 'melee' | 'spit' | 'soulBolt';
    attackWindup: number;
    projectileDuration: number;
    armored: boolean;
    xp: number;
  }>,
  combat: {
    emptyWagonDamageMultiplier: 1,
    extraTargetDamageMultiplier: 0.4,
    poweredExtraTargetDamageMultiplier: 0.65,
    trophyPowerMultiplier: 1.5,
    eyeExposureDurationSec: 3,
    wagonPerkDamageBonus: 0.25,
    recipeShrapnelExtraTargets: 2,
    recipeFuryAttackSpeedBonus: 0.9,
    recipeExecutionDamageBonus: 1.35,
    recipeBreachDamageBonus: 1.5,
    waveHealthScale: 0.095,
    sectionFalloff: 0.82,
    echoDamageMultiplier: 1,
    aimFarProgress: 0.65,
    aimFarDamageBonus: 1.25,
    pursuitSpeedReductionMax: 0.32,
  },
  progression: {
    initialXpMax: 23,
    xpGrowth: 1.04,
    passiveXpPerSec: 1,
    perkChoiceCount: 3,
    perks: {
      recipeShrapnel: { name: 'ОТКРЫТЬ: ШКВАЛ', tag: 'РЕЦЕПТ', icon: '✦', description: 'КОСТЬ + КОГОТЬ → ЕЩЁ +2 ЦЕЛИ' },
      recipeEcho: { name: 'ОТКРЫТЬ: ЭХО', tag: 'РЕЦЕПТ', icon: '◎', description: 'КОСТЬ + ГЛАЗ → ВСЯ АТАКА ПОВТОРЯЕТСЯ' },
      recipeFury: { name: 'ОТКРЫТЬ: ЯРОСТЬ', tag: 'РЕЦЕПТ', icon: 'ϟ', description: 'КЛЫК + КОГОТЬ → ЕЩЁ +90% СКОРОСТИ' },
      recipeAim: { name: 'ОТКРЫТЬ: ПРИЦЕЛ', tag: 'РЕЦЕПТ', icon: '◉', description: 'КЛЫК + ГЛАЗ → +125% УРОНА ВДАЛИ' },
      recipeExecution: { name: 'ОТКРЫТЬ: КАЗНЬ', tag: 'РЕЦЕПТ', icon: '♥', description: 'КЛЫК + СЕРДЦЕ → +135% УРОНА РАНЕНЫМ' },
      recipeBreach: { name: 'ОТКРЫТЬ: ПРОЛОМ', tag: 'РЕЦЕПТ', icon: '⬢', description: 'КОГОТЬ + ПАНЦИРЬ → +150% УРОНА ПО БРОНЕ' },
      affinityMortarBone: { name: 'ЛЮБИМАЯ КОСТЬ', tag: 'СПЕЦИАЛИЗАЦИЯ', icon: '★', description: 'КОСТЬ В МОРТИРЕ: +2 ЦЕЛИ ВМЕСТО +1' },
      affinityCoilEye: { name: 'ВСЕВИДЯЩАЯ КАТУШКА', tag: 'СПЕЦИАЛИЗАЦИЯ', icon: '★', description: 'ГЛАЗ В КАТУШКЕ: УЯЗВИМОСТЬ +40% ВМЕСТО +20%' },
      affinityHarpoonFang: { name: 'ЛЮБИМЫЙ КЛЫК', tag: 'СПЕЦИАЛИЗАЦИЯ', icon: '★', description: 'КЛЫК В ГАРПУНЕ: +60% УРОНА ВМЕСТО +30%' },
      powerBone: { name: 'КРЕПКАЯ КОСТЬ', tag: 'ОСТАНОК', icon: '✦', description: 'ДОП. ЦЕЛИ КОСТИ: 65% УРОНА ВМЕСТО 40%' },
      powerFang: { name: 'ОСТРЫЙ КЛЫК', tag: 'ОСТАНОК', icon: '◆', description: 'КЛЫК: +45% УРОНА ВМЕСТО +30%' },
      powerClaw: { name: 'СУДОРОЖНЫЙ КОГОТЬ', tag: 'ОСТАНОК', icon: 'ϟ', description: 'КОГОТЬ: +45% СКОРОСТИ ВМЕСТО +30%' },
      powerEye: { name: 'ЗОРКИЙ ГЛАЗ', tag: 'ОСТАНОК', icon: '◎', description: 'ГЛАЗ: УЯЗВИМОСТЬ +30% ВМЕСТО +20%' },
      powerHeart: { name: 'ГОЛОДНОЕ СЕРДЦЕ', tag: 'ОСТАНОК', icon: '♥', description: 'СЕРДЦЕ: +68% УРОНА РАНЕНЫМ ВМЕСТО +45%' },
      powerCarapace: { name: 'ЗУБЧАТЫЙ ПАНЦИРЬ', tag: 'ОСТАНОК', icon: '⬢', description: 'ПАНЦИРЬ: +90% УРОНА ПО БРОНЕ ВМЕСТО +60%' },
      boostMortar: { name: 'ТЯЖЁЛАЯ МОРТИРА', tag: 'ВАГОН', icon: '✹', description: 'УРОН МОРТИРЫ +25%' },
      boostCoil: { name: 'ЗЛАЯ КАТУШКА', tag: 'ВАГОН', icon: 'ϟ', description: 'УРОН КАТУШКИ +25%' },
      boostHarpoon: { name: 'КРЮК ПАЛАЧА', tag: 'ВАГОН', icon: '⌁', description: 'УРОН ГАРПУНА +25%' },
      cargoArmor: { name: 'УКРЕПИТЬ ГРУЗ', tag: 'ЗАЩИТА', icon: '▰', description: 'ВЕСЬ УРОН ГРУЗУ −20%' },
      engineTuning: { name: 'УСИЛИТЬ ТОПКУ', tag: 'ДВИГАТЕЛЬ', icon: '♨', description: 'ТЯГА ЛЮБОГО ТОПЛИВА +20%' },
    } satisfies Record<PerkId, { name: string; tag: string; icon: string; description: string }>,
  },
  recipes: {
    order: ['shrapnel', 'echo', 'fury', 'aim', 'execution', 'breach'] as RecipeId[],
    definitions: {
      shrapnel: { name: 'ШКВАЛ', pair: ['bone', 'claw'], effect: '+2 дополнительные цели' },
      echo: { name: 'ЭХО', pair: ['bone', 'eye'], effect: 'Вся атака повторяется с полным уроном' },
      fury: { name: 'ЯРОСТЬ', pair: ['fang', 'claw'], effect: '+90% скорости атаки' },
      aim: { name: 'ПРИЦЕЛ', pair: ['fang', 'eye'], effect: '+125% урона по далёким целям' },
      execution: { name: 'КАЗНЬ', pair: ['fang', 'heart'], effect: '+135% урона целям ниже 50% здоровья' },
      breach: { name: 'ПРОЛОМ', pair: ['claw', 'carapace'], effect: '+150% урона по бронированным целям' },
    } satisfies Record<RecipeId, { name: string; pair: readonly [TrophyId, TrophyId]; effect: string }>,
    perkFor: {
      shrapnel: 'recipeShrapnel',
      echo: 'recipeEcho',
      fury: 'recipeFury',
      aim: 'recipeAim',
      execution: 'recipeExecution',
      breach: 'recipeBreach',
    } satisfies Record<RecipeId, PerkId>,
  },
  routeWaves: [
    {
      name: 'Пыльные гончие', start: 620, end: 1320, direction: 'rear', focus: 'rear', spawnEverySec: 4.2,
      groups: [
        { kind: 'hound', count: 3, target: 'rear', carrier: true },
        { kind: 'hound', count: 2, target: 'middle' },
      ],
    },
    {
      name: 'Крылатая стая', start: 1560, end: 2440, direction: 'right', focus: 'head', spawnEverySec: 4.5,
      groups: [
        { kind: 'flyer', count: 4, target: 'head', carrier: true },
        { kind: 'hound', count: 3, target: 'middle' },
      ],
    },
    {
      name: 'Крюки на борту', start: 2700, end: 3320, direction: 'left', focus: 'rear', spawnEverySec: 4,
      groups: [
        { kind: 'boarder', count: 2, target: 'rear', carrier: true },
        { kind: 'hound', count: 3, target: 'middle' },
      ],
    },
    {
      name: 'Долгая погоня', start: 3570, end: 4860, direction: 'rear', focus: 'rear', spawnEverySec: 4.7,
      groups: [
        { kind: 'blockade', count: 1, target: 'rear', carrier: true },
        { kind: 'hound', count: 4, target: 'middle' },
      ],
    },
    {
      name: 'Быстрый налёт', start: 5060, end: 5620, direction: 'right', focus: 'middle', spawnEverySec: 3.6,
      groups: [
        { kind: 'boarder', count: 3, target: 'middle', carrier: true },
        { kind: 'flyer', count: 3, target: 'head' },
      ],
    },
    {
      name: 'Пустынный оссуарий', start: 5960, end: 7540, direction: 'left', focus: 'middle', spawnEverySec: 5.4,
      groups: [
        { kind: 'boss', count: 1, target: 'middle', carrier: true },
        { kind: 'flyer', count: 4, target: 'head' },
        { kind: 'hound', count: 4, target: 'rear' },
      ],
    },
    {
      name: 'Зубы пустоши', start: 7880, end: 8760, direction: 'rear', focus: 'rear', spawnEverySec: 4.3,
      groups: [
        { kind: 'blockade', count: 1, target: 'rear', carrier: true },
        { kind: 'boarder', count: 3, target: 'middle' },
      ],
    },
    {
      name: 'Последняя охота', start: 9100, end: 10920, direction: 'right', focus: 'head', spawnEverySec: 3.9,
      groups: [
        { kind: 'hound', count: 5, target: 'rear', carrier: true },
        { kind: 'boarder', count: 3, target: 'middle' },
        { kind: 'flyer', count: 4, target: 'head' },
      ],
    },
  ] satisfies RouteWave[],
  assets: {
    background: '/assets/backgrounds/wasteland-track-v2.png',
    locomotive: '/assets/train/locomotive-v2.png',
  },
} as const;

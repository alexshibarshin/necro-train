import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { GAME_CONFIG } from './config';
import {
  createInitialGame,
  currentThreat,
  directionLabel,
  directionSymbol,
  enemyPosition,
  engineTargetSpeed,
  engagedThreat,
  furnaceBurnMultiplier,
  placeSelected,
  previewPlacement,
  projectilePosition,
  relevantThreat,
  reorderWagon,
  sectionPosition,
  selectSoul,
  speedZone,
  startGame,
  stepGame,
  togglePause,
  waveEnemyCounts,
  wagonReadout,
} from './game/engine';
import type {
  CombatFx,
  EnemyState,
  GameState,
  ProjectileState,
  SectionId,
  SoulId,
  WagonId,
  WagonState,
} from './game/types';

declare global {
  interface Window {
    __NECRO_TRAIN__?: {
      getState: () => GameState;
      restart: () => void;
      setSpeed: (value: number) => void;
      jumpTo: (distance: number) => void;
    };
  }
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const lerp = (from: number, to: number, t: number) => from + (to - from) * t;
const pct = (value: number, max: number) => `${clamp(value / max * 100, 0, 100)}%`;
const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;

function createAppGame() {
  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  const params = new URLSearchParams(window.location.search);
  if (isLocal && params.get('scenario') === 'finale') {
    const game = createInitialGame(7, ['mortar', 'coil', 'harpoon'], 'ironRoad');
    const finale = game.routeWaves.at(-1)!;
    game.distance = finale.start - 200;
    game.claimedSupplies = game.supplies
      .map((supply, index) => supply.distance < game.distance ? index : -1)
      .filter((index) => index >= 0);
    game.activatedSpawns = game.routeWaves.flatMap((wave) => wave.spawns
      .filter((spawn) => spawn.distance < game.distance)
      .map((spawn) => `${wave.id}:${spawn.id}`));
    game.storage = ['common', 'common', 'common', 'swift', 'wrath'];
    game.soulsCollected = 5;
    if (params.get('loadout') === 'escape') {
      game.locomotive.furnace = { fuel: 75, fuelCapacity: 75, stage: 3, effects: [], flash: 0 };
      game.storage = [null, null, null, null, null];
    } else if (params.get('loadout') === 'boss') {
      game.locomotive.furnace = { fuel: 30, fuelCapacity: 30, stage: 2, effects: [], flash: 0 };
      const harpoon = game.wagons.find((wagon) => wagon.id === 'harpoon')!;
      harpoon.furnace = { fuel: 45, fuelCapacity: 45, stage: 3, effects: ['swift', 'wrath'], flash: 0 };
      game.storage = [null, null, null, null, null];
    }
    return game;
  }
  return createInitialGame();
}

function SoulArt({ id }: { id: SoulId }) {
  const soul = GAME_CONFIG.souls.definitions[id];
  return <img className={`trophy-art soul-art soul-art--${id}`} src={soul.sprite} alt={soul.name} draggable={false} />;
}

function CargoBar({ game }: { game: GameState }) {
  const hit = game.locomotive.hit > 0 || game.wagons.some((wagon) => wagon.hit > 0);
  return (
    <div className={`cargo-bar ${game.cargo < 35 ? 'cargo-bar--danger' : ''} ${hit ? 'cargo-bar--hit' : ''}`}>
      <span>▰</span>
      <div><small>ГРУЗ</small><i><em style={{ width: pct(game.cargo, game.maxCargo) }} /></i></div>
      <b>{Math.ceil(game.cargo)}%</b>
    </div>
  );
}

const SPEED_ARC_START = 200;
const SPEED_ARC_END = 340;

function speedArcPath(from: number, to: number) {
  const centerX = 58;
  const centerY = 57;
  const radius = 43;
  const point = (angle: number) => ({
    x: centerX + Math.cos(angle * Math.PI / 180) * radius,
    y: centerY + Math.sin(angle * Math.PI / 180) * radius,
  });
  const start = point(from);
  const end = point(to);
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 0 1 ${end.x} ${end.y}`;
}

function SpeedDial({ game }: { game: GameState }) {
  const min = GAME_CONFIG.train.minSpeed;
  const max = GAME_CONFIG.train.maxSpeed;
  const angleFor = (speed: number) => SPEED_ARC_START + clamp((speed - min) / (max - min), 0, 1) * (SPEED_ARC_END - SPEED_ARC_START);
  const needleAngle = angleFor(game.speed) * Math.PI / 180;
  const needleX = 58 + Math.cos(needleAngle) * 38;
  const needleY = 57 + Math.sin(needleAngle) * 38;
  const zone = speedZone(game.speed);
  const hint = zone === 'green'
    ? 'УРОН +50%'
    : zone === 'red'
      ? `ГРУЗ −${GAME_CONFIG.train.overspeedCargoDamagePerSec}%/С`
      : '';
  return (
    <div className={`speed-dial speed-dial--${zone}`} aria-label={`Скорость ${Math.round(game.speed)}`}>
      <svg viewBox="0 0 116 66" aria-hidden="true">
        <path className="speed-arc speed-arc--low" d={speedArcPath(SPEED_ARC_START, angleFor(GAME_CONFIG.train.greenZone[0]))} />
        <path className="speed-arc speed-arc--green" d={speedArcPath(angleFor(GAME_CONFIG.train.greenZone[0]), angleFor(GAME_CONFIG.train.greenZone[1]))} />
        <path className="speed-arc speed-arc--fast" d={speedArcPath(angleFor(GAME_CONFIG.train.greenZone[1]), angleFor(GAME_CONFIG.train.redZone))} />
        <path className="speed-arc speed-arc--red" d={speedArcPath(angleFor(GAME_CONFIG.train.redZone), SPEED_ARC_END)} />
        <line className="speed-needle" x1="58" y1="57" x2={needleX} y2={needleY} />
        <circle className="speed-pin" cx="58" cy="57" r="4" />
      </svg>
      <b>{Math.round(game.speed)}</b>
      <small>КМ/Ч</small>
      <em>{hint}</em>
    </div>
  );
}

function ArrivalForecast({ game }: { game: GameState }) {
  const projected = game.elapsed + Math.max(0, game.totalDistance - game.distance) / Math.max(1, game.speed);
  const onTime = projected <= GAME_CONFIG.meta.targetTimeSec;
  return (
    <div className={`arrival-forecast ${onTime ? 'arrival-forecast--ok' : 'arrival-forecast--late'}`}>
      <i>{onTime ? '★' : '!'}</i>
      <span><small>ФИНИШ</small><b>{formatTime(projected)}</b></span>
    </div>
  );
}

function ThreatChip({ game }: { game: GameState }) {
  const wave = relevantThreat(game);
  if (!wave) return <div className="level-chip"><small>ФИНИШ</small><b>⚑</b></div>;
  const faction = GAME_CONFIG.factions[wave.faction];
  const engaged = engagedThreat(game)?.id === wave.id || currentThreat(game)?.id === wave.id;
  const counts = waveEnemyCounts(game, wave);
  const progress = engaged && counts.total > 0
    ? (counts.total - counts.remaining) / counts.total * 100
    : clamp((game.distance - wave.start) / (wave.end - wave.start) * 100, 0, 100);
  return (
    <div className="level-chip faction-chip" style={{ '--faction-color': faction.color } as React.CSSProperties}>
      <small>{faction.short}{engaged ? ` · ${counts.remaining}` : ''}</small><b>{faction.symbol}</b><i><em style={{ width: `${clamp(progress, 0, 100)}%` }} /></i>
    </div>
  );
}

function RouteScale({ game }: { game: GameState }) {
  const progress = game.distance / game.totalDistance;
  const active = engagedThreat(game) ?? currentThreat(game);
  return (
    <aside className="route-scale" aria-label="Карта маршрута">
      <span className="route-finish">⚑</span>
      <div className="route-line"><i style={{ height: `${progress * 100}%` }} /></div>
      {game.routeWaves.map((wave) => {
        const faction = GAME_CONFIG.factions[wave.faction];
        return (
          <span
            key={wave.id}
            className={`route-wave ${active?.id === wave.id ? 'route-wave--active' : ''} ${game.distance > wave.end ? 'route-wave--passed' : ''}`}
            style={{
              bottom: `${wave.start / game.totalDistance * 100}%`,
              height: `${(wave.end - wave.start) / game.totalDistance * 100}%`,
              '--event-color': faction.color,
            } as React.CSSProperties}
            title={faction.name}
          ><i>{wave.finale ? '♛' : faction.symbol}</i></span>
        );
      })}
      {game.supplies.map((supply, index) => {
        const soul = GAME_CONFIG.souls.definitions[supply.soul];
        return (
          <span
            key={`${supply.distance}-${index}`}
            className={`route-supply ${game.claimedSupplies.includes(index) ? 'route-supply--claimed' : ''}`}
            style={{ bottom: `${supply.distance / game.totalDistance * 100}%`, '--event-color': soul.color } as React.CSSProperties}
          >{soul.symbol}</span>
        );
      })}
      <div className="route-train" style={{ bottom: `${Math.min(96, progress * 100)}%` }}>♨</div>
    </aside>
  );
}

function ThreatIndicator({ game, setGame }: { game: GameState; setGame: React.Dispatch<React.SetStateAction<GameState>> }) {
  const [open, setOpen] = useState(false);
  const wave = relevantThreat(game);
  if (!wave) return null;
  const waveIndex = game.routeWaves.indexOf(wave);
  const activeEnemy = game.enemies.find((enemy) => enemy.waveIndex === waveIndex && enemy.kind === 'boss' && enemy.hp > 0 && !enemy.retreating)
    ?? game.enemies.find((enemy) => enemy.waveIndex === waveIndex && enemy.hp > 0 && !enemy.retreating);
  const active = Boolean(activeEnemy) || game.distance >= wave.start && game.distance <= wave.end;
  const counts = waveEnemyCounts(game, wave);
  const meters = active ? wave.end - game.distance : wave.start - game.distance;
  if (!active && meters > 700) return null;
  const faction = GAME_CONFIG.factions[wave.faction];
  const firstSpawn = wave.spawns.find((spawn) => spawn.distance >= game.distance) ?? wave.spawns.at(-1)!;
  const direction = activeEnemy?.direction ?? firstSpawn.direction;
  const firstEnemy = GAME_CONFIG.enemies[activeEnemy?.kind ?? firstSpawn.groups[0].kind];
  const toggle = () => {
    const next = !open;
    setOpen(next);
    setGame((current) => next && current.phase === 'running'
      ? { ...current, previousPhase: 'running', phase: 'intel' }
      : !next && current.phase === 'intel'
        ? { ...current, phase: 'running' }
        : current);
  };
  return (
    <>
      <button
        className={`threat-indicator threat-indicator--${direction} ${active ? 'threat-indicator--active' : ''}`}
        onClick={toggle}
        style={{ '--faction-color': faction.color } as React.CSSProperties}
      >
        <span><img src={firstEnemy.sprite} alt="" /></span>
        <i>{directionSymbol(direction)}</i>
        <b>{activeEnemy?.kind === 'boss' ? 'БОСС · НАГРАДА' : active ? `АТАКА · ${counts.remaining}` : `${Math.max(0, Math.ceil(meters))} М`}</b>
      </button>
      {open && (
        <aside className="threat-tooltip soul-threat-tooltip">
          <button onClick={toggle}>×</button>
          <small>{active ? `ОСТАЛОСЬ: ${counts.remaining}` : `${Math.max(0, Math.ceil(meters))} М`} · {directionLabel(direction)}</small>
          <h3 style={{ color: faction.color }}>{faction.name}</h3>
          <strong>{faction.hint}</strong>
        </aside>
      )}
    </>
  );
}

function Enemy({ game, enemy }: { game: GameState; enemy: EnemyState }) {
  const definition = GAME_CONFIG.enemies[enemy.kind];
  const faction = GAME_CONFIG.factions[enemy.faction];
  const position = enemyPosition(game, enemy);
  const windingUp = !enemy.retreating && !enemy.attacking && enemy.attackWindup < definition.attackWindup - 0.01;
  return (
    <div
      className={`enemy enemy--${enemy.kind} enemy--${definition.size} enemy--${enemy.direction} enemy--faction-${enemy.faction} ${windingUp ? 'enemy--windup' : ''} ${enemy.attacking ? 'enemy--attacking' : ''} ${enemy.hit > 0 ? 'enemy--hit' : ''} ${enemy.retreating ? 'enemy--retreating' : ''}`}
      style={{ left: `${position.x}%`, top: `${position.y}%`, '--faction-color': faction.color } as React.CSSProperties}
    >
      {!enemy.retreating && <div className="enemy-hp"><i style={{ width: pct(enemy.hp, enemy.maxHp) }} /></div>}
      {enemy.kind === 'boss' && !enemy.retreating && <span className="boss-bounty">♛ НАГРАДА</span>}
      {enemy.faction === 'pirates' && <span className="armor-badge">БР</span>}
      {enemy.faction === 'elementals' && <span className="exposure-badge">✦</span>}
      <img src={definition.sprite} alt={definition.name} draggable={false} />
    </div>
  );
}

function Projectile({ projectile }: { projectile: ProjectileState }) {
  const position = projectilePosition(projectile);
  return (
    <span
      className={`projectile projectile--${projectile.kind}`}
      style={{
        left: `${position.x}%`, top: `${position.y}%`,
        '--projectile-angle': `${Math.atan2(projectile.toY - projectile.fromY, projectile.toX - projectile.fromX) * 180 / Math.PI}deg`,
      } as React.CSSProperties}
    >{projectile.kind === 'mortar' ? '●' : <><i /><b /></>}</span>
  );
}

function CombatEffects({ game }: { game: GameState }) {
  const arcs = game.effects.filter((effect) => effect.kind === 'coil' && effect.fromX !== undefined && effect.fromY !== undefined);
  const local = game.effects.filter((effect) => effect.kind !== 'drop');
  return (
    <>
      <svg className="shot-layer" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {arcs.map((effect) => <line key={effect.uid} className="shot-line shot-line--coil" x1={effect.fromX} y1={effect.fromY} x2={effect.x} y2={effect.y} style={{ '--fx-color': effect.color } as React.CSSProperties} />)}
      </svg>
      {game.projectiles.map((projectile) => <Projectile key={projectile.uid} projectile={projectile} />)}
      {local.map((effect) => (
        <span key={effect.uid} className={`combat-fx combat-fx--${effect.kind}`} style={{ left: `${effect.x}%`, top: `${effect.y}%`, '--fx-color': effect.color } as React.CSSProperties}>
          {effect.kind === 'damage' ? <b>−{effect.label}</b>
            : effect.kind === 'mortarBlast' ? <>{Array.from({ length: 8 }, (_, index) => <i key={index} style={{ '--spark-index': index } as React.CSSProperties} />)}<em>✹</em></>
              : effect.kind === 'coil' ? 'ϟ'
                : effect.kind === 'harpoonImpact' ? '⌁'
                  : effect.kind === 'soulFeed' ? <><SoulArt id={effect.soul!} /><b>{effect.label}</b></>
                    : effect.kind === 'trainImpact' ? <><em>!</em><b>{effect.label}</b></>
                      : '✦'}
        </span>
      ))}
    </>
  );
}

interface LootPath { startX: number; startY: number; midX: number; midY: number; endX: number; endY: number }

function LootDrop({ effect, paused }: { effect: CombatFx; paused: boolean }) {
  const [path, setPath] = useState<LootPath | null>(null);
  useLayoutEffect(() => {
    const frame = document.querySelector('.game-frame')?.getBoundingClientRect();
    const battlefield = document.querySelector('.battlefield')?.getBoundingClientRect();
    if (!frame || !battlefield) return;
    const size = 34;
    const startX = battlefield.left - frame.left + battlefield.width * effect.x / 100 - size / 2;
    const startY = battlefield.top - frame.top + battlefield.height * effect.y / 100 - size / 2;
    const target = effect.targetStorageIndex === undefined ? null : document.querySelector(`[data-storage-index="${effect.targetStorageIndex}"]`)?.getBoundingClientRect();
    const endX = target ? target.left - frame.left + target.width / 2 - size / 2 : startX;
    const endY = target ? target.top - frame.top + target.height / 2 - size / 2 : startY - 44;
    setPath({ startX, startY, midX: lerp(startX, endX, 0.38), midY: Math.min(startY, endY) - 28, endX, endY });
  }, [effect.uid, effect.x, effect.y, effect.targetStorageIndex]);
  if (!effect.soul || !path) return null;
  const collected = effect.targetStorageIndex !== undefined;
  return (
    <span
      className={`loot-drop ${collected ? 'loot-drop--collect' : 'loot-drop--overflow'} ${paused ? 'loot-drop--paused' : ''}`}
      style={{
        '--loot-start-x': `${path.startX}px`, '--loot-start-y': `${path.startY}px`,
        '--loot-mid-x': `${path.midX}px`, '--loot-mid-y': `${path.midY}px`,
        '--loot-end-x': `${path.endX}px`, '--loot-end-y': `${path.endY}px`,
        '--loot-color': effect.color, '--loot-duration': `${effect.duration ?? 1.25}s`,
      } as React.CSSProperties}
    ><SoulArt id={effect.soul} /><i /></span>
  );
}

function LootDropLayer({ game }: { game: GameState }) {
  const drops = game.effects.filter((effect) => effect.kind === 'drop' && effect.soul);
  return <div className="loot-drop-layer" aria-hidden="true">{drops.map((effect) => <LootDrop key={effect.uid} effect={effect} paused={game.phase !== 'running'} />)}</div>;
}

function FurnaceIndicator({ game, id, accepting }: { game: GameState; id: SectionId; accepting: boolean }) {
  const furnace = id === 'locomotive' ? game.locomotive.furnace : game.wagons.find((wagon) => wagon.id === id)!.furnace;
  const ratio = furnace.fuelCapacity > 0 ? clamp(furnace.fuel / furnace.fuelCapacity, 0, 1) : 0;
  return (
    <span className={`furnace ${furnace.stage > 0 ? 'furnace--active' : ''} ${accepting ? 'furnace--accepting' : ''} furnace--stage-${Math.min(5, furnace.stage)}`}>
      <svg viewBox="0 0 38 38"><circle cx="19" cy="19" r="15" /></svg>
      <span className="furnace-fuel-bar"><i style={{ '--fuel-ratio': ratio } as React.CSSProperties} /></span>
      <i className="furnace-door"><em /></i>
      {furnace.stage > 0 && <b className="furnace-stage">×{furnaceBurnMultiplier(furnace.stage).toFixed(2).replace(/\.00$/, '')}</b>}
      <span className="furnace-effects">
        {furnace.effects.includes('swift') && <i className="furnace-effect furnace-effect--swift">ϟ</i>}
        {furnace.effects.includes('wrath') && <i className="furnace-effect furnace-effect--wrath">×2</i>}
      </span>
    </span>
  );
}

function sectorPath(origin: { x: number; y: number }, range: number, arc: number) {
  const half = arc / 2 * Math.PI / 180;
  const x = Math.cos(half) * range;
  const y = Math.sin(half) * range;
  return `M ${origin.x} ${origin.y} L ${origin.x + x} ${origin.y - y} A ${range} ${range} 0 0 1 ${origin.x + x} ${origin.y + y} Z`;
}

function FiringSectors({ game }: { game: GameState }) {
  const wagons = game.order.map((id) => {
    const wagon = game.wagons.find((candidate) => candidate.id === id)!;
    return { id, wagon, definition: GAME_CONFIG.wagons[id], origin: sectionPosition(game, id), active: wagon.furnace.fuel > 0 };
  });
  return (
    <>
      <svg className="firing-sectors" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {wagons.map(({ id, wagon, definition, origin, active }) => (
          <g
            key={id}
            className={`firing-sector firing-sector--${active ? 'active' : 'inactive'}`}
            transform={`rotate(${wagon.aimAngle} ${origin.x} ${origin.y})`}
          ><path d={sectorPath(origin, definition.range, definition.arcDegrees)} /></g>
        ))}
      </svg>
      <svg className="turret-aim-layer" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {wagons.filter(({ active }) => active).map(({ id, wagon, origin }) => (
          <g key={id} className="turret-aim" transform={`rotate(${wagon.aimAngle} ${origin.x} ${origin.y})`}>
            <circle cx={origin.x} cy={origin.y} r="1.45" />
            <line x1={origin.x} y1={origin.y} x2={origin.x + 4.2} y2={origin.y} />
          </g>
        ))}
      </svg>
    </>
  );
}

function TrainSection({ game, id, inspected, onInspect, onTarget }: {
  game: GameState;
  id: SectionId;
  inspected: boolean;
  onInspect: (id: WagonId) => void;
  onTarget: (id: SectionId) => void;
}) {
  const isLoco = id === 'locomotive';
  const section = isLoco ? game.locomotive : game.wagons.find((wagon) => wagon.id === id)!;
  const wagon = isLoco ? null : section as WagonState;
  const definition = isLoco ? null : GAME_CONFIG.wagons[id];
  const selectedSoul = game.selectedStorage === null ? null : game.storage[game.selectedStorage];
  const preview = selectedSoul ? previewPlacement(game, selectedSoul, id) : null;
  const readout = wagon ? wagonReadout(game, wagon) : null;
  const active = isLoco || Boolean(readout?.active);
  const asset = isLoco ? GAME_CONFIG.assets.locomotive : definition!.sprite;
  const index = isLoco ? 0 : game.order.indexOf(id) + 1;
  const previewSide = index % 2 === 0 ? 'left' : 'right';
  const activate = () => {
    if (selectedSoul) onTarget(id);
    else if (!isLoco) onInspect(id as WagonId);
  };
  return (
    <button
      className={`train-section train-section--${id} ${section.hit > 0 ? 'train-section--hit' : ''} ${inspected ? 'train-section--inspected' : ''} ${!active ? 'train-section--inactive' : ''} ${selectedSoul ? 'train-section--target train-section--accepting' : ''}`}
      onClick={activate}
      style={{
        '--aim-angle': `${wagon?.aimAngle ?? 0}deg`,
        '--wagon-color': definition?.color ?? '#ff9f5b',
      } as React.CSSProperties}
      aria-label={isLoco ? 'Локомотив' : definition!.name}
    >
      <img className="train-sprite" src={asset} alt="" draggable={false} />
      <FurnaceIndicator game={game} id={id} accepting={Boolean(selectedSoul)} />
      {!isLoco && !active && <span className="empty-wagon-warning" aria-label="Топка пуста">!</span>}
      {preview && (
        <span className={`section-placement-preview section-placement-preview--${previewSide}`}>
          <small>{preview.kicker}</small><b>{preview.result}</b><em>{preview.detail}</em>
        </span>
      )}
    </button>
  );
}

const SoulStorage = memo(function SoulStorage({ game, setGame }: { game: GameState; setGame: React.Dispatch<React.SetStateAction<GameState>> }) {
  const selected = game.selectedStorage === null ? null : game.storage[game.selectedStorage];
  if (selected) {
    const definition = GAME_CONFIG.souls.definitions[selected];
    return (
      <aside className="selection-drawer soul-selection-drawer" style={{ '--inspector-color': definition.color } as React.CSSProperties}>
        <div className="selection-item">
          <span className="selection-item__art"><SoulArt id={selected} /></span>
          <span><small>ВЫБРАНА ДУША</small><h2>{definition.name}</h2><b>{definition.effect}</b></span>
          <button onClick={() => setGame((current) => selectSoul(current, null))}>×</button>
        </div>
        <p>ВЫБЕРИТЕ ТОПКУ</p>
      </aside>
    );
  }
  return (
    <aside className={`storage soul-storage ${game.overflow ? 'storage--overflow' : ''}`}>
      <header className="storage-header"><span><b>ДУШИ</b></span><strong>{game.storage.filter(Boolean).length}/5</strong></header>
      {game.overflow && (
        <div className="overflow-card"><SoulArt id={game.overflow.id} /><b>ЗАПАС ПОЛОН</b><span>{Math.ceil(game.overflow.remaining)}</span></div>
      )}
      <div className="storage-slots">
        {game.storage.map((id, index) => (
          <button
            key={index}
            data-storage-index={index}
            className="storage-slot soul-storage-slot"
            style={{ '--trophy-color': id ? GAME_CONFIG.souls.definitions[id].color : '#6d5a48' } as React.CSSProperties}
            onClick={() => setGame((current) => selectSoul(current, index))}
          >
            {id ? <><SoulArt id={id} /><small>{GAME_CONFIG.souls.definitions[id].short}</small></> : <span>◇</span>}
          </button>
        ))}
      </div>
    </aside>
  );
});

function StarConditions() {
  return (
    <div className="mission-goals" aria-label="Цели рейса">
      <span><i>★</i><b>ДОЕХАТЬ</b></span>
      <span><i>★</i><b>ГРУЗ {GAME_CONFIG.meta.cargoStarThreshold}%</b></span>
      <span><i>★</i><b>ДО {formatTime(GAME_CONFIG.meta.targetTimeSec)}</b></span>
    </div>
  );
}

function Briefing({ game, setGame }: { game: GameState; setGame: React.Dispatch<React.SetStateAction<GameState>> }) {
  const variant = GAME_CONFIG.stageVariants[game.stageVariant];
  return (
    <main className="modal briefing">
      <header className="brand"><small>HELLBOUND RAIL</small><h1>NECRO <b>TRAIN</b></h1><span>{GAME_CONFIG.meta.chapter}</span></header>
      <StarConditions />
      <section className="route-intel route-intel--compact"><header><span>МАРШРУТ</span><b>{variant.name}</b></header><strong>{variant.intel}</strong></section>
      <section className="formation-picker">
        <header><b>СОСТАВ</b></header>
        {game.order.map((id, index) => {
          const wagon = GAME_CONFIG.wagons[id];
          const counter = Object.values(GAME_CONFIG.factions).find((faction) => faction.counter === id)!;
          return (
            <article key={id}>
              <div className="formation-info"><small>#{index + 1}</small><img src={wagon.sprite} alt="" /><span><b>{wagon.short}</b><em style={{ color: counter.color }}>{counter.symbol} {counter.short}</em></span></div>
              <div><button disabled={index === 0} onClick={() => setGame((current) => reorderWagon(current, id, -1))}>↑</button><button disabled={index === game.order.length - 1} onClick={() => setGame((current) => reorderWagon(current, id, 1))}>↓</button></div>
            </article>
          );
        })}
      </section>
      <button className="primary-button" onClick={() => setGame(startGame)}>В ПУТЬ</button>
    </main>
  );
}

function WagonInspector({ game, id, onClose }: { game: GameState; id: WagonId; onClose: () => void }) {
  const wagon = game.wagons.find((candidate) => candidate.id === id)!;
  const definition = GAME_CONFIG.wagons[id];
  const readout = wagonReadout(game, wagon);
  const faction = Object.values(GAME_CONFIG.factions).find((entry) => entry.counter === id)!;
  return (
    <div className="wagon-inspector-backdrop" onClick={onClose}>
      <aside className="wagon-inspector soul-wagon-inspector" onClick={(event) => event.stopPropagation()} style={{ '--wagon-color': definition.color } as React.CSSProperties}>
        <button onClick={onClose} aria-label="Закрыть">×</button>
        <header><small>{definition.pattern}</small><b>{definition.name}</b></header>
        <div className="wagon-stats">
          <span><small>РАСХОД</small><b>{readout.active ? `×${furnaceBurnMultiplier(wagon.furnace.stage).toFixed(2).replace(/\.00$/, '')}` : 'ВЫКЛ'}</b></span>
          <span><small>ТОПЛИВО</small><b>{Math.ceil(readout.fuelSeconds)}с</b></span>
          <span><small>УРОН</small><b>{readout.active ? `×${readout.damageMultiplier.toFixed(2)}` : '—'}</b></span>
          <span><small>ДОВОРОТ</small><b>{readout.active ? `×${readout.turnMultiplier}` : '—'}</b></span>
        </div>
        <footer><span>{wagon.furnace.effects.includes('swift') ? 'ϟ' : ''}{wagon.furnace.effects.includes('wrath') ? ' ×2' : ''}</span><b style={{ color: faction.color }}>{faction.symbol} {faction.short}</b></footer>
      </aside>
    </div>
  );
}

function PauseModal({ game, setGame }: { game: GameState; setGame: React.Dispatch<React.SetStateAction<GameState>> }) {
  return (
    <main className="modal pause-modal"><div className="decision-emblem">Ⅱ<small>ПАУЗА</small></div><button className="primary-button" onClick={() => setGame(togglePause)}>ПРОДОЛЖИТЬ</button></main>
  );
}

function EndModal({ game, setGame }: { game: GameState; setGame: React.Dispatch<React.SetStateAction<GameState>> }) {
  const won = game.phase === 'victory';
  const cargoStar = game.cargo >= GAME_CONFIG.meta.cargoStarThreshold;
  const timeStar = won && game.elapsed <= GAME_CONFIG.meta.targetTimeSec;
  return (
    <main className="modal end-modal">
      <div className="end-skull">{won ? '⚑' : '☠'}</div>
      <small>{won ? 'МАРШРУТ ПРОЙДЕН' : 'СОСТАВ ПОТЕРЯН'}</small>
      <h2>{won ? 'Груз доставлен' : 'Пустошь победила'}</h2>
      <div className="result-stars"><span className={won ? 'on' : ''}><i>★</i><b>ДОЕХАТЬ</b></span><span className={cargoStar ? 'on' : ''}><i>★</i><b>ГРУЗ {Math.ceil(game.cargo)}%</b></span><span className={timeStar ? 'on' : ''}><i>★</i><b>{formatTime(game.elapsed)}</b></span></div>
      {won && (
        <div className={`boss-result ${game.bossKilled ? 'boss-result--won' : ''}`}>
          <i>♛</i><span><small>БОСС</small><b>{game.bossKilled ? `${GAME_CONFIG.route.bossReward.name} +${game.bossReward}` : 'НАГРАДА УПУЩЕНА'}</b></span>
        </div>
      )}
      <div className="result-grid"><span><b>{game.kills}</b>УБИТО</span><span><b>{game.leaks}</b>ПРОРЫВОВ</span><span><b>{game.soulsCollected}</b>ДУШ</span><span><b>{Math.round(game.speed)}</b>СКОРОСТЬ</span></div>
      <button className="primary-button" onClick={() => setGame(createInitialGame())}>НОВЫЙ РЕЙС</button>
    </main>
  );
}

function cameraFor(game: GameState) {
  const activeEnemy = [...game.enemies]
    .filter((enemy) => enemy.hp > 0 && !enemy.retreating)
    .sort((a, b) => a.lateral - b.lateral)[0];
  if (activeEnemy) {
    return { x: activeEnemy.direction === 'left' ? 28 : -28, y: 0, scale: 1.07 };
  }

  const wave = relevantThreat(game);
  if (!wave) return { x: 0, y: 0, scale: 1.07 };
  const nextSpawn = wave.spawns.find((spawn) => spawn.distance >= game.distance && !game.activatedSpawns.includes(`${wave.id}:${spawn.id}`));
  if (!nextSpawn || nextSpawn.distance - game.distance > 650) return { x: 0, y: 0, scale: 1.07 };
  return { x: nextSpawn.direction === 'left' ? 28 : -28, y: 0, scale: 1.07 };
}

function GameWorld({ game, setGame }: { game: GameState; setGame: React.Dispatch<React.SetStateAction<GameState>> }) {
  const [inspected, setInspected] = useState<WagonId | null>(null);
  const zone = speedZone(game.speed);
  const selected = game.selectedStorage !== null;
  const handleTarget = useCallback((id: SectionId) => setGame((current) => placeSelected(current, id)), [setGame]);
  const inspectWagon = useCallback((id: WagonId) => {
    setInspected(id);
    setGame((current) => current.phase === 'running' ? { ...current, phase: 'intel' } : current);
  }, [setGame]);
  const closeInspector = useCallback(() => {
    setInspected(null);
    setGame((current) => current.phase === 'intel' ? { ...current, phase: 'running' } : current);
  }, [setGame]);
  const trackOffset = game.distance * 1.443;
  const camera = cameraFor(game);
  return (
    <>
      <section className={`world world--${zone} ${game.phase === 'running' ? 'world--moving' : ''} ${selected ? 'world--selecting-soul' : ''} ${game.locomotive.hit > 0 || game.wagons.some((wagon) => wagon.hit > 0) ? 'world--train-hit' : ''}`}>
        <div className="world-background" style={{ '--track-offset': `${trackOffset}px`, transform: `translate3d(${camera.x}px, 0, 0) scale(${camera.scale})` } as React.CSSProperties} /><div className="speed-lines" style={{ '--track-offset': `${trackOffset * 1.35}px`, transform: `translate3d(${camera.x}px, 0, 0) scale(${camera.scale})` } as React.CSSProperties} />
        <header className="hud"><button className="pause-button" onClick={() => setGame(togglePause)}>Ⅱ</button><CargoBar game={game} /><ThreatChip game={game} /></header>
        <SpeedDial game={game} /><ArrivalForecast game={game} />
        <div className="battlefield" onClick={(event) => { if (event.currentTarget === event.target && selected) setGame((current) => selectSoul(current, null)); }}>
          <RouteScale game={game} /><ThreatIndicator game={game} setGame={setGame} />
          <div className="camera-layer" style={{ transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.scale})` }}>
            <FiringSectors game={game} />
            <div className="train-column" style={{ '--rumble': clamp((game.speed - GAME_CONFIG.train.minSpeed) / 50, 0, 1) } as React.CSSProperties}>
              <TrainSection game={game} id="locomotive" inspected={false} onInspect={inspectWagon} onTarget={handleTarget} />
              {game.order.map((id) => <TrainSection key={id} game={game} id={id} inspected={inspected === id} onInspect={inspectWagon} onTarget={handleTarget} />)}
            </div>
            {game.enemies.map((enemy) => <Enemy key={enemy.uid} game={game} enemy={enemy} />)}
            <CombatEffects game={game} />
          </div>
          {game.messageTime > 0 && <div className="combat-message soul-combat-message">{game.message}</div>}
        </div>
        {inspected && !selected && <WagonInspector game={game} id={inspected} onClose={closeInspector} />}
      </section>
      <SoulStorage game={game} setGame={setGame} />
      <LootDropLayer game={game} />
    </>
  );
}

export default function App() {
  const [game, setGame] = useState<GameState>(() => createAppGame());
  const gameRef = useRef(game);
  gameRef.current = game;

  useEffect(() => {
    let frame = 0;
    let previous = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - previous) / 1000);
      previous = now;
      setGame((current) => stepGame(current, dt));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    window.__NECRO_TRAIN__ = {
      getState: () => gameRef.current,
      restart: () => setGame(createAppGame()),
      setSpeed: (value) => setGame((current) => ({ ...current, speed: clamp(value, GAME_CONFIG.train.minSpeed, GAME_CONFIG.train.maxSpeed) })),
      jumpTo: (distance) => setGame((current) => ({ ...current, distance: clamp(distance, 0, current.totalDistance) })),
    };
    return () => { delete window.__NECRO_TRAIN__; };
  }, []);

  const overlay = useMemo(() => {
    if (game.phase === 'briefing') return <Briefing game={game} setGame={setGame} />;
    if (game.phase === 'paused') return <PauseModal game={game} setGame={setGame} />;
    if (game.phase === 'victory' || game.phase === 'defeat') return <EndModal game={game} setGame={setGame} />;
    return null;
  }, [game]);

  return <div className="app-shell"><div className="game-frame"><GameWorld game={game} setGame={setGame} />{overlay}</div></div>;
}

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { GAME_CONFIG } from './config';
import {
  activeRecipe,
  choosePerk,
  createInitialGame,
  currentThreat,
  directionLabel,
  directionSymbol,
  enemyProjectilePosition,
  enemyPosition,
  placeSelected,
  previewPlacement,
  projectilePosition,
  relevantThreat,
  selectTrophy,
  speedZone,
  startGame,
  stepGame,
  toggleAutoCombat,
  togglePause,
  wagonReadout,
} from './game/engine';
import type {
  CombatFx,
  EnemyProjectileState,
  EnemyState,
  GameState,
  PerkId,
  ProjectileState,
  RecipeId,
  SectionId,
  TrophyId,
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
const pct = (value: number, max: number) => `${clamp(value / max * 100, 0, 100)}%`;
const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;

function TrophyArt({ id }: { id: TrophyId }) {
  const trophy = GAME_CONFIG.trophies.definitions[id];
  return <img className="trophy-art" src={trophy.sprite} alt={trophy.name} />;
}

function Slot({
  item,
  previewId,
  fuel = false,
}: {
  item: WagonState['slots'][number] | GameState['fuels'][number];
  previewId?: TrophyId;
  fuel?: boolean;
}) {
  if (!item && previewId) {
    const trophy = GAME_CONFIG.trophies.definitions[previewId];
    return (
      <span
        className={`mechanic-slot mechanic-slot--preview ${fuel ? 'mechanic-slot--fuel' : ''}`}
        style={{ '--slot-color': trophy.color } as React.CSSProperties}
      >
        <TrophyArt id={previewId} />
      </span>
    );
  }
  if (!item) return <span className={`mechanic-slot mechanic-slot--empty ${fuel ? 'mechanic-slot--fuel' : ''}`}><i>+</i></span>;
  const trophy = GAME_CONFIG.trophies.definitions[item.id];
  return (
    <span
      className={`mechanic-slot ${previewId ? 'mechanic-slot--preview' : ''} ${fuel ? 'mechanic-slot--fuel' : ''}`}
      style={{ '--slot-color': trophy.color, '--remaining': pct(item.remaining, item.max) } as React.CSSProperties}
    >
      <TrophyArt id={item.id} />
      <b>{Math.ceil(item.remaining)}</b>
    </span>
  );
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
  const needleAngle = angleFor(game.speed);
  const zone = speedZone(game.speed);

  return (
    <div className={`speed-dial speed-dial--${zone}`} aria-label={`Скорость ${Math.round(game.speed)} километров в час`}>
      <svg viewBox="0 0 116 66" aria-hidden="true">
        <path className="speed-arc speed-arc--low" d={speedArcPath(SPEED_ARC_START, angleFor(GAME_CONFIG.train.greenZone[0]))} />
        <path className="speed-arc speed-arc--green" d={speedArcPath(angleFor(GAME_CONFIG.train.greenZone[0]), angleFor(GAME_CONFIG.train.greenZone[1]))} />
        <path className="speed-arc speed-arc--fast" d={speedArcPath(angleFor(GAME_CONFIG.train.greenZone[1]), angleFor(GAME_CONFIG.train.redZone))} />
        <path className="speed-arc speed-arc--red" d={speedArcPath(angleFor(GAME_CONFIG.train.redZone), SPEED_ARC_END)} />
        <line className="speed-needle" x1="58" y1="57" x2="96" y2="57" style={{ transform: `rotate(${needleAngle}deg)` }} />
        <circle className="speed-pin" cx="58" cy="57" r="4" />
      </svg>
      <b>{Math.round(game.speed)}</b>
      <small>КМ/Ч</small>
      <em>{zone === 'green' ? 'МЕНЬШЕ ВРЕМЕНИ ПОД АТАКОЙ' : zone === 'red' ? `ГРУЗ −${GAME_CONFIG.train.overspeedCargoDamagePerSec}/С` : 'РАЗГОНИТЕСЬ ДО ЗЕЛЁНОЙ'}</em>
    </div>
  );
}

function ArrivalForecast({ game }: { game: GameState }) {
  const projectedArrival = game.elapsed + Math.max(0, game.totalDistance - game.distance) / Math.max(1, game.speed);
  const onTime = projectedArrival <= GAME_CONFIG.meta.targetTimeSec;
  return (
    <div className={`arrival-forecast ${onTime ? 'arrival-forecast--ok' : 'arrival-forecast--late'}`}>
      <i>{onTime ? '★' : '!'}</i>
      <span><small>ПРОГНОЗ ФИНИША</small><b>{formatTime(projectedArrival)} / {formatTime(GAME_CONFIG.meta.targetTimeSec)}</b></span>
    </div>
  );
}

function RouteScale({ game }: { game: GameState }) {
  const progress = game.distance / game.totalDistance;
  const active = currentThreat(game);
  return (
    <aside className="route-scale" aria-label="Карта маршрута">
      <span className="route-finish">⚑</span>
      <div className="route-line"><i style={{ height: `${progress * 100}%` }} /></div>
      {game.routeWaves.map((wave, index) => {
        const bottom = wave.start / game.totalDistance * 100;
        const height = (wave.end - wave.start) / game.totalDistance * 100;
        const isActive = active === wave;
        const passed = game.distance > wave.end;
        return (
          <span
            key={`${wave.name}-${index}`}
            className={`route-wave ${isActive ? 'route-wave--active' : ''} ${passed ? 'route-wave--passed' : ''}`}
            style={{
              bottom: `${bottom}%`,
              height: `${height}%`,
              '--event-color': '#e47b55',
            } as React.CSSProperties}
            title={`${wave.name}: ${directionLabel(wave.direction)}`}
          >
            <i>{directionSymbol(wave.direction)}</i>
          </span>
        );
      })}
      {game.supplies.map((supply, index) => (
        <span
          key={`${supply.distance}-${index}`}
          className={`route-supply ${game.claimedSupplies.includes(index) ? 'route-supply--claimed' : ''}`}
          style={{
            bottom: `${supply.distance / game.totalDistance * 100}%`,
            '--event-color': GAME_CONFIG.trophies.definitions[supply.trophy].color,
          } as React.CSSProperties}
          title={`Снабжение: ${GAME_CONFIG.trophies.definitions[supply.trophy].name}`}
        >
          {GAME_CONFIG.trophies.definitions[supply.trophy].symbol}
        </span>
      ))}
      <div className="route-train" style={{ bottom: `${Math.min(96, progress * 100)}%` }}>♨</div>
    </aside>
  );
}

function ThreatIndicator({
  game,
  setGame,
}: {
  game: GameState;
  setGame: React.Dispatch<React.SetStateAction<GameState>>;
}) {
  const [open, setOpen] = useState(false);
  const wave = relevantThreat(game);
  if (!wave) return null;
  const active = game.distance >= wave.start && game.distance <= wave.end;
  const meters = active ? wave.end - game.distance : wave.start - game.distance;
  if (!active && meters > 650) return null;
  const enemy = GAME_CONFIG.enemies[wave.groups[0].kind];
  const kinds = [...new Set(wave.groups.map((group) => group.kind))];
  const toggleIntel = () => {
    const next = !open;
    setOpen(next);
    setGame((current) => next
      ? current.phase === 'running'
        ? { ...current, previousPhase: 'running', phase: 'intel' }
        : current
      : current.phase === 'intel'
        ? { ...current, phase: 'running' }
        : current);
  };
  return (
    <>
    <button
      className={`threat-indicator threat-indicator--${wave.direction} ${active ? 'threat-indicator--active' : ''}`}
      onClick={toggleIntel}
      aria-label={`Разведданные: ${wave.name}`}
    >
      <span><img src={enemy.sprite} alt="" /></span>
      <i>{directionSymbol(wave.direction)}</i>
      <b>{active ? 'АТАКА' : `${Math.max(0, Math.ceil(meters))} М`}</b>
    </button>
    {open && (
      <aside className="threat-tooltip">
        <button onClick={toggleIntel} aria-label="Закрыть">×</button>
        <small>Ⅱ ПАУЗА · {active ? 'ТЕКУЩАЯ АТАКА' : 'СЛЕДУЮЩАЯ АТАКА'} · {directionLabel(wave.direction)}</small>
        <h3>{wave.name}</h3>
        {kinds.map((kind) => {
          const data = GAME_CONFIG.enemies[kind];
          const hint = data.attackType !== 'melee'
            ? 'ДАЛЬНИЙ БОЕЦ · атакует с дистанции'
            : data.armored
              ? 'БРОНЯ · гарпун наносит повышенный урон'
              : kind === 'hound'
                ? 'БЫСТРАЯ ЦЕЛЬ · катушка быстро меняет цель'
                : 'ЖИВУЧАЯ ЦЕЛЬ · сфокусируйте огонь';
          return (
            <span key={kind}>
              <img src={data.sprite} alt="" />
              <b>{data.name}</b>
              <em>{hint}</em>
            </span>
          );
        })}
      </aside>
    )}
    </>
  );
}

function Enemy({ game, enemy }: { game: GameState; enemy: EnemyState }) {
  const definition = GAME_CONFIG.enemies[enemy.kind];
  const position = enemyPosition(game, enemy);
  const windingUp = enemy.progress >= definition.attackAt - 0.001
    && enemy.attackCooldown <= definition.attackWindup
    && enemy.attackAnimation <= 0;
  return (
    <div
      className={`enemy enemy--${enemy.kind} enemy--${enemy.direction} ${definition.attackType !== 'melee' ? 'enemy--ranged' : 'enemy--melee'} ${windingUp ? 'enemy--windup' : ''} ${enemy.attackAnimation > 0 ? 'enemy--attacking' : ''} ${enemy.hit > 0 ? 'enemy--hit' : ''} ${enemy.attached ? 'enemy--attached' : ''} ${enemy.exposedRemaining > 0 ? 'enemy--exposed' : ''}`}
      style={{
        left: `${position.x}%`,
        top: `${position.y}%`,
        '--runner-delay': `${-(enemy.uid % 7) * 0.08}s`,
        '--attack-x': enemy.direction === 'left' ? '9px' : enemy.direction === 'right' ? '-9px' : '0px',
        '--attack-y': enemy.direction === 'rear' ? '-9px' : '0px',
        '--recoil-x': enemy.direction === 'left' ? '-3px' : enemy.direction === 'right' ? '3px' : '0px',
        '--recoil-y': enemy.direction === 'rear' ? '3px' : '0px',
      } as React.CSSProperties}
    >
      <div className="enemy-hp"><i style={{ width: pct(enemy.hp, enemy.maxHp) }} /></div>
      {definition.armored && <span className="armor-badge">БР</span>}
      {enemy.exposedRemaining > 0 && <span className="exposure-badge">◎</span>}
      {enemy.carrier && enemy.trophy && <span className="carrier"><TrophyArt id={enemy.trophy} /></span>}
      <img src={definition.sprite} alt={definition.name} draggable={false} />
    </div>
  );
}

function EnemyProjectile({ projectile }: { projectile: EnemyProjectileState }) {
  const position = enemyProjectilePosition(projectile);
  return (
    <span
      className={`enemy-projectile enemy-projectile--${projectile.kind}`}
      style={{
        left: `${position.x}%`,
        top: `${position.y}%`,
        '--projectile-angle': `${Math.atan2(projectile.toY - projectile.fromY, projectile.toX - projectile.fromX) * 180 / Math.PI}deg`,
      } as React.CSSProperties}
    >
      <i />
    </span>
  );
}

function Projectile({ projectile }: { projectile: ProjectileState }) {
  const position = projectilePosition(projectile);
  return (
    <span
      className={`projectile projectile--${projectile.kind}`}
      style={{
        left: `${position.x}%`,
        top: `${position.y}%`,
        '--projectile-angle': `${Math.atan2(projectile.toY - projectile.fromY, projectile.toX - projectile.fromX) * 180 / Math.PI}deg`,
      } as React.CSSProperties}
    >
      {projectile.kind === 'mortar' ? '●' : <><i /><b /></>}
    </span>
  );
}

function CombatEffects({
  effects,
  projectiles,
  enemyProjectiles,
}: {
  effects: CombatFx[];
  projectiles: ProjectileState[];
  enemyProjectiles: EnemyProjectileState[];
}) {
  const arcs = effects.filter((effect) => effect.kind === 'coil' && effect.fromX !== undefined && effect.fromY !== undefined);
  const localEffects = effects.filter((effect) => effect.kind !== 'drop');
  return (
    <>
      <svg className="shot-layer" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {arcs.map((effect) => (
          <line
            key={effect.uid}
            className="shot-line shot-line--coil"
            x1={effect.fromX}
            y1={effect.fromY}
            x2={effect.x}
            y2={effect.y}
            style={{ '--fx-color': effect.color } as React.CSSProperties}
          />
        ))}
      </svg>
      {projectiles.map((projectile) => <Projectile key={projectile.uid} projectile={projectile} />)}
      {enemyProjectiles.map((projectile) => <EnemyProjectile key={projectile.uid} projectile={projectile} />)}
      {localEffects.map((effect) => (
        <span
          key={effect.uid}
          className={`combat-fx combat-fx--${effect.kind}`}
          style={{ left: `${effect.x}%`, top: `${effect.y}%`, '--fx-color': effect.color } as React.CSSProperties}
        >
          {effect.kind === 'damage'
            ? <b>−{effect.label}</b>
            : effect.kind === 'coil'
              ? 'ϟ'
              : effect.kind === 'mortarBlast'
                ? <>{Array.from({ length: 8 }, (_, index) => <i key={index} style={{ '--spark-index': index } as React.CSSProperties} />)}<em>✹</em></>
                : effect.kind === 'harpoonImpact'
                  ? '⌁'
                  : effect.kind === 'muzzle'
                    ? '✦'
                    : effect.kind === 'enemyMuzzle'
                      ? '✹'
                      : effect.kind === 'trainImpact'
                        ? <>{Array.from({ length: 8 }, (_, index) => <i key={index} style={{ '--spark-index': index } as React.CSSProperties} />)}<em>!</em></>
                        : '✦'}
          {effect.label && effect.kind !== 'drop' && effect.kind !== 'damage' && <b>{effect.label}</b>}
        </span>
      ))}
    </>
  );
}

interface LootPath {
  startX: number;
  startY: number;
  midX: number;
  midY: number;
  endX: number;
  endY: number;
}

function LootDrop({ effect, paused }: { effect: CombatFx; paused: boolean }) {
  const [path, setPath] = useState<LootPath | null>(null);

  useLayoutEffect(() => {
    const frame = document.querySelector('.game-frame')?.getBoundingClientRect();
    const battlefield = document.querySelector('.battlefield')?.getBoundingClientRect();
    if (!frame || !battlefield) return;

    const size = 34;
    const startX = battlefield.left - frame.left + battlefield.width * effect.x / 100 - size / 2;
    const startY = battlefield.top - frame.top + battlefield.height * effect.y / 100 - size / 2;
    const target = effect.targetStorageIndex === undefined
      ? null
      : document.querySelector(`[data-storage-index="${effect.targetStorageIndex}"]`)?.getBoundingClientRect();

    if (target) {
      const endX = target.left - frame.left + target.width / 2 - size / 2;
      const endY = target.top - frame.top + target.height / 2 - size / 2;
      setPath({
        startX,
        startY,
        midX: startX + (endX - startX) * 0.38,
        midY: Math.min(startY, endY) - 34,
        endX,
        endY,
      });
      return;
    }

    if (effect.targetStorageIndex !== undefined) {
      const compact = frame.height <= 720;
      const gap = 7;
      const padding = 10;
      const slotWidth = (frame.width - padding * 2 - gap * 4) / 5;
      const endX = padding + effect.targetStorageIndex * (slotWidth + gap) + slotWidth / 2 - size / 2;
      const endY = frame.height - (compact ? 39 : 43) - size / 2;
      setPath({
        startX,
        startY,
        midX: startX + (endX - startX) * 0.38,
        midY: Math.min(startY, endY) - 34,
        endX,
        endY,
      });
      return;
    }

    setPath({
      startX,
      startY,
      midX: startX + 7,
      midY: startY - 30,
      endX: startX,
      endY: startY - 48,
    });
  }, [effect.uid, effect.x, effect.y, effect.targetStorageIndex]);

  if (!effect.trophy || !path) return null;
  const collected = effect.targetStorageIndex !== undefined;
  return (
    <span
      className={`loot-drop ${collected ? 'loot-drop--collect' : 'loot-drop--overflow'} ${paused ? 'loot-drop--paused' : ''}`}
      data-target-storage-index={effect.targetStorageIndex}
      style={{
        '--loot-start-x': `${path.startX}px`,
        '--loot-start-y': `${path.startY}px`,
        '--loot-mid-x': `${path.midX}px`,
        '--loot-mid-y': `${path.midY}px`,
        '--loot-end-x': `${path.endX}px`,
        '--loot-end-y': `${path.endY}px`,
        '--loot-color': effect.color,
        '--loot-duration': `${effect.duration ?? 1.2}s`,
      } as React.CSSProperties}
    >
      <TrophyArt id={effect.trophy} />
      <i />
    </span>
  );
}

function LootDropLayer({ game }: { game: GameState }) {
  const drops = game.effects.filter((effect) => effect.kind === 'drop' && effect.trophy);
  if (!drops.length) return null;
  return (
    <div className="loot-drop-layer" aria-hidden="true">
      {drops.map((effect) => <LootDrop key={effect.uid} effect={effect} paused={game.phase !== 'running'} />)}
    </div>
  );
}

function TrainSection({
  game,
  id,
  inspected,
  onTarget,
  onInspect,
}: {
  game: GameState;
  id: SectionId;
  inspected: boolean;
  onTarget: (id: SectionId) => void;
  onInspect: (id: WagonId) => void;
}) {
  const isLoco = id === 'locomotive';
  const data = isLoco ? game.locomotive : game.wagons.find((wagon) => wagon.id === id)!;
  const wagon = isLoco ? null : data as WagonState;
  const definition = isLoco ? null : GAME_CONFIG.wagons[id];
  const asset = isLoco ? GAME_CONFIG.assets.locomotive : definition!.sprite;
  const slots = isLoco ? game.fuels : wagon!.slots;
  const selectedId = game.selectedStorage === null ? null : game.storage[game.selectedStorage];
  const preview = selectedId ? previewPlacement(game, selectedId, id) : null;
  const emptyIndex = slots.indexOf(null);
  const duplicateIndex = selectedId ? slots.findIndex((slot) => slot?.id === selectedId) : -1;
  const previewSlotIndex = duplicateIndex >= 0 ? duplicateIndex : emptyIndex;
  const recipe = isLoco ? null : activeRecipe(game, wagon!);
  const readout = wagon ? wagonReadout(game, wagon) : null;
  const sectorHalfRadians = readout ? readout.arc / 2 * Math.PI / 180 : 0;
  const sectorArcX = Math.cos(sectorHalfRadians) * 100;
  const sectorArcY = Math.sin(sectorHalfRadians) * 100;
  const sectorPath = `M 0 0 L ${sectorArcX} ${-sectorArcY} A 100 100 0 0 1 ${sectorArcX} ${sectorArcY} Z`;

  const activate = () => {
    if (preview?.canAccept) onTarget(id);
    else if (!selectedId && !isLoco) onInspect(id as WagonId);
  };

  return (
    <button
      className={`train-section train-section--${id} ${data.hit > 0 ? 'train-section--hit' : ''} ${preview?.canAccept ? `train-section--target train-section--target-${preview.kind}` : ''} ${preview && !preview.canAccept ? 'train-section--blocked' : ''} ${inspected ? 'train-section--inspected' : ''}`}
      onClick={activate}
      onDragOver={(event) => { if (preview?.canAccept) event.preventDefault(); }}
      onDrop={(event) => { event.preventDefault(); if (preview?.canAccept) onTarget(id); }}
      aria-label={`${isLoco ? 'Локомотив' : definition!.name}${preview ? `: ${preview.result}, ${preview.detail}` : ''}`}
    >
      {wagon && readout && (
        <svg
          className="range-overlay"
          viewBox={`0 ${-sectorArcY} 100 ${sectorArcY * 2}`}
          preserveAspectRatio="none"
          style={{
            '--aim-angle': `${wagon.aimAngle}deg`,
            '--range-size': `calc(min(100vw, 430px) * ${readout.range / 100})`,
            '--sector-height': `calc(min(100vw, 430px) * ${readout.range / 100 * 2 * Math.sin(sectorHalfRadians)})`,
          } as React.CSSProperties}
          aria-hidden="true"
        >
          <path d={sectorPath} />
        </svg>
      )}
      <img className="train-sprite" src={asset} alt="" draggable={false} />
      {!isLoco && (
        <span className="aim-indicator" style={{ '--aim-angle': `${wagon!.aimAngle}deg` } as React.CSSProperties}><i /></span>
      )}
      <span className="section-slots">
        {slots.map((slot, slotIndex) => (
          <Slot
            key={slotIndex}
            item={slot}
            fuel={isLoco}
            previewId={selectedId && preview?.canAccept && slotIndex === previewSlotIndex ? selectedId : undefined}
          />
        ))}
      </span>
      {wagon && readout && readout.efficiency < 1 && !wagon.slots.some(Boolean) && (
        <span className="empty-wagon-warning">НЕТ ОСТАНКОВ · {Math.round(readout.efficiency * 100)}%</span>
      )}
      {recipe && <span className="recipe-badge"><i>✦</i><b>{recipe.name}</b></span>}
    </button>
  );
}

function PlacementPreviewLayer({ game, side }: { game: GameState; side: 'left' | 'right' }) {
  const selected = game.selectedStorage === null ? null : game.storage[game.selectedStorage];
  if (!selected) return null;
  const sections: SectionId[] = ['locomotive', ...game.order];
  const positions = [19.125, 37.375, 55.625, 73.875];

  return (
    <div className="placement-preview-layer" aria-hidden="true">
      {sections.map((id, index) => {
        const preview = previewPlacement(game, selected, id);
        return (
          <span
            key={id}
            className={`placement-tag placement-tag--${preview.kind} placement-tag--side-${side}`}
            style={{ top: `${positions[index]}%` }}
          >
            <small>{preview.kicker}</small>
            <b>{preview.result}</b>
            <em>{preview.detail}</em>
            {preview.bonuses.map((bonus) => (
              <i key={bonus.tone} className={`placement-bonus placement-bonus--${bonus.tone}`}>
                <strong>{bonus.title}</strong>
                <span>{bonus.detail}</span>
              </i>
            ))}
          </span>
        );
      })}
    </div>
  );
}

function RecipeLedger({ game, onOpen }: { game: GameState; onOpen: () => void }) {
  if (!game.unlockedRecipes.length) return <span className="recipe-empty">РЕЦЕПТЫ: 0</span>;
  const visible = game.unlockedRecipes.slice(-2);
  const hiddenCount = game.unlockedRecipes.length - visible.length;
  return (
    <button className="recipe-summary" onClick={onOpen} aria-label={`Открыть рецепты: ${game.unlockedRecipes.length}`}>
      <small>РЕЦЕПТЫ</small>
      <span>
        {visible.map((id) => {
          const recipe = GAME_CONFIG.recipes.definitions[id];
          return (
            <i key={id}>
              <em><TrophyArt id={recipe.pair[0]} /><TrophyArt id={recipe.pair[1]} /></em>
              <b>{recipe.name}</b>
            </i>
          );
        })}
        {hiddenCount > 0 && <strong>+{hiddenCount}</strong>}
      </span>
    </button>
  );
}

function RecipeBookModal({ game, onClose }: { game: GameState; onClose: () => void }) {
  return (
    <div className="modal recipe-book-modal">
      <header>
        <span><small>БОЙ ПРИОСТАНОВЛЕН</small><h2>Открытые рецепты</h2><p>Соедините два останка в одном вагоне.</p></span>
        <button onClick={onClose} aria-label="Закрыть рецепты">×</button>
      </header>
      <div className="recipe-book-list">
        {game.unlockedRecipes.map((id: RecipeId) => {
          const recipe = GAME_CONFIG.recipes.definitions[id];
          return (
            <article key={id}>
              <div>
                <i><TrophyArt id={recipe.pair[0]} /></i>
                <em>+</em>
                <i><TrophyArt id={recipe.pair[1]} /></i>
              </div>
              <span>
                <small>РЕЦЕПТ</small>
                <b>{recipe.name}</b>
                <p>{recipe.effect}</p>
              </span>
            </article>
          );
        })}
      </div>
      <button className="primary-button" onClick={onClose}><span>ПРОДОЛЖИТЬ БОЙ</span><b>▶</b></button>
    </div>
  );
}

function SelectionDrawer({
  game,
  id,
  setGame,
}: {
  game: GameState;
  id: TrophyId;
  setGame: React.Dispatch<React.SetStateAction<GameState>>;
}) {
  const trophy = GAME_CONFIG.trophies.definitions[id];
  return (
    <aside className="selection-drawer" style={{ '--inspector-color': trophy.color } as React.CSSProperties}>
      <div className="selection-item">
        <span className="selection-item__art"><TrophyArt id={id} /></span>
        <span><small>ТРОФЕЙ</small><h2>{trophy.name}</h2><b>{trophy.effect}</b></span>
        <button onClick={() => setGame((current) => ({ ...current, selectedStorage: null }))} aria-label="Отменить выбор">×</button>
      </div>
      <p>{trophy.origin}</p>
    </aside>
  );
}

const TrophyStorage = memo(function TrophyStorage({
  game,
  setGame,
  onOpenRecipes,
}: {
  game: GameState;
  setGame: React.Dispatch<React.SetStateAction<GameState>>;
  onOpenRecipes: () => void;
}) {
  const selected = game.selectedStorage === null ? null : game.storage[game.selectedStorage];
  const incomingStorage = new Set(game.effects
    .filter((effect) => effect.kind === 'drop' && effect.targetStorageIndex !== undefined)
    .map((effect) => effect.targetStorageIndex));
  if (selected) return <SelectionDrawer game={game} id={selected} setGame={setGame} />;
  return (
    <section className={`storage ${game.overflow ? 'storage--overflow' : ''}`}>
      <header className="storage-header">
        <span><b>ТРОФЕИ</b><small>ТАП → ВАГОН ИЛИ ТОПКА</small></span>
        <RecipeLedger game={game} onOpen={onOpenRecipes} />
      </header>
      {game.overflow && (
        <div className="overflow-card">
          <TrophyArt id={game.overflow.id} />
          <b>ОСВОБОДИТЕ СЛОТ</b>
          <span>{game.overflow.remaining.toFixed(1)}</span>
        </div>
      )}
      <div className="storage-slots">
        {game.storage.map((id, index) => (
          <button
            key={index}
            className={`storage-slot ${incomingStorage.has(index) ? 'storage-slot--receiving' : ''}`}
            data-storage-index={index}
            onClick={() => setGame((current) => selectTrophy(current, index))}
            draggable={Boolean(id)}
            onDragStart={() => setGame((current) => ({ ...current, selectedStorage: index }))}
            aria-label={id ? `${GAME_CONFIG.trophies.definitions[id].name}: ${GAME_CONFIG.trophies.definitions[id].effect}` : 'Пустая ячейка'}
            style={id ? { '--trophy-color': GAME_CONFIG.trophies.definitions[id].color } as React.CSSProperties : undefined}
          >
            {id ? (
              <>
                <TrophyArt id={id} />
                <small>{GAME_CONFIG.trophies.definitions[id].short}</small>
              </>
            ) : <span>+</span>}
          </button>
        ))}
      </div>
    </section>
  );
}, (previous, next) => {
  const before = previous.game;
  const after = next.game;
  const sameStorage = before.storage.length === after.storage.length
    && before.storage.every((id, index) => id === after.storage[index]);
  const sameOverflow = before.overflow?.id === after.overflow?.id
    && before.overflow?.remaining === after.overflow?.remaining;
  const beforeDrops = before.effects
    .filter((effect) => effect.kind === 'drop')
    .map((effect) => effect.uid)
    .join(',');
  const afterDrops = after.effects
    .filter((effect) => effect.kind === 'drop')
    .map((effect) => effect.uid)
    .join(',');
  return previous.setGame === next.setGame
    && previous.onOpenRecipes === next.onOpenRecipes
    && before.selectedStorage === after.selectedStorage
    && before.unlockedRecipes === after.unlockedRecipes
    && sameStorage
    && sameOverflow
    && beforeDrops === afterDrops;
});

function StarConditions({ compact = false }: { compact?: boolean }) {
  const conditions = [
    { icon: '⚑', title: 'ФИНИШ', detail: 'ДОЕХАТЬ' },
    { icon: '▰', title: 'ГРУЗ', detail: `${GAME_CONFIG.meta.cargoStarThreshold}%+` },
    { icon: '◷', title: 'ВРЕМЯ', detail: `ДО ${formatTime(GAME_CONFIG.meta.targetTimeSec)}` },
  ];
  return (
    <div className={`star-conditions ${compact ? 'star-conditions--compact' : ''}`}>
      {conditions.map((condition) => (
        <span key={condition.title}><i>★</i><b>{condition.title}</b><small>{condition.icon} {condition.detail}</small></span>
      ))}
    </div>
  );
}

function Briefing({ game, setGame }: { game: GameState; setGame: React.Dispatch<React.SetStateAction<GameState>> }) {
  const variant = GAME_CONFIG.stageVariants[game.stageVariant];
  const [infoWagon, setInfoWagon] = useState<WagonId | null>(null);
  const positions = ['ГОЛОВА', 'ЦЕНТР', 'ХВОСТ'];
  const move = (index: number, direction: -1 | 1) => {
    const next = index + direction;
    if (next < 0 || next >= game.order.length) return;
    const order = [...game.order];
    [order[index], order[next]] = [order[next], order[index]];
    setGame(createInitialGame(order, game.seed));
  };

  return (
    <div className="modal briefing">
      <div className="brand"><small>THE</small><h1>NECRO <b>TRAIN</b></h1><span>ARMORED AFTERLIFE EXPRESS</span></div>
      <section className="mission-card">
        <small>МАРШРУТ 01 · {GAME_CONFIG.meta.chapter}</small>
        <h2>{GAME_CONFIG.meta.routeName}</h2>
        <StarConditions />
      </section>
      <section className="route-intel">
        <header><span>РАЗВЕДДАННЫЕ РЕЙСА</span><b>{variant.name}</b></header>
        <strong>{variant.intel}</strong>
        <p>{variant.description}</p>
      </section>
      <section className="formation-picker">
        <header><b>ПОРЯДОК СОСТАВА</b><small>Первый защищает голову, третий — хвост</small></header>
        {game.order.map((id, index) => {
          const wagon = GAME_CONFIG.wagons[id];
          return (
            <article key={id}>
              <button className="formation-info" onClick={() => setInfoWagon(id)} aria-label={`Подробнее: ${wagon.name}`}>
                <small>{index + 1} · {positions[index]}</small>
                <img src={wagon.sprite} alt="" />
                <span><b>{wagon.short}</b><em>{wagon.pattern.split(' · ')[0]}</em></span>
                <i>ⓘ</i>
              </button>
              <div>
                <button onClick={() => move(index, -1)} disabled={index === 0} aria-label="Поднять вагон">↑</button>
                <button onClick={() => move(index, 1)} disabled={index === game.order.length - 1} aria-label="Опустить вагон">↓</button>
              </div>
            </article>
          );
        })}
      </section>
      <button className="primary-button" onClick={() => setGame(startGame)}><span>НАЧАТЬ РЕЙС</span><b>▶</b></button>
      {infoWagon && (
        <BriefingWagonTooltip game={game} id={infoWagon} onClose={() => setInfoWagon(null)} />
      )}
    </div>
  );
}

function BriefingWagonTooltip({ game, id, onClose }: { game: GameState; id: WagonId; onClose: () => void }) {
  const wagon = game.wagons.find((candidate) => candidate.id === id)!;
  const definition = GAME_CONFIG.wagons[id];
  const readout = wagonReadout(game, wagon);
  const favorite = GAME_CONFIG.trophies.definitions[definition.favorite];
  return (
    <div className="briefing-tooltip-backdrop" onClick={onClose}>
      <aside className="briefing-wagon-tooltip" onClick={(event) => event.stopPropagation()} style={{ '--wagon-color': definition.color } as React.CSSProperties}>
        <button onClick={onClose} aria-label="Закрыть">×</button>
        <header><img src={definition.sprite} alt="" /><span><small>{definition.role}</small><b>{definition.name}</b><p>{definition.summary}</p></span></header>
        <strong>{definition.pattern}</strong>
        <div className="briefing-aim-preview">
          <svg viewBox="-52 -52 104 104" aria-hidden="true" style={{ rotate: `${definition.defaultAimAngle}deg` }}>
            <path d={`M 0 0 L 48 ${-Math.tan(definition.arcDegrees / 2 * Math.PI / 180) * 48} A 48 48 0 0 1 48 ${Math.tan(definition.arcDegrees / 2 * Math.PI / 180) * 48} Z`} />
          </svg>
          <span><small>НАПРАВЛЕНИЕ ПО УМОЛЧАНИЮ</small><b>{definition.defaultAimAngle === 90 ? 'В ХВОСТ' : definition.defaultAimAngle === 180 ? 'ЛЕВЫЙ БОРТ' : 'ПРАВЫЙ БОРТ'}</b></span>
        </div>
        <div className="wagon-stats">
          <span><small>УРОН</small><b>{readout.damage}</b></span>
          <span><small>ВЫСТРЕЛ</small><b>{readout.rate} С</b></span>
          <span><small>ДАЛЬНОСТЬ</small><b>{readout.range}</b></span>
          <span><small>ПОВОРОТ</small><b>{readout.turn}°/С</b></span>
        </div>
        <footer>★ {favorite.name}: <b>{favorite.effect} ×2</b></footer>
      </aside>
    </div>
  );
}

function PerkVisual({ id }: { id: PerkId }) {
  const recipe = (Object.keys(GAME_CONFIG.recipes.perkFor) as RecipeId[])
    .find((recipeId) => GAME_CONFIG.recipes.perkFor[recipeId] === id);
  if (recipe) {
    const pair = GAME_CONFIG.recipes.definitions[recipe].pair;
    return <i className="perk-art perk-art--recipe"><TrophyArt id={pair[0]} /><em>+</em><TrophyArt id={pair[1]} /></i>;
  }
  const trophyFor: Partial<Record<PerkId, TrophyId>> = {
    powerBone: 'bone',
    powerFang: 'fang',
    powerClaw: 'claw',
    powerEye: 'eye',
    powerHeart: 'heart',
    powerCarapace: 'carapace',
  };
  if (trophyFor[id]) return <i className="perk-art"><TrophyArt id={trophyFor[id]!} /></i>;
  const wagonFor: Partial<Record<PerkId, WagonId>> = {
    boostMortar: 'mortar',
    boostCoil: 'coil',
    boostHarpoon: 'harpoon',
    affinityMortarBone: 'mortar',
    affinityCoilEye: 'coil',
    affinityHarpoonFang: 'harpoon',
  };
  if (wagonFor[id]) return <i className="perk-art perk-art--wagon"><img src={GAME_CONFIG.wagons[wagonFor[id]!].sprite} alt="" /></i>;
  return <i>{GAME_CONFIG.progression.perks[id].icon}</i>;
}

function PerkModal({ game, setGame }: { game: GameState; setGame: React.Dispatch<React.SetStateAction<GameState>> }) {
  return (
    <div className="modal decision-modal">
      <div className="decision-emblem">✦<small>УРОВЕНЬ {game.level + 1}</small></div>
      <h2>Выберите усиление</h2>
      <p>{GAME_CONFIG.stageVariants[game.stageVariant].name} · бой остановлен</p>
      <div className="perk-list">
        {game.perkChoices.map((id: PerkId) => {
          const perk = GAME_CONFIG.progression.perks[id];
          return (
            <button key={id} onClick={() => setGame((current) => choosePerk(current, id))}>
              <PerkVisual id={id} />
              <span><small>{perk.tag}</small><b>{perk.name}</b><p>{perk.description}</p></span>
              <strong>›</strong>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PauseModal({ game, setGame }: { game: GameState; setGame: React.Dispatch<React.SetStateAction<GameState>> }) {
  return (
    <div className="modal pause-modal">
      <div className="decision-emblem">Ⅱ<small>ПАУЗА</small></div>
      <h2>Рейс приостановлен</h2>
      <button className="primary-button" onClick={() => setGame(togglePause)}>ПРОДОЛЖИТЬ <b>▶</b></button>
      <div className="debug-speed">
        <small>СКОРОСТЬ СИМУЛЯЦИИ</small>
        {[1, 2, 4, 8].map((speed) => (
          <button key={speed} className={game.debugSpeed === speed ? 'active' : ''} onClick={() => setGame((current) => ({ ...current, debugSpeed: speed }))}>×{speed}</button>
        ))}
      </div>
      <button className="secondary-button" onClick={() => setGame(createInitialGame(game.order))}>↻ НОВЫЙ ВАРИАНТ</button>
    </div>
  );
}

function EndModal({ game, setGame }: { game: GameState; setGame: React.Dispatch<React.SetStateAction<GameState>> }) {
  const victory = game.phase === 'victory';
  const cargoStar = game.cargo >= GAME_CONFIG.meta.cargoStarThreshold;
  const timeStar = game.elapsed <= GAME_CONFIG.meta.targetTimeSec;
  const earned = [victory, victory && cargoStar, victory && timeStar];
  return (
    <div className={`modal end-modal ${victory ? 'end-modal--victory' : ''}`}>
      <div className="end-skull">{victory ? '⚑' : '☠'}</div>
      <small>{victory ? 'СТАНЦИЯ ДОСТИГНУТА' : 'ГРУЗ УНИЧТОЖЕН'}</small>
      <h2>{victory ? 'Рейс завершён' : 'Пустошь победила'}</h2>
      <div className="result-stars">
        {['ФИНИШ', `ГРУЗ ${GAME_CONFIG.meta.cargoStarThreshold}%+`, `ВРЕМЯ ${formatTime(GAME_CONFIG.meta.targetTimeSec)}`].map((label, index) => (
          <span key={label} className={earned[index] ? 'on' : ''}><i>★</i><b>{label}</b></span>
        ))}
      </div>
      <div className="result-grid">
        <span><b>{formatTime(game.elapsed)}</b>время</span>
        <span><b>{Math.ceil(game.cargo)}%</b>груз</span>
        <span><b>{game.level}</b>перки</span>
        <span><b>{game.kills}</b>убито</span>
      </div>
      <button className="primary-button" onClick={() => setGame(createInitialGame(game.order))}>НОВЫЙ ВАРИАНТ <b>↻</b></button>
    </div>
  );
}

function WagonInspector({
  game,
  id,
  onClose,
}: {
  game: GameState;
  id: WagonId;
  onClose: () => void;
}) {
  const wagon = game.wagons.find((candidate) => candidate.id === id)!;
  const definition = GAME_CONFIG.wagons[id];
  const readout = wagonReadout(game, wagon);
  const favorite = GAME_CONFIG.trophies.definitions[definition.favorite];
  return (
    <aside className="wagon-inspector" style={{ '--wagon-color': definition.color } as React.CSSProperties}>
      <button onClick={onClose} aria-label="Закрыть">×</button>
      <header><small>{definition.role}</small><b>{definition.name}</b><p>{definition.summary}</p></header>
      <div className="wagon-stats">
        <span><small>УРОН</small><b>{readout.damage}</b></span>
        <span><small>ВЫСТРЕЛ</small><b>{readout.rate} С</b></span>
        <span><small>ДАЛЬНОСТЬ</small><b>{readout.range}</b></span>
        <span><small>ПОВОРОТ</small><b>{readout.turn}°/С</b></span>
      </div>
      <footer>
        <span>СЕКТОР {readout.arc}° · ЦЕЛЕЙ {readout.targets}</span>
        <b>★ {favorite.short}: {favorite.effect} ×2</b>
      </footer>
      {readout.efficiency < 1 && !wagon.slots.some(Boolean) && (
        <p className="wagon-efficiency-warning">Без останков: {Math.round(readout.efficiency * 100)}% урона</p>
      )}
    </aside>
  );
}

function cameraFor(game: GameState) {
  const wave = relevantThreat(game);
  if (!wave || (game.distance < wave.start && wave.start - game.distance > 650)) return { x: '0%', y: '0%', scale: 1.07 };
  if (wave.direction === 'left') return { x: '6%', y: '0%', scale: 1.07 };
  if (wave.direction === 'right') return { x: '-6%', y: '0%', scale: 1.07 };
  return { x: '0%', y: '-4%', scale: 1.07 };
}

function GameWorld({
  game,
  setGame,
  inspectedWagon,
  setInspectedWagon,
  onOpenRecipes,
}: {
  game: GameState;
  setGame: React.Dispatch<React.SetStateAction<GameState>>;
  inspectedWagon: WagonId | null;
  setInspectedWagon: React.Dispatch<React.SetStateAction<WagonId | null>>;
  onOpenRecipes: () => void;
}) {
  const selectedId = game.selectedStorage === null ? null : game.storage[game.selectedStorage];
  const placementThreat = relevantThreat(game);
  const placementTagSide = placementThreat?.direction === 'right' ? 'left' : 'right';
  const camera = cameraFor(game);
  const zone = speedZone(game.speed);
  const trackDuration = zone === 'red' ? 7.5 : zone === 'fast' ? 9 : zone === 'green' ? 11 : 15;
  const rumble = Math.round((0.35 + (game.speed - GAME_CONFIG.train.minSpeed)
    / (GAME_CONFIG.train.maxSpeed - GAME_CONFIG.train.minSpeed) * 0.65) * 10) / 10;

  const trainHit = game.locomotive.hit > 0 || game.wagons.some((wagon) => wagon.hit > 0);

  return (
    <>
      <main
        className={`world world--${zone} ${game.phase === 'running' ? 'world--moving' : 'world--paused'} ${trainHit ? 'world--train-hit' : ''} ${selectedId ? 'world--selecting' : ''} ${inspectedWagon ? 'world--inspecting-wagon' : ''}`}
        style={{
          '--track-duration': `${trackDuration}s`,
          '--rumble': rumble,
        } as React.CSSProperties}
      >
        <div className="camera-layer" style={{ transform: `translate(${camera.x}, ${camera.y}) scale(${camera.scale})` }}>
          <div className="world-background" />
          <div className="speed-lines" />
          <section className="battlefield">
            {game.enemies.map((enemy) => <Enemy key={enemy.uid} game={game} enemy={enemy} />)}
            <CombatEffects effects={game.effects} projectiles={game.projectiles} enemyProjectiles={game.enemyProjectiles} />
            <div className="train-column">
              <TrainSection
                game={game}
                id="locomotive"
                inspected={false}
                onTarget={(id) => setGame((current) => placeSelected(current, id))}
                onInspect={() => undefined}
              />
              {game.order.map((id) => (
                <TrainSection
                  key={id}
                  game={game}
                  id={id}
                  inspected={inspectedWagon === id}
                  onTarget={(target) => setGame((current) => placeSelected(current, target))}
                  onInspect={(target) => setInspectedWagon((current) => current === target ? null : target)}
                />
              ))}
            </div>
          </section>
        </div>
        <header className="hud">
          <button className="pause-button" onClick={() => setGame(togglePause)} aria-label="Пауза">Ⅱ</button>
          <CargoBar game={game} />
          <div className="level-chip"><small>УР.</small><b>{game.level + 1}</b><i><em style={{ width: pct(game.xp, game.xpMax) }} /></i></div>
        </header>
        <SpeedDial game={game} />
        <ArrivalForecast game={game} />
        <ThreatIndicator game={game} setGame={setGame} />
        <RouteScale game={game} />
        {selectedId && <PlacementPreviewLayer game={game} side={placementTagSide} />}
        {game.messageTime > 0 && <div className="game-message">{game.message}</div>}
        <div className="distance-readout"><b>{Math.round(game.distance / 100) / 10}</b><span>/ {game.totalDistance / 1000} КМ</span><small>{formatTime(game.elapsed)}</small></div>
        <button
          type="button"
          className={`auto-combat-toggle ${game.autoCombatEnabled ? 'auto-combat-toggle--on' : ''}`}
          aria-label={`Автобой ${game.autoCombatEnabled ? 'включён' : 'выключен'}`}
          aria-pressed={game.autoCombatEnabled}
          onClick={() => setGame(toggleAutoCombat)}
        >
          <i />
          <span>AUTO</span>
        </button>
        {inspectedWagon && !selectedId && (
          <WagonInspector game={game} id={inspectedWagon} onClose={() => setInspectedWagon(null)} />
        )}
      </main>
      <TrophyStorage game={game} setGame={setGame} onOpenRecipes={onOpenRecipes} />
    </>
  );
}

export default function App() {
  const [game, setGame] = useState<GameState>(() => createInitialGame());
  const [inspectedWagon, setInspectedWagon] = useState<WagonId | null>(null);
  const [recipeBookOpen, setRecipeBookOpen] = useState(false);
  const gameRef = useRef(game);
  const lastHapticImpact = useRef(0);
  gameRef.current = game;

  useEffect(() => {
    let previous = performance.now();
    let accumulator = 0;
    let frame = 0;
    const update = (now: number) => {
      accumulator += Math.min(now - previous, GAME_CONFIG.runtime.maxStepSec * 1000);
      previous = now;
      if (accumulator >= GAME_CONFIG.runtime.tickMs) {
        const dt = accumulator / 1000;
        accumulator %= GAME_CONFIG.runtime.tickMs;
        setGame((current) => stepGame(current, dt));
      }
      frame = window.requestAnimationFrame(update);
    };
    frame = window.requestAnimationFrame(update);
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    window.__NECRO_TRAIN__ = {
      getState: () => gameRef.current,
      restart: () => {
        setInspectedWagon(null);
        setGame(createInitialGame(gameRef.current.order));
      },
      setSpeed: (value) => setGame((current) => ({
        ...current,
        debugSpeed: clamp(value, GAME_CONFIG.runtime.debugSpeedMin, GAME_CONFIG.runtime.debugSpeedMax),
      })),
      jumpTo: (distance) => setGame((current) => ({ ...current, distance: clamp(distance, 0, current.totalDistance - 1) })),
    };
    return () => { delete window.__NECRO_TRAIN__; };
  }, []);

  useEffect(() => {
    if (game.selectedStorage !== null) setInspectedWagon(null);
  }, [game.selectedStorage]);

  useEffect(() => {
    const newestImpact = game.effects.reduce((latest, effect) =>
      effect.kind === 'trainImpact' ? Math.max(latest, effect.uid) : latest, 0);
    if (newestImpact <= lastHapticImpact.current) return;
    lastHapticImpact.current = newestImpact;
    navigator.vibrate?.([18, 20, 28]);
  }, [game.effects]);

  const openRecipes = useCallback(() => {
    setGame((current) => current.phase === 'running' ? togglePause(current) : current);
    setRecipeBookOpen(true);
  }, []);

  const overlay = useMemo(() => {
    if (recipeBookOpen) {
      return <RecipeBookModal game={game} onClose={() => {
        setRecipeBookOpen(false);
        setGame((current) => current.phase === 'paused' ? togglePause(current) : current);
      }} />;
    }
    if (game.phase === 'briefing') return <Briefing game={game} setGame={setGame} />;
    if (game.phase === 'perk') return <PerkModal game={game} setGame={setGame} />;
    if (game.phase === 'paused') return <PauseModal game={game} setGame={setGame} />;
    if (game.phase === 'victory' || game.phase === 'defeat') return <EndModal game={game} setGame={setGame} />;
    return null;
  }, [game, recipeBookOpen]);

  const cancelPlacementOnBlankTap = (event: React.PointerEvent<HTMLDivElement>) => {
    if (game.selectedStorage === null || event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, a, input, select, textarea, [role="button"]')) return;
    setGame((current) => current.selectedStorage === null
      ? current
      : { ...current, selectedStorage: null });
  };

  return (
    <div className="app-shell">
      <div
        className={`game-frame ${game.selectedStorage !== null ? 'game-frame--placing' : ''}`}
        onPointerDown={cancelPlacementOnBlankTap}
      >
        <GameWorld
          game={game}
          setGame={setGame}
          inspectedWagon={inspectedWagon}
          setInspectedWagon={setInspectedWagon}
          onOpenRecipes={openRecipes}
        />
        <LootDropLayer game={game} />
        {overlay}
      </div>
    </div>
  );
}

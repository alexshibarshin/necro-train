import { useEffect, useMemo, useRef, useState } from 'react';
import { GAME_CONFIG } from './config';
import {
  activeRecipe,
  choosePerk,
  createInitialGame,
  currentThreat,
  directionLabel,
  directionSymbol,
  enemyPosition,
  placeSelected,
  previewPlacement,
  relevantThreat,
  selectTrophy,
  speedZone,
  startGame,
  stepGame,
  togglePause,
} from './game/engine';
import type { CombatFx, EnemyState, GameState, PerkId, SectionId, TrophyId, WagonId, WagonState } from './game/types';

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
      <span className={`mechanic-slot mechanic-slot--preview ${fuel ? 'mechanic-slot--fuel' : ''}`} style={{ '--slot-color': trophy.color } as React.CSSProperties}>
        <TrophyArt id={previewId} />
      </span>
    );
  }
  if (!item) return <span className={`mechanic-slot mechanic-slot--empty ${fuel ? 'mechanic-slot--fuel' : ''}`}><i>+</i></span>;
  const trophy = GAME_CONFIG.trophies.definitions[item.id];
  return (
    <span
      className={`mechanic-slot ${fuel ? 'mechanic-slot--fuel' : ''}`}
      style={{ '--slot-color': trophy.color, '--remaining': pct(item.remaining, item.max) } as React.CSSProperties}
    >
      <TrophyArt id={item.id} />
      <b>{Math.ceil(item.remaining)}</b>
    </span>
  );
}

function CargoBar({ game }: { game: GameState }) {
  return (
    <div className={`cargo-bar ${game.cargo < 35 ? 'cargo-bar--danger' : ''}`}>
      <span className="cargo-icon">▰</span>
      <div><small>СОХРАННОСТЬ ГРУЗА</small><i><em style={{ width: pct(game.cargo, game.maxCargo) }} /></i></div>
      <b>{Math.ceil(game.cargo)}%</b>
    </div>
  );
}

function Speedometer({ game }: { game: GameState }) {
  const speedPct = clamp(
    (game.speed - GAME_CONFIG.train.minSpeed) / (GAME_CONFIG.train.maxSpeed - GAME_CONFIG.train.minSpeed),
    0,
    1,
  );
  const rotation = -100 + speedPct * 200;
  const zone = speedZone(game.speed);
  const status = zone === 'green'
    ? 'БЫСТРО И БЕЗОПАСНО'
    : zone === 'red'
      ? `ГРУЗ −${GAME_CONFIG.train.overspeedCargoDamagePerSec}/С`
      : zone === 'fast'
        ? 'ПОЧТИ КРАСНАЯ'
        : 'УГРОЗА ДОЛЬШЕ';

  return (
    <div className={`speedometer speedometer--${zone}`}>
      <div className="speedometer-arc">
        <span className="speed-tick speed-tick--a">42</span>
        <span className="speed-tick speed-tick--b">63</span>
        <span className="speed-tick speed-tick--c">82</span>
      </div>
      <i className="speed-needle" style={{ transform: `translateX(-50%) rotate(${rotation}deg)` }} />
      <div className="speed-hub" />
      <b>{Math.round(game.speed)}</b>
      <small>{status}</small>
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
      {GAME_CONFIG.routeWaves.map((wave) => {
        const bottom = wave.start / game.totalDistance * 100;
        const height = (wave.end - wave.start) / game.totalDistance * 100;
        const isActive = active?.name === wave.name;
        const passed = game.distance > wave.end;
        return (
          <span
            key={wave.name}
            className={`route-wave ${isActive ? 'route-wave--active' : ''} ${passed ? 'route-wave--passed' : ''}`}
            style={{
              bottom: `${bottom}%`,
              height: `${height}%`,
              '--event-color': GAME_CONFIG.trophies.definitions[wave.trophy].color,
            } as React.CSSProperties}
            title={`${wave.name}: ${directionLabel(wave.direction)}`}
          >
            <i>{directionSymbol(wave.direction)}</i>
          </span>
        );
      })}
      {GAME_CONFIG.route.supplies.map((supply, index) => (
        <span
          key={`${supply.distance}-${supply.trophy}`}
          className={`route-supply ${game.claimedSupplies.includes(index) ? 'route-supply--claimed' : ''}`}
          style={{
            bottom: `${supply.distance / game.totalDistance * 100}%`,
            '--event-color': GAME_CONFIG.trophies.definitions[supply.trophy].color,
          } as React.CSSProperties}
          title={`Тайник: ${GAME_CONFIG.trophies.definitions[supply.trophy].name}`}
        >
          {GAME_CONFIG.trophies.definitions[supply.trophy].symbol}
        </span>
      ))}
      <div className="route-train" style={{ bottom: `${Math.min(96, progress * 100)}%` }}>♨</div>
      <small>{Math.max(0, Math.ceil((game.totalDistance - game.distance) / 100) / 10)} КМ</small>
    </aside>
  );
}

function ThreatBanner({ game }: { game: GameState }) {
  const wave = relevantThreat(game);
  if (!wave) return null;
  const active = game.distance >= wave.start && game.distance <= wave.end;
  const meters = active ? wave.end - game.distance : wave.start - game.distance;
  if (!active && meters > 520) return null;
  return (
    <div className={`threat-banner threat-banner--${wave.direction} ${active ? 'threat-banner--active' : ''}`}>
      <i>{directionSymbol(wave.direction)}</i>
      <span>
        <small>{active ? `ВЫЕХАТЬ ЧЕРЕЗ ${Math.ceil(meters)} М` : `АТАКА ЧЕРЕЗ ${Math.ceil(meters)} М`}</small>
        <b>{wave.name}</b>
      </span>
      <em>{active ? 'ОПАСНАЯ ЗОНА' : directionLabel(wave.direction)}</em>
    </div>
  );
}

function Enemy({ game, enemy }: { game: GameState; enemy: EnemyState }) {
  const definition = GAME_CONFIG.enemies[enemy.kind];
  const position = enemyPosition(game, enemy);
  return (
    <div
      className={`enemy enemy--${enemy.kind} enemy--${enemy.direction} ${enemy.hit > 0 ? 'enemy--hit' : ''} ${enemy.attached ? 'enemy--attached' : ''}`}
      style={{ left: `${position.x}%`, top: `${position.y}%`, '--runner-delay': `${-(enemy.uid % 7) * 0.08}s` } as React.CSSProperties}
    >
      <div className="enemy-hp"><i style={{ width: pct(enemy.hp, enemy.maxHp) }} /></div>
      {enemy.carrier && <span className="carrier"><TrophyArt id={enemy.trophy} /></span>}
      <img src={definition.sprite} alt={definition.name} draggable={false} />
    </div>
  );
}

function CombatEffects({ effects }: { effects: CombatFx[] }) {
  const shots = effects.filter((effect) => effect.fromX !== undefined && effect.fromY !== undefined);
  return (
    <>
      <svg className="shot-layer" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {shots.map((effect) => (
          <line
            key={effect.uid}
            className={`shot-line shot-line--${effect.kind}`}
            x1={effect.fromX}
            y1={effect.fromY}
            x2={effect.x}
            y2={effect.y}
            style={{ '--fx-color': effect.color } as React.CSSProperties}
          />
        ))}
      </svg>
      {effects.map((effect) => (
        <span
          key={effect.uid}
          className={`combat-fx combat-fx--${effect.kind}`}
          style={{ left: `${effect.x}%`, top: `${effect.y}%`, '--fx-color': effect.color } as React.CSSProperties}
        >
          {effect.kind === 'drop' ? effect.label : effect.kind === 'coil' ? 'ϟ' : effect.kind === 'mortar' ? '✹' : effect.kind === 'harpoon' ? '⌁' : '✦'}
          {effect.label && effect.kind !== 'drop' && <b>{effect.label}</b>}
        </span>
      ))}
    </>
  );
}

function TrainSection({
  game,
  id,
  tagSide,
  onTarget,
}: {
  game: GameState;
  id: SectionId;
  tagSide: 'left' | 'right';
  onTarget: (id: SectionId) => void;
}) {
  const isLoco = id === 'locomotive';
  const data = isLoco ? game.locomotive : game.wagons.find((wagon) => wagon.id === id)!;
  const definition = isLoco ? null : GAME_CONFIG.wagons[id];
  const asset = isLoco ? GAME_CONFIG.assets.locomotive : definition!.sprite;
  const slots = isLoco ? game.fuels : (data as WagonState).slots;
  const selectedId = game.selectedStorage === null ? null : game.storage[game.selectedStorage];
  const preview = selectedId ? previewPlacement(game, selectedId, id) : null;
  const emptyIndex = slots.indexOf(null);
  const recipe = isLoco ? null : activeRecipe(game, data as WagonState);
  const profile = isLoco
    ? '♨ 2 ТОПКИ'
    : definition!.directions.map((direction) => directionSymbol(direction)).join(' ');

  return (
    <button
      className={`train-section train-section--${id} ${data.hit > 0 ? 'train-section--hit' : ''} ${preview?.canAccept ? `train-section--target train-section--target-${preview.kind}` : ''} ${preview && !preview.canAccept ? 'train-section--blocked' : ''}`}
      onClick={() => preview?.canAccept && onTarget(id)}
      onDragOver={(event) => { if (preview?.canAccept) event.preventDefault(); }}
      onDrop={(event) => { event.preventDefault(); if (preview?.canAccept) onTarget(id); }}
      aria-label={`${isLoco ? 'Локомотив' : definition!.name}${preview ? `: ${preview.result}, ${preview.detail}` : ''}`}
    >
      <img className="train-sprite" src={asset} alt="" draggable={false} />
      <span className="section-name">{isLoco ? 'ЛОКОМОТИВ' : definition!.short}</span>
      <span className="section-profile">{profile}</span>
      <span className="section-slots">
        {slots.map((slot, slotIndex) => (
          <Slot
            key={slotIndex}
            item={slot}
            fuel={isLoco}
            previewId={selectedId && preview?.canAccept && slotIndex === emptyIndex ? selectedId : undefined}
          />
        ))}
      </span>
      {recipe && <span className="recipe-badge"><i>✦</i><b>{recipe.name}</b></span>}
      {preview && (
        <span className={`placement-tag placement-tag--${preview.kind} placement-tag--${tagSide}`}>
          <small>{preview.kicker}</small>
          <b>{preview.result}</b>
          <em>{preview.detail}</em>
        </span>
      )}
    </button>
  );
}

function RecipeLedger({ game }: { game: GameState }) {
  if (!game.unlockedRecipes.length) return <span className="recipe-empty">РЕЦЕПТЫ ОТКРОЮТСЯ ЧЕРЕЗ ПЕРКИ</span>;
  return (
    <div className="recipe-ledger">
      {game.unlockedRecipes.map((id) => {
        const recipe = GAME_CONFIG.recipes.definitions[id];
        return (
          <span key={id} title={`${recipe.name}: ${recipe.effect}`}>
            {recipe.pair.map((trophyId) => <i key={trophyId} style={{ '--chip-color': GAME_CONFIG.trophies.definitions[trophyId].color } as React.CSSProperties}>{GAME_CONFIG.trophies.definitions[trophyId].symbol}</i>)}
            <b>{recipe.name}</b>
          </span>
        );
      })}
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
        <span><small>ВЫБРАН ТРОФЕЙ</small><h2>{trophy.name}</h2><b>{trophy.effect}</b></span>
        <button onClick={() => setGame((current) => ({ ...current, selectedStorage: null }))} aria-label="Отменить выбор">×</button>
      </div>
      <RecipeLedger game={game} />
      <p>ТАПНИТЕ ПОДСВЕЧЕННУЮ СЕКЦИЮ · ВРЕМЯ ЗАМЕДЛЕНО</p>
    </aside>
  );
}

function TrophyStorage({ game, setGame }: { game: GameState; setGame: React.Dispatch<React.SetStateAction<GameState>> }) {
  const selected = game.selectedStorage === null ? null : game.storage[game.selectedStorage];
  if (selected) return <SelectionDrawer game={game} id={selected} setGame={setGame} />;
  return (
    <section className={`storage ${game.overflow ? 'storage--overflow' : ''}`}>
      <header className="storage-header">
        <span><b>ТРОФЕИ</b><RecipeLedger game={game} /></span>
        <div className="fragment-row">
          {GAME_CONFIG.trophies.order.map((id) => (
            <i key={id} style={{ '--fragment-color': GAME_CONFIG.trophies.definitions[id].color } as React.CSSProperties}>
              {GAME_CONFIG.trophies.definitions[id].symbol} {game.fragments[id]}/{GAME_CONFIG.trophies.fragmentThreshold}
            </i>
          ))}
        </div>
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
            className="storage-slot"
            onClick={() => setGame((current) => selectTrophy(current, index))}
            draggable={Boolean(id)}
            onDragStart={() => setGame((current) => ({ ...current, selectedStorage: index }))}
            aria-label={id ? `${GAME_CONFIG.trophies.definitions[id].name}: ${GAME_CONFIG.trophies.definitions[id].effect}` : 'Пустая ячейка'}
            style={id ? { '--trophy-color': GAME_CONFIG.trophies.definitions[id].color } as React.CSSProperties : undefined}
          >
            {id ? (
              <>
                <TrophyArt id={id} />
                <small>{GAME_CONFIG.trophies.definitions[id].effect}</small>
              </>
            ) : <span>+</span>}
          </button>
        ))}
      </div>
    </section>
  );
}

function Briefing({ game, setGame }: { game: GameState; setGame: React.Dispatch<React.SetStateAction<GameState>> }) {
  const move = (index: number) => {
    if (index <= 0) return;
    const order = [...game.order];
    [order[index - 1], order[index]] = [order[index], order[index - 1]];
    setGame(createInitialGame(order));
  };
  return (
    <div className="modal briefing">
      <div className="brand"><small>THE</small><h1>NECRO <b>TRAIN</b></h1><span>ARMORED AFTERLIFE EXPRESS</span></div>
      <div className="briefing-hero"><div className="sun-disc" /><img src={GAME_CONFIG.assets.locomotive} alt="Некропоезд" /></div>
      <div className="mission-card">
        <small>МАРШРУТ 01 · {GAME_CONFIG.meta.chapter}</small>
        <h2>{GAME_CONFIG.meta.routeName}</h2>
        <p>Довезите груз. Зелёная скорость сокращает угрозы. Красная — ещё быстрее, но повреждает груз.</p>
        <div className="briefing-goals"><span>▰ <b>ГРУЗ</b><small>70% ДЛЯ ЗВЕЗДЫ</small></span><span>◷ <b>ВРЕМЯ</b><small>{formatTime(GAME_CONFIG.meta.targetTimeSec)} ДЛЯ ЗВЕЗДЫ</small></span></div>
      </div>
      <div className="formation-picker">
        <small>ПОРЯДОК СОСТАВА · ПОДНИМИТЕ ВАГОН СТРЕЛКОЙ</small>
        {game.order.map((id, index) => (
          <button key={id} onClick={() => move(index)}>
            <img src={GAME_CONFIG.wagons[id].sprite} alt="" />
            <span><b>{index + 1}. {GAME_CONFIG.wagons[id].short}</b><i>{GAME_CONFIG.wagons[id].role} · {GAME_CONFIG.wagons[id].directions.map(directionSymbol).join(' ')}</i></span>
            {index > 0 && <strong>↑</strong>}
          </button>
        ))}
      </div>
      <button className="primary-button" onClick={() => setGame(startGame)}><span>НАЧАТЬ РЕЙС</span><b>▶</b></button>
    </div>
  );
}

function PerkModal({ game, setGame }: { game: GameState; setGame: React.Dispatch<React.SetStateAction<GameState>> }) {
  return (
    <div className="modal decision-modal">
      <div className="decision-emblem">✦<small>УРОВЕНЬ {game.level + 1}</small></div>
      <h2>Выберите одно усиление</h2>
      <p>Бой полностью остановлен.</p>
      <div className="perk-list">
        {game.perkChoices.map((id: PerkId) => {
          const perk = GAME_CONFIG.progression.perks[id];
          return (
            <button key={id} onClick={() => setGame((current) => choosePerk(current, id))}>
              <i>{perk.icon}</i>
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
      <button className="secondary-button" onClick={() => setGame(createInitialGame(game.order))}>↻ НАЧАТЬ ЗАНОВО</button>
    </div>
  );
}

function EndModal({ game, setGame }: { game: GameState; setGame: React.Dispatch<React.SetStateAction<GameState>> }) {
  const victory = game.phase === 'victory';
  const cargoStar = game.cargo >= GAME_CONFIG.meta.cargoStarThreshold;
  const timeStar = game.elapsed <= GAME_CONFIG.meta.targetTimeSec;
  const stars = victory ? 1 + Number(cargoStar) + Number(timeStar) : 0;
  return (
    <div className={`modal end-modal ${victory ? 'end-modal--victory' : ''}`}>
      <div className="end-skull">{victory ? '⚑' : '☠'}</div>
      <small>{victory ? 'СТАНЦИЯ ДОСТИГНУТА' : 'ГРУЗ УНИЧТОЖЕН'}</small>
      <h2>{victory ? 'Рейс завершён' : 'Пустошь победила'}</h2>
      <div className="stars">{[0, 1, 2].map((index) => <span key={index} className={index < stars ? 'on' : ''}>★</span>)}</div>
      <div className="result-grid">
        <span><b>{formatTime(game.elapsed)}</b>время</span>
        <span><b>{Math.ceil(game.cargo)}%</b>груз</span>
        <span><b>{game.kills}</b>убито</span>
        <span><b>{game.trophiesCollected}</b>трофеи</span>
      </div>
      <button className="primary-button" onClick={() => setGame(createInitialGame(game.order))}>ЕЩЁ ОДИН РЕЙС <b>↻</b></button>
    </div>
  );
}

function cameraFor(game: GameState) {
  const wave = relevantThreat(game);
  if (!wave || (game.distance < wave.start && wave.start - game.distance > 520)) return { x: '0%', y: '0%', scale: 1 };
  if (wave.direction === 'left') return { x: '8%', y: '0%', scale: 1 };
  if (wave.direction === 'right') return { x: '-8%', y: '0%', scale: 1 };
  if (wave.direction === 'front') return { x: '0%', y: '5%', scale: 0.95 };
  return { x: '0%', y: '-4%', scale: 0.95 };
}

function GameWorld({ game, setGame }: { game: GameState; setGame: React.Dispatch<React.SetStateAction<GameState>> }) {
  const selectedId = game.selectedStorage === null ? null : game.storage[game.selectedStorage];
  const placementThreat = relevantThreat(game);
  const placementTagSide = placementThreat?.direction === 'left' ? 'left' : 'right';
  const camera = cameraFor(game);
  const zone = speedZone(game.speed);
  const trackShift = (game.distance * 1.55) % 836;
  const rumble = 0.35 + (game.speed - GAME_CONFIG.train.minSpeed) / (GAME_CONFIG.train.maxSpeed - GAME_CONFIG.train.minSpeed) * 0.65;

  return (
    <>
      <main
        className={`world world--${zone} ${selectedId ? 'world--selecting' : ''}`}
        style={{
          '--track-shift': `${trackShift}px`,
          '--camera-x': camera.x,
          '--camera-y': camera.y,
          '--camera-scale': camera.scale,
          '--rumble': rumble,
        } as React.CSSProperties}
      >
        <div className="world-background" />
        <div className="speed-lines" />
        <RouteScale game={game} />
        <header className="hud">
          <button className="pause-button" onClick={() => setGame(togglePause)} aria-label="Пауза">Ⅱ</button>
          <CargoBar game={game} />
          <div className="level-chip"><small>УР.</small><b>{game.level + 1}</b><i><em style={{ width: pct(game.xp, game.xpMax) }} /></i></div>
        </header>
        <Speedometer game={game} />
        <ThreatBanner game={game} />
        <section
          className="battlefield"
          style={{
            transform: `translate(${camera.x}, ${camera.y}) scale(${camera.scale})`,
          }}
        >
          {game.enemies.map((enemy) => <Enemy key={enemy.uid} game={game} enemy={enemy} />)}
          <CombatEffects effects={game.effects} />
          <div className="train-column">
            <TrainSection game={game} id="locomotive" tagSide={placementTagSide} onTarget={(id) => setGame((current) => placeSelected(current, id))} />
            {game.order.map((id) => (
              <TrainSection key={id} game={game} id={id} tagSide={placementTagSide} onTarget={(target) => setGame((current) => placeSelected(current, target))} />
            ))}
          </div>
        </section>
        {game.messageTime > 0 && <div className="game-message">{game.message}</div>}
        <div className="distance-readout"><b>{Math.round(game.distance).toLocaleString('ru-RU')}</b><span>/ {Math.round(game.totalDistance).toLocaleString('ru-RU')} М</span><small>{formatTime(game.elapsed)}</small></div>
      </main>
      <TrophyStorage game={game} setGame={setGame} />
    </>
  );
}

export default function App() {
  const [game, setGame] = useState<GameState>(() => createInitialGame());
  const gameRef = useRef(game);
  gameRef.current = game;

  useEffect(() => {
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = (now - previous) / 1000;
      previous = now;
      setGame((current) => stepGame(current, dt));
    }, GAME_CONFIG.runtime.tickMs);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    window.__NECRO_TRAIN__ = {
      getState: () => gameRef.current,
      restart: () => setGame(createInitialGame(gameRef.current.order)),
      setSpeed: (value) => setGame((current) => ({ ...current, debugSpeed: clamp(value, GAME_CONFIG.runtime.debugSpeedMin, GAME_CONFIG.runtime.debugSpeedMax) })),
      jumpTo: (distance) => setGame((current) => ({ ...current, distance: clamp(distance, 0, current.totalDistance - 1) })),
    };
    return () => { delete window.__NECRO_TRAIN__; };
  }, []);

  const overlay = useMemo(() => {
    if (game.phase === 'briefing') return <Briefing game={game} setGame={setGame} />;
    if (game.phase === 'perk') return <PerkModal game={game} setGame={setGame} />;
    if (game.phase === 'paused') return <PauseModal game={game} setGame={setGame} />;
    if (game.phase === 'victory' || game.phase === 'defeat') return <EndModal game={game} setGame={setGame} />;
    return null;
  }, [game]);

  return (
    <div className="app-shell">
      <div className={`game-frame ${game.selectedStorage !== null ? 'game-frame--inspecting' : ''}`}>
        <GameWorld game={game} setGame={setGame} />
        {overlay}
      </div>
    </div>
  );
}

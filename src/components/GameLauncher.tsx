import { useState } from 'react';
import { FEATURED, FEATURED_IDS } from '../games/featured';
import {
  Bluetooth,
  BluetoothConnected,
  Maximize2,
  Minimize2,
  Play,
  Settings2,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useFullscreen } from '../core/fullscreen';
import { trainerStore } from '../core/trainerStore';
import type {
  ConnectionState,
  GameId,
  GameMeta,
  GameRecord,
  RiderProfile,
  TelemetrySnapshot,
} from '../core/types';

type Tab = 'featured' | 'mini';
type CategoryFilter = 'all' | 'arcade' | 'christmas';

const TAB_KEY = 'htg_hub_tab_v1';

function loadTab(): Tab {
  try {
    return localStorage.getItem(TAB_KEY) === 'mini' ? 'mini' : 'featured';
  } catch {
    return 'featured';
  }
}

const CHRISTMAS_IDS: ReadonlySet<GameId> = new Set(['etoilenoel', 'bouleaneige', 'santarush']);

interface GameLauncherProps {
  games: GameMeta[];
  records: Partial<Record<GameId, GameRecord>>;
  telemetry: TelemetrySnapshot;
  profile: RiderProfile;
  connectionState: ConnectionState;
  onLaunchGame: (id: GameId) => void;
  onOpenTrainerModal: () => void;
}
export function GameLauncher({
  games: allGames,
  records,
  telemetry,
  profile,
  connectionState,
  onLaunchGame,
  onOpenTrainerModal,
}: GameLauncherProps) {
  const isConnected = connectionState === 'connected';
  const games = allGames.filter((g) => !FEATURED_IDS.has(g.id));
  const [tab, setTab] = useState<Tab>(loadTab);
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const fullscreen = useFullscreen();

  const christmasCount = games.filter((g) => CHRISTMAS_IDS.has(g.id)).length;
  const arcadeCount = games.length - christmasCount;
  const visibleGames =
    filter === 'christmas'
      ? games.filter((g) => CHRISTMAS_IDS.has(g.id))
      : filter === 'arcade'
        ? games.filter((g) => !CHRISTMAS_IDS.has(g.id))
        : games;

  const openTab = (next: Tab) => {
    setTab(next);
    try {
      localStorage.setItem(TAB_KEY, next);
    } catch {
      // stockage indisponible : l'onglet n'est pas mémorisé
    }
  };

  return (
    <div className="hub-page">
      <header className="hub-header">
        <div className="hub-header-inner">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">W</div>
            <div>
              <div className="brand-name">Home Trainer Games</div>
              <div className="brand-sub">Arcade 3D · Web Bluetooth FTMS</div>
            </div>
          </div>

          <div className="header-controls">
            <div className="telemetry-strip" aria-label="Télémétrie en direct">
              <div className="telemetry-metric">
                <strong className="mono">{telemetry.power}</strong>
                <span>W</span>
              </div>
              <div className="telemetry-metric">
                <strong className="mono">{telemetry.cadence}</strong>
                <span>RPM</span>
              </div>
              <div className="telemetry-metric">
                <strong className="mono">{profile.ftp}</strong>
                <span>FTP</span>
              </div>
            </div>

            <button
              type="button"
              id="btn-connect-trainer"
              className={`btn ${isConnected ? 'btn-connected' : 'btn-primary'}`}
              onClick={onOpenTrainerModal}
            >
              {isConnected ? <BluetoothConnected size={16} /> : <Bluetooth size={16} />}
              <span className="connect-label-full">
                {isConnected ? telemetry.deviceName || 'Direto XR-T' : 'Connecter Direto XR-T'}
              </span>
              <span className="connect-label-short">
                {isConnected ? 'OK' : 'FTMS'}
              </span>
            </button>

            <button
              type="button"
              className="btn btn-icon"
              title="Paramètres FTP & Résistance"
              aria-label="Paramètres FTP et résistance"
              onClick={onOpenTrainerModal}
            >
              <Settings2 size={17} />
            </button>

            <button
              type="button"
              className="btn btn-icon"
              title={profile.soundEnabled ? 'Couper le son' : 'Activer le son'}
              aria-label={profile.soundEnabled ? 'Couper le son' : 'Activer le son'}
              onClick={() => trainerStore.updateProfile({ soundEnabled: !profile.soundEnabled })}
            >
              {profile.soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
            </button>

            {fullscreen.supported && (
              <button
                type="button"
                className="btn btn-icon"
                title={fullscreen.active ? 'Quitter le plein écran' : 'Plein écran'}
                aria-label={fullscreen.active ? 'Quitter le plein écran' : 'Passer en plein écran'}
                onClick={fullscreen.toggle}
              >
                {fullscreen.active ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="hub-main">
        <div className="hub-top-bar">
          <h1 className="visually-hidden">Choisis ton jeu</h1>
          <div className="hub-tabs" role="group" aria-label="Type de jeux">
            <button type="button" id="tab-featured" aria-pressed={tab === 'featured'} onClick={() => openTab('featured')}>
              Grands jeux
            </button>
            <button type="button" id="tab-mini" aria-pressed={tab === 'mini'} onClick={() => openTab('mini')}>
              Mini games
            </button>
          </div>

          {tab === 'mini' && <nav className="filter-row" aria-label="Filtrer les jeux">
            <button
              type="button"
              className={`filter-chip ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              Tous ({games.length})
            </button>
            <button
              type="button"
              className={`filter-chip ${filter === 'arcade' ? 'active' : ''}`}
              onClick={() => setFilter('arcade')}
            >
              ⚡ Arcade ({arcadeCount})
            </button>
            <button
              type="button"
              className={`filter-chip ${filter === 'christmas' ? 'active' : ''}`}
              onClick={() => setFilter('christmas')}
            >
              🎄 Noël ({christmasCount})
            </button>
          </nav>}
        </div>

        {tab === 'featured' && (
          <section className="featured-grid" aria-label="Grands jeux">
            {FEATURED.map((item) => {
              const ready = allGames.find((g) => g.id === item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  id={`btn-play-${item.id}`}
                  className="featured-card"
                  disabled={!ready}
                  onClick={() => onLaunchGame(item.id)}
                >
                  <span className="featured-art" style={{ background: item.backdrop }}>
                    {ready?.previewImage && <img src={ready.previewImage} alt="" />}
                  </span>
                  <span className="featured-body">
                    <strong className="featured-title">{item.title}</strong>
                    <span className="featured-pitch">{item.pitch}</span>
                    <span className="featured-foot">
                      <span className="workout-pill">{item.effort}</span>
                      {ready ? (
                        <span className="btn btn-primary">
                          <Play size={16} fill="currentColor" />
                          Jouer
                        </span>
                      ) : (
                        <span className="featured-soon">En construction</span>
                      )}
                    </span>
                  </span>
                </button>
              );
            })}
          </section>
        )}

        {tab === 'mini' && <section className="games-grid" aria-label="Mini games">
          {visibleGames.map((game) => {
            const record = records[game.id];
            return (
              <article key={game.id} className="game-card">
                <div
                  className="game-card-media"
                  onClick={() => onLaunchGame(game.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onLaunchGame(game.id);
                    }
                  }}
                  aria-label={`Lancer ${game.title}`}
                >
                  <img src={game.previewImage} alt={`Aperçu de ${game.title}`} loading="eager" />
                  <span className="game-card-tag">{game.classicInspiration}</span>
                  {record && record.bestScore > 0 && (
                    <span className="game-card-record mono">
                      <Trophy size={12} />
                      {record.bestScore.toLocaleString('fr-FR')}
                    </span>
                  )}
                </div>

                <div className="game-card-body">
                  <div className="game-card-title-row">
                    <h2 className="game-card-title">{game.title}</h2>
                    <span className="game-card-inspiration">{game.subtitle}</span>
                  </div>

                  <div className="game-card-footer">
                    <span className="workout-pill">{game.workoutType}</span>
                    <button
                      type="button"
                      id={`btn-play-${game.id}`}
                      className="btn btn-primary btn-play"
                      onClick={() => onLaunchGame(game.id)}
                    >
                      <Play size={14} fill="currentColor" />
                      Jouer
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>}
      </main>
    </div>
  );
}

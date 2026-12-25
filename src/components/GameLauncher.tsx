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

  const filters: [CategoryFilter, string][] = [
    ['all', 'Tous'],
    ['arcade', 'Arcade'],
    ['christmas', 'Noël'],
  ];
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
    <div className={`hub hub-${tab}`}>
      <header className="hub-bar">
        <h1 className="visually-hidden">Jeux pour home trainer</h1>
        <div className="hub-tabs" role="group" aria-label="Type de jeux">
          <button type="button" id="tab-featured" aria-pressed={tab === 'featured'} onClick={() => openTab('featured')}>
            Grands jeux
          </button>
          <button type="button" id="tab-mini" aria-pressed={tab === 'mini'} onClick={() => openTab('mini')}>
            Mini games
          </button>
        </div>

        <div className="hub-tools">
          <button
            type="button"
            id="btn-connect-trainer"
            className={`hub-connect ${isConnected ? 'is-on' : ''}`}
            aria-label={isConnected ? `${telemetry.deviceName || 'Home trainer'} connecté` : 'Connecter le home trainer'}
            onClick={onOpenTrainerModal}
          >
            {isConnected ? <BluetoothConnected size={20} /> : <Bluetooth size={20} />}
            <span>{isConnected ? `${telemetry.power} W` : 'Connecter'}</span>
          </button>
          <button type="button" className="hub-icon" aria-label={`Réglages, FTP ${profile.ftp} watts`} onClick={onOpenTrainerModal}>
            <Settings2 size={20} />
          </button>
          <button
            type="button"
            className="hub-icon"
            aria-label={profile.soundEnabled ? 'Couper le son' : 'Activer le son'}
            onClick={() => trainerStore.updateProfile({ soundEnabled: !profile.soundEnabled })}
          >
            {profile.soundEnabled ? <Volume2 size={20} /> : <VolumeX size={20} />}
          </button>
          {fullscreen.supported && (
            <button
              type="button"
              className="hub-icon"
              aria-label={fullscreen.active ? 'Quitter le plein écran' : 'Passer en plein écran'}
              onClick={fullscreen.toggle}
            >
              {fullscreen.active ? <Minimize2 size={20} /> : <Maximize2 size={20} />}
            </button>
          )}
        </div>
      </header>

      {tab === 'featured' ? (
        <main className="worlds">
          {FEATURED.map((item) => {
            const ready = allGames.some((g) => g.id === item.id);
            return (
              <button
                key={item.id}
                type="button"
                id={`btn-play-${item.id}`}
                className={`world world-${item.id}`}
                disabled={!ready}
                onClick={() => onLaunchGame(item.id)}
              >
                <picture>
                  <source media="(orientation: portrait)" srcSet={`./worlds/${item.id}-large.webp`} />
                  <img src={`./worlds/${item.id}-haut.webp`} alt="" />
                </picture>
                <span className="world-text">
                  <strong>{item.title}</strong>
                  <span>{item.pitch}</span>
                  {ready ? (
                    <span className="world-play">
                      <Play size={20} fill="currentColor" />
                      Jouer
                    </span>
                  ) : (
                    <em>Bientôt jouable</em>
                  )}
                </span>
              </button>
            );
          })}
        </main>
      ) : (
        <main className="minis">
          <nav className="minis-filter" aria-label="Filtrer les mini games">
            {filters.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
                {label}
              </button>
            ))}
          </nav>
          <section className="minis-grid" aria-label="Mini games">
            {visibleGames.map((game) => {
              const best = records[game.id]?.bestScore ?? 0;
              return (
                <button
                  key={game.id}
                  type="button"
                  id={`btn-play-${game.id}`}
                  className="mini"
                  onClick={() => onLaunchGame(game.id)}
                >
                  <img src={game.previewImage} alt="" loading="lazy" />
                  <span className="mini-text">
                    <strong>{game.title.replace(/ 3D$/, '')}</strong>
                    {best > 0 && (
                      <span>
                        <Trophy size={14} /> {best.toLocaleString('fr-FR')}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </section>
        </main>
      )}
    </div>
  );
}

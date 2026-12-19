import { useState } from 'react';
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

type CategoryFilter = 'all' | 'arcade' | 'christmas';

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
  games,
  records,
  telemetry,
  profile,
  connectionState,
  onLaunchGame,
  onOpenTrainerModal,
}: GameLauncherProps) {
  const isConnected = connectionState === 'connected';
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
        <section className="hub-hero">
          <div>
            <h1>Choisis ton jeu 3D</h1>
            <p>
              Des classiques d&apos;arcade réinventés pour ton home trainer : 100 % pilotés aux watts
              (un seul critère : % FTP + sprints !) avec retour de force FTMS — et mode simulation intégré pour tester sans vélo.
            </p>
          </div>

          <div className="trainer-note">
            <span>
              Source : <strong>{isConnected ? telemetry.deviceName || 'Bluetooth FTMS' : 'Simulateur clavier'}</strong>
            </span>
          </div>
        </section>

        <nav className="filter-row" aria-label="Filtrer les jeux">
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
        </nav>

        <section className="games-grid" aria-label="Jeux disponibles">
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

                  <p className="game-card-desc">{game.description}</p>

                  <div className="game-controls-list">
                    <div>
                      <strong>Watts :</strong> {game.controlsSummary.power}
                    </div>
                    <div>
                      <strong>Bonus / Sprint :</strong> {game.controlsSummary.cadence}
                    </div>
                    <div>
                      <strong>Résistance FTMS :</strong> {game.controlsSummary.resistance}
                    </div>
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
        </section>
      </main>
    </div>
  );
}

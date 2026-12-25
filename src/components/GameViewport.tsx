import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bluetooth,
  BluetoothConnected,
  Gamepad2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { soundEngine } from '../core/audio';
import { toggleFullscreen, useFullscreen } from '../core/fullscreen';
import { trainerStore } from '../core/trainerStore';
import { useScreenWakeLock } from '../core/wakeLock';
import type {
  ConnectionState,
  GameBridge,
  GameModule,
  MountedGame,
  RiderProfile,
} from '../core/types';
import { FEATURED_IDS } from '../games/featured';
import { SimulatorBar } from './SimulatorBar';

interface GameViewportProps {
  game: GameModule;
  profile: RiderProfile;
  connectionState: ConnectionState;
  onExit: () => void;
  onOpenTrainerModal: () => void;
  onScoreReported: (score: number) => void;
}

export function GameViewport({
  game,
  profile,
  connectionState,
  onExit,
  onOpenTrainerModal,
  onScoreReported,
}: GameViewportProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mountedRef = useRef<MountedGame | null>(null);
  const pausedRef = useRef(false);
  const waitingRef = useRef(false);

  const drivesEffort = FEATURED_IDS.has(game.meta.id);

  const shouldWaitForPedal = (conn: ConnectionState) => {
    // Les grands jeux gèrent eux-mêmes l'attente du premier coup de pédale
    if (drivesEffort) return false;
    const tel = trainerStore.getTelemetry();
    const activeWatts = Math.max(tel.rawPower, tel.fastPower);
    if (activeWatts >= 15 || tel.isPedaling) return false;
    return conn === 'connected' || trainerStore.getSimTargetPower() < 15;
  };

  const [paused, setPaused] = useState(false);
  const [waitingForPedal, setWaitingForPedal] = useState(() => shouldWaitForPedal(connectionState));
  const [liveWatts, setLiveWatts] = useState(() => Math.round(trainerStore.getTelemetry().rawPower));
  const [showSimBar, setShowSimBar] = useState(connectionState !== 'connected');
  const [linkLost, setLinkLost] = useState(false);
  const [prevConnection, setPrevConnection] = useState(connectionState);
  if (prevConnection !== connectionState) {
    setPrevConnection(connectionState);
    if (connectionState === 'connected') {
      setShowSimBar(false);
      if (linkLost) {
        setLinkLost(false);
        setPaused(false);
        setWaitingForPedal(shouldWaitForPedal(connectionState));
      }
    } else if (prevConnection === 'connected') {
      setLinkLost(true);
      setPaused(true);
    }
  }
  const fullscreen = useFullscreen();
  const wakeLockActive = useScreenWakeLock(true);

  useEffect(() => {
    pausedRef.current = paused;
    trainerStore.setEffortHold(paused);
  }, [paused]);

  useEffect(() => {
    waitingRef.current = waitingForPedal;
  }, [waitingForPedal]);

  useEffect(() => {
    if (!waitingForPedal) return;
    return trainerStore.subscribe(() => {
      const tel = trainerStore.getTelemetry();
      const watts = Math.round(Math.max(tel.rawPower, tel.fastPower));
      setLiveWatts(watts);
      if (watts >= 15 || tel.isPedaling) {
        setWaitingForPedal(false);
      }
    });
  }, [waitingForPedal]);

  useEffect(() => {
    soundEngine.unlock();
    const container = hostRef.current;
    if (!container) return;

    const initialWait = shouldWaitForPedal(connectionState);
    waitingRef.current = initialWait;
    setWaitingForPedal(initialWait);

    const bridge: GameBridge = {
      getTelemetry: () => trainerStore.getTelemetry(),
      getProfile: () => trainerStore.getProfile(),
      setGrade: (grade, wind) => trainerStore.setGrade(grade, wind),
      setEffort: (request) => trainerStore.setEffort(request),
      audio: soundEngine,
      reportScore: (score) => onScoreReported(score),
      exitToHub: () => onExit(),
      isPaused: () => pausedRef.current || waitingRef.current,
    };

    const instance = game.mount(container, bridge);
    mountedRef.current = instance;

    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Escape') {
        setPaused((p) => !p);
      } else if (e.code === 'KeyR' && pausedRef.current) {
        instance.restart?.();
        setPaused(false);
        setWaitingForPedal(shouldWaitForPedal(connectionState));
      } else if (e.code === 'KeyF') {
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      window.removeEventListener('keydown', onKey);
      trainerStore.resetResistance();
      instance.dispose();
      mountedRef.current = null;
      container.innerHTML = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, onExit, onScoreReported]);

  const isConnected = connectionState === 'connected';
  // Grands jeux : le jeu pilote la résistance, le cycliste ne règle que le dosage
  const effortPct = Math.round(profile.effortScale * 100);
  const nudgeEffort = (delta: number) =>
    trainerStore.updateProfile({ effortScale: Math.max(60, Math.min(130, effortPct + delta)) / 100 });

  return (
    <div className="game-viewport">
      <div ref={hostRef} className="game-canvas-host" />

      <div className="game-shell-bar" role="toolbar" aria-label="Contrôles de session">
        <button type="button" className="shell-btn" onClick={onExit} title="Retour au menu">
          <ArrowLeft size={14} />
          <span className="shell-label">Hub</span>
        </button>

        <span className="shell-divider" />

        <button
          type="button"
          className={`shell-btn ${paused ? 'active' : ''}`}
          onClick={() => setPaused((p) => !p)}
          title="Pause (Échap)"
        >
          {paused ? <Play size={14} /> : <Pause size={14} />}
          <span className="shell-label">{paused ? 'Reprendre' : 'Pause'}</span>
        </button>

        <button
          type="button"
          className="shell-btn"
          onClick={() => {
            mountedRef.current?.restart?.();
            setPaused(false);
            setWaitingForPedal(shouldWaitForPedal(connectionState));
          }}
          title="Recommencer"
          aria-label="Recommencer"
        >
          <RotateCcw size={14} />
        </button>

        <button
          type="button"
          className="shell-btn"
          onClick={() => trainerStore.updateProfile({ soundEnabled: !profile.soundEnabled })}
          title={profile.soundEnabled ? 'Couper le son' : 'Activer le son'}
          aria-label={profile.soundEnabled ? 'Couper le son' : 'Activer le son'}
        >
          {profile.soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
        </button>

        {fullscreen.supported && (
          <button
            type="button"
            className={`shell-btn ${fullscreen.active ? 'active' : ''}`}
            onClick={fullscreen.toggle}
            title={fullscreen.active ? 'Quitter le plein écran (F)' : 'Plein écran (F)'}
            aria-label={fullscreen.active ? 'Quitter le plein écran' : 'Passer en plein écran'}
          >
            {fullscreen.active ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        )}

        <span className="shell-divider" />

        <button
          type="button"
          className={`shell-btn ${isConnected ? 'active' : ''}`}
          onClick={onOpenTrainerModal}
          title={
            wakeLockActive
              ? 'Connexion Direto XR-T · Écran maintenu éveillé'
              : 'Connexion Direto XR-T / Calibration'
          }
        >
          {isConnected ? <BluetoothConnected size={14} /> : <Bluetooth size={14} />}
          {isConnected ? 'BLE' : 'FTMS'}
        </button>

        {!isConnected && (
          <button
            type="button"
            className={`shell-btn ${showSimBar ? 'active' : ''}`}
            onClick={() => setShowSimBar((s) => !s)}
            title="Afficher / masquer le simulateur"
          >
            <Gamepad2 size={14} />
            <span className="shell-label">Simu</span>
          </button>
        )}
      </div>

      {isConnected && drivesEffort && (
        <div className="resistance-bar" aria-label="Dosage des efforts">
          <button type="button" className="res-btn" onClick={() => nudgeEffort(-5)} aria-label="Efforts plus faciles">
            −
          </button>
          <div className="res-info mono">
            <strong>{effortPct}%</strong>
            <span>Effort</span>
          </div>
          <button type="button" className="res-btn" onClick={() => nudgeEffort(5)} aria-label="Efforts plus durs">
            +
          </button>
        </div>
      )}

      {isConnected && !drivesEffort && (
        <div className="resistance-bar" aria-label="Réglage résistance home trainer">
          <button
            type="button"
            className="res-btn"
            onClick={() => trainerStore.nudgeFixedGrade(-0.5)}
            aria-label="Diminuer la résistance"
          >
            −
          </button>
          <div className="res-info mono">
            <strong>{profile.fixedGrade > 0 ? `+${profile.fixedGrade.toFixed(1)}` : profile.fixedGrade.toFixed(1)}%</strong>
            <span>{profile.resistanceMode === 'fixed' ? 'Fixe' : 'Relief'}</span>
          </div>
          <button
            type="button"
            className="res-btn"
            onClick={() => trainerStore.nudgeFixedGrade(0.5)}
            aria-label="Augmenter la résistance"
          >
            +
          </button>
          <span className="shell-divider" />
          <button
            type="button"
            className={`shell-btn ${profile.resistanceMode === 'fixed' ? 'active' : ''}`}
            onClick={() =>
              trainerStore.setResistanceMode(profile.resistanceMode === 'fixed' ? 'dynamic' : 'fixed')
            }
            title="Basculer entre résistance fixe et relief du jeu"
          >
            {profile.resistanceMode === 'fixed' ? 'Fixe' : 'Jeu'}
          </button>
        </div>
      )}

      <SimulatorBar
        visible={!isConnected && showSimBar}
        simPower={trainerStore.getSimTargetPower()}
        simCadence={trainerStore.getSimCadence()}
        ftp={profile.ftp}
      />

      {waitingForPedal && !paused && (
        <div className="pedal-wait-pill" role="status" aria-live="polite">
          <span className="pedal-wait-icon" aria-hidden="true">🚴</span>
          <div className="pedal-wait-copy">
            <strong>Pédale pour démarrer</strong>
            <span className="mono">{liveWatts} W · pause auto active</span>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setWaitingForPedal(false)}
          >
            Démarrer
          </button>
        </div>
      )}

      {paused && (
        <div className="modal-backdrop" onClick={() => setPaused(false)}>
          <div className="modal-card" style={{ maxWidth: 420 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{linkLost ? 'Home trainer déconnecté' : `${game.meta.title} — Pause`}</h2>
            </div>
            {linkLost && (
              <div className="modal-section">
                <p>Ta partie est en pause. Reconnecte-toi, elle reprendra toute seule.</p>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={connectionState === 'connecting'}
                  onClick={() => void trainerStore.connectBluetooth()}
                >
                  <Bluetooth size={16} /> {connectionState === 'connecting' ? 'Connexion…' : 'Reconnecter'}
                </button>
              </div>
            )}

            {!drivesEffort && <div className="modal-section">
              <p className="modal-section-title">Résistance Direto XR-T</p>
              <div className="mode-toggle-row">
                <button
                  type="button"
                  className={`btn btn-sm ${profile.resistanceMode === 'fixed' ? 'btn-primary' : ''}`}
                  onClick={() => trainerStore.setResistanceMode('fixed')}
                >
                  Fixe (recommandé)
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${profile.resistanceMode === 'dynamic' ? 'btn-primary' : ''}`}
                  onClick={() => trainerStore.setResistanceMode('dynamic')}
                >
                  Relief du jeu
                </button>
              </div>
              <div className="field-row" style={{ marginTop: 10 }}>
                <label htmlFor="pause-grade-range">
                  Niveau de base : <strong className="mono">{profile.fixedGrade > 0 ? `+${profile.fixedGrade.toFixed(1)}` : profile.fixedGrade.toFixed(1)}%</strong>
                </label>
                <input
                  id="pause-grade-range"
                  type="range"
                  min={-4}
                  max={12}
                  step={0.5}
                  value={profile.fixedGrade}
                  onChange={(e) => trainerStore.setFixedGrade(Number(e.target.value))}
                />
              </div>
            </div>}

            <div className="modal-section">
              <p className="modal-section-title">Commandes vélo</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                <div><strong style={{ color: 'var(--text-primary)' }}>Watts :</strong> {game.meta.controlsSummary.power}</div>
                <div><strong style={{ color: 'var(--text-primary)' }}>Bonus / Sprint :</strong> {game.meta.controlsSummary.cadence}</div>
                {wakeLockActive && (
                  <div style={{ color: '#86efac', fontSize: '0.8rem', marginTop: 2 }}>
                    ● Écran maintenu éveillé pendant la séance
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button type="button" className={linkLost ? 'btn' : 'btn btn-primary'} onClick={() => { if (linkLost) setShowSimBar(true); setPaused(false); }}>
                <Play size={16} /> {linkLost ? 'Continuer en simulation' : 'Reprendre'}
              </button>
              {fullscreen.supported && (
                <button type="button" className="btn" onClick={fullscreen.toggle}>
                  {fullscreen.active ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                  {fullscreen.active ? 'Quitter le plein écran' : 'Passer en plein écran'}
                </button>
              )}
              <button
                type="button"
                className="btn"
                onClick={() => {
                  mountedRef.current?.restart?.();
                  setPaused(false);
                  setWaitingForPedal(shouldWaitForPedal(connectionState));
                }}
              >
                <RotateCcw size={16} /> Recommencer la partie
              </button>
              <button type="button" className="btn" onClick={onOpenTrainerModal}>
                <Bluetooth size={16} /> Réglages Direto XR-T / FTP ({profile.ftp} W)
              </button>
              <button type="button" className="btn" onClick={onExit}>
                <ArrowLeft size={16} /> Retour au menu des jeux
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

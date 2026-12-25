import { Bluetooth, BluetoothConnected, BluetoothOff, Sliders, X, Zap } from 'lucide-react';
import { trainerStore } from '../core/trainerStore';
import type { ConnectionState, RiderProfile, TelemetrySnapshot } from '../core/types';

interface TrainerModalProps {
  open: boolean;
  onClose: () => void;
  telemetry: TelemetrySnapshot;
  profile: RiderProfile;
  connectionState: ConnectionState;
  statusMessage: string;
  errorMessage: string | null;
}

export function TrainerModal({
  open,
  onClose,
  telemetry,
  profile,
  connectionState,
  statusMessage,
  errorMessage,
}: TrainerModalProps) {
  if (!open) return null;

  const isConnected = connectionState === 'connected';
  const isConnecting = connectionState === 'connecting';
  const bleSupported = trainerStore.isBluetoothSupported();

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Configuration Home Trainer">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Home Trainer &amp; Calibration</h2>
          <button type="button" className="btn btn-icon" onClick={onClose} aria-label="Fermer">
            <X size={18} />
          </button>
        </div>

        <div className="modal-section">
          <p className="modal-section-title">Connexion Bluetooth (Elite Direto XR-T / FTMS)</p>
          <div
            className={`status-banner ${
              errorMessage ? 'error' : isConnected ? 'success' : ''
            }`}
          >
            {errorMessage ?? statusMessage}
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {!isConnected ? (
              <button
                type="button"
                className="btn btn-primary"
                disabled={!bleSupported || isConnecting}
                onClick={() => void trainerStore.connectBluetooth()}
              >
                <Bluetooth size={17} />
                {isConnecting ? 'Connexion en cours…' : 'Connecter mon Direto XR-T'}
              </button>
            ) : (
              <button
                type="button"
                className="btn"
                onClick={() => trainerStore.disconnectBluetooth()}
              >
                <BluetoothOff size={17} />
                Déconnecter ({telemetry.deviceName})
              </button>
            )}

            {isConnected && trainerStore.supportsResistanceControl() && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  trainerStore.setGrade(6);
                  window.setTimeout(() => trainerStore.setGrade(0), 2500);
                }}
              >
                <Zap size={16} />
                Tester résistance (+6% 2.5s)
              </button>
            )}
          </div>

          {!bleSupported && (
            <p style={{ margin: '10px 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Web Bluetooth requiert Google Chrome ou Microsoft Edge (en HTTPS ou localhost). En attendant, le mode simulation clavier/curseurs fonctionne partout.
            </p>
          )}

          <div className="live-grid">
            <div className="live-tile">
              <span className="val mono">{telemetry.power} W</span>
              <span className="lbl">Puissance ({Math.round(telemetry.ftpRatio * 100)}% FTP)</span>
            </div>
            <div className="live-tile">
              <span className="val mono">{telemetry.cadence} RPM</span>
              <span className="lbl">Cadence</span>
            </div>
            <div className="live-tile">
              <span className="val mono">{telemetry.appliedGrade > 0 ? `+${telemetry.appliedGrade}` : telemetry.appliedGrade}%</span>
              <span className="lbl">Pente FTMS</span>
            </div>
          </div>
        </div>

        <div className="modal-section">
          <p className="modal-section-title">
            <Sliders size={13} style={{ verticalAlign: '-2px', marginRight: 6 }} />
            Profil cycliste &amp; réactivité
          </p>

          <div className="field-row">
            <label htmlFor="ftp-range">
              FTP : <strong className="mono">{profile.ftp} W</strong>
            </label>
            <input
              id="ftp-range"
              type="range"
              min={100}
              max={420}
              step={5}
              value={profile.ftp}
              onChange={(e) => trainerStore.updateProfile({ ftp: Number(e.target.value) })}
            />
          </div>

          <div className="field-row">
            <label htmlFor="smooth-range">
              Lissage puissance : <strong className="mono">{profile.smoothingSec.toFixed(1)} s</strong>
            </label>
            <input
              id="smooth-range"
              type="range"
              min={0.4}
              max={3.0}
              step={0.2}
              value={profile.smoothingSec}
              onChange={(e) => trainerStore.updateProfile({ smoothingSec: Number(e.target.value) })}
            />
          </div>

          <div className="mode-toggle-row" style={{ marginBottom: 12 }}>
            <button
              type="button"
              className={`btn btn-sm ${profile.resistanceMode === 'fixed' ? 'btn-primary' : ''}`}
              onClick={() => trainerStore.setResistanceMode('fixed')}
            >
              Résistance fixe (recommandé)
            </button>
            <button
              type="button"
              className={`btn btn-sm ${profile.resistanceMode === 'dynamic' ? 'btn-primary' : ''}`}
              onClick={() => trainerStore.setResistanceMode('dynamic')}
            >
              Relief des jeux (FTMS)
            </button>
          </div>

          <div className="field-row">
            <label htmlFor="fixed-grade-range">
              Résistance de base : <strong className="mono">{profile.fixedGrade > 0 ? `+${profile.fixedGrade.toFixed(1)}` : profile.fixedGrade.toFixed(1)}%</strong>
            </label>
            <input
              id="fixed-grade-range"
              type="range"
              min={-4}
              max={12}
              step={0.5}
              value={profile.fixedGrade}
              onChange={(e) => trainerStore.setFixedGrade(Number(e.target.value))}
            />
          </div>

          {profile.resistanceMode === 'dynamic' && (
            <div className="field-row">
              <label htmlFor="resist-range">
                Intensité des côtes : <strong className="mono">{Math.round(profile.resistanceScale * 100)}%</strong>
              </label>
              <input
                id="resist-range"
                type="range"
                min={0}
                max={1.3}
                step={0.1}
                value={profile.resistanceScale}
                onChange={(e) => trainerStore.updateProfile({ resistanceScale: Number(e.target.value) })}
              />
            </div>
          )}

          <p style={{ margin: '10px 0 0', fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
            La résistance reste au minimum tant que tu ne pédales pas, puis monte progressivement. Dans les mini games, par défaut elle est <strong>fixée à 0 % (plat)</strong> et ajustable directement à l&apos;écran avec les boutons <strong>− / +</strong> pendant la partie.
          </p>
        </div>

        {isConnected && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', color: '#86efac' }}>
            <BluetoothConnected size={15} />
            Protocole FTMS actif — déconnecte Zwift/MyWhoosh si le Direto n&apos;apparaît pas.
          </div>
        )}
      </div>
    </div>
  );
}

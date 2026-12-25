import { useEffect } from 'react';
import { Flame } from 'lucide-react';
import { trainerStore } from '../core/trainerStore';

interface SimulatorBarProps {
  visible: boolean;
  simPower: number;
  simCadence: number;
  ftp: number;
}

export function SimulatorBar({ visible, simPower, simCadence, ftp }: SimulatorBarProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        trainerStore.nudgeSimPower(15);
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        trainerStore.nudgeSimPower(-15);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        trainerStore.nudgeSimCadence(5);
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        trainerStore.nudgeSimCadence(-5);
      } else if (e.code === 'Space') {
        e.preventDefault();
        trainerStore.triggerSimSprint(1600);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (!visible) return null;

  return (
    <div className="sim-bar" aria-label="Mode démo Home Trainer">
      <div className="sim-group">
        <span className="mono sim-val">{simPower} W</span>
        <input
          type="range"
          min={0}
          max={Math.round(ftp * 1.65)}
          step={5}
          value={simPower}
          aria-label="Puissance simulée en watts"
          onChange={(e) => trainerStore.setSimPower(Number(e.target.value))}
        />
      </div>

      <div className="sim-group">
        <span className="mono sim-val">{simCadence} RPM</span>
        <input
          type="range"
          min={50}
          max={120}
          step={1}
          value={simCadence}
          aria-label="Cadence simulée en RPM"
          onChange={(e) => trainerStore.setSimCadence(Number(e.target.value))}
        />
      </div>

      <button
        type="button"
        className="sim-sprint-btn"
        aria-label="Sprint"
        onClick={() => trainerStore.triggerSimSprint(1600)}
      >
        <Flame size={15} aria-hidden="true" />
        <span>Sprint</span>
      </button>

      <span className="sim-keys">↑/↓ Watts · ←/→ RPM · Espace</span>
    </div>
  );
}

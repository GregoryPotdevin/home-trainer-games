import { useCallback, useEffect, useState } from 'react';
import { GameLauncher } from './components/GameLauncher';
import { GameViewport } from './components/GameViewport';
import { TrainerModal } from './components/TrainerModal';
import { loadRecords, saveGameScore } from './core/storage';
import { trainerStore } from './core/trainerStore';
import type { GameId, GameRecord } from './core/types';
import { GAMES, getGameById } from './games/registry';

export function App() {
  const [, setTick] = useState(0);
  const [activeGameId, setActiveGameId] = useState<GameId | null>(null);
  const [trainerModalOpen, setTrainerModalOpen] = useState(false);
  const [records, setRecords] = useState<Partial<Record<GameId, GameRecord>>>(() => loadRecords());

  useEffect(() => {
    return trainerStore.subscribe(() => {
      setTick((t) => (t + 1) % 1000000);
    });
  }, []);

  const telemetry = trainerStore.getTelemetry();
  const profile = trainerStore.getProfile();
  const connectionState = trainerStore.getConnectionState();

  const handleExit = useCallback(() => {
    setActiveGameId(null);
  }, []);

  const handleScoreReported = useCallback(
    (score: number) => {
      if (!activeGameId) return;
      const updated = saveGameScore(activeGameId, score);
      setRecords((prev) => ({ ...prev, [activeGameId]: updated }));
    },
    [activeGameId]
  );

  const activeGame = activeGameId ? getGameById(activeGameId) : undefined;

  return (
    <>
      {activeGame ? (
        <GameViewport
          game={activeGame}
          profile={profile}
          connectionState={connectionState}
          onExit={handleExit}
          onOpenTrainerModal={() => setTrainerModalOpen(true)}
          onScoreReported={handleScoreReported}
        />
      ) : (
        <GameLauncher
          games={GAMES.map((g) => g.meta)}
          records={records}
          telemetry={telemetry}
          profile={profile}
          connectionState={connectionState}
          onLaunchGame={(id) => setActiveGameId(id)}
          onOpenTrainerModal={() => setTrainerModalOpen(true)}
        />
      )}

      <TrainerModal
        open={trainerModalOpen}
        onClose={() => setTrainerModalOpen(false)}
        telemetry={telemetry}
        profile={profile}
        connectionState={connectionState}
        statusMessage={trainerStore.getStatusMessage()}
        errorMessage={trainerStore.getErrorMessage()}
      />
    </>
  );
}

export default App;

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Camera, Home as HomeIcon, ListChecks, Settings, Sparkles } from 'lucide-react';
import type { AppConfig, CameraInfo, FeatureInfo, TestResultRecord, TestRunRecord } from '@/types';
import { finishRun, getRun, loadConfig } from '@/lib/db';
import { buildCameraInfo, discoverFeatures, enumerateCameras, probeCamera } from '@/lib/camera';
import { generateTestCases } from '@/lib/testgen';
import { computeScores } from '@/lib/scoring';
import type { RunScores } from '@/types';
import { HomeScreen } from '@/screens/HomeScreen';
import { InventoryScreen } from '@/screens/InventoryScreen';
import { FeatureScreen } from '@/screens/FeatureScreen';
import { PlanScreen } from '@/screens/PlanScreen';
import { RunnerScreen } from '@/screens/RunnerScreen';
import { ResultsScreen } from '@/screens/ResultsScreen';
import { BugReportScreen } from '@/screens/BugReportScreen';
import { SettingsScreen } from '@/screens/SettingsScreen';
import { Card } from '@/components/ui';

type Screen = 'home' | 'inventory' | 'features' | 'plan' | 'runner' | 'results' | 'bugreport' | 'settings';

const APP_VERSION = '1.0.0';

function App() {
  const [screen, setScreen] = useState<Screen>('home');
  const [inventory, setInventory] = useState<CameraInfo[]>([]);
  const [features, setFeatures] = useState<FeatureInfo[]>([]);
  const [config, setConfig] = useState<AppConfig | null>(null);
  const [planCases, setPlanCases] = useState<{ cases: ReturnType<typeof generateTestCases>; quick: boolean } | null>(null);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [activeRun, setActiveRun] = useState<TestRunRecord | null>(null);
  const [bugResult, setBugResult] = useState<TestResultRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  const deviceInfo = useMemo(
    () => ({
      manufacturer: 'Unknown',
      model: 'Browser user agent',
      userAgent: navigator.userAgent,
      os: navigator.platform || 'Unknown',
      appVersion: APP_VERSION,
      screen: `${window.screen.width}×${window.screen.height}`,
    }),
    [],
  );

  const scan = useCallback(async () => {
    try {
      setError(null);
      const cams = await enumerateCameras();
      setInventory(cams);
      // Probe the first camera (main) to enrich its capabilities
      if (cams.length > 0) {
        try {
          const main = cams.find((c) => c.facing === 'rear') ?? cams[0];
          const probe = await probeCamera(main.deviceId, undefined);
          const enriched = buildCameraInfo(main, probe);
          probe.stream.getTracks().forEach((t) => t.stop());
          setInventory((prev) => prev.map((c) => (c.deviceId === main.deviceId ? enriched : c)));
          setFeatures(discoverFeatures(probe.capabilities));
        } catch {
          setFeatures(discoverFeatures({}));
        }
      } else {
        setFeatures(discoverFeatures({}));
      }
    } catch (e) {
      setError(
        e instanceof Error && /permission|denied/i.test(e.message)
          ? 'Camera permission was denied. The app can still show past results — allow camera access in your browser settings to run tests.'
          : 'Could not list cameras. Past results remain available.',
      );
      setFeatures(discoverFeatures({}));
    }
  }, []);

  useEffect(() => {
    scan().catch(() => undefined);
    loadConfig()
      .then(setConfig)
      .catch(() => undefined);
  }, [scan]);

  const startRun = useCallback(
    async (quick: boolean) => {
      const cases = generateTestCases(inventory, features, quick);
      if (cases.length === 0) {
        setError('No tests could be generated — no accessible cameras found.');
        return;
      }
      const { createRun } = await import('@/lib/db');
      const runId = await createRun(quick ? 'quick' : 'full', deviceInfo, inventory);
      setActiveRunId(runId);
      setPlanCases({ cases, quick });
      setScreen('plan');
    },
    [deviceInfo, features, inventory],
  );

  const completeRun = useCallback(async () => {
    if (!activeRunId || !planCases) return;
    const { getResults, getSamples } = await import('@/lib/db');
    const [results, samples] = await Promise.all([getResults(activeRunId), getSamples(activeRunId)]);
    const scores: RunScores = computeScores({ cases: planCases.cases, results, samples, config: config! });
    await finishRun(activeRunId, scores, scores.overall);
    const run = await getRun(activeRunId);
    setActiveRun(run);
    setScreen('results');
  }, [activeRunId, config, planCases]);

  const openResults = useCallback(async (runId: string) => {
    const run = await getRun(runId);
    if (run) {
      setActiveRun(run);
      setScreen('results');
    }
  }, []);

  if (!config) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center text-slate-400 text-sm">
        Loading…
      </div>
    );
  }

  const nav: [Screen, typeof HomeIcon, string][] = [
    ['home', HomeIcon, 'Home'],
    ['inventory', Camera, 'Cameras'],
    ['features', Sparkles, 'Features'],
    ['settings', Settings, 'Settings'],
  ];

  const showNav = screen !== 'runner' && screen !== 'plan';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-md px-4 pb-24 pt-6">
        <header className="mb-5">
          <h1 className="text-lg font-semibold tracking-tight">Camera Test Lab</h1>
          <p className="text-xs text-slate-400">Measure, test, and report on this phone's cameras</p>
        </header>

        {error && (
          <Card className="p-3 mb-4 border-amber-500/40">
            <div className="text-xs text-amber-300">{error}</div>
          </Card>
        )}

        {screen === 'home' && (
          <HomeScreen
            inventory={inventory}
            features={features}
            config={config}
            onOpenInventory={() => setScreen('inventory')}
            onStart={startRun}
            onOpenResults={openResults}
            refreshInventory={scan}
          />
        )}

        {screen === 'inventory' && <InventoryScreen inventory={inventory} />}

        {screen === 'features' && (
          <FeatureScreen
            features={features}
            onOverride={(id, verification, note) =>
              setFeatures((prev) => prev.map((f) => (f.id === id ? { ...f, verification, note: note ?? f.note } : f)))
            }
          />
        )}

        {screen === 'plan' && planCases && (
          <PlanScreen
            cases={planCases.cases}
            quick={planCases.quick}
            onRun={() => setScreen('runner')}
            onBack={() => setScreen('home')}
          />
        )}

        {screen === 'runner' && activeRunId && planCases && (
          <RunnerScreen
            runId={activeRunId}
            cases={planCases.cases}
            inventory={inventory}
            config={config}
            onComplete={completeRun}
          />
        )}

        {screen === 'results' && activeRun && (
          <ResultsScreen
            run={activeRun}
            config={config}
            onOpenBugReport={(r) => {
              setBugResult(r);
              setScreen('bugreport');
            }}
          />
        )}

        {screen === 'bugreport' && activeRun && bugResult && (
          <BugReportScreen run={activeRun} result={bugResult} onClose={() => setScreen('results')} />
        )}

        {screen === 'settings' && (
          <SettingsScreen config={config} onChange={setConfig} />
        )}
      </div>

      {showNav && (
        <nav className="fixed bottom-0 left-0 right-0 border-t border-slate-800 bg-slate-950/95 backdrop-blur">
          <div className="mx-auto max-w-md grid grid-cols-5">
            {nav.map(([s, Icon, label]) => (
              <button
                key={s}
                onClick={() => setScreen(s)}
                className={`flex flex-col items-center gap-1 py-3 text-[10px] ${screen === s ? 'text-sky-400' : 'text-slate-500'}`}
              >
                <Icon size={20} />
                {label}
              </button>
            ))}
            <button
              onClick={() => activeRun ? openResults(activeRun.id) : setScreen('results')}
              className={`flex flex-col items-center gap-1 py-3 text-[10px] ${screen === 'results' ? 'text-sky-400' : 'text-slate-500'}`}
            >
              <ListChecks size={20} />
              Results
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}

export default App;

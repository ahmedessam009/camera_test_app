import { useEffect, useState } from 'react';
import { Activity, Camera, ClipboardList, PlayCircle, RefreshCw, Smartphone, Zap } from 'lucide-react';
import type { AppConfig, CameraInfo, FeatureInfo, TestRunRecord } from '@/types';
import { Badge, Card, ScoreRing, StatusIcon } from '@/components/ui';
import { getResults, getRuns } from '@/lib/db';

interface Props {
  inventory: CameraInfo[];
  features: FeatureInfo[];
  config: AppConfig;
  onOpenInventory: () => void;
  onStart: (quick: boolean) => void;
  onOpenResults: (runId: string) => void;
  refreshInventory: () => void;
}

export function HomeScreen({ inventory, features, config, onOpenInventory, onStart, onOpenResults, refreshInventory }: Props) {
  const [runs, setRuns] = useState<TestRunRecord[] | null>(null);
  const [latest, setLatest] = useState<TestRunRecord | null>(null);
  const [latestCounts, setLatestCounts] = useState<{ pass: number; fail: number; skipped: number; pending: number } | null>(null);

  useEffect(() => {
    let alive = true;
    getRuns()
      .then(async (rs) => {
        if (!alive) return;
        setRuns(rs);
        if (rs.length > 0) {
          setLatest(rs[0]);
          const results = await getResults(rs[0].id);
          if (!alive) return;
          setLatestCounts({
            pass: results.filter((r) => r.status === 'pass').length,
            fail: results.filter((r) => r.status === 'fail').length,
            skipped: results.filter((r) => r.status === 'skipped').length,
            pending: results.filter((r) => r.status === 'pending').length,
          });
        }
      })
      .catch(() => alive && setRuns([]));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
            <Smartphone size={16} className="text-sky-400" /> This device
          </div>
          <button onClick={refreshInventory} className="text-slate-400 hover:text-slate-200" aria-label="Re-scan cameras">
            <RefreshCw size={16} />
          </button>
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-slate-800/60 p-3">
            <div className="text-2xl font-bold text-slate-100">{inventory.length}</div>
            <div className="text-[11px] text-slate-400">cameras found</div>
          </div>
          <div className="rounded-xl bg-slate-800/60 p-3">
            <div className="text-2xl font-bold text-slate-100">{features.filter((f) => f.accessible).length}</div>
            <div className="text-[11px] text-slate-400">features accessible</div>
          </div>
          <div className="rounded-xl bg-slate-800/60 p-3">
            <div className="text-2xl font-bold text-slate-100">{config.thresholds.startupMs / 1000}s</div>
            <div className="text-[11px] text-slate-400">startup target</div>
          </div>
        </div>
        {inventory.length === 0 && (
          <p className="mt-3 text-xs text-amber-300">
            No cameras listed yet. Grant camera permission when prompted — the app never uploads images without asking.
          </p>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={() => onStart(true)}
          className="flex flex-col items-start gap-2 rounded-2xl bg-sky-600 hover:bg-sky-500 active:scale-[0.98] transition-all p-4 text-left"
        >
          <Zap size={22} />
          <span className="font-semibold text-white">Quick test</span>
          <span className="text-xs text-sky-200">Core checks on the main camera only</span>
        </button>
        <button
          onClick={() => onStart(false)}
          className="flex flex-col items-start gap-2 rounded-2xl bg-slate-800 hover:bg-slate-700 active:scale-[0.98] transition-all p-4 text-left border border-slate-700"
        >
          <PlayCircle size={22} className="text-emerald-400" />
          <span className="font-semibold text-slate-100">Full test</span>
          <span className="text-xs text-slate-400">Every camera, format, and feature</span>
        </button>
      </div>

      {latest && (
        <Card className="p-4">
          <button className="w-full text-left" onClick={() => onOpenResults(latest.id)}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
                <Activity size={16} className="text-emerald-400" /> Latest result
              </div>
              <Badge tone="info">{latest.run_type}</Badge>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2">
              <ScoreRing score={latest.overall_score !== null ? Math.round(latest.overall_score) : null} label="Overall" />
              <ScoreRing score={latest.scores?.startup ?? null} label="Startup" />
              <ScoreRing score={latest.scores?.reliability ?? null} label="Reliability" />
              <ScoreRing score={latest.scores?.photo ?? null} label="Photo quality" />
            </div>
            {latestCounts && (
              <div className="mt-3 flex items-center gap-3 text-xs text-slate-400">
                <span className="flex items-center gap-1"><StatusIcon status="pass" /> {latestCounts.pass}</span>
                <span className="flex items-center gap-1"><StatusIcon status="fail" /> {latestCounts.fail}</span>
                <span className="flex items-center gap-1"><StatusIcon status="skipped" /> {latestCounts.skipped}</span>
                {latestCounts.pending > 0 && <span>{latestCounts.pending} not run</span>}
              </div>
            )}
          </button>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3">
        <button onClick={onOpenInventory} className="flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-900/60 p-4 hover:bg-slate-800 transition-colors">
          <Camera size={18} className="text-sky-400" />
          <span className="text-sm text-slate-200">Camera inventory</span>
        </button>
        <button onClick={() => runs && runs.length > 0 && onOpenResults(runs[0].id)} className="flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-900/60 p-4 hover:bg-slate-800 transition-colors">
          <ClipboardList size={18} className="text-emerald-400" />
          <span className="text-sm text-slate-200">Results & scores</span>
        </button>
      </div>

      {runs !== null && runs.length > 1 && (
        <Card className="p-4">
          <div className="text-sm font-medium text-slate-200 mb-2">Recent runs</div>
          <div className="space-y-2">
            {runs.slice(1, 6).map((r) => (
              <button key={r.id} onClick={() => onOpenResults(r.id)} className="w-full flex items-center justify-between rounded-xl bg-slate-800/60 px-3 py-2.5 hover:bg-slate-800 transition-colors text-left">
                <div>
                  <div className="text-xs text-slate-300">{new Date(r.started_at).toLocaleString()}</div>
                  <div className="text-[11px] text-slate-500">{r.run_type} run</div>
                </div>
                <div className="text-sm font-semibold text-slate-200">{r.overall_score !== null ? Math.round(r.overall_score) : '—'}</div>
              </button>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

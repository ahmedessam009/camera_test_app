import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronRight, HelpCircle, XCircle } from 'lucide-react';
import type { SampleRecord, TestResultRecord, TestRunRecord } from '@/types';
import { Badge, Card, ScoreRing, StatusIcon } from '@/components/ui';
import { compareThresholds } from '@/lib/scoring';
import type { AppConfig } from '@/types';
import { getResults, getSamples } from '@/lib/db';

interface Props {
  run: TestRunRecord;
  config: AppConfig;
  onOpenBugReport: (result: TestResultRecord) => void;
}

export function ResultsScreen({ run, config, onOpenBugReport }: Props) {
  const [results, setResults] = useState<TestResultRecord[] | null>(null);
  const [samples, setSamples] = useState<SampleRecord[] | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([getResults(run.id), getSamples(run.id)])
      .then(([rs, ss]) => {
        if (!alive) return;
        setResults(rs);
        setSamples(ss);
      })
      .catch(() => alive && (setResults([]), setSamples([])));
    return () => {
      alive = false;
    };
  }, [run.id]);

  if (!results || !samples) return <Card className="p-4 text-sm text-slate-400">Loading results…</Card>;

  const counts = {
    pass: results.filter((r) => r.status === 'pass').length,
    fail: results.filter((r) => r.status === 'fail').length,
    skipped: results.filter((r) => r.status === 'skipped').length,
    pending: results.filter((r) => r.status === 'pending').length,
  };
  const timing = compareThresholds(results, config);

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="grid grid-cols-5 gap-1">
          <ScoreRing score={run.overall_score !== null ? Math.round(run.overall_score) : null} label="Overall" />
          <ScoreRing score={run.scores?.startup ?? null} label="Startup" />
          <ScoreRing score={run.scores?.reliability ?? null} label="Reliability" />
          <ScoreRing score={run.scores?.photo ?? null} label="Photo" />
          <ScoreRing score={run.scores?.video ?? null} label="Video" />
        </div>
        {run.scores?.explanation && <p className="mt-3 text-[11px] text-slate-400 leading-relaxed">{run.scores.explanation}</p>}
        <div className="mt-3 flex gap-3 text-xs text-slate-400">
          <span className="flex items-center gap-1"><CheckCircle2 size={13} className="text-emerald-400" /> {counts.pass}</span>
          <span className="flex items-center gap-1"><XCircle size={13} className="text-rose-400" /> {counts.fail}</span>
          <span className="flex items-center gap-1"><HelpCircle size={13} className="text-slate-500" /> {counts.skipped} skipped</span>
          {counts.pending > 0 && <span>{counts.pending} not run</span>}
        </div>
        <div className="mt-2 text-[11px] text-slate-500">{new Date(run.started_at).toLocaleString()}</div>
      </Card>

      {timing.length > 0 && (
        <Card className="p-4 space-y-2">
          <div className="text-xs font-medium text-slate-300">Timing vs thresholds</div>
          {timing.map((t) => (
            <div key={t.key} className="flex items-center justify-between text-xs">
              <span className="text-slate-400 truncate pr-2">{t.title}</span>
              <Badge tone={t.verdict === 'ok' ? 'good' : t.verdict === 'slow' ? 'bad' : 'neutral'}>
                {t.measured !== null ? `${Math.round(t.measured)} ms` : 'no data'} / {t.threshold} ms
              </Badge>
            </div>
          ))}
        </Card>
      )}

      {results.filter((r) => r.status === 'fail').length > 0 && (
        <Card className="p-4 border-rose-500/30 space-y-2">
          <div className="flex items-center gap-2 text-xs font-medium text-rose-300">
            <AlertTriangle size={14} /> Failures — tap to create a bug report
          </div>
          {results.filter((r) => r.status === 'fail').map((r) => (
            <button
              key={r.id}
              onClick={() => onOpenBugReport(r)}
              className="w-full flex items-center justify-between rounded-xl bg-slate-800/60 px-3 py-2.5 text-left hover:bg-slate-800"
            >
              <div className="min-w-0 pr-2">
                <div className="text-xs text-slate-200 truncate">{r.title}</div>
                {r.error_type && <div className="text-[11px] text-rose-300/80">{r.error_type}</div>}
              </div>
              <ChevronRight size={14} className="text-slate-500 shrink-0" />
            </button>
          ))}
        </Card>
      )}

      <div className="space-y-2">
        <div className="text-xs font-medium text-slate-300">All tests</div>
        {results.map((r) => {
          const sample = samples.find((s) => s.result_id === r.id);
          const isOpen = expanded === r.id;
          return (
            <Card key={r.id} className="overflow-hidden">
              <button className="w-full flex items-center gap-3 p-3.5 text-left" onClick={() => setExpanded(isOpen ? null : r.id)}>
                <StatusIcon status={r.status} />
                <div className="min-w-0 flex-1">
                  <div className="text-xs text-slate-200 leading-snug">{r.title}</div>
                  <div className="text-[11px] text-slate-500">
                    {r.measured_ms !== null ? `${Math.round(r.measured_ms)} ms · ` : ''}attempt {r.attempt}
                    {r.notes ? ' · has notes' : ''}
                  </div>
                </div>
              </button>
              {isOpen && (
                <div className="px-4 pb-4 space-y-2">
                  {r.notes && <div className="text-[11px] text-slate-300 bg-slate-800/60 rounded-lg p-2.5">{r.notes}</div>}
                  {r.error_type && <div className="text-[11px] text-rose-300">{r.error_type}</div>}
                  {sample && (
                    <div className="space-y-1.5">
                      {sample.data_url && (
                        <img src={sample.data_url} alt="captured sample" className="rounded-xl max-h-48 w-auto" />
                      )}
                      {sample.quality.map((m, i) => (
                        <div key={i} className="flex items-center justify-between text-[11px]">
                          <span className="text-slate-400">{m.name}</span>
                          <span className="text-slate-300">{String(m.value)}</span>
                        </div>
                      ))}
                      {sample.findings.map((f, i) => (
                        <div key={i} className="text-[11px] text-amber-300/90">{f.issue} ({Math.round(f.confidence * 100)}%)</div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

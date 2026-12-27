import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, ChevronRight, X } from 'lucide-react';
import type { AppConfig, CameraInfo, Finding, SampleRecord, TestCase, TestResultRecord } from '@/types';
import { Badge, Bar, Card, StatusIcon } from '@/components/ui';
import { useCameraRunner } from '@/lib/runner';
import { analyzeVideoRecording } from '@/lib/quality';
import { createResult, saveSample, updateResult } from '@/lib/db';

interface Props {
  runId: string;
  cases: TestCase[];
  inventory: CameraInfo[];
  config: AppConfig;
  onComplete: () => void;
}

interface StepState {
  status: 'idle' | 'running' | 'awaiting' | 'done';
  measuredMs: number | null;
  error: string | null;
  analysis: Awaited<ReturnType<typeof import('@/lib/quality').analyzePhoto>> | null;
  videoAnalysis: ReturnType<typeof analyzeVideoRecording> | null;
  photoDataUrl: string | null;
}

export function RunnerScreen({ runId, cases, inventory, config, onComplete }: Props) {
  const [index, setIndex] = useState(0);
  const [state, setState] = useState<StepState>({ status: 'idle', measuredMs: null, error: null, analysis: null, videoAnalysis: null, photoDataUrl: null });
  const [notes, setNotes] = useState('');
  const [resultId, setResultId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [distance, setDistance] = useState<number | null>(null);
  const [savedFlag, setSavedFlag] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const runner = useCameraRunner();
  const runnerRef = useRef(runner);
  runnerRef.current = runner;

  const tc = cases[index];
  const camInfo = useMemo(
    () => inventory.find((c) => c.deviceId === tc?.request.cameraDeviceId) ?? null,
    [inventory, tc],
  );

  const distanceStandard = useMemo(() => {
    if (!tc) return null;
    const key =
      tc.request.target === 'near' ? 'macro / close focus' :
      tc.request.target === 'far' ? 'far focus target' :
      tc.request.mode === 'photo' ? 'main camera detail' : 'main camera detail';
    return config.distances.find((d) => d.appliesTo === key) ?? null;
  }, [config, tc]);

  const distanceVerdict = distance === null || !distanceStandard
    ? null
    : distance < distanceStandard.minCm ? 'Too close' : distance > distanceStandard.maxCm ? 'Too far' : 'Good distance';

  const resetStep = useCallback(() => {
    setState({ status: 'idle', measuredMs: null, error: null, analysis: null, videoAnalysis: null, photoDataUrl: null });
    setNotes('');
    setResultId(null);
    setSavedFlag(false);
    runnerRef.current.stop();
  }, []);

  const execute = useCallback(async () => {
    if (!tc) return;
    setBusy(true);
    setState((s) => ({ ...s, status: 'running', error: null }));
    try {
      const rid = await createResult(runId, { key: tc.key, title: tc.title, category: tc.category, request: tc.request as Record<string, unknown> });
      setResultId(rid);

      const videoEl = videoRef.current;
      if (!videoEl) throw new Error('Preview element missing');

      const { openMs } = await runnerRef.current.openCamera(tc.request, camInfo, videoEl);
      setState((s) => ({ ...s, measuredMs: Math.round(openMs) }));

      if (tc.request.zoom && tc.request.zoom > 1 && camInfo?.zoom) {
        await runnerRef.current.setZoom(tc.request.zoom);
      }
      if (tc.request.flash) await runnerRef.current.setTorch(true);

      let photoDataUrl: string | null = null;
      let videoAnalysis: StepState['videoAnalysis'] = null;

      if (tc.request.capture === 'photo') {
        const shot = await runnerRef.current.capturePhoto();
        photoDataUrl = shot.dataUrl;
        const analysis = await import('@/lib/quality').then((m) => m.analyzePhoto({ imageDataUrl: shot.dataUrl, requested: { w: tc.request.width, h: tc.request.height, zoom: tc.request.zoom, flash: tc.request.flash } }));
        setState((s) => ({ ...s, analysis, photoDataUrl }));
      } else if (tc.request.capture === 'video') {
        const rec = await runnerRef.current.recordVideo(tc.request.videoMs ?? 5000);
        videoAnalysis = analyzeVideoRecording(rec.frameTimestamps, rec.durationMs, tc.request.fps);
        setState((s) => ({ ...s, videoAnalysis }));
      }

      // Switch tests: time reconfiguration after open
      let switchMs: number | null = null;
      if (tc.category === 'switching' && tc.request.cameraDeviceId) {
        switchMs = await runnerRef.current.applyConstraints({ cameraDeviceId: tc.request.cameraDeviceId });
        setState((s) => ({ ...s, measuredMs: Math.round(switchMs ?? openMs) }));
      } else if (tc.category === 'mode-switch' || tc.category === 'format-switch') {
        switchMs = await runnerRef.current.applyConstraints({ width: tc.request.width, fps: tc.request.fps });
        setState((s) => ({ ...s, measuredMs: Math.round(switchMs ?? openMs) }));
      }

      const dist = await runnerRef.current.estimateFocusDistance();
      setDistance(dist);

      if (tc.request.flash) await runnerRef.current.setTorch(false);

      setState((s) => ({
        ...s,
        status: 'awaiting',
        measuredMs: s.measuredMs ?? Math.round(openMs),
      }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unknown error';
      setState((s) => ({ ...s, status: 'awaiting', error: msg }));
      if (resultId) {
        await updateResult(resultId, { status: 'fail', error_type: msg }).catch(() => undefined);
      }
    } finally {
      setBusy(false);
    }
  }, [camInfo, resultId, runId, tc]);

  const persistSample = useCallback(async (status: 'pass' | 'fail' | 'skipped', testerFindings: Finding[]) => {
    if (!resultId || !tc) return;
    const s = state;
    const findings = [...(s.analysis?.findings ?? []), ...(s.videoAnalysis?.findings ?? []), ...testerFindings];
    const metrics = [...(s.analysis?.metrics ?? []), ...(s.videoAnalysis?.metrics ?? [])];
    const kind = tc.request.capture === 'video' ? 'video' : 'photo';
    const sample: Omit<SampleRecord, 'id' | 'created_at'> = {
      run_id: runId,
      result_id: resultId,
      kind,
      data_url: s.photoDataUrl,
      metadata: {
        requested: tc.request,
        actualResolution: s.analysis?.actual ?? null,
        framesSeen: s.videoAnalysis?.framesSeen ?? null,
        avgFps: s.videoAnalysis?.avgFps ?? null,
      },
      quality: metrics,
      findings,
      verdict: status,
    };
    await saveSample(sample).catch(() => undefined);
  }, [resultId, runId, state, tc]);

  const markResult = useCallback(async (status: 'pass' | 'fail' | 'skipped', confirmFindings: Finding[] = []) => {
    setBusy(true);
    try {
      if (resultId) {
        await updateResult(resultId, {
          status,
          measured_ms: state.measuredMs,
          error_type: state.error,
          notes: notes || null,
        });
        if (state.photoDataUrl || state.analysis || state.videoAnalysis) {
          await persistSample(status, confirmFindings);
        }
      }
      runnerRef.current.stop();
      setSavedFlag(true);
      setState((s) => ({ ...s, status: 'done' }));
      if (index + 1 < cases.length) {
        setIndex(index + 1);
        resetStep();
      } else {
        onComplete();
      }
    } finally {
      setBusy(false);
    }
  }, [cases.length, index, notes, onComplete, persistSample, resetStep, resultId, state]);

  const retry = useCallback(() => {
    resetStep();
    window.setTimeout(() => execute(), 100);
  }, [execute, resetStep]);

  useEffect(() => {
    return () => {
      runnerRef.current.stop();
    };
  }, []);

  const progress = ((index) / cases.length) * 100;

  if (!tc) return null;

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
          <span>Test {index + 1} of {cases.length}</span>
          <span className="capitalize">{tc.category}</span>
        </div>
        <Bar value={progress} tone="good" />
      </div>

      <Card className="p-4">
        <div className="text-sm font-medium text-slate-100">{tc.title}</div>
        <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{tc.description}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {camInfo && <Badge tone="info">{camInfo.role}</Badge>}
          {tc.request.width && <Badge>{tc.request.width}×{tc.request.height}</Badge>}
          {tc.request.fps && <Badge>{tc.request.fps} fps</Badge>}
          {tc.request.mode && <Badge>{tc.request.mode}</Badge>}
        </div>
      </Card>

      {distanceStandard && (
        <Card className="p-3">
          <div className="text-xs text-slate-300">
            Suggested distance: <span className="font-medium">{distanceStandard.minCm}–{distanceStandard.maxCm} cm</span>
            {distance !== null && <span> · estimated: {distance} cm — {distanceVerdict}</span>}
            {distance === null && <span className="text-slate-500"> · live distance not measurable on this device</span>}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">{distanceStandard.note}</div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="relative bg-black aspect-[4/3]">
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
          {state.status === 'idle' && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70">
              <button
                onClick={execute}
                disabled={busy}
                className="rounded-full bg-sky-600 hover:bg-sky-500 px-8 py-4 font-medium text-white disabled:opacity-50"
              >
                {busy ? 'Running…' : 'Open camera & run'}
              </button>
            </div>
          )}
          {state.status === 'running' && (
            <div className="absolute top-3 left-3 flex items-center gap-2 rounded-full bg-slate-950/80 px-3 py-1.5 text-xs text-sky-300">
              <span className="h-2 w-2 rounded-full bg-sky-400 animate-pulse" /> Measuring…
            </div>
          )}
          {state.measuredMs !== null && state.status !== 'running' && (
            <div className="absolute top-3 left-3 rounded-full bg-slate-950/80 px-3 py-1.5 text-xs text-slate-200">
              {Math.round(state.measuredMs)} ms
            </div>
          )}
        </div>
      </Card>

      {state.error && (
        <Card className="p-3 border-rose-500/40">
          <div className="flex items-start gap-2 text-xs text-rose-300">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            <div>
              <div className="font-medium">App-detected error</div>
              <div className="mt-0.5 text-rose-200/80">{state.error}</div>
            </div>
          </div>
        </Card>
      )}

      {state.analysis && (
        <Card className="p-4 space-y-2">
          <div className="text-xs font-medium text-slate-300">Quality measurements</div>
          {state.analysis.metrics.map((m) => (
            <div key={m.name} className="flex items-center justify-between text-xs">
              <span className="text-slate-400">{m.name}</span>
              <Badge tone={m.verdict === 'good' ? 'good' : m.verdict === 'warn' ? 'warn' : m.verdict === 'bad' ? 'bad' : 'neutral'}>
                {String(m.value)} · {Math.round(m.confidence * 100)}% conf
              </Badge>
            </div>
          ))}
        </Card>
      )}

      {state.videoAnalysis && (
        <Card className="p-4 space-y-2">
          <div className="text-xs font-medium text-slate-300">Video measurements</div>
          {state.videoAnalysis.metrics.map((m) => (
            <div key={m.name} className="flex items-center justify-between text-xs">
              <span className="text-slate-400">{m.name}</span>
              <Badge tone={m.verdict === 'good' ? 'good' : m.verdict === 'warn' ? 'warn' : 'bad'}>{String(m.value)}</Badge>
            </div>
          ))}
        </Card>
      )}

      {state.analysis?.findings.map((f, i) => (
        <Card key={i} className="p-3 border-amber-500/30">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-medium text-amber-300">{f.issue} — {(f.confidence * 100).toFixed(0)}% confidence</div>
              <div className="text-[11px] text-slate-400 mt-0.5">{f.explanation}</div>
            </div>
          </div>
        </Card>
      ))}

      {state.status === 'awaiting' && (
        <Card className="p-4 space-y-3">
          <div className="text-xs font-medium text-slate-300">Your result</div>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes — what did you see? (optional)"
            className="w-full rounded-xl bg-slate-800 border border-slate-700 px-3 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 min-h-[70px]"
          />
          <div className="grid grid-cols-3 gap-2">
            <button onClick={() => markResult('pass')} disabled={busy} className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-3 text-sm font-medium text-white hover:bg-emerald-500 disabled:opacity-50">
              <Check size={16} /> Pass
            </button>
            <button onClick={() => markResult('fail')} disabled={busy} className="flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 py-3 text-sm font-medium text-white hover:bg-rose-500 disabled:opacity-50">
              <X size={16} /> Fail
            </button>
            <button onClick={() => markResult('skipped')} disabled={busy} className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-700 py-3 text-sm font-medium text-slate-200 hover:bg-slate-600 disabled:opacity-50">
              Skip
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={retry} disabled={busy} className="text-xs text-slate-400 hover:text-slate-200 py-1.5">
              Retry this test
            </button>
            {state.photoDataUrl && (
              <a href={state.photoDataUrl} target="_blank" rel="noreferrer" className="text-xs text-sky-400 hover:text-sky-300 py-1.5 text-center">
                View captured sample
              </a>
            )}
          </div>
        </Card>
      )}

      {state.status === 'done' && (
        <div className="flex items-center gap-2 text-xs text-emerald-300">
          <StatusIcon status="pass" /> Saved. Moving on…
        </div>
      )}

      {index > 0 && (
        <button onClick={() => { setIndex(index - 1); resetStep(); }} className="flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200">
          <ChevronRight size={12} className="rotate-180" /> Previous test
        </button>
      )}
    </div>
  );
}

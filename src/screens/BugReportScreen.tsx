import { useEffect, useMemo, useState } from 'react';
import { Copy, Share2 } from 'lucide-react';
import type { SampleRecord, TestResultRecord, TestRunRecord } from '@/types';
import { Card } from '@/components/ui';
import { buildReport, reportToText, shareReport, smsLink } from '@/lib/report';
import { getSamples } from '@/lib/db';

interface Props {
  run: TestRunRecord;
  result: TestResultRecord;
  onClose: () => void;
}

export function BugReportScreen({ run, result, onClose }: Props) {
  const [report, setReport] = useState<ReturnType<typeof buildReport> | null>(null);
  const [sample, setSample] = useState<SampleRecord | null>(null);
  const [shareState, setShareState] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getSamples(run.id)
      .then((ss) => {
        if (!alive) return;
        const s = ss.find((x) => x.result_id === result.id) ?? null;
        setSample(s);
        setReport(buildReport(run, result, ss, run.scores));
      })
      .catch(() => alive && setReport(buildReport(run, result, [], run.scores)));
    return () => {
      alive = false;
    };
  }, [result, run]);

  const text = useMemo(() => (report ? reportToText(report) : ''), [report]);

  if (!report) return <Card className="p-4 text-sm text-slate-400">Building report…</Card>;

  const fields: [string, keyof typeof report][] = [
    ['Title', 'title'],
    ['Device', 'device'],
    ['OS', 'os'],
    ['Camera', 'camera'],
    ['Feature / mode', 'feature'],
    ['Requested settings', 'requested'],
    ['Expected', 'expected'],
    ['Actual', 'actual'],
    ['Measured time', 'measuredTime'],
    ['Error', 'errorType'],
    ['Quality issue', 'qualityIssue'],
    ['Notes', 'notes'],
  ];

  const handleShare = async () => {
    const outcome = await shareReport(text);
    setShareState(outcome === 'shared' ? 'Shared via your device' : outcome === 'copied' ? 'Copied to clipboard (no sharing sheet available)' : 'Sharing failed — copy the text instead');
  };

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        {fields.map(([label, key]) => (
          <label key={key} className="block">
            <span className="text-[11px] text-slate-400">{label}</span>
            {key === 'notes' || key === 'expected' || key === 'actual' ? (
              <textarea
                value={report[key]}
                onChange={(e) => setReport({ ...report, [key]: e.target.value })}
                className="mt-1 w-full rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-slate-100 min-h-[54px]"
              />
            ) : (
              <input
                value={report[key]}
                onChange={(e) => setReport({ ...report, [key]: e.target.value })}
                className="mt-1 w-full rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-slate-100"
              />
            )}
          </label>
        ))}
      </Card>

      {sample?.data_url && (
        <Card className="p-4">
          <div className="text-xs text-slate-300 mb-2">Attached sample (downscaled)</div>
          <img src={sample.data_url} alt="sample" className="rounded-xl max-h-56 w-auto" />
          <label className="mt-2 flex items-center gap-2 text-[11px] text-slate-400">
            <input type="checkbox" checked readOnly className="accent-sky-500" /> Attach this image when sharing
          </label>
        </Card>
      )}

      <Card className="p-4">
        <div className="text-xs text-slate-300 mb-2">Report preview</div>
        <pre className="text-[10px] text-slate-400 whitespace-pre-wrap font-mono max-h-64 overflow-y-auto">{text}</pre>
      </Card>

      <div className="flex gap-3 sticky bottom-4">
        <button onClick={onClose} className="rounded-2xl border border-slate-700 bg-slate-900 px-5 py-3.5 text-sm text-slate-300">
          Close
        </button>
        <a
          href={smsLink(text)}
          className="flex-1 flex items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-800 text-slate-200 font-medium text-sm"
        >
          <Copy size={16} /> Via SMS
        </a>
        <button
          onClick={handleShare}
          className="flex-1 flex items-center justify-center gap-2 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-medium text-sm"
        >
          <Share2 size={16} /> Share
        </button>
      </div>
      {shareState && <div className="text-xs text-slate-400 text-center pb-2">{shareState}</div>}
    </div>
  );
}

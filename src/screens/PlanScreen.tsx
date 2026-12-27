import { Clock, ListChecks } from 'lucide-react';
import type { TestCase } from '@/types';
import { Badge, Card } from '@/components/ui';
import { estimateDuration } from '@/lib/testgen';

interface Props {
  cases: TestCase[];
  quick: boolean;
  onRun: () => void;
  onBack: () => void;
}

export function PlanScreen({ cases, quick, onRun, onBack }: Props) {
  return (
    <div className="space-y-4">
      <Card className="p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
            <ListChecks size={16} className="text-sky-400" /> {quick ? 'Quick' : 'Full'} test plan
          </div>
          <div className="flex items-center gap-2">
            <Badge tone="info"><Clock size={12} /> {estimateDuration(cases)}</Badge>
            <Badge>{cases.length} tests</Badge>
          </div>
        </div>
        <p className="mt-2 text-xs text-slate-400">
          Generated from the cameras and features this app can access. Unsupported combinations are excluded — they are never
          counted as failures.
        </p>
      </Card>

      <div className="space-y-2">
        {cases.map((tc, i) => (
          <Card key={tc.key} className="p-3.5">
            <div className="flex gap-3">
              <div className="text-xs text-slate-500 font-mono pt-0.5">{i + 1}</div>
              <div className="min-w-0">
                <div className="text-sm text-slate-100 leading-snug">{tc.title}</div>
                <div className="text-[11px] text-slate-400 mt-1">{tc.description}</div>
                <Badge>{tc.category}</Badge>
              </div>
            </div>
          </Card>
        ))}
      </div>

      <div className="flex gap-3 sticky bottom-4">
        <button onClick={onBack} className="rounded-2xl border border-slate-700 bg-slate-900 px-5 py-3.5 text-sm text-slate-300">
          Back
        </button>
        <button
          onClick={onRun}
          disabled={cases.length === 0}
          className="flex-1 rounded-2xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-medium py-3.5 transition-colors"
        >
          Start {quick ? 'quick' : 'full'} run
        </button>
      </div>
    </div>
  );
}

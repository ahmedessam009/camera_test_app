import { AlertTriangle, CheckCircle2, CircleDashed, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Verification } from '@/types';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`bg-slate-900/60 border border-slate-800 rounded-2xl ${className}`}>{children}</div>;
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'good' | 'warn' | 'bad' | 'neutral' | 'info' }) {
  const tones: Record<string, string> = {
    good: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    warn: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    bad: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    neutral: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    info: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  };
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}>{children}</span>;
}

export function VerificationBadge({ v }: { v: Verification }) {
  if (v === 'verified') return <Badge tone="good"><CheckCircle2 size={12} /> Verified</Badge>;
  if (v === 'reported') return <Badge tone="info"><CircleDashed size={12} /> Reported</Badge>;
  if (v === 'not_tested') return <Badge tone="warn"><AlertTriangle size={12} /> Not tested</Badge>;
  return <Badge tone="neutral"><XCircle size={12} /> Not exposed</Badge>;
}

export function ScoreRing({ score, label }: { score: number | null; label: string }) {
  const s = score ?? null;
  const color = s === null ? 'text-slate-400' : s >= 80 ? 'text-emerald-400' : s >= 50 ? 'text-amber-400' : 'text-rose-400';
  return (
    <div className="flex flex-col items-center">
      <div className={`text-3xl font-bold tabular-nums ${color}`}>{s === null ? '—' : s}</div>
      <div className="text-[11px] text-slate-400 text-center mt-1">{label}</div>
    </div>
  );
}

export function StatusIcon({ status }: { status: string }) {
  if (status === 'pass') return <CheckCircle2 size={20} className="text-emerald-400" />;
  if (status === 'fail') return <XCircle size={20} className="text-rose-400" />;
  if (status === 'skipped') return <CircleDashed size={20} className="text-slate-500" />;
  return <CircleDashed size={20} className="text-slate-600" />;
}

export function Bar({ value, tone }: { value: number; tone?: 'good' | 'warn' | 'bad' }) {
  const bg = tone === 'bad' ? 'bg-rose-500' : tone === 'warn' ? 'bg-amber-500' : 'bg-emerald-500';
  return (
    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
      <div className={`h-full rounded-full transition-all duration-500 ${bg}`} style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
    </div>
  );
}

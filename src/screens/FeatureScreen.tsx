import { Check, Pencil, X } from 'lucide-react';
import { useState } from 'react';
import type { FeatureInfo } from '@/types';
import { Card, VerificationBadge } from '@/components/ui';

interface Props {
  features: FeatureInfo[];
  onOverride: (id: string, verification: 'verified' | 'not_tested', note?: string) => void;
}

export function FeatureScreen({ features, onOverride }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [note, setNote] = useState('');

  return (
    <div className="space-y-3">
      <Card className="p-4">
        <p className="text-xs text-slate-400 leading-relaxed">
          Only modes this app can actually reach are marked accessible. Manufacturer-camera modes (portrait, night, panorama…) are
          usually hidden from third-party apps — you can mark them as <span className="text-amber-300">manually observed</span> with a note.
        </p>
      </Card>

      {features.map((f) => (
        <Card key={f.id} className="p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-sm font-medium text-slate-100">{f.name}</div>
              {f.note && <div className="text-[11px] text-slate-400 mt-0.5">{f.note}</div>}
              {editing === f.id && (
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="What did you observe manually?"
                  className="mt-2 w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500"
                />
              )}
            </div>
            <VerificationBadge v={f.verification} />
          </div>

          <div className="mt-3 flex gap-2">
            {editing === f.id ? (
              <>
                <button
                  onClick={() => {
                    onOverride(f.id, 'verified', note || 'Manually observed in manufacturer camera app');
                    setEditing(null);
                    setNote('');
                  }}
                  className="flex-1 flex items-center justify-center gap-1 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-xs py-2"
                >
                  <Check size={13} /> Mark manually observed
                </button>
                <button onClick={() => { setEditing(null); setNote(''); }} className="flex items-center justify-center gap-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-400 text-xs py-2 px-3">
                  <X size={13} />
                </button>
              </>
            ) : (
              <button
                onClick={() => setEditing(f.id)}
                className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200"
              >
                <Pencil size={12} /> Add manual observation
              </button>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}

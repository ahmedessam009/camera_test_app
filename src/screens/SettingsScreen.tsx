import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import type { AppConfig } from '@/types';
import { Card } from '@/components/ui';
import { saveConfig } from '@/lib/db';

interface Props {
  config: AppConfig;
  onChange: (c: AppConfig) => void;
}

export function SettingsScreen({ config, onChange }: Props) {
  const [local, setLocal] = useState<AppConfig>(config);
  const [saved, setSaved] = useState(false);

  useEffect(() => setLocal(config), [config]);

  const setThreshold = (key: keyof AppConfig['thresholds'], value: number) => {
    setLocal({ ...local, thresholds: { ...local.thresholds, [key]: value } });
  };

  const save = async () => {
    onChange(local);
    await saveConfig(local).catch(() => undefined);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  };

  const thresholdFields: [string, keyof AppConfig['thresholds'], string][] = [
    ['Startup target (ms)', 'startupMs', 'Open-camera time considered acceptable'],
    ['Camera switch target (ms)', 'switchMs', 'Rear ↔ front switch considered acceptable'],
    ['Mode switch target (ms)', 'modeSwitchMs', 'Photo ↔ video reconfiguration target'],
    ['Format switch target (ms)', 'formatSwitchMs', 'Resolution/fps change target'],
    ['Minimum sharpness (0–100)', 'minSharpness', 'Photo samples below this are flagged'],
    ['Minimum exposure score', 'minExposureScore', 'Photos darker/brighter than this are flagged'],
    ['Minimum noise score', 'minNoiseScore', 'Photos noisier than this are flagged'],
  ];

  return (
    <div className="space-y-4">
      <Card className="p-4 space-y-3">
        <div className="text-sm font-medium text-slate-200">Timing thresholds</div>
        {thresholdFields.map(([label, key, hint]) => (
          <label key={key} className="block">
            <span className="text-xs text-slate-300">{label}</span>
            <input
              type="number"
              value={local.thresholds[key]}
              onChange={(e) => setThreshold(key, Number(e.target.value))}
              className="mt-1 w-full rounded-xl bg-slate-800 border border-slate-700 px-3 py-2 text-xs text-slate-100"
            />
            <span className="text-[10px] text-slate-500">{hint}</span>
          </label>
        ))}
      </Card>

      <Card className="p-4 space-y-3">
        <div className="text-sm font-medium text-slate-200">Distance standards</div>
        <p className="text-[11px] text-slate-500">
          Standards are per camera type and test technology — one distance is not right for every camera and scene.
        </p>
        {local.distances.map((d) => (
          <div key={d.id} className="rounded-xl bg-slate-800/60 p-3 space-y-2">
            <div className="text-xs text-slate-300">{d.appliesTo}</div>
            <div className="flex gap-2">
              <input
                type="number"
                value={d.minCm}
                onChange={(e) => setLocal({ ...local, distances: local.distances.map((x) => (x.id === d.id ? { ...x, minCm: Number(e.target.value) } : x)) })}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-2 py-1.5 text-xs text-slate-100"
              />
              <span className="text-xs text-slate-500 self-center">–</span>
              <input
                type="number"
                value={d.maxCm}
                onChange={(e) => setLocal({ ...local, distances: local.distances.map((x) => (x.id === d.id ? { ...x, maxCm: Number(e.target.value) } : x)) })}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-2 py-1.5 text-xs text-slate-100"
              />
              <span className="text-xs text-slate-500 self-center">cm</span>
            </div>
          </div>
        ))}
      </Card>

      <Card className="p-4 space-y-3">
        <div className="text-sm font-medium text-slate-200">Privacy</div>
        <label className="flex items-center gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={local.privacyKeepOnDevice}
            onChange={(e) => setLocal({ ...local, privacyKeepOnDevice: e.target.checked })}
            className="accent-sky-500"
          />
          Keep test data on this device by default
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-300">
          <input
            type="checkbox"
            checked={local.allowUpload}
            onChange={(e) => setLocal({ ...local, allowUpload: e.target.checked })}
            className="accent-sky-500"
          />
          Allow uploading captured samples (asks each time)
        </label>
        <p className="text-[10px] text-slate-500">
          Analysis runs on this device. Nothing is uploaded unless you enable it and confirm per run.
        </p>
      </Card>

      <div className="sticky bottom-4 flex gap-3">
        <button onClick={save} className="flex-1 flex items-center justify-center gap-2 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-medium py-3.5 text-sm">
          <Save size={16} /> {saved ? 'Saved' : 'Save settings'}
        </button>
      </div>
    </div>
  );
}

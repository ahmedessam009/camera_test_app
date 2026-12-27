import { Crop, Focus, Gauge, Sun, Video } from 'lucide-react';
import type { CameraInfo } from '@/types';
import { Badge, Card, VerificationBadge } from '@/components/ui';

export function InventoryScreen({ inventory }: { inventory: CameraInfo[] }) {
  if (inventory.length === 0) {
    return (
      <Card className="p-4 text-sm text-slate-300">
        No cameras detected yet. Allow camera permission and re-scan. A third-party app cannot see every camera the manufacturer's app uses — hidden sensors will not appear here.
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <p className="text-xs text-slate-400 leading-relaxed">
          <span className="font-medium text-slate-300">Why some specs are missing:</span> browsers expose cameras through generic
          APIs. Lens details (aperture, sensor size, optical stabilization) are usually <span className="text-amber-300">not exposed by the operating
          system</span> to this app. Items marked <span className="text-sky-300">Reported</span> come from the device; <span className="text-emerald-300">Verified</span> items were
          opened and tested by this app. Nothing here is invented.
        </p>
      </Card>

      {inventory.map((cam) => (
        <Card key={cam.deviceId} className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-medium text-slate-100 text-sm">{cam.label}</div>
              <div className="text-[11px] text-slate-400">
                {cam.facing} · likely {cam.role} · id …{cam.deviceId.slice(-8)}
              </div>
            </div>
            <VerificationBadge v={cam.verification} />
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-xl bg-slate-800/60 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-slate-300 font-medium"><Focus size={13} /> Photo</div>
              {cam.megapixels !== null ? (
                <div className="text-slate-400">~{cam.megapixels} MP max ({cam.resolutions[0] ? `${cam.resolutions[0].w}×${cam.resolutions[0].h}` : 'n/a'})</div>
              ) : (
                <div className="text-amber-300/80">Sensor resolution not exposed</div>
              )}
              <div className="flex flex-wrap gap-1">
                {cam.resolutions.slice(0, 4).map((r) => (
                  <Badge key={`${r.w}x${r.h}`}>{r.w}×{r.h}</Badge>
                ))}
                {cam.resolutions.length === 0 && <span className="text-slate-500">not exposed</span>}
              </div>
            </div>

            <div className="rounded-xl bg-slate-800/60 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-slate-300 font-medium"><Video size={13} /> Video</div>
              {cam.videoFormats.length > 0 ? (
                <div className="text-slate-400">
                  up to {Math.max(...cam.videoFormats.map((v) => v.w))}×{Math.max(...cam.videoFormats.map((v) => v.h))} @{' '}
                  {Math.max(...cam.videoFormats.map((v) => v.fps))} fps
                </div>
              ) : (
                <div className="text-slate-500">not exposed</div>
              )}
              {cam.fpsRanges.length > 0 && (
                <div className="text-slate-500">{cam.fpsRanges[0]}–{cam.fpsRanges[1]} fps range</div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {cam.zoom && <Badge tone="info"><Gauge size={12} /> zoom {cam.zoom.min}–{cam.zoom.max}×</Badge>}
            {cam.torch ? <Badge tone="info">torch</Badge> : <Badge>flash not exposed</Badge>}
            {cam.focusModes.length > 0 && <Badge tone="info">focus: {cam.focusModes.join('/')}</Badge>}
            {cam.exposureModes.length > 0 && <Badge tone="info"><Sun size={12} /> exposure: {cam.exposureModes.join('/')}</Badge>}
            {cam.whiteBalanceModes.length > 0 && <Badge tone="info">WB control</Badge>}
            {cam.stabilization && <Badge tone="info">stabilization control</Badge>}
            {cam.distanceInfo && <Badge tone="info"><Crop size={12} /> focus distance readable</Badge>}
            {!cam.zoom && !cam.torch && cam.focusModes.length === 0 && (
              <span className="text-[11px] text-amber-300/80">Open this camera once to reveal its controls — run a test that uses it.</span>
            )}
          </div>

          <div className="text-[11px] text-slate-500">
            Aperture, sensor size, optical stabilization, and lens details are not exposed by the operating system to web apps.
          </div>
        </Card>
      ))}
    </div>
  );
}

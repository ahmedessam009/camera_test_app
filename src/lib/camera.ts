import type { CameraInfo, FeatureInfo, TestRequest } from '@/types';

export interface ProbeResult {
  stream: MediaStream;
  track: MediaStreamTrack;
  capabilities: MediaTrackCapabilities & Record<string, unknown>;
  settings: MediaTrackSettings & Record<string, unknown>;
  resolutions: { w: number; h: number }[];
  videoFormats: { w: number; h: number; fps: number }[];
  megapixels: number | null;
}

export async function enumerateCameras(): Promise<CameraInfo[]> {
  const devices = await navigator.mediaDevices.enumerateDevices();
  const cams = devices.filter((d) => d.kind === 'videoinput');

  // Opening one stream first (before the labeling pass) improves labels on Chrome/Android.
  if (cams.length > 0) {
    try {
      const probe = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      probe.getTracks().forEach((t) => t.stop());
    } catch {
      // fall through: labels may be generic without permission
    }
  }

  const out: CameraInfo[] = [];
  const devicesAfter = await navigator.mediaDevices.enumerateDevices();
  for (const d of devicesAfter.filter((x) => x.kind === 'videoinput')) {
    const label = d.label || 'Camera (label requires permission)';
    const lower = label.toLowerCase();
    let facing: CameraInfo['facing'] = 'unknown';
    if (/front|user|face/.test(lower)) facing = 'front';
    else if (/back|rear|environment|wide|tele|ultra/.test(lower)) facing = 'rear';
    else if (/external|virtual/.test(lower)) facing = 'external';

    let role = 'main';
    if (/ultra|0\.5|wide-angle|120/.test(lower)) role = 'ultra-wide';
    else if (/tele|zoom|3x|5x|10x/.test(lower)) role = 'telephoto';
    else if (/macro/.test(lower)) role = 'macro';
    else if (/depth|ir /.test(lower)) role = 'depth';
    else if (facing === 'front') role = 'selfie';
    else if (/wide|main|back|rear/.test(lower)) role = 'main';

    out.push({
      deviceId: d.deviceId,
      label,
      facing,
      role,
      isPhysical: false,
      megapixels: null,
      resolutions: [],
      videoFormats: [],
      fpsRanges: [],
      zoom: null,
      exposureModes: [],
      whiteBalanceModes: [],
      focusModes: [],
      torch: false,
      stabilization: false,
      distanceInfo: false,
      raw: {},
      verification: d.label ? 'reported' : 'not_exposed',
    });
  }
  return out;
}

export async function probeCamera(deviceId: string | undefined, facingMode?: 'user' | 'environment'): Promise<ProbeResult> {
  const constraints: MediaStreamConstraints = {
    video: {
      ...(deviceId ? { deviceId: { exact: deviceId } } : facingMode ? { facingMode: { ideal: facingMode } } : {}),
      width: { ideal: 1920 },
      height: { ideal: 1080 },
    },
    audio: false,
  };
  const stream = await navigator.mediaDevices.getUserMedia(constraints);
  const track = stream.getVideoTracks()[0];
  if (!track) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error('No video track returned');
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const caps: MediaTrackCapabilities & Record<string, any> = track.getCapabilities?.() ?? {};
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const settings: MediaTrackSettings & Record<string, any> = track.getSettings?.() ?? {};

  const resolutions: { w: number; h: number }[] = [];
  if (caps.width && caps.height) {
    const wMin = caps.width.min ?? 0;
    const wMax = caps.width.max ?? 0;
    const hMin = caps.height.min ?? 0;
    const hMax = caps.height.max ?? 0;
    const common: [number, number][] = [
      [640, 480], [1280, 720], [1920, 1080], [2560, 1440],
      [3840, 2160], [7680, 4320], [4096, 3072], [4128, 3096],
    ];
    for (const [w, h] of common) {
      if (w >= wMin && w <= wMax && h >= hMin && h <= hMax) resolutions.push({ w, h });
    }
    if (resolutions.length === 0 && wMax > 0) resolutions.push({ w: wMax, h: hMax });
  }

  const videoFormats: { w: number; h: number; fps: number }[] = [];
  if (caps.frameRate) {
    const fpsMax = Math.round(caps.frameRate.max ?? 30);
    const fpsList = new Set<number>([30]);
    for (const f of [60, 120, 240]) if (fpsMax >= f) fpsList.add(f);
    for (const r of resolutions) for (const f of fpsList) videoFormats.push({ w: r.w, h: r.h, fps: f });
    if (videoFormats.length === 0) videoFormats.push({ w: settings.width ?? 640, h: settings.height ?? 480, fps: 30 });
  }

  const wMax = caps.width?.max ?? 0;
  const hMax = caps.height?.max ?? 0;
  const megapixels = wMax > 0 ? Math.round((wMax * hMax) / 1_000_000 * 10) / 10 : null;

  return { stream, track, capabilities: caps, settings, resolutions, videoFormats, megapixels };
}

export function buildCameraInfo(
  base: CameraInfo,
  probe: ProbeResult,
): CameraInfo {
  const caps = probe.capabilities;
  return {
    ...base,
    megapixels: probe.megapixels,
    resolutions: probe.resolutions,
    videoFormats: probe.videoFormats,
    fpsRanges: caps.frameRate ? [caps.frameRate.min ?? 0, caps.frameRate.max ?? 0] : [],
    zoom: caps.zoom
      ? {
          min: (caps.zoom as { min?: number }).min ?? 1,
          max: (caps.zoom as { max?: number }).max ?? 1,
          step: (caps.zoom as { step?: number }).step ?? 0.1,
        }
      : null,
    exposureModes: Array.isArray(caps.exposureMode) ? (caps.exposureMode as string[]) : [],
    whiteBalanceModes: Array.isArray(caps.whiteBalanceMode) ? (caps.whiteBalanceMode as string[]) : [],
    focusModes: Array.isArray(caps.focusMode) ? (caps.focusMode as string[]) : [],
    torch: 'torch' in caps,
    stabilization: 'stabilization' in caps,
    distanceInfo: 'focusDistance' in caps,
    raw: { capabilities: caps, settings: probe.settings },
    verification: 'verified',
  };
}

export function discoverFeatures(caps: MediaTrackCapabilities & Record<string, unknown>): FeatureInfo[] {
  const f: FeatureInfo[] = [];
  const has = (k: string) => k in caps;
  const mediaRecorderOk = typeof MediaRecorder !== 'undefined';
  f.push({ id: 'photo', name: 'Photo capture', accessible: true, verification: 'verified' });
  f.push({ id: 'video', name: 'Video recording (MediaRecorder)', accessible: mediaRecorderOk, verification: mediaRecorderOk ? 'verified' : 'not_exposed' });
  f.push({ id: 'flash', name: 'Flash / torch', accessible: has('torch'), verification: has('torch') ? 'verified' : 'not_exposed' });
  f.push({ id: 'zoom', name: 'Zoom control', accessible: has('zoom'), verification: has('zoom') ? 'verified' : 'not_exposed' });
  f.push({ id: 'focus', name: 'Autofocus control (focusMode / focusDistance)', accessible: has('focusMode'), verification: has('focusMode') ? 'verified' : 'not_exposed' });
  f.push({ id: 'exposure', name: 'Manual exposure (exposureMode)', accessible: has('exposureMode'), verification: has('exposureMode') ? 'verified' : 'not_exposed' });
  f.push({ id: 'wb', name: 'White balance control', accessible: has('whiteBalanceMode'), verification: has('whiteBalanceMode') ? 'verified' : 'not_exposed' });
  f.push({ id: 'stabilization', name: 'Image stabilization control', accessible: has('stabilization'), verification: has('stabilization') ? 'verified' : 'not_exposed' });
  f.push({ id: 'portrait', name: 'Portrait / bokeh', accessible: false, verification: 'not_tested', note: 'Not exposed to web apps; manually observe in manufacturer camera app.' });
  f.push({ id: 'night', name: 'Night mode', accessible: false, verification: 'not_tested', note: 'Manufacturer-camera-only unless manually observed.' });
  f.push({ id: 'panorama', name: 'Panorama', accessible: false, verification: 'not_tested', note: 'Manufacturer-camera-only unless manually observed.' });
  f.push({ id: 'slowmo', name: 'Slow motion', accessible: false, verification: 'not_tested', note: 'Manufacturer-camera-only unless manually observed.' });
  f.push({ id: 'timelapse', name: 'Time-lapse', accessible: false, verification: 'not_tested', note: 'Manufacturer-camera-only unless manually observed.' });
  f.push({ id: 'hdr', name: 'HDR capture', accessible: false, verification: 'not_exposed', note: 'Web camera APIs do not expose HDR toggles.' });
  return f;
}

export function constraintsFor(req: TestRequest, caps: MediaTrackCapabilities & Record<string, unknown>): MediaStreamConstraints {
  const video: MediaTrackConstraints = {};
  if (req.cameraDeviceId) video.deviceId = { exact: req.cameraDeviceId };
  else if (req.facingMode) video.facingMode = { ideal: req.facingMode };
  if (req.width) video.width = { ideal: req.width };
  if (req.height) video.height = { ideal: req.height };
  if (req.fps && caps.frameRate) video.frameRate = { ideal: Math.min(req.fps, (caps.frameRate as { max?: number }).max ?? req.fps) };
  return { video, audio: req.capture === 'video' };
}

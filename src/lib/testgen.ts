import type { CameraInfo, FeatureInfo, TestCase } from '@/types';

function pickTopResolutions(cam: CameraInfo, count: number): { w: number; h: number }[] {
  const sorted = [...cam.resolutions].sort((a, b) => b.w * b.h - a.w * a.h);
  const out: { w: number; h: number }[] = [];
  const seen = new Set<number>();
  for (const r of sorted) {
    const ratio = Math.round((r.w / r.h) * 10);
    if (!seen.has(ratio)) {
      seen.add(ratio);
      out.push(r);
    }
    if (out.length >= count) break;
  }
  return out;
}

function pickFps(cam: CameraInfo): number {
  const max = cam.fpsRanges[1] ?? 30;
  if (max >= 60) return 60;
  return Math.max(30, Math.round(max) || 30);
}

export function generateTestCases(inventory: CameraInfo[], features: FeatureInfo[], quick: boolean): TestCase[] {
  const cases: TestCase[] = [];
  const verified = inventory.filter((c) => c.verification === 'verified');
  const cams = verified.length > 0 ? verified : inventory.slice(0, 1);
  if (cams.length === 0) return cases;

  const main = cams.find((c) => c.facing === 'rear') ?? cams[0];
  const featureOn = (id: string) => features.find((f) => f.id === id)?.accessible === true;

  // Startup: main camera only (quick) or every camera (full)
  const startupCams = quick ? [main] : cams;
  for (const cam of startupCams) {
    cases.push({
      key: `startup-${cam.deviceId.slice(-6)}`,
      title: `Open ${cam.role} camera — measure startup time`,
      category: 'startup',
      request: { cameraDeviceId: cam.deviceId, cameraLabel: cam.label, capture: 'none' },
      description: 'Tap start, then wait until the live preview is smooth. The app times from open to first usable frame.',
    });
  }

  // Switching between cameras
  if (cams.length > 1) {
    for (let i = 1; i < cams.length; i++) {
      cases.push({
        key: `switch-${i}-${cams[i].deviceId.slice(-6)}`,
        title: `Switch ${main.role} → ${cams[i].role} → back`,
        category: 'switching',
        request: { cameraDeviceId: cams[i].deviceId, cameraLabel: cams[i].label, capture: 'none' },
        description: 'The app switches from the main camera to this one and back, timing each transition.',
      });
    }
  }

  // Photo capture
  for (const cam of quick ? [main] : cams) {
    const sizes = pickTopResolutions(cam, quick ? 1 : 2);
    for (const size of sizes) {
      cases.push({
        key: `photo-${cam.deviceId.slice(-6)}-${size.w}`,
        title: `Capture photo — ${cam.role} at ${size.w}×${size.h}`,
        category: 'photo',
        request: {
          cameraDeviceId: cam.deviceId,
          cameraLabel: cam.label,
          mode: 'photo',
          width: size.w,
          height: size.h,
          capture: 'photo',
          target: 'none',
        },
        description: 'Frame a detailed, well-lit subject. The app captures and analyzes sharpness, exposure, noise, and color.',
      });
    }
  }

  // Video capture
  for (const cam of quick ? [main] : cams) {
    if (!featureOn('video')) break;
    const best = cam.videoFormats[cam.videoFormats.length - 1] ?? { w: 1280, h: 720, fps: 30 };
    cases.push({
      key: `video-${cam.deviceId.slice(-6)}-${best.w}x${best.fps}`,
      title: `Record video — ${cam.role} at ${best.w}×${best.h} @ ${best.fps} fps`,
      category: 'video',
      request: {
        cameraDeviceId: cam.deviceId,
        cameraLabel: cam.label,
        mode: 'video',
        width: best.w,
        height: best.h,
        fps: best.fps,
        capture: 'video',
        videoMs: quick ? 3000 : 6000,
      },
      description: 'Hold the phone steady. The app records a short clip and checks frames, timing, and metadata.',
    });
  }

  // Mode switching (photo ↔ video ↔ any accessible mode)
  const modes = ['photo', 'video'].filter((m) => m === 'photo' || featureOn('video'));
  if (modes.length > 1) {
    cases.push({
      key: 'mode-switch-photo-video',
      title: 'Switch mode photo → video → photo',
      category: 'mode-switch',
      request: { cameraDeviceId: main.deviceId, cameraLabel: main.label, mode: 'video', capture: 'none' },
      description: 'The app times how long the preview takes to reconfigure between photo and video modes.',
    });
  }

  // Format switch: change resolution/frame rate
  if (!quick && featureOn('video')) {
    const best = main.videoFormats[main.videoFormats.length - 1];
    if (best && main.videoFormats.length > 1) {
      const alt = main.videoFormats[0];
      cases.push({
        key: 'format-switch-video',
        title: `Switch video format ${best.w}×${best.h}@${best.fps} → ${alt.w}×${alt.h}@${alt.fps}`,
        category: 'format-switch',
        request: { cameraDeviceId: main.deviceId, cameraLabel: main.label, mode: 'video', width: alt.w, height: alt.h, fps: alt.fps, capture: 'none' },
        description: 'The app times reconfiguration when changing video resolution and frame rate.',
      });
    }
  }

  // Focus near/far
  cases.push({
    key: 'focus-near',
    title: 'Autofocus — near target',
    category: 'focus',
    request: { cameraDeviceId: main.deviceId, cameraLabel: main.label, mode: 'photo', capture: 'photo', target: 'near' },
    description: 'Hold a detailed object about 15–25 cm from the lens. The app measures time to focus-lock, then captures.',
  });
  cases.push({
    key: 'focus-far',
    title: 'Autofocus — far target',
    category: 'focus',
    request: { cameraDeviceId: main.deviceId, cameraLabel: main.label, mode: 'photo', capture: 'photo', target: 'far' },
    description: 'Aim at a detailed scene several meters away. The app measures time to focus-lock, then captures.',
  });

  // Flash
  if (featureOn('flash')) {
    cases.push({
      key: 'flash-on',
      title: 'Capture with flash ON',
      category: 'flash',
      request: { cameraDeviceId: main.deviceId, cameraLabel: main.label, mode: 'photo', capture: 'photo', flash: true },
      description: 'Dim the lights if possible. The app turns the torch on and captures; check even illumination.',
    });
    cases.push({
      key: 'flash-off',
      title: 'Capture with flash OFF',
      category: 'flash',
      request: { cameraDeviceId: main.deviceId, cameraLabel: main.label, mode: 'photo', capture: 'photo', flash: false },
      description: 'Same framing as the flash-on test for comparison.',
    });
  }

  // Zoom
  if (main.zoom) {
    const z = main.zoom;
    const levels = quick ? [1] : [1, z.max];
    for (const level of levels) {
      cases.push({
        key: `zoom-${level}`,
        title: `Zoom to ${level}× and capture`,
        category: 'zoom',
        request: { cameraDeviceId: main.deviceId, cameraLabel: main.label, mode: 'photo', capture: 'photo', zoom: level },
        description: 'The app applies zoom, measures the switch delay, and captures. Watch for pauses or jumps in the preview.',
      });
    }
  }

  // Stabilization (full runs only)
  if (!quick && featureOn('video') && featureOn('stabilization')) {
    cases.push({
      key: 'stab-video',
      title: 'Stabilization check — handheld video',
      category: 'stabilization',
      request: { cameraDeviceId: main.deviceId, cameraLabel: main.label, mode: 'video', capture: 'video', videoMs: 6000 },
      description: 'Walk slowly while recording. The app estimates frame-to-frame motion; compare with the static video test.',
    });
  }

  return cases;
}

export function estimateDuration(cases: TestCase[]): string {
  const minutes = Math.max(1, Math.round(cases.length * 0.75));
  return `~${minutes} min`;
}

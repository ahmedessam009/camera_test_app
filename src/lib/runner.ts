import { useCallback, useRef, useState } from 'react';
import type { AnalysisOutput } from '@/lib/quality';
import { analyzePhoto, analyzeVideoRecording } from '@/lib/quality';
import { buildCameraInfo, constraintsFor, probeCamera } from '@/lib/camera';
import type { CameraInfo, TestRequest } from '@/types';

export interface RunStepOutcome {
  status: 'pass' | 'fail' | 'skipped';
  measuredMs: number | null;
  errorType: string | null;
  analysis: AnalysisOutput | null;
  videoAnalysis: ReturnType<typeof analyzeVideoRecording> | null;
  photoDataUrl: string | null;
  actualSettings: Record<string, unknown>;
}

export interface CameraRunContext {
  stream: MediaStream | null;
  videoEl: HTMLVideoElement | null;
  cameraInfo: CameraInfo | null;
  settings: Record<string, unknown>;
}

export function useCameraRunner() {
  const [active, setActive] = useState<CameraRunContext>({
    stream: null,
    videoEl: null,
    cameraInfo: null,
    settings: {},
  });
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const capsRef = useRef<MediaTrackCapabilities & Record<string, unknown>>({});

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    capsRef.current = {};
    setActive((a) => ({ ...a, stream: null, cameraInfo: null }));
  }, []);

  const openCamera = useCallback(
    async (
      request: TestRequest,
      baseInfo: CameraInfo | null,
      attachTo: HTMLVideoElement,
    ): Promise<{ openMs: number; context: CameraRunContext }> => {
      stop();
      const t0 = performance.now();
      const probe = await probeCamera(request.cameraDeviceId, request.facingMode);
      const tOpen = performance.now() - t0;

      streamRef.current = probe.stream;
      capsRef.current = probe.capabilities;
      attachTo.srcObject = probe.stream;
      videoRef.current = attachTo;
      await attachTo.play().catch(() => undefined);

      // Wait until a real frame is presented
      const tUsable = await new Promise<number>((resolve) => {
        const started = performance.now();
        const timeout = window.setTimeout(() => resolve(performance.now()), 4000);
        const onVideo = () => {
          window.clearTimeout(timeout);
          resolve(performance.now());
          attachTo.removeEventListener('playing', onVideo);
        };
        if (attachTo.readyState >= 2) {
          window.clearTimeout(timeout);
          resolve(started + 1);
        } else {
          attachTo.addEventListener('playing', onVideo);
        }
      });

      let info: CameraInfo | null = null;
      if (baseInfo) {
        info = buildCameraInfo(baseInfo, probe);
      }

      const ctx: CameraRunContext = {
        stream: probe.stream,
        videoEl: attachTo,
        cameraInfo: info,
        settings: probe.settings as unknown as Record<string, unknown>,
      };
      setActive(ctx);
      return { openMs: tUsable - t0, context: ctx };
    },
    [stop],
  );

  const applyConstraints = useCallback(async (request: TestRequest): Promise<number> => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) throw new Error('No active camera');
    const t0 = performance.now();
    const c = constraintsFor(request, capsRef.current).video as MediaTrackConstraints;
    await track.applyConstraints(c);
    return performance.now() - t0;
  }, []);

  const setTorch = useCallback(async (on: boolean): Promise<void> => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) throw new Error('No active camera');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (track as any).applyConstraints({ advanced: [{ torch: on }] });
  }, []);

  const setZoom = useCallback(async (level: number): Promise<number> => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) throw new Error('No active camera');
    const t0 = performance.now();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (track as any).applyConstraints({ advanced: [{ zoom: level }] });
    return performance.now() - t0;
  }, []);

  const capturePhoto = useCallback(async (): Promise<{ dataUrl: string; width: number; height: number }> => {
    const video = videoRef.current;
    if (!video) throw new Error('No preview');
    const W = video.videoWidth;
    const H = video.videoHeight;
    if (!W || !H) throw new Error('Preview has no frames');
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas not available');
    ctx.drawImage(video, 0, 0, W, H);
    // Downscale for storage: max 1280px on the long edge
    const scale = Math.min(1, 1280 / Math.max(W, H));
    let outCanvas = canvas;
    if (scale < 1) {
      const small = document.createElement('canvas');
      small.width = Math.round(W * scale);
      small.height = Math.round(H * scale);
      const sctx = small.getContext('2d');
      if (!sctx) throw new Error('Canvas not available');
      sctx.drawImage(canvas, 0, 0, small.width, small.height);
      outCanvas = small;
    }
    return {
      dataUrl: outCanvas.toDataURL('image/jpeg', 0.85),
      width: W,
      height: H,
    };
  }, []);

  const recordVideo = useCallback(async (
    durationMs: number,
    onFrame?: (ts: number) => void,
  ): Promise<{ blob: Blob; frameTimestamps: number[]; durationMs: number }> => {
    const video = videoRef.current;
    const stream = streamRef.current;
    if (!video || !stream) throw new Error('No preview');

    const frameTimestamps: number[] = [];
    let raf = 0;
    const tick = () => {
      frameTimestamps.push(performance.now());
      onFrame?.(performance.now());
      raf = requestAnimationFrame(tick);
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(
      (m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m),
    ) ?? '';
    const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    const stopped = new Promise<void>((resolve) => {
      rec.onstop = () => resolve();
    });

    const t0 = performance.now();
    rec.start(250);
    raf = requestAnimationFrame(tick);
    await new Promise((r) => window.setTimeout(r, durationMs));
    rec.stop();
    await stopped;
    cancelAnimationFrame(raf);
    const elapsed = performance.now() - t0;

    return { blob: new Blob(chunks, { type: mime || 'video/webm' }), frameTimestamps, durationMs: elapsed };
  }, []);

  const estimateFocusDistance = useCallback(async (): Promise<number | null> => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return null;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const caps = track.getCapabilities?.() as any;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const settings = track.getSettings?.() as any;
    if (!caps?.focusDistance || settings?.focusDistance == null) return null;
    // focusDistance is in meters in the spec
    return Math.round((settings.focusDistance as number) * 100);
  }, []);

  return {
    active,
    stop,
    openCamera,
    applyConstraints,
    setTorch,
    setZoom,
    capturePhoto,
    recordVideo,
    estimateFocusDistance,
  };
}

export async function runAnalysisForPhoto(dataUrl: string, request: TestRequest): Promise<AnalysisOutput> {
  return analyzePhoto({ imageDataUrl: dataUrl, requested: { w: request.width, h: request.height, zoom: request.zoom, flash: request.flash } });
}

export { analyzeVideoRecording };

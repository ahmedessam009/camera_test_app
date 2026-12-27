import type { Finding, QualityMetric } from '@/types';

export interface AnalysisInput {
  imageDataUrl: string;
  requested?: { w?: number; h?: number; zoom?: number; flash?: boolean };
}

export interface AnalysisOutput {
  metrics: QualityMetric[];
  findings: Finding[];
  actual: { w: number; h: number } | null;
  sharpness: number;
  exposure: number;
  noise: number;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export async function analyzePhoto(input: AnalysisInput): Promise<AnalysisOutput> {
  const metrics: QualityMetric[] = [];
  const findings: Finding[] = [];

  const img = await loadImage(input.imageDataUrl);
  const W = img.naturalWidth;
  const H = img.naturalHeight;

  const scale = Math.min(1, 640 / Math.max(W, H));
  const cw = Math.max(1, Math.round(W * scale));
  const ch = Math.max(1, Math.round(H * scale));
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas not available');
  ctx.drawImage(img, 0, 0, cw, ch);
  const { data } = ctx.getImageData(0, 0, cw, ch);

  // Luminance stats
  const luma = new Float32Array(cw * ch);
  let sum = 0;
  let clippedHi = 0;
  let clippedLo = 0;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const l = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    luma[p] = l;
    sum += l;
    if (l >= 250) clippedHi++;
    if (l <= 5) clippedLo++;
  }
  const n = luma.length;
  const mean = sum / n;

  // Laplacian-based sharpness (edge energy)
  let edgeEnergy = 0;
  let edgeCount = 0;
  for (let y = 1; y < ch - 1; y++) {
    for (let x = 1; x < cw - 1; x++) {
      const idx = y * cw + x;
      const lap = 4 * luma[idx] - luma[idx - 1] - luma[idx + 1] - luma[idx - cw] - luma[idx + cw];
      edgeEnergy += lap * lap;
      edgeCount++;
    }
  }
  const sharpness = clamp(Math.sqrt(edgeEnergy / Math.max(1, edgeCount)) / 2, 0, 100);

  // Noise: high-frequency residual in flat areas (local mean vs pixel)
  let noiseAcc = 0;
  let noiseCount = 0;
  for (let y = 1; y < ch - 1; y += 2) {
    for (let x = 1; x < cw - 1; x += 2) {
      const idx = y * cw + x;
      const localMean = (luma[idx - 1] + luma[idx + 1] + luma[idx - cw] + luma[idx + cw]) / 4;
      const resid = luma[idx] - localMean;
      if (Math.abs(luma[idx] - localMean) < 12) {
        noiseAcc += resid * resid;
        noiseCount++;
      }
    }
  }
  const noise = clamp(Math.sqrt(noiseAcc / Math.max(1, noiseCount)) * 4, 0, 100);
  const noiseScore = clamp(100 - noise * 2.2, 0, 100);

  // Color: channel means for white-balance cast
  let rSum = 0, gSum = 0, bSum = 0;
  for (let i = 0; i < data.length; i += 4) {
    rSum += data[i];
    gSum += data[i + 1];
    bSum += data[i + 2];
  }
  const rMean = rSum / n;
  const gMean = gSum / n;
  const bMean = bSum / n;
  const grayMean = (rMean + gMean + bMean) / 3;
  const castR = (rMean - grayMean) / grayMean;
  const castB = (bMean - grayMean) / grayMean;
  const castMag = Math.sqrt(castR * castR + castB * castB);

  // Contrast: stddev of luminance
  let varAcc = 0;
  for (let p = 0; p < n; p++) varAcc += (luma[p] - mean) ** 2;
  const stddev = Math.sqrt(varAcc / n);

  const exposurePct = Math.round((mean / 255) * 100);
  const clipHiPct = (clippedHi / n) * 100;
  const clipLoPct = (clippedLo / n) * 100;
  const exposureScore = clamp(100 - Math.abs(mean - 128) - clipHiPct * 2 - clipLoPct * 2, 0, 100);

  // Resolution consistency
  const req = input.requested;
  const resMatch = req?.w && req?.h ? `${W}×${H}` === `${req.w}×${req.h}` : null;

  metrics.push({
    name: 'Sharpness (edge detail)',
    value: Math.round(sharpness),
    verdict: sharpness >= 40 ? 'good' : sharpness >= 20 ? 'warn' : 'bad',
    confidence: 0.6,
    explanation: 'Measured as gradient energy on edges. Low values suggest blur, missed focus, or motion. Needs a steady phone and a detailed subject to be meaningful.',
    objective: true,
  });
  metrics.push({
    name: 'Exposure (mid-tone target)',
    value: `${exposurePct}%`,
    verdict: exposureScore >= 60 ? 'good' : exposureScore >= 35 ? 'warn' : 'bad',
    confidence: 0.7,
    explanation: 'Compares the average brightness to a mid-gray target and checks for highlight/shadow clipping.',
    objective: true,
  });
  metrics.push({
    name: 'Highlight / shadow clipping',
    value: `${clipHiPct.toFixed(1)}% / ${clipLoPct.toFixed(1)}%`,
    verdict: clipHiPct < 2 && clipLoPct < 2 ? 'good' : clipHiPct < 8 && clipLoPct < 8 ? 'warn' : 'bad',
    confidence: 0.8,
    explanation: 'Share of pixels fully white or fully black. Clipping means detail is lost in bright or dark areas.',
    objective: true,
  });
  metrics.push({
    name: 'Noise (flat-area grain)',
    value: Math.round(noiseScore),
    verdict: noiseScore >= 60 ? 'good' : noiseScore >= 35 ? 'warn' : 'bad',
    confidence: 0.5,
    explanation: 'Estimated from residual variation in smooth areas. High values can also come from texture, so low-light flat scenes give the most reliable reading.',
    objective: true,
  });
  metrics.push({
    name: 'White balance / color cast',
    value: castMag < 0.05 ? 'neutral' : castMag < 0.1 ? 'slight cast' : 'visible cast',
    verdict: castMag < 0.05 ? 'good' : castMag < 0.1 ? 'warn' : 'bad',
    confidence: 0.5,
    explanation: 'Compares red/blue channel balance to the scene average. A neutral gray card in frame makes this far more reliable.',
    objective: true,
  });
  metrics.push({
    name: 'Contrast (luminance spread)',
    value: Math.round(stddev),
    verdict: stddev > 40 ? 'good' : stddev > 20 ? 'warn' : 'bad',
    confidence: 0.5,
    explanation: 'Standard deviation of brightness. Flat, hazy scenes read low; interpretation depends on the scene.',
    objective: true,
  });
  metrics.push({
    name: 'Capture integrity (resolution match)',
    value: resMatch === null ? 'not requested' : resMatch ? 'matches request' : 'differs from request',
    verdict: resMatch === null || resMatch ? 'good' : 'warn',
    confidence: 0.9,
    explanation: 'Compares the actual file dimensions with the requested size. A mismatch means the app could not honor the requested format.',
    objective: true,
  });

  if (sharpness < 20) {
    findings.push({
      issue: 'Possible blur / missed focus',
      confidence: 0.5,
      region: 'full frame',
      explanation: 'Edge energy is very low. Confirm the phone was steady and the subject in focus before accepting this finding.',
      testerConfirmed: null,
    });
  }
  if (clipHiPct > 8) {
    findings.push({
      issue: 'Clipped highlights',
      confidence: 0.7,
      region: 'bright areas',
      explanation: 'A large share of pixels are pure white; highlight detail is lost.',
      testerConfirmed: null,
    });
  }
  if (clipLoPct > 8) {
    findings.push({
      issue: 'Crushed shadows',
      confidence: 0.7,
      region: 'dark areas',
      explanation: 'A large share of pixels are pure black; shadow detail is lost.',
      testerConfirmed: null,
    });
  }
  if (castMag >= 0.1) {
    findings.push({
      issue: 'Color cast detected',
      confidence: 0.4,
      region: 'full frame',
      explanation: castR > castB ? 'Image skews warm/red — possible white-balance error.' : 'Image skews cool/blue — possible white-balance error.',
      testerConfirmed: null,
    });
  }
  if (resMatch === false) {
    findings.push({
      issue: 'Resolution mismatch',
      confidence: 0.9,
      region: 'file header',
      explanation: `Requested ${req?.w}×${req?.h} but the file is ${W}×${H}.`,
      testerConfirmed: null,
    });
  }

  return { metrics, findings, actual: { w: W, h: H }, sharpness, exposure: exposureScore, noise: noiseScore };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read image data'));
    img.src = src;
  });
}

export interface VideoAnalysisOutput {
  metrics: QualityMetric[];
  findings: Finding[];
  framesSeen: number;
  avgFps: number;
  motion: number;
}

export function analyzeVideoRecording(
  frameTimestamps: number[],
  durationMs: number,
  requestedFps: number | undefined,
): VideoAnalysisOutput {
  const metrics: QualityMetric[] = [];
  const findings: Finding[] = [];
  const frames = frameTimestamps.length;
  const avgFps = durationMs > 0 ? Math.round((frames / durationMs) * 1000) : 0;

  // Frame interval consistency
  const intervals: number[] = [];
  for (let i = 1; i < frameTimestamps.length; i++) intervals.push(frameTimestamps[i] - frameTimestamps[i - 1]);
  const avgInterval = intervals.length ? intervals.reduce((a, b) => a + b, 0) / intervals.length : 0;
  const variance = intervals.length ? intervals.reduce((a, b) => a + (b - avgInterval) ** 2, 0) / intervals.length : 0;
  const jitter = Math.sqrt(variance);

  // Motion proxy: large interval gaps suggest drops or stalls
  const gaps = intervals.filter((d) => d > avgInterval * 2.5).length;
  const motion = clamp((gaps / Math.max(1, intervals.length)) * 100, 0, 100);

  const fpsOk = requestedFps ? Math.abs(avgFps - requestedFps) <= Math.max(5, requestedFps * 0.2) : true;

  metrics.push({
    name: 'Frames captured',
    value: frames,
    verdict: frames > 10 ? 'good' : 'warn',
    confidence: 0.9,
    explanation: 'Number of preview frames sampled while recording through the web APIs.',
    objective: true,
  });
  metrics.push({
    name: 'Average frame rate',
    value: `${avgFps} fps`,
    verdict: fpsOk ? 'good' : 'warn',
    confidence: 0.6,
    explanation: 'Measured from preview frame timestamps, which approximates but does not equal the encoded file frame rate.',
    objective: true,
  });
  metrics.push({
    name: 'Frame timing consistency (jitter)',
    value: `${Math.round(jitter)} ms`,
    verdict: jitter < 10 ? 'good' : jitter < 30 ? 'warn' : 'bad',
    confidence: 0.5,
    explanation: 'How evenly spaced the captured frames were. High jitter can indicate dropped frames or encoder stalls, but browser load also affects it.',
    objective: true,
  });

  if (!fpsOk && requestedFps) {
    findings.push({
      issue: 'Frame rate below request',
      confidence: 0.6,
      explanation: `Requested ${requestedFps} fps but measured about ${avgFps} fps. The browser may have downgraded the format.`,
      testerConfirmed: null,
    });
  }
  if (motion > 15) {
    findings.push({
      issue: 'Possible dropped frames / stalls',
      confidence: 0.4,
      explanation: 'Several frame gaps were much longer than average. Confirm on the saved file before treating this as a device fault.',
      testerConfirmed: null,
    });
  }

  return { metrics, findings, framesSeen: frames, avgFps, motion };
}

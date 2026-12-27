import type { AppConfig, QualityMetric, RunScores, TestCase, TestResultRecord } from '@/types';

export interface ScoreInput {
  cases: TestCase[];
  results: TestResultRecord[];
  samples: { result_id: string | null; kind: string; quality: QualityMetric[] }[];
  config: AppConfig;
}

export function computeScores(input: ScoreInput): RunScores {
  const { cases, results, config } = input;
  const done = results.filter((r) => r.status === 'pass' || r.status === 'fail');
  const explanationParts: string[] = [];

  const scoreFor = (categories: string[], okMs: (t: number, thresholds: number) => boolean): number | null => {
    const relevant = done.filter((r) => categories.includes(r.category) && r.measured_ms !== null);
    if (relevant.length === 0) return null;
    const passes = relevant.filter((r) => r.status === 'pass' && okMs(r.measured_ms ?? 0, 0)).length;
    return Math.round((passes / relevant.length) * 100);
  };

  const startupScore = scoreWithThreshold(
    done.filter((r) => r.category === 'startup'),
    (r) => r.status === 'pass',
  ).score;

  const switching = done.filter((r) => ['switching', 'mode-switch', 'format-switch'].includes(r.category));
  const switchingScore = scoreWithThreshold(switching, (r) => r.status === 'pass').score;
  const responsiveness =
    startupScore !== null || switchingScore !== null
      ? avgDefined([startupScore, switchingScore])
      : null;

  const capture = done.filter((r) => ['photo', 'video', 'focus', 'flash', 'zoom', 'stabilization'].includes(r.category));
  const reliability = capture.length > 0
    ? Math.round((capture.filter((r) => r.status === 'pass').length / capture.length) * 100)
    : null;

  const photoQuality = qualityScore(input, 'photo');
  const videoQuality = qualityScore(input, 'video');

  const overall = avgDefined([responsiveness, reliability, photoQuality, videoQuality]);

  const skipped = results.filter((r) => r.status === 'skipped').length;
  const pending = results.filter((r) => r.status === 'pending').length;

  if (pending > 0) explanationParts.push(`${pending} test(s) not run yet.`);
  if (skipped > 0) explanationParts.push(`${skipped} skipped test(s) are excluded from scores, not counted as failures.`);
  explanationParts.push('Responsiveness compares measured times with configured thresholds.');
  explanationParts.push('Reliability is the share of capture tests that succeeded.');
  explanationParts.push('Photo/video quality comes from on-device pixel measurements on captured samples; scene and lighting limit what they can prove.');

  return {
    startup: startupScore,
    reliability,
    photo: photoQuality,
    video: videoQuality,
    overall,
    explanation: explanationParts.join(' '),
  };
}

function scoreWithThreshold(list: TestResultRecord[], pass: (r: TestResultRecord) => boolean): { score: number | null } {
  if (list.length === 0) return { score: null };
  return { score: Math.round((list.filter(pass).length / list.length) * 100) };
}

function avgDefined(nums: (number | null)[]): number | null {
  const vals = nums.filter((n): n is number => n !== null);
  if (vals.length === 0) return null;
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

function qualityScore(input: ScoreInput, kind: 'photo' | 'video'): number | null {
  const relevant = input.samples.filter((s) => s.kind === kind);
  if (relevant.length === 0) return null;
  const totals: number[] = [];
  for (const s of relevant) {
    const good = s.quality.filter((m) => m.verdict === 'good').length;
    const total = s.quality.filter((m) => m.verdict !== 'unknown').length;
    if (total > 0) totals.push((good / total) * 100);
  }
  if (totals.length === 0) return null;
  return Math.round(totals.reduce((a, b) => a + b, 0) / totals.length);
}

export function compareThresholds(
  results: TestResultRecord[],
  config: AppConfig,
): { key: string; title: string; category: string; measured: number | null; threshold: number; verdict: 'ok' | 'slow' | 'no-data' }[] {
  const out: { key: string; title: string; category: string; measured: number | null; threshold: number; verdict: 'ok' | 'slow' | 'no-data' }[] = [];
  for (const r of results) {
    let threshold: number | null = null;
    if (r.category === 'startup') threshold = config.thresholds.startupMs;
    else if (r.category === 'switching') threshold = config.thresholds.switchMs;
    else if (r.category === 'mode-switch') threshold = config.thresholds.modeSwitchMs;
    else if (r.category === 'format-switch') threshold = config.thresholds.formatSwitchMs;
    if (threshold === null) continue;
    const measured = r.measured_ms;
    out.push({
      key: r.test_key,
      title: r.title,
      category: r.category,
      measured,
      threshold,
      verdict: measured === null ? 'no-data' : measured <= threshold ? 'ok' : 'slow',
    });
  }
  return out;
}

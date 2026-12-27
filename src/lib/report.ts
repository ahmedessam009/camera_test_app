import type { RunScores, SampleRecord, TestResultRecord, TestRunRecord } from '@/types';

export interface BugReport {
  title: string;
  device: string;
  os: string;
  appVersion: string;
  camera: string;
  feature: string;
  requested: string;
  steps: string[];
  expected: string;
  actual: string;
  measuredTime: string;
  errorType: string;
  qualityIssue: string;
  testDateTime: string;
  notes: string;
  attachments: string;
}

export function buildReport(
  run: TestRunRecord,
  result: TestResultRecord,
  samples: SampleRecord[],
  scores: RunScores | null,
): BugReport {
  const device = run.device_info as Record<string, string | undefined>;
  const sample = samples.find((s) => s.result_id === result.id);
  const qualityIssues = (sample?.findings ?? []).map((f) => `${f.issue} (confidence ${(f.confidence * 100).toFixed(0)}%)`).join('; ');

  return {
    title: `${result.title} — ${result.status === 'fail' ? 'failure' : result.status}`,
    device: [device.manufacturer, device.model].filter(Boolean).join(' ') || 'Unknown device',
    os: device.os ?? 'Unknown OS',
    appVersion: device.appVersion ?? '1.0.0',
    camera: result.camera_id ?? 'N/A',
    feature: result.mode ?? result.category,
    requested: JSON.stringify(result.requested),
    steps: [
      `Run type: ${run.run_type}`,
      `Test: ${result.title}`,
      `Attempt: ${result.attempt}`,
      'Followed in-app test instructions and recorded result.',
    ],
    expected: 'Test completes within thresholds with no preview freezes or capture errors.',
    actual:
      result.status === 'fail'
        ? `Failed. ${result.error_type ?? 'No error type recorded.'}`
        : `Result: ${result.status}.`,
    measuredTime: result.measured_ms !== null ? `${Math.round(result.measured_ms)} ms` : 'not measured',
    errorType: result.error_type ?? 'none',
    qualityIssue: qualityIssues || 'none detected',
    testDateTime: result.created_at ?? new Date().toISOString(),
    notes: result.notes ?? '',
    attachments: sample ? (sample.kind === 'photo' ? 'photo sample attached' : 'video metadata attached') : 'none',
  };
}

export function reportToText(r: BugReport): string {
  return [
    `BUG REPORT: ${r.title}`,
    ``,
    `Device: ${r.device}`,
    `OS: ${r.os}`,
    `App version: ${r.appVersion}`,
    `Camera: ${r.camera}`,
    `Feature/mode: ${r.feature}`,
    `Requested settings: ${r.requested}`,
    ``,
    `Steps:`,
    ...r.steps.map((s, i) => `  ${i + 1}. ${s}`),
    ``,
    `Expected: ${r.expected}`,
    `Actual: ${r.actual}`,
    `Measured time: ${r.measuredTime}`,
    `Error: ${r.errorType}`,
    `Quality issues: ${r.qualityIssue}`,
    ``,
    `Test date: ${r.testDateTime}`,
    `Notes: ${r.notes || '(none)'}`,
    `Attachments: ${r.attachments}`,
  ].join('\n');
}

export async function shareReport(text: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (navigator.share) {
      await navigator.share({ title: 'Camera test bug report', text });
      return 'shared';
    }
  } catch {
    // fall through to clipboard
  }
  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    return 'failed';
  }
}

export function smsLink(text: string): string {
  return `sms:?&body=${encodeURIComponent(text.slice(0, 900))}`;
}

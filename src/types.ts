export type Verification = 'verified' | 'reported' | 'not_exposed' | 'not_tested';

export interface CameraInfo {
  deviceId: string;
  label: string;
  facing: 'rear' | 'front' | 'external' | 'unknown';
  role: string;
  isPhysical: boolean;
  megapixels: number | null;
  resolutions: { w: number; h: number }[];
  videoFormats: { w: number; h: number; fps: number }[];
  fpsRanges: number[];
  zoom: { min: number; max: number; step: number } | null;
  exposureModes: string[];
  whiteBalanceModes: string[];
  focusModes: string[];
  torch: boolean;
  stabilization: boolean;
  distanceInfo: boolean;
  raw: Record<string, unknown>;
  verification: Verification;
}

export interface FeatureInfo {
  id: string;
  name: string;
  accessible: boolean;
  verification: Verification;
  note?: string;
}

export interface TestRequest {
  cameraDeviceId?: string;
  cameraLabel?: string;
  facingMode?: 'user' | 'environment';
  mode?: string;
  width?: number;
  height?: number;
  fps?: number;
  zoom?: number;
  flash?: boolean;
  target?: 'near' | 'far' | 'none';
  capture?: 'photo' | 'video' | 'none';
  videoMs?: number;
}

export interface TestCase {
  key: string;
  title: string;
  category: 'startup' | 'switching' | 'mode-switch' | 'format-switch' | 'photo' | 'video' | 'focus' | 'flash' | 'zoom' | 'stabilization';
  request: TestRequest;
  description: string;
}

export interface QualityMetric {
  name: string;
  value: number | string | null;
  verdict: 'good' | 'warn' | 'bad' | 'unknown';
  confidence: number;
  explanation: string;
  objective: boolean;
}

export interface Finding {
  issue: string;
  confidence: number;
  region?: string;
  explanation: string;
  testerConfirmed?: 'confirmed' | 'rejected' | null;
}

export interface SampleRecord {
  id: string;
  run_id: string;
  result_id: string | null;
  kind: 'photo' | 'video';
  data_url: string | null;
  metadata: Record<string, unknown>;
  quality: QualityMetric[];
  findings: Finding[];
  verdict: string | null;
  created_at?: string;
}

export interface TestResultRecord {
  id: string;
  run_id: string;
  test_key: string;
  title: string;
  category: string;
  camera_id: string | null;
  mode: string | null;
  requested: TestRequest;
  status: 'pending' | 'pass' | 'fail' | 'skipped';
  measured_ms: number | null;
  error_type: string | null;
  notes: string | null;
  attempt: number;
  created_at?: string;
}

export interface RunScores {
  startup: number | null;
  reliability: number | null;
  photo: number | null;
  video: number | null;
  overall: number | null;
  explanation: string;
}

export interface TestRunRecord {
  id: string;
  run_type: string;
  device_info: Record<string, unknown>;
  inventory: CameraInfo[];
  status: string;
  scores: RunScores | null;
  overall_score: number | null;
  notes: string | null;
  started_at: string;
  finished_at: string | null;
}

export interface Thresholds {
  startupMs: number;
  switchMs: number;
  modeSwitchMs: number;
  formatSwitchMs: number;
  minSharpness: number;
  minExposureScore: number;
  minNoiseScore: number;
}

export interface DistanceStandard {
  id: string;
  appliesTo: string;
  minCm: number;
  maxCm: number;
  note: string;
}

export interface AppConfig {
  thresholds: Thresholds;
  distances: DistanceStandard[];
  privacyKeepOnDevice: boolean;
  allowUpload: boolean;
}

export const DEFAULT_CONFIG: AppConfig = {
  thresholds: {
    startupMs: 2000,
    switchMs: 1200,
    modeSwitchMs: 1200,
    formatSwitchMs: 800,
    minSharpness: 40,
    minExposureScore: 50,
    minNoiseScore: 40,
  },
  distances: [
    { id: 'main-detail', appliesTo: 'main camera detail', minCm: 25, maxCm: 100, note: 'Typical hand-held detail test distance.' },
    { id: 'portrait', appliesTo: 'portrait / depth separation', minCm: 60, maxCm: 150, note: 'Portrait edge separation needs a subject ~1 m away.' },
    { id: 'macro', appliesTo: 'macro / close focus', minCm: 5, maxCm: 25, note: 'Macro tests only work within close-focus range.' },
    { id: 'far-focus', appliesTo: 'far focus target', minCm: 200, maxCm: 600, note: 'Autofocus far-target tests need several meters.' },
  ],
  privacyKeepOnDevice: true,
  allowUpload: false,
};

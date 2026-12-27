import { createClient } from '@supabase/supabase-js';
import type { AppConfig, CameraInfo, RunScores, SampleRecord, TestResultRecord, TestRunRecord } from '@/types';
import { DEFAULT_CONFIG } from '@/types';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export async function createRun(
  runType: string,
  deviceInfo: Record<string, unknown>,
  inventory: CameraInfo[],
): Promise<string> {
  const { data, error } = await supabase
    .from('test_runs')
    .insert({ run_type: runType, device_info: deviceInfo, inventory, status: 'in_progress' })
    .select('id')
    .single();
  if (error) throw error;
  return (data as { id: string }).id;
}

export async function createResult(
  runId: string,
  tc: { key: string; title: string; category: string; request: Record<string, unknown> },
): Promise<string> {
  const { data, error } = await supabase
    .from('test_results')
    .insert({
      run_id: runId,
      test_key: tc.key,
      title: tc.title,
      category: tc.category,
      camera_id: tc.request.cameraDeviceId ?? null,
      mode: tc.request.mode ?? null,
      requested: tc.request,
      status: 'pending',
    })
    .select('id')
    .single();
  if (error) throw error;
  return (data as { id: string }).id;
}

export async function updateResult(
  resultId: string,
  patch: Partial<Pick<TestResultRecord, 'status' | 'measured_ms' | 'error_type' | 'notes'>>,
): Promise<void> {
  const { error } = await supabase.from('test_results').update(patch).eq('id', resultId);
  if (error) throw error;
}

export async function saveSample(sample: Omit<SampleRecord, 'id' | 'created_at'>): Promise<void> {
  const { error } = await supabase.from('samples').insert(sample);
  if (error) throw error;
}

export async function finishRun(
  runId: string,
  scores: RunScores,
  overall: number | null,
): Promise<void> {
  const { error } = await supabase
    .from('test_runs')
    .update({ status: 'complete', scores, overall_score: overall, finished_at: new Date().toISOString() })
    .eq('id', runId);
  if (error) throw error;
}

export async function getRuns(): Promise<TestRunRecord[]> {
  const { data, error } = await supabase
    .from('test_runs')
    .select('*')
    .order('started_at', { ascending: false })
    .limit(20);
  if (error) throw error;
  return (data ?? []) as TestRunRecord[];
}

export async function getRun(id: string): Promise<TestRunRecord | null> {
  const { data, error } = await supabase.from('test_runs').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  return (data as TestRunRecord) ?? null;
}

export async function getResults(runId: string): Promise<TestResultRecord[]> {
  const { data, error } = await supabase
    .from('test_results')
    .select('*')
    .eq('run_id', runId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as TestResultRecord[];
}

export async function getSamples(runId: string): Promise<SampleRecord[]> {
  const { data, error } = await supabase
    .from('samples')
    .select('*')
    .eq('run_id', runId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as SampleRecord[];
}

export async function deleteRun(id: string): Promise<void> {
  const { error } = await supabase.from('test_runs').delete().eq('id', id);
  if (error) throw error;
}

export async function loadConfig(): Promise<AppConfig> {
  const { data, error } = await supabase.from('app_settings').select('config').eq('id', 1).maybeSingle();
  if (error) throw error;
  const stored = (data as { config: Partial<AppConfig> } | null)?.config;
  if (!stored) return DEFAULT_CONFIG;
  return {
    thresholds: { ...DEFAULT_CONFIG.thresholds, ...stored.thresholds },
    distances: stored.distances ?? DEFAULT_CONFIG.distances,
    privacyKeepOnDevice: stored.privacyKeepOnDevice ?? DEFAULT_CONFIG.privacyKeepOnDevice,
    allowUpload: stored.allowUpload ?? DEFAULT_CONFIG.allowUpload,
  };
}

export async function saveConfig(config: AppConfig): Promise<void> {
  const { error } = await supabase
    .from('app_settings')
    .upsert({ id: 1, config, updated_at: new Date().toISOString() }, { onConflict: 'id' });
  if (error) throw error;
}

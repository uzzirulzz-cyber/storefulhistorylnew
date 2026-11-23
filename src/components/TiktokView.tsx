// TikTok for Business view — AdminLTE card style.
// Shows app credential status (client key/secret held as worker secrets),
// links the Events API 2.0 pixel + access token, and fires a test event.

import { Music2, RefreshCw, Send, ShieldCheck, Zap } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { fetchTiktokStatus, saveTiktokConfig, sendTiktokTestEvent, type TiktokStatusResponse, type TiktokTestResponse } from '../lib/tiktokApi';

interface TiktokViewProps {
  onShowToast: (msg: string) => void;
}

const STEPS = [
  'TikTok Ads Manager → Assets → Events → Web events → open your pixel (Data sources).',
  'Copy the Pixel code and the long-lived Events API access token ("Generate token").',
  'Paste both below — CRM service inquiries then stream server-side SubmitForm lead events.',
  'Optional: add the Test event code from "Test events" to see panel tests in TikTok debug.',
];

export function TiktokView({ onShowToast }: TiktokViewProps) {
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<TiktokStatusResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [pixelId, setPixelId] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [testEventCode, setTestEventCode] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TiktokTestResponse | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchTiktokStatus();
      setStatus(data);
      setPixelId(data.config.pixelId || '');
      setTestEventCode(data.config.testEventCode || '');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load TikTok status.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setSaving(true);
    try {
      const patch: Record<string, string> = { pixelId, testEventCode };
      if (accessToken.trim()) patch.accessToken = accessToken.trim();
      const data = await saveTiktokConfig(patch);
      setPixelId(data.config.pixelId);
      setTestEventCode(data.config.testEventCode);
      setAccessToken('');
      await load();
      onShowToast('TikTok Events API config saved.');
    } catch (e) {
      onShowToast(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const runTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await sendTiktokTestEvent();
      setTestResult(result);
      if (result.ok) onShowToast('TikTok test event accepted (code 0).');
      else onShowToast(result.error || result.message || 'TikTok rejected the test event.');
    } catch (e) {
      onShowToast(e instanceof Error ? e.message : 'Test failed.');
    } finally {
      setTesting(false);
    }
  };

  const appOk = status?.app.configured;
  const ready = status?.eventsApiReady;

  return (
    <div className="grid lg:grid-cols-2 gap-4 items-start">
      <div className="lte-card">
        <div className="lte-card-head">
          <div className="lte-card-title">
            <Music2 className="w-4 h-4 text-[#fe2c55]" />
            TikTok App &amp; Events API
          </div>
          <div className="lte-card-tools">
            <button type="button" className="lte-btn lte-btn-secondary lte-btn-sm" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
        <div className="lte-card-body space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-[#e3e8f2]">TikTok app credentials</span>
            {loading ? (
              <span className="lte-badge lte-badge-info">Checking…</span>
            ) : appOk ? (
              <span className="lte-badge lte-badge-success">App connected</span>
            ) : (
              <span className="lte-badge lte-badge-warning">Secrets missing</span>
            )}
          </div>
          <div className="rounded-lg bg-[#23282d] border border-[#4b545c] p-3 space-y-1">
            <p className="text-sm font-extrabold text-white">Playbeat Digital · TikTok app</p>
            <p className="text-xs text-[#adb5bd]">
              Client key: <span className="font-mono text-[#e3e8f2]">{status?.app.clientKeyMasked || '—'}</span> ·
              Client secret stored as a worker secret (never displayed).
            </p>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-[#e3e8f2]">Events API (server-side leads)</span>
            {loading ? (
              <span className="lte-badge lte-badge-info">Checking…</span>
            ) : ready ? (
              <span className="lte-badge lte-badge-success">Pixel linked</span>
            ) : (
              <span className="lte-badge lte-badge-warning">Pixel pending</span>
            )}
          </div>
          {status?.config.pixelId && (
            <div className="flex items-center justify-between text-sm text-[#e3e8f2]">
              <span>Pixel code</span>
              <span className="lte-badge lte-badge-primary font-mono">{status.config.pixelId}</span>
            </div>
          )}
          {status?.config.testEventCode && (
            <div className="flex items-center justify-between text-sm text-[#e3e8f2]">
              <span>Test event code</span>
              <span className="lte-badge lte-badge-info font-mono">{status.config.testEventCode}</span>
            </div>
          )}
          {error && <p className="text-xs text-[#fca5a5]">{error}</p>}
        </div>
      </div>

      <div className="space-y-4">
        <div className="lte-card">
          <div className="lte-card-head">
            <div className="lte-card-title">
              <Zap className="w-4 h-4 text-[#25f4ee]" />
              Link pixel &amp; access token
            </div>
          </div>
          <div className="lte-card-body space-y-2.5">
            <label className="block">
              <span className="text-xs font-extrabold text-[#adb5bd] uppercase">Pixel code</span>
              <input
                value={pixelId}
                onChange={(e) => setPixelId(e.target.value)}
                placeholder="C4PLKGBC77U60KPQ0OQ0"
                className="w-full mt-1 rounded-md bg-[#23282d] border border-[#4b545c] px-3 py-2 text-sm text-white font-mono focus:border-[#1ea0ff] outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-extrabold text-[#adb5bd] uppercase">
                Events API access token {status?.config.hasToken ? '(saved — leave blank to keep)' : ''}
              </span>
              <input
                type="password"
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder={status?.config.hasToken ? '••••••••••••••••' : 'Long-lived token from Events Manager'}
                className="w-full mt-1 rounded-md bg-[#23282d] border border-[#4b545c] px-3 py-2 text-sm text-white font-mono focus:border-[#1ea0ff] outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-extrabold text-[#adb5bd] uppercase">Test event code (optional)</span>
              <input
                value={testEventCode}
                onChange={(e) => setTestEventCode(e.target.value)}
                placeholder="From Events Manager → Test events"
                className="w-full mt-1 rounded-md bg-[#23282d] border border-[#4b545c] px-3 py-2 text-sm text-white font-mono focus:border-[#1ea0ff] outline-none"
              />
            </label>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" className="lte-btn lte-btn-primary lte-btn-sm" onClick={() => void save()} disabled={saving}>
                {saving ? 'Saving…' : 'Save & link pixel'}
              </button>
              <button
                type="button"
                className="lte-btn lte-btn-secondary lte-btn-sm"
                onClick={() => void runTest()}
                disabled={testing || !status?.config.pixelId}
                title={status?.config.pixelId ? 'Send a SubmitForm test event' : 'Save a pixel code first'}
              >
                <Send className="w-3.5 h-3.5" />
                {testing ? 'Sending…' : 'Send test event'}
              </button>
            </div>
            {testResult && (
              <div className={`rounded-lg border p-3 text-xs space-y-1 ${testResult.ok ? 'bg-[#1c2b20] border-[#2e5c3c] text-[#a7e3bb]' : 'bg-[#2b1c1e] border-[#5c2e35] text-[#fca5a5]'}`}>
                <p className="font-extrabold">{testResult.ok ? 'TikTok accepted the event (code 0).' : `TikTok said: ${testResult.message || testResult.error || 'error'}`}</p>
                {testResult.event && (
                  <p className="font-mono text-[10px] text-[#adb5bd] break-all">
                    {testResult.event.event} · event_id {testResult.event.event_id} · SHA-256 user fields
                  </p>
                )}
                {!testResult.ok && testResult.ok === false && (
                  <p className="text-[10px] text-[#ffd958]">
                    Check the token comes from Events Manager → the same pixel, and that the TikTok app owns playbeat.digital.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="lte-card">
          <div className="lte-card-head">
            <div className="lte-card-title">
              <ShieldCheck className="w-4 h-4 text-[#25f4ee]" />
              Finish the TikTok connection
            </div>
          </div>
          <div className="lte-card-body">
            <ol className="text-xs text-[#e3e8f2] space-y-2 list-decimal list-inside">
              {STEPS.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <button
              type="button"
              className="lte-btn lte-btn-secondary lte-btn-sm mt-3"
              onClick={() => {
                void navigator.clipboard?.writeText('https://ads.tiktok.com/ttp/tools/event-manager').then(() =>
                  onShowToast('TikTok Events Manager link copied.'),
                );
              }}
            >
              Copy Events Manager link
            </button>
            <p className="text-[11px] text-[#adb5bd] mt-3">
              Once linked, every CRM service inquiry is reported as a SubmitForm lead with SHA-256 hashed
              email/phone and a stable event_id for deduplication — the same pipeline as Meta CAPI.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

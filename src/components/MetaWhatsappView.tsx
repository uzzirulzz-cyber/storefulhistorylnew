// Meta channel view — WhatsApp Business (AdminLTE card style).
// Reports the live state of the WhatsApp Cloud API connection: token
// permissions granted, WABA assignment, phone numbers and message
// templates when available, with honest setup guidance when it is not.
// Also links WABA/phone IDs by hand when Meta discovery is blocked and
// sends Cloud API text messages, plus the Meta CAPI dataset config.

import { Inbox, Link2, MessageCircle, RefreshCw, Send, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { fetchMetaConfig, fetchMetaWhatsapp, saveMetaConfig, sendWhatsAppMessage, type MetaConfig, type MetaSendResponse, type MetaWaba, type MetaWabaPhoneNumber } from '../lib/metaApi';

interface MetaWhatsappViewProps {
  onShowToast: (msg: string) => void;
}

const STEPS = [
  'Meta Business Settings → Users → System users → open the Conversions API system user.',
  'Assign assets → add the WhatsApp Business Account (WABA) and the Playbeat Digital page.',
  'Grant whatsapp_business_messaging and whatsapp_business_management (already granted on this token).',
  'Or skip asset assignment: paste the WABA ID + Phone Number ID below — both work instantly.',
];

export function MetaWhatsappView({ onShowToast }: MetaWhatsappViewProps) {
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [waba, setWaba] = useState<MetaWaba | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [note, setNote] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [tokenSource, setTokenSource] = useState<'shared' | 'dedicated' | undefined>(undefined);
  const [source, setSource] = useState<'discovered' | 'configured' | null | undefined>(undefined);

  const [cfg, setCfg] = useState<MetaConfig>({ wabaId: '', waPhoneNumberId: '', datasetId: '', testEventCode: '' });
  const [savingCfg, setSavingCfg] = useState(false);

  const [waTo, setWaTo] = useState('');
  const [waMessage, setWaMessage] = useState('');
  const [sendingWa, setSendingWa] = useState(false);
  const [waResult, setWaResult] = useState<MetaSendResponse | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, conf] = await Promise.all([fetchMetaWhatsapp(), fetchMetaConfig()]);
      setConnected(data.connected);
      setWaba(data.waba || null);
      setPermissions(data.permissions || []);
      setNote(data.note);
      setTokenSource(data.tokenSource);
      setSource(data.source);
      setCfg(conf.config);
      if (data.error) setError(data.error);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load WhatsApp data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const saveConfig = async (patch: Partial<MetaConfig>) => {
    setSavingCfg(true);
    try {
      const data = await saveMetaConfig(patch);
      setCfg(data.config);
      onShowToast('Meta config saved — reconnecting.');
      await load();
    } catch (e) {
      onShowToast(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setSavingCfg(false);
    }
  };

  const sendWa = async () => {
    setSendingWa(true);
    setWaResult(null);
    try {
      const result = await sendWhatsAppMessage(waTo, waMessage);
      setWaResult(result);
      if (result.ok) {
        onShowToast('WhatsApp message sent via Cloud API.');
        setWaMessage('');
      } else {
        onShowToast(result.error ? `Meta API says: ${result.error}` : 'WhatsApp send failed.');
      }
    } catch (e) {
      onShowToast(e instanceof Error ? e.message : 'WhatsApp send failed.');
    } finally {
      setSendingWa(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-2 gap-4 items-start">
      <div className="lte-card">
        <div className="lte-card-head">
          <div className="lte-card-title">
            <MessageCircle className="w-4 h-4 text-[#25d366]" />
            WhatsApp Business Cloud API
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
            <span className="text-sm text-[#e3e8f2]">Cloud API connection</span>
            <span className="inline-flex items-center gap-1.5">
              {tokenSource && (
                <span
                  className={`lte-badge ${tokenSource === 'dedicated' ? 'lte-badge-success' : 'lte-badge-info'}`}
                  title={tokenSource === 'dedicated' ? 'META_WHATSAPP_TOKEN secret in use' : 'Falling back to the shared Meta system-user token'}
                >
                  {tokenSource === 'dedicated' ? 'Dedicated WA token' : 'Shared token'}
                </span>
              )}
              {loading ? (
                <span className="lte-badge lte-badge-info">Checking…</span>
              ) : connected ? (
                <span className="lte-badge lte-badge-success">{source === 'configured' ? 'Connected · by ID' : 'Connected'}</span>
              ) : (
                <span className="lte-badge lte-badge-warning">WABA not linked</span>
              )}
            </span>
          </div>
          {waba && (
            <>
              <div className="rounded-lg bg-[#23282d] border border-[#4b545c] p-3 space-y-1">
                <p className="text-sm font-extrabold text-white">{waba.name || waba.id}</p>
                <p className="text-xs text-[#adb5bd]">
                  Review: {waba.account_review_status || '—'} · Messaging tier: {waba.messaging_limit_tier || '—'}
                </p>
              </div>
              {waba.phoneNumbers && waba.phoneNumbers.length > 0 && (
                <div>
                  <p className="text-xs font-extrabold text-[#adb5bd] uppercase mb-1.5">Phone numbers</p>
                  {waba.phoneNumbers.map((p: MetaWabaPhoneNumber) => (
                    <div key={p.id} className="flex items-center justify-between text-sm text-[#e3e8f2] py-1">
                      <span className="font-mono">{p.display_phone_number || p.id}</span>
                      <span className="lte-badge lte-badge-primary">{p.verified_name || 'WhatsApp number'}</span>
                    </div>
                  ))}
                </div>
              )}
              {waba.templates && waba.templates.length > 0 && (
                <div>
                  <p className="text-xs font-extrabold text-[#adb5bd] uppercase mb-1.5">Message templates</p>
                  <div className="flex flex-wrap gap-1.5">
                    {waba.templates.map((t: { name: string; status: string }) => (
                      <span
                        key={t.name}
                        className={`lte-badge ${t.status === 'APPROVED' ? 'lte-badge-success' : 'lte-badge-warning'}`}
                      >
                        {t.name} · {t.status}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
          {!connected && note && <p className="text-xs text-[#ffd958] leading-relaxed">{note}</p>}
          {!note && error && <p className="text-xs text-[#fca5a5]">{error}</p>}
          {connected && error && <p className="text-xs text-[#ffd958]">Meta API note: {error}</p>}
        </div>
      </div>

      <div className="space-y-4">
        <div className="lte-card">
          <div className="lte-card-head">
            <div className="lte-card-title">
              <ShieldCheck className="w-4 h-4 text-[#25d366]" />
              Token permissions on this system user
            </div>
          </div>
          <div className="lte-card-body">
            {permissions.length === 0 ? (
              <p className="text-sm text-[#adb5bd]">
                {loading ? 'Checking token…' : 'No WhatsApp permissions detected on the configured token.'}
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {permissions.map((p) => (
                  <span key={p} className="lte-badge lte-badge-success">
                    ✓ {p}
                  </span>
                ))}
              </div>
            )}
            <p className="text-[11px] text-[#adb5bd] mt-3">
              The WhatsApp Business permissions are already granted on the Meta token — only the WABA asset
              assignment is pending on Meta's side.
            </p>
          </div>
        </div>

        <div className="lte-card">
          <div className="lte-card-head">
            <div className="lte-card-title">
              <Link2 className="w-4 h-4 text-[#25d366]" />
              Link WABA by ID
            </div>
          </div>
          <div className="lte-card-body space-y-2.5">
            <p className="text-[11px] text-[#adb5bd]">
              Or skip asset assignment: paste the IDs from Meta Business Suite → WhatsApp → API Setup.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-xs font-extrabold text-[#adb5bd] uppercase">WABA ID</span>
                <input
                  value={cfg.wabaId}
                  onChange={(e) => setCfg({ ...cfg, wabaId: e.target.value.replace(/[^0-9]/g, '') })}
                  placeholder="1234567890"
                  inputMode="numeric"
                  className="w-full mt-1 rounded-md bg-[#23282d] border border-[#4b545c] px-3 py-2 text-sm text-white font-mono focus:border-[#1ea0ff] outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-extrabold text-[#adb5bd] uppercase">Phone Number ID</span>
                <input
                  value={cfg.waPhoneNumberId}
                  onChange={(e) => setCfg({ ...cfg, waPhoneNumberId: e.target.value.replace(/[^0-9]/g, '') })}
                  placeholder="1234567890"
                  inputMode="numeric"
                  className="w-full mt-1 rounded-md bg-[#23282d] border border-[#4b545c] px-3 py-2 text-sm text-white font-mono focus:border-[#1ea0ff] outline-none"
                />
              </label>
            </div>
            <button
              type="button"
              className="lte-btn lte-btn-primary lte-btn-sm"
              onClick={() => void saveConfig({ wabaId: cfg.wabaId, waPhoneNumberId: cfg.waPhoneNumberId })}
              disabled={savingCfg}
            >
              {savingCfg ? 'Saving…' : 'Save & reconnect'}
            </button>
          </div>
        </div>

        <div className="lte-card">
          <div className="lte-card-head">
            <div className="lte-card-title">
              <Send className="w-4 h-4 text-[#25d366]" />
              Send a WhatsApp message
            </div>
          </div>
          <div className="lte-card-body space-y-2.5">
            <label className="block">
              <span className="text-xs font-extrabold text-[#adb5bd] uppercase">Recipient (country code + number, digits only)</span>
              <input
                value={waTo}
                onChange={(e) => setWaTo(e.target.value.replace(/[^0-9+]/g, ''))}
                placeholder="923001234567"
                inputMode="tel"
                className="w-full mt-1 rounded-md bg-[#23282d] border border-[#4b545c] px-3 py-2 text-sm text-white font-mono focus:border-[#1ea0ff] outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs font-extrabold text-[#adb5bd] uppercase">Message</span>
              <textarea
                value={waMessage}
                onChange={(e) => setWaMessage(e.target.value)}
                rows={3}
                placeholder="Hello from Playbeat Digital!"
                className="w-full mt-1 rounded-md bg-[#23282d] border border-[#4b545c] px-3 py-2 text-sm text-white focus:border-[#1ea0ff] outline-none"
              />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="lte-btn lte-btn-primary lte-btn-sm"
                onClick={() => void sendWa()}
                disabled={sendingWa || !waTo || !waMessage.trim()}
              >
                {sendingWa ? 'Sending…' : 'Send via Cloud API'}
              </button>
              {!cfg.waPhoneNumberId && (
                <span className="text-[11px] text-[#ffd958]">Set a Phone Number ID above first.</span>
              )}
            </div>
            {waResult && (
              <div className={`rounded-lg border p-3 text-xs ${waResult.ok ? 'bg-[#1c2b20] border-[#2e5c3c] text-[#a7e3bb]' : 'bg-[#2b1c1e] border-[#5c2e35] text-[#fca5a5]'}`}>
                {waResult.ok ? (
                  <p className="font-extrabold">Delivered. Message ID: <span className="font-mono">{waResult.messageId || '—'}</span></p>
                ) : (
                  <p>
                    Meta API says: {waResult.error || 'unknown error'}
                    {waResult.code !== undefined && (
                      <span className="text-[#adb5bd]"> (code {waResult.code}{waResult.subcode ? ` / subcode ${waResult.subcode}` : ''})</span>
                    )}
                  </p>
                )}
                {!waResult.ok && (
                  <p className="text-[10px] text-[#ffd958] mt-1">
                    Outside the 24-hour service window only approved template messages can start a chat.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="lte-card">
          <div className="lte-card-head">
            <div className="lte-card-title">
              <Inbox className="w-4 h-4 text-[#1877f2]" />
              Meta Conversions API (CRM leads)
            </div>
          </div>
          <div className="lte-card-body space-y-2.5">
            <p className="text-[11px] text-[#adb5bd]">
              WABA IDs: Meta Business Suite → WhatsApp → API Setup. Dataset ID: Events Manager → your data
              source settings. CRM inquiries are reported as Lead events with SHA-256 hashed email/phone.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-xs font-extrabold text-[#adb5bd] uppercase">Dataset / Pixel ID</span>
                <input
                  value={cfg.datasetId}
                  onChange={(e) => setCfg({ ...cfg, datasetId: e.target.value.replace(/[^0-9]/g, '') })}
                  placeholder="1234567890"
                  inputMode="numeric"
                  className="w-full mt-1 rounded-md bg-[#23282d] border border-[#4b545c] px-3 py-2 text-sm text-white font-mono focus:border-[#1877f2] outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-extrabold text-[#adb5bd] uppercase">Test event code</span>
                <input
                  value={cfg.testEventCode}
                  onChange={(e) => setCfg({ ...cfg, testEventCode: e.target.value.trim() })}
                  placeholder="Optional"
                  className="w-full mt-1 rounded-md bg-[#23282d] border border-[#4b545c] px-3 py-2 text-sm text-white font-mono focus:border-[#1877f2] outline-none"
                />
              </label>
            </div>
            <button
              type="button"
              className="lte-btn lte-btn-secondary lte-btn-sm"
              onClick={() => void saveConfig({ datasetId: cfg.datasetId, testEventCode: cfg.testEventCode })}
              disabled={savingCfg}
            >
              {savingCfg ? 'Saving…' : 'Save CAPI config'}
            </button>
          </div>
        </div>

        <div className="lte-card">
          <div className="lte-card-head">
            <div className="lte-card-title">Finish the WhatsApp connection</div>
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
                void navigator.clipboard?.writeText('https://business.facebook.com/latest/settings').then(() =>
                  onShowToast('Meta Business Settings link copied.'),
                );
              }}
            >
              Copy Business Settings link
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

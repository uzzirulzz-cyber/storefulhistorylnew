// TikTok for Business admin channel API (Events API 2.0 + app credentials).
// All calls go through adminFetch (bearer token) to /api/admin/tiktok/* —
// never exposed on the buyer storefront.

import { adminFetch } from './adminAuth';

export interface TiktokStatusResponse {
  ok: boolean;
  app: {
    configured: boolean;
    clientKeyMasked: string;
  };
  config: {
    pixelId: string;
    hasToken: boolean;
    testEventCode: string;
  };
  eventsApiReady: boolean;
  fetchedAt?: string;
}

export interface TiktokConfig {
  pixelId: string;
  accessToken: string;
  testEventCode: string;
}

export interface TiktokConfigResponse {
  ok: boolean;
  config: TiktokConfig;
}

export interface TiktokTestResponse {
  ok: boolean;
  httpStatus?: number;
  code?: number;
  message?: string;
  error?: string;
  event?: {
    event: string;
    event_id: string;
    event_time: number;
    user?: Record<string, string>;
  };
}

async function getJson<T>(url: string): Promise<T> {
  const res = await adminFetch(url);
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status}).`);
  return data;
}

export function fetchTiktokStatus(): Promise<TiktokStatusResponse> {
  return getJson<TiktokStatusResponse>('/api/admin/tiktok/status');
}

export async function saveTiktokConfig(patch: Partial<TiktokConfig>): Promise<TiktokConfigResponse> {
  const res = await adminFetch('/api/admin/tiktok/config', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = (await res.json().catch(() => ({}))) as TiktokConfigResponse & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Could not save TikTok config.');
  return data;
}

export async function sendTiktokTestEvent(): Promise<TiktokTestResponse> {
  const res = await adminFetch('/api/admin/tiktok/test', { method: 'POST' });
  return (await res.json().catch(() => ({}))) as TiktokTestResponse;
}

export async function resendTiktokLead(inquiryId: string): Promise<{ ok: boolean }> {
  const res = await adminFetch(
    `/api/admin/inquiries/${encodeURIComponent(inquiryId)}/tiktok`,
    { method: 'POST' },
  );
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok) throw new Error(data.error || 'Resend failed.');
  return { ok: !!data.ok };
}

// Meta (Facebook · Instagram · WhatsApp) admin channel API.
// All calls go through adminFetch (bearer token) to /api/admin/meta/* —
// never exposed on the buyer storefront.

import { adminFetch } from './adminAuth';

export interface MetaPageInfo {
  id: string;
  name: string;
  category?: string;
  fan_count?: number;
  followers_count?: number;
  link?: string;
  verification_status?: string;
  picture?: { data?: { url?: string } };
}

export interface MetaConversationMessage {
  id: string;
  fromId: string;
  fromName?: string;
  text: string;
  attachment?: boolean;
  createdAt: string;
}

export interface MetaConversation {
  id: string;
  customer: { id: string; name: string };
  messageCount: number;
  snippet?: string;
  unreadCount?: number;
  updatedTime: string | null;
  messages: MetaConversationMessage[];
}

export interface MetaFacebookResponse {
  ok: boolean;
  connected: boolean;
  page?: MetaPageInfo;
  conversations?: MetaConversation[];
  inboxError?: string | null;
  error?: string;
  fetchedAt?: string;
}

export interface MetaInstagramProfile {
  id: string;
  username: string;
  followers_count?: number;
  media_count?: number;
  profile_picture_url?: string;
  biography?: string;
  website?: string;
}

export interface MetaInstagramMedia {
  id: string;
  caption?: string;
  media_type: 'IMAGE' | 'VIDEO' | 'CAROUSEL_ALBUM';
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  timestamp: string;
  like_count?: number;
  comments_count?: number;
}

export interface MetaInstagramResponse {
  ok: boolean;
  connected: boolean;
  profile?: MetaInstagramProfile;
  media?: MetaInstagramMedia[];
  mediaError?: string | null;
  error?: string;
  fetchedAt?: string;
}

export interface MetaWabaPhoneNumber {
  id: string;
  display_phone_number?: string;
  verified_name?: string;
  quality_rating?: string;
}

export interface MetaWaba {
  id: string;
  name?: string;
  account_review_status?: string;
  messaging_limit_tier?: string;
  phoneNumbers?: MetaWabaPhoneNumber[];
  templates?: Array<{ id?: string; name: string; status: string; language?: string }>;
}

export interface MetaWhatsappResponse {
  ok: boolean;
  connected: boolean;
  waba?: MetaWaba | null;
  error?: string | null;
  permissions?: string[];
  note?: string;
  source?: 'discovered' | 'configured' | null;
  waPhoneNumberId?: string;
  tokenSource?: 'shared' | 'dedicated';
  fetchedAt?: string;
}

export interface MetaConfig {
  wabaId: string;
  waPhoneNumberId: string;
  datasetId: string;
  testEventCode: string;
}

export interface MetaConfigResponse {
  ok: boolean;
  config: MetaConfig;
}

export interface MetaSendResponse {
  ok: boolean;
  messageId?: string;
  error?: string;
  code?: number;
  subcode?: number;
}

export interface InquiryDeliveryStatus {
  status: 'sent' | 'failed' | 'skipped';
  detail: string;
  at: string;
}

export interface MetaResendResponse {
  ok: boolean;
  inquiry?: { capi?: InquiryDeliveryStatus; tiktok?: InquiryDeliveryStatus };
  error?: string;
}

export interface MetaOverviewResponse {
  ok: boolean;
  facebook: { id: string; name: string; fan_count?: number; category?: string; link?: string } | null;
  instagram: { id: string; username: string; followers_count?: number; media_count?: number } | null;
  whatsapp: { connected: boolean; configured: boolean };
  error?: string;
  fetchedAt?: string;
}

async function getJson<T>(url: string): Promise<T> {
  const res = await adminFetch(url);
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status}).`);
  return data;
}

export function fetchMetaFacebook(): Promise<MetaFacebookResponse> {
  return getJson<MetaFacebookResponse>('/api/admin/meta/facebook');
}

export function fetchMetaInstagram(): Promise<MetaInstagramResponse> {
  return getJson<MetaInstagramResponse>('/api/admin/meta/instagram');
}

export function fetchMetaWhatsapp(): Promise<MetaWhatsappResponse> {
  return getJson<MetaWhatsappResponse>('/api/admin/meta/whatsapp');
}

export function fetchMetaOverview(): Promise<MetaOverviewResponse> {
  return getJson<MetaOverviewResponse>('/api/admin/meta/overview');
}

export function fetchMetaConfig(): Promise<MetaConfigResponse> {
  return getJson<MetaConfigResponse>('/api/admin/meta/config');
}

export async function saveMetaConfig(patch: Partial<MetaConfig>): Promise<MetaConfigResponse> {
  const res = await adminFetch('/api/admin/meta/config', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = (await res.json().catch(() => ({}))) as MetaConfigResponse & { error?: string };
  if (!res.ok) throw new Error(data.error || 'Could not save Meta config.');
  return data;
}

export async function sendWhatsAppMessage(to: string, message: string): Promise<MetaSendResponse> {
  const res = await adminFetch('/api/admin/meta/whatsapp/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to, message }),
  });
  return (await res.json().catch(() => ({}))) as MetaSendResponse;
}

/** (Re)send the Meta Conversions API Lead event for one CRM inquiry. */
export async function resendCapiLead(inquiryId: string): Promise<InquiryDeliveryStatus> {
  const res = await adminFetch(`/api/admin/inquiries/${encodeURIComponent(inquiryId)}/capi`, {
    method: 'POST',
  });
  const data = (await res.json().catch(() => ({}))) as MetaResendResponse;
  if (!res.ok) throw new Error(data.error || 'CAPI resend failed.');
  return data.inquiry?.capi || { status: 'failed', detail: 'No delivery status returned.', at: '' };
}

export async function sendMessengerReply(recipientId: string, message: string): Promise<{ ok: boolean; error?: string }> {
  const res = await adminFetch('/api/admin/meta/facebook/reply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ recipientId, message }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; error_message?: string };
  if (!res.ok) throw new Error(data.error || 'Reply failed.');
  return { ok: !!data.ok, error: data.error };
}

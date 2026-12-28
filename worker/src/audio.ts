import type { Env } from './types';

export const AUDIO_TICKET_TTL_SECONDS = 15 * 60;

const STREAM_RATE_WINDOW_MS = 60_000;
const STREAM_RATE_MAX_REQUESTS = 120;
const MAX_TOKEN_LENGTH = 2048;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export type AudioKind = 'approach' | 'arrived';

export interface AudioTicketPayload {
  itemId: string;
  kind: AudioKind;
  exp: number;
}

interface EncryptedTicketPayload extends AudioTicketPayload {
  v: 1;
}

const getAudioSecret = (env: Env) =>
  (env.AUDIO_SIGNING_SECRET || '').trim() || (env.ADMIN_PASSWORD || '').trim();

const deriveEncryptionKey = async (secret: string) => {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(secret));
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
};

const toBase64Url = (bytes: Uint8Array) => {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
};

const fromBase64Url = (value: string): Uint8Array | null => {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    if (toBase64Url(bytes) !== value) return null;
    return bytes;
  } catch {
    return null;
  }
};

export const createAudioTicket = async (
  env: Env,
  {
    itemId,
    kind,
    nowMs = Date.now(),
    ttlSeconds = AUDIO_TICKET_TTL_SECONDS,
  }: { itemId: string; kind: AudioKind; nowMs?: number; ttlSeconds?: number },
) => {
  const secret = getAudioSecret(env);
  if (!secret) throw new Error('音频加密密钥未配置');

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const payload: EncryptedTicketPayload = {
    v: 1,
    itemId,
    kind,
    exp: Math.floor(nowMs / 1000) + ttlSeconds,
  };
  const key = await deriveEncryptionKey(secret);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: iv as Uint8Array<ArrayBuffer>, tagLength: 128 },
      key,
      encoder.encode(JSON.stringify(payload)),
    ),
  );
  return `${toBase64Url(iv)}.${toBase64Url(ciphertext)}`;
};

export const createAudioPlaybackPath = async (env: Env, itemId: string, kind: AudioKind) =>
  `/api/public/audio/${await createAudioTicket(env, { itemId, kind })}`;

export const verifyAudioTicket = async (
  env: Env,
  token: string,
  nowMs = Date.now(),
): Promise<AudioTicketPayload | null> => {
  const secret = getAudioSecret(env);
  if (!secret || !token || token.length > MAX_TOKEN_LENGTH) return null;

  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const iv = fromBase64Url(parts[0]);
  const ciphertext = fromBase64Url(parts[1]);
  if (!iv || iv.byteLength !== 12 || !ciphertext || ciphertext.byteLength < 17) return null;

  try {
    const key = await deriveEncryptionKey(secret);
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as Uint8Array<ArrayBuffer>, tagLength: 128 },
      key,
      ciphertext as Uint8Array<ArrayBuffer>,
    );
    const data = JSON.parse(decoder.decode(plain)) as Partial<EncryptedTicketPayload>;
    if (
      data.v !== 1 ||
      typeof data.itemId !== 'string' ||
      !data.itemId ||
      (data.kind !== 'approach' && data.kind !== 'arrived') ||
      !Number.isInteger(data.exp)
    ) {
      return null;
    }
    if (data.exp! <= Math.floor(nowMs / 1000)) return null;
    return { itemId: data.itemId, kind: data.kind, exp: data.exp! };
  } catch {
    return null;
  }
};

const streamAttempts = new Map<string, number[]>();

export const isAudioStreamRateLimited = (ip: string, now = Date.now()) => {
  const active = (streamAttempts.get(ip) || []).filter(
    (time) => now - time < STREAM_RATE_WINDOW_MS,
  );
  if (active.length >= STREAM_RATE_MAX_REQUESTS) {
    streamAttempts.set(ip, active);
    return true;
  }
  active.push(now);
  streamAttempts.set(ip, active);
  if (streamAttempts.size > 5000) {
    for (const [key, timestamps] of streamAttempts.entries()) {
      const recent = timestamps.filter((time) => now - time < STREAM_RATE_WINDOW_MS);
      if (recent.length) streamAttempts.set(key, recent);
      else streamAttempts.delete(key);
    }
  }
  return false;
};

const isPrivateIpv4 = (hostname: string) => {
  const match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(hostname);
  if (!match) return false;
  const octets = match.slice(1).map(Number);
  if (octets.some((octet) => octet > 255)) return true;
  const [a, b] = octets;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
};

const isPrivateIpv6 = (hostname: string) => {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!normalized.includes(':')) return false;
  return (
    normalized === '::' ||
    normalized === '::1' ||
    normalized === '0:0:0:0:0:0:0:1' ||
    normalized.startsWith('::ffff:') ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    /^fe[89ab]/.test(normalized) ||
    normalized.startsWith('ff')
  );
};

export const parseSafeAudioSourceUrl = (rawUrl: string): URL | null => {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
    if (
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal') ||
      hostname === 'metadata.google.internal'
    ) {
      return null;
    }
    if (isPrivateIpv4(hostname) || isPrivateIpv6(hostname)) return null;
    return url;
  } catch {
    return null;
  }
};

const isRedirectStatus = (status: number) =>
  status === 301 || status === 302 || status === 303 || status === 307 || status === 308;

export const fetchUpstreamAudio = async (sourceUrl: string, request: Request) => {
  let currentUrl = parseSafeAudioSourceUrl(sourceUrl);
  if (!currentUrl) throw new Error('音频源地址不安全');

  const rangeHeader = request.headers.get('Range');
  const method = request.method === 'HEAD' ? 'HEAD' : 'GET';

  for (let redirects = 0; redirects <= 3; redirects += 1) {
    const headers = new Headers({
      Accept: 'audio/*,*/*;q=0.8',
      'Accept-Encoding': 'identity',
    });
    if (rangeHeader && /^bytes=\d+-\d*$/.test(rangeHeader)) {
      headers.set('Range', rangeHeader);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    let response: Response;
    try {
      response = await fetch(currentUrl.toString(), {
        method,
        headers,
        redirect: 'manual',
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!isRedirectStatus(response.status)) return response;

    const location = response.headers.get('location');
    await response.body?.cancel().catch(() => {});
    if (!location) throw new Error('音频源跳转缺少目标地址');
    currentUrl = parseSafeAudioSourceUrl(new URL(location, currentUrl).toString());
    if (!currentUrl) throw new Error('音频源跳转到不安全的地址');
  }

  throw new Error('音频源跳转次数过多');
};

// 프로토콜 상수와 정리(검증) 도구 — Worker와 Durable Object가 함께 씁니다.
//
// 메시지는 모두 JSON 한 덩어리이고, 게임 클라이언트(pickle-mario/fps/index.html)의
// 기존 `NET` 계층이 쓰던 짧은 타입 이름(t: 'st', 'sh', 'hit', ...)을 그대로 중계합니다.

export const SERVICE = 'pickle-fps-server';
export const VERSION = '1.3.0';

export const DEFAULT_ROOM = 'LOBBY';
export const ROOM_CODE_MAX = 12;
export const PLAYERS_DEFAULT = 8;
export const PLAYERS_CAP = 32;
export const NAME_MAX = 12;
export const CHAT_MAX = 80;
export const MAP_MAX = 24;
export const MESSAGE_BYTES_MAX = 8192;
export const RATE_WINDOW_MS = 5000;
export const RATE_MESSAGES_MAX = 400;

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, X-Admin-Nick, X-Admin-Token, X-Admin-Key',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store'
};

/** 클라이언트끼리 중계를 허용하는 타입. 여기 없는 타입은 서버가 거절합니다. */
export const RELAY_TYPES = new Set([
  // 지금 게임 클라이언트가 쓰는 이름
  'start', 'st', 'sh', 'hit', 'dead', 'rs', 'end', 'lb', 'lbcd', 'lbgo',
  // 설명형 별칭(새 클라이언트 코드에서 읽기 쉽게)
  'state', 'shoot', 'death', 'respawn', 'match_start', 'match_end',
  'chat', 'emote', 'map', 'ready', 'team'
]);

/** 방장(첫 접속자)만 보낼 수 있는 타입. */
export const HOST_ONLY_TYPES = new Set(['start', 'match_start', 'map']);

/** 보낸 사람 자신의 id로 고정되는 타입(방장은 봇 상태를 대신 보낼 수 있게 예외). */
export const SELF_ID_TYPES = new Set(['st', 'state', 'sh', 'shoot', 'rs', 'respawn', 'dead', 'death']);

/** 클라이언트가 보내면 안 되는, 서버가 소유한 타입. */
export const SERVER_TYPES = new Set([
  'welcome', 'join', 'leave', 'host', 'roster', 'bye', 'pong', 'error', 'hello_ok', 'ping'
]);

const ROOM_RE = /[^A-Z0-9]/g;
const CONTROL_RE = /[\u0000-\u001f\u007f]/g;
const MAP_RE = /[^A-Za-z0-9_.-]/g;

/** 방 코드: 영문 대문자/숫자만, 12자까지. 비면 LOBBY. */
export function sanitizeRoom(raw) {
  const code = String(raw == null ? '' : raw).toUpperCase().replace(ROOM_RE, '').slice(0, ROOM_CODE_MAX);
  return code || DEFAULT_ROOM;
}

/** 닉네임: 제어문자/꺾쇠 제거, 12글자(이모지 포함)까지. */
export function sanitizeName(raw, fallback = '플레이어') {
  const s = String(raw == null ? '' : raw)
    .replace(CONTROL_RE, '')
    .replace(/[<>]/g, '')
    .trim();
  const clipped = Array.from(s).slice(0, NAME_MAX).join('');
  return clipped || fallback;
}

/** 맵 id: 영문/숫자/밑줄/점/하이픈 24자까지. */
export function sanitizeMap(raw) {
  return String(raw == null ? '' : raw).replace(MAP_RE, '').slice(0, MAP_MAX);
}

/** 채팅/이모트 본문: 제어문자 제거, 80글자까지. */
export function sanitizeText(raw, max = CHAT_MAX) {
  const s = String(raw == null ? '' : raw).replace(CONTROL_RE, '').trim();
  return Array.from(s).slice(0, max).join('');
}

/** 숫자 필드가 숫자가 아니면(null/문자열/NaN/Infinity) 지웁니다(다른 클라이언트의 3D 계산이 깨지지 않게). */
export function scrubNumbers(obj, keys) {
  for (const k of keys) {
    if (!(k in obj)) continue;
    const v = obj[k];
    if (typeof v !== 'number' || !Number.isFinite(v)) delete obj[k];
  }
  return obj;
}

/** 숫자 필드를 범위 안으로 자릅니다. 값이 숫자가 아니면 지웁니다. */
export function clampNumber(obj, key, min, max, round = false) {
  if (!(key in obj)) return obj;
  const v = obj[key];
  if (typeof v !== 'number' || !Number.isFinite(v)) { delete obj[key]; return obj; }
  let out = Math.min(max, Math.max(min, v));
  if (round) out = Math.round(out);
  obj[key] = out;
  return obj;
}

/** UTF-8 기준 바이트 길이(문자열이 아니면 0). */
export function byteLength(text) {
  if (typeof text !== 'string') return 0;
  try {
    return new TextEncoder().encode(text).byteLength;
  } catch (_) {
    return text.length;
  }
}

/** JSON 응답 + CORS. */
export function jsonResponse(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...extraHeaders
    }
  });
}

/** 방장이 보낸 로스터를 서버가 쓰는 모양으로 정리합니다. */
export function sanitizeRoster(raw, maxPlayers = PLAYERS_DEFAULT) {
  if (!Array.isArray(raw)) return null;
  const out = [];
  for (const p of raw.slice(0, maxPlayers)) {
    if (!p || typeof p !== 'object') continue;
    const id = String(p.id == null ? '' : p.id).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16);
    if (!id) continue;
    out.push({
      id,
      name: sanitizeName(p.name),
      team: p.team === 1 ? 1 : 0,
      bot: !!p.bot
    });
  }
  return out.length ? out : null;
}

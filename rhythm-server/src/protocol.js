// 《리듬 히어로즈》 온라인 서버 — 공용 프로토콜 상수와 검증 도구.
// Worker(/src/index.js), RhythmRoom, MatchMaker 가 함께 씁니다.
//
// 메시지는 모두 JSON 객체 하나이고 `t` 필드가 종류입니다.
// 친구 방(RhythmRoom)과 온라인 매치 대기열(MatchMaker) 모두 이 모듈의 규칙을 따릅니다.

export const SERVICE = 'pickle-rhythm-server';
export const VERSION = '1.0.0';

/** 방 하나 / 빠른 매칭 대기열 하나의 정원 (사용자 지시: 4명). */
export const MAX_PLAYERS = 4;

/** 스테이지 번호 범위 (사용자 지시: 1~11). */
export const STAGE_MIN = 1;
export const STAGE_MAX = 11;

/** 게임 모드(방 종류). 리더보드는 없습니다. */
export const ROOM_MODES = ['coop', 'versus'];

/** 같은 스테이지라도 연습 공통곡(practice)과 실전 전용곡(real)이 다릅니다. */
export const PLAY_MODES = ['real', 'practice'];

/** 판정 종류와 버튼 이름. */
export const JUDGES = ['PERFECT', 'GOOD', 'MEH', 'MISS'];
export const BUTTONS = ['A', 'B', 'C'];

/** 친구 방 코드: 헷갈리는 O/0/I/1 을 뺀 5글리 (라우터·서버 모두 이 알파벳 사용). */
export const CODE_LENGTH = 5;
export const CODE_MAX = 8;
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const NAME_MAX = 12;
export const EMOTE_MAX = 16;
export const MESSAGE_BYTES_MAX = 4096;
export const RATE_WINDOW_MS = 5000;
export const RATE_MESSAGES_MAX = 300;

/** 기본 시간 값(env 로 바꿀 수 있음). */
export const DEFAULT_COUNTDOWN_MS = 3000; // 방장이 시작을 누른 뒤 동기화 카운트다운
export const DEFAULT_QUICK_FILL_MS = 10000; // 온라인 매치: 첫 사람이 들어온 뒤 최대 대기
export const DEFAULT_AUTO_GRACE_MS = 4000; // 매칭된 방: 모두 들어오길 기다리는 여유

/** 빠른 매칭을 담당하는 MatchMaker Durable Object 의 이름(idFromName). */
export const MATCHMAKER_NAME = 'QUEUE';

/** 클라이언트가 보내면 안 되는(서버가 소유한) 메시지 종류. */
export const SERVER_TYPES = new Set([
  'welcome', 'room', 'join', 'leave', 'host', 'ready', 'settings', 'start', 'cancel',
  'finished', 'rematch', 'queue', 'matched', 'bye', 'pong', 'error'
]);

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store'
};

const CODE_RE = /[^A-Za-z0-9]/g;
const CONTROL_RE = /[\u0000-\u001f\u007f]/g;

/** 방 코드: 영문 대문자/숫자만 남겨 8자까지. 빈 문자열이면 ''. */
export function sanitizeCode(raw) {
  return String(raw == null ? '' : raw).toUpperCase().replace(CODE_RE, '').slice(0, CODE_MAX);
}

/** 새 친구 방 코드 5자리 (헷갈리는 글자 제외). */
export function makeRoomCode(rand = Math.random) {
  let out = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    const r = Math.min(0.999999999, Math.max(0, Number(rand()) || 0));
    out += CODE_ALPHABET[Math.floor(r * CODE_ALPHABET.length)];
  }
  return out;
}

/** 닉네임: 제어문자·`<` `>` 제거, 12글자(이모지 포함)까지. 비면 '플레이어'. */
export function sanitizeName(raw, fallback = '플레이어') {
  const s = String(raw == null ? '' : raw)
    .replace(CONTROL_RE, '')
    .replace(/[<>]/g, '')
    .trim();
  const clipped = Array.from(s).slice(0, NAME_MAX).join('');
  return clipped || fallback;
}

/** 짧은 글(이모트 등): 제어문자 제거, max 글자까지. */
export function sanitizeText(raw, max = EMOTE_MAX) {
  const s = String(raw == null ? '' : raw).replace(CONTROL_RE, '').trim();
  return Array.from(s).slice(0, max).join('');
}

/** 'coop' | 'versus' | null. 대소문자 무시. */
export function parseMode(raw) {
  const s = String(raw == null ? '' : raw).trim().toLowerCase();
  return ROOM_MODES.includes(s) ? s : null;
}

/** 스테이지: 1~11 정수만 허용(문자열 "3" 도 받음). 아니면 null. */
export function parseStage(raw) {
  if (raw == null || raw === '') return null;
  if (typeof raw === 'boolean') return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < STAGE_MIN || n > STAGE_MAX) return null;
  return n;
}

/** 'real' | 'practice' | null. */
export function parsePlayMode(raw) {
  const s = String(raw == null ? '' : raw).trim().toLowerCase();
  return PLAY_MODES.includes(s) ? s : null;
}

/** "2/4" 같은 인원 표시 문자열. */
export function labelOf(count, max = MAX_PLAYERS) {
  return `${Math.max(0, Number(count) || 0)}/${max}`;
}

/** 0~100 정확도로 등급 컷(클라이언트 Save.record 와 같은 기준: S 95 / A 85 / B 70 / C). */
export function gradeOf(accuracy) {
  const acc = Number(accuracy) || 0;
  return acc >= 95 ? 'S' : acc >= 85 ? 'A' : acc >= 70 ? 'B' : 'C';
}

/** 실전 클리어 기준(클라이언트 isPass 와 같은 60%). */
export function isPass(accuracy) {
  return (Number(accuracy) || 0) >= 60;
}

/** 숫자 → 정수 범위로 자름. 숫자가 아니면 fallback. */
export function clampInt(v, min, max, fallback = 0) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.min(max, Math.max(min, Math.round(v)));
}

/** 숫자 → 실수 범위로 자름(소수 자리 지정). 숫자가 아니면 fallback. */
export function clampFloat(v, min, max, decimals = 1, fallback = 0) {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  const f = Math.pow(10, Math.max(0, decimals));
  const out = Math.round(Math.min(max, Math.max(min, v)) * f) / f;
  return out;
}

/** env 문자열을 숫자로: key 값이 min~max 정수면 그 값, 아니면 fallback. */
export function envNumber(env, key, fallback, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const raw = env && env[key];
  if (raw == null || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < min || n > max) return fallback;
  return n;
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

/** 101 Switching Protocols 응답(로컬 테스트 런타임에서도 같은 모양). */
export function upgradeResponse(client) {
  try {
    return new Response(null, { status: 101, webSocket: client });
  } catch (_) {
    return { status: 101, webSocket: client };
  }
}

/** 공용 오류 메시지. */
export function errorMessage(code, message) {
  return { t: 'error', code, message };
}

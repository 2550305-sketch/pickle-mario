import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CommunityRoom, COMMUNITY_BOARDS, COMMUNITY_LIST_MAX, COMMUNITY_KEEP_POSTS,
  COMMUNITY_POST_MAX, sanitizePost, sanitizeComment, excerptOf
} from '../src/community-room.js';
import { makeCommunityRoom, communityRequest, samplePost } from './community-helpers.mjs';

const ADMIN_HASH = 'e98abb789ff6a3eff4ad40883f1c7e64c3851fcd6e9c6aeb10ca6dca35baf014'; // sha256('space-fps-admin')

async function post(env, over = {}, opts = {}) {
  const res = await env.room.fetch(communityRequest('/community', samplePost(over), { method: 'POST', ...opts }));
  return { res, json: await res.json() };
}

async function list(env, query = '') {
  const res = await env.room.fetch(communityRequest('/community' + query));
  return { res, json: await res.json() };
}

test('community — 글을 쓰면 게시판별 목록에 들어간다', async () => {
  const env = makeCommunityRoom(CommunityRoom);
  const a = await post(env, { board: 'qna', title: '질문', body: '어떻게 하나요?' });
  assert.equal(a.res.status, 201);
  assert.equal(a.json.ok, true);
  assert.equal(typeof a.json.id, 'number');
  assert.equal(a.json.board, 'qna');
  const b = await post(env, { board: 'guide', title: '공략', body: '1-5 는 이렇게' });
  const c = await post(env, { board: 'free', title: '잡담', body: '오늘 재밌었다' });
  assert.equal(b.json.ok, true);
  assert.equal(c.json.ok, true);

  const all = await list(env);
  assert.equal(all.json.ok, true);
  assert.equal(all.json.board, 'all');
  assert.equal(all.json.total, 3);
  assert.deepEqual(all.json.items.map((i) => i.board), ['free', 'guide', 'qna']);
  assert.deepEqual(all.json.counts, { qna: 1, guide: 1, free: 1, total: 3 });

  const qna = await list(env, '?board=qna');
  assert.equal(qna.json.total, 1);
  assert.equal(qna.json.items[0].title, '질문');
  assert.equal(qna.json.items[0].nick, '가람');
  assert.equal(qna.json.items[0].excerpt, '어떻게 하나요?');
});

test('community — 없는 게시판·너무 짧은 글·너무 긴 제목은 거절한다', async () => {
  const env = makeCommunityRoom(CommunityRoom);
  const bad = await post(env, { board: 'nope' });
  assert.equal(bad.res.status, 400);
  assert.equal(bad.json.error, 'invalid_board');

  const short = await post(env, { title: 'a' });
  assert.equal(short.res.status, 400);
  assert.equal(short.json.error, 'title_too_short');

  const longTitle = await post(env, { title: 'ㄱ'.repeat(200) });
  assert.equal(longTitle.json.ok, true);
  assert.equal(Array.from(env.db.posts[0].title).length, 60);

  assert.equal(sanitizePost({ board: 'qna', title: '제목', body: '' }).error, 'text_too_short');
  assert.equal(sanitizeComment({ body: '' }).error, 'text_too_short');
  assert.equal(excerptOf('a  b\n\nc', 10), 'a b c');
  assert.equal(COMMUNITY_BOARDS.length, 3);
});

test('community — 글 하나를 열면 본문과 댓글이 함께 온다', async () => {
  const env = makeCommunityRoom(CommunityRoom);
  const a = await post(env, { body: '줄바꿈\n테스트' });
  const id = a.json.id;

  const c1 = await env.room.fetch(communityRequest('/community/' + id + '/comments',
    { body: '저도 궁금해요', nick: '나래', lang: 'ko', ver: 'v7.44' }, { method: 'POST', ip: '5.6.7.8' }));
  const cj = await c1.json();
  assert.equal(c1.status, 201);
  assert.equal(cj.ok, true);
  assert.equal(cj.count, 1);

  const d = await env.room.fetch(communityRequest('/community/' + id));
  const dj = await d.json();
  assert.equal(dj.ok, true);
  assert.equal(dj.post.id, id);
  assert.equal(dj.post.board, 'qna');
  assert.equal(dj.post.body, '줄바꿈\n테스트');
  assert.equal(dj.post.comments, 1);
  assert.equal(dj.comments.length, 1);
  assert.equal(dj.comments[0].body, '저도 궁금해요');
  assert.equal(dj.comments[0].nick, '나래');

  /* 목록의 댓글 수도 함께 센다 */
  const l = await list(env, '?board=qna');
  assert.equal(l.json.items[0].comments, 1);

  const none = await env.room.fetch(communityRequest('/community/99999'));
  assert.equal(none.status, 404);
  const noPost = await env.room.fetch(communityRequest('/community/99999/comments', { body: 'x' }, { method: 'POST' }));
  assert.equal(noPost.status, 404);
});

test('community — IP 기준 레이트리밋(글 6건 / 댓글 20건)', async () => {
  const env = makeCommunityRoom(CommunityRoom);
  for (let i = 0; i < COMMUNITY_POST_MAX; i++) {
    const r = await post(env, { title: '글' + i });
    assert.equal(r.json.ok, true, 'post ' + i);
  }
  const blocked = await post(env, { title: '넘침' });
  assert.equal(blocked.res.status, 429);
  assert.equal(blocked.json.error, 'rate_limited');

  /* 다른 IP 는 계속 쓸 수 있다 */
  const other = await post(env, { title: '다른사람' }, { ip: '9.9.9.9' });
  assert.equal(other.json.ok, true);

  /* 창(15분)이 지나면 다시 쓸 수 있다 */
  env.advance(15 * 60 * 1000 + 1000);
  const again = await post(env, { title: '다시' });
  assert.equal(again.json.ok, true);

  const id = again.json.id;
  for (let i = 0; i < 20; i++) {
    const r = await env.room.fetch(communityRequest('/community/' + id + '/comments', { body: 'c' + i }, { method: 'POST' }));
    assert.equal(r.status, 201, 'comment ' + i);
  }
  const cm = await env.room.fetch(communityRequest('/community/' + id + '/comments', { body: 'x' }, { method: 'POST' }));
  assert.equal(cm.status, 429);
});

test('community — limit 은 1~40, offset 으로 다음 쪽을 본다', async () => {
  const env = makeCommunityRoom(CommunityRoom);
  for (let i = 0; i < 5; i++) await post(env, { title: 't' + i });

  const one = await list(env, '?limit=1');
  assert.equal(one.json.items.length, 1);
  assert.equal(one.json.total, 5);
  assert.equal(one.json.items[0].title, 't4');

  const page2 = await list(env, '?limit=2&offset=2');
  assert.deepEqual(page2.json.items.map((i) => i.title), ['t2', 't1']);

  const huge = await list(env, '?limit=999');
  assert.equal(huge.json.limit, COMMUNITY_LIST_MAX);
});

test('community — 오래된 글은 500건까지만 남긴다', async () => {
  const env = makeCommunityRoom(CommunityRoom);
  /* 레이트리밋을 피하려고 IP 를 바꿔 가며 넣는다 */
  for (let i = 0; i < COMMUNITY_KEEP_POSTS + 3; i++) {
    const r = await post(env, { title: 'p' + i }, { ip: '10.0.' + Math.floor(i / 50) + '.' + (i % 50) });
    assert.equal(r.json.ok, true, 'post ' + i);
  }
  assert.equal(env.db.posts.length, COMMUNITY_KEEP_POSTS);
  const l = await list(env, '?limit=1');
  assert.equal(l.json.items[0].title, 'p' + (COMMUNITY_KEEP_POSTS + 2));
});

test('community — 삭제는 관리자 키가 있어야 하고, 글을 지우면 댓글도 같이 지운다', async () => {
  const env = makeCommunityRoom(CommunityRoom, { env: { ADMIN_KEY_SHA256: ADMIN_HASH } });
  const a = await post(env);
  const id = a.json.id;
  await env.room.fetch(communityRequest('/community/' + id + '/comments', { body: '댓글' }, { method: 'POST' }));

  const noKey = await env.room.fetch(communityRequest('/community/' + id, undefined, { method: 'DELETE' }));
  assert.equal(noKey.status, 403);
  const badKey = await env.room.fetch(communityRequest('/community/' + id, undefined, { method: 'DELETE', headers: { 'x-admin-key': 'wrong' } }));
  assert.equal(badKey.status, 403);

  /* 테스트 키 'space-fps-admin' 의 SHA-256 이 ADMIN_KEY_SHA256 과 같으면 통과한다 */
  const okKey = await env.room.fetch(communityRequest('/community/' + id, undefined, {
    method: 'DELETE', headers: { 'x-admin-key': 'space-fps-admin' }
  }));
  assert.equal(okKey.status, 200);
  const okj = await okKey.json();
  assert.equal(okj.ok, true);
  assert.equal(okj.deleted, 'post');
  assert.equal(env.db.posts.length, 0);
  assert.equal(env.db.comments.length, 0, '글을 지우면 댓글도 함께 지운다');
});

test('community — 댓글 하나만 지우기, 없는 알림 메서드는 거절', async () => {
  const env = makeCommunityRoom(CommunityRoom, { env: { ADMIN_KEY_SHA256: ADMIN_HASH } });
  const a = await post(env);
  const id = a.json.id;
  const c1 = await (await env.room.fetch(communityRequest('/community/' + id + '/comments', { body: '하나' }, { method: 'POST' }))).json();
  await env.room.fetch(communityRequest('/community/' + id + '/comments', { body: '둘' }, { method: 'POST' }));

  const del = await env.room.fetch(communityRequest('/community/' + id + '/comments/' + c1.id, undefined, {
    method: 'DELETE', headers: { 'x-admin-key': 'space-fps-admin' }
  }));
  assert.equal(del.status, 200);
  const dj = await del.json();
  assert.equal(dj.deleted, 'comment');
  const d = await (await env.room.fetch(communityRequest('/community/' + id))).json();
  assert.equal(d.comments.length, 1);
  assert.equal(d.comments[0].body, '둘');

  const put = await env.room.fetch(communityRequest('/community', undefined, { method: 'PUT' }));
  assert.equal(put.status, 405);
  const nope = await env.room.fetch(communityRequest('/community/zzz'));
  assert.equal(nope.status, 404);
});

test('community — 닉네임은 다듬고 언어는 ko/en 만, 꺾쇠는 저장 전에 지운다', async () => {
  const env = makeCommunityRoom(CommunityRoom);
  const r = await post(env, { nick: '<bad>nick', lang: 'fr' });
  assert.equal(r.json.ok, true);
  const saved = env.db.posts[0];
  assert.equal(saved.nick.indexOf('<'), -1);
  assert.equal(saved.lang, 'en');
  const d = await (await env.room.fetch(communityRequest('/community/' + r.json.id))).json();
  assert.equal(d.post.lang, 'en');
});

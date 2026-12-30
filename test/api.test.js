import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../worker/index.js';

let proxy;
let env;
const allow = { limit: async () => ({ success: true }) };

before(async () => {
  proxy = await getPlatformProxy({ configPath: new URL('wrangler.test.jsonc', import.meta.url).pathname.replace(/^\/(?=[A-Z]:)/, ''), persist: false });
  const { DB } = proxy.env;
  const sql = readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8').replace(/--.*$/gm, '');
  for (const statement of sql.split(';')) if (statement.trim()) await DB.prepare(statement).run();
  env = { DB, AUTH_LIMIT: allow, AI_LIMIT: allow, AI_MODEL: 'test', AI: { run: async () => ({ response: '• 重點' }) } };
});
after(() => proxy.dispose());

function client() {
  let cookie = '';
  return async (name, input = {}, { headers = {}, method = 'POST' } = {}) => {
    const response = await worker.fetch(new Request(`https://noty.test/api/${name}`, {
      method,
      headers: { 'Content-Type': 'application/json', Cookie: cookie, ...headers },
      body: method === 'POST' ? JSON.stringify(input) : undefined,
    }), env);
    const set = response.headers.get('Set-Cookie');
    if (set) cookie = set.split(';')[0];
    return { ...(await response.json()), status: response.status, set, cookie };
  };
}

async function member(mail) {
  const api = client();
  await api('register', { username: mail, password: 'correct horse' });
  await api('login', { username: mail, password: 'correct horse' });
  return api;
}

test('register and log in; the password hash never leaves the server', async () => {
  const api = client();
  assert.equal((await api('register', { username: 'A@x.tw', password: 'short' })).status, 400);
  assert.equal((await api('register', { username: 'not-a-mail', password: 'long enough' })).status, 400);
  assert.equal((await api('register', { username: 'A@x.tw', password: 'long enough' })).success, true);
  assert.equal((await api('register', { username: 'a@x.tw', password: 'long enough' })).status, 409);
  assert.equal((await api('login', { username: 'a@x.tw', password: 'wrong' })).status, 401);
  assert.equal((await api('login', { username: 'nobody@x.tw', password: 'wrong' })).status, 401);
  const login = await api('login', { username: 'a@x.tw', password: 'long enough' });
  assert.deepEqual(login.user, { u_mail: 'a@x.tw' });
  assert.match(login.set, /HttpOnly; Secure; SameSite=Lax/);
  const stored = await env.DB.prepare("SELECT password FROM users WHERE u_mail = 'a@x.tw'").first('password');
  assert.match(stored, /^pbkdf2\$/);
});

test('nothing works without a session, and logout ends it on the server', async () => {
  const guest = client();
  for (const name of ['get-notes', 'get-note', 'save-note', 'chat', 'get-trash-items', 'restore-all']) {
    assert.equal((await guest(name, { u_mail: 'a@x.tw' })).status, 401, name);
  }
  const api = await member('out@x.tw');
  const { cookie } = await api('get-notes');
  await api('logout');
  assert.equal((await client()('get-notes', {}, { headers: { Cookie: cookie } })).status, 401);
});

test('one member cannot read or change what another member owns', async () => {
  const alice = await member('alice@x.tw');
  const mallory = await member('mallory@x.tw');
  const { nb_id: book } = await alice('create-notebook', { notebook_name: 'secret book' });
  const { note_id: note } = await alice('create-note', { nb_id: book });
  await alice('save-note', { note_id: note, note_name: 'secret', content: 'original' });
  const { note_id: own } = await mallory('create-note');

  const attacks = [
    ['get-note', { note_id: note }], ['copy-note', { note_id: note }],
    ['save-note', { note_id: note, note_name: 'x', content: 'hacked' }],
    ['update-note-book', { note_id: note, new_book_id: null }],
    ['update-note-book', { note_id: own, new_book_id: book }],
    ['create-note', { nb_id: book }], ['move-notes', { note_ids: [own], nb_id: book }],
    ['update-notebook', { nb_id: book, notebook_name: 'x' }],
    ['is-delete', { item_type: 'note', item_id: note }], ['is-delete', { item_type: 'notebook', item_id: book }],
    ['delete-permanently', { item_type: 'note', item_id: note }], ['delete-permanently', { item_type: 'notebook', item_id: book }],
  ];
  for (const [name, input] of attacks) {
    assert.equal((await mallory(name, { ...input, u_mail: 'alice@x.tw' })).status, 404, name);
  }
  await mallory('move-notes', { note_ids: [note], nb_id: '' });
  await mallory('restore-all');
  const listed = await mallory('get-notes', { u_mail: 'alice@x.tw' });
  assert.deepEqual(listed.notebooks, []);
  assert.equal(listed.unclassified_notes.length, 1);

  const intact = await alice('get-note', { note_id: note });
  assert.equal(intact.note.content, 'original');
  assert.equal(intact.notebook_name, 'secret book');
});

test('notes: create, save, copy, move and favourite', async () => {
  const api = await member('notes@x.tw');
  const { note_id: id } = await api('create-note');
  await api('save-note', { note_id: id, note_name: '<img src=x onerror=1>', content: '<b>hi</b>' });
  const { note } = await api('get-note', { note_id: id });
  assert.equal(note.note_name, '＜img src=x onerror=1＞');
  assert.equal(note.content, '<b>hi</b>');
  const copy = await api('copy-note', { note_id: id });
  assert.match((await api('get-note', { note_id: copy.note_id })).note.note_name, / - 副本$/);
  const { nb_id: book } = await api('create-notebook', { notebook_name: '課堂', set_type_id: 'none', color: '#fff"onload', auto_type_name: '自訂' });
  await api('move-notes', { note_ids: [id, copy.note_id], nb_id: book });
  const { notebooks } = await api('get-notes');
  assert.equal(notebooks[0].notes.length, 2);
  assert.equal(notebooks[0].color, null);
  assert.equal((await api('toggle-favorite', { item_type: 'note', item_id: id })).is_favorite, true);
  assert.deepEqual((await api('get-favorites', { item_type: 'note' })).favorite_ids, [id]);
  assert.equal((await api('toggle-favorite', { item_type: 'note', item_id: id })).is_favorite, false);
  assert.equal((await api('save-note', { note_id: id, note_name: 'big', content: 'x'.repeat(2_000_000) })).status, 413);
});

test('trash: a notebook takes its notes along, and restores with them', async () => {
  const api = await member('trash@x.tw');
  const { nb_id: book } = await api('create-notebook', { notebook_name: 'b' });
  const { note_id: a } = await api('create-note', { nb_id: book });
  await api('create-note', { nb_id: book });
  assert.equal((await api('delete-permanently', { item_type: 'note', item_id: a })).status, 404, 'must be trashed first');
  await api('is-delete', { item_type: 'note', item_id: a });
  await api('is-delete', { item_type: 'notebook', item_id: book });
  assert.equal((await api('get-trash-items')).trash_items.length, 3);
  await api('restore-item', { item_type: 'notebook', item_id: book });
  assert.equal((await api('get-trash-items')).trash_items.length, 0);
  assert.equal((await api('get-notes')).notebooks[0].notes.length, 2);
  await api('is-delete', { item_type: 'note', item_id: a });
  assert.equal((await api('delete-permanently', { item_type: 'note', item_id: a })).success, true);
  await api('is-delete', { item_type: 'notebook', item_id: book });
  await api('restore-all');
  assert.equal((await api('get-notes')).notebooks[0].notes.length, 1);
});

test('AI notes fall back to a template when the model is unavailable', async () => {
  const api = await member('ai@x.tw');
  assert.equal((await api('chat', { prompt: '光合作用' })).content, '• 重點');
  const working = env.AI;
  env.AI = { run: async () => { throw new Error('quota'); } };
  const result = await api('chat', { prompt: '光合作用' });
  env.AI = working;
  assert.equal(result.fallback, true);
  assert.match(result.content, /光合作用/);
});

test('rejects other origins, GET, unknown routes and too many login attempts', async () => {
  const api = await member('edge@x.tw');
  assert.equal((await api('restore-all', {}, { headers: { Origin: 'https://evil.example' } })).status, 403);
  assert.equal((await api('get-notes', {}, { method: 'GET' })).status, 405);
  assert.equal((await api('constructor')).status, 404);
  env.AUTH_LIMIT = { limit: async () => ({ success: false }) };
  assert.equal((await api('login', { username: 'edge@x.tw', password: 'x' })).status, 429);
  env.AUTH_LIMIT = allow;
});

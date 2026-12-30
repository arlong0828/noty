import { currentUser, endSession, hashPassword, startSession, verifyPassword } from './auth.js';
import { createTables, isMissingTable } from './schema.js';

const SET_TYPES = [
  { set_type_id: 'work', set_type_name: '工作' },
  { set_type_id: 'study', set_type_name: '學習' },
  { set_type_id: 'life', set_type_name: '生活' },
];
const MAX_CONTENT_BYTES = 1_900_000; // D1 rejects rows over 2 MB

class UserError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

/** "2026-01-31 08:00:00" in Taipei. */
const now = () => new Date(Date.now() + 8 * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');

function required(input, ...keys) {
  for (const key of keys) {
    if (typeof input[key] !== 'string' || !input[key].trim()) throw new UserError(`缺少 ${key}`);
  }
}

// The pages build HTML out of names, so angle brackets are stored as their full-width forms.
const cleanName = (value, fallback) =>
  (String(value ?? '').trim() || fallback).slice(0, 255).replaceAll('<', '＜').replaceAll('>', '＞').replaceAll('"', '＂');
const cleanColor = (value) => (/^[#\w(),.%\s-]{1,32}$/.test(value ?? '') ? value : null);

function itemType({ item_type: type }) {
  if (type !== 'note' && type !== 'notebook') throw new UserError('無效的 item_type');
  return type;
}

/** Turns the pages' various "no notebook" values into null, and refuses other people's notebooks. */
async function ownBook(db, mail, id) {
  if (!id || id === '0' || id === 'null') return null;
  const book = await db.prepare('SELECT nb_id, nb_name FROM note_books WHERE nb_id = ? AND create_by = ? AND isdelete = 0')
    .bind(String(id), mail).first();
  if (!book) throw new UserError('找不到該筆記本', 404);
  return book;
}

async function insertNote(db, mail, { name = '未命名筆記', content = '', bookId = null } = {}) {
  const id = crypto.randomUUID();
  const time = now();
  await db.prepare('INSERT INTO notes (note_id, note_name, content, create_by, book_id, create_time, last_update_time) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(id, name, content, mail, bookId, time, time).run();
  return id;
}

function notebookFields(input) {
  const custom = input.set_type_id === 'none';
  return [
    cleanName(input.notebook_name, '未命名筆記本'),
    String(input.set_type_id ?? '0').slice(0, 50),
    custom ? cleanColor(input.color) : null,
    custom && input.auto_type_name ? cleanName(input.auto_type_name).slice(0, 100) : null,
  ];
}

const listNotebooks = async (db, mail) =>
  (await db.prepare('SELECT nb_id, nb_name, set_type_id, color, auto_type_name, create_time, last_update_time FROM note_books WHERE create_by = ? AND isdelete = 0 ORDER BY last_update_time DESC')
    .bind(mail).all()).results;
const listNotes = async (db, mail) =>
  (await db.prepare('SELECT note_id, note_name, book_id, last_update_time FROM notes WHERE create_by = ? AND isdelete = 0 ORDER BY last_update_time DESC')
    .bind(mail).all()).results;

function groupNotes(notebooks, notes) {
  const books = new Map(notebooks.map((book) => [book.nb_id, { ...book, notes: [] }]));
  const unclassified = [];
  for (const { book_id: bookId, ...note } of notes) (books.get(bookId)?.notes ?? unclassified).push(note);
  return { notebooks: [...books.values()], unclassified_notes: unclassified };
}

// Every handler gets `mail` from the session. Emails sent by the page are ignored.
const routes = {
  'get-set-types': () => SET_TYPES,

  async 'get-notes'({ db, mail }) {
    const [notebooks, notes] = await Promise.all([listNotebooks(db, mail), listNotes(db, mail)]);
    return { status: 'success', ...groupNotes(notebooks, notes) };
  },

  async 'get-all-notebooks'(context) {
    const { notebooks } = await routes['get-notes'](context);
    return { status: 'success', notebooks };
  },

  async 'get-note'({ db, mail, input }) {
    required(input, 'note_id');
    const note = await db.prepare('SELECT * FROM notes WHERE note_id = ? AND create_by = ? AND isdelete = 0')
      .bind(input.note_id, mail).first();
    if (!note) throw new UserError('找不到該筆記', 404);
    const grouped = await routes['get-notes']({ db, mail });
    return { ...grouped, note, notebook_name: grouped.notebooks.find((b) => b.nb_id === note.book_id)?.nb_name };
  },

  async 'create-note'({ db, mail, input }) {
    const book = await ownBook(db, mail, input.nb_id);
    return { status: 'success', note_id: await insertNote(db, mail, { bookId: book?.nb_id }), note_name: '未命名筆記' };
  },

  async 'copy-note'({ db, mail, input }) {
    required(input, 'note_id');
    const note = await db.prepare('SELECT note_name, content, book_id FROM notes WHERE note_id = ? AND create_by = ? AND isdelete = 0')
      .bind(input.note_id, mail).first();
    if (!note) throw new UserError('找不到原始筆記', 404);
    const id = await insertNote(db, mail, { name: `${note.note_name} - 副本`, content: note.content, bookId: note.book_id });
    return { status: 'success', note_id: id };
  },

  async 'save-note'({ db, mail, input }) {
    required(input, 'note_id');
    if (typeof input.content !== 'string') throw new UserError('缺少 content');
    if (new TextEncoder().encode(input.content).length > MAX_CONTENT_BYTES) {
      throw new UserError('筆記太大了（上限約 1.9 MB），請減少圖片後再儲存', 413);
    }
    const { meta } = await db.prepare('UPDATE notes SET note_name = ?, content = ?, last_update_time = ? WHERE note_id = ? AND create_by = ? AND isdelete = 0')
      .bind(cleanName(input.note_name, '未命名筆記'), input.content, now(), input.note_id, mail).run();
    if (!meta.changes) throw new UserError('找不到該筆記', 404);
    return { status: 'success', message: '筆記已儲存' };
  },

  async 'update-note-book'({ db, mail, input }) {
    required(input, 'note_id');
    const book = await ownBook(db, mail, input.new_book_id);
    const { meta } = await db.prepare('UPDATE notes SET book_id = ?, last_update_time = ? WHERE note_id = ? AND create_by = ?')
      .bind(book?.nb_id ?? null, now(), input.note_id, mail).run();
    if (!meta.changes) throw new UserError('找不到該筆記', 404);
    return { status: 'success', notebook_name: book?.nb_name ?? '未放置於筆記本' };
  },

  async 'move-notes'({ db, mail, input }) {
    if (!Array.isArray(input.note_ids)) throw new UserError('缺少 note_ids');
    const book = await ownBook(db, mail, input.nb_id);
    const move = db.prepare('UPDATE notes SET book_id = ? WHERE note_id = ? AND create_by = ?');
    if (input.note_ids.length) {
      await db.batch(input.note_ids.slice(0, 500).map((id) => move.bind(book?.nb_id ?? null, String(id), mail)));
    }
    return { status: 'success' };
  },

  async 'create-notebook'({ db, mail, input }) {
    required(input, 'notebook_name');
    const id = crypto.randomUUID();
    const fields = notebookFields(input);
    await db.prepare('INSERT INTO note_books (nb_name, set_type_id, color, auto_type_name, nb_id, create_by, create_time, last_update_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(...fields, id, mail, now(), now()).run();
    return { status: 'success', nb_id: id, notebook_name: fields[0] };
  },

  async 'update-notebook'({ db, mail, input }) {
    required(input, 'nb_id', 'notebook_name');
    const { meta } = await db.prepare('UPDATE note_books SET nb_name = ?, set_type_id = ?, color = ?, auto_type_name = ?, last_update_time = ? WHERE nb_id = ? AND create_by = ?')
      .bind(...notebookFields(input), now(), input.nb_id, mail).run();
    if (!meta.changes) throw new UserError('找不到該筆記本', 404);
    return { status: 'success' };
  },

  async 'get-favorites'({ db, mail, input }) {
    const { results } = await db.prepare('SELECT item_id FROM favorites WHERE u_mail = ? AND item_type = ?')
      .bind(mail, itemType(input)).all();
    return { favorite_ids: results.map((row) => row.item_id) };
  },

  async 'check-favorite'({ db, mail, input }) {
    required(input, 'item_id');
    const row = await db.prepare('SELECT 1 FROM favorites WHERE u_mail = ? AND item_type = ? AND item_id = ?')
      .bind(mail, itemType(input), input.item_id).first();
    return { is_favorite: Boolean(row) };
  },

  async 'toggle-favorite'({ db, mail, input }) {
    required(input, 'item_id');
    const key = [mail, itemType(input), input.item_id];
    const { meta } = await db.prepare('DELETE FROM favorites WHERE u_mail = ? AND item_type = ? AND item_id = ?').bind(...key).run();
    if (meta.changes) return { status: 'removed', is_favorite: false };
    await db.prepare('INSERT INTO favorites (u_mail, item_type, item_id, create_time) VALUES (?, ?, ?, ?)').bind(...key, now()).run();
    return { status: 'added', is_favorite: true };
  },

  async 'get-trash-items'({ db, mail }) {
    const { results } = await db.prepare('SELECT tb_id, item_type, item_id, item_name, deleted_time, book_id, set_type_id FROM trash_bin WHERE deleted_by = ? ORDER BY tb_id DESC')
      .bind(mail).all();
    return { status: 'success', trash_items: results };
  },

  /** Move to trash. A notebook takes its notes with it. */
  async 'is-delete'({ db, mail, input }) {
    required(input, 'item_id');
    const isNote = itemType(input) === 'note';
    const noteFilter = `${isNote ? 'note_id' : 'book_id'} = ? AND create_by = ? AND isdelete = 0`;
    const statements = [
      db.prepare(`INSERT INTO trash_bin (item_type, item_id, item_name, deleted_by, deleted_time, book_id) SELECT 'note', note_id, note_name, create_by, ?, book_id FROM notes WHERE ${noteFilter}`)
        .bind(now(), input.item_id, mail),
      db.prepare(`UPDATE notes SET isdelete = 1 WHERE ${noteFilter}`).bind(input.item_id, mail),
    ];
    if (!isNote) {
      statements.push(
        db.prepare("INSERT INTO trash_bin (item_type, item_id, item_name, deleted_by, deleted_time, set_type_id) SELECT 'notebook', nb_id, nb_name, create_by, ?, set_type_id FROM note_books WHERE nb_id = ? AND create_by = ? AND isdelete = 0")
          .bind(now(), input.item_id, mail),
        db.prepare('UPDATE note_books SET isdelete = 1 WHERE nb_id = ? AND create_by = ? AND isdelete = 0').bind(input.item_id, mail),
      );
    }
    const results = await db.batch(statements);
    if (!results.at(-1).meta.changes) throw new UserError('找不到要刪除的項目', 404);
    return { success: true };
  },

  async 'restore-item'({ db, mail, input }) {
    required(input, 'item_id');
    const notes = itemType(input) === 'note'
      ? [db.prepare('UPDATE notes SET isdelete = 0 WHERE note_id = ? AND create_by = ?').bind(input.item_id, mail)]
      : [
        db.prepare('UPDATE note_books SET isdelete = 0 WHERE nb_id = ? AND create_by = ?').bind(input.item_id, mail),
        db.prepare('UPDATE notes SET isdelete = 0 WHERE book_id = ? AND create_by = ?').bind(input.item_id, mail),
        db.prepare("DELETE FROM trash_bin WHERE item_type = 'note' AND book_id = ? AND deleted_by = ?").bind(input.item_id, mail),
      ];
    await db.batch([
      ...notes,
      db.prepare('DELETE FROM trash_bin WHERE item_type = ? AND item_id = ? AND deleted_by = ?').bind(input.item_type, input.item_id, mail),
    ]);
    return { success: true };
  },

  async 'restore-all'({ db, mail }) {
    await db.batch([
      db.prepare('UPDATE note_books SET isdelete = 0 WHERE create_by = ?').bind(mail),
      db.prepare('UPDATE notes SET isdelete = 0 WHERE create_by = ?').bind(mail),
      db.prepare('DELETE FROM trash_bin WHERE deleted_by = ?').bind(mail),
    ]);
    return { success: true };
  },

  /** Only things already in the trash can be destroyed. */
  async 'delete-permanently'({ db, mail, input }) {
    required(input, 'item_id');
    const [table, key] = itemType(input) === 'note' ? ['notes', 'note_id'] : ['note_books', 'nb_id'];
    const [{ meta }] = await db.batch([
      db.prepare(`DELETE FROM ${table} WHERE ${key} = ? AND create_by = ? AND isdelete = 1`).bind(input.item_id, mail),
      db.prepare('DELETE FROM trash_bin WHERE item_type = ? AND item_id = ? AND deleted_by = ?').bind(input.item_type, input.item_id, mail),
      db.prepare('DELETE FROM favorites WHERE u_mail = ? AND item_type = ? AND item_id = ?').bind(mail, input.item_type, input.item_id),
    ]);
    if (!meta.changes) throw new UserError('找不到要刪除的項目', 404);
    return { success: true };
  },

  async chat({ env, mail, input }) {
    required(input, 'prompt');
    const prompt = input.prompt.trim().slice(0, 2000);
    if (!(await env.AI_LIMIT.limit({ key: mail })).success) throw new UserError('生成太頻繁了，請一分鐘後再試', 429);
    try {
      const result = await env.AI.run(env.AI_MODEL, {
        messages: [
          { role: 'system', content: '你是筆記助理。請用繁體中文，以條列重點寫成簡潔的筆記，只輸出純文字，不要使用 Markdown 符號。' },
          { role: 'user', content: prompt },
        ],
        max_tokens: 2048,
        chat_template_kwargs: { enable_thinking: false }, // thinking made a short note take over 30 seconds
      });
      const content = result?.choices?.[0]?.message?.content ?? result?.response;
      if (content) return { content };
      console.error('Workers AI returned no text', JSON.stringify(result).slice(0, 500));
    } catch (error) {
      console.error('Workers AI failed', error); // e.g. the free daily allowance is used up
    }
    return {
      fallback: true,
      content: `（AI 目前無法使用，先幫你放上範本）\n主題：${prompt}\n• 核心內容：\n• 補充說明：\n• 後續行動：`,
    };
  },
};

const publicRoutes = {
  async register({ db, input }) {
    const { mail, password } = credentials(input);
    if (!/^[^\s@<>"']+@[^\s@<>"']+$/.test(mail) || mail.length > 254) throw new UserError('請輸入正確的信箱');
    if (password.length < 8 || password.length > 200) throw new UserError('密碼至少要 8 個字');
    const { meta } = await db.prepare('INSERT INTO users (u_mail, password, create_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
      .bind(mail, await hashPassword(password), now()).run();
    if (!meta.changes) throw new UserError('該信箱已註冊', 409);
    return { success: true, message: '註冊成功' };
  },

  async login({ db, input, headers }) {
    const { mail, password } = credentials(input);
    const user = await db.prepare('SELECT u_mail, password FROM users WHERE u_mail = ?').bind(mail).first();
    if (!(await verifyPassword(password, user?.password)) || !user) throw new UserError('帳號或密碼錯誤', 401);
    headers.append('Set-Cookie', await startSession(db, mail));
    return { success: true, user: { u_mail: mail } };
  },

  async logout({ db, request, headers }) {
    headers.append('Set-Cookie', await endSession(db, request));
    return { success: true };
  },
};

function credentials({ username, password }) {
  if (typeof username !== 'string' || typeof password !== 'string') throw new UserError('缺少帳號或密碼');
  return { mail: username.trim().toLowerCase(), password };
}

async function readInput(request) {
  if (request.headers.get('Content-Type')?.includes('application/json')) {
    const input = await request.json().catch(() => null);
    if (!input || typeof input !== 'object') throw new UserError('無效的 JSON 格式');
    return input;
  }
  return Object.fromEntries(new URLSearchParams(await request.text()));
}

async function handle(request, env, headers) {
  if (request.method !== 'POST') throw new UserError('只接受 POST', 405);
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) throw new UserError('不允許的來源', 403);

  const name = new URL(request.url).pathname.slice('/api/'.length);
  const context = { db: env.DB, env, request, headers };
  if (Object.hasOwn(publicRoutes, name)) {
    if (name !== 'logout') {
      const key = `${name}:${request.headers.get('CF-Connecting-IP')}`;
      if (!(await env.AUTH_LIMIT.limit({ key })).success) throw new UserError('嘗試次數太多，請一分鐘後再試', 429);
    }
    return publicRoutes[name]({ ...context, input: await readInput(request) });
  }
  if (!Object.hasOwn(routes, name)) throw new UserError('找不到這個功能', 404);
  const mail = await currentUser(env.DB, request);
  if (!mail) throw new UserError('請先登入', 401);
  return routes[name]({ ...context, mail, input: await readInput(request) });
}

async function handleWithTables(request, env, headers) {
  const retry = request.clone();
  try {
    return await handle(request, env, headers);
  } catch (error) {
    if (!isMissingTable(error)) throw error;
    await createTables(env.DB);
    return handle(retry, env, headers);
  }
}

export default {
  async fetch(request, env) {
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    try {
      return Response.json(await handleWithTables(request, env, headers), { headers });
    } catch (error) {
      if (!(error instanceof UserError)) console.error(error);
      const known = error instanceof UserError;
      const body = { status: 'error', success: false, message: known ? error.message : '伺服器發生錯誤，請稍後再試' };
      return Response.json(body, { status: known ? error.status : 500, headers });
    }
  },
};

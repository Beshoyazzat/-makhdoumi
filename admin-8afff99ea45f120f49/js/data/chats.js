// Companion conversations. Private per user. Local store for now.
import * as DB from './db.js';
import { fail, me } from './auth.js';
import { uid, clone } from '../core/util.js';

const D = () => DB.get();
const mine = () => (D().chats = D().chats || []).filter(c => c.userId === me().id);
export const listChats = () => mine().sort((a, b) => b.updatedAt - a.updatedAt).map(c => ({ id: c.id, title: c.title, updatedAt: c.updatedAt, last: (c.messages[c.messages.length - 1] || {}).text || '', count: c.messages.length }));
export function newChat() { const c = { id: uid(), userId: me().id, title: 'محادثة جديدة', createdAt: Date.now(), updatedAt: Date.now(), messages: [] }; D().chats.push(c); DB.commit(); return c.id; }
export function getChat(id) { const c = mine().find(x => x.id === id); return c ? clone(c) : null; }
export function addMessage(id, role, text) {
  const c = mine().find(x => x.id === id); if (!c) throw fail('المحادثة غير موجودة');
  const t = String(text || '').trim().slice(0, 2000); if (!t) throw fail('اكتب رسالتك أولاً');
  c.messages.push({ role, text: t, at: Date.now() });
  if (role === 'user' && c.title === 'محادثة جديدة') c.title = t.slice(0, 32);
  c.updatedAt = Date.now(); DB.commit();
}
export function deleteChat(id) { D().chats = (D().chats || []).filter(c => !(c.id === id && c.userId === me().id)); DB.commit(); }

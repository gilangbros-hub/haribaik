import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DELETE, PATCH } from '../src/pages/api/admin/guests/[id].ts';
import { DELETE as DELETE_INACTIVE } from '../src/pages/api/admin/guests/inactive.ts';

test('guest removal requires an admin and same-origin request, then deactivates only the selected active guest', async () => {
  const id = '12345678-1234-1234-1234-123456789abc';
  const request = (origin) => new Request('https://site.test/api/admin/guests/' + id, { method: 'DELETE', headers: { origin } });
  const calls = [];
  const query = { update: (value) => { calls.push(['update', value.active]); return query; }, eq: (...args) => { calls.push(args); return query; }, select: () => query, maybeSingle: async () => ({ data: { id }, error: null }) };
  const locals = { adminUser: {}, supabase: { from: (table) => { calls.push(['from', table]); return query; } } };
  assert.equal((await DELETE({ request: request('https://site.test'), locals: {}, params: { id } })).status, 401);
  assert.equal((await DELETE({ request: request('https://other.test'), locals, params: { id } })).status, 403);
  assert.equal((await DELETE({ request: request('https://site.test'), locals, params: { id: 'bad' } })).status, 404);
  assert.equal((await DELETE({ request: request('https://site.test'), locals, params: { id } })).status, 200);
  assert.deepEqual(calls, [['from', 'guests'], ['update', false], ['id', id], ['active', true]]);
});

test('permanent delete removes only inactive guests and their RSVP rows', async () => {
  const id = '12345678-1234-1234-1234-123456789abc';
  const request = new Request(`https://site.test/api/admin/guests/${id}?permanent=1`, { method: 'DELETE', headers: { origin: 'https://site.test' } });
  let active = true;
  const calls = [];
  const makeQuery = (table) => {
    const q = {
      select: () => q,
      delete: () => { calls.push(['delete', table]); return q; },
      eq: (...args) => { calls.push(['eq', table, ...args]); return q; },
      maybeSingle: async () => (table === 'guests' && !calls.some(([op]) => op === 'delete')
        ? { data: { active }, error: null }
        : { data: { id }, error: null }),
    };
    return q;
  };
  const locals = { adminUser: {}, supabase: { from: (table) => makeQuery(table) } };
  assert.equal((await DELETE({ request, locals, params: { id } })).status, 409);
  active = false;
  calls.length = 0;
  assert.equal((await DELETE({ request, locals, params: { id } })).status, 200);
  assert.deepEqual(calls, [
    ['eq', 'guests', 'id', id],
    ['delete', 'guest_rsvps'],
    ['eq', 'guest_rsvps', 'guest_id', id],
    ['delete', 'guests'],
    ['eq', 'guests', 'id', id],
    ['eq', 'guests', 'active', false],
  ]);
});

test('reactivating an inactive guest requires admin, same origin, and inactive status', async () => {
  const id = '12345678-1234-1234-1234-123456789abc';
  const request = (origin) => new Request(`https://site.test/api/admin/guests/${id}`, {
    method: 'PATCH',
    headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ active: true }),
  });
  const calls = [];
  const query = {
    update: (value) => { calls.push(['active', value.active]); return query; },
    eq: (...args) => { calls.push(args); return query; },
    select: () => query,
    maybeSingle: async () => ({ data: { id }, error: null }),
  };
  const locals = { adminUser: {}, supabase: { from: () => query } };
  assert.equal((await PATCH({ request: request('https://site.test'), locals: {}, params: { id } })).status, 401);
  assert.equal((await PATCH({ request: request('https://other.test'), locals, params: { id } })).status, 403);
  assert.equal((await PATCH({ request: request('https://site.test'), locals, params: { id } })).status, 200);
  assert.deepEqual(calls, [['active', true], ['id', id], ['active', false]]);
});

test('bulk inactive delete requires admin and same origin, then deletes all inactive guests', async () => {
  const ids = ['12345678-1234-1234-1234-123456789abc', '12345678-1234-1234-1234-123456789abd'];
  const request = (origin) => new Request('https://site.test/api/admin/guests/inactive', { method: 'DELETE', headers: { origin } });
  const calls = [];
  const makeQuery = (table) => {
    const q = {
      select: () => { calls.push(['select', table]); return q; },
      delete: () => { calls.push(['delete', table]); return q; },
      eq: (...args) => { calls.push(['eq', table, ...args]); return q; },
      in: (...args) => { calls.push(['in', table, ...args]); return Promise.resolve({ error: null }); },
      then: (resolve) => resolve({ data: ids.map((id) => ({ id })), error: null }),
    };
    return q;
  };
  const locals = { adminUser: {}, supabase: { from: (table) => makeQuery(table) } };
  assert.equal((await DELETE_INACTIVE({ request: request('https://site.test'), locals: {} })).status, 401);
  assert.equal((await DELETE_INACTIVE({ request: request('https://other.test'), locals })).status, 403);
  const res = await DELETE_INACTIVE({ request: request('https://site.test'), locals });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { deleted: 2 });
  assert.deepEqual(calls, [
    ['select', 'guests'],
    ['eq', 'guests', 'active', false],
    ['delete', 'guest_rsvps'],
    ['in', 'guest_rsvps', 'guest_id', ids],
    ['delete', 'guests'],
    ['eq', 'guests', 'active', false],
    ['in', 'guests', 'id', ids],
  ]);
});

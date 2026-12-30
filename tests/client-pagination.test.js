import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchAllPages } from '../supabaseClient.js';

test('fetchAllPages loads all 2543 records across 3 pages (no 1000-row cap)', async () => {
  const dataset = Array.from({ length: 2543 }, (_, i) => ({ id: i + 1 }));
  const calls = [];

  const result = await fetchAllPages(async (from, to) => {
    calls.push([from, to]);
    return dataset.slice(from, to + 1);
  }, 1000);

  assert.equal(result.length, 2543);
  assert.equal(result[0].id, 1);
  assert.equal(result[2542].id, 2543);
  assert.deepEqual(calls, [
    [0, 999],
    [1000, 1999],
    [2000, 2999]
  ]);
});

test('fetchAllPages handles exact 2000-row boundary cleanly', async () => {
  const dataset = Array.from({ length: 2000 }, (_, i) => ({ id: i + 1 }));
  const calls = [];

  const result = await fetchAllPages(async (from, to) => {
    calls.push([from, to]);
    return dataset.slice(from, to + 1);
  }, 1000);

  assert.equal(result.length, 2000);
  assert.deepEqual(calls, [
    [0, 999],
    [1000, 1999],
    [2000, 2999]
  ]);
});

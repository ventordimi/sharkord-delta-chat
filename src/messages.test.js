import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatDuration, toGroups, viewTypeOf } from './messages.js';

const message = (id, fromId, timestamp, more = {}) => [
  id,
  { id, fromId, timestamp, sender: { displayName: `p${fromId}` }, quote: null, ...more }
];

test('puts together what one person wrote in a row', () => {
  const messages = new Map([
    message(1, 5, 100),
    message(2, 5, 159),
    message(3, 1, 170),
    message(4, 1, 180, { quote: { text: 'a' } }),
    message(5, 1, 190, { isInfo: true }),
    message(6, 1, 1000)
  ]);
  const items = [1, 2, 3, 4, 5, 6, 7].map((id) => ({ kind: 'message', msg_id: id }));

  assert.deepEqual(
    toGroups(items, messages).map(
      ({ kind, messages: group }) => group?.map(({ id }) => id) ?? kind
    ),
    [[1, 2], [3], [4], 'info', [6]]
  );
});

test('names what a file is sent as', () => {
  assert.equal(viewTypeOf({ type: 'image/png' }), 'Image');
  assert.equal(viewTypeOf({ type: 'image/gif' }), 'Gif');
  assert.equal(viewTypeOf({ type: 'image/svg+xml' }), 'File');
  assert.equal(viewTypeOf({ type: '' }), 'File');
});

test('tells the time of a call', () => {
  assert.equal(formatDuration(65), '1:05');
  assert.equal(formatDuration(3605), '1:00:05');
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMailCheck } from './mail.js';

const KEY = 'Fingerprints:\n\nbob:\nCA49 7E31 5DD8 C8A1 73C5\nDF1D 6511 4F2B A501 ABEF';
const single = (id, dmChatContact, more) => ({ id, chatType: 'Single', dmChatContact, ...more });
const group = (id) => ({ id, chatType: 'Group', dmChatContact: null });

// what core 2.73.0 answers
const createCore = ({ contacts = {}, chats = {}, messages = {} }) => {
  const calls = [];
  const answers = {
    get_contact_encryption_info: (id) => contacts[id],
    get_full_chat_by_id: (id) => ({ contactIds: [], pastContactIds: [], ...chats[id] }),
    get_message_ids: (id) => [...(chats[id].messages ?? [])],
    get_message: (id) => ({ isInfo: messages[id] === null }),
    get_message_info: (id) => `Sent: 2026.12.28\nState: ${messages[id]}\n\nDatabase ID: Msg#${id}`
  };

  return {
    calls,
    isMail: createMailCheck(async (method, _, id) => {
      calls.push(method);

      return answers[method](id);
    })
  };
};

test('a person without a key is one of e-mail', async () => {
  const { isMail } = createCore({ contacts: { 12: 'Без шифрования.', 11: KEY } });

  assert.equal(await isMail(1, single(14, 12)), true);
  assert.equal(await isMail(1, single(12, 11)), false);
});

test('own notes and those of the device stay', async () => {
  const { isMail, calls } = createCore({});

  assert.equal(await isMail(1, single(10, 1, { isSelfTalk: true })), false);
  assert.equal(await isMail(1, single(11, 5, { isDeviceTalk: true })), false);
  assert.equal(await isMail(1, { id: 20, chatType: 'OutBroadcast' }), false);
  assert.equal(await isMail(1, { id: 21, chatType: 'InBroadcast' }), false);
  assert.deepEqual(calls, []);
});

test('groups and lists of e-mail, not those of Delta Chat', async () => {
  const { isMail } = createCore({
    chats: {
      16: { messages: [23] },
      17: { messages: [23, 40] },
      13: { contactIds: [11, 1], messages: [23] },
      18: { pastContactIds: [1], messages: [33] },
      19: { messages: [41] }
    },
    messages: { 23: 'Fresh', 40: null, 33: 'Delivered, Encrypted', 41: 'Delivered, Encrypted' }
  });

  assert.equal(await isMail(1, group(16)), true);
  assert.equal(await isMail(1, group(17)), true);
  assert.equal(await isMail(1, group(13)), false);
  assert.equal(await isMail(1, group(18)), false);
  assert.equal(await isMail(1, group(19)), false);
});

test('a group one is joining is asked about again, the others are not', async () => {
  const chats = { 30: { messages: [50] }, 31: { contactIds: [1] } };
  const { isMail, calls } = createCore({ chats, messages: { 50: null } });

  assert.equal(await isMail(1, group(30)), false);
  assert.equal(await isMail(1, group(31)), false);

  chats[30].contactIds = [1, 11];
  calls.length = 0;
  await isMail(1, group(31));
  assert.deepEqual(calls, []);
  assert.equal(await isMail(1, group(30)), false);
  assert.deepEqual(calls, ['get_full_chat_by_id']);
});

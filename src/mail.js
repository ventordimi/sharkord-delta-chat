// Chats of ordinary e-mail, without encryption. The core takes no new messages
// of that kind, but those from before stay in the list. It has no setting to
// leave them out any more and does not name them either, so they are told by
// what they lack.

// of a key, the words around it are in the language of the app
const FINGERPRINT = /[0-9A-F]{4} [0-9A-F]{4}/;
const ENCRYPTED = /^State: .*\bEncrypted\b/m;
const LAST_SPECIAL_CONTACT = 9;

export const SETTING = 'ui.sharkord.hide_mail';

const hasKey = async (call, accountId, contactId) =>
  FINGERPRINT.test(await call('get_contact_encryption_info', accountId, contactId));

// true, false, or null while nothing tells
const judgeGroup = async (call, accountId, chatId) => {
  const chat = await call('get_full_chat_by_id', accountId, chatId);

  // only people with a key can be in a group, now or in the past
  if (chat.contactIds.length > 0 || chat.pastContactIds.length > 0) {
    return false;
  }

  const ids = await call('get_message_ids', accountId, chatId, false, false);

  for (const id of ids.reverse()) {
    const { isInfo } = await call('get_message', accountId, id);

    if (!isInfo) {
      return !ENCRYPTED.test(await call('get_message_info', accountId, id));
    }
  }

  // such as a group one is just joining
  return null;
};

export const createMailCheck = (call) => {
  const known = new Map();

  // `chat` is an item of the list of chats
  return async (accountId, chat) => {
    const key = `${accountId}:${chat.id}`;

    if (known.has(key)) {
      return known.get(key);
    }

    let isMail = false;

    if (chat.chatType === 'Single') {
      isMail =
        !chat.isSelfTalk &&
        !chat.isDeviceTalk &&
        chat.dmChatContact > LAST_SPECIAL_CONTACT &&
        !(await hasKey(call, accountId, chat.dmChatContact));
    } else if (chat.chatType === 'Group') {
      isMail = await judgeGroup(call, accountId, chat.id);
    }

    if (isMail !== null) {
      known.set(key, isMail);
    }

    return !!isMail;
  };
};

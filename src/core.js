// The way to the core of Delta Chat, and what the screens know of its accounts
// and chats.

import i18n from 'i18next';
import { createValue } from 'sharkord-app';
import { host } from './host';
import { createMailCheck, SETTING } from './mail';
import { viewTypeOf } from './messages';
import { stockStrings } from './stock-strings';
import { text } from './texts';

// an account stands where a server does: in the list of messages and in links
const PREFIX = 'delta:';
const ARCHIVED_ONLY = 1;
const SELF = 1;
const RELOAD_DELAY_MS = 120;

export const isDelta = (serverId) => !!serverId?.startsWith(PREFIX);
export const toServerId = (accountId) => `${PREFIX}${accountId}`;
export const toAccountId = (serverId) => Number(serverId.slice(PREFIX.length));

export const call = (method, ...params) => host.call(method, params);

// for what nobody waits for
export const tell = (method, ...params) =>
  call(method, ...params).catch((error) => console.error(`delta: ${method} failed`, error));

export const toFileUrl = (path) => (path ? host.toFileUrl(path) : null);

// { id, serverId, name, avatarUrl, address }, the configured ones
export const accounts = createValue([]);
// by the id of a "server", in the shape the app has them of servers
export const conversations = createValue({});

const listeners = new Set();

// (event, accountId) => void
export const onEvent = (listener) => {
  listeners.add(listener);

  return () => listeners.delete(listener);
};

const toConversation = (item) => ({
  userId: item.id,
  name: item.name,
  avatarUrl: toFileUrl(item.profileImage),
  isOnline: item.freshness === 'RecentlySeen' || item.freshness === 'recentlySeen',
  // a muted chat does not ask for attention
  unread: item.isMuted ? 0 : item.freshMessageCounter,
  lastMessageAt: item.lastUpdated ?? 0,
  isPinned: item.isPinned ?? item.pinned,
  isArchived: item.isArchived ?? item.archived,
  isMuted: item.isMuted,
  isRequest: item.isContactRequest,
  // in place of where the chat is
  note: item.isContactRequest ? text('deltaRequestShort') : null,
  isGroup: item.chatType !== 'Single',
  isSpecial: item.isSelfTalk || item.isDeviceTalk,
  isDevice: item.isDeviceTalk,
  summary: [item.summaryText1, item.summaryText2].filter(Boolean).join(': ')
});

const isMail = createMailCheck((method, ...params) => host.call(method, params));

export const getHidesMail = async (accountId) =>
  (await call('get_config', accountId, SETTING)) === '1';

// when in doubt a chat is shown
const withoutMail = async (accountId, items) => {
  const found = await Promise.all(
    items.map((item) =>
      isMail(accountId, item).catch((error) => {
        console.warn('delta: is it a chat of e-mail?', error);

        return false;
      })
    )
  );

  return items.filter((_, index) => !found[index]);
};

const loadChats = async (accountId) => {
  const lists = await Promise.all(
    [null, ARCHIVED_ONLY].map((flags) => call('get_chatlist_entries', accountId, flags, null, null))
  );
  const found = await call('get_chatlist_items_by_entries', accountId, lists.flat());
  const items = Object.values(found).filter(({ kind }) => kind === 'ChatListItem');
  const shown = (await getHidesMail(accountId)) ? await withoutMail(accountId, items) : items;

  return shown.map(toConversation);
};

// the chat with oneself, the core makes it when it is asked for
const openSaved = (accountId) => call('create_chat_by_contact_id', accountId, SELF);

const reloadChats = async (accountId) => {
  const chats = await loadChats(accountId);

  // it may have been removed meanwhile
  if (accounts.get().some(({ id }) => id === accountId)) {
    conversations.set({
      ...conversations.get(),
      [toServerId(accountId)]: { isConnected: true, conversations: chats }
    });
  }
};

export const setHidesMail = async (accountId, isHidden) => {
  await call('set_config', accountId, SETTING, isHidden ? '1' : null);
  await reloadChats(accountId);
};

// the core does not always tell when one of them is ready
export const reloadAccounts = async () => {
  const found = (await call('get_all_accounts')).filter(({ kind }) => kind === 'Configured');

  accounts.set(
    await Promise.all(
      found.map(async ({ id, displayName, profileImage }) => {
        const { address } = await call('get_contact', id, SELF);

        return {
          id,
          serverId: toServerId(id),
          name: displayName || address,
          hasName: !!displayName,
          address,
          avatarUrl: toFileUrl(profileImage)
        };
      })
    )
  );

  const ids = new Set(found.map(({ id }) => toServerId(id)));

  conversations.set(
    Object.fromEntries(Object.entries(conversations.get()).filter(([id]) => ids.has(id)))
  );
  await Promise.all(
    found.map(async ({ id }) => {
      await openSaved(id);
      await reloadChats(id);
    })
  );
};

const waiting = new Map();

// events come in bursts
const later = (key, task) => {
  if (!waiting.has(key)) {
    waiting.set(
      key,
      setTimeout(() => {
        waiting.delete(key);
        task().catch((error) => console.error('delta: could not reload', error));
      }, RELOAD_DELAY_MS)
    );
  }
};

const ACCOUNT_EVENTS = new Set(['AccountsChanged', 'AccountsItemChanged', 'SelfavatarChanged']);
const CHAT_EVENTS = new Set([
  'ChatlistChanged',
  'ChatlistItemChanged',
  'IncomingMsg',
  'MsgsNoticed',
  'ChatModified',
  'ContactsChanged'
]);

// these say much, and nothing the screens show
const CHATTER = new Set([
  'Info',
  'SmtpConnected',
  'ImapConnected',
  'ImapInboxIdle',
  'SmtpMessageSent',
  'ImapMessageDeleted',
  'NewBlobFile',
  'DeletedBlobFile'
]);

const isChatter = ({ event }) => CHATTER.has(event.kind);

const receive = ({ event, contextId }) => {
  if (ACCOUNT_EVENTS.has(event.kind)) {
    later('accounts', reloadAccounts);
  } else if (event.kind === 'EventChannelOverflow') {
    later('accounts', reloadAccounts);
  } else if (CHAT_EVENTS.has(event.kind)) {
    later(contextId, () => reloadChats(contextId));
  }

  for (const listener of listeners) {
    listener(event, contextId);
  }
};

const setLanguage = () => tell('set_stock_strings', stockStrings(i18n.language));

let isStarted = false;
let restarts = 0;

const begin = async () => {
  await setLanguage();
  await reloadAccounts();
  await call('start_io_for_all_accounts');
};

export const start = async () => {
  if (isStarted) {
    return;
  }

  isStarted = true;
  host.onEvents((events) => events.filter((entry) => !isChatter(entry)).forEach(receive));
  // it broke down, which must not go on forever
  host.onProgramEnded(() => {
    restarts += 1;
    setTimeout(() => begin().catch(console.error), Math.min(60, 2 ** restarts) * 1000);
  });
  i18n.on('languageChanged', setLanguage);
  host.onEnd(() => i18n.off('languageChanged', setLanguage));

  const reconnect = () => tell('maybe_network');

  window.addEventListener('online', reconnect);
  host.onEnd(() => window.removeEventListener('online', reconnect));

  try {
    await begin();
  } catch (error) {
    isStarted = false;

    throw error;
  }
};

export const withFile = (...args) => host.withFile(...args);

// into the chat with oneself, from the favourites of the app and the menu of its messages
export const addSaved = async (serverId, { text: saved, files }) => {
  const accountId = toAccountId(serverId);
  const chatId = await openSaved(accountId);
  const send = (more) =>
    call('send_msg', accountId, chatId, {
      text: saved || null,
      html: null,
      viewtype: null,
      file: null,
      filename: null,
      location: null,
      overrideSenderName: null,
      quotedMessageId: null,
      quotedText: null,
      ...more
    });

  if (files.length === 0) {
    await send();
  }

  // one file each, the first one has the text
  for (const [index, file] of files.entries()) {
    await withFile(file, (path) =>
      send({
        ...(index > 0 && { text: null }),
        viewtype: viewTypeOf(file),
        file: path,
        filename: file.name
      })
    );
  }
};

// whoever is known, with or without a chat. those without have no id for
// `userId` yet, see `resolvePerson`
export const findPeople = async (serverId) => {
  const accountId = toAccountId(serverId);
  const known = conversations.get()[serverId]?.conversations ?? [];
  const contacts = await call('get_contacts', accountId, 0, null);
  const people = await Promise.all(
    contacts.map(async ({ id, displayName, profileImage }) => ({
      userId: (await call('get_chat_id_by_contact_id', accountId, id)) || -id,
      name: displayName,
      avatarUrl: toFileUrl(profileImage)
    }))
  );
  const ids = new Set(known.map(({ userId }) => userId));

  return [...known, ...people.filter(({ userId }) => !ids.has(userId))];
};

export const resolvePerson = async (person) => {
  if (!isDelta(person.serverId) || person.userId > 0) {
    return person;
  }

  const userId = await call(
    'create_chat_by_contact_id',
    toAccountId(person.serverId),
    -person.userId
  );

  return { ...person, userId };
};

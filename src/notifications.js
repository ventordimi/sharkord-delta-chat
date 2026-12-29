// Notifications of new messages, from the app like those of the servers.

import { openChat, selection, state } from 'sharkord-app';
import { accounts, call, onEvent, start, tell, toAccountId, toServerId } from './core';
import { host } from './host';
import { toPlain } from './markdown';

const isLookedAt = (serverId, chatId) => {
  const open = selection.get();

  return (
    document.hasFocus() &&
    state.get().screen === 'messages' &&
    open?.serverId === serverId &&
    open?.userId === chatId
  );
};

// the app shows the last messages of a chat with who wrote them, and buttons to answer. see
// ui/src/notices.js in sharkord-client-desktop. there is none before 0.12 on a computer
const notices = () => window.__SHARKORD_NOTICES__ ?? window.__SHARKORD_PHONE__;

const notifyWithButtons = async ({ chatId, msgId }, accountId, info) => {
  const [message, chat] = await Promise.all([
    call('get_message', accountId, msgId),
    call('get_basic_chat_info', accountId, chatId)
  ]);
  const { sender, overrideSenderName } = message;
  const isGroup = chat.chatType !== 'Single';
  const all = accounts.get();

  notices().notify(host.id, {
    chat: `${accountId}.${chatId}`,
    account:
      all.length > 1 ? `Delta Chat · ${all.find(({ id }) => id === accountId)?.name}` : 'Delta Chat',
    group: isGroup ? info.chatName : null,
    groupPicture: info.chatProfileImage,
    sender: overrideSenderName || sender.displayName,
    senderId: `${accountId}-${sender.id}-${overrideSenderName ?? ''}`,
    picture: sender.profileImage,
    // that it has a picture, or who it is from, is in the prefix of some
    text: toPlain(info.summaryText ?? ''),
    target: { serverId: toServerId(accountId), userId: chatId, msgId, isGroup }
  });
};

const answerNotice = async ({ kind, text, target }) => {
  // the plugin may just have been started for this
  await start();

  const accountId = toAccountId(target.serverId);
  const { userId: chatId, msgId, isGroup } = target;

  if (kind === 'send') {
    await call('send_msg', accountId, chatId, {
      text,
      html: null,
      viewtype: null,
      file: null,
      filename: null,
      location: null,
      overrideSenderName: null,
      quotedMessageId: isGroup ? msgId : null,
      quotedText: null
    });
  }

  tell('marknoticed_chat', accountId, chatId);
  tell('markseen_msgs', accountId, [msgId]);
};

const notify = async ({ chatId, msgId }, accountId) => {
  const serverId = toServerId(accountId);

  if (isLookedAt(serverId, chatId) || (await call('is_chat_muted', accountId, chatId))) {
    return;
  }

  const info = await call('get_message_notification_info', accountId, msgId);

  if (notices()) {
    await notifyWithButtons({ chatId, msgId }, accountId, info);

    return;
  }

  host.notify({
    title: `${info.chatName} · Delta Chat`,
    body: [info.summaryPrefix, toPlain(info.summaryText ?? '')].filter(Boolean).join(': '),
    target: { serverId, userId: chatId }
  });
};

export const startNotifications = () => {
  onEvent((event, accountId) => {
    if (event.kind === 'IncomingMsg') {
      notify(event, accountId).catch((error) => console.warn('delta: no notification', error));
    } else if (event.kind === 'MsgsNoticed') {
      notices()?.clear(host.id, `${accountId}.${event.chatId}`);
    }
  });
  host.onNotificationClick(({ serverId, userId }) => openChat({ serverId, userId }));

  const stop = notices()?.onAction(host.id, answerNotice);

  if (stop) {
    host.onEnd(stop);
  }
};

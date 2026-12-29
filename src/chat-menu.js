// What can be done with a chat in the list of conversations. The menu itself
// is a window of the app, see app/src/menu.rs.

import { requestConfirmation } from 'sharkord-app';
import { call, toAccountId } from './core';
import { attempt } from './errors';
import { text } from './texts';

// `role` is what it is to a link: 'free', 'main' or 'linked'
export const getActions = (chat, role, isLinkable) => [
  chat.isPinned ? 'unpin' : 'pin',
  chat.isMuted ? 'unmute' : 'mute',
  ...(role === 'free' && isLinkable ? ['link'] : []),
  ...(role === 'linked' ? ['make-main'] : []),
  ...(role === 'free' ? [] : ['unlink']),
  chat.isArchived ? 'unarchive' : 'archive',
  ...(chat.isGroup || chat.isSpecial ? [] : ['block']),
  ...(chat.isGroup ? ['leave'] : []),
  'delete'
];

const VISIBILITY = { pin: 'Pinned', unpin: 'Normal', archive: 'Archived', unarchive: 'Normal' };

const ask = (action, chat) =>
  requestConfirmation({
    title: text(action),
    message: text(`${action}Sure`, { name: chat.name }),
    confirmLabel: text(action),
    cancelLabel: text('cancel'),
    variant: 'danger'
  });

const change = async (chat, action, minutes) => {
  const target = [toAccountId(chat.serverId), chat.userId];

  if (VISIBILITY[action]) {
    await call('set_chat_visibility', ...target, VISIBILITY[action]);

    return;
  }

  switch (action) {
    case 'mute':
      await call(
        'set_chat_mute_duration',
        ...target,
        minutes ? { kind: 'Until', duration: minutes * 60 } : { kind: 'Forever' }
      );
      break;
    case 'unmute':
      await call('set_chat_mute_duration', ...target, { kind: 'NotMuted' });
      break;
    case 'leave':
      if (await ask('deltaLeave', chat)) {
        await call('leave_group', ...target);
      }
      break;
    case 'block':
      if (await ask('deltaBlock', chat)) {
        await call('block_chat', ...target);
      }
      break;
    case 'delete':
      if (await ask('deltaDeleteChat', chat)) {
        await call('delete_chat', ...target);
      }
      break;
    default:
  }
};

// false for what is about links, the list does that
export const chooseForChat = (chat, action, minutes) => {
  if (['link', 'unlink', 'make-main'].includes(action)) {
    return false;
  }

  attempt(() => change(chat, action, minutes));

  return true;
};

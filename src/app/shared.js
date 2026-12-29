// The few things of `@sharkord/shared` the text field uses.

export * from '../../vendor/sharkord/shared/extensions.ts';

// only marks elements for Sharkord's own tests
export const TestId = {};

export const MESSAGE_MAX_LENGTH = 100_000;
export const MessageNodeType = {
  MENTION: 'mention',
  ROLE_MENTION: 'role-mention',
  CHANNEL_REFERENCE: 'channel-reference',
  PLUGIN_COMMAND: 'plugin-command',
  EMOJI: 'emoji'
};
export const Permission = {};
export const ChannelPermission = {};
export const PluginSlot = { COMPOSER_ABOVE: 'composer-above', CHAT_ACTIONS: 'chat-actions' };
export const isEmptyMessage = (html) => {
  if (!html) {
    return true;
  }

  const { body } = new DOMParser().parseFromString(html, 'text/html');

  return !body.textContent.trim() && !body.querySelector('img, [data-type="emoji"]');
};
export const DELETED_USER_IDENTITY_AND_NAME = '__deleted_user__';

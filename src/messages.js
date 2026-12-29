// How a list of messages is put together.

export const State = {
  IN_FRESH: 10,
  IN_NOTICED: 13,
  OUT_PENDING: 20,
  OUT_FAILED: 24,
  OUT_DELIVERED: 26,
  OUT_READ: 28
};
export const SELF = 1;

// all of this as in Sharkord
const GROUP_SECONDS = 60;

export const nameOf = ({ sender, overrideSenderName }) => overrideSenderName || sender.displayName;

const goesOn = (group, message) => {
  const last = group?.messages?.at(-1);

  return (
    !!last &&
    !last.quote &&
    !message.quote &&
    last.fromId === message.fromId &&
    nameOf(last) === nameOf(message) &&
    message.timestamp - last.timestamp < GROUP_SECONDS
  );
};

// lines of the core itself, and what one person wrote in a row
export const toGroups = (items, messages) => {
  const groups = [];

  for (const item of items) {
    const message = messages.get(item.msg_id);

    if (!message) {
      continue;
    }

    if (message.isInfo) {
      groups.push({ kind: 'info', key: message.id, message });
    } else if (goesOn(groups.at(-1), message)) {
      groups.at(-1).messages.push(message);
    } else {
      groups.push({ kind: 'messages', key: message.id, messages: [message] });
    }
  }

  return groups;
};

const IMAGE = /^image\/(?!svg|tiff|heic|heif)/;

// a picture that Chromium can not show, or a drawing, goes as a file
export const viewTypeOf = ({ type }) => {
  if (type === 'image/gif') {
    return 'Gif';
  }

  if (IMAGE.test(type)) {
    return 'Image';
  }

  if (type.startsWith('video/')) {
    return 'Video';
  }

  return type.startsWith('audio/') ? 'Audio' : 'File';
};

export const formatDuration = (seconds) => {
  const total = Math.max(0, Math.round(seconds));
  const minutes = String(Math.floor(total / 60) % 60).padStart(total >= 3600 ? 2 : 1, '0');
  const rest = String(total % 60).padStart(2, '0');

  return total >= 3600 ? `${Math.floor(total / 3600)}:${minutes}:${rest}` : `${minutes}:${rest}`;
};

// A message as Sharkord draws it: the same elements and classes as its
// messages-group.tsx, message.tsx, message-actions.tsx and what they show.

import { EmojiPicker } from '@/components/emoji-picker';
import { useRecentEmojis } from '@/components/emoji-picker/use-recent-emojis';
import { RelativeTime } from '@/components/relative-time';
import { TiptapInput } from '@/components/tiptap-input';
import { Button, cn, IconButton } from '@sharkord/ui';
import { format } from 'date-fns';
import { CornerUpLeft, Forward, Mail, Pencil, Reply, Smile, Trash } from 'lucide-react';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { byApp, requestConfirmation } from 'sharkord-app';
import { Avatar } from './app/avatar';
import { Files, getFileMenu, Media } from './attachments';
import { call, toFileUrl } from './core';
import { PersonPopover } from './dialogs';
import { attempt } from './errors';
import { host } from './host';
import { isEmojiOnly, toHtml, toPlain } from './markdown';
import { nameOf, SELF, State } from './messages';
import { useTexts } from './texts';
import { toMarkdown } from './to-markdown';

const QUICK_EMOJIS = 4;
const SNIPPET_LENGTH = 32;
const COPIED_MS = 1200;

const DELIVERY = {
  [State.OUT_PENDING]: 'deltaSending',
  [State.OUT_DELIVERED]: 'deltaSent',
  [State.OUT_READ]: 'deltaRead'
};

const Text = ({ message }) => {
  const { t } = useTexts();
  const { text, isEdited } = message;
  // made of the text by markdown.js, which lets no HTML through
  const html = useMemo(() => {
    const mark = `<span class="msg-edit ml-1 text-xs text-muted-foreground">${t('edited')}</span>`;

    return { __html: toHtml(text) + (isEdited ? mark : '') };
  }, [text, isEdited, t]);

  const onClick = async (event) => {
    const copy = event.target.closest('.code-copy');

    if (copy) {
      await navigator.clipboard.writeText(copy.previousSibling.textContent);
      copy.classList.add('is-done');
      setTimeout(() => copy.classList.remove('is-done'), COPIED_MS);

      return;
    }

    const spoiler = event.target.closest('.spoiler:not(.is-open)');

    if (spoiler) {
      event.preventDefault();
      spoiler.classList.add('is-open');
    }
  };

  return (
    <div
      className={cn(
        'selectable prose msg-content delta-text max-w-full wrap-break-word',
        isEmojiOnly(text) && 'emoji-only',
        isEdited && 'msg-edited'
      )}
      onClick={onClick}
      dangerouslySetInnerHTML={html}
    />
  );
};

const Reactions = ({ message, onReact }) => {
  if (!message.reactions?.reactions.length) {
    return null;
  }

  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {message.reactions.reactions.map(({ emoji, count, isFromSelf }) => (
        <Button
          key={emoji}
          size="sm"
          variant="outline"
          className={cn(
            'flex h-9 items-center gap-1',
            isFromSelf ? 'border-border' : 'border-none'
          )}
          onClick={() => onReact(isFromSelf ? null : emoji)}
        >
          <span className="text-lg">{emoji}</span>
          <span className="font-medium">{count}</span>
        </Button>
      ))}
    </div>
  );
};

const Actions = ({ message, chat, onReply, onEdit, onForward, onDelete, onReact }) => {
  const { t } = useTexts();
  const { recentEmojis } = useRecentEmojis();
  const isOwn = message.fromId === SELF;
  const isCall = message.viewType === 'Call';
  const reactTo = (emoji) => emoji.emoji && onReact(emoji.emoji);

  return (
    <div className="absolute right-0 -top-6 z-10 hidden items-center gap-1 space-x-1 rounded-lg border border-border bg-background p-2 shadow-lg transition-all group-hover:flex [&:has([data-state=open])]:flex">
      {chat.canSend && (
        <IconButton
          size="sm"
          variant="ghost"
          icon={Reply}
          title={t('replyToMessage')}
          onClick={onReply}
        />
      )}
      {isOwn && !isCall && chat.canSend && (
        <IconButton
          size="sm"
          variant="ghost"
          icon={Pencil}
          title={t('editMessage')}
          disabled={!message.text}
          onClick={onEdit}
        />
      )}
      <IconButton
        size="sm"
        variant="ghost"
        icon={Trash}
        title={t('deleteMessageTitle')}
        onClick={onDelete}
      />
      {!isCall && (
        <IconButton
          size="sm"
          variant="ghost"
          icon={Forward}
          title={t('deltaForward')}
          onClick={onForward}
        />
      )}
      {chat.canSend && !chat.isSelfTalk && (
        <div className="flex items-center gap-1 space-x-0.5 border-l pl-1">
          {recentEmojis
            .filter(({ emoji }) => emoji)
            .slice(0, QUICK_EMOJIS)
            .map((emoji) => (
              <button
                key={emoji.name}
                type="button"
                className="text-md flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-accent"
                title={`:${emoji.shortcodes[0]}:`}
                onClick={() => reactTo(emoji)}
              >
                <span>{emoji.emoji}</span>
              </button>
            ))}
          <EmojiPicker onEmojiSelect={reactTo}>
            <IconButton size="sm" variant="ghost" icon={Smile} title={t('addReaction')} />
          </EmojiPicker>
        </div>
      )}
    </div>
  );
};

const escapeLine = (line) =>
  line
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    // spaces at the start and several of them would be lost
    .replace(/^ | (?= )/g, '\u00a0');

// as it was written, with its marks. nothing of it gets lost on the way
const toPlainHtml = (text) =>
  text
    .split('\n')
    .map((line) => `<p>${escapeLine(line)}</p>`)
    .join('');

const Editor = ({ message, accountId, onClose }) => {
  const { t } = useTexts();
  const [html, setHtml] = useState(() => toPlainHtml(message.text));
  const [editor, setEditor] = useState(null);

  useEffect(() => {
    editor?.commands.focus('end');
  }, [editor]);

  const save = () =>
    attempt(async () => {
      const text = toMarkdown(html);

      if (text && text !== message.text) {
        await call('send_edit_request', accountId, message.id, text);
      }

      onClose();
    });

  return (
    <div className="flex flex-col gap-2">
      <TiptapInput
        value={html}
        onChange={setHtml}
        onSubmit={save}
        onCancel={onClose}
        editorRef={setEditor}
      />
      <span className="text-xs text-primary/60">{t('pressEnterToSave')}</span>
    </div>
  );
};

const Message = memo(
  ({
    message,
    chat,
    accountId,
    isTarget,
    isEditing,
    onReply,
    onEdit,
    onForward,
    onLoad,
    onOpenChat,
    onCall,
    onShowMail
  }) => {
    const { t } = useTexts();
    const isOwn = message.fromId === SELF;

    const react = useCallback(
      (emoji) => attempt(() => call('send_reaction', accountId, message.id, emoji ? [emoji] : [])),
      [accountId, message.id]
    );

    const remove = async () => {
      const canForAll =
        isOwn && chat.canSend && !chat.isSelfTalk && message.state >= State.OUT_DELIVERED;
      const isSure = await requestConfirmation({
        title: t('deleteMessageTitle'),
        message: t(canForAll ? 'deleteMessageConfirm' : 'deltaDeleteForMe'),
        confirmLabel: t('deleteLabel'),
        cancelLabel: t('cancel'),
        variant: 'danger'
      });

      if (isSure) {
        attempt(() =>
          call(canForAll ? 'delete_messages_for_all' : 'delete_messages', accountId, [message.id])
        );
      }
    };

    const hasText = !!message.text && !['Call', 'Vcard'].includes(message.viewType);
    const canEdit = isOwn && chat.canSend && hasText;
    const resend = () => attempt(() => call('resend_messages', accountId, [message.id]));

    const showMenu = (event) => {
      const url = event.target.closest('a[href]')?.href;

      host.showMenu(
        event,
        {
          'open-link': url && byApp,
          'copy-link': url && byApp,
          ...getFileMenu(message),
          resend: message.state === State.OUT_FAILED && resend,
          reply: chat.canSend && (() => onReply(message)),
          forward: message.viewType !== 'Call' && (() => onForward(message)),
          'copy-text': hasText && byApp,
          edit: canEdit && (() => onEdit(message.id)),
          erase: remove
        },
        { text: message.text, url }
      );
    };

    return (
      <div
        onContextMenu={isEditing ? undefined : showMenu}
        className={cn(
          'group relative ml-1 min-w-0 flex-1 rounded-md px-1 py-0.5 hover:bg-secondary/50',
          isTarget && 'bg-primary/10 ring-1 ring-primary/50'
        )}
      >
        {isEditing ? (
          <Editor message={message} accountId={accountId} onClose={() => onEdit(null)} />
        ) : (
          <div className="flex flex-col gap-1">
            {message.isForwarded && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Forward className="size-3" />
                {t('deltaForwarded')}
              </span>
            )}
            {hasText && <Text message={message} />}
            <Media
              message={message}
              accountId={accountId}
              onLoad={onLoad}
              onOpenChat={onOpenChat}
              onCall={onCall}
            />
            {message.hasHtml && (
              <Button
                variant="outline"
                size="sm"
                className="self-start"
                onClick={() => onShowMail(message)}
              >
                <Mail className="size-4" />
                {t('deltaShowMail')}
              </Button>
            )}
            <Reactions message={message} onReact={react} />
            <Files message={message} />
            {message.state === State.OUT_FAILED && (
              <span className="flex items-center gap-2 text-xs text-destructive">
                {message.error || t('deltaNotSent')}
                <button className="underline" onClick={resend}>
                  {t('retry')}
                </button>
              </span>
            )}
            <Actions
              message={message}
              chat={chat}
              onReply={() => onReply(message)}
              onEdit={() => onEdit(message.id)}
              onForward={() => onForward(message)}
              onDelete={remove}
              onReact={react}
            />
          </div>
        )}
      </div>
    );
  }
);

const shorten = (text) =>
  text.length > SNIPPET_LENGTH ? `${text.slice(0, SNIPPET_LENGTH)}…` : text;

const Quote = ({ quote, onJump }) => {
  const { t } = useTexts();
  const isKnown = quote.kind === 'WithMessage';
  const name = isKnown ? quote.overrideSenderName || quote.authorDisplayName : null;

  return (
    <div className="group flex items-center pt-0.5 pl-2">
      <div className="relative flex w-10 shrink-0 justify-end self-stretch overflow-visible">
        <span
          aria-hidden
          className="pointer-events-none absolute top-[10%] -right-3 -bottom-2 w-8 text-foreground/20 transition-colors group-focus-within:text-foreground/55 group-hover:text-foreground/30"
        >
          <svg
            className="block h-full w-full overflow-visible"
            viewBox="0 0 24 24"
            preserveAspectRatio="none"
            fill="none"
          >
            <path
              d="M23 1H9C4.582 1 1 4.582 1 9V23"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </div>
      <button
        type="button"
        className="-mt-2 ml-1 flex max-w-full min-w-0 items-center gap-1.5 rounded-sm px-1.5 py-0.5 text-xs text-muted-foreground transition-colors hover:bg-secondary/50 hover:text-foreground"
        onClick={() => isKnown && onJump(quote.messageId)}
      >
        {name ? (
          <Avatar
            person={{ name, avatarUrl: toFileUrl(quote.authorImage) }}
            className="size-4 text-[8px]"
            hasStatus={false}
          />
        ) : (
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <CornerUpLeft className="h-3 w-3" />
          </span>
        )}
        {name && <span className="max-w-40 truncate font-medium">{name}</span>}
        <span className="truncate opacity-90">
          {shorten(toPlain(quote.text ?? '')) || t('replyAttachmentFallback')}
        </span>
      </button>
    </div>
  );
};

export const MessagesGroup = memo(
  ({ messages, targetId, editingId, isOnline, onJump, onShowPerson, ...rest }) => {
    const { t } = useTexts();
    const [first] = messages;
    const { sender } = first;
    const isOwn = first.fromId === SELF;
    const date = new Date(first.timestamp * 1000);

    return (
      <div className="messages-group">
        {first.quote && <Quote quote={first.quote} onJump={onJump} />}
        <div className="flex max-w-dvw min-w-0 gap-1 pt-2 pr-2 pl-2">
          <PersonPopover
            accountId={rest.accountId}
            contact={{ ...sender, wasSeenRecently: isOnline ?? sender.wasSeenRecently }}
            onOpenChat={rest.onOpenChat}
            onShowMore={onShowPerson}
          >
            <button
              type="button"
              className="size-fit shrink-0"
              onContextMenu={(event) => {
                const { currentTarget } = event;

                host.showMenu(
                  event,
                  { open: () => currentTarget.click(), 'copy-name': byApp },
                  { text: nameOf(first) }
                );
              }}
            >
              <Avatar
                person={{
                  name: nameOf(first),
                  avatarUrl: toFileUrl(sender.profileImage),
                  isOnline: isOwn || (isOnline ?? sender.wasSeenRecently)
                }}
                className="size-10"
              />
            </button>
          </PersonPopover>
          <div className="flex w-full min-w-0 flex-col">
            <div className="flex flex-wrap items-baseline gap-x-2 pl-1 select-none">
              <span className={cn(isOwn && 'font-bold')}>{nameOf(first)}</span>
              <RelativeTime date={date}>
                {(relativeTime) => (
                  <span
                    className="text-xs whitespace-nowrap text-primary/60"
                    title={[
                      format(date, 'PPpp'),
                      isOwn && DELIVERY[messages.at(-1).state] && t(DELIVERY[messages.at(-1).state])
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  >
                    {relativeTime}
                  </span>
                )}
              </RelativeTime>
            </div>
            <div className="flex min-w-0 flex-col">
              {messages.map((message) => (
                <div
                  key={message.id}
                  id={`delta-${message.id}`}
                  className="rounded-md transition-colors duration-1000"
                >
                  <Message
                    message={message}
                    isTarget={message.id === targetId}
                    isEditing={message.id === editingId}
                    {...rest}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }
);

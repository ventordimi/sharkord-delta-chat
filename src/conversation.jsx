import { HeaderBar } from '@/components/content-header/header-bar';
import { MessageCompose } from '@/components/message-compose';
import { Button, cn, IconButton, Skeleton } from '@sharkord/ui';
import { ArrowDown, Info, MessageCircleMore, Phone, Users, Video } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore
} from 'react';
import { useTexts } from './texts';
import { openChat, requestConfirmation } from 'sharkord-app';
import { CanSend, ChatActions, DropZone } from './sharkord';
import { placeCall } from './call';
import { CallStage, useCall } from './call-view';
import {
  accounts,
  call,
  conversations,
  onEvent,
  tell,
  toAccountId,
  toServerId,
  withFile
} from './core';
import { attempt } from './errors';
import { ForwardDialog, MailDialog, ProfileDialog } from './dialogs';
import { MessagesGroup } from './message';
import { nameOf, SELF, State, toGroups, viewTypeOf } from './messages';
import { toMarkdown } from './to-markdown';
import { VoiceMessage } from './voice-message';

const PAGE = 60;
const AT_BOTTOM_PX = 40;
const NEAR_TOP_PX = 400;
const RELOAD_DELAY_MS = 60;
const HIGHLIGHT_MS = 2000;

// what is being written, by chat, for as long as the app runs
const drafts = new Map();

const isSame = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// the core calls the user "me", and tells of an answer only who it is to
const complete = (message, all, accountId) => {
  const own = accounts.get().find(({ id }) => id === accountId);
  const quoted = message.quote?.messageId ? all[message.quote.messageId] : null;
  const isQuotedOwn = quoted?.fromId === SELF;

  return {
    ...message,
    sender:
      message.fromId === SELF && own
        ? { ...message.sender, displayName: own.name }
        : message.sender,
    quote: message.quote && {
      ...message.quote,
      authorDisplayName: isQuotedOwn && own ? own.name : message.quote.authorDisplayName,
      authorImage: quoted?.sender?.profileImage ?? null
    }
  };
};

// the last messages of a chat, and more of them on demand
const useMessages = (accountId, chatId) => {
  const [state, setState] = useState({ items: [], messages: new Map(), isLoading: true });
  const [chat, setChat] = useState(null);
  const count = useRef(PAGE);
  const all = useRef([]);
  const timer = useRef(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    latest.current += 1;

    const turn = latest.current;
    const [found, items] = await Promise.all([
      call('get_full_chat_by_id', accountId, chatId),
      call('get_message_list_items', accountId, chatId, false, false)
    ]);
    const shown = items.slice(-count.current);
    const ids = shown.filter(({ kind }) => kind === 'message').map(({ msg_id: id }) => id);
    const loaded = await call('get_messages', accountId, ids);

    if (turn !== latest.current) {
      return;
    }

    all.current = items;
    setChat((known) => (isSame(known, found) ? known : found));
    setState((known) => ({
      items: shown,
      hasMore: shown.length < items.length,
      isLoading: false,
      // the same object for what did not change, it is not drawn again then
      messages: new Map(
        Object.values(loaded)
          .filter(({ kind }) => kind === 'message')
          .map((message) => complete(message, loaded, accountId))
          .map((message) => {
            const before = known.messages.get(message.id);

            return [message.id, isSame(before, message) ? before : message];
          })
      )
    }));
  }, [accountId, chatId]);

  const loadSoon = useCallback(() => {
    timer.current ??= setTimeout(() => {
      timer.current = null;
      load().catch((error) => console.error('delta: no messages', error));
    }, RELOAD_DELAY_MS);
  }, [load]);

  useEffect(() => {
    attempt(load);

    const stop = onEvent((event, id) => {
      const eventChat = event.chatId ?? event.chat_id;

      // no chat, or 0, is for any of them
      if (
        id === accountId &&
        (eventChat === chatId || eventChat === 0) &&
        event.kind !== 'IncomingCall'
      ) {
        loadSoon();
      } else if (id === accountId && event.kind === 'ContactsChanged') {
        loadSoon();
      }
    });

    return () => {
      stop();
      latest.current += 1;
      clearTimeout(timer.current);
      timer.current = null;
    };
  }, [accountId, chatId, load, loadSoon]);

  const loadMore = useCallback(async () => {
    count.current += PAGE;
    await load();
  }, [load]);

  // far enough back for one of them, false when it is not in the chat
  const loadUntil = useCallback(
    async (messageId) => {
      const index = all.current.findIndex(({ msg_id: id }) => id === messageId);

      if (index === -1) {
        return false;
      }

      const wanted = all.current.length - index + 10;

      if (wanted > count.current) {
        count.current = wanted;
        await load();
      }

      return true;
    },
    [load]
  );

  return { ...state, chat, loadMore, loadUntil, reload: load };
};

const useIsLooking = () => {
  const [isLooking, check] = useReducer(
    () => document.visibilityState === 'visible' && document.hasFocus(),
    null,
    () => document.hasFocus()
  );

  useEffect(() => {
    const events = ['focus', 'blur', 'visibilitychange'];

    events.forEach((name) => window.addEventListener(name, check));

    return () => events.forEach((name) => window.removeEventListener(name, check));
  }, []);

  return isLooking;
};

// text-top-bar.tsx of Sharkord
const Header = ({ chat, onInfo, onCall }) => {
  const { t } = useTexts();
  const isGroup = chat.chatType !== 'Single';
  const Icon = isGroup ? Users : MessageCircleMore;

  return (
    <HeaderBar
      actions={
        <>
          {onCall && (
            <>
              <IconButton
                size="sm"
                variant="ghost"
                icon={Phone}
                title={t('deltaCall')}
                onClick={() => onCall(false)}
              />
              <IconButton
                size="sm"
                variant="ghost"
                icon={Video}
                title={t('deltaVideoCall')}
                onClick={() => onCall(true)}
              />
            </>
          )}
          <IconButton
            size="sm"
            variant="ghost"
            icon={Info}
            title={t('deltaInfo')}
            onClick={onInfo}
          />
        </>
      }
    >
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 truncate font-bold">{chat.name}</span>
      {isGroup && (
        <span className="shrink-0 truncate text-xs text-muted-foreground">
          {t('deltaMembers', { count: chat.contactIds.length })}
        </span>
      )}
    </HeaderBar>
  );
};

const WIDTHS = ['w-3/4', 'w-1/2', 'w-5/6', 'w-1/3', 'w-4/5', 'w-2/5', 'w-full', 'w-3/5'];

// text-skeleton.tsx of Sharkord
const Loading = () => (
  <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-hidden p-4">
    {WIDTHS.map((width) => (
      <div key={width} className="flex gap-3">
        <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
        <div className="flex flex-1 flex-col gap-2">
          <div className="flex items-center gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3 w-16" />
          </div>
          <Skeleton className={cn('h-4', width)} />
        </div>
      </div>
    ))}
  </div>
);

const Request = ({ accountId, chat, onBlocked }) => {
  const { t } = useTexts();

  return (
    <div className="flex shrink-0 flex-col items-center gap-3 border-t p-4">
      <p className="text-sm text-muted-foreground">{t('deltaRequest', { name: chat.name })}</p>
      <div className="flex gap-2">
        <Button onClick={() => attempt(() => call('accept_chat', accountId, chat.id))}>
          {t('deltaAcceptRequest')}
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            attempt(async () => {
              await call('block_chat', accountId, chat.id);
              onBlocked();
            })
          }
        >
          {t('deltaBlock')}
        </Button>
      </div>
    </div>
  );
};

const INVITE = /^(https:\/\/i\.delta\.chat\/|openpgp4fpr:)/i;

const Conversation = ({ serverId, userId: chatId }) => {
  const accountId = toAccountId(serverId);
  const { t } = useTexts();
  const { items, messages, chat, hasMore, isLoading, loadMore, loadUntil, reload } = useMessages(
    accountId,
    chatId
  );
  const currentCall = useCall();
  // the list knows it sooner than the messages
  const isOnline = useSyncExternalStore(
    conversations.subscribe,
    () =>
      conversations.get()[serverId]?.conversations.find(({ userId }) => userId === chatId)?.isOnline
  );
  const isShown = !isLoading && !!chat;
  const draftKey = `${accountId}:${chatId}`;
  const [draft, setDraft] = useState(() => drafts.get(draftKey) ?? '');
  const [reply, setReply] = useState(null);
  const [targetId, setTargetId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [isAway, setIsAway] = useState(false);
  const [progress, setProgress] = useState(null);
  const compose = useRef(null);
  const area = useRef(null);
  const list = useRef(null);
  const sticks = useRef(true);
  const heightBefore = useRef(null);
  const isLooking = useIsLooking();
  const groups = useMemo(() => toGroups(items, messages), [items, messages]);
  const conversation = useMemo(() => ({ channelId: chatId }), [chatId]);

  const scrollToBottom = useCallback(() => {
    if (list.current) {
      list.current.scrollTop = list.current.scrollHeight;
    }
  }, []);
  const isAtBottom = useCallback(() => sticks.current, []);
  const keepAtBottom = useCallback(() => sticks.current && scrollToBottom(), [scrollToBottom]);

  useLayoutEffect(() => {
    if (heightBefore.current !== null) {
      // older ones came in above, what was looked at stays
      list.current.scrollTop += list.current.scrollHeight - heightBefore.current;
      heightBefore.current = null;
    } else {
      keepAtBottom();
    }
  }, [groups, keepAtBottom]);

  useEffect(() => {
    const onKeyDown = ({ key, defaultPrevented }) =>
      key === 'Escape' && !defaultPrevented && setReply(null);

    window.addEventListener('keydown', onKeyDown);

    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // a call above or a longer text below leaves less room
  useEffect(() => {
    if (!isShown) {
      return undefined;
    }

    const observer = new ResizeObserver(keepAtBottom);

    observer.observe(list.current);

    return () => observer.disconnect();
  }, [isShown, keepAtBottom]);

  const onScroll = () => {
    const { scrollTop, scrollHeight, clientHeight } = list.current;

    sticks.current = scrollHeight - scrollTop - clientHeight < AT_BOTTOM_PX;
    setIsAway(!sticks.current);

    if (scrollTop < NEAR_TOP_PX && hasMore && heightBefore.current === null) {
      heightBefore.current = scrollHeight;
      loadMore().catch((error) => {
        heightBefore.current = null;
        console.error('delta: no older messages', error);
      });
    }
  };

  // seen is what is on the screen while the user is there
  useEffect(() => {
    if (!isLooking || isAway || !chat || chat.isContactRequest) {
      return;
    }

    const fresh = [...messages.values()]
      .filter(({ state }) => state === State.IN_FRESH || state === State.IN_NOTICED)
      .map(({ id }) => id);

    if (chat.freshMessageCounter > 0) {
      tell('marknoticed_chat', accountId, chatId);
    }

    if (fresh.length > 0) {
      tell('markseen_msgs', accountId, fresh);
    }
  }, [isLooking, isAway, messages, chat, accountId, chatId]);

  const changeDraft = useCallback(
    (html) => {
      setDraft(html);
      drafts.set(draftKey, html);
    },
    [draftKey]
  );

  const send = async (html, files) => {
    const text = toMarkdown(html).trim();
    const quotedMessageId = reply?.id ?? null;
    const base = {
      text: null,
      html: null,
      viewtype: null,
      file: null,
      filename: null,
      location: null,
      overrideSenderName: null,
      quotedMessageId: null,
      quotedText: null
    };

    const isSent = await attempt(async () => {
      if (files.length === 0) {
        await call('send_msg', accountId, chatId, { ...base, text, quotedMessageId });
      }

      // one file each, the first one has the text
      for (const [index, { file }] of files.entries()) {
        await withFile(
          file,
          (path) =>
            call('send_msg', accountId, chatId, {
              ...base,
              text: index === 0 ? text : null,
              quotedMessageId: index === 0 ? quotedMessageId : null,
              viewtype: viewTypeOf(file),
              file: path,
              filename: file.name
            }),
          (part) => setProgress({ name: file.name, part })
        );
      }

      return true;
    }, 'deltaNotSent');

    setProgress(null);

    if (!isSent) {
      return false;
    }

    sticks.current = true;
    changeDraft('');
    setReply(null);
    reload().catch(() => {});

    return true;
  };

  const sendVoice = (file) =>
    attempt(
      () =>
        withFile(file, (path) =>
          call('send_msg', accountId, chatId, {
            text: null,
            html: null,
            viewtype: 'Voice',
            file: path,
            filename: file.name,
            location: null,
            overrideSenderName: null,
            quotedMessageId: reply?.id ?? null,
            quotedText: null
          }).then(() => setReply(null))
        ),
      'deltaNotSent'
    );

  const jump = useCallback(
    (messageId) =>
      attempt(async () => {
        sticks.current = false;

        if (!(await loadUntil(messageId))) {
          return;
        }

        requestAnimationFrame(() => {
          document.getElementById(`delta-${messageId}`)?.scrollIntoView({ block: 'center' });
          setTargetId(messageId);
          setTimeout(() => setTargetId(null), HIGHLIGHT_MS);
        });
      }),
    [loadUntil]
  );

  const open = useCallback(
    (id) => openChat({ serverId: toServerId(accountId), userId: id }),
    [accountId]
  );
  const showPerson = useCallback((contact) => setDialog({ kind: 'person', contact }), []);
  const startReply = useCallback((message) => {
    setReply(message);
    compose.current?.focus();
  }, []);
  // the field gets the keys back when it is over
  const edit = useCallback((id) => {
    setEditingId(id);

    if (id === null) {
      compose.current?.focus();
    }
  }, []);
  const editLast = () => {
    const last = [...messages.values()].findLast(
      ({ fromId, text, viewType }) => fromId === SELF && text && viewType !== 'Call'
    );

    if (last && chat.canSend) {
      edit(last.id);
    }
  };
  const forward = useCallback((message) => setDialog({ kind: 'forward', message }), []);
  const showMail = useCallback((message) => setDialog({ kind: 'mail', message }), []);

  // an invitation in a message is for the app, not for the browser
  const onLink = async (event) => {
    const href = event.target.closest('a[href]')?.href;

    if (!href || !INVITE.test(href)) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const isWanted = await requestConfirmation({
      title: t('deltaInvitation'),
      message: t('deltaInvitationHint'),
      confirmLabel: t('deltaOpen'),
      cancelLabel: t('cancel')
    });

    if (isWanted) {
      attempt(async () => open(await call('secure_join', accountId, href)));
    }
  };

  const canCall =
    !!chat && chat.chatType === 'Single' && chat.canSend && !chat.isSelfTalk && !chat.isDeviceChat;
  const startCall = useCallback(
    (hasVideo) => placeCall(accountId, chatId, hasVideo),
    [accountId, chatId]
  );
  const isCallHere = currentCall?.accountId === accountId && currentCall?.chatId === chatId;

  if (!isShown) {
    return <Loading />;
  }

  return (
    <section ref={area} className="relative flex min-w-0 flex-1 flex-col bg-background">
      <Header
        chat={chat}
        onInfo={() => setDialog({ kind: 'chat' })}
        onCall={canCall && !currentCall ? startCall : null}
      />
      {isCallHere && <CallStage />}
      <div
        ref={list}
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto animate-in fade-in duration-500 px-2 pt-2 pb-7"
        onScroll={onScroll}
        onClickCapture={onLink}
      >
        <div className="space-y-4">
          {groups.map((group) => {
            if (group.kind === 'info') {
              return (
                <p
                  key={group.key}
                  className="mx-auto max-w-lg text-center text-xs text-muted-foreground"
                >
                  {group.message.text}
                </p>
              );
            }

            return (
              <MessagesGroup
                key={group.key}
                messages={group.messages}
                chat={chat}
                accountId={accountId}
                targetId={targetId ?? reply?.id}
                onJump={jump}
                editingId={editingId}
                isOnline={chat.chatType === 'Single' ? isOnline : undefined}
                onReply={startReply}
                onEdit={edit}
                onForward={forward}
                onShowMail={showMail}
                onShowPerson={showPerson}
                onOpenChat={open}
                onCall={canCall && !currentCall ? startCall : null}
                onLoad={keepAtBottom}
              />
            );
          })}
        </div>
      </div>
      {isAway && (
        <button
          type="button"
          className="mx-2 mb-1 flex cursor-pointer items-center justify-center gap-2 rounded-md bg-muted px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted/80"
          onClick={() => {
            sticks.current = true;
            scrollToBottom();
          }}
        >
          <ArrowDown className="size-3.5" />
          {t('viewingOlderMessages')}
        </button>
      )}
      {progress && (
        <div className="flex items-center gap-3 border-t px-4 py-2 text-xs text-muted-foreground">
          <span className="truncate">{progress.name}</span>
          <span className="h-1 flex-1 overflow-hidden rounded bg-muted">
            <span
              className="block h-full bg-primary transition-all"
              style={{ width: `${progress.part * 100}%` }}
            />
          </span>
        </div>
      )}
      {chat.isContactRequest ? (
        <Request accountId={accountId} chat={chat} onBlocked={() => openChat({})} />
      ) : (
        chat.canSend && (
          <DropZone.Provider value={area}>
            <CanSend.Provider value={!progress}>
              <ChatActions.Provider
                value={<VoiceMessage isDisabled={!!progress} onSend={sendVoice} />}
              >
                <MessageCompose
                  ref={compose}
                  conversation={conversation}
                  message={draft}
                  onMessageChange={changeDraft}
                  onSend={send}
                  onTyping={() => {}}
                  onArrowUp={editLast}
                  typingUsers={[]}
                  replyTarget={reply ? { userId: null, pluginId: nameOf(reply) } : undefined}
                  onCancelReply={() => setReply(null)}
                  onResize={keepAtBottom}
                  scrollToBottom={scrollToBottom}
                  isAtBottom={isAtBottom}
                />
              </ChatActions.Provider>
            </CanSend.Provider>
          </DropZone.Provider>
        )
      )}
      {!chat.canSend && !chat.isContactRequest && (
        <p className={cn('border-t p-4 text-center text-sm text-muted-foreground')}>
          {t('deltaCanNotSend')}
        </p>
      )}
      {dialog?.kind === 'forward' && (
        <ForwardDialog
          accountId={accountId}
          message={dialog.message}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === 'mail' && (
        <MailDialog
          accountId={accountId}
          message={dialog.message}
          onClose={() => setDialog(null)}
        />
      )}
      {(dialog?.kind === 'chat' || dialog?.kind === 'person') && (
        <ProfileDialog
          accountId={accountId}
          chat={dialog.kind === 'chat' ? chat : null}
          contact={dialog.contact}
          onOpenChat={open}
          onClose={() => setDialog(null)}
        />
      )}
    </section>
  );
};

export default Conversation;

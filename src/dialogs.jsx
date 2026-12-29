import {
  Button,
  cn,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  IconButton,
  Input,
  Label,
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
  Spinner
} from '@sharkord/ui';
import { Copy, LogOut, MessageCircle, MessageSquare, UserCog, UserPlus, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTexts } from './texts';
import { toast } from 'sonner';
import { Avatar } from './app/avatar';
import { requestConfirmation } from 'sharkord-app';
import { call, conversations, toFileUrl, toServerId } from './core';
import { attempt } from './errors';
import { SELF } from './messages';

const LIST = 'max-h-72 space-y-0.5 overflow-y-auto';
const ROW =
  'flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent';

export const Frame = ({ title, className, onClose, children }) => (
  <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
    <DialogContent
      close={onClose}
      className={cn('max-w-md', className)}
      aria-describedby={undefined}
    >
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
      </DialogHeader>
      {children}
    </DialogContent>
  </Dialog>
);

export const CopyText = ({ text }) => {
  const { t } = useTexts();

  const copy = () =>
    attempt(async () => {
      await navigator.clipboard.writeText(text);
      toast.success(t('deltaCopied'));
    });

  return (
    <div className="flex items-center gap-2">
      <Input readOnly value={text} onFocus={({ target }) => target.select()} />
      <Button variant="outline" size="icon" title={t('copy')} onClick={copy}>
        <Copy className="size-4" />
      </Button>
    </div>
  );
};

export const Code = ({ accountId, text, className }) => {
  const [svg, setSvg] = useState(null);

  useEffect(() => {
    let isOver = false;

    call('create_qr_svg', accountId, text).then(
      (found) => !isOver && setSvg(found),
      (error) => console.warn('delta: no code', error)
    );

    return () => {
      isOver = true;
    };
  }, [accountId, text]);

  return svg ? (
    <img
      src={`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`}
      alt=""
      className={cn('mx-auto size-64 rounded-lg', className)}
    />
  ) : (
    <Spinner className="mx-auto" />
  );
};

export const ForwardDialog = ({ accountId, message, onClose }) => {
  const { t } = useTexts();
  const [search, setSearch] = useState('');
  const chats = (conversations.get()[toServerId(accountId)]?.conversations ?? []).filter(
    ({ name, isRequest, isDevice }) =>
      !isRequest && !isDevice && name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const forward = (chat) =>
    attempt(async () => {
      await call('forward_messages', accountId, [message.id], chat.userId);
      toast.success(t('deltaForwardedTo', { name: chat.name }));
      onClose();
    });

  return (
    <Frame title={t('deltaForward')} onClose={onClose}>
      <Input
        autoFocus
        placeholder={t('searchPeople')}
        value={search}
        onChange={({ target }) => setSearch(target.value)}
      />
      <div className={LIST}>
        {chats.map((chat) => (
          <button key={chat.userId} className={ROW} onClick={() => forward(chat)}>
            <Avatar person={chat} className="size-8" />
            <span className="truncate">{chat.name}</span>
          </button>
        ))}
      </div>
    </Frame>
  );
};

// a whole mail with its looks. it may load nothing, that would tell its sender
const MAIL_RULES =
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'"><base target="_blank">';

export const MailDialog = ({ accountId, message, onClose }) => {
  const { t } = useTexts();
  const [html, setHtml] = useState(null);

  useEffect(() => {
    attempt(async () => setHtml((await call('get_message_html', accountId, message.id)) ?? ''));
  }, [accountId, message.id]);

  return (
    <Frame title={message.subject || t('deltaShowMail')} className="max-w-4xl" onClose={onClose}>
      {html === null ? (
        <Spinner className="mx-auto" />
      ) : (
        <iframe
          title={message.subject}
          sandbox="allow-popups"
          srcDoc={MAIL_RULES + html}
          className="h-[65vh] w-full rounded-md border bg-white"
        />
      )}
    </Frame>
  );
};

const PeoplePicker = ({ accountId, except, onPick }) => {
  const { t } = useTexts();
  const [contacts, setContacts] = useState([]);
  const [search, setSearch] = useState('');

  useEffect(() => {
    call('get_contacts', accountId, 0, null).then(setContacts, console.error);
  }, [accountId]);

  const shown = contacts.filter(
    ({ id, displayName, address }) =>
      !except.includes(id) &&
      `${displayName} ${address}`.toLowerCase().includes(search.trim().toLowerCase())
  );

  return (
    <>
      <Input
        placeholder={t('searchPeople')}
        value={search}
        onChange={({ target }) => setSearch(target.value)}
      />
      <div className={LIST}>
        {shown.map((contact) => (
          <button key={contact.id} className={ROW} onClick={() => onPick(contact)}>
            <Avatar
              person={{
                name: contact.displayName,
                avatarUrl: toFileUrl(contact.profileImage)
              }}
              className="size-8"
            />
            <span className="truncate">{contact.displayName}</span>
          </button>
        ))}
        {shown.length === 0 && (
          <p className="py-4 text-center text-sm text-muted-foreground">{t('nobodyFound')}</p>
        )}
      </div>
    </>
  );
};

export const NewGroupDialog = ({ accountId, onOpenChat, onClose }) => {
  const { t } = useTexts();
  const [name, setName] = useState('');
  const [members, setMembers] = useState([]);

  const create = () =>
    attempt(async () => {
      const id = await call('create_group_chat', accountId, name.trim(), false);

      for (const member of members) {
        await call('add_contact_to_chat', accountId, id, member.id);
      }

      onClose();
      onOpenChat(id);
    });

  return (
    <Frame title={t('deltaNewGroup')} onClose={onClose}>
      <Input
        autoFocus
        placeholder={t('deltaGroupName')}
        value={name}
        onChange={({ target }) => setName(target.value)}
      />
      {members.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {members.map((member) => (
            <button
              key={member.id}
              className="flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-xs"
              onClick={() => setMembers(members.filter(({ id }) => id !== member.id))}
            >
              {member.displayName}
              <X className="size-3" />
            </button>
          ))}
        </div>
      )}
      <PeoplePicker
        accountId={accountId}
        except={members.map(({ id }) => id)}
        onPick={(contact) => setMembers([...members, contact])}
      />
      <Button disabled={!name.trim()} onClick={create}>
        {t('deltaCreateGroup')}
      </Button>
    </Frame>
  );
};

const Group = ({ accountId, chat, onOpenChat, onClose }) => {
  const { t } = useTexts();
  const [members, setMembers] = useState([]);
  const [name, setName] = useState(chat.name);
  const [isAdding, setIsAdding] = useState(false);
  const [invite, setInvite] = useState(null);
  const canEdit = chat.selfInGroup && chat.canSend && chat.chatType === 'Group';
  const ids = chat.contactIds.join();

  useEffect(() => {
    call('get_contacts_by_ids', accountId, chat.contactIds).then(
      (found) => setMembers(Object.values(found)),
      console.error
    );
  }, [accountId, ids]);

  const rename = () =>
    name.trim() &&
    name !== chat.name &&
    attempt(() => call('set_chat_name', accountId, chat.id, name.trim()));

  const leave = async () => {
    const isSure = await requestConfirmation({
      title: t('deltaLeave'),
      message: t('deltaLeaveSure', { name: chat.name }),
      confirmLabel: t('deltaLeave'),
      cancelLabel: t('cancel'),
      variant: 'danger'
    });

    if (isSure) {
      attempt(() => call('leave_group', accountId, chat.id));
      onClose();
    }
  };

  if (isAdding) {
    return (
      <PeoplePicker
        accountId={accountId}
        except={chat.contactIds}
        onPick={(contact) =>
          attempt(async () => {
            await call('add_contact_to_chat', accountId, chat.id, contact.id);
            setIsAdding(false);
          })
        }
      />
    );
  }

  return (
    <>
      {canEdit && (
        <Input
          value={name}
          aria-label={t('deltaGroupName')}
          onChange={({ target }) => setName(target.value)}
          onBlur={rename}
          onKeyDown={({ key }) => key === 'Enter' && rename()}
        />
      )}
      <div className={LIST}>
        {members.map((member) => (
          <div key={member.id} className={cn(ROW, 'group')}>
            <button
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
              disabled={member.id === SELF}
              onClick={() =>
                attempt(async () => {
                  onOpenChat(await call('create_chat_by_contact_id', accountId, member.id));
                  onClose();
                })
              }
            >
              <Avatar
                person={{
                  name: member.displayName,
                  avatarUrl: toFileUrl(member.profileImage)
                }}
                className="size-8"
              />
              <span className="truncate">{member.displayName}</span>
            </button>
            {canEdit && member.id !== SELF && (
              <Button
                variant="ghost"
                size="icon"
                className="hidden size-7 group-hover:flex"
                title={t('deltaRemoveMember')}
                onClick={() =>
                  attempt(() => call('remove_contact_from_chat', accountId, chat.id, member.id))
                }
              >
                <X className="size-4" />
              </Button>
            )}
          </div>
        ))}
      </div>
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setIsAdding(true)}>
            <UserPlus className="size-4" />
            {t('deltaAddMember')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              attempt(async () =>
                setInvite(await call('get_chat_securejoin_qr_code', accountId, chat.id))
              )
            }
          >
            {t('deltaInviteLink')}
          </Button>
          <Button variant="outline" size="sm" className="text-destructive" onClick={leave}>
            <LogOut className="size-4" />
            {t('deltaLeave')}
          </Button>
        </div>
      )}
      {invite && <CopyText text={invite} />}
    </>
  );
};

const Person = ({ accountId, contact, onOpenChat, onClose }) => {
  const { t } = useTexts();
  const [encryption, setEncryption] = useState('');
  const [name, setName] = useState(contact.name || contact.displayName);

  useEffect(() => {
    if (contact.id !== SELF) {
      call('get_contact_encryption_info', accountId, contact.id).then(setEncryption, () => {});
    }
  }, [accountId, contact.id]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-center">
        <Avatar
          person={{ name: contact.displayName, avatarUrl: toFileUrl(contact.profileImage) }}
          className="size-24 [&_[data-slot=avatar-fallback]]:text-3xl"
          hasStatus={false}
        />
      </div>
      <span className="selectable text-center text-sm text-muted-foreground">
        {contact.address}
      </span>
      {contact.status && (
        <p className="selectable text-center text-sm whitespace-pre-wrap">{contact.status}</p>
      )}
      {contact.id !== SELF && (
        <>
          <Label htmlFor="delta-contact-name">{t('deltaContactName')}</Label>
          <div>
            <Input
              id="delta-contact-name"
              value={name}
              onChange={({ target }) => setName(target.value)}
              onBlur={() =>
                name !== (contact.name || contact.displayName) &&
                attempt(() => call('change_contact_name', accountId, contact.id, name.trim()))
              }
            />
          </div>
          {onOpenChat && (
            <Button
              onClick={() =>
                attempt(async () => {
                  onOpenChat(await call('create_chat_by_contact_id', accountId, contact.id));
                  onClose();
                })
              }
            >
              <MessageCircle className="size-4" />
              {t('deltaWriteTo')}
            </Button>
          )}
          {encryption && (
            <pre className="selectable max-h-40 overflow-y-auto rounded-md bg-muted p-3 text-xs whitespace-pre-wrap">
              {encryption}
            </pre>
          )}
        </>
      )}
    </div>
  );
};

// of a chat, or of someone in it
export const ProfileDialog = ({ accountId, chat, contact, onOpenChat, onClose }) => {
  const { t } = useTexts();
  const [person, setPerson] = useState(contact ?? null);
  const isSingle = chat?.chatType === 'Single';

  useEffect(() => {
    if (isSingle && chat.contactIds.length > 0) {
      call('get_contact', accountId, chat.contactIds[0]).then(setPerson, console.error);
    }
  }, [accountId, chat, isSingle]);

  return (
    <Frame title={chat?.name ?? person?.displayName ?? ''} onClose={onClose}>
      {chat && !isSingle && (
        <Group accountId={accountId} chat={chat} onOpenChat={onOpenChat} onClose={onClose} />
      )}
      {person && (
        <Person
          accountId={accountId}
          contact={person}
          onOpenChat={isSingle ? null : onOpenChat}
          onClose={onClose}
        />
      )}
      {!person && isSingle && <p className="text-sm text-muted-foreground">{t('deltaNoInfo')}</p>}
    </Frame>
  );
};

// what a click on a picture shows, as user-popover of Sharkord
export const PersonPopover = ({ accountId, contact, onOpenChat, onShowMore, children }) => {
  const { t } = useTexts();
  const isOwn = contact.id === SELF;
  const isOnline = isOwn || contact.wasSeenRecently;

  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent className="w-80 p-0" align="start" side="right">
        <div className="relative">
          <div className="h-24 w-full rounded-t-md" style={{ background: contact.color }} />
          <div className="absolute top-16 left-4">
            <Avatar
              person={{ name: contact.displayName, avatarUrl: toFileUrl(contact.profileImage) }}
              className="size-16 border-4 border-card"
              hasStatus={false}
            />
          </div>
        </div>
        <div className="px-4 pt-12 pb-4">
          <div className="mb-3">
            <span className="mb-1 truncate text-lg font-semibold text-foreground">
              {contact.displayName}
            </span>
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  'size-3 rounded-full border-2 border-card',
                  isOnline ? 'bg-green-500' : 'bg-gray-500'
                )}
              />
              <span className="text-xs text-muted-foreground">
                {isOnline ? 'Online' : 'Offline'}
              </span>
            </div>
          </div>
          {contact.status && (
            <p className="selectable mt-3 text-sm leading-relaxed whitespace-pre-wrap text-foreground">
              {contact.status}
            </p>
          )}
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-3">
            <p className="selectable truncate text-xs text-muted-foreground">{contact.address}</p>
            {!isOwn && (
              <div className="flex items-center gap-2">
                <PopoverClose asChild>
                  <IconButton
                    icon={MessageSquare}
                    variant="ghost"
                    size="sm"
                    title={t('deltaWriteTo')}
                    onClick={() =>
                      attempt(async () =>
                        onOpenChat(await call('create_chat_by_contact_id', accountId, contact.id))
                      )
                    }
                  />
                </PopoverClose>
                <PopoverClose asChild>
                  <IconButton
                    icon={UserCog}
                    variant="ghost"
                    size="sm"
                    title={t('deltaInfo')}
                    onClick={() => onShowMore(contact)}
                  />
                </PopoverClose>
              </div>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
};

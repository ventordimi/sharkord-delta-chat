import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@sharkord/ui';
import { Link2, Users } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { useTexts } from './texts';
import { accounts, call } from './core';
import { NewGroupDialog } from './dialogs';
import { attempt } from './errors';
import { openChat } from 'sharkord-app';

const INVITE = /^(https:\/\/i\.delta\.chat\/|openpgp4fpr:)/i;

// for what the search of people can not find: an invitation, a group
export const NewDelta = ({ search, onDone }) => {
  const { t } = useTexts();
  const [chosen, setChosen] = useState(null);
  const [isGroup, setIsGroup] = useState(false);
  const all = useSyncExternalStore(accounts.subscribe, accounts.get);
  const account = all.find(({ id }) => id === chosen) ?? all[0];

  if (!account) {
    return null;
  }

  const open = (chatId) => {
    openChat({ serverId: account.serverId, userId: chatId });
    onDone();
  };

  return (
    <div className="flex flex-col gap-1 px-2">
      {all.length > 1 && (
        <Select value={String(account.id)} onValueChange={(id) => setChosen(Number(id))}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {all.map(({ id, name }) => (
              <SelectItem key={id} value={String(id)}>
                Delta Chat · {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {INVITE.test(search) ? (
        <Button
          variant="outline"
          size="sm"
          className="justify-start"
          onClick={() => attempt(async () => open(await call('secure_join', account.id, search)))}
        >
          <Link2 className="size-4" />
          {t('deltaOpenInvitation')}
        </Button>
      ) : (
        <p className="px-2 text-xs text-muted-foreground">{t('deltaSearchHint')}</p>
      )}
      <Button variant="ghost" size="sm" className="justify-start" onClick={() => setIsGroup(true)}>
        <Users className="size-4" />
        {t('deltaNewGroup')}
      </Button>
      {isGroup && (
        <NewGroupDialog
          accountId={account.id}
          onOpenChat={open}
          onClose={() => setIsGroup(false)}
        />
      )}
    </div>
  );
};

// Delta Chat as a plugin of the app. Its core is a program next to this, all
// the screens are here.

import { MessagesSquare } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { current, hangUp, startCalls } from './call';
import { CallDevices, CallOnRail, CallPanel } from './call-view';
import { chooseForChat, getActions } from './chat-menu';
import { accounts, addSaved, conversations, findPeople, isDelta, resolvePerson, start } from './core';
import { setHost } from './host';
import icon from './delta.svg?inline';
import { createDerived } from './derived';
import { NewDelta } from './new-chat';
import { startNotifications } from './notifications';
import { Delta } from './settings';
import { en, ru } from './strings';
import { text } from './texts';
import './style.css';

// large, and not needed before a chat is open
const Conversation = lazy(() => import('./conversation'));

export const activate = (host) => {
  setHost(host);
  host.addTexts({ en, ru });
  host.onEnd(hangUp);
  startCalls();
  startNotifications();
  start().catch((error) => console.error('delta: does not start', error));

  return {
    settings: { label: () => text('tabDelta'), icon: MessagesSquare, Content: Delta },
    messages: {
      owns: isDelta,
      accounts: createDerived(accounts, (list) =>
        list.map(({ serverId, name }) => ({
          id: serverId,
          name: list.length > 1 ? `Delta Chat · ${name}` : 'Delta Chat',
          iconUrl: icon
        }))
      ),
      conversations,
      findPeople,
      resolvePerson,
      addSaved,
      getActions,
      onAction: chooseForChat,
      Conversation: (props) => (
        <Suspense>
          <Conversation {...props} />
        </Suspense>
      ),
      NewConversation: NewDelta
    },
    calls: { current, Rail: CallOnRail, Panel: CallPanel },
    Background: CallDevices
  };
};

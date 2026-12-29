import {
  Button,
  cn,
  Group,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  SettingsSection,
  Spinner,
  Switch
} from '@sharkord/ui';
import {
  Archive,
  AtSign,
  Camera,
  ChevronRight,
  MonitorSmartphone,
  Plus,
  Server,
  Sparkles,
  Trash2
} from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTexts } from './texts';
import { toast } from 'sonner';
import {
  accounts,
  call,
  getHidesMail,
  onEvent,
  reloadAccounts,
  setHidesMail,
  start,
  tell,
  toServerId,
  withFile
} from './core';
import { Code, CopyText } from './dialogs';
import { attempt, reasonOf } from './errors';
import { host } from './host';
import { Avatar } from './app/avatar';
import { requestConfirmation } from 'sharkord-app';

const RELAYS = 'https://chatmail.at/relays';
const DONE = 1000;

// `nine.testrun.org`, with or without https, or a whole code
const toRelayCode = (text) => {
  const address = text.trim();

  if (/^dc(account|login):/i.test(address)) {
    return address;
  }

  return `dcaccount:${address.replace(/^https?:\/\//i, '').replace(/\/.*$/, '')}`;
};

const NO_LOGIN = {
  addr: '',
  password: '',
  imapServer: '',
  imapPort: '',
  imapSecurity: 'automatic',
  imapUser: '',
  smtpServer: '',
  smtpPort: '',
  smtpSecurity: 'automatic',
  smtpUser: '',
  smtpPassword: '',
  certificateChecks: 'automatic'
};

const toLogin = (fields) => ({
  ...Object.fromEntries(
    Object.entries(fields).map(([name, value]) => [
      name,
      name === 'password' ? value : value.trim() || null
    ])
  ),
  imapPort: Number(fields.imapPort) || null,
  smtpPort: Number(fields.smtpPort) || null,
  imapFolder: null
});

const Field = ({ label, className, ...props }) => (
  <div className={cn('flex min-w-0 flex-1 flex-col gap-2', className)}>
    <Label htmlFor={props.id}>{label}</Label>
    <Input autoComplete="off" spellCheck={false} {...props} />
  </div>
);

const Choice = ({ label, value, options, onChange }) => (
  <div className="flex flex-col gap-2">
    <Label>{label}</Label>
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(([id, name]) => (
          <SelectItem key={id} value={id}>
            {name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </div>
);

const LoginFields = ({ login, onChange }) => {
  const { t } = useTexts();
  const [showsMore, setShowsMore] = useState(false);
  const field = (name) => ({
    id: `delta-${name}`,
    value: login[name],
    onChange: ({ target }) => onChange({ ...login, [name]: target.value })
  });
  const security = [
    ['automatic', t('deltaAutomatic')],
    ['ssl', 'SSL/TLS'],
    ['starttls', 'STARTTLS'],
    ['plain', t('deltaNoSecurity')]
  ];

  return (
    <>
      <Field
        label={t('deltaEmail')}
        type="email"
        placeholder="name@example.org"
        {...field('addr')}
      />
      <Field
        label={t('deltaPassword')}
        type="password"
        {...field('password')}
        autoComplete="new-password"
      />
      <button
        type="button"
        aria-expanded={showsMore}
        className="flex items-center gap-1 self-start text-sm text-muted-foreground hover:text-foreground"
        onClick={() => setShowsMore(!showsMore)}
      >
        <ChevronRight className={cn('size-4 transition-transform', showsMore && 'rotate-90')} />
        {t('more')}
      </button>
      {showsMore &&
        ['imap', 'smtp'].map((kind) => (
          <div key={kind} className="flex flex-col gap-3 rounded-md border p-3">
            <span className="text-sm font-medium">{t(`delta_${kind}`)}</span>
            <div className="flex gap-3">
              <Field label={t('deltaServer')} {...field(`${kind}Server`)} />
              <Field label={t('deltaPort')} className="max-w-24" {...field(`${kind}Port`)} />
            </div>
            <div className="flex gap-3">
              <Field label={t('deltaUser')} {...field(`${kind}User`)} />
              <Choice
                label={t('deltaSecurity')}
                value={login[`${kind}Security`]}
                options={security}
                onChange={(value) => onChange({ ...login, [`${kind}Security`]: value })}
              />
            </div>
            {kind === 'smtp' && (
              <Field
                label={t('deltaSmtpPassword')}
                type="password"
                {...field('smtpPassword')}
                autoComplete="new-password"
              />
            )}
          </div>
        ))}
      {showsMore && (
        <Choice
          label={t('deltaCertificates')}
          value={login.certificateChecks}
          options={[
            ['automatic', t('deltaAutomatic')],
            ['strict', t('deltaStrict')],
            ['acceptInvalidCertificates', t('deltaAnyCertificate')]
          ]}
          onChange={(certificateChecks) => onChange({ ...login, certificateChecks })}
        />
      )}
    </>
  );
};

const useProgress = (accountId) => {
  const [progress, setProgress] = useState(null);

  useEffect(() => {
    setProgress(null);

    return onEvent((event, id) => {
      if (id === accountId && ['ConfigureProgress', 'ImexProgress'].includes(event.kind)) {
        setProgress(event.progress);
      }
    });
  }, [accountId]);

  return progress;
};

const Progress = ({ accountId, onCancel }) => {
  const { t } = useTexts();
  const progress = useProgress(accountId);

  return (
    <div className="flex items-center gap-3">
      <Spinner size="xs" />
      <span className="h-1.5 flex-1 overflow-hidden rounded bg-muted">
        <span
          className="block h-full bg-primary transition-all"
          style={{ width: `${((progress ?? 0) / DONE) * 100}%` }}
        />
      </span>
      <Button variant="outline" size="sm" onClick={onCancel}>
        {t('cancel')}
      </Button>
    </div>
  );
};

const PicturePicker = ({ person, onPick }) => {
  const { t } = useTexts();
  const input = useRef(null);

  return (
    <button
      type="button"
      className="group relative shrink-0"
      title={t('deltaPicture')}
      onClick={() => input.current.click()}
    >
      <Avatar hasStatus={false} person={person} className="size-16 text-xl" />
      <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/60 opacity-0 transition-opacity group-hover:opacity-100">
        <Camera className="size-5" />
      </span>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onClick={(event) => event.stopPropagation()}
        onChange={({ target }) => {
          if (target.files[0]) {
            onPick(target.files[0]);
          }

          target.value = '';
        }}
      />
    </button>
  );
};

const WAYS = [
  { id: 'new', icon: Sparkles },
  { id: 'relay', icon: Server },
  { id: 'mail', icon: AtSign },
  { id: 'backup', icon: Archive },
  { id: 'device', icon: MonitorSmartphone }
];
const WITH_NAME = ['new', 'relay', 'mail'];

const setProxy = async (accountId, proxy) => {
  await call('batch_set_config', accountId, {
    proxy_url: proxy.trim() || null,
    proxy_enabled: proxy.trim() ? '1' : '0'
  });
};

// like the first screen of Delta Chat: a new profile, or one there is already
const Create = ({ onDone, onCancel }) => {
  const { t } = useTexts();
  const [way, setWay] = useState('new');
  const [name, setName] = useState('');
  const [picture, setPicture] = useState(null);
  const [relay, setRelay] = useState('');
  const [login, setLogin] = useState(NO_LOGIN);
  const [code, setCode] = useState('');
  const [backup, setBackup] = useState(null);
  const [passphrase, setPassphrase] = useState('');
  const [proxy, setProxyText] = useState('');
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);
  const pictureUrl = useRef(null);

  useEffect(() => () => URL.revokeObjectURL(pictureUrl.current), []);

  const isReady = {
    new: !!name.trim(),
    relay: !!name.trim() && !!relay.trim(),
    mail: !!name.trim() && !!login.addr.trim() && !!login.password,
    backup: !!backup,
    device: !!code.trim()
  }[way];

  const configure = async (id) => {
    if (WITH_NAME.includes(way)) {
      await call('set_config', id, 'displayname', name.trim());

      if (picture) {
        await withFile(picture, (path) => call('set_config', id, 'selfavatar', path));
      }
    }

    if (proxy.trim()) {
      await setProxy(id, proxy);
    }

    switch (way) {
      case 'new':
        return call('init_transports', id, null);
      case 'relay':
        return call('add_transport_from_qr', id, toRelayCode(relay));
      case 'mail':
        return call('add_or_update_transport', id, toLogin(login));
      case 'backup':
        return withFile(backup, (path) => call('import_backup', id, path, passphrase || null));
      default:
        return call('get_backup', id, code.trim());
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    setError(null);

    let id;

    try {
      setBusy({ id: null });
      await start();
      id = await call('add_account');
      setBusy({ id });
      await configure(id);
      await call('select_account', id);
      await call('start_io', id);
      await reloadAccounts();
      toast.success(t('deltaReady'));
      onDone();
    } catch (reason) {
      setError(reasonOf(reason) || t('deltaFailed'));

      if (id) {
        tell('remove_account', id);
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <SettingsSection title={t('deltaCreateTitle')} description={t('deltaCreateDesc')}>
      <div className="grid gap-2 sm:grid-cols-2">
        {WAYS.map(({ id, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={way === id}
            disabled={!!busy}
            className={cn(
              'flex items-start gap-3 rounded-md border p-3 text-left hover:bg-accent',
              way === id && 'border-primary bg-accent'
            )}
            onClick={() => {
              setWay(id);
              setError(null);
            }}
          >
            <Icon className="mt-0.5 size-5 shrink-0" />
            <span className="min-w-0">
              <span className="block text-sm font-medium">{t(`deltaWay_${id}`)}</span>
              <span className="block text-xs text-muted-foreground">
                {t(`deltaWay_${id}_hint`)}
              </span>
            </span>
          </button>
        ))}
      </div>
      <form className="flex flex-col gap-4" onSubmit={submit}>
        {WITH_NAME.includes(way) && (
          <div className="flex items-center gap-4">
            <PicturePicker
              person={{ name: name || '?', avatarUrl: pictureUrl.current }}
              onPick={(file) => {
                URL.revokeObjectURL(pictureUrl.current);
                pictureUrl.current = URL.createObjectURL(file);
                setPicture(file);
              }}
            />
            <Field
              id="delta-name"
              label={t('deltaName')}
              value={name}
              onChange={({ target }) => setName(target.value)}
            />
          </div>
        )}
        {way === 'relay' && (
          <div className="flex flex-col gap-2">
            <Field
              id="delta-relay"
              label={t('deltaRelay')}
              placeholder="nine.testrun.org"
              value={relay}
              onChange={({ target }) => setRelay(target.value)}
            />
            <a
              href={RELAYS}
              target="_blank"
              rel="noreferrer"
              className="self-start text-xs text-muted-foreground underline"
            >
              {t('deltaRelayList')}
            </a>
          </div>
        )}
        {way === 'mail' && <LoginFields login={login} onChange={setLogin} />}
        {way === 'backup' && (
          <>
            <div className="flex flex-col gap-2">
              <Label htmlFor="delta-backup">{t('deltaBackupFile')}</Label>
              <input
                id="delta-backup"
                type="file"
                accept=".tar"
                className="text-sm file:mr-3 file:rounded-md file:border file:border-input file:bg-transparent file:px-3 file:py-1.5 file:text-foreground"
                onChange={({ target }) => setBackup(target.files[0] ?? null)}
              />
            </div>
            <Field
              id="delta-passphrase"
              type="password"
              autoComplete="new-password"
              label={t('deltaPassphrase')}
              value={passphrase}
              onChange={({ target }) => setPassphrase(target.value)}
            />
          </>
        )}
        {way === 'device' && (
          <Field
            id="delta-code"
            label={t('deltaDeviceCode')}
            placeholder="DCBACKUP…"
            value={code}
            onChange={({ target }) => setCode(target.value)}
          />
        )}
        <Field
          id="delta-proxy"
          label={t('deltaProxy')}
          placeholder="socks5://127.0.0.1:1080"
          value={proxy}
          onChange={({ target }) => setProxyText(target.value)}
        />
        {error && (
          <p role="alert" className="selectable text-sm whitespace-pre-wrap text-destructive">
            {error}
          </p>
        )}
        {busy ? (
          <Progress
            accountId={busy.id}
            onCancel={() => busy.id && tell('stop_ongoing_process', busy.id)}
          />
        ) : (
          <footer className="flex gap-2">
            <Button type="submit" disabled={!isReady}>
              {t(`deltaWay_${way}_submit`)}
            </Button>
            {onCancel && (
              <Button type="button" variant="outline" onClick={onCancel}>
                {t('cancel')}
              </Button>
            )}
          </footer>
        )}
      </form>
    </SettingsSection>
  );
};

const CONNECTIVITY = [
  [4000, 'deltaConnected', 'bg-green-500'],
  [3000, 'deltaUpdating', 'bg-green-500'],
  [2000, 'connecting', 'bg-yellow-500'],
  [0, 'deltaNotConnected', 'bg-red-500']
];

const Connectivity = ({ accountId }) => {
  const { t } = useTexts();
  const [level, setLevel] = useState(0);

  useEffect(() => {
    const load = () => call('get_connectivity', accountId).then(setLevel, () => {});

    load();

    return onEvent(
      (event, id) => id === accountId && event.kind === 'ConnectivityChanged' && load()
    );
  }, [accountId]);

  const [, label, color] = CONNECTIVITY.find(([from]) => level >= from);

  return (
    <span className="flex items-center gap-2 text-sm text-muted-foreground">
      <span className={cn('size-2 rounded-full', color)} />
      {t(label)}
    </span>
  );
};

const Relays = ({ accountId }) => {
  const { t } = useTexts();
  const [relays, setRelays] = useState([]);
  const [address, setAddress] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const load = () => call('list_transports', accountId).then(setRelays, () => {});

  useEffect(() => {
    load();

    return onEvent(
      (event, id) => id === accountId && event.kind === 'TransportsModified' && load()
    );
  }, [accountId]);

  const add = (event) => {
    event.preventDefault();
    setIsBusy(true);
    attempt(async () => {
      await call('add_transport_from_qr', accountId, toRelayCode(address));
      setAddress('');
      await load();
    }).finally(() => setIsBusy(false));
  };

  const remove = async ({ addr }) => {
    const isSure = await requestConfirmation({
      title: t('deltaRemoveRelay'),
      message: addr,
      confirmLabel: t('deltaDelete'),
      cancelLabel: t('cancel'),
      variant: 'danger'
    });

    if (isSure) {
      attempt(async () => {
        await call('delete_transport', accountId, addr);
        await load();
      });
    }
  };

  return (
    <Group label={t('deltaRelays')} description={t('deltaRelaysDesc')}>
      <div className="flex flex-col gap-1">
        {relays.map((relay) => (
          <div key={relay.addr} className="flex items-center gap-2 rounded-md border px-3 py-1.5">
            <span className="selectable min-w-0 flex-1 truncate text-sm">{relay.addr}</span>
            {relays.length > 1 && (
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                title={t('deltaRemoveRelay')}
                onClick={() => remove(relay)}
              >
                <Trash2 className="size-4" />
              </Button>
            )}
          </div>
        ))}
        <form className="flex gap-2" onSubmit={add}>
          <Input
            placeholder="nine.testrun.org"
            value={address}
            onChange={({ target }) => setAddress(target.value)}
          />
          <Button type="submit" variant="outline" disabled={!address.trim() || isBusy}>
            {isBusy ? <Spinner size="xs" /> : <Plus className="size-4" />}
            {t('add')}
          </Button>
        </form>
      </div>
    </Group>
  );
};

// the profile goes to another device over the network of the two
const SecondDevice = ({ accountId }) => {
  const { t } = useTexts();
  const [code, setCode] = useState(null);
  const [isOpen, setIsOpen] = useState(false);

  const begin = async () => {
    setIsOpen(true);

    const over = call('provide_backup', accountId).then(
      () => toast.success(t('deltaDeviceAdded')),
      () => {}
    );

    await attempt(async () => setCode(await call('get_backup_qr', accountId)));
    await over;
    setCode(null);
    setIsOpen(false);
    tell('start_io', accountId);
  };

  useEffect(() => () => tell('stop_ongoing_process', accountId), [accountId]);

  if (!isOpen) {
    return (
      <Button variant="outline" onClick={begin}>
        <MonitorSmartphone className="size-4" />
        {t('deltaAddDevice')}
      </Button>
    );
  }

  return (
    <div className="flex w-full flex-col gap-3 rounded-md border p-4">
      <p className="text-sm text-muted-foreground">{t('deltaDeviceHint')}</p>
      {code ? (
        <>
          <Code accountId={accountId} text={code} />
          <CopyText text={code} />
        </>
      ) : (
        <Spinner className="mx-auto" />
      )}
      <Button variant="outline" onClick={() => tell('stop_ongoing_process', accountId)}>
        {t('cancel')}
      </Button>
    </div>
  );
};

const HideMail = ({ accountId }) => {
  const { t } = useTexts();
  const [isHidden, setIsHidden] = useState(null);

  useEffect(() => {
    getHidesMail(accountId).then(setIsHidden, console.error);
  }, [accountId]);

  return (
    <Group label={t('deltaHideMail')} description={t('deltaHideMailDesc')}>
      <Switch
        checked={!!isHidden}
        disabled={isHidden === null}
        aria-label={t('deltaHideMail')}
        onCheckedChange={(isOn) => {
          setIsHidden(isOn);
          attempt(() => setHidesMail(accountId, isOn));
        }}
      />
    </Group>
  );
};

const Account = ({ account }) => {
  const { t } = useTexts();
  const { id } = account;
  const [settings, setSettings] = useState(null);
  const [invite, setInvite] = useState(null);
  const [showsInvite, setShowsInvite] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    call('batch_get_config', id, ['displayname', 'selfstatus', 'mdns_enabled', 'proxy_url']).then(
      (found) =>
        setSettings({
          displayname: found.displayname ?? '',
          selfstatus: found.selfstatus ?? '',
          mdns_enabled: found.mdns_enabled ?? '1',
          proxy_url: found.proxy_url ?? ''
        }),
      console.error
    );
    call('get_chat_securejoin_qr_code', id, null).then(setInvite, console.error);
  }, [id]);

  if (!settings) {
    return <Spinner />;
  }

  const change = (changes) => setSettings({ ...settings, ...changes });
  const save = (key, value) => attempt(() => call('set_config', id, key, value));
  const field = (key) => ({
    id: `delta-${id}-${key}`,
    value: settings[key],
    onChange: ({ target }) => change({ [key]: target.value }),
    onBlur: () => save(key, settings[key].trim() || null),
    onKeyDown: ({ key: pressed, target }) => pressed === 'Enter' && target.blur()
  });

  const exportBackup = () =>
    attempt(async () => {
      setIsExporting(true);

      const folder = await host.getExportFolder();
      const written = new Promise((resolve) => {
        const stop = onEvent((event, accountId) => {
          if (accountId === id && event.kind === 'ImexFileWritten') {
            stop();
            resolve(event.path);
          }
        });
      });

      await call('export_backup', id, folder, null);
      await call('start_io', id);
      host.tellSaved(await written);
      toast.success(t('deltaBackupDone'), { description: folder });
    }).finally(() => setIsExporting(false));

  const remove = async () => {
    const isSure = await requestConfirmation({
      title: t('deltaRemoveAccount'),
      message: t('deltaRemoveAccountSure', { name: account.name }),
      confirmLabel: t('deltaDelete'),
      cancelLabel: t('cancel'),
      variant: 'danger'
    });

    if (!isSure) {
      return;
    }

    await attempt(async () => {
      await call('remove_account', id);
      await reloadAccounts();
      host.forgetAccount(toServerId(id));
    });
  };

  return (
    <SettingsSection
      title={account.name}
      description={account.address}
      action={<Connectivity accountId={id} />}
    >
      <div className="flex items-center gap-4">
        <PicturePicker
          person={account}
          onPick={(file) =>
            attempt(() => withFile(file, (path) => call('set_config', id, 'selfavatar', path)))
          }
        />
        <Field label={t('deltaName')} {...field('displayname')} />
      </div>
      <Field label={t('deltaStatus')} {...field('selfstatus')} />
      <Group label={t('deltaInvite')} description={t('deltaInviteDesc')}>
        {invite ? (
          <div className="flex flex-col gap-3">
            <CopyText text={invite} />
            {showsInvite ? (
              <Code accountId={id} text={invite} className="mx-0" />
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="self-start"
                onClick={() => setShowsInvite(true)}
              >
                {t('deltaShowCode')}
              </Button>
            )}
          </div>
        ) : (
          <Spinner size="xs" />
        )}
      </Group>
      <Relays accountId={id} />
      <Group label={t('deltaReceipts')} description={t('deltaReceiptsDesc')}>
        <Switch
          checked={settings.mdns_enabled !== '0'}
          onCheckedChange={(isOn) => {
            change({ mdns_enabled: isOn ? '1' : '0' });
            save('mdns_enabled', isOn ? '1' : '0');
          }}
        />
      </Group>
      <HideMail accountId={id} />
      <Field
        label={t('deltaProxy')}
        placeholder="socks5://127.0.0.1:1080"
        {...field('proxy_url')}
        onBlur={() =>
          attempt(async () => {
            await setProxy(id, settings.proxy_url);
            await call('stop_io', id);
            await call('start_io', id);
          })
        }
      />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={isExporting} onClick={exportBackup}>
          {isExporting ? <Spinner size="xs" /> : <Archive className="size-4" />}
          {t('deltaExport')}
        </Button>
        <SecondDevice accountId={id} />
        <Button variant="outline" className="text-destructive" onClick={remove}>
          <Trash2 className="size-4" />
          {t('deltaRemoveAccount')}
        </Button>
      </div>
    </SettingsSection>
  );
};

export const Delta = () => {
  const { t } = useTexts();
  const known = useSyncExternalStore(accounts.subscribe, accounts.get);
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    start().catch((reason) => setError(reasonOf(reason)));
  }, []);

  return (
    <div className="space-y-6">
      {error && <p className="text-sm text-destructive">{error}</p>}
      {known.map((account) => (
        <Account key={account.id} account={account} />
      ))}
      {known.length === 0 || isAdding ? (
        <Create
          onDone={() => setIsAdding(false)}
          onCancel={known.length > 0 ? () => setIsAdding(false) : null}
        />
      ) : (
        <Button variant="outline" onClick={() => setIsAdding(true)}>
          <Plus className="size-4" />
          {t('deltaAddAccount')}
        </Button>
      )}
    </div>
  );
};

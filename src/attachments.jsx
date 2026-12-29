import { Button, cn, IconButton } from '@sharkord/ui';
import { filesize } from 'filesize';
import {
  AppWindow,
  Download,
  File,
  FileImage,
  FileMusic,
  FileText,
  FileVideo,
  Phone,
  PhoneMissed,
  UserRound,
  Video,
  X
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTexts } from './texts';
import { call, toFileUrl } from './core';
import { attempt } from './errors';
import { host } from './host';
import { formatDuration, SELF } from './messages';

const BOX =
  'flex max-w-sm items-center gap-3 rounded-lg border border-border bg-background p-2 text-left select-none transition-all duration-200';

export const saveFile = ({ file, fileName }) =>
  attempt(() => host.saveFile(file, fileName || file.split(/[\\/]/).pop()));

const copyPicture = async ({ file }) => {
  const picture = await createImageBitmap(await (await fetch(toFileUrl(file))).blob());
  const canvas = new OffscreenCanvas(picture.width, picture.height);

  canvas.getContext('2d').drawImage(picture, 0, 0);

  const bytes = new Uint8Array(
    await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer()
  );

  await host.copyPicture(bytes.toBase64?.() ?? encode(bytes));
};

const encode = (bytes) => {
  let text = '';

  for (let start = 0; start < bytes.length; start += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
  }

  return btoa(text);
};

// what can be done with the file of a message, for its menu
export const getFileMenu = (message) =>
  message.file && !['Call', 'Vcard'].includes(message.viewType)
    ? {
        download: () => saveFile(message),
        'copy-picture':
          ['Image', 'Gif', 'Sticker'].includes(message.viewType) &&
          (() => attempt(() => copyPicture(message)))
      }
    : {};

// as in fullscreen-image of Sharkord: zoomed with the wheel, moved with the mouse
const Full = ({ message, onClose }) => {
  const { t } = useTexts();
  const picture = useRef(null);
  const view = useRef({ scale: 0.8, x: 0, y: 0 });
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    let last = null;
    const show = () => {
      const { scale, x, y } = view.current;

      picture.current.style.transform = `scale(${scale}) translate(${x}px, ${y}px)`;
      picture.current.style.cursor = last ? 'grabbing' : 'grab';
    };
    const onWheel = (event) => {
      event.preventDefault();
      view.current.scale = Math.min(Math.max(view.current.scale - event.deltaY * 0.001, 0.5), 3);
      show();
    };
    const onDown = (event) => {
      if (event.button === 0) {
        last = event;
        show();
      }
    };
    const onMove = (event) => {
      if (last) {
        view.current.x += event.clientX - last.clientX;
        view.current.y += event.clientY - last.clientY;
        last = event;
        show();
      }
    };
    const onUp = () => {
      last = null;
      show();
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    const element = picture.current;

    show();
    requestAnimationFrame(() => setIsVisible(true));
    document.addEventListener('wheel', onWheel, { passive: false });
    element.addEventListener('pointerdown', onDown);
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      document.removeEventListener('wheel', onWheel);
      element.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [onClose]);

  return createPortal(
    <div
      className={cn(
        'fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm transition-opacity duration-300',
        isVisible ? 'opacity-100' : 'opacity-0'
      )}
      onClick={onClose}
    >
      <img
        ref={picture}
        src={toFileUrl(message.file)}
        alt={message.fileName ?? ''}
        draggable={false}
        className="max-h-full max-w-full touch-none object-contain p-4"
        onContextMenu={(event) => host.showMenu(event, getFileMenu(message))}
        onClick={(event) => event.stopPropagation()}
      />
      <div className="absolute top-2 right-2 z-50 flex gap-2">
        <IconButton
          icon={Download}
          variant="ghost"
          title={t('download')}
          onClick={(event) => {
            event.stopPropagation();
            saveFile(message);
          }}
        />
        <IconButton icon={X} variant="ghost" onClick={onClose} />
      </div>
    </div>,
    document.body
  );
};

// layout.tsx of Sharkord with its link below, which saves the file here
const Shown = ({ message, children }) => {
  const { t } = useTexts();

  return (
    <div className="flex flex-col gap-1 p-2">
      {children}
      <div className="flex items-center gap-1">
        <button
          type="button"
          className="text-xs text-primary/60 hover:underline"
          onClick={() => saveFile(message)}
        >
          {t('download')}
        </button>
        <Download size="0.8rem" />
      </div>
    </div>
  );
};

const Picture = ({ message, onLoad }) => {
  const [isFull, setIsFull] = useState(false);
  const { dimensionsWidth: width, dimensionsHeight: height, viewType, file } = message;

  return (
    <Shown message={message}>
      <img
        src={toFileUrl(file)}
        alt={message.fileName ?? ''}
        draggable={false}
        // the place is kept while it loads
        style={width && height ? { aspectRatio: `${width} / ${height}` } : undefined}
        className={cn(
          'w-fit max-w-full cursor-pointer object-contain object-left',
          viewType === 'Sticker' ? 'max-h-40' : 'max-h-75'
        )}
        onLoad={onLoad}
        onClick={() => setIsFull(true)}
      />
      {isFull && <Full message={message} onClose={() => setIsFull(false)} />}
    </Shown>
  );
};

const ICONS = {
  Image: FileImage,
  Gif: FileImage,
  Sticker: FileImage,
  Video: FileVideo,
  Audio: FileMusic,
  Voice: FileMusic,
  Webxdc: AppWindow
};
const DOCUMENT = /\.(txt|md|pdf|docx?|xlsx?|pptx?|odt|ods|odp|csv|rtf)$/i;

// file-card.tsx of Sharkord
export const Files = ({ message }) => {
  const { t } = useTexts();
  const { viewType, file, fileName, fileBytes } = message;

  if (!file || ['Call', 'Vcard', 'Voice'].includes(viewType)) {
    return null;
  }

  const Icon = ICONS[viewType] ?? (DOCUMENT.test(fileName) ? FileText : File);

  return (
    <div className="flex flex-wrap gap-1">
      <button
        type="button"
        title={t('download')}
        className="flex max-w-sm items-center gap-3 rounded-lg border border-border bg-background p-2 text-left transition-all duration-200 select-none hover:border-primary/50 hover:bg-accent hover:shadow-md"
        onClick={() => saveFile(message)}
      >
        <div className="flex shrink-0 items-center justify-center rounded-md bg-muted p-2 transition-colors duration-200">
          <Icon className="h-5 w-5 text-muted-foreground" />
        </div>
        <div className="flex flex-1 flex-col overflow-hidden">
          <span className="truncate text-sm font-medium text-foreground transition-colors duration-200">
            {fileName}
          </span>
          <span className="text-xs text-muted-foreground">
            {viewType === 'Webxdc' ? t('deltaMiniApp') : filesize(fileBytes)}
          </span>
        </div>
      </button>
    </div>
  );
};

const ContactBox = ({ message, accountId, onOpenChat }) => {
  const { t } = useTexts();
  const contact = message.vcardContact;

  const open = () =>
    attempt(async () => {
      const [id] = await call('import_vcard', accountId, message.file);

      onOpenChat(await call('create_chat_by_contact_id', accountId, id));
    });

  return (
    <button className={cn(BOX, 'self-start hover:bg-accent')} onClick={open}>
      <span className="flex size-9 items-center justify-center overflow-hidden rounded-full bg-muted">
        {contact?.profileImage ? (
          <img
            src={`data:image/*;base64,${contact.profileImage}`}
            alt=""
            className="size-full object-cover"
          />
        ) : (
          <UserRound className="size-5" />
        )}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-medium">
          {contact?.displayName ?? message.fileName}
        </span>
        <span className="text-xs text-muted-foreground">{t('deltaWriteTo')}</span>
      </span>
    </button>
  );
};

const CallBox = ({ message, accountId, onCall }) => {
  const { t } = useTexts();
  const [info, setInfo] = useState(null);

  useEffect(() => {
    let isOver = false;

    call('call_info', accountId, message.id).then(
      (found) => !isOver && setInfo(found),
      () => {}
    );

    return () => {
      isOver = true;
    };
    // the text of the message changes with the state of the call
  }, [accountId, message]);

  const isMissed = ['Missed', 'Declined', 'Canceled'].includes(info?.state.kind);
  const CallIcon = info?.hasVideo ? Video : Phone;
  const Icon = isMissed ? PhoneMissed : CallIcon;
  const title = info?.hasVideo ? 'deltaVideoCall' : 'deltaCall';

  return (
    <div className={cn(BOX, 'self-start')}>
      <span className={cn('flex shrink-0 rounded-md bg-muted p-2', isMissed && 'text-destructive')}>
        <Icon className="size-5" />
      </span>
      <span className="flex min-w-0 flex-col pr-2">
        <span className="text-sm font-medium">
          {t(title)} · {t(message.fromId === SELF ? 'deltaOutgoing' : 'deltaIncoming')}
        </span>
        <span className="text-xs text-muted-foreground">
          {info?.state.kind === 'Completed'
            ? formatDuration(info.state.duration)
            : info && t(`deltaCall${info.state.kind}`)}
        </span>
      </span>
      {onCall && !['Alerting', 'Active'].includes(info?.state.kind) && (
        <Button
          variant="ghost"
          size="icon"
          title={t('deltaCallBack')}
          onClick={() => onCall(!!info?.hasVideo)}
        >
          <CallIcon className="size-4" />
        </Button>
      )}
    </div>
  );
};

// what is seen of it in the message, the card of the file comes below
export const Media = ({ message, accountId, onLoad, onOpenChat, onCall }) => {
  const { t } = useTexts();
  const { viewType, downloadState } = message;

  if (viewType === 'Call') {
    return <CallBox message={message} accountId={accountId} onCall={onCall} />;
  }

  if (downloadState !== 'Done' && downloadState !== 'Undecipherable') {
    return (
      <Button
        variant="outline"
        size="sm"
        className="self-start"
        disabled={downloadState === 'InProgress'}
        onClick={() => attempt(() => call('download_full_message', accountId, message.id))}
      >
        <Download className="size-4" />
        {t(downloadState === 'InProgress' ? 'deltaDownloading' : 'download')}
        {message.fileBytes > 0 && ` · ${filesize(message.fileBytes)}`}
      </Button>
    );
  }

  if (!message.file) {
    return null;
  }

  const url = toFileUrl(message.file);

  switch (viewType) {
    case 'Image':
    case 'Gif':
    case 'Sticker':
      return <Picture message={message} onLoad={onLoad} />;
    case 'Video':
      return (
        <Shown message={message}>
          <div className="aspect-video max-h-75 w-150 max-w-full">
            <video
              src={url}
              controls
              controlsList="nodownload"
              preload="metadata"
              className="h-full w-full [color-scheme:dark]"
            />
          </div>
        </Shown>
      );
    case 'Audio':
    case 'Voice':
      return (
        <Shown message={message}>
          <div className="w-150 max-w-full">
            <audio
              src={url}
              controls
              controlsList="nodownload"
              preload="metadata"
              className="h-13.5 w-full [color-scheme:dark]"
            />
          </div>
        </Shown>
      );
    case 'Vcard':
      return <ContactBox message={message} accountId={accountId} onOpenChat={onOpenChat} />;
    default:
      return null;
  }
};

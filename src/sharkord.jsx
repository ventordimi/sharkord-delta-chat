// What the client's text field expects around it. There is no server behind
// it in the app, everyone may write and there is nobody to mention.

import { enUS, ru } from 'date-fns/locale';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { isPreviewable } from './app/shared';

const NOBODY = [];
const allow = () => true;
const nothing = () => {};

// the buttons next to those of the text field, for the chat around it
export const ChatActions = createContext(null);
// whether anything can be sent there
export const CanSend = createContext(true);
// where files can be dropped, the ref of an element
export const DropZone = createContext(null);

export const PluginSlotRenderer = ({ slotId }) => {
  const actions = useContext(ChatActions);

  return slotId === 'chat-actions' ? actions : null;
};

export const PluginComposerContext = createContext(null);
export const UsersTypingIndicator = () => null;
export const useMessageAuthorName = ({ pluginId }) => pluginId;
export const useChannelById = () => undefined;
export const useCan = () => allow;
export const useChannelCan = () => allow;
export const useIsDirectMessageUnavailable = () => !useContext(CanSend);
export const useFlatPluginCommands = () => undefined;
const NO_SETTINGS = {};
export const usePublicServerSettings = () => NO_SETTINGS;
export const useConvertAsciiEmoji = () => true;
export const useCustomEmojis = () => NOBODY;
export const useReferenceableChannels = () => NOBODY;
export const useRoles = () => NOBODY;
export const useFilteredUsers = () => NOBODY;
export const getFileUrl = () => '';
export const CommandArgControl = () => null;
export const getInitialCommandValues = () => ({});
export const isCommandArgMissing = () => false;
export const ChannelChip = () => null;
export const MentionChip = () => null;
export const RoleMentionChip = () => null;
export const UserAvatar = () => null;

// the pictures of what is about to be sent
export const FullScreenImage = (props) => <img {...props} />;

export const SUPPORTED_LANGUAGES = [
  { code: 'ru', dateLocale: ru },
  { code: 'en', dateLocale: enUS }
];

export const VideoPlayer = ({ url, className }) => (
  <video src={url} className={className} muted preload="metadata" />
);

const toItem = (file, id) => {
  const dot = file.name.lastIndexOf('.');

  return {
    id,
    name: file.name,
    size: file.size,
    extension: dot > 0 ? file.name.slice(dot) : '',
    previewUrl: isPreviewable(file) ? URL.createObjectURL(file) : undefined,
    file
  };
};

let lastId = 0;

// files wait here until the message is sent, that is when they go to the app
export const useUploadFiles = (_, containerRef, disabled) => {
  const [items, setItems] = useState([]);
  const latest = useRef(items);
  const input = useRef(null);
  const dropZone = useContext(DropZone);

  latest.current = items;

  const add = useCallback(
    (files) => {
      if (!disabled && files.length > 0) {
        setItems((known) => [...known, ...files.map((file) => toItem(file, `file-${++lastId}`))]);
      }
    },
    [disabled]
  );

  const remove = useCallback((isRemoved) => {
    for (const { previewUrl } of latest.current.filter(isRemoved)) {
      URL.revokeObjectURL(previewUrl);
    }

    setItems((known) => known.filter((item) => !isRemoved(item)));
  }, []);

  const removeFile = useCallback((id) => remove((item) => item.id === id), [remove]);
  const clearFiles = useCallback(() => remove(() => true), [remove]);

  useEffect(
    () => () => latest.current.forEach(({ previewUrl }) => URL.revokeObjectURL(previewUrl)),
    []
  );

  useEffect(() => {
    const container = containerRef.current;
    const zone = dropZone?.current ?? container;
    const onPaste = (event) => {
      const files = [...(event.clipboardData?.files ?? [])];

      if (files.length > 0) {
        event.preventDefault();
        event.stopPropagation();
        add(files);
      }
    };
    const onDragOver = (event) => event.preventDefault();
    const onDrop = (event) => {
      const files = [...(event.dataTransfer?.files ?? [])];

      if (files.length > 0) {
        event.preventDefault();
        event.stopPropagation();
        add(files);
      }
    };

    container?.addEventListener('paste', onPaste, true);
    zone?.addEventListener('dragover', onDragOver);
    zone?.addEventListener('drop', onDrop, true);

    return () => {
      container?.removeEventListener('paste', onPaste, true);
      zone?.removeEventListener('dragover', onDragOver);
      zone?.removeEventListener('drop', onDrop, true);
    };
  }, [containerRef, dropZone, add]);

  const fileInputProps = {
    ref: input,
    type: 'file',
    multiple: true,
    className: 'hidden',
    onChange: ({ target }) => add([...target.files])
  };

  return {
    files: items,
    displayItems: useMemo(() => items, [items]),
    addAttachment: nothing,
    clearAttachments: clearFiles,
    removeFile,
    clearFiles,
    uploading: false,
    uploadingSize: 0,
    uploadSpeed: 0,
    openFileDialog: () => {
      input.current.value = '';
      input.current.click();
    },
    fileInputProps
  };
};

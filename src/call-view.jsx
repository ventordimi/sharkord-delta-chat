// The calls look like a voice channel of Sharkord, its voice-user-card.tsx,
// controls-bar.tsx and voice-control.tsx.

import { Button, cn, IconButton, Tooltip } from '@sharkord/ui';
import {
  HeadphoneOff,
  Headphones,
  Loader2,
  Maximize,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Phone,
  PhoneOff,
  ScreenShareOff,
  Video,
  VideoOff,
  Wifi
} from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { openChat, setScreen, useDevices } from 'sharkord-app';
import { Avatar } from './app/avatar';
import {
  acceptCall,
  current,
  hangUp,
  setCallDevices,
  toggleCamera,
  toggleDeafened,
  toggleMuted,
  toggleShare
} from './call';
import { accounts } from './core';
import { formatDuration } from './messages';
import { useTexts } from './texts';

export const useCall = () => useSyncExternalStore(current.subscribe, current.get);

// the calls live outside of React and take the devices from here
export const CallDevices = () => {
  const { devices } = useDevices();

  useEffect(() => setCallDevices(devices), [devices]);

  return null;
};

const RED = 'bg-red-500/20 text-red-500 hover:bg-red-500/30 hover:text-red-500';
const GREEN = 'bg-green-500/20 text-green-500 hover:bg-green-500/30 hover:text-green-500';
const BLUE = 'bg-blue-500/20 text-blue-500 hover:bg-blue-500/30 hover:text-blue-500';

const Toggle = ({ isOn, icon: Icon, label, className, onClick }) => (
  <Tooltip content={label}>
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      aria-pressed={isOn}
      className={cn(
        'size-8 rounded transition-all duration-200',
        isOn ? className : 'hover:bg-muted/60'
      )}
      onClick={onClick}
    >
      <Icon className="size-4" />
    </Button>
  </Tooltip>
);

const HANG_UP = 'bg-[#ec4245] text-white hover:bg-[#da373c]';
const ACCEPT = 'bg-green-600 text-white hover:bg-green-700';

const Round = ({ icon: Icon, label, className, onClick }) => (
  <Tooltip content={label}>
    <Button
      aria-label={label}
      className={cn(
        'pointer-events-auto inline-flex h-auto min-h-11 min-w-11 items-center justify-center self-stretch rounded border border-border px-3 text-white shadow-xl transition-all',
        className
      )}
      onClick={onClick}
    >
      <Icon className="size-4" fill="currentColor" />
    </Button>
  </Tooltip>
);

const useAccept = () => {
  const { t } = useTexts();

  return [
    { icon: Phone, label: t('deltaAccept'), onClick: () => acceptCall(false) },
    { icon: Video, label: t('deltaAcceptVideo'), onClick: () => acceptCall(true) }
  ];
};

const useDuration = (startedAt) => {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (!startedAt) {
      return undefined;
    }

    setNow(Date.now());

    const timer = setInterval(() => setNow(Date.now()), 1000);

    return () => clearInterval(timer);
  }, [startedAt]);

  return startedAt ? formatDuration((now - startedAt) / 1000) : null;
};

const useStatus = ({ phase, isLost, startedAt, hasVideo }) => {
  const { t } = useTexts();
  const duration = useDuration(startedAt);

  if (phase === 'incoming') {
    return t(hasVideo ? 'deltaIncomingVideoCall' : 'deltaIncomingCall');
  }

  if (isLost) {
    return t('deltaReconnecting');
  }

  return phase === 'connected' ? duration : t(phase === 'calling' ? 'deltaCalling' : 'connecting');
};

const LEVELS = [
  [0.12, 'speaking-effect-high'],
  [0.05, 'speaking-effect-medium'],
  [0.012, 'speaking-effect-low']
];
const LEVEL_MS = 120;

// how loud someone is, as a class of Sharkord's glow around a card
const useSpeaking = (stream, isMuted) => {
  const [effect, setEffect] = useState('');

  useEffect(() => {
    if (!stream || isMuted) {
      setEffect('');

      return undefined;
    }

    const context = new AudioContext();
    const analyser = context.createAnalyser();
    const samples = new Float32Array(analyser.fftSize);

    context.createMediaStreamSource(stream).connect(analyser);

    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);

      const level = Math.sqrt(
        samples.reduce((sum, value) => sum + value * value, 0) / samples.length
      );

      setEffect(LEVELS.find(([least]) => level >= least)?.[1] ?? '');
    }, LEVEL_MS);

    return () => {
      clearInterval(timer);
      context.close();
    };
  }, [stream, isMuted]);

  return effect;
};

const Picture = ({ stream, isMirrored }) => {
  const video = useRef(null);

  useEffect(() => {
    video.current.srcObject = stream;
  }, [stream]);

  return (
    <video
      ref={video}
      autoPlay
      muted
      playsInline
      className={cn('absolute inset-0 h-full w-full object-contain', isMirrored && '-scale-x-100')}
    />
  );
};

const Card = ({
  person,
  video,
  audio,
  isMirrored,
  isMuted,
  isDeafened,
  isCompact,
  isWaiting,
  hasScreen,
  hasCamera,
  status
}) => {
  const { t } = useTexts();
  const frame = useRef(null);
  const speaking = useSpeaking(audio, isMuted);
  const toggleFull = () =>
    document.fullscreenElement ? document.exitFullscreen() : frame.current.requestFullscreen();

  return (
    <div className={cn('relative size-full rounded', speaking)}>
      <div
        ref={frame}
        className="group/voice-user-card relative flex size-full items-center justify-center overflow-hidden rounded border border-border bg-card"
      >
        <div
          className="pointer-events-none absolute inset-0 brightness-70"
          style={
            video
              ? { backgroundColor: '#000000' }
              : { backgroundImage: 'linear-gradient(#262626 20%, var(--color-accent))' }
          }
        />
        {video ? (
          <Picture stream={video} isMirrored={isMirrored} />
        ) : (
          <Avatar
            person={person}
            className={cn(
              'pointer-events-none',
              isCompact ? 'size-12' : 'size-16 lg:size-24',
              isWaiting && 'animate-pulse'
            )}
            hasStatus={false}
          />
        )}
        {video && (
          <div className="absolute top-0 right-0 z-10 hidden justify-end p-2 group-hover/voice-user-card:flex">
            <div className="inline-flex h-7 items-center gap-0.5 rounded bg-black/70 px-1">
              <IconButton
                icon={Maximize}
                size="sm"
                title={t('deltaFullScreen')}
                className="shrink-0 rounded p-1 hover:bg-white/10"
                onClick={toggleFull}
              />
            </div>
          </div>
        )}
        <div className={cn('absolute right-0 bottom-0 left-0 flex', isCompact ? 'p-1' : 'p-2')}>
          <div
            className={cn(
              'inline-flex min-w-0 items-center truncate overflow-hidden rounded bg-black/70',
              isCompact ? 'h-6 gap-2 px-2 text-xs' : 'h-7 gap-3 px-3 text-sm'
            )}
          >
            {isMuted && !isDeafened && (
              <MicOff className="size-3 shrink-0 text-red-400/80" fill="currentColor" />
            )}
            {isDeafened && <HeadphoneOff className="size-3 text-red-400/80" fill="currentColor" />}
            {hasCamera && <Video className="size-3 text-white/80" fill="currentColor" />}
            {hasScreen && <Monitor className="size-3 text-white/80" />}
            <p className="truncate leading-none">{person.name}</p>
            {status && <p className="truncate leading-none text-muted-foreground">{status}</p>}
          </div>
        </div>
      </div>
    </div>
  );
};

const Controls = ({ call }) => {
  const { t } = useTexts();
  const accept = useAccept();
  const isIncoming = call.phase === 'incoming';

  return (
    <div className="pointer-events-none relative -mt-3 flex items-center justify-center gap-2 p-3">
      {isIncoming ? (
        accept.map((button) => <Round key={button.label} {...button} className={ACCEPT} />)
      ) : (
        <div className="pointer-events-auto flex items-center gap-2 rounded border border-border/50 bg-card p-1.5 shadow-xl">
          <Toggle
            isOn={call.isMuted}
            icon={call.isMuted ? MicOff : Mic}
            label={t(call.isMuted ? 'deltaUnmute' : 'deltaMute')}
            className={RED}
            onClick={toggleMuted}
          />
          <Toggle
            isOn={call.isDeafened}
            icon={call.isDeafened ? HeadphoneOff : Headphones}
            label={t(call.isDeafened ? 'deltaUndeafen' : 'deltaDeafen')}
            className={RED}
            onClick={toggleDeafened}
          />
          <div className="h-8 border-r-2 border-border" />
          <Toggle
            isOn={call.isCameraOn}
            icon={call.isCameraOn ? Video : VideoOff}
            label={t(call.isCameraOn ? 'deltaCameraOff' : 'deltaCameraOn')}
            className={GREEN}
            onClick={toggleCamera}
          />
          <Toggle
            isOn={call.isSharing}
            icon={call.isSharing ? ScreenShareOff : Monitor}
            label={t(call.isSharing ? 'deltaShareOff' : 'deltaShareOn')}
            className={BLUE}
            onClick={toggleShare}
          />
        </div>
      )}
      <Round icon={PhoneOff} label={t('deltaHangUp')} className={HANG_UP} onClick={hangUp} />
    </div>
  );
};

// above the messages of the chat it is with
export const CallStage = () => {
  const call = useCall();
  const { devices } = useDevices();
  const status = useStatus(call);
  const { remoteVideo, ownVideo, phase } = call;
  const own = accounts.get().find(({ id }) => id === call.accountId);
  const isTogether = phase !== 'incoming';
  const other = (
    <Card
      person={call}
      video={remoteVideo}
      audio={call.remoteAudio}
      isMuted={call.isRemoteMuted}
      isWaiting={phase !== 'connected'}
      status={status}
    />
  );
  const ownCard = isTogether && (
    <Card
      person={own ?? { name: '' }}
      video={ownVideo}
      audio={call.ownAudio}
      isMirrored={devices.mirrorOwnVideo && !call.isSharing}
      isMuted={call.isMuted}
      isDeafened={call.isDeafened}
      hasCamera={call.isCameraOn}
      hasScreen={call.isSharing}
      isCompact={!!remoteVideo}
    />
  );

  return (
    <section
      className={cn(
        'group/voice-stage relative flex w-full shrink-0 flex-col overflow-hidden border-b border-border bg-background',
        remoteVideo || ownVideo ? 'h-[70%]' : 'h-[45%]',
        'min-h-64'
      )}
    >
      {/* whoever has a picture is large, with the other one below, as a pinned card */}
      {remoteVideo ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1 p-3">{other}</div>
          {ownCard && (
            <div className="-mt-3 flex shrink-0 justify-center gap-2 p-3">
              <div className="h-24 w-40 shrink-0">{ownCard}</div>
            </div>
          )}
        </div>
      ) : (
        <div
          className={cn(
            'grid min-h-0 flex-1 gap-3 p-3',
            isTogether ? 'grid-cols-2' : 'grid-cols-1'
          )}
        >
          {other}
          {ownCard}
        </div>
      )}
      <Controls call={call} />
    </section>
  );
};

const openCallChat = (call) => {
  setScreen('messages');
  openChat(call);
};

const SMALL = 'size-8 rounded-md transition-all duration-200';
const SMALL_OFF = 'bg-secondary text-muted-foreground hover:bg-secondary/80 hover:text-foreground';

// in the list of conversations, while another one is open
export const CallPanel = () => {
  const { t } = useTexts();
  const call = useCall();
  const accept = useAccept();
  const status = useStatus(call);
  const isConnected = call.phase === 'connected' && !call.isLost;
  const Icon = isConnected ? Wifi : Loader2;

  return (
    <div className="shrink-0 border-t border-border bg-secondary/30">
      <button
        type="button"
        className="flex w-full items-center gap-2 bg-secondary/50 px-2 py-1.5 text-left transition-colors hover:bg-secondary/60"
        onClick={() => openCallChat(call)}
      >
        <Icon
          className={cn('h-4 w-4', isConnected ? 'text-green-600' : 'animate-spin text-yellow-500')}
        />
        <span
          className={cn(
            'truncate text-xs font-medium',
            isConnected ? 'text-green-600' : 'text-yellow-500'
          )}
        >
          {call.name} · {status}
        </span>
      </button>
      <div className="flex items-center justify-between px-2 py-2">
        <Button variant="outline" size="sm" onClick={hangUp}>
          <PhoneOff className="mr-1.5 h-3.5 w-3.5" />
          {t('deltaHangUp')}
        </Button>
        <div className="flex gap-1">
          {call.phase === 'incoming' ? (
            accept.map(({ icon: Accept, label, onClick }) => (
              <Button
                key={label}
                size="icon"
                title={label}
                className={cn(SMALL, ACCEPT)}
                onClick={onClick}
              >
                <Accept className="h-4 w-4" />
              </Button>
            ))
          ) : (
            <>
              <Button
                variant="ghost"
                size="icon"
                title={t(call.isCameraOn ? 'deltaCameraOff' : 'deltaCameraOn')}
                className={cn(
                  SMALL,
                  call.isCameraOn
                    ? 'bg-green-500/15 text-green-400 hover:bg-green-500/25 hover:text-green-300'
                    : SMALL_OFF
                )}
                onClick={toggleCamera}
              >
                {call.isCameraOn ? <Video className="h-4 w-4" /> : <VideoOff className="h-4 w-4" />}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                title={t(call.isSharing ? 'deltaShareOff' : 'deltaShareOn')}
                className={cn(
                  SMALL,
                  call.isSharing
                    ? 'bg-blue-500/15 text-blue-400 hover:bg-blue-500/25 hover:text-blue-300'
                    : SMALL_OFF
                )}
                onClick={toggleShare}
              >
                {call.isSharing ? (
                  <Monitor className="h-4 w-4" />
                ) : (
                  <MonitorOff className="h-4 w-4" />
                )}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// on the rail, which is seen next to every server
export const CallOnRail = () => {
  const { t } = useTexts();
  const call = useCall();

  if (!call) {
    return null;
  }

  return (
    <div className="flex w-14 shrink-0 flex-col items-center gap-2 rounded-2xl bg-card py-2">
      <button type="button" title={call.name} onClick={() => openCallChat(call)}>
        <Avatar
          person={call}
          className={cn(
            'size-10 ring-2 ring-green-500',
            call.phase !== 'connected' && 'animate-pulse'
          )}
          hasStatus={false}
        />
      </button>
      {call.phase === 'incoming' ? (
        <Button
          size="icon"
          title={t(call.hasVideo ? 'deltaAcceptVideo' : 'deltaAccept')}
          className={cn('size-9 rounded-full', ACCEPT)}
          onClick={() => acceptCall(call.hasVideo)}
        >
          {call.hasVideo ? <Video className="size-4" /> : <Phone className="size-4" />}
        </Button>
      ) : (
        <Toggle
          isOn={call.isMuted}
          icon={call.isMuted ? MicOff : Mic}
          label={t(call.isMuted ? 'deltaUnmute' : 'deltaMute')}
          className={RED}
          onClick={toggleMuted}
        />
      )}
      <Button
        size="icon"
        title={t('deltaHangUp')}
        className={cn('size-9 rounded-full', HANG_UP)}
        onClick={hangUp}
      >
        <PhoneOff className="size-4" fill="currentColor" />
      </Button>
    </div>
  );
};

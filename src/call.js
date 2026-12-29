// Calls the way Delta Chat makes them: the offer and the answer travel as
// messages, the rest goes straight from one to the other. Whoever is called
// may have any other program of Delta Chat, so what goes over the wire is that
// of its calls-webapp: one audio and one video track, and two data channels
// both sides know the numbers of. A shared screen takes the place of the camera.

import {
  applyAudioOutputDevice,
  createValue,
  openCamera,
  openChat,
  openMicrophone,
  setScreen,
  shareScreen
} from 'sharkord-app';
import { call as ask, conversations, onEvent, tell, toServerId } from './core';
import { attempt } from './errors';
import { host } from './host';

import { text } from './texts';
import { startRinging, stopRinging } from './ringing';

const CANDIDATES = { label: 'iceTrickling', id: 1 };
const MUTED = { label: 'mutedState', id: 3 };
const GATHERING_MS = 10_000;
// more addresses often follow the first one of this kind at once
const MORE_MS = 150;
const LOST_MS = 20_000;
const CAMERA_BITRATE = 2_500_000;
const PUSH_TO_TALK = 'push-to-talk';

// null, or { phase, accountId, chatId, serverId, userId, messageId, name, avatarUrl,
// hasVideo, isMuted, isDeafened, isCameraOn, isSharing, isLost, remoteVideo,
// ownVideo, remoteAudio, ownAudio, isRemoteMuted, startedAt }. `phase` is 'incoming', 'calling',
// 'connecting' or 'connected'
export const current = createValue(null);

let devices = null;
let session = null;

const update = (changes) => {
  if (current.get()) {
    current.set({ ...current.get(), ...changes });
  }
};

const gatherEnough = (connection) =>
  new Promise((resolve) => {
    const hasRelay = connection
      .getConfiguration()
      .iceServers.some(({ urls }) => [urls].flat().some((url) => url.startsWith('turn')));

    connection.addEventListener('icecandidate', ({ candidate }) => {
      if (candidate?.type === 'relay') {
        resolve();
      } else if (candidate?.type === 'srflx' && !hasRelay) {
        setTimeout(resolve, MORE_MS);
      }
    });
    connection.addEventListener('icegatheringstatechange', () => {
      if (connection.iceGatheringState === 'complete') {
        resolve();
      }
    });
    // what comes later goes over the data channel, or the call works without
    setTimeout(resolve, GATHERING_MS);
  });

const isPushToTalk = () => localStorage.getItem('sharkord-mic-mode') === PUSH_TO_TALK;

class Session {
  constructor(iceServers) {
    this.connection = new RTCPeerConnection({
      iceServers,
      bundlePolicy: 'max-bundle',
      iceCandidatePoolSize: 1
    });
    this.outgoing = new MediaStream();
    this.remoteVideo = new MediaStream();
    this.audio = new Audio();
    this.isTalking = false;
    this.waitingCandidates = [];

    const { connection } = this;

    this.candidates = this.openChannel(CANDIDATES, (candidate) =>
      // the last one is null, which not every version of Chromium takes
      connection.addIceCandidate(candidate ?? undefined).catch(() => {})
    );
    this.muted = this.openChannel(MUTED, (state) => {
      this.remoteState = state;
      this.showRemote();
    });
    this.candidates.onopen = () => {
      this.waitingCandidates.forEach((candidate) => this.sendCandidate(candidate));
      this.waitingCandidates = [];
    };
    this.muted.onopen = () => this.tellMuted();

    connection.ontrack = ({ track }) => {
      if (track.kind === 'audio') {
        this.audio.srcObject = new MediaStream([track]);
        update({ remoteAudio: this.audio.srcObject });
        applyAudioOutputDevice(this.audio, devices?.playbackId).then(() => this.audio.play());
      } else {
        this.remoteVideo = new MediaStream([track]);
        track.onmute = track.onunmute = () => this.showRemote();
        this.showRemote();
      }
    };
    connection.onconnectionstatechange = () => this.follow(connection.connectionState);
  }

  openChannel({ label, id }, take) {
    const channel = this.connection.createDataChannel(label, { negotiated: true, id });

    channel.onmessage = ({ data }) => {
      try {
        take(JSON.parse(data));
      } catch (error) {
        console.warn('delta: the other side said something unknown', error);
      }
    };

    return channel;
  }

  follow(state) {
    clearTimeout(this.lost);

    if (state === 'connected') {
      update({
        phase: 'connected',
        isLost: false,
        startedAt: current.get()?.startedAt ?? Date.now()
      });
    } else if (state === 'disconnected') {
      update({ isLost: true });
      this.lost = setTimeout(() => hangUp(), LOST_MS);
    } else if (state === 'failed') {
      attempt(() => Promise.reject(new Error('')), 'deltaCallLost');
      hangUp();
    }
  }

  // without its messages, a track that brings nothing is off as well
  showRemote() {
    const [track] = this.remoteVideo.getVideoTracks();
    const isOn = this.remoteState?.videoEnabled ?? (!!track && !track.muted);

    update({
      remoteVideo: isOn && track ? this.remoteVideo : null,
      isRemoteMuted: this.remoteState?.audioEnabled === false
    });
  }

  // for the glow of whoever speaks
  showMicrophone() {
    update({ ownAudio: new MediaStream([this.microphone.track]) });
  }

  sendCandidate(candidate) {
    if (this.candidates.readyState === 'open') {
      this.candidates.send(JSON.stringify(candidate?.toJSON() ?? null));
    } else {
      this.waitingCandidates.push(candidate);
    }
  }

  tellMuted() {
    if (this.muted.readyState === 'open') {
      this.muted.send(
        JSON.stringify({
          audioEnabled: !!this.microphone?.track.enabled,
          videoEnabled: !!(this.camera || this.share)
        })
      );
    }
  }

  async openDevices(hasVideo) {
    try {
      this.microphone = await openMicrophone(devices);
      this.showMicrophone();
    } catch (error) {
      // one can still listen
      attempt(() => Promise.reject(error), 'deltaNoMicrophone');
    }

    if (hasVideo) {
      await this.setCamera(true).catch((error) =>
        attempt(() => Promise.reject(error), 'deltaNoCamera')
      );
    }

    // it was hung up meanwhile
    if (this.isClosed) {
      this.close();

      throw new DOMException('hung up', 'AbortError');
    }

    this.applyMuted();
  }

  // what is negotiated once stays, everything later only changes the tracks
  addSenders() {
    const add = (kind) => {
      const known = this.connection
        .getTransceivers()
        .find(({ receiver }) => receiver.track.kind === kind);

      if (known) {
        known.direction = 'sendrecv';
        known.sender.setStreams(this.outgoing);

        return known.sender;
      }

      return this.connection.addTransceiver(kind, {
        direction: 'sendrecv',
        streams: [this.outgoing]
      }).sender;
    };

    this.audioSender = add('audio');
    this.videoSender = add('video');

    return Promise.all([
      this.audioSender.replaceTrack(this.microphone?.track ?? null),
      this.videoSender.replaceTrack(this.share?.video ?? this.camera ?? null)
    ]);
  }

  // the description with enough ways to get here
  async describe(description) {
    const gathered = gatherEnough(this.connection);

    await this.connection.setLocalDescription(description);
    await gathered;

    const { sdp } = this.connection.localDescription;

    this.connection.onicecandidate = ({ candidate }) => this.sendCandidate(candidate);

    return sdp;
  }

  async offer() {
    await this.addSenders();

    return this.describe(await this.connection.createOffer());
  }

  async answer(sdp) {
    await this.connection.setRemoteDescription({ type: 'offer', sdp });
    await this.addSenders();

    return this.describe(await this.connection.createAnswer());
  }

  applyMuted() {
    const { isMuted } = current.get() ?? {};

    if (this.microphone) {
      this.microphone.track.enabled = !isMuted && (!isPushToTalk() || this.isTalking);
    }

    this.audio.muted = !!current.get()?.isDeafened;
    this.tellMuted();
  }

  // the picture in front, a screen before the camera
  async showOwnVideo() {
    const track = this.share?.video ?? this.camera ?? null;

    await this.videoSender?.replaceTrack(track);
    update({
      isCameraOn: !!this.camera,
      isSharing: !!this.share,
      ownVideo: track && new MediaStream([track])
    });
    this.tellMuted();

    if (track) {
      await this.limit();
    }
  }

  async limit() {
    if (!this.videoSender) {
      return;
    }

    const parameters = this.videoSender.getParameters();
    const { screenBitrate, screenDegradationPreference: preference } = devices;

    if (!parameters.encodings?.length) {
      return;
    }

    parameters.encodings[0].maxBitrate = this.share ? screenBitrate * 1000 : CAMERA_BITRATE;
    parameters.degradationPreference =
      this.share && preference && preference !== 'auto' ? preference : 'balanced';
    await this.videoSender.setParameters(parameters).catch(() => {});
  }

  async setCamera(isOn) {
    this.camera?.stop();
    this.camera = null;

    if (isOn) {
      const camera = await openCamera(devices);

      if (this.isClosed) {
        camera.stop();

        return;
      }

      camera.onended = () => this.setCamera(false);
      this.camera = camera;
    }

    await this.showOwnVideo();
  }

  async startShare() {
    const stream = await shareScreen(devices);
    const [video] = stream.getVideoTracks();
    const [sound] = stream.getAudioTracks();

    if (this.isClosed) {
      stream.getTracks().forEach((track) => track.stop());

      return;
    }

    video.contentHint = devices.screenContentHint ?? 'detail';
    video.addEventListener('ended', () => this.share?.video === video && this.endShare());
    this.share = { video, sound };

    if (sound) {
      await this.mix(sound);
    }

    await this.showOwnVideo();
  }

  // there is one track of sound for both, the voice and what is shared
  async mix(sound) {
    const context = new AudioContext({ sampleRate: 48_000 });
    const output = context.createMediaStreamDestination();

    for (const track of [sound, this.microphone?.track].filter(Boolean)) {
      context.createMediaStreamSource(new MediaStream([track])).connect(output);
    }

    this.mixer = context;
    await this.audioSender?.replaceTrack(output.stream.getAudioTracks()[0]);
  }

  async endShare() {
    const { share, mixer } = this;

    this.share = null;
    this.mixer = null;
    share?.video.stop();
    share?.sound?.stop();

    if (mixer) {
      await this.audioSender?.replaceTrack(this.microphone?.track ?? null);
      mixer.close();
    }

    await this.showOwnVideo();
  }

  // the devices were changed in the settings
  async changeDevices(before) {
    const isOther = (...names) => names.some((name) => before[name] !== devices[name]);

    applyAudioOutputDevice(this.audio, devices.playbackId);

    if (
      this.microphone &&
      isOther(
        'microphoneId',
        'autoGainControl',
        'echoCancellation',
        'noiseSuppression',
        'noiseGateEnabled',
        'noiseGateThresholdDb',
        'stereoInput'
      )
    ) {
      const old = this.microphone;

      this.microphone = await openMicrophone(devices);
      this.showMicrophone();
      this.applyMuted();

      if (this.share?.sound) {
        const { mixer } = this;

        await this.mix(this.share.sound);
        mixer?.close();
      } else {
        await this.audioSender?.replaceTrack(this.microphone.track);
      }

      old.close();
    }

    if (this.camera && isOther('webcamId', 'webcamResolution', 'webcamFramerate')) {
      await this.setCamera(true);
    }

    await this.limit();
  }

  close() {
    this.isClosed = true;
    clearTimeout(this.lost);
    this.microphone?.close();
    this.camera?.stop();
    this.share?.video.stop();
    this.share?.sound?.stop();
    this.mixer?.close();
    this.audio.srcObject = null;
    this.connection.close();
  }
}

const createSession = async (accountId) =>
  new Session(JSON.parse(await ask('ice_servers', accountId)));

const personOf = (accountId, chatId) => {
  const chat = conversations
    .get()
    [toServerId(accountId)]?.conversations.find(({ userId }) => userId === chatId);

  return { name: chat?.name ?? '', avatarUrl: chat?.avatarUrl };
};

const begin = (changes) => {
  current.set({
    isMuted: false,
    isDeafened: false,
    isCameraOn: false,
    isSharing: false,
    isLost: false,
    isRemoteMuted: false,
    remoteVideo: null,
    ownVideo: null,
    remoteAudio: null,
    ownAudio: null,
    startedAt: null,
    ...personOf(changes.accountId, changes.chatId),
    // how the app names the chat
    serverId: toServerId(changes.accountId),
    userId: changes.chatId,
    ...changes
  });
};

// here only, the other side knows already or is told by `hangUp`
const finish = () => {
  stopRinging();
  session?.close();
  session = null;

  if (current.get()) {
    const wasInCall = current.get().phase !== 'incoming';

    current.set(null);

    if (wasInCall) {
      host.setInCall(false);
    }
  }
};

export const hangUp = () => {
  const { accountId, messageId } = current.get() ?? {};

  if (messageId) {
    tell('end_call', accountId, messageId);
  }

  finish();
};

const isAbort = (error) => error?.name === 'AbortError';

// one that fails on the way is over
const run = async (task) => {
  try {
    await task();
  } catch (error) {
    if (!isAbort(error)) {
      hangUp();
      attempt(() => Promise.reject(error), 'deltaCallFailed');
    }
  }
};

const isCurrent = (own) => session === own && !own.isClosed;

export const placeCall = (accountId, chatId, hasVideo) => {
  if (current.get()) {
    return undefined;
  }

  begin({ phase: 'calling', accountId, chatId, hasVideo });
  host.setInCall(true);

  return run(async () => {
    const own = await createSession(accountId);

    if (!current.get()) {
      own.close();

      return;
    }

    session = own;
    await own.openDevices(hasVideo);

    const offer = await own.offer();

    if (!isCurrent(own)) {
      return;
    }

    const messageId = await ask('place_outgoing_call', accountId, chatId, offer, hasVideo);

    if (isCurrent(own)) {
      update({ messageId });
      startRinging('outgoing', devices?.playbackId);
    } else {
      tell('end_call', accountId, messageId);
    }
  });
};

export const acceptCall = (hasVideo) => {
  const { accountId, chatId, messageId, offer } = current.get();

  stopRinging();
  update({ phase: 'connecting' });
  host.setInCall(true);
  setScreen('messages');
  openChat({ serverId: toServerId(accountId), userId: chatId });

  return run(async () => {
    const own = await createSession(accountId);

    if (!current.get()) {
      own.close();

      return;
    }

    session = own;
    await own.openDevices(hasVideo);

    const answer = await own.answer(offer);

    if (isCurrent(own)) {
      await ask('accept_incoming_call', accountId, messageId, answer);
    }
  });
};

export const toggleMuted = () => {
  update({ isMuted: !current.get()?.isMuted, isDeafened: false });
  session?.applyMuted();
};

export const toggleDeafened = () => {
  const isDeafened = !current.get()?.isDeafened;

  update({ isDeafened, isMuted: isDeafened });
  session?.applyMuted();
};

export const toggleCamera = () =>
  attempt(() => session?.setCamera(!current.get().isCameraOn), 'deltaNoCamera');

export const toggleShare = async () => {
  try {
    await (current.get().isSharing ? session?.endShare() : session?.startShare());
  } catch (error) {
    // the picker was closed
    if (error?.name !== 'NotAllowedError') {
      attempt(() => Promise.reject(error), 'deltaNoShare');
    }
  }
};

export const setCallDevices = (next) => {
  const before = devices;

  devices = next;

  if (session && before && before !== next) {
    attempt(() => session.changeDevices(before));
  }
};

const onHotkey = ({ actionId, phase }) => {
  if (actionId === 'core:push-to-talk' && session) {
    session.isTalking = phase === 'down';
    session.applyMuted();
  } else if (phase === 'down' && actionId === 'core:toggle-mic') {
    toggleMuted();
  } else if (phase === 'down' && actionId === 'core:toggle-sound') {
    toggleDeafened();
  }
};

const onCallEvent = (event, accountId) => {
  const { messageId, phase } = current.get() ?? {};
  const isOurs = current.get()?.accountId === accountId && messageId === event.msg_id;

  switch (event.kind) {
    case 'IncomingCall':
      // it stays in the chat as one that was missed
      if (current.get()) {
        if (!isOurs) {
          tell('end_call', accountId, event.msg_id);
        }

        return;
      }

      begin({
        phase: 'incoming',
        accountId,
        chatId: event.chat_id,
        messageId: event.msg_id,
        hasVideo: event.has_video,
        offer: event.place_call_info
      });
      startRinging('incoming', devices?.playbackId);
      host.notify({
        title: current.get().name,
        body: text(event.has_video ? 'deltaIncomingVideoCall' : 'deltaIncomingCall'),
        target: { serverId: toServerId(accountId), userId: event.chat_id }
      });
      break;
    case 'IncomingCallAccepted':
      if (isOurs && !event.from_this_device) {
        finish();
      }
      break;
    case 'OutgoingCallAccepted':
      if (isOurs && phase === 'calling' && session) {
        stopRinging();
        update({ phase: 'connecting' });
        run(() =>
          session.connection.setRemoteDescription({ type: 'answer', sdp: event.accept_call_info })
        );
      }
      break;
    case 'CallEnded':
      if (isOurs) {
        finish();
      }
      break;
    default:
  }
};

export const startCalls = () => {
  onEvent(onCallEvent);
  host.onHotkey((hotkey) => session && onHotkey(hotkey));
  // someone joined a call on a server
  host.onLeaveCall(() => current.get() && current.get().phase !== 'incoming' && hangUp());
  window.addEventListener('beforeunload', () => session && hangUp());
};

// Records what is said and hands it over as an MP3, which every Delta Chat plays.

import { useDevices } from 'sharkord-app';
import { Button } from '@sharkord/ui';
import { Mic, Send, Trash } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTexts } from './texts';
import { attempt } from './errors';
import { formatDuration } from './messages';
import { openMicrophone } from 'sharkord-app';

const KBPS = 64;
const BLOCK = 1152;

const RECORDER = `
registerProcessor('recorder', class extends AudioWorkletProcessor {
  process([[samples]]) {
    if (samples) {
      this.port.postMessage(samples.slice());
    }

    return true;
  }
});
`;

const record = async (devices) => {
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  const microphone = await openMicrophone(devices);
  const context = new AudioContext({ sampleRate: 48_000 });
  const module = URL.createObjectURL(new Blob([RECORDER], { type: 'text/javascript' }));

  try {
    await context.audioWorklet.addModule(module);
  } catch (error) {
    microphone.close();
    context.close();

    throw error;
  } finally {
    URL.revokeObjectURL(module);
  }

  const encoder = new Mp3Encoder(1, context.sampleRate, KBPS);
  const node = new AudioWorkletNode(context, 'recorder', {
    channelCount: 1,
    channelCountMode: 'explicit'
  });
  const parts = [];
  let rest = new Int16Array(0);

  node.port.onmessage = ({ data }) => {
    const samples = new Int16Array(rest.length + data.length);

    samples.set(rest);

    for (let index = 0; index < data.length; index++) {
      samples[rest.length + index] = Math.max(-1, Math.min(1, data[index])) * 32767;
    }

    let start = 0;

    for (; start + BLOCK <= samples.length; start += BLOCK) {
      parts.push(encoder.encodeBuffer(samples.subarray(start, start + BLOCK)));
    }

    rest = samples.slice(start);
  };
  context.createMediaStreamSource(new MediaStream([microphone.track])).connect(node);

  return {
    stop: () => {
      node.port.onmessage = null;
      microphone.close();
      context.close();
      parts.push(encoder.encodeBuffer(rest), encoder.flush());

      return new File(parts, 'voice.mp3', { type: 'audio/mpeg' });
    }
  };
};

export const VoiceMessage = ({ isDisabled, onSend }) => {
  const { t } = useTexts();
  const { devices } = useDevices();
  const [recording, setRecording] = useState(null);
  const [seconds, setSeconds] = useState(0);
  const current = useRef(null);

  current.current = recording;

  useEffect(() => () => current.current?.stop(), []);

  useEffect(() => {
    if (!recording) {
      return undefined;
    }

    const started = Date.now();
    const timer = setInterval(() => setSeconds((Date.now() - started) / 1000), 500);

    setSeconds(0);

    return () => clearInterval(timer);
  }, [recording]);

  const start = () => attempt(async () => setRecording(await record(devices)), 'deltaNoMicrophone');

  const finish = (isWanted) => {
    const file = recording.stop();

    setRecording(null);

    if (isWanted) {
      onSend(file);
    }
  };

  if (!recording) {
    return (
      <Button
        size="icon"
        variant="ghost"
        title={t('deltaVoice')}
        disabled={isDisabled}
        onClick={start}
      >
        <Mic className="h-4 w-4" />
      </Button>
    );
  }

  return (
    <div className="flex h-9 items-center gap-1 rounded-md bg-destructive/10 pl-3">
      <span className="size-2 animate-pulse rounded-full bg-destructive" />
      <span className="w-10 text-sm tabular-nums">{formatDuration(seconds)}</span>
      <Button size="icon" variant="ghost" title={t('cancel')} onClick={() => finish(false)}>
        <Trash className="h-4 w-4" />
      </Button>
      <Button size="icon" variant="ghost" title={t('deltaSendVoice')} onClick={() => finish(true)}>
        <Send className="h-4 w-4" />
      </Button>
    </div>
  );
};

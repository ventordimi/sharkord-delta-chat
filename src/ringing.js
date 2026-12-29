// The sounds of a call that waits, made here instead of kept as a file.

const TONES = {
  // two short ones, and a pause
  incoming: { notes: [659, 880], length: 0.18, gap: 0.24, every: 2400, volume: 0.22 },
  outgoing: { notes: [425], length: 0.9, gap: 0, every: 4000, volume: 0.06 }
};

let context = null;
let timer = null;

const play = ({ notes, length, gap, volume }) => {
  notes.forEach((frequency, index) => {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime + index * gap;

    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.02);
    gain.gain.setValueAtTime(volume, start + length - 0.05);
    gain.gain.linearRampToValueAtTime(0, start + length);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + length);
  });
};

export const stopRinging = () => {
  clearInterval(timer);
  context?.close();
  context = null;
};

export const startRinging = (kind, playbackId) => {
  stopRinging();
  context = new AudioContext();

  if (playbackId && playbackId !== 'default') {
    context.setSinkId?.(playbackId).catch(() => {});
  }

  play(TONES[kind]);
  timer = setInterval(() => context && play(TONES[kind]), TONES[kind].every);
};

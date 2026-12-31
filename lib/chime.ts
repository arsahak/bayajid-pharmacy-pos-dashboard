/**
 * Short notification sounds, made in the browser (no sound files).
 * Browsers allow sound only after the first click or key press on the page.
 */
let context: AudioContext | null = null;

const unlock = () => {
  context ??= new AudioContext();
  context.resume().catch(() => {});
};

/** Call once in the browser; returns the clean-up */
export const prepareChime = () => {
  window.addEventListener("pointerdown", unlock);
  window.addEventListener("keydown", unlock);
  return () => {
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
};

const NOTES = {
  order: [659, 784, 1047], // rising: something good
  stock: [587, 440], // falling: attention
};

export const playChime = (kind: keyof typeof NOTES) => {
  if (!context || context.state !== "running") return;
  const { currentTime, destination } = context;
  NOTES[kind].forEach((frequency, i) => {
    const start = currentTime + i * 0.16;
    const tone = context!.createOscillator();
    const volume = context!.createGain();
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(0.25, start + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
    tone.connect(volume).connect(destination);
    tone.start(start);
    tone.stop(start + 0.5);
  });
};

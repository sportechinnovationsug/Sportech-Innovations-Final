/** Sound and vibration of the training timers. Browsers allow sound only after a press, so call unlock() in one. */
let audio: AudioContext | null = null;
const QUIET = 'sportech_fitness_quiet';

export const isQuiet = () => {
  try { return localStorage.getItem(QUIET) === '1'; } catch { return false; }
};
export const setQuiet = (quiet: boolean) => {
  try { localStorage.setItem(QUIET, quiet ? '1' : '0'); } catch { /* only for this visit then */ }
};
export const unlock = () => {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
  } catch { /* no sound on this phone */ }
};
const beep = (pitch: number, length: number, after = 0) => {
  if (!audio || audio.state !== 'running') return;
  const start = audio.currentTime + after;
  const tone = audio.createOscillator();
  const volume = audio.createGain();
  tone.frequency.value = pitch;
  volume.gain.setValueAtTime(0.25, start);
  volume.gain.exponentialRampToValueAtTime(0.001, start + length);
  tone.connect(volume).connect(audio.destination);
  tone.start(start);
  tone.stop(start + length);
};
/** 'soon': the last three seconds. 'go': a timer ended. 'done': the training is finished. */
export const signal = (kind: 'soon' | 'go' | 'done', quiet: boolean) => {
  try { if (kind !== 'soon') navigator.vibrate?.(kind === 'done' ? [200, 100, 200, 100, 400] : [300, 120, 300]); } catch { /* not supported */ }
  if (quiet) return;
  if (kind === 'soon') beep(660, 0.12);
  else if (kind === 'go') beep(990, 0.45);
  else [660, 880, 1100].forEach((p, i) => beep(p, 0.35, i * 0.18));
};

// A soft meow made from a gliding tone, so no sound file is needed.
const SECONDS = 0.8;

export function buildMeow(ctx, at = ctx.currentTime) {
  const glide = (param, points) => {
    param.setValueAtTime(points[0][1], at);
    for (const [time, value] of points.slice(1)) param.linearRampToValueAtTime(value, at + time);
  };
  const voice = ctx.createOscillator();
  voice.type = 'sawtooth';
  glide(voice.frequency, [[0, 480], [0.18, 760], [0.4, 700], [SECONDS, 400]]);
  // The mouth: closed for "m", open for "ee-a", closing again for "ow".
  const mouth = ctx.createBiquadFilter();
  mouth.type = 'bandpass';
  mouth.Q.value = 2.5;
  glide(mouth.frequency, [[0, 500], [0.2, 2000], [0.42, 1400], [SECONDS, 600]]);
  const volume = ctx.createGain();
  glide(volume.gain, [[0, 0], [0.08, 0.08], [0.22, 0.3], [0.5, 0.22], [SECONDS, 0]]);
  voice.connect(mouth).connect(volume).connect(ctx.destination);
  voice.start(at);
  voice.stop(at + SECONDS);
  return voice;
}

// Browsers stay silent until the user has clicked or typed on the page.
export function playMeow() {
  try {
    const ctx = new AudioContext();
    if (ctx.state === 'suspended' && !navigator.userActivation?.hasBeenActive) return void ctx.close();
    ctx.resume();
    buildMeow(ctx).onended = () => ctx.close();
  } catch {
    // No sound on this device.
  }
}

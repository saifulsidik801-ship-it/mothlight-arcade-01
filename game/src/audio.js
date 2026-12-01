// Every sound is synthesised in the browser (WebAudio oscillators, no audio files), so
// the game stays offline and self-contained. The context is created on the first gesture,
// as browsers require; until then the game is silent, never broken.

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

export function createAudio() {
  let context = null;
  let master = null;
  let musicGain = null;
  let muted = false;
  let musicTimer = null;
  let pluckIndex = 0;

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      musicGain = context.createGain();
      musicGain.gain.value = 0.12;
      musicGain.connect(master);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, seconds, type, volume, slideTo) {
    if (!context || muted) return;
    const now = context.currentTime;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + seconds);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + seconds + 0.02);
  }

  function noise(seconds, volume, lowpass) {
    if (!context || muted) return;
    const now = context.currentTime;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
  }

  function unlock() {
    if (ensure() && context.state === 'suspended') context.resume();
    startMusic();
  }

  /** A slow generative lullaby: pentatonic plucks over a soft pad, one note a second. */
  function startMusic() {
    if (!context || musicTimer !== null) return;
    musicTimer = window.setInterval(() => {
      if (muted || !context) return;
      const note = PENTATONIC[pluckIndex % PENTATONIC.length];
      pluckIndex += 1;
      tone(note, 1.4, 'sine', 0.16);
      if (pluckIndex % 8 === 1) tone(note / 2, 3.2, 'triangle', 0.08);
    }, 1000);
  }

  return {
    unlock,
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.5;
    },
    isMuted() {
      return muted;
    },
    shoot() {
      tone(880, 0.09, 'square', 0.07, 1320);
    },
    kill() {
      tone(220, 0.14, 'sawtooth', 0.1, 55);
      noise(0.12, 0.08, 900);
    },
    pickup(step) {
      tone(PENTATONIC[step % PENTATONIC.length], 0.22, 'sine', 0.14);
    },
    nearMiss() {
      tone(1567, 0.12, 'sine', 0.1, 2093);
    },
    hit() {
      tone(110, 0.3, 'sawtooth', 0.18, 40);
      noise(0.25, 0.16, 500);
    },
    dash() {
      noise(0.14, 0.06, 2400);
    },
    powerup() {
      tone(523.25, 0.12, 'sine', 0.12);
      window.setTimeout(() => tone(783.99, 0.18, 'sine', 0.12), 90);
      window.setTimeout(() => tone(1046.5, 0.26, 'sine', 0.12), 180);
    },
    waveClear() {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        window.setTimeout(() => tone(freq, 0.3, 'triangle', 0.12), i * 110);
      });
    },
    boss() {
      tone(65, 0.6, 'sawtooth', 0.16, 49);
      noise(0.5, 0.1, 300);
    },
    gameOver() {
      [392, 311, 233, 175].forEach((freq, i) => {
        window.setTimeout(() => tone(freq, 0.5, 'triangle', 0.14), i * 240);
      });
    },
  };
}

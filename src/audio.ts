type Cue = 'select' | 'connect' | 'pass' | 'fail' | 'deliver';

const phrases = [
  { bass: 45, chord: [57, 60, 64, 71], pulse: [69, 76, 71, 72] },
  { bass: 41, chord: [53, 57, 60, 64], pulse: [72, 76, 69, 67] },
  { bass: 48, chord: [55, 59, 60, 64], pulse: [67, 71, 76, 74] },
  { bass: 43, chord: [55, 57, 62, 65], pulse: [74, 69, 67, 62] },
];
const cues: Record<Cue, number[]> = {
  select: [76],
  connect: [64, 71],
  pass: [67, 72, 76],
  fail: [62, 58],
  deliver: [57, 64, 69, 76, 83],
};
const beat = 60 / 81;
const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export function mountAudio(toggle: HTMLButtonElement, volume: HTMLInputElement) {
  const storageKey = 'supaspire.audio.volume';
  let context: AudioContext | undefined;
  let master: GainNode | undefined;
  let muted = true;
  let desired = Number(volume.value) / 100;
  let nextBar = 0;
  let phrase = 0;
  let timer: number | undefined;
  const notes = new Set<OscillatorNode>();

  try {
    const saved = localStorage.getItem(storageKey);
    if (saved !== null && /^\d{1,3}$/.test(saved)) volume.value = saved;
    desired = Number(volume.value) / 100;
  } catch { /* Volume remains usable if storage is blocked. */ }

  function render() {
    toggle.textContent = muted ? 'Activar sonido' : 'Silenciar';
    toggle.setAttribute('aria-pressed', String(!muted));
  }

  function note(midi: number, at: number, length: number, amplitude: number,
    shape: OscillatorType = 'sine', attack = 0.026, cents = 0) {
    if (!context || !master) return;
    const osc = context.createOscillator();
    const envelope = context.createGain();
    osc.type = shape;
    osc.frequency.value = hertz(midi);
    osc.detune.value = cents;
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.exponentialRampToValueAtTime(amplitude, at + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(envelope).connect(master);
    notes.add(osc);
    osc.onended = () => {
      notes.delete(osc);
      osc.disconnect();
      envelope.disconnect();
    };
    osc.start(at);
    osc.stop(at + length);
  }

  function stopScheduling() {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
    if (!context) return;
    for (const osc of notes) osc.stop(context.currentTime + 0.05);
  }

  function schedule() {
    if (!context || context.state !== 'running' || muted || document.hidden) return;
    const now = context.currentTime;
    if (nextBar < now) nextBar = now + 0.06;
    while (nextBar <= now + 0.34) {
      const part = phrases[phrase % phrases.length]!;
      for (const [index, pitch] of part.chord.entries()) {
        note(pitch, nextBar + index * 0.06, beat * 4.8, 0.035, 'sine', 0.55, index % 2 ? 4 : -4);
      }
      note(part.bass, nextBar, beat * 2.8, 0.105, 'sine', 0.10);
      note(part.bass + 12, nextBar + 2.5 * beat, beat * 1.05, 0.041, 'triangle', 0.038);
      for (const [index, pitch] of part.pulse.entries()) {
        const at = nextBar + (0.5 + index * 0.75) * beat;
        note(pitch, at, beat * 0.78, 0.046, 'triangle');
        note(pitch, at + beat * 0.42, beat * 0.8, 0.014);
      }
      nextBar += 4 * beat;
      phrase++;
    }
  }

  function startScheduling() {
    if (timer !== undefined || !context || muted || document.hidden) return;
    nextBar = context.currentTime + 0.06;
    schedule();
    timer = window.setInterval(schedule, 110);
  }

  function updateGain() {
    if (!context || !master) return;
    master.gain.setTargetAtTime(muted ? 0 : desired * 0.6, context.currentTime, 0.025);
  }

  toggle.addEventListener('click', async () => {
    if (!muted) {
      muted = true;
      updateGain();
      stopScheduling();
      render();
      return;
    }
    try {
      if (!context) {
        context = new AudioContext();
        master = context.createGain();
        master.gain.value = 0;
        master.connect(context.destination);
      }
      await context.resume();
      muted = false;
      updateGain();
      startScheduling();
      render();
    } catch {
      toggle.textContent = 'Audio no disponible';
    }
  });

  volume.addEventListener('input', () => {
    desired = Number(volume.value) / 100;
    updateGain();
    try { localStorage.setItem(storageKey, volume.value); } catch { /* Optional preference. */ }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopScheduling();
    else startScheduling();
  });
  render();

  return {
    cue(kind: Cue) {
      if (!context || context.state !== 'running' || muted || document.hidden) return;
      const at = context.currentTime + 0.014;
      for (const [index, midi] of cues[kind].entries()) {
        note(midi, at + index * (kind === 'deliver' ? 0.095 : 0.065),
          kind === 'deliver' ? 0.82 : 0.3, kind === 'select' ? 0.04 : 0.09, 'triangle');
      }
    },
  };
}

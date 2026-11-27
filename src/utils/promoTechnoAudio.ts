/**
 * Studio-Grade Commercial Soundtrack Engine — 3 Radically Distinct Professional Styles
 *
 * Each style has a completely different drum rhythm, tempo (BPM), harmonic key,
 * and studio instrument palette so switching tracks is immediately obvious from second 0:
 *
 * 1. 'techno'      -> Deep Piano House (118 BPM, D minor):
 *                     4-on-the-floor luxury automotive house groove, warm acoustic/Rhodes piano
 *                     chords, soft wooden rimshot percussion, and deep offbeat Moog sub-bass.
 *
 * 2. 'progressive' -> Modern Syncopated Breakbeat (130 BPM, F minor):
 *                     Non-4x4 syncopated breakbeat drum pattern (Apple/Nike commercial style),
 *                     crisp studio snare with ghost notes, deep gliding Reese bass, and muted
 *                     warm guitar/clavinet stereo-delayed chord pulses.
 *
 * 3. 'cyber_drive' -> Epic Cinematic Stadium Groove (104 BPM, C minor):
 *                     Heavy half-time cinematic stomp, huge reverberant stadium snare,
 *                     driving 8th-note analog bass pulse, and warm orchestral brass & string swells.
 */

export type ElectronicTrackId = 'techno' | 'progressive' | 'cyber_drive';

export interface ElectronicTrackOption {
  id: ElectronicTrackId;
  label: string;
  bpm: number;
  description: string;
}

export const ELECTRONIC_TRACKS: ElectronicTrackOption[] = [
  {
    id: 'techno',
    label: '1. Deep Piano House (118 BPM)',
    bpm: 118,
    description: 'House elegante estilo spot automotriz con piano cálido, rimshot suave y sub-bajo profundo',
  },
  {
    id: 'progressive',
    label: '2. Breakbeat Moderno (130 BPM)',
    bpm: 130,
    description: 'Ritmo sincopado dinámico (estilo comercial Apple/Nike) con bajo Reese y acordes con eco estéreo',
  },
  {
    id: 'cyber_drive',
    label: '3. Épico Cinemático (104 BPM)',
    bpm: 104,
    description: 'Pulso de estadio medio-tiempo con batería pesada, bajo analógico constante y cuerdas/bronces cálidos',
  },
];

export const PROMO_TECHNO_BPM = 118;

export function getTrackBpm(trackId: ElectronicTrackId): number {
  return ELECTRONIC_TRACKS.find((t) => t.id === trackId)?.bpm ?? 118;
}

export interface TechnoAudioSession {
  stream: MediaStream | null;
  stop: () => void;
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Generates warm pink noise (-3dB/octave) so percussion sounds natural and organic.
 */
function createPinkNoiseBuffer(ctx: AudioContext, durationSec = 2.0): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
  }
  return buffer;
}

/**
 * Generates a warm 2.2-second stereo studio hall/plate reverb impulse response.
 */
function createStudioReverbImpulse(ctx: AudioContext, durationSec = 2.2): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const impulse = ctx.createBuffer(2, length, sampleRate);
  const preDelaySamples = Math.floor(sampleRate * 0.016);

  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lpState = 0;
    for (let i = preDelaySamples; i < length; i++) {
      const t = (i - preDelaySamples) / (length - preDelaySamples);
      const env = Math.pow(1 - t, 2.75) * (1 - Math.exp(-t * 38));
      const raw = (Math.random() * 2 - 1) * env;
      const damp = 0.22 + 0.54 * (1 - t);
      lpState = lpState + damp * (raw - lpState);
      data[i] = lpState;
    }
  }
  return impulse;
}

/**
 * Soft analog tape saturation curve.
 */
function createWarmSaturationCurve(): Float32Array<ArrayBuffer> {
  const samples = 4096;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / samples - 1;
    curve[i] = Math.tanh(x * 1.4) / Math.tanh(1.4);
  }
  return curve;
}

/**
 * Deep studio kick drum (customizable punch/sub character per style).
 */
function scheduleStudioKick(
  ctx: AudioContext,
  drumBus: AudioNode,
  sidechainBus: GainNode,
  pinkNoise: AudioBuffer,
  time: number,
  duckDurationSec: number,
  gainAmount = 0.85,
  startFreq = 112,
  endFreq = 35,
  decaySec = 0.3
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(startFreq, time);
  osc.frequency.exponentialRampToValueAtTime(endFreq * 1.35, time + 0.055);
  osc.frequency.exponentialRampToValueAtTime(endFreq, time + decaySec);

  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(gainAmount, time + 0.005);
  gain.gain.setValueAtTime(gainAmount * 0.9, time + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + decaySec + 0.02);

  osc.connect(gain);
  gain.connect(drumBus);
  osc.start(time);
  osc.stop(time + decaySec + 0.03);

  // Warm chest punch harmonic
  const punchOsc = ctx.createOscillator();
  const punchGain = ctx.createGain();
  punchOsc.type = 'sine';
  punchOsc.frequency.setValueAtTime(startFreq * 1.45, time);
  punchOsc.frequency.exponentialRampToValueAtTime(64, time + 0.06);
  punchGain.gain.setValueAtTime(0.0001, time);
  punchGain.gain.linearRampToValueAtTime(gainAmount * 0.3, time + 0.003);
  punchGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.08);
  punchOsc.connect(punchGain);
  punchGain.connect(drumBus);
  punchOsc.start(time);
  punchOsc.stop(time + 0.085);

  // Soft beater skin thump (band-limited pink noise)
  const clickSrc = ctx.createBufferSource();
  clickSrc.buffer = pinkNoise;
  const clickFilter = ctx.createBiquadFilter();
  clickFilter.type = 'bandpass';
  clickFilter.frequency.setValueAtTime(380, time);
  clickFilter.Q.setValueAtTime(0.85, time);
  const clickGain = ctx.createGain();
  clickGain.gain.setValueAtTime(gainAmount * 0.2, time);
  clickGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.015);
  clickSrc.connect(clickFilter);
  clickFilter.connect(clickGain);
  clickGain.connect(drumBus);
  clickSrc.start(time);
  clickSrc.stop(time + 0.02);

  // Sidechain compression ducking
  if (duckDurationSec > 0.05) {
    sidechainBus.gain.cancelScheduledValues(time);
    sidechainBus.gain.setValueAtTime(0.88, time);
    sidechainBus.gain.linearRampToValueAtTime(0.26, time + 0.018);
    sidechainBus.gain.exponentialRampToValueAtTime(1.0, time + duckDurationSec);
  }
}

/**
 * Warm wooden rimshot / lounge percussion (used in Track 1 Deep Piano House).
 */
function scheduleWarmRimshot(
  ctx: AudioContext,
  drumBus: AudioNode,
  reverbSend: AudioNode,
  pinkNoise: AudioBuffer,
  time: number,
  gainAmount = 0.24
) {
  // Warm wood body resonant tone (two short damped sines)
  const body1 = ctx.createOscillator();
  const body2 = ctx.createOscillator();
  const bodyGain = ctx.createGain();

  body1.type = 'sine';
  body1.frequency.setValueAtTime(420, time);
  body1.frequency.exponentialRampToValueAtTime(290, time + 0.032);

  body2.type = 'triangle';
  body2.frequency.setValueAtTime(840, time);
  body2.frequency.exponentialRampToValueAtTime(510, time + 0.025);

  bodyGain.gain.setValueAtTime(0.0001, time);
  bodyGain.gain.linearRampToValueAtTime(gainAmount * 0.85, time + 0.002);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);

  body1.connect(bodyGain);
  body2.connect(bodyGain);
  bodyGain.connect(drumBus);
  bodyGain.connect(reverbSend);

  body1.start(time);
  body2.start(time);
  body1.stop(time + 0.05);
  body2.stop(time + 0.05);

  // Crisp wood click transient
  const noiseSrc = ctx.createBufferSource();
  noiseSrc.buffer = pinkNoise;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1650, time);
  bp.Q.setValueAtTime(1.4, time);
  const nGain = ctx.createGain();
  nGain.gain.setValueAtTime(gainAmount * 0.7, time);
  nGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.04);
  noiseSrc.connect(bp);
  bp.connect(nGain);
  nGain.connect(drumBus);
  nGain.connect(reverbSend);
  noiseSrc.start(time, (time * 0.73) % 1.2, 0.05);
}

/**
 * Acoustic-style punchy studio snare (used in Track 2 Breakbeat & Track 3 Cinematic).
 */
function scheduleAcousticStudioSnare(
  ctx: AudioContext,
  drumBus: AudioNode,
  reverbSend: AudioNode,
  pinkNoise: AudioBuffer,
  time: number,
  gainAmount = 0.3,
  isBigStadiumSnare = false
) {
  // Snare drum fundamental shell resonance
  const shell = ctx.createOscillator();
  const shellGain = ctx.createGain();
  shell.type = 'sine';
  shell.frequency.setValueAtTime(isBigStadiumSnare ? 195 : 215, time);
  shell.frequency.exponentialRampToValueAtTime(isBigStadiumSnare ? 120 : 145, time + 0.085);

  shellGain.gain.setValueAtTime(0.0001, time);
  shellGain.gain.linearRampToValueAtTime(gainAmount * 0.85, time + 0.003);
  shellGain.gain.exponentialRampToValueAtTime(0.0001, time + (isBigStadiumSnare ? 0.16 : 0.11));

  shell.connect(shellGain);
  shellGain.connect(drumBus);
  shell.start(time);
  shell.stop(time + 0.18);

  // Snare wire rattle (filtered pink noise)
  const wires = ctx.createBufferSource();
  wires.buffer = pinkNoise;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(isBigStadiumSnare ? 1450 : 1850, time);
  bp.Q.setValueAtTime(0.65, time);

  const wireGain = ctx.createGain();
  const wireDecay = isBigStadiumSnare ? 0.34 : 0.17;
  wireGain.gain.setValueAtTime(0.0001, time);
  wireGain.gain.linearRampToValueAtTime(gainAmount, time + 0.003);
  wireGain.gain.exponentialRampToValueAtTime(0.0001, time + wireDecay);

  wires.connect(bp);
  bp.connect(wireGain);
  wireGain.connect(drumBus);
  wireGain.connect(reverbSend);

  wires.start(time, (time * 1.13) % 1.1, wireDecay + 0.03);
}

/**
 * Brushed studio shaker / hi-hat using pink noise.
 */
function scheduleStudioShakerOrHat(
  ctx: AudioContext,
  drumBus: AudioNode,
  reverbSend: AudioNode,
  pinkNoise: AudioBuffer,
  time: number,
  isOpenOffbeat: boolean,
  gainAmount: number
) {
  const src = ctx.createBufferSource();
  src.buffer = pinkNoise;

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(isOpenOffbeat ? 5900 : 7200, time);
  bp.Q.setValueAtTime(isOpenOffbeat ? 0.75 : 1.1, time);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(10200, time);

  const gain = ctx.createGain();
  const attack = isOpenOffbeat ? 0.008 : 0.003;
  const decay = isOpenOffbeat ? 0.15 : 0.045;

  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(gainAmount, time + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + decay);

  src.connect(bp);
  bp.connect(lp);
  lp.connect(gain);
  gain.connect(drumBus);
  if (isOpenOffbeat) {
    gain.connect(reverbSend);
  }

  src.start(time, (time * 1.41) % 1.2, decay + 0.02);
}

/**
 * Deep, warm analog sub & low bass.
 */
function scheduleWarmSubBass(
  ctx: AudioContext,
  sidechainBus: AudioNode,
  time: number,
  midiNote: number,
  duration: number,
  gainAmount = 0.38,
  warmthCutoff = 320,
  glideFromMidi?: number
) {
  const targetFreq = midiToHz(midiNote);
  const startFreq = glideFromMidi ? midiToHz(glideFromMidi) : targetFreq;

  const subSin = ctx.createOscillator();
  const warmSaw = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  subSin.type = 'sine';
  subSin.frequency.setValueAtTime(startFreq, time);
  if (glideFromMidi) {
    subSin.frequency.exponentialRampToValueAtTime(targetFreq, time + 0.065);
  }

  warmSaw.type = 'sawtooth';
  warmSaw.frequency.setValueAtTime(startFreq * 1.002, time);
  if (glideFromMidi) {
    warmSaw.frequency.exponentialRampToValueAtTime(targetFreq * 1.002, time + 0.065);
  }

  filter.type = 'lowpass';
  filter.Q.setValueAtTime(0.85, time);
  filter.frequency.setValueAtTime(110, time);
  filter.frequency.exponentialRampToValueAtTime(warmthCutoff, time + 0.03);
  filter.frequency.exponentialRampToValueAtTime(120, time + duration);

  const sawGain = ctx.createGain();
  sawGain.gain.setValueAtTime(0.42, time);

  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(gainAmount, time + 0.015);
  gain.gain.setValueAtTime(gainAmount * 0.85, time + duration * 0.6);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

  subSin.connect(filter);
  warmSaw.connect(sawGain);
  sawGain.connect(filter);
  filter.connect(gain);
  gain.connect(sidechainBus);

  subSin.start(time);
  warmSaw.start(time);
  subSin.stop(time + duration + 0.025);
  warmSaw.stop(time + duration + 0.025);
}

/**
 * Warm Acoustic / Felt Grand Piano & Rhodes Chord (natural hammer attack + warm decay).
 */
function scheduleGrandPianoChord(
  ctx: AudioContext,
  sidechainBus: AudioNode,
  reverbSend: AudioNode,
  delaySend: AudioNode | null,
  time: number,
  midiNotes: number[],
  duration: number,
  gainAmount = 0.1
) {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(0.65, time);
  filter.frequency.setValueAtTime(2200, time);
  filter.frequency.exponentialRampToValueAtTime(540, time + duration);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(gainAmount, time + 0.01);
  env.gain.exponentialRampToValueAtTime(gainAmount * 0.42, time + 0.24);
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

  filter.connect(env);
  env.connect(sidechainBus);
  env.connect(reverbSend);
  if (delaySend) {
    env.connect(delaySend);
  }

  midiNotes.forEach((note, idx) => {
    const strummingOffset = idx * 0.007; // Subtle human piano chord roll (7ms per finger)
    const noteStart = time + strummingOffset;
    const freq = midiToHz(note);

    const fundamental = ctx.createOscillator();
    fundamental.type = 'sine';
    fundamental.frequency.setValueAtTime(freq, noteStart);

    const harmonic2 = ctx.createOscillator();
    harmonic2.type = 'triangle';
    harmonic2.frequency.setValueAtTime(freq * 2, noteStart);

    const harmonic3 = ctx.createOscillator();
    harmonic3.type = 'sine';
    harmonic3.frequency.setValueAtTime(freq * 3, noteStart);

    const h2Gain = ctx.createGain();
    h2Gain.gain.setValueAtTime(0.24, noteStart);
    h2Gain.gain.exponentialRampToValueAtTime(0.015, noteStart + 0.25);

    const h3Gain = ctx.createGain();
    h3Gain.gain.setValueAtTime(0.07, noteStart);
    h3Gain.gain.exponentialRampToValueAtTime(0.004, noteStart + 0.12);

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(((idx % 3) - 1) * 0.35, noteStart);
      fundamental.connect(panner);
      harmonic2.connect(h2Gain);
      h2Gain.connect(panner);
      harmonic3.connect(h3Gain);
      h3Gain.connect(panner);
      panner.connect(filter);
    } else {
      fundamental.connect(filter);
      harmonic2.connect(h2Gain);
      h2Gain.connect(filter);
      harmonic3.connect(h3Gain);
      h3Gain.connect(filter);
    }

    fundamental.start(noteStart);
    harmonic2.start(noteStart);
    harmonic3.start(noteStart);
    fundamental.stop(noteStart + duration + 0.04);
    harmonic2.stop(noteStart + duration + 0.04);
    harmonic3.stop(noteStart + duration + 0.04);
  });
}

/**
 * Lush stereo analog strings / brass / warm pad swell.
 */
function scheduleLushAnalogPadChord(
  ctx: AudioContext,
  sidechainBus: AudioNode,
  reverbSend: AudioNode,
  time: number,
  midiNotes: number[],
  duration: number,
  gainAmount = 0.095,
  filterCutoff = 1150,
  slowBrassAttack = false
) {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.setValueAtTime(0.75, time);
  const startCutoff = slowBrassAttack ? filterCutoff * 0.38 : filterCutoff * 0.65;
  filter.frequency.setValueAtTime(startCutoff, time);
  filter.frequency.linearRampToValueAtTime(filterCutoff, time + duration * 0.55);
  filter.frequency.linearRampToValueAtTime(filterCutoff * 0.72, time + duration);

  const env = ctx.createGain();
  const attackTime = slowBrassAttack
    ? Math.min(0.45, duration * 0.38)
    : Math.min(0.22, duration * 0.22);
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(gainAmount, time + attackTime);
  env.gain.setValueAtTime(gainAmount * 0.9, time + duration * 0.78);
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.16);

  filter.connect(env);
  env.connect(sidechainBus);
  env.connect(reverbSend);

  const detuneCents = [-12, 12];
  const pans = [-0.48, 0.48];

  midiNotes.forEach((note) => {
    const baseFreq = midiToHz(note);
    detuneCents.forEach((cents, vIdx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(baseFreq, time);
      osc.detune.setValueAtTime(cents, time);

      if (typeof ctx.createStereoPanner === 'function') {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(pans[vIdx], time);
        osc.connect(panner);
        panner.connect(filter);
      } else {
        osc.connect(filter);
      }

      osc.start(time);
      osc.stop(time + duration + 0.2);
    });
  });
}

/**
 * Warm muted funk-guitar / clavinet chord chop with stereo delay (used in Track 2 Breakbeat).
 */
function scheduleMutedFunkChordChop(
  ctx: AudioContext,
  sidechainBus: AudioNode,
  reverbSend: AudioNode,
  delaySend: AudioNode,
  time: number,
  midiNotes: number[],
  duration: number,
  gainAmount = 0.095
) {
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(1150, time);
  bp.frequency.exponentialRampToValueAtTime(680, time + duration);
  bp.Q.setValueAtTime(1.15, time);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(gainAmount, time + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, time + duration);

  bp.connect(env);
  env.connect(sidechainBus);
  env.connect(reverbSend);
  env.connect(delaySend);

  midiNotes.forEach((note, idx) => {
    const osc = ctx.createOscillator();
    osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(midiToHz(note), time + idx * 0.004);
    osc.connect(bp);
    osc.start(time + idx * 0.004);
    osc.stop(time + duration + 0.03);
  });
}

/**
 * Starts the selected studio-grade commercial electronic soundtrack.
 */
export function startPromoTechnoTrack(
  durationMs: number,
  captureStreamForRecording: boolean,
  trackId: ElectronicTrackId = 'techno'
): TechnoAudioSession {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

  if (!AudioCtx) {
    return { stream: null, stop: () => {} };
  }

  const bpm = getTrackBpm(trackId);
  const ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    void ctx.resume();
  }

  const totalSec = durationMs / 1000;
  const start = ctx.currentTime + 0.025;
  const beatSec = 60 / bpm;
  const stepSec = beatSec / 4; // 16th note

  // =========================================================================
  // STUDIO MASTERING & EFFECTS CHAIN
  // =========================================================================
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-14, start);
  compressor.knee.setValueAtTime(14, start);
  compressor.ratio.setValueAtTime(3.6, start);
  compressor.attack.setValueAtTime(0.005, start);
  compressor.release.setValueAtTime(0.18, start);

  const tapeSaturator = ctx.createWaveShaper();
  tapeSaturator.curve = createWarmSaturationCurve();
  tapeSaturator.oversample = '2x';

  const masterWarmthFilter = ctx.createBiquadFilter();
  masterWarmthFilter.type = 'highshelf';
  masterWarmthFilter.frequency.setValueAtTime(7000, start);
  masterWarmthFilter.gain.setValueAtTime(-3.8, start);

  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.85, start);

  const drumBus = ctx.createGain();
  drumBus.gain.setValueAtTime(0.96, start);

  const sidechainBus = ctx.createGain();
  sidechainBus.gain.setValueAtTime(1.0, start);

  const reverbConvolver = ctx.createConvolver();
  reverbConvolver.buffer = createStudioReverbImpulse(ctx, 2.2);
  const reverbWetGain = ctx.createGain();
  reverbWetGain.gain.setValueAtTime(trackId === 'cyber_drive' ? 0.42 : 0.34, start);

  const delayNode = ctx.createDelay(1.5);
  delayNode.delayTime.setValueAtTime(stepSec * 3, start); // Dotted-8th stereo delay
  const delayFilter = ctx.createBiquadFilter();
  delayFilter.type = 'lowpass';
  delayFilter.frequency.setValueAtTime(1450, start);
  const delayFeedback = ctx.createGain();
  delayFeedback.gain.setValueAtTime(0.35, start);
  const delayWetGain = ctx.createGain();
  delayWetGain.gain.setValueAtTime(0.26, start);

  delayNode.connect(delayFilter);
  delayFilter.connect(delayFeedback);
  delayFeedback.connect(delayNode);
  delayFilter.connect(delayWetGain);
  delayWetGain.connect(reverbConvolver);

  drumBus.connect(tapeSaturator);
  sidechainBus.connect(tapeSaturator);
  reverbConvolver.connect(reverbWetGain);
  reverbWetGain.connect(tapeSaturator);
  delayWetGain.connect(tapeSaturator);

  tapeSaturator.connect(masterWarmthFilter);
  masterWarmthFilter.connect(compressor);
  compressor.connect(masterGain);
  masterGain.connect(ctx.destination);

  let streamDest: MediaStreamAudioDestinationNode | null = null;
  if (captureStreamForRecording && typeof ctx.createMediaStreamDestination === 'function') {
    streamDest = ctx.createMediaStreamDestination();
    masterGain.connect(streamDest);
  }

  // Continuous carrier oscillator so MediaRecorder keeps uninterrupted audio frames
  const carrierOsc = ctx.createOscillator();
  const carrierGain = ctx.createGain();
  carrierOsc.type = 'sine';
  carrierOsc.frequency.setValueAtTime(35, start);
  carrierGain.gain.setValueAtTime(0.00015, start);
  carrierOsc.connect(carrierGain);
  carrierGain.connect(masterGain);
  carrierOsc.start(start);

  const pinkNoise = createPinkNoiseBuffer(ctx, 2.0);
  const maxDurationSec = totalSec + 2.5;

  let nextStep = 0;
  let nextStepTime = start;
  let stopped = false;
  let finalImpactTriggered = false;

  const scheduleSingleStep = (step: number, t: number) => {
    const elapsedSec = step * stepSec;
    if (elapsedSec > maxDurationSec) return;

    const blackoutStartSec = Math.max(19.0, totalSec - 1.45);

    // Final deep cinematic impact when camera zooms into black screen ("... espero tu llamado")
    if (elapsedSec >= blackoutStartSec) {
      if (!finalImpactTriggered) {
        finalImpactTriggered = true;
        scheduleStudioKick(ctx, drumBus, sidechainBus, pinkNoise, t, beatSec * 1.8, 0.98, 118, 32, 0.45);
        const finalVoicing =
          trackId === 'techno'
            ? [38, 50, 57, 60, 64, 69] // Dm9
            : trackId === 'progressive'
              ? [41, 53, 56, 60, 63, 67] // Fm9
              : [36, 48, 55, 60, 63, 67]; // Cm9
        scheduleWarmSubBass(ctx, sidechainBus, t, finalVoicing[0], 2.0, 0.44, 260);
        scheduleLushAnalogPadChord(
          ctx,
          sidechainBus,
          reverbConvolver,
          t,
          finalVoicing.slice(1),
          2.1,
          0.11,
          1250,
          true
        );
        scheduleGrandPianoChord(
          ctx,
          sidechainBus,
          reverbConvolver,
          delayNode,
          t + 0.02,
          finalVoicing.slice(2),
          1.9,
          0.1
        );
      }
      return;
    }

    const barIdx = Math.floor(step / 16);
    const stepInBar = step % 16;
    const chordIdx = barIdx % 4;

    // =======================================================================
    // TRACK 1: DEEP PIANO HOUSE (118 BPM, D Minor: Dm9 -> Bbmaj7 -> Gm9 -> A7sus4)
    // Luxury European automotive commercial: warm Grand Piano + wooden Rimshot + offbeat Sub
    // =======================================================================
    if (trackId === 'techno') {
      const subRoots = [38, 34, 31, 33]; // D2, Bb1, G1, A1
      const pianoChords = [
        [50, 57, 60, 64, 69], // Dm9
        [46, 53, 57, 62, 65], // Bbmaj7
        [50, 53, 58, 62, 67], // Gm9
        [49, 55, 57, 62, 64], // A7sus4/9
      ];

      const rootMidi = subRoots[chordIdx];
      const voicing = pianoChords[chordIdx];

      // 1) Smooth 4-on-the-floor deep house kick
      if (stepInBar % 4 === 0) {
        scheduleStudioKick(ctx, drumBus, sidechainBus, pinkNoise, t, beatSec * 0.85, 0.84, 108, 35, 0.28);
      }

      // 2) Warm wooden lounge rimshot on beats 2 & 4 (with subtle ghost rimshot on bar 2 step 15)
      if (stepInBar === 4 || stepInBar === 12) {
        scheduleWarmRimshot(ctx, drumBus, reverbConvolver, pinkNoise, t, 0.26);
      } else if (stepInBar === 15 && barIdx % 2 === 1) {
        scheduleWarmRimshot(ctx, drumBus, reverbConvolver, pinkNoise, t, 0.14);
      }

      // 3) Silky offbeat brushed shaker
      if (stepInBar % 4 === 2) {
        scheduleStudioShakerOrHat(ctx, drumBus, reverbConvolver, pinkNoise, t, true, 0.14);
      } else if (stepInBar % 2 === 1) {
        scheduleStudioShakerOrHat(ctx, drumBus, reverbConvolver, pinkNoise, t, false, 0.055);
      }

      // 4) Classic House Grand Piano chord progression (steps 0, 3, 6, 10, 14)
      if (
        stepInBar === 0 ||
        stepInBar === 3 ||
        stepInBar === 6 ||
        stepInBar === 10 ||
        stepInBar === 14
      ) {
        const dur = stepInBar === 0 || stepInBar === 6 ? stepSec * 3.8 : stepSec * 2.5;
        scheduleGrandPianoChord(
          ctx,
          sidechainBus,
          reverbConvolver,
          delayNode,
          t,
          voicing,
          dur,
          stepInBar === 0 ? 0.115 : 0.095
        );
      }

      // 5) Deep offbeat warm Moog sub-bass (steps 2, 6, 10, 14)
      if (stepInBar % 4 === 2) {
        scheduleWarmSubBass(ctx, sidechainBus, t, rootMidi, stepSec * 2.4, 0.39, 310);
      }

      // 6) Warm background analog pad bed
      if (stepInBar === 0) {
        scheduleLushAnalogPadChord(
          ctx,
          sidechainBus,
          reverbConvolver,
          t,
          voicing.slice(1),
          stepSec * 16,
          0.075,
          1050,
          false
        );
      }
    }

    // =======================================================================
    // TRACK 2: BREAKBEAT MODERNO (130 BPM, F Minor: Fm9 -> Dbmaj7 -> Ebmaj7 -> Cm9)
    // Dynamic syncopated breakbeat (non-4x4 kick!), punchy studio snare, gliding Reese bass,
    // and stereo-delayed funk chord chops.
    // =======================================================================
    else if (trackId === 'progressive') {
      const subRoots = [29, 37, 39, 36]; // F1, Db2, Eb2, C2
      const prevSubRoots = [36, 29, 37, 39];
      const funkChords = [
        [53, 56, 60, 63, 67], // Fm9
        [53, 56, 60, 65, 68], // Dbmaj7
        [55, 58, 63, 67, 70], // Ebmaj7
        [55, 58, 60, 63, 67], // Cm9
      ];

      const rootMidi = subRoots[chordIdx];
      const prevRootMidi = prevSubRoots[chordIdx];
      const voicing = funkChords[chordIdx];

      // 1) Syncopated Breakbeat Kick Pattern (steps 0, 6, 10 — NOT four-on-the-floor!)
      if (stepInBar === 0 || stepInBar === 6 || stepInBar === 10) {
        scheduleStudioKick(
          ctx,
          drumBus,
          sidechainBus,
          pinkNoise,
          t,
          beatSec * 0.65,
          0.88,
          122,
          36,
          0.24
        );
      } else if (stepInBar === 2 && barIdx % 2 === 1) {
        scheduleStudioKick(
          ctx,
          drumBus,
          sidechainBus,
          pinkNoise,
          t,
          beatSec * 0.45,
          0.62,
          115,
          36,
          0.2
        );
      }

      // 2) Crisp Acoustic-Style Studio Snare on beats 2 & 4 (steps 4, 12) + breakbeat ghost snare on 7 & 15
      if (stepInBar === 4 || stepInBar === 12) {
        scheduleAcousticStudioSnare(ctx, drumBus, reverbConvolver, pinkNoise, t, 0.32, false);
      } else if (stepInBar === 7 || (stepInBar === 15 && barIdx % 2 === 0)) {
        scheduleAcousticStudioSnare(ctx, drumBus, reverbConvolver, pinkNoise, t, 0.14, false);
      }

      // 3) Fast crisp breakbeat hi-hat pattern
      scheduleStudioShakerOrHat(
        ctx,
        drumBus,
        reverbConvolver,
        pinkNoise,
        t,
        stepInBar === 2 || stepInBar === 14,
        stepInBar % 2 === 0 ? 0.11 : 0.055
      );

      // 4) Deep gliding Reese sub-bass (long sustained gliding bass notes on steps 0, 6, 10)
      if (stepInBar === 0) {
        scheduleWarmSubBass(
          ctx,
          sidechainBus,
          t,
          rootMidi,
          stepSec * 5.8,
          0.42,
          440,
          prevRootMidi
        );
      } else if (stepInBar === 6) {
        scheduleWarmSubBass(ctx, sidechainBus, t, rootMidi, stepSec * 3.8, 0.38, 410);
      } else if (stepInBar === 10) {
        scheduleWarmSubBass(
          ctx,
          sidechainBus,
          t,
          rootMidi + 12,
          stepSec * 5.5,
          0.35,
          480,
          rootMidi
        );
      }

      // 5) Rhythmic muted funk chord chops feeding the dotted-8th stereo delay (steps 2, 4, 9, 12)
      if (stepInBar === 2 || stepInBar === 4 || stepInBar === 9 || stepInBar === 12) {
        scheduleMutedFunkChordChop(
          ctx,
          sidechainBus,
          reverbConvolver,
          delayNode,
          t,
          voicing,
          stepSec * 1.65,
          0.11
        );
      }
    }

    // =======================================================================
    // TRACK 3: ÉPICO CINEMÁTICO (104 BPM Half-Time Stadium Stomp, C Minor: Cm -> Ab -> Fm -> G)
    // Massive stadium half-time drums (snare on beat 3 / step 8), driving 8th-note low analog bass,
    // and soaring orchestral analog brass/string swells.
    // =======================================================================
    else {
      const subRoots = [36, 32, 29, 31]; // C2, Ab1, F1, G1
      const brassChords = [
        [48, 55, 60, 63, 67], // Cm
        [44, 51, 56, 60, 63], // Abmaj
        [41, 48, 53, 56, 60], // Fm
        [43, 50, 55, 59, 62], // G
      ];

      const rootMidi = subRoots[chordIdx];
      const voicing = brassChords[chordIdx];

      // 1) Heavy Half-Time Stadium Kick (Beat 1 = step 0, Beat 2-and = step 6, Beat 3-and = step 10)
      if (stepInBar === 0 || stepInBar === 10 || (stepInBar === 6 && barIdx % 2 === 1)) {
        scheduleStudioKick(
          ctx,
          drumBus,
          sidechainBus,
          pinkNoise,
          t,
          beatSec * 0.9,
          0.92,
          125,
          32,
          0.38
        );
      }

      // 2) Massive Reverberant Stadium Snare on Beat 3 (step 8) + dramatic tom/snare fill on step 14 & 15 of bar 2/4
      if (stepInBar === 8) {
        scheduleAcousticStudioSnare(ctx, drumBus, reverbConvolver, pinkNoise, t, 0.38, true);
      } else if (barIdx % 2 === 1 && (stepInBar === 14 || stepInBar === 15)) {
        scheduleAcousticStudioSnare(ctx, drumBus, reverbConvolver, pinkNoise, t, 0.24, true);
      }

      // 3) Slow heavy tambourine/shaker pulse on 8th notes
      if (stepInBar % 2 === 0) {
        scheduleStudioShakerOrHat(
          ctx,
          drumBus,
          reverbConvolver,
          pinkNoise,
          t,
          stepInBar === 8,
          stepInBar === 8 ? 0.16 : 0.08
        );
      }

      // 4) Driving 8th-note warm analog bass pulse (every even step)
      if (stepInBar % 2 === 0) {
        const accent = stepInBar === 0 || stepInBar === 8;
        scheduleWarmSubBass(
          ctx,
          sidechainBus,
          t,
          rootMidi,
          stepSec * 1.85,
          accent ? 0.42 : 0.34,
          accent ? 440 : 320
        );
      }

      // 5) Soaring warm orchestral brass & string swell across each bar
      if (stepInBar === 0) {
        scheduleLushAnalogPadChord(
          ctx,
          sidechainBus,
          reverbConvolver,
          t,
          voicing,
          stepSec * 16,
          0.125,
          1450,
          true
        );
      }

      // 6) Dramatic low-register Grand Piano chord impact on step 0 and step 8
      if (stepInBar === 0 || stepInBar === 8) {
        scheduleGrandPianoChord(
          ctx,
          sidechainBus,
          reverbConvolver,
          null,
          t,
          voicing,
          stepSec * 7.5,
          0.11
        );
      }
    }
  };

  const pumpLookahead = () => {
    if (stopped) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const horizon = ctx.currentTime + 0.24;
    while (nextStepTime < horizon) {
      scheduleSingleStep(nextStep, nextStepTime);
      nextStep += 1;
      nextStepTime += stepSec;
      if (nextStep * stepSec > maxDurationSec) {
        break;
      }
    }
  };

  pumpLookahead();
  const intervalId = window.setInterval(pumpLookahead, 35);

  return {
    stream: streamDest ? streamDest.stream : null,
    stop: () => {
      if (stopped) return;
      stopped = true;
      window.clearInterval(intervalId);
      try {
        masterGain.gain.cancelScheduledValues(ctx.currentTime);
        masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.045);
        window.setTimeout(() => {
          try {
            carrierOsc.stop();
          } catch {
            // ignore
          }
          void ctx.close().catch(() => {});
        }, 180);
      } catch {
        void ctx.close().catch(() => {});
      }
    },
  };
}

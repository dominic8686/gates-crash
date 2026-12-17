'use strict';

const ArcadeAudio = (() => {
  // Offsets and lengths in seconds in the dry, mono effects bank.
  const cues = {
    jump: [0, .18], recovery: [.211995, .40], land: [.643991, .13],
    dodge: [.805986, .20], swing: [1.037982, .12], hit: [1.189977, .17],
    heavy: [1.391973, .31], shield: [1.733968, .24], break: [2.005964, .47],
    grab: [2.507959, .15], throw: [2.689955, .31], blast: [3.03195, .27],
    ledge: [3.333946, .15], ko: [3.515941, .91], win: [4.457937, 1.26],
    lose: [5.749932, 1.12], draw: [6.901927, .96]
  };
  const assets = {score: 'interrupt-vector.mp3', bank: 'arcade-cues.wav'};
  const buffers = {}, pending = {}, retryAt = {}, lastEffect = {};
  const root = new URL('assets/audio/', document.currentScript.src);
  let context, musicBus, effectBus, duckBus;
  let music = .46, effects = .78, playing = false;
  let scoreNode, scoreStart = 0, offset = 0;
  let voices = 0;

  function setGain(node, value) {
    node.gain.setTargetAtTime(value, context.currentTime, .02);
  }

  function levels(musicFraction, effectFraction) {
    if (Number.isFinite(musicFraction)) music = Math.min(1, Math.max(0, musicFraction));
    if (Number.isFinite(effectFraction)) effects = Math.min(1, Math.max(0, effectFraction));
    if (context) {
      setGain(musicBus, music);
      setGain(effectBus, effects);
    }
  }

  function reconcileScore() {
    if (!context || !buffers.score) return;
    if (playing && !scoreNode && context.state === 'running') {
      scoreNode = context.createBufferSource();
      scoreNode.buffer = buffers.score;
      scoreNode.loop = true;
      scoreNode.connect(duckBus);
      scoreStart = context.currentTime;
      scoreNode.start(0, offset);
    } else if (!playing && scoreNode) {
      offset = (offset + context.currentTime - scoreStart) % buffers.score.duration;
      scoreNode.stop();
      scoreNode.disconnect();
      scoreNode = null;
    }
  }

  function loadAsset(key) {
    if (buffers[key]) return Promise.resolve();
    if (pending[key]) return pending[key];
    if (Date.now() < (retryAt[key] || 0)) return Promise.resolve();
    pending[key] = fetch(new URL(assets[key], root))
      .then(response => {
        if (!response.ok) throw new Error('Audio asset unavailable');
        return response.arrayBuffer();
      })
      .then(data => context.decodeAudioData(data))
      .then(buffer => { buffers[key] = buffer; reconcileScore(); })
      .catch(() => { retryAt[key] = Date.now() + 3000; })
      .finally(() => { delete pending[key]; });
    return pending[key];
  }

  // Call from Start, a keyboard press, or another user gesture to unlock audio.
  function start() {
    if (!context) {
      const Constructor = window.AudioContext || window.webkitAudioContext;
      if (!Constructor) return;
      try { context = new Constructor(); } catch { return; }
      const master = context.createDynamicsCompressor();
      master.threshold.value = -9;
      master.ratio.value = 4;
      master.knee.value = 6;
      master.attack.value = .003;
      master.release.value = .13;
      musicBus = context.createGain();
      effectBus = context.createGain();
      duckBus = context.createGain();
      musicBus.gain.value = music;
      effectBus.gain.value = effects;
      duckBus.connect(musicBus);
      musicBus.connect(master);
      effectBus.connect(master);
      master.connect(context.destination);
      context.addEventListener('statechange', reconcileScore);
    }
    if (context.state === 'suspended' || context.state === 'interrupted') {
      context.resume().then(reconcileScore).catch(() => {});
    }
    if (buffers.score && buffers.bank) return;
    return Promise.all([loadAsset('bank'), loadAsset('score')]);
  }

  // Call with match && !paused. The score resumes at its previous beat.
  function sync(isPlaying) {
    const next = Boolean(isPlaying) && !document.hidden;
    if (playing === next) return;
    playing = next;
    reconcileScore();
  }

  function effect(name) {
    if (!context || !buffers.bank || !effects || document.hidden || context.state !== 'running') return;
    const cue = cues[name];
    if (!cue || voices >= 18) return;
    const now = context.currentTime;
    const cooldown = name === 'land' ? .08 : .022;
    if (now - (lastEffect[name] ?? -Infinity) < cooldown) return;
    lastEffect[name] = now;
    const node = context.createBufferSource();
    node.buffer = buffers.bank;
    node.connect(effectBus);
    node.onended = () => { voices--; node.disconnect(); };
    voices++;
    node.start(now, cue[0], cue[1]);
    if (name === 'ko' || name === 'heavy' || name === 'break') {
      const gain = duckBus.gain;
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(name === 'ko' ? .35 : .65, now, .012);
      gain.setTargetAtTime(1, now + (name === 'ko' ? .38 : .09), .075);
    }
  }

  window.addEventListener('blur', () => sync(false));
  document.addEventListener('visibilitychange', () => { if (document.hidden) sync(false); });
  function countIn(go) {
    if (!context || !effects || document.hidden) return;
    const now=context.currentTime, tone=context.createOscillator(), envelope=context.createGain();
    const length=go?.23:.09;
    tone.type='triangle';tone.frequency.value=go?880:440;
    envelope.gain.setValueAtTime(.0001,now);
    envelope.gain.exponentialRampToValueAtTime(.2,now+.006);
    envelope.gain.exponentialRampToValueAtTime(.0001,now+length);
    tone.connect(envelope);envelope.connect(effectBus);
    tone.onended=()=>{tone.disconnect();envelope.disconnect();};
    tone.start(now);tone.stop(now+length);
  }
  // A short synthesised blip through the effects bus: coins, dashes, alerts. `to` sweeps the pitch.
  function tone(frequency, length = .08, type = 'square', volume = .05, to) {
    if (!context || !effects || document.hidden || context.state !== 'running' || voices >= 18) return;
    const now = context.currentTime, osc = context.createOscillator(), envelope = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, now + length);
    envelope.gain.setValueAtTime(volume, now);
    envelope.gain.exponentialRampToValueAtTime(.0001, now + length);
    osc.connect(envelope); envelope.connect(effectBus);
    osc.onended = () => { voices--; osc.disconnect(); envelope.disconnect(); };
    voices++;
    osc.start(now); osc.stop(now + length);
  }
  return {start, sync, effect, levels, countIn, tone};
})();

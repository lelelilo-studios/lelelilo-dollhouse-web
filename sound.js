let node = null, context = null, starting = false;
const build = () => `?v=${window.__lelelilo_build || ''}`;
let prepared = null;
const prepare = () => prepared ||= (async () => {
  const r = await fetch('sound.wasm' + build());
  if (!r.ok) throw new Error('sound.wasm: ' + r.status);
  const code = await r.arrayBuffer();
  const memory = await new Promise(done => {
    try {
      const w = new Worker('sound-worklet.js' + build());
      w.onmessage = e => { done(e.data); w.terminate(); };
      w.onerror = e => { e.preventDefault(); done(null); w.terminate(); };
      w.postMessage(code);
    } catch { done(null); }
  });
  return { code, memory };
})();
addEventListener('lelelilo-down', () => prepare().catch(() => { prepared = null; }));
const lasting = new Map();
const lasts = what => what === 2 || what === 3 || what === 4 || what === 5 || what === 8;
const waiting = [], seen = new Set();
const give = (index, pcm) => { if (node) node.port.postMessage({ voice: index, pcm }, [pcm.buffer]); else waiting.push([index, pcm]); };
async function start() {
  if (context) { if (context.state !== 'running' && !hidden()) context.resume().catch(() => {}); return; }
  if (starting) return;
  starting = true;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx({ sampleRate: 48000, latencyHint: 'interactive' });
    ctx.resume().catch(() => {});
    context = ctx;
    const [{ code, memory }] = await Promise.all([prepare(), ctx.audioWorklet.addModule('sound-worklet.js' + build())]);
    const made = new AudioWorkletNode(ctx, 'lelelilo-sound', { numberOfInputs: 0, outputChannelCount: [2] });
    made.onprocessorerror = () => { node = null; };
    made.port.postMessage({ code, memory }, memory ? [memory] : []);
    made.connect(ctx.destination);
    node = made;
    if (lasting.size) node.port.postMessage(Float32Array.from([...lasting.values()].flat()));
    for (const [index, pcm] of waiting.splice(0)) give(index, pcm);
    dispatchEvent(new Event('lelelilo-sound-ready'));
  } catch (e) { console.warn('no sound: ' + e.message); prepared = null; }
}
for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(type, start, { passive: true });
const hidden = () => document.visibilityState !== 'visible';
const pause = on => { if (node) node.port.postMessage(new Float32Array([7, on ? 1 : 0, 0, 0, 0])); };
document.addEventListener('visibilitychange', () => {
  if (!context) return;
  if (hidden()) {
    pause(true);
    setTimeout(() => { if (hidden()) context.suspend().catch(() => {}); }, 160);
  } else context.resume().then(() => pause(false)).catch(() => {});
});
window.__lelelilo_sound = asks => {
  for (let i = 0; i + 4 < asks.length; i += 5) {
    if (lasts(asks[i])) lasting.set(asks[i], [...asks.subarray(i, i + 5)]);
  }
  if (node) node.port.postMessage(asks, [asks.buffer]);
};
window.__lelelilo_buzz = ms => {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  try { navigator.vibrate?.(ms); } catch {  }
};
window.__lelelilo_voice = async (index, bytes) => {
  try {
    const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const copy = ArrayBuffer.isView(bytes) ? bytes.slice().buffer : bytes.slice(0);
    const sound = await new Offline(1, 1, 48000).decodeAudioData(copy);
    give(index, new Float32Array(sound.getChannelData(0)));
    return true;
  } catch { return false; }
};
window.__lelelilo_voices_load = async list => {
  for (const { index, url } of list || []) {
    if (seen.has(index)) continue;
    seen.add(index);
    try {
      const r = await fetch(url);
      if (r.ok) await window.__lelelilo_voice(index, await r.arrayBuffer());
    } catch {  }
  }
};
addEventListener('load', () => window.__lelelilo_voices_load(window.__lelelilo_voices));

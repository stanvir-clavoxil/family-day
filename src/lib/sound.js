// Raffle sounds, made by scripts/make-sound.py. count.mp3 is a 4.5 second countdown that runs into the reveal; loop.mp3 is the beat after it.
export const COUNTS = 6; export const BEAT = 750; const REVEAL = (COUNTS * BEAT) / 1000; const LOOP = 12;
const file = (n) => `${import.meta.env.BASE_URL}sound/${n}.mp3`; const raw = {}, buf = {}; let ctx, out, beat, playing = [], turn = 0, muted = false;
export function load() { for (const n of ['count', 'loop']) raw[n] ??= fetch(file(n)).then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).catch(() => { delete raw[n]; return null; }); }
async function ready() {
  if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = muted ? 0 : 1; const limit = new DynamicsCompressorNode(ctx, { threshold: -5, knee: 3, ratio: 20, attack: 0.002, release: 0.12 }); out.connect(limit).connect(ctx.destination); }
  if (ctx.state !== 'running') await ctx.resume(); load();
  for (const n of ['count', 'loop']) if (!buf[n]) { const b = await raw[n]; if (!b) throw new Error('no_sound'); buf[n] ??= await ctx.decodeAudioData(b.slice(0)); }
}
function halt() { turn++; if (!ctx) return; const t = ctx.currentTime; playing.forEach(({ src, gain }) => { gain.gain.cancelScheduledValues(t); gain.gain.setTargetAtTime(0, t, 0.02); try { src.stop(t + 0.15); } catch { /* already stopped */ } }); playing = []; beat = null; }
function start(name, at, offset, volume) { const src = ctx.createBufferSource(); const gain = ctx.createGain(); src.buffer = buf[name]; gain.gain.value = volume; src.connect(gain).connect(out); if (name === 'loop') { src.loop = true; src.loopStart = 0.1; src.loopEnd = 0.1 + LOOP; } src.start(at, offset); const p = { src, gain }; playing.push(p); return p; }
// The draw must go on without sound, so problems here are never shown or thrown.
async function play(from) {
  halt(); const mine = turn; const t0 = performance.now(); try { await ready(); } catch { return; } if (mine !== turn) return;
  const pos = from + (performance.now() - t0) / 1000; if (pos > REVEAL + 1) return; const now = ctx.currentTime + 0.01; start('count', now, pos, 1); beat = start('loop', now + Math.max(0, REVEAL - pos), Math.max(0, pos - REVEAL), 0.5);
}
export const countdown = () => play(0); export const reveal = () => play(REVEAL); export const stop = halt;
export function fade(seconds) { if (!beat || !ctx) return; const { src, gain } = beat; beat = null; const t = ctx.currentTime; gain.gain.setTargetAtTime(0, t, seconds / 3); try { src.stop(t + seconds * 1.6); } catch { /* already stopped */ } }
export function mute(on) { muted = on; if (ctx) out.gain.setTargetAtTime(on ? 0 : 1, ctx.currentTime, 0.03); }
export const state = () => ({ running: ctx?.state === 'running', playing: playing.length, beat: !!beat, muted });

let ctx: AudioContext | null = null;

/** Los navegadores solo permiten audio después de un gesto del usuario. */
export function habilitarSonido() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    ctx = null;
  }
}

/** Timbre sintetizado: parciales metálicos con caída exponencial. */
export function sonarTimbre() {
  if (!ctx) return;
  const t = ctx.currentTime;
  for (const [f, vol, dur] of [[2093, 0.35, 1.4], [3136, 0.18, 0.9], [5274, 0.1, 0.5], [1047, 0.08, 0.6]]) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = f;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur);
  }
}

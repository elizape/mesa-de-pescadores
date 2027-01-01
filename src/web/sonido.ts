import { ESPERA_REACCION_MS, type TipoReaccion } from '../server/protocolo';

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

const EXTENSIONES = ['mp3', 'ogg', 'm4a', 'wav'];
const cargados = new Map<TipoReaccion, Promise<AudioBuffer | null>>();
const PROVISORIOS: Record<TipoReaccion, number[]> = {
  risa: [520, 660, 520, 660],
  malvada: [220, 196, 165, 131],
  mate: [180, 240],
  bobo: [392, 262],
};

async function cargar(c: AudioContext, tipo: TipoReaccion) {
  for (const ext of EXTENSIONES) {
    try {
      const r = await fetch(`/sonidos/${tipo}.${ext}`);
      if (r.ok) return await c.decodeAudioData(await r.arrayBuffer());
    } catch { /* se prueba la extensión siguiente */ }
  }
  return null;
}

/** Usa el archivo de public/sonidos; si no está, unas notas provisorias. */
export async function sonarReaccion(tipo: TipoReaccion) {
  const c = ctx;
  if (!c) return;
  if (!cargados.has(tipo)) cargados.set(tipo, cargar(c, tipo));
  const audio = await cargados.get(tipo)!;
  const t = c.currentTime;
  if (audio) {
    const fuente = c.createBufferSource();
    fuente.buffer = audio;
    fuente.connect(c.destination);
    fuente.start(t);
    fuente.stop(t + Math.min(audio.duration, ESPERA_REACCION_MS / 1000));
    return;
  }
  PROVISORIOS[tipo].forEach((f, i) => {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'triangle';
    o.frequency.value = f;
    g.gain.setValueAtTime(0.2, t + i * 0.13);
    g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.13 + 0.12);
    o.connect(g).connect(c.destination);
    o.start(t + i * 0.13);
    o.stop(t + i * 0.13 + 0.12);
  });
}

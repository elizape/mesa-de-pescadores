import type { Evento } from '../reglas/partida';
import { ESPERA_REACCION_MS, type TipoReaccion } from './protocolo';

export function puedeReaccionar(ultima: number | undefined, ahora: number) {
  return ultima === undefined || ahora - ultima >= ESPERA_REACCION_MS;
}

export interface ReaccionBot {
  id: string;
  tipo: TipoReaccion;
  ms: number;
}

/** Qué bot reacciona ante algo que pasó en la mesa, y con qué. */
export function reaccionesDeBots(
  e: Evento,
  miembros: { id: string; bot: boolean }[],
  azar: () => number = Math.random,
): ReaccionBot[] {
  const bots = miembros.filter((m) => m.bot);
  const uno = <T>(l: T[]) => l[Math.floor(azar() * l.length)];
  const con = (id: string, tipos: TipoReaccion[]) => ({ id, tipo: uno(tipos), ms: 700 + azar() * 900 });

  if (e.tipo === 'fin') {
    return bots.filter((b) => e.ganadores.includes(b.id)).map((b) => con(b.id, ['malvada', 'risa']));
  }
  if (e.tipo === 'premio') {
    if (bots.some((b) => b.id === e.id)) return azar() < 0.6 ? [con(e.id, ['malvada', 'risa', 'mate'])] : [];
    return bots.length && azar() < 0.25 ? [con(uno(bots).id, ['bobo', 'mate'])] : [];
  }
  if (e.tipo === 'falta') {
    const otros = bots.filter((b) => b.id !== e.id);
    return otros.length && azar() < 0.6 ? [con(uno(otros).id, ['risa', 'malvada', 'bobo'])] : [];
  }
  return [];
}

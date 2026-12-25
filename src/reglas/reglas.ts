import { CARACTERISTICAS, Caracteristica, Carta, Valor } from './tipos';

export type Azar = () => number;
const NOMBRES = Object.keys(CARACTERISTICAS) as Caracteristica[];

export function mazo(): Carta[] {
  const cartas: Carta[] = [];
  for (const tam of CARACTERISTICAS.tam)
    for (const color of CARACTERISTICAS.color)
      for (const cant of CARACTERISTICAS.cant)
        for (const nac of CARACTERISTICAS.nac) cartas.push({ tam, color, cant, nac });
  return cartas;
}

export function mezclar<T>(lista: T[], azar: Azar = Math.random): T[] {
  const r = [...lista];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

export function repartir(jugadores: number, azar: Azar = Math.random) {
  const cartas = mezclar(mazo(), azar);
  const porJugador = Math.floor(cartas.length / jugadores);
  const pilones = Array.from({ length: jugadores }, (_, i) =>
    cartas.slice(i * porJugador, (i + 1) * porJugador));
  return { pilones, descartadas: cartas.length - porJugador * jugadores };
}

/** Valores compartidos por las tres cartas. */
export function comunes(c: Carta[]): Valor[] {
  if (c.length < 3) return [];
  return NOMBRES.filter((k) => c.every((x) => x[k] === c[0][k])).map((k) => `${k}:${c[0][k]}`);
}

export function sumaSiete(c: Carta[]): boolean {
  if (c.length < 3) return false;
  return c.reduce((s, x) => s + CARACTERISTICAS.cant.indexOf(x.cant) + 1, 0) === 7;
}

export interface Reclamo {
  valores: Valor[];
  siete: boolean;
}

export type Resultado = { gana: false } | { gana: true; nivel: 1 | 2 | 3 };

/** Cualquier marca falsa (o no marcar nada) es falta. */
export function validar(reclamo: Reclamo, visibles: Carta[]): Resultado {
  const ciertos = comunes(visibles);
  const valores = [...new Set(reclamo.valores)];
  if (!valores.length && !reclamo.siete) return { gana: false };
  if (valores.some((v) => !ciertos.includes(v))) return { gana: false };
  if (reclamo.siete && !sumaSiete(visibles)) return { gana: false };
  return { gana: true, nivel: Math.min(3, Math.max(1, valores.length)) as 1 | 2 | 3 };
}

const TODOS: Valor[] = NOMBRES.flatMap((k) => CARACTERISTICAS[k].map((v) => `${k}:${v}`));

/**
 * Cuatro carteles.
 * Modo A: los correctos, sus "hermanos" de característica y relleno.
 * Modo B: los correctos y distractores al azar.
 * Si no hay nada en común se arma una grilla con el mismo formato.
 */
export function opciones(ciertos: Valor[], modo: 'A' | 'B', azar: Azar = Math.random): Valor[] {
  const elegidas: Valor[] = ciertos.slice(0, 4);
  const agregar = (lista: Valor[]) => {
    for (const v of mezclar(lista, azar)) {
      if (elegidas.length >= 4) return;
      if (!elegidas.includes(v)) elegidas.push(v);
    }
  };
  if (modo === 'A') {
    const claves = ciertos.length
      ? ciertos.map((v) => v.split(':')[0])
      : [NOMBRES[Math.floor(azar() * NOMBRES.length)]];
    agregar(TODOS.filter((v) => claves.includes(v.split(':')[0])));
  }
  agregar(TODOS);
  return mezclar(elegidas, azar);
}

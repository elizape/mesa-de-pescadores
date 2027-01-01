import { describe, expect, it } from 'vitest';
import { comunes, mazo, opciones, repartir, sumaSiete, validar } from '../src/reglas/reglas';
import { Partida, Reloj } from '../src/reglas/partida';
import { Carta, Config, Dificultad } from '../src/reglas/tipos';
import { puedeReaccionar, reaccionesDeBots } from '../src/server/reacciones';

const c = (tam: Carta['tam'], color: Carta['color'], cant: Carta['cant'], nac: Carta['nac']): Carta => ({ tam, color, cant, nac });

function semilla(s: number) {
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function relojFalso() {
  let t = 0;
  let cola: { en: number; fn: () => void; vivo: boolean }[] = [];
  const reloj: Reloj = {
    ahora: () => t,
    programar: (fn, ms) => {
      const x = { en: t + ms, fn, vivo: true };
      cola.push(x);
      return () => { x.vivo = false; };
    },
  };
  const avanzar = () => {
    cola = cola.filter((x) => x.vivo).sort((a, b) => a.en - b.en);
    const x = cola.shift();
    if (!x) return false;
    t = x.en;
    x.fn();
    return true;
  };
  return { reloj, avanzar };
}

describe('reglas', () => {
  it('arma 81 cartas distintas', () => {
    expect(new Set(mazo().map((x) => Object.values(x).join())).size).toBe(81);
  });

  it('reparte en partes iguales y descarta el resto', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const r = repartir(n);
      expect(r.pilones.every((p) => p.length === Math.floor(81 / n))).toBe(true);
      expect(r.descartadas).toBe(81 % n);
    }
  });

  const mesa = [c('grande', 'rojo', 'tres', 'ARG'), c('chico', 'rojo', 'tres', 'BRA'), c('mediano', 'rojo', 'uno', 'MEX')];

  it('detecta comunes y suma 7', () => {
    expect(comunes(mesa)).toEqual(['color:rojo']);
    expect(sumaSiete(mesa)).toBe(true);
    expect(comunes(mesa.slice(0, 2))).toEqual([]);
  });

  it('una marca falsa anula el canto', () => {
    expect(validar({ valores: ['color:rojo'], siete: true }, mesa)).toEqual({ gana: true, nivel: 1 });
    expect(validar({ valores: ['color:rojo', 'nac:ARG'], siete: false }, mesa).gana).toBe(false);
    expect(validar({ valores: [], siete: false }, mesa).gana).toBe(false);
  });

  it('siempre ofrece 4 carteles distintos con los correctos', () => {
    const azar = semilla(3);
    for (const modo of ['A', 'B'] as const)
      for (const ciertos of [[], ['color:rojo'], ['color:rojo', 'nac:ARG'], ['color:rojo', 'nac:ARG', 'tam:chico']])
        for (let i = 0; i < 200; i++) {
          const o = opciones(ciertos, modo, azar);
          expect(new Set(o).size).toBe(4);
          ciertos.forEach((v) => expect(o).toContain(v));
        }
  });
});

describe('partidas completas de bots', () => {
  it('terminan y no pierden ni duplican cartas', () => {
    for (let s = 1; s <= 300; s++) {
      const n = 2 + (s % 5);
      const config: Config = {
        dificultad: (['facil', 'media', 'dificil'] as Dificultad[])[s % 3],
        origenPago: s % 2 ? 'tripulacion' : 'pilon',
      };
      const { reloj, avanzar } = relojFalso();
      const p = new Partida(
        Array.from({ length: n }, (_, i) => ({ id: `b${i}`, nombre: `B${i}`, color: '#000', bot: true })),
        config, () => {}, reloj, semilla(s));
      p.iniciar();
      let pasos = 0;
      while (p.fase !== 'fin' && pasos++ < 5000) {
        if (!avanzar()) break;
        const total = p.jugadores.reduce((a, j) => a + j.pilon.length + j.tripulacion.length, 0)
          + p.barcos.flat().length + p.descartadas;
        expect(total).toBe(81);
      }
      expect(p.fase).toBe('fin');
      expect(p.ganadores.length).toBeGreaterThan(0);
    }
  });
});

describe('reacciones', () => {
  it('respeta los 5 segundos de espera', () => {
    expect(puedeReaccionar(undefined, 0)).toBe(true);
    expect(puedeReaccionar(1000, 5999)).toBe(false);
    expect(puedeReaccionar(1000, 6000)).toBe(true);
  });

  it('solo reaccionan bots, y nunca se ríe de su propia falta', () => {
    const mesa = [{ id: 'yo', bot: false }, { id: 'a', bot: true }, { id: 'b', bot: true }];
    const azar = semilla(9);
    for (let i = 0; i < 200; i++) {
      reaccionesDeBots({ tipo: 'falta', id: 'a' }, mesa, azar).forEach((r) => expect(r.id).toBe('b'));
      reaccionesDeBots({ tipo: 'premio', id: 'yo' }, mesa, azar).forEach((r) => expect(r.id).not.toBe('yo'));
    }
  });
});

export const CARACTERISTICAS = {
  tam: ['chico', 'mediano', 'grande'],
  color: ['verde', 'rojo', 'amarillo'],
  cant: ['uno', 'dos', 'tres'],
  nac: ['ARG', 'BRA', 'MEX'],
} as const;

export type Caracteristica = keyof typeof CARACTERISTICAS;
export type Carta = { [K in Caracteristica]: (typeof CARACTERISTICAS)[K][number] };
/** Un valor concreto, por ejemplo "color:rojo". */
export type Valor = string;

export const COLORES_JUGADOR = ['#e0433a', '#f2b705', '#2f6fe0', '#e96aa8', '#17b6c9', '#7d8790'];

export type Dificultad = 'facil' | 'media' | 'dificil';
export type OrigenPago = 'tripulacion' | 'pilon';

export interface Config {
  dificultad: Dificultad;
  origenPago: OrigenPago;
}

export const AJUSTES: Record<Dificultad, {
  responderMs: number;
  modo: 'A' | 'B';
  pausaMs: number;
  bot: { min: number; max: number; acierto: number; tiraMs: number };
}> = {
  facil: { responderMs: 8000, modo: 'A', pausaMs: 2500, bot: { min: 2200, max: 4200, acierto: 0.55, tiraMs: 4200 } },
  media: { responderMs: 5000, modo: 'A', pausaMs: 1800, bot: { min: 1400, max: 3000, acierto: 0.75, tiraMs: 3200 } },
  dificil: { responderMs: 3500, modo: 'B', pausaMs: 1200, bot: { min: 800, max: 2000, acierto: 0.9, tiraMs: 2300 } },
};

export type Fase = 'tiro' | 'toques' | 'respuesta' | 'pena' | 'anuncio' | 'fin';

export interface JugadorVista {
  id: string;
  nombre: string;
  color: string;
  bot: boolean;
  conectado: boolean;
  pilon: number;
  tripulacion: number;
  bloqueado: boolean;
}

/** Lo que ve un jugador: nunca incluye cartas boca abajo. */
export interface Vista {
  yo: string;
  fase: Fase;
  jugadores: JugadorVista[];
  barcos: { visible: Carta | null; cantidad: number }[];
  turno: string;
  mesa: number;
  puedeTirarEnMs: number;
  descartadas: number;
  mensaje: string;
  responde: string | null;
  opciones: Valor[] | null;
  plazo: { restanteMs: number; totalMs: number } | null;
  ganadores: string[];
  config: Config;
}

import type { Config } from '../reglas/tipos';

export const REACCIONES = ['risa', 'malvada', 'mate', 'bobo'] as const;
export type TipoReaccion = (typeof REACCIONES)[number];
export const ESPERA_REACCION_MS = 5000;

export interface Mensaje {
  de: string;
  color: string;
  texto: string;
}

export interface SalaVista {
  codigo: string;
  solo: boolean;
  yo: string;
  token: string;
  anfitrion: string;
  miembros: { id: string; nombre: string; color: string; bot: boolean; conectado: boolean }[];
  config: Config;
  direcciones: string[];
  jugando: boolean;
  /** null cuando no corresponde chat. */
  chat: Mensaje[] | null;
}

import { io } from 'socket.io-client';

export const socket = io();

/** La sesión vive en la pestaña: sirve para recargar sin perder el lugar. */
export const sesion = {
  leer(): { codigo: string; token: string } | null {
    try { return JSON.parse(sessionStorage.getItem('sesion') ?? 'null'); } catch { return null; }
  },
  guardar(v: { codigo: string; token: string } | null) {
    try {
      if (v) sessionStorage.setItem('sesion', JSON.stringify(v));
      else sessionStorage.removeItem('sesion');
    } catch { /* sin almacenamiento */ }
  },
};

import express from 'express';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { Server, Socket } from 'socket.io';
import { Partida } from '../reglas/partida';
import { mezclar } from '../reglas/reglas';
import { COLORES_JUGADOR, Config } from '../reglas/tipos';
import { REACCIONES, type Mensaje, type SalaVista, type TipoReaccion } from './protocolo';
import { puedeReaccionar, reaccionesDeBots } from './reacciones';

const PUERTO = Number(process.env.PORT) || 3000;
const BOTS = ['Nemo', 'Marina', 'Ancla', 'Coral', 'Timón'];

interface Miembro {
  id: string;
  token: string;
  nombre: string;
  color: string;
  bot: boolean;
  socket: Socket | null;
  reaccionoEn?: number;
}

interface Sala {
  codigo: string;
  solo: boolean;
  anfitrion: string;
  miembros: Miembro[];
  config: Config;
  partida: Partida | null;
  chat: Mensaje[];
  borrar?: NodeJS.Timeout;
}

const salas = new Map<string, Sala>();
const app = express();
app.use(express.static(resolve(import.meta.dirname, '../../dist')));
const http = createServer(app);
const io = new Server(http, { maxHttpBufferSize: 4096 });

function ips() {
  return Object.values(networkInterfaces()).flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => `http://${i!.address}:${PUERTO}`);
}

const nuevoId = () => randomBytes(8).toString('hex');

function codigoNuevo(): string {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let c: string;
  do c = Array.from(randomBytes(4), (b) => letras[b % letras.length]).join('');
  while (salas.has(c));
  return c;
}

const txt = (x: unknown) => (typeof x === 'string' ? x : '');

function limpiarNombre(n: unknown) {
  return txt(n).trim().slice(0, 14) || 'Pescador';
}

/** El chat existe solo en salas LAN con al menos dos personas. */
const hayChat = (s: Sala) => !s.solo && s.miembros.filter((m) => !m.bot).length >= 2;

function colorLibre(s: Sala) {
  return mezclar(COLORES_JUGADOR).find((c) => !s.miembros.some((m) => m.color === c))!;
}

function salaVista(s: Sala, m: Miembro): SalaVista {
  return {
    codigo: s.codigo,
    solo: s.solo,
    yo: m.id,
    token: m.token,
    anfitrion: s.anfitrion,
    miembros: s.miembros.map((x) => ({
      id: x.id, nombre: x.nombre, color: x.color, bot: x.bot, conectado: x.bot || !!x.socket,
    })),
    config: s.config,
    direcciones: ips(),
    jugando: !!s.partida,
    chat: hayChat(s) ? s.chat : null,
  };
}

function difundirSala(s: Sala) {
  s.miembros.forEach((m) => m.socket?.emit('sala', salaVista(s, m)));
}

function difundirPartida(s: Sala) {
  if (!s.partida) return;
  s.miembros.forEach((m) => m.socket?.emit('partida', s.partida!.vista(m.id)));
}

function agregar(s: Sala, nombre: string, bot: boolean, socket: Socket | null): Miembro {
  const m = { id: nuevoId(), token: nuevoId(), nombre, color: colorLibre(s), bot, socket };
  s.miembros.push(m);
  return m;
}

function agregarBot(s: Sala) {
  if (s.miembros.length >= 6) return;
  const nombre = BOTS.find((n) => !s.miembros.some((m) => m.nombre === n)) ?? 'Bot';
  agregar(s, nombre, true, null);
}

/** El servidor hace cumplir la espera: la interfaz sola se puede saltear. */
function reaccionar(s: Sala, m: Miembro, tipo: TipoReaccion) {
  if (!s.partida || !puedeReaccionar(m.reaccionoEn, Date.now())) return;
  m.reaccionoEn = Date.now();
  s.miembros.forEach((x) => x.socket?.emit('reaccion', { id: m.id, tipo }));
}

function iniciar(s: Sala) {
  // Quien se desconectó antes de empezar no entra a la partida.
  s.miembros = s.miembros.filter((m) => m.bot || m.socket);
  if (s.miembros.length < 2) return;
  s.partida?.detener();
  const partida: Partida = new Partida(
    s.miembros.map(({ id, nombre, color, bot }) => ({ id, nombre, color, bot })),
    { ...s.config },
    (e) => {
      if (e.tipo === 'timbre') s.miembros.forEach((m) => m.socket?.emit('timbre', { id: e.id, color: e.color }));
      else if (e.tipo === 'estado') difundirPartida(s);
      else {
        for (const r of reaccionesDeBots(e, s.miembros)) {
          setTimeout(() => {
            const bot = s.miembros.find((m) => m.id === r.id);
            if (bot && s.partida === partida) reaccionar(s, bot, r.tipo);
          }, r.ms);
        }
      }
    },
  );
  s.partida = partida;
  difundirSala(s);
  partida.iniciar();
}

io.on('connection', (socket) => {
  let sala: Sala | null = null;
  let yo: Miembro | null = null;
  let ultimoChat = 0;

  const error = (t: string) => socket.emit('aviso', t);

  function entrar(s: Sala, m: Miembro) {
    clearTimeout(s.borrar);
    sala = s;
    yo = m;
    m.socket = socket;
    const j = s.partida?.jugadores.find((x) => x.id === m.id);
    if (j) j.conectado = true;
    difundirSala(s);
    difundirPartida(s);
  }

  function salir(definitivo: boolean) {
    const s = sala;
    const m = yo;
    if (!s || !m || m.socket !== socket) return;
    sala = yo = null;
    m.socket = null;
    const j = s.partida?.jugadores.find((x) => x.id === m.id);
    if (j) j.conectado = false;
    if (definitivo && !s.partida) s.miembros = s.miembros.filter((x) => x !== m);
    const humanos = s.miembros.filter((x) => !x.bot && x.socket);
    if (s.anfitrion === m.id && humanos.length) s.anfitrion = humanos[0].id;
    if (!humanos.length) {
      s.borrar = setTimeout(() => { s.partida?.detener(); salas.delete(s.codigo); }, 5 * 60_000);
    }
    difundirSala(s);
    difundirPartida(s);
  }

  const dificultades = ['facil', 'media', 'dificil'];

  socket.on('crear', (d) => {
    salir(true);
    const solo = !!d?.solo;
    const s: Sala = {
      codigo: codigoNuevo(), solo, anfitrion: '', miembros: [], partida: null, chat: [],
      config: {
        dificultad: dificultades.includes(d?.dificultad) ? d.dificultad : 'media',
        origenPago: 'tripulacion',
      },
    };
    salas.set(s.codigo, s);
    const m = agregar(s, limpiarNombre(d?.nombre), false, socket);
    s.anfitrion = m.id;
    if (solo) {
      const bots = Math.min(5, Math.max(1, Math.floor(Number(d?.bots)) || 3));
      for (let i = 0; i < bots; i++) agregarBot(s);
    }
    entrar(s, m);
    if (solo) iniciar(s);
  });

  socket.on('unirse', (d) => {
    const s = salas.get(txt(d?.codigo).toUpperCase());
    if (!s || s.solo) return error('No existe esa sala');
    if (s.partida) return error('La partida ya empezó');
    if (s.miembros.length >= 6) return error('La sala está llena');
    salir(true);
    entrar(s, agregar(s, limpiarNombre(d?.nombre), false, socket));
  });

  socket.on('reconectar', (d) => {
    const s = salas.get(txt(d?.codigo));
    const m = s?.miembros.find((x) => x.token === d?.token && !x.bot);
    if (!s || !m) return socket.emit('afuera');
    entrar(s, m);
  });

  socket.on('salir', () => { salir(true); socket.emit('afuera'); });
  socket.on('disconnect', () => salir(false));

  const soyAnfitrion = () => sala && yo && sala.anfitrion === yo.id;
  const enLobby = () => soyAnfitrion() && !sala!.partida;

  socket.on('bot:agregar', () => { if (enLobby()) { agregarBot(sala!); difundirSala(sala!); } });
  socket.on('bot:quitar', (id) => {
    if (!enLobby()) return;
    sala!.miembros = sala!.miembros.filter((m) => !(m.bot && m.id === id));
    difundirSala(sala!);
  });
  socket.on('config', (d) => {
    if (!enLobby()) return;
    if (dificultades.includes(d?.dificultad)) sala!.config.dificultad = d.dificultad;
    if (d?.origenPago === 'pilon' || d?.origenPago === 'tripulacion') sala!.config.origenPago = d.origenPago;
    difundirSala(sala!);
  });
  socket.on('empezar', () => { if (enLobby()) iniciar(sala!); });
  socket.on('revancha', () => { if (soyAnfitrion() && sala!.partida?.fase === 'fin') iniciar(sala!); });
  socket.on('volver', () => {
    if (!soyAnfitrion() || sala!.partida?.fase !== 'fin') return;
    const s = sala!;
    s.partida = null;
    s.miembros = s.miembros.filter((m) => m.bot || m.socket);
    difundirSala(s);
  });

  socket.on('tirar', (barco) => { if (yo) sala?.partida?.tirar(yo.id, Number(barco)); });
  socket.on('tocar', (ms) => { if (yo) sala?.partida?.tocar(yo.id, Number(ms)); });
  socket.on('responder', (d) => {
    if (!yo || !Array.isArray(d?.valores)) return;
    sala?.partida?.responder(yo.id, { valores: d.valores.slice(0, 4).map(txt), siete: !!d.siete });
  });
  socket.on('pagar', (destino) => { if (yo) sala?.partida?.pagar(yo.id, txt(destino)); });

  socket.on('reaccion', (tipo) => {
    if (sala && yo && REACCIONES.includes(tipo)) reaccionar(sala, yo, tipo);
  });

  socket.on('chat', (texto) => {
    if (!sala || !yo || !hayChat(sala)) return;
    const t = txt(texto).trim().slice(0, 200);
    if (!t || Date.now() - ultimoChat < 400) return;
    ultimoChat = Date.now();
    sala.chat = [...sala.chat, { de: yo.nombre, color: yo.color, texto: t }].slice(-50);
    difundirSala(sala);
  });
});

http.listen(PUERTO, '0.0.0.0', () => {
  console.log(`\n  Juego listo.\n  En esta PC:      http://localhost:${PUERTO}`);
  ips().forEach((u) => console.log(`  En la red local: ${u}`));
});

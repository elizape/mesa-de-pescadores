import { Azar, Reclamo, comunes, opciones, repartir, sumaSiete, validar } from './reglas';
import { AJUSTES, Carta, Config, Fase, Valor, Vista } from './tipos';

export interface Participante {
  id: string;
  nombre: string;
  color: string;
  bot: boolean;
}

interface Jugador extends Participante {
  conectado: boolean;
  pilon: Carta[];
  tripulacion: Carta[];
  bloqueado: boolean;
}

/** Reloj inyectable para poder simular partidas en los tests. */
export interface Reloj {
  ahora(): number;
  programar(fn: () => void, ms: number): () => void;
}

export const relojReal: Reloj = {
  ahora: () => Date.now(),
  programar: (fn, ms) => {
    const t = setTimeout(fn, ms);
    return () => clearTimeout(t);
  },
};

export type Evento =
  | { tipo: 'estado' }
  | { tipo: 'timbre'; id: string; color: string }
  | { tipo: 'premio'; id: string }
  | { tipo: 'falta'; id: string }
  | { tipo: 'fin'; ganadores: string[] };

const VENTANA_TOQUES_MS = 150;
const AUTO_TIRO_MS = 8000;
const PENA_MS = 5000;
const ANUNCIO_MS = 2200;

export class Partida {
  jugadores: Jugador[];
  barcos: Carta[][] = [[], [], []];
  fase: Fase = 'tiro';
  turno = 0;
  /** Cambia cada vez que se ve una mesa nueva. */
  mesa = 0;
  mensaje = 'Empieza la partida';
  ganadores: string[] = [];
  descartadas: number;

  private responde: string | null = null;
  private opciones: Valor[] = [];
  private toques: { id: string; ms: number }[] = [];
  private plazo: { hasta: number; total: number } | null = null;
  private vistaDesde: number;
  private tirarDesde: number;
  /** Alguien agotó su pilón: queda una última ventana de timbre. */
  private ultima = false;
  private cancelar: (() => void)[] = [];
  private cancelarBots: (() => void)[] = [];

  constructor(
    participantes: Participante[],
    readonly config: Config,
    private emitir: (e: Evento) => void,
    private reloj: Reloj = relojReal,
    private azar: Azar = Math.random,
  ) {
    const { pilones, descartadas } = repartir(participantes.length, azar);
    this.descartadas = descartadas;
    this.jugadores = participantes.map((p, i) => ({
      ...p, conectado: true, pilon: pilones[i], tripulacion: [], bloqueado: false,
    }));
    this.vistaDesde = this.tirarDesde = reloj.ahora();
  }

  iniciar() {
    this.esperarTiro(1000);
  }

  detener() {
    this.limpiar();
    this.limpiarBots();
  }

  private get ajustes() {
    return AJUSTES[this.config.dificultad];
  }

  private visibles(): Carta[] {
    return this.barcos.filter((b) => b.length).map((b) => b[b.length - 1]);
  }

  private jugador(id: string) {
    return this.jugadores.find((j) => j.id === id);
  }

  private luego(fn: () => void, ms: number) {
    this.cancelar.push(this.reloj.programar(fn, ms));
  }

  private limpiar() {
    this.cancelar.forEach((c) => c());
    this.cancelar = [];
    this.plazo = null;
  }

  private limpiarBots() {
    this.cancelarBots.forEach((c) => c());
    this.cancelarBots = [];
  }

  private avisar() {
    this.emitir({ tipo: 'estado' });
  }

  // ---------- turnos ----------

  private esperarTiro(pausaMs: number) {
    this.limpiar();
    this.limpiarBots();
    this.fase = 'tiro';
    this.responde = null;
    this.vistaDesde = this.reloj.ahora();
    this.tirarDesde = this.vistaDesde + pausaMs;
    this.mesa++;

    if (this.ultima) {
      this.mensaje = 'Última oportunidad para tocar el timbre';
      this.luego(() => this.terminar(), this.ajustes.bot.tiraMs);
    } else {
      const actual = this.jugadores[this.turno];
      const espera = actual.bot
        ? Math.max(pausaMs, this.ajustes.bot.tiraMs)
        : pausaMs + AUTO_TIRO_MS;
      this.plazo = actual.bot ? null : { hasta: this.reloj.ahora() + espera, total: espera };
      this.luego(() => this.tirarSolo(), espera);
    }
    this.programarBots();
    this.avisar();
  }

  private tirarSolo() {
    const libres = this.barcosPermitidos();
    this.tirarDesde = 0;
    this.tirar(this.jugadores[this.turno].id, libres[Math.floor(this.azar() * libres.length)]);
  }

  barcosPermitidos(): number[] {
    const vacios = [0, 1, 2].filter((i) => !this.barcos[i].length);
    return vacios.length ? vacios : [0, 1, 2];
  }

  tirar(id: string, barco: number): boolean {
    const j = this.jugadores[this.turno];
    if (this.fase !== 'tiro' || this.ultima || j.id !== id) return false;
    if (this.reloj.ahora() < this.tirarDesde || !this.barcosPermitidos().includes(barco)) return false;
    const carta = j.pilon.pop();
    if (!carta) return false;
    this.barcos[barco].push(carta);
    this.jugadores.forEach((x) => (x.bloqueado = false));
    if (!j.pilon.length) this.ultima = true;
    this.turno = (this.turno + 1) % this.jugadores.length;
    this.mensaje = `${j.nombre} tiró una carta`;
    this.esperarTiro(this.ajustes.pausaMs);
    return true;
  }

  // ---------- timbre ----------

  tocar(id: string, msReaccion: number): boolean {
    const j = this.jugador(id);
    if (!j || j.bloqueado || (this.fase !== 'tiro' && this.fase !== 'toques')) return false;
    if (!this.visibles().length) return false;
    if (this.toques.some((t) => t.id === id)) return false;
    const real = this.reloj.ahora() - this.vistaDesde;
    // Se acepta lo que informa el navegador dentro de un margen de latencia.
    const ms = Number.isFinite(msReaccion) ? Math.min(real, Math.max(msReaccion, real - 400)) : real;
    this.toques.push({ id, ms });
    if (this.fase === 'tiro') {
      this.limpiar();
      this.fase = 'toques';
      this.luego(() => this.adjudicar(), VENTANA_TOQUES_MS);
    }
    return true;
  }

  private adjudicar() {
    this.limpiar();
    this.limpiarBots();
    const ganador = [...this.toques].sort((a, b) => a.ms - b.ms)[0];
    this.toques = [];
    const j = this.jugador(ganador.id)!;
    this.fase = 'respuesta';
    this.responde = j.id;
    this.opciones = opciones(comunes(this.visibles()), this.ajustes.modo, this.azar);
    this.mensaje = `${j.nombre} tocó el timbre`;
    const total = this.ajustes.responderMs;
    this.plazo = { hasta: this.reloj.ahora() + total, total };
    this.luego(() => this.falta(j, 'se quedó sin tiempo'), total);
    if (j.bot) this.luego(() => this.responderComoBot(j), 900);
    this.emitir({ tipo: 'timbre', id: j.id, color: j.color });
    this.avisar();
  }

  responder(id: string, reclamo: Reclamo): boolean {
    if (this.fase !== 'respuesta' || this.responde !== id) return false;
    const j = this.jugador(id)!;
    const limpio = { valores: reclamo.valores.filter((v) => this.opciones.includes(v)), siete: !!reclamo.siete };
    const r = validar(limpio, this.visibles());
    if (!r.gana) this.falta(j, 'se equivocó');
    else this.premiar(j, r.nivel, limpio);
    return true;
  }

  private premiar(j: Jugador, nivel: 1 | 2 | 3, reclamo: Reclamo) {
    this.limpiar();
    if (nivel === 3) {
      this.mensaje = `¡${j.nombre} logró 3 en común!`;
      this.terminar([j.id]);
      return;
    }
    const pozo = this.barcos.flat();
    j.tripulacion.push(...pozo);
    this.barcos = [[], [], []];
    let extra = 0;
    if (nivel === 2) {
      for (const rival of this.jugadores) {
        if (rival === j) continue;
        const origen = this.config.origenPago === 'pilon' ? rival.pilon : rival.tripulacion;
        const pago = origen.splice(Math.max(0, origen.length - 7), 7);
        extra += pago.length;
        j.tripulacion.push(...pago);
      }
    }
    const canto = reclamo.valores.length ? '' : ' con «¡Siete!»';
    this.mensaje = `${j.nombre} se llevó ${pozo.length} cartas${canto}` + (extra ? ` y cobró ${extra} más` : '');
    this.turno = this.jugadores.indexOf(j);
    this.emitir({ tipo: 'premio', id: j.id });
    this.anunciar(true);
  }

  private falta(j: Jugador, motivo: string) {
    this.limpiar();
    j.bloqueado = true;
    this.fase = 'pena';
    this.responde = j.id;
    this.mensaje = `${j.nombre} ${motivo}: paga 1 carta`;
    this.emitir({ tipo: 'falta', id: j.id });
    if (!j.tripulacion.length && !j.pilon.length) return this.anunciar(false);
    this.plazo = { hasta: this.reloj.ahora() + PENA_MS, total: PENA_MS };
    this.luego(() => this.pagar(j.id, this.rivalAlAzar(j).id), j.bot ? 900 : PENA_MS);
    this.avisar();
  }

  private rivalAlAzar(j: Jugador) {
    const rivales = this.jugadores.filter((x) => x !== j);
    return rivales[Math.floor(this.azar() * rivales.length)];
  }

  pagar(id: string, destinoId: string): boolean {
    const j = this.jugador(id);
    const destino = this.jugador(destinoId);
    if (this.fase !== 'pena' || this.responde !== id || !j || !destino || j === destino) return false;
    this.limpiar();
    const carta = j.tripulacion.pop() ?? j.pilon.pop();
    if (carta) destino.tripulacion.push(carta);
    this.mensaje = `${j.nombre} le pagó 1 carta a ${destino.nombre}`;
    this.anunciar(false);
    return true;
  }

  private anunciar(mesaLevantada: boolean) {
    this.limpiar();
    this.fase = 'anuncio';
    this.responde = null;
    this.luego(() => {
      const agotado = this.jugadores.some((x) => !x.pilon.length);
      // Si la última mesa sigue en pie, los demás tienen otra ventana.
      if (agotado && (mesaLevantada || !this.ultima)) return this.terminar();
      this.esperarTiro(mesaLevantada ? 600 : this.ajustes.pausaMs);
    }, ANUNCIO_MS);
    this.avisar();
  }

  private terminar(ganadores?: string[]) {
    this.limpiar();
    this.limpiarBots();
    this.fase = 'fin';
    this.responde = null;
    const max = Math.max(...this.jugadores.map((j) => j.tripulacion.length));
    this.ganadores = ganadores ?? this.jugadores.filter((j) => j.tripulacion.length === max).map((j) => j.id);
    this.emitir({ tipo: 'fin', ganadores: this.ganadores });
    this.avisar();
  }

  // ---------- bots ----------

  private programarBots() {
    const v = this.visibles();
    if (v.length < 3) return;
    const hay = comunes(v).length > 0 || sumaSiete(v);
    const b = this.ajustes.bot;
    for (const j of this.jugadores) {
      if (!j.bot || j.bloqueado) continue;
      if (this.azar() >= (hay ? b.acierto : 0.015)) continue;
      const ms = b.min + this.azar() * (b.max - b.min);
      this.cancelarBots.push(this.reloj.programar(() => this.tocar(j.id, ms), ms));
    }
  }

  private responderComoBot(j: Jugador) {
    const v = this.visibles();
    const valores = comunes(v);
    this.responder(j.id, { valores, siete: !valores.length && sumaSiete(v) });
  }

  // ---------- vista ----------

  vista(id: string): Vista {
    const ahora = this.reloj.ahora();
    const fase = this.fase === 'toques' ? 'tiro' : this.fase;
    const verPlazo =
      (fase === 'tiro' && this.jugadores[this.turno].id === id) ||
      ((fase === 'respuesta' || fase === 'pena') && this.responde === id);
    return {
      yo: id,
      fase,
      jugadores: this.jugadores.map((j) => ({
        id: j.id, nombre: j.nombre, color: j.color, bot: j.bot, conectado: j.conectado,
        pilon: j.pilon.length, tripulacion: j.tripulacion.length, bloqueado: j.bloqueado,
      })),
      barcos: this.barcos.map((b) => ({ visible: b[b.length - 1] ?? null, cantidad: b.length })),
      turno: this.ultima ? '' : this.jugadores[this.turno].id,
      mesa: this.mesa,
      puedeTirarEnMs: Math.max(0, this.tirarDesde - ahora),
      descartadas: this.descartadas,
      mensaje: this.mensaje,
      responde: this.responde,
      opciones: fase === 'respuesta' && this.responde === id ? this.opciones : null,
      plazo: verPlazo && this.plazo ? { restanteMs: Math.max(0, this.plazo.hasta - ahora), totalMs: this.plazo.total } : null,
      ganadores: this.ganadores,
      config: this.config,
    };
  }
}

import { useEffect, useRef, useState } from 'react';
import type { Vista, Valor } from '../reglas/tipos';
import { Barco, Campana, Carta, Dorso } from './arte';
import { habilitarSonido, sonarTimbre } from './sonido';
import { socket } from './red';
import { Icono, NOMBRES, useReacciones } from './Reacciones';

/** Posiciones de la mesa en un lienzo virtual que luego se escala. */
const ANCHA = {
  w: 1280, h: 800, yo: [640, 705], campana: [640, 205], campanaW: 160,
  barcosY: 270, cartasY: 346, paso: 165, cartaW: 130,
};
const ALTA = {
  w: 400, h: 760, yo: [200, 690], campana: [200, 185], campanaW: 136,
  barcosY: 288, cartasY: 362, paso: 124, cartaW: 117,
};
type Punto = [number, number];
const RANURAS: Record<number, string[]> = {
  2: ['T'], 3: ['UL', 'UR'], 4: ['LL', 'T', 'LR'], 5: ['LL', 'UL', 'UR', 'LR'], 6: ['LL', 'UL', 'T', 'UR', 'LR'],
};
const LUGARES: Record<string, Punto> = { LL: [62, 575], UL: [62, 175], T: [200, 50], UR: [338, 175], LR: [338, 575] };

/** Orden horario desde el jugador propio, que siempre va abajo. */
function asiento(k: number, n: number, alta: boolean): Punto {
  if (k === 0) return (alta ? ALTA : ANCHA).yo as Punto;
  if (alta) return LUGARES[RANURAS[n][k - 1]];
  const a = ((90 + (360 * k) / n) * Math.PI) / 180;
  return [640 + 490 * Math.cos(a), 395 + 310 * Math.sin(a)];
}

function useTamano() {
  const leer = () => ({ w: window.innerWidth, h: window.innerHeight });
  const [t, set] = useState(leer);
  useEffect(() => {
    const f = () => set(leer());
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return t;
}

const texto = (v: Valor) => {
  const [k, x] = v.split(':');
  const nombres: Record<string, string> = {
    tam: 'Tamaño', color: 'Color', cant: 'Cantidad', nac: 'Nacionalidad',
    ARG: 'argentina', BRA: 'brasileña', MEX: 'mexicana',
  };
  return `${nombres[k]} ${nombres[x] ?? x}`;
};

function Reloj({ plazo }: { plazo: { restanteMs: number; totalMs: number } }) {
  const fin = useRef(performance.now() + plazo.restanteMs);
  const [resta, setResta] = useState(plazo.restanteMs);
  useEffect(() => {
    const t = setInterval(() => setResta(Math.max(0, fin.current - performance.now())), 50);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="reloj" role="timer">
      <div className="barra"><i style={{ width: `${(100 * resta) / plazo.totalMs}%` }} /></div>
      <b>{(resta / 1000).toFixed(1)} s</b>
    </div>
  );
}

function Canto({ v }: { v: Vista }) {
  const [marcadas, setMarcadas] = useState<Valor[]>([]);
  const [siete, setSiete] = useState(false);
  const alternar = (x: Valor) => setMarcadas((m) => (m.includes(x) ? m.filter((y) => y !== x) : [...m, x]));
  const cantar = () => socket.emit('responder', { valores: marcadas, siete });

  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const i = '1234'.indexOf(e.key);
      if (i >= 0) alternar(v.opciones![i]);
      else if (e.key.toLowerCase() === 's') setSiete((s) => !s);
      else if (e.key === 'Enter') { e.preventDefault(); cantar(); }
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  });

  return (
    <div className="panel">
      <h2>¿Qué había en común?</h2>
      {v.plazo && <Reloj plazo={v.plazo} />}
      <div className="opciones">
        {v.opciones!.map((o) => (
          <button key={o} aria-pressed={marcadas.includes(o)} onClick={() => alternar(o)}>{texto(o)}</button>
        ))}
      </div>
      <div className="opciones">
        <button aria-pressed={siete} onClick={() => setSiete(!siete)}>¡Siete!</button>
        <button className="principal" onClick={cantar}>Cantar</button>
      </div>
    </div>
  );
}

export function Mesa({ v, anfitrion }: { v: Vista; anfitrion: boolean }) {
  const { w, h } = useTamano();
  const alta = h > w * 1.05;
  const L = alta ? ALTA : ANCHA;
  const escala = Math.min(w / L.w, h / L.h);
  const n = v.jugadores.length;
  const miIndice = v.jugadores.findIndex((j) => j.id === v.yo);
  const yo = v.jugadores[miIndice];
  const miTurno = v.fase === 'tiro' && v.turno === v.yo;
  const ocupado = (v.fase === 'respuesta' || v.fase === 'pena') && v.responde === v.yo;
  const reacciones = useReacciones(v.yo, ocupado);
  const [onda, setOnda] = useState<{ color: string; k: number } | null>(null);

  // Momento en que este dispositivo mostró la mesa: base del tiempo de reacción.
  const vistaEn = useRef(performance.now());
  const [listo, setListo] = useState(false);
  useEffect(() => {
    vistaEn.current = performance.now();
    setListo(false);
    const t = setTimeout(() => setListo(true), v.puedeTirarEnMs);
    return () => clearTimeout(t);
  }, [v.mesa]);

  const hayCartas = v.barcos.some((b) => b.visible);
  const puedeTocar = v.fase === 'tiro' && hayCartas && !yo.bloqueado;
  const vacios = v.barcos.some((b) => !b.visible);
  const puedeTirar = (i: number) => miTurno && listo && (!vacios || !v.barcos[i].visible);
  const tocar = () => {
    habilitarSonido();
    if (puedeTocar) socket.emit('tocar', performance.now() - vistaEn.current);
  };

  useEffect(() => {
    const f = ({ color }: { color: string }) => {
      sonarTimbre();
      setOnda({ color, k: performance.now() });
    };
    socket.on('timbre', f);
    return () => { socket.off('timbre', f); };
  }, []);

  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (v.fase !== 'tiro' || e.repeat || (e.target as HTMLElement).tagName === 'INPUT') return;
      if (e.code === 'Space') { e.preventDefault(); tocar(); }
      const i = '123'.indexOf(e.key);
      if (i >= 0 && puedeTirar(i)) socket.emit('tirar', i);
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  });

  const oculta = v.fase === 'respuesta' || v.fase === 'pena';
  const responde = v.jugadores.find((j) => j.id === v.responde);
  const en = (x: number, y: number) => ({ left: x, top: y });

  return (
    <main className="mesa">
      <div className="lienzo" style={{ width: L.w, height: L.h, transform: `translate(-50%, -50%) scale(${escala})` }}>
        {onda && (
          <div key={onda.k} className="ondas" style={{ ...en(L.campana[0], L.campana[1]), color: onda.color }}><i /><i /><i /></div>
        )}
        <button className={`campana ${puedeTocar ? '' : 'apagada'}`} aria-label="Tocar el timbre"
          style={en(L.campana[0] - L.campanaW / 2, L.campana[1] - L.campanaW * 0.39)}
          onPointerDown={tocar}>
          <Campana ancho={L.campanaW} />
        </button>

        {v.barcos.map((b, i) => {
          const x = L.w / 2 + (i - 1) * L.paso - L.cartaW / 2;
          return (
            <div key={i}>
              <div className="abs" style={en(x, L.barcosY)}><Barco tipo={i + 1} ancho={L.cartaW} /></div>
              <button className={`hueco ${puedeTirar(i) ? 'habilitado' : ''}`} disabled={!puedeTirar(i)}
                aria-label={`Tirar en el barco ${i + 1}`} onClick={() => { habilitarSonido(); socket.emit('tirar', i); }}
                style={{ ...en(x, L.cartasY), width: L.cartaW, height: (L.cartaW * 180) / 130 }}>
                {b.visible && !oculta && <div key={b.cantidad} className="volteo"><Carta carta={b.visible} ancho={L.cartaW} /></div>}
                {b.visible && oculta && <Dorso ancho={L.cartaW} />}
              </button>
              {b.cantidad > 0 && <span className="cuenta" style={en(x + L.cartaW - 18, L.cartasY - 10)}>{b.cantidad}</span>}
            </div>
          );
        })}

        {v.jugadores.map((j, i) => {
          const k = (i - miIndice + n) % n;
          const [x, y] = asiento(k, n, alta);
          return (
            <div key={j.id} className={`asiento ${v.turno === j.id ? 'turno' : ''} ${j.bloqueado ? 'bloqueado' : ''}`}
              style={{ ...en(x, y), borderColor: j.color }}>
              <div className="pilon"><Dorso ancho={alta ? 36 : 50} /><b>{j.pilon}</b></div>
              <div>
                <strong><span className="punto" style={{ background: j.color }} />{k === 0 ? 'Vos' : j.nombre}</strong>
                <small>{alta ? 'Trip.' : 'Tripulación'}: {j.tripulacion}</small>
                <small>{j.bloqueado ? 'sin timbre' : !j.conectado && !j.bot ? 'desconectado' : j.bot ? 'bot' : '\u00a0'}</small>
              </div>
            </div>
          );
        })}

        <div className="mensaje" style={en(L.w / 2, L.cartasY + (L.cartaW * 180) / 130 + 14)} aria-live="polite">
          {miTurno ? (listo ? 'Tu turno: tocá un barco' : 'Mirá la mesa…') : v.mensaje}
          {miTurno && v.plazo && <Reloj key={v.mesa} plazo={v.plazo} />}
        </div>
      </div>

      {oculta && responde && (
        <div className="velo">
          {v.opciones ? <Canto v={v} />
            : v.fase === 'pena' && responde.id === v.yo ? (
              <div className="panel">
                <h2>Falta: ¿a quién le pagás 1 carta?</h2>
                {v.plazo && <Reloj key="pena" plazo={v.plazo} />}
                <div className="opciones">
                  {v.jugadores.filter((j) => j.id !== v.yo).map((j) => (
                    <button key={j.id} style={{ borderColor: j.color }} onClick={() => socket.emit('pagar', j.id)}>{j.nombre}</button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="aviso" style={{ borderColor: responde.color }}>{v.mensaje}</div>
            )}
        </div>
      )}

      {/* Capa aparte para que los globos se vean aunque la mesa esté oscurecida. */}
      <div className="lienzo globos" style={{ width: L.w, height: L.h, transform: `translate(-50%, -50%) scale(${escala})` }}>
        {v.jugadores.map((j, i) => {
          const g = reacciones.globos[j.id];
          if (!g) return null;
          const [x, y] = asiento((i - miIndice + n) % n, n, alta);
          return (
            <div key={g.k} className="globo" style={{ ...en(x, y), borderColor: j.color }}>
              <Icono tipo={g.tipo} ancho={60} />
              <span>{g.tipo === 'bobo' ? NOMBRES.bobo : <span className="solo-lector">{NOMBRES[g.tipo]}</span>}</span>
            </div>
          );
        })}
      </div>
      {reacciones.boton}

      {v.fase === 'fin' && (
        <div className="velo">
          <div className="panel">
            <h2>{v.ganadores.includes(v.yo) ? (v.ganadores.length > 1 ? '¡Empate, compartís la victoria!' : '¡Ganaste!') : 'Fin de la partida'}</h2>
            <ol className="ranking">
              {[...v.jugadores].sort((a, b) => Number(v.ganadores.includes(b.id)) - Number(v.ganadores.includes(a.id)) || b.tripulacion - a.tripulacion).map((j) => (
                <li key={j.id}><span className="punto" style={{ background: j.color }} />{j.nombre}<b>{j.tripulacion}{v.ganadores.includes(j.id) ? ' · gana' : ''}</b></li>
              ))}
            </ol>
            {anfitrion ? (
              <div className="opciones">
                <button className="principal" onClick={() => socket.emit('revancha')}>Revancha</button>
                <button onClick={() => socket.emit('volver')}>Volver a la sala</button>
              </div>
            ) : <p>Esperando al anfitrión…</p>}
          </div>
        </div>
      )}
    </main>
  );
}

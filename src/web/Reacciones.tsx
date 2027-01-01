import { useEffect, useRef, useState } from 'react';
import { ESPERA_REACCION_MS, REACCIONES, type TipoReaccion } from '../server/protocolo';
import { socket } from './red';
import { habilitarSonido, sonarReaccion } from './sonido';

export const NOMBRES: Record<TipoReaccion, string> = {
  risa: 'Risa',
  malvada: 'Risa malévola',
  mate: 'Un mate',
  bobo: '¡Andá pa’ allá, bobo!',
};

const K = '#1d2b4a';

/** Íconos propios, con los mismos pescadores y el mismo trazo de las cartas. */
export function Icono({ tipo, ancho = 48 }: { tipo: TipoReaccion; ancho?: number }) {
  const gorro = { risa: '#f9c928', malvada: '#7a4fa3', bobo: '#35508c', mate: '' }[tipo];
  return (
    <svg width={ancho} height={ancho} viewBox="0 0 64 64" aria-hidden="true">
      <g stroke={K} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round">
        {tipo === 'mate' ? (
          <>
            <path d="M14 30 C6 42 10 60 32 60 S58 42 50 30z" fill="#9a5b32" />
            <path d="M46 35 q8 11 0 20" fill="none" stroke="#00000030" strokeWidth="5" />
            <ellipse cx="32" cy="29" rx="19" ry="7" fill="#c3cad3" />
            <ellipse cx="32" cy="29" rx="13" ry="4" fill="#5d8f2c" />
            <path d="M34 30 L46 8 L56 4" fill="none" strokeWidth="6" />
            <path d="M34 30 L46 8 L56 4" fill="none" stroke="#dfe4ea" strokeWidth="2.4" />
            <path d="M18 42 q1 8 7 11" fill="none" stroke="#fff" />
          </>
        ) : (
          <>
            <circle cx="32" cy="38" r="21" fill={tipo === 'malvada' ? '#c9a0e0' : '#f0bd94'} />
            {tipo === 'risa' && <>
              <path d="M20 34 q4 -6 8 0 M36 34 q4 -6 8 0" fill="none" />
              <path d="M20 41 h24 q-2 15 -12 15 t-12 -15z" fill="#7a1f2b" />
              <path d="M24 52 q8 -7 16 0 q-8 6 -16 0z" fill="#e96a70" stroke="none" />
            </>}
            {tipo === 'malvada' && <>
              <path d="M19 31 l10 5 M45 31 l-10 5" fill="none" strokeWidth="3" />
              <circle cx="25" cy="39" r="2.4" fill={K} stroke="none" /><circle cx="39" cy="39" r="2.4" fill={K} stroke="none" />
              <path d="M19 44 q13 17 26 0 q-13 6 -26 0z" fill="#fff" />
            </>}
            {tipo === 'bobo' && <>
              <path d="M19 33 l10 2 M45 30 l-10 4" fill="none" />
              <circle cx="25" cy="39" r="2.4" fill={K} stroke="none" /><circle cx="39" cy="39" r="2.4" fill={K} stroke="none" />
              <path d="M14 43 q3 20 18 19 q15 1 18 -19 q-8 8 -18 5 q-10 3 -18 -5z" fill="#8a5a3c" />
              <ellipse cx="34" cy="51" rx="5" ry="4" fill="#7a1f2b" />
            </>}
            <path d="M5 28 q27 -12 54 0 q-5 5 -11 1 q-2 -22 -16 -22 t-16 22 q-6 4 -11 -1z" fill={gorro} />
            {tipo === 'bobo' && <path d="M27 9 q-4 6 -4 17 M37 9 q4 6 4 17" fill="none" stroke="#bfe6ff" strokeWidth="4" />}
            {tipo === 'malvada' && <path d="M18 17 L10 3 L27 9z M46 17 L54 3 L37 9z" fill="#7a4fa3" />}
          </>
        )}
      </g>
    </svg>
  );
}

const leerSilencio = () => {
  try { return localStorage.getItem('silencio') === '1'; } catch { return false; }
};

/**
 * Recibe las reacciones y muestra el botón. Mientras `ocupado` (estoy cantando),
 * lo que llega se guarda y se muestra al terminar.
 */
export function useReacciones(yo: string, ocupado: boolean) {
  const [globos, setGlobos] = useState<Record<string, { tipo: TipoReaccion; k: number }>>({});
  const [abierto, setAbierto] = useState(false);
  const [silencio, setSilencio] = useState(leerSilencio);
  const [hasta, setHasta] = useState(0);
  const [, refrescar] = useState(0);
  const pendientes = useRef<{ id: string; tipo: TipoReaccion }[]>([]);
  const estado = useRef({ ocupado, silencio });
  estado.current = { ocupado, silencio };

  const mostrar = ({ id, tipo }: { id: string; tipo: TipoReaccion }) => {
    const k = performance.now() + Math.random();
    setGlobos((g) => ({ ...g, [id]: { tipo, k } }));
    if (!estado.current.silencio) void sonarReaccion(tipo);
    setTimeout(() => setGlobos((g) => {
      if (g[id]?.k !== k) return g;
      const resto = { ...g };
      delete resto[id];
      return resto;
    }), 2800);
  };

  useEffect(() => {
    const f = (r: { id: string; tipo: TipoReaccion }) => {
      if (r.id === yo) setHasta(performance.now() + ESPERA_REACCION_MS);
      if (estado.current.ocupado) pendientes.current = [...pendientes.current.filter((p) => p.id !== r.id), r];
      else mostrar(r);
    };
    socket.on('reaccion', f);
    return () => { socket.off('reaccion', f); };
  }, [yo]);

  useEffect(() => {
    if (!ocupado) pendientes.current.splice(0).forEach(mostrar);
  }, [ocupado]);

  const resta = Math.max(0, hasta - performance.now());
  useEffect(() => {
    if (!resta) return;
    const t = setTimeout(() => refrescar((n) => n + 1), Math.min(resta, 250));
    return () => clearTimeout(t);
  });

  const esperando = resta > 0;
  const alternarSilencio = () => {
    setSilencio(!silencio);
    try { localStorage.setItem('silencio', silencio ? '0' : '1'); } catch { /* sin almacenamiento */ }
  };

  const boton = ocupado ? null : (
    <div className="reacciones">
      {abierto && (
        <div className="reacciones-menu" role="group" aria-label="Reacciones">
          {REACCIONES.map((t) => (
            <button key={t} disabled={esperando} onClick={() => { habilitarSonido(); socket.emit('reaccion', t); setAbierto(false); }}>
              <Icono tipo={t} ancho={40} /><span>{NOMBRES[t]}</span>
            </button>
          ))}
          <button aria-pressed={silencio} onClick={alternarSilencio}>{silencio ? 'Sonido apagado' : 'Silenciar reacciones'}</button>
        </div>
      )}
      <button className={`reacciones-abrir ${esperando ? 'esperando' : ''}`} aria-expanded={abierto}
        aria-label={esperando ? `Reacciones, esperá ${Math.ceil(resta / 1000)} segundos` : 'Reacciones'}
        onClick={() => { habilitarSonido(); setAbierto(!abierto); }}>
        <Icono tipo="risa" ancho={44} />
        {esperando && <b>{Math.ceil(resta / 1000)}</b>}
      </button>
    </div>
  );

  return { globos, boton };
}

import { useEffect, useRef, useState } from 'react';
import type { Vista } from '../reglas/tipos';
import type { Mensaje, SalaVista } from '../server/protocolo';
import { Campana } from './arte';
import { Mesa } from './Mesa';
import { sesion, socket } from './red';
import { habilitarSonido } from './sonido';

const DIFICULTADES = [['facil', 'Fácil'], ['media', 'Media'], ['dificil', 'Difícil']] as const;

function Elegir<T extends string | number>({ titulo, valor, items, cambiar, fijo }: {
  titulo: string; valor: T; items: readonly (readonly [T, string])[]; cambiar: (v: T) => void; fijo?: boolean;
}) {
  return (
    <fieldset disabled={fijo}>
      <legend>{titulo}</legend>
      <div className="fila">
        {items.map(([v, t]) => <button key={v} type="button" aria-pressed={v === valor} onClick={() => cambiar(v)}>{t}</button>)}
      </div>
    </fieldset>
  );
}

function Inicio() {
  const [nombre, setNombre] = useState('');
  const [codigo, setCodigo] = useState('');
  const [bots, setBots] = useState(3);
  const [dificultad, setDificultad] = useState<string>('media');
  const crear = (solo: boolean) => { habilitarSonido(); socket.emit('crear', { nombre, solo, bots, dificultad }); };
  return (
    <main className="menu">
      <div className="panel">
        <Campana ancho={110} />
        <h1>Mesa de pescadores</h1>
        <label>Tu nombre<input value={nombre} maxLength={14} onChange={(e) => setNombre(e.target.value)} /></label>

        <h2>Jugar solo</h2>
        <Elegir titulo="Bots" valor={bots} cambiar={setBots} items={[1, 2, 3, 4, 5].map((n) => [n, String(n)] as const)} />
        <Elegir titulo="Dificultad" valor={dificultad} cambiar={setDificultad} items={DIFICULTADES} />
        <button className="principal" onClick={() => crear(true)}>Jugar contra bots</button>

        <h2>Jugar en red local</h2>
        <button className="principal" onClick={() => crear(false)}>Crear sala</button>
        <form className="fila" onSubmit={(e) => { e.preventDefault(); habilitarSonido(); socket.emit('unirse', { nombre, codigo }); }}>
          <input aria-label="Código de sala" placeholder="Código" value={codigo} maxLength={4} autoCapitalize="characters"
            onChange={(e) => setCodigo(e.target.value.toUpperCase())} />
          <button disabled={codigo.length !== 4}>Unirse</button>
        </form>
      </div>
    </main>
  );
}

function Lobby({ s }: { s: SalaVista }) {
  const manda = s.yo === s.anfitrion;
  return (
    <main className="menu">
      <div className="panel">
        <p>Código de sala</p>
        <h1 className="codigo">{s.codigo}</h1>
        {s.direcciones.length > 0 && <p>Desde otro dispositivo de la misma red:<br />{s.direcciones.map((d) => <b key={d}>{d}<br /></b>)}</p>}
        <ul className="ranking">
          {s.miembros.map((m) => (
            <li key={m.id}>
              <span className="punto" style={{ background: m.color }} />{m.nombre}
              <b>{m.bot ? 'bot' : m.id === s.anfitrion ? 'anfitrión' : 'listo'}</b>
              {manda && m.bot && <button aria-label={`Quitar a ${m.nombre}`} onClick={() => socket.emit('bot:quitar', m.id)}>✕</button>}
            </li>
          ))}
        </ul>
        {manda && <button disabled={s.miembros.length >= 6} onClick={() => socket.emit('bot:agregar')}>Agregar bot</button>}
        <Elegir titulo="Dificultad" fijo={!manda} valor={s.config.dificultad} items={DIFICULTADES}
          cambiar={(dificultad) => socket.emit('config', { dificultad })} />
        <Elegir titulo="Las 7 cartas salen de" fijo={!manda} valor={s.config.origenPago}
          items={[['tripulacion', 'Tripulación'], ['pilon', 'Pilón']] as const}
          cambiar={(origenPago) => socket.emit('config', { origenPago })} />
        {manda
          ? <button className="principal" disabled={s.miembros.length < 2} onClick={() => { habilitarSonido(); socket.emit('empezar'); }}>Empezar partida</button>
          : <p>Esperando que el anfitrión empiece…</p>}
        <button onClick={() => socket.emit('salir')}>Salir</button>
      </div>
    </main>
  );
}

function Chat({ mensajes }: { mensajes: Mensaje[] }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [leidos, setLeidos] = useState(mensajes.length);
  const lista = useRef<HTMLDivElement>(null);
  const ultimo = mensajes[mensajes.length - 1];
  const marca = ultimo ? `${mensajes.length}${ultimo.de}${ultimo.texto}` : '';
  useEffect(() => {
    if (abierto) { setLeidos(mensajes.length); lista.current?.scrollTo(0, lista.current.scrollHeight); }
  }, [abierto, marca]);

  if (!abierto) {
    const nuevos = Math.max(0, mensajes.length - leidos);
    return <button className="chat-abrir" onClick={() => setAbierto(true)}>Chat{nuevos > 0 && <b>{nuevos}</b>}</button>;
  }
  return (
    <aside className="chat" aria-label="Chat de la sala">
      <header><strong>Chat</strong><button aria-label="Cerrar chat" onClick={() => setAbierto(false)}>✕</button></header>
      <div ref={lista}>
        {mensajes.map((m, i) => <p key={i}><span className="punto" style={{ background: m.color }} /><b>{m.de}:</b> {m.texto}</p>)}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); if (texto.trim()) socket.emit('chat', texto); setTexto(''); }}>
        <input aria-label="Mensaje" value={texto} maxLength={200} onChange={(e) => setTexto(e.target.value)} />
        <button>Enviar</button>
      </form>
    </aside>
  );
}

export function App() {
  const [sala, setSala] = useState<SalaVista | null>(null);
  const [partida, setPartida] = useState<Vista | null>(null);
  const [aviso, setAviso] = useState('');
  const [conectado, setConectado] = useState(socket.connected);

  useEffect(() => {
    const alConectar = () => {
      setConectado(true);
      const s = sesion.leer();
      if (s) socket.emit('reconectar', s);
    };
    socket.on('connect', alConectar);
    socket.on('disconnect', () => setConectado(false));
    socket.on('sala', (s: SalaVista) => {
      sesion.guardar({ codigo: s.codigo, token: s.token });
      setSala(s);
      if (!s.jugando) setPartida(null);
    });
    socket.on('partida', setPartida);
    socket.on('afuera', () => { sesion.guardar(null); setSala(null); setPartida(null); });
    socket.on('aviso', (t: string) => { setAviso(t); setTimeout(() => setAviso(''), 3000); });
    if (socket.connected) alConectar();
    return () => { socket.removeAllListeners(); };
  }, []);

  return (
    <>
      {!sala ? <Inicio /> : partida && sala.jugando ? <Mesa v={partida} anfitrion={sala.anfitrion === sala.yo} /> : <Lobby s={sala} />}
      {sala && partida && <button className="salir" onClick={() => socket.emit('salir')}>Salir</button>}
      {sala?.chat && <Chat mensajes={sala.chat} />}
      {(aviso || !conectado) && <div className="flotante" role="alert">{aviso || 'Conectando…'}</div>}
    </>
  );
}

import type { Carta as TCarta } from '../reglas/tipos';

const K = '#1d2b4a';
const ROPA = { rojo: '#e0433a', verde: '#35a35d', amarillo: '#f9c928' };
const ESCALA = { chico: 0.56, mediano: 0.78, grande: 1 };
const POS = [[[64, 118]], [[46, 90], [82, 154]], [[38, 90], [90, 90], [64, 155]]];
const NUM = { uno: 1, dos: 2, tres: 3 };

function Pescador({ col, tipo }: { col: string; tipo: number }) {
  return (
    <g stroke={K} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
      <ellipse rx="20" ry="4" fill="#00000026" stroke="none" />
      <path d="M-11 -9 q-4 9 2 9 h7 v-9z M11 -9 q4 9 -2 9 h-7 v-9z" fill="#3d4250" />
      <path d="M-11 -30 l-11 10 q0 6 6 4 l8 -6z M11 -30 l11 10 q0 6 -6 4 l-8 -6z" fill={col} />
      <circle cx="-19" cy="-17" r="3.4" fill="#f0bd94" /><circle cx="19" cy="-17" r="3.4" fill="#f0bd94" />
      <path d="M-11 -33 h22 l4 24 q-15 6 -30 0z" fill={col} />
      <path d="M4 -33 h7 l4 24 q-4 2 -8 2z" fill="#00000030" stroke="none" />
      <path d="M0 -30 v22" fill="none" />
      <circle cx="3.5" cy="-23" r="1.5" fill="#fff" /><circle cx="3.5" cy="-15" r="1.5" fill="#fff" />
      <circle cy="-44" r="15" fill="#f0bd94" />
      {tipo === 0 && <path d="M0 -40 q-6 -4 -10 3 q6 2 10 -1 q4 3 10 1 q-4 -7 -10 -3z" fill="#6b4226" />}
      {tipo === 1 && <path d="M-4 -37 q4 4 8 0" fill="none" />}
      {tipo === 2 && <path d="M-14 -43 q0 19 14 19 t14 -19 q-6 8 -14 6 q-8 2 -14 -6z" fill="#f4f1ea" />}
      <circle cx="-5" cy="-46" r="2" fill={K} stroke="none" /><circle cx="5" cy="-46" r="2" fill={K} stroke="none" />
      <path d="M-22 -50 q22 -9 44 0 q-4 4 -9 1 q-1 -17 -13 -17 t-13 17 q-5 3 -9 -1z" fill={col} />
      <path d="M-8 -60 q3 -4 8 -4" fill="none" stroke="#fff" strokeWidth="2.4" />
    </g>
  );
}

function Bandera({ cx, cy, nac }: { cx: number; cy: number; nac: TCarta['nac'] }) {
  return (
    <g>
      {nac === 'ARG' && <><circle cx={cx} cy={cy} r="11" fill="#6cb4ee" /><rect x={cx - 11} y={cy - 3.6} width="22" height="7.2" fill="#fff" /><circle cx={cx} cy={cy} r="2.6" fill="#f2b705" /></>}
      {nac === 'BRA' && <><circle cx={cx} cy={cy} r="11" fill="#1f8a4c" /><path d={`M${cx} ${cy - 8} l9.5 8 -9.5 8 -9.5 -8z`} fill="#ffd83d" /><circle cx={cx} cy={cy} r="3.4" fill="#1d3a8a" /></>}
      {nac === 'MEX' && <><circle cx={cx} cy={cy} r="11" fill="#fff" /><path d={`M${cx - 4} ${cy - 10.2} a11 11 0 0 0 0 20.4z`} fill="#1f7a48" /><path d={`M${cx + 4} ${cy - 10.2} a11 11 0 0 1 0 20.4z`} fill="#c8313e" /><circle cx={cx} cy={cy} r="2.4" fill="#8a5a2b" /></>}
      <circle cx={cx} cy={cy} r="11" fill="none" stroke={K} strokeWidth="1.6" />
    </g>
  );
}

export function Carta({ carta, ancho = 130 }: { carta: TCarta; ancho?: number }) {
  const { tam, color, cant, nac } = carta;
  const s = ESCALA[tam];
  return (
    <svg className="carta" width={ancho} height={(ancho * 180) / 130} viewBox="0 0 130 180" role="img"
      aria-label={`${cant} pescadores, tamaño ${tam}, color ${color}, ${nac}`}>
      <rect x="3" y="5" width="126" height="174" rx="12" fill="#00000040" />
      <rect x="1" y="1" width="126" height="174" rx="12" fill={K} />
      <rect x="5" y="5" width="118" height="166" rx="9" fill="#bfe6e6" />
      <rect x="10" y="10" width="108" height="156" rx="7" fill="#fffefb" stroke="#4aa3ab" strokeWidth="1.2" strokeDasharray="5 2" />
      {POS[NUM[cant] - 1].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y - (1 - s) * 30}) scale(${s})`}><Pescador col={ROPA[color]} tipo={i} /></g>
      ))}
      <Bandera cx={18} cy={18} nac={nac} /><Bandera cx={110} cy={158} nac={nac} />
      <text x="116" y="23" textAnchor="end" fontSize="11" fontWeight="800" fill={K}>{nac}</text>
      <text x="13" y="163" fontSize="11" fontWeight="800" fill={K}>{nac}</text>
    </svg>
  );
}

export function Dorso({ ancho = 130 }: { ancho?: number }) {
  return (
    <svg width={ancho} height={(ancho * 180) / 130} viewBox="0 0 130 180" aria-hidden="true">
      <rect x="3" y="5" width="126" height="174" rx="12" fill="#00000040" />
      <rect x="1" y="1" width="126" height="174" rx="12" fill={K} />
      <rect x="7" y="7" width="114" height="162" rx="8" fill="none" stroke="#bfe6e6" strokeWidth="3" />
      <g stroke="#bfe6e6" strokeWidth="4" fill="none" strokeLinecap="round">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <g key={a} transform={`rotate(${a} 64 82)`}><path d="M64 82 V42" /><circle cx="64" cy="41" r="4" fill="#bfe6e6" stroke="none" /></g>
        ))}
        <circle cx="64" cy="82" r="31" />
      </g>
      <circle cx="64" cy="82" r="22" fill="#2f7f93" stroke="#bfe6e6" strokeWidth="2" />
      <path d="M50 82 q11 -13 25 0 q-14 13 -25 0z M75 82 l9 -8 v16z" fill="#fff" /><circle cx="57" cy="79" r="2" fill={K} />
      <g stroke="#4aa3ab" strokeWidth="2" fill="none">
        {[136, 148, 160].map((y) => <path key={y} d={`M14 ${y} q12 -8 25 0 t25 0 t25 0 t25 0`} />)}
      </g>
    </svg>
  );
}

export function Barco({ tipo, ancho = 130 }: { tipo: number; ancho?: number }) {
  return (
    <svg width={ancho} height={(ancho * 70) / 130} viewBox="0 0 130 70" aria-hidden="true">
      <rect x="3" y="5" width="126" height="64" rx="10" fill="#00000040" />
      <rect x="1" y="1" width="126" height="64" rx="10" fill="#5cc4b8" stroke={K} strokeWidth="2" />
      <g stroke="#8fdbd0" strokeWidth="1.5" fill="none">
        {[16, 30, 44, 58].flatMap((y, f) => [0, 1, 2, 3, 4, 5].map((i) => (
          <path key={`${y}-${i}`} d={`M${8 + i * 19 + (f % 2) * 6} ${y} q8 -9 16 0`} />
        )))}
      </g>
      <g stroke={K} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
        {tipo === 1 && <><path d="M42 40 V8 M42 10 L74 36 M42 14 L22 38" fill="none" /><path d="M70 40 v-17 h22 l5 17z" fill="#fff" /><path d="M75 27 h6 v6 h-6z M85 27 h6 v6 h-6z" fill="#8ed0f0" /><path d="M16 39 h96 q-6 17 -18 17 h-60 q-12 -4 -18 -17z" fill="#34508c" /></>}
        {tipo === 2 && <><path d="M60 42 V7" fill="none" /><path d="M63 9 q30 12 32 29 h-32z M57 14 q-22 10 -28 24 h28z" fill="#fff8e6" /><path d="M18 41 h92 q-8 15 -22 15 h-48 q-16 -2 -22 -15z" fill="#9a5b32" /></>}
        {tipo === 3 && <><path d="M72 22 v-13 h12 v13z" fill="#3d4250" /><circle cx="90" cy="8" r="5" fill="#fff" /><path d="M40 40 v-18 h50 v18z" fill="#fff" /><path d="M47 27 h8 v7 h-8z M61 27 h8 v7 h-8z M75 27 h8 v7 h-8z" fill="#8ed0f0" /><path d="M16 39 h98 l-14 17 h-70z" fill="#7a4fa3" /></>}
        <path d="M10 58 q9 -6 18 0 t18 0 t18 0 t18 0 t18 0 t18 0" fill="none" stroke="#fff" strokeWidth="2.4" />
      </g>
    </svg>
  );
}

export function Campana({ ancho = 160 }: { ancho?: number }) {
  return (
    <svg width={ancho} height={(ancho * 124) / 160} viewBox="0 0 160 124" aria-hidden="true">
      <defs>
        <radialGradient id="domo" cx="0.36" cy="0.3" r="0.85">
          <stop offset="0" stopColor="#ffffff" /><stop offset="0.65" stopColor="#eef1f4" /><stop offset="1" stopColor="#aeb8c4" />
        </radialGradient>
      </defs>
      <ellipse cx="80" cy="104" rx="68" ry="15" fill="#00000035" />
      <g stroke={K} strokeWidth="3" strokeLinejoin="round">
        <path d="M16 80 v14 c0 24 128 24 128 0 v-14z" fill="#262a33" />
        <ellipse cx="80" cy="80" rx="64" ry="17" fill="#3b404c" />
        <g className="domo">
          <path d="M24 79 C24 6 136 6 136 79 C118 94 42 94 24 79z" fill="url(#domo)" />
          <path d="M70 26 v-8 h20 v8z" fill="#8d97a5" />
          <ellipse cx="80" cy="15" rx="20" ry="10" fill="#262a33" />
          <path d="M43 66 C43 45 54 33 66 29" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
        </g>
      </g>
    </svg>
  );
}

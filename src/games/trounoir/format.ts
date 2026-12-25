const nombre = (v: number): string => {
  const chiffres = v >= 100 ? 0 : v >= 10 ? 1 : 2;
  return v.toLocaleString('fr-FR', { minimumFractionDigits: chiffres, maximumFractionDigits: chiffres });
};

const SUFFIXES: Array<[number, string]> = [
  [1e21, 'mille milliards de milliards'],
  [1e18, 'milliards de milliards'],
  [1e15, 'millions de milliards'],
  [1e12, 'mille milliards'],
  [1e9, 'milliards'],
  [1e6, 'millions'],
];

function grand(v: number, unite: string): [string, string] {
  for (const [seuil, mot] of SUFFIXES) {
    if (v >= seuil) return [nombre(v / seuil), `${mot} de ${unite}`];
  }
  if (v >= 1e4) return [Math.round(v).toLocaleString('fr-FR'), unite];
  return [nombre(v), unite];
}

export const MASSE_LUNE = 7.35e22;
export const MASSE_TERRE = 5.97e24;
export const MASSE_SOLEIL = 1.99e30;

/** Renvoie [nombre, unité] : des grammes aux masses solaires. */
export function formaterMasse(kg: number): [string, string] {
  if (kg < 1) return [nombre(kg * 1000), 'grammes'];
  if (kg < 1000) return [nombre(kg), 'kilos'];
  if (kg < MASSE_LUNE * 0.1) return grand(kg / 1000, 'tonnes');
  if (kg < MASSE_TERRE * 0.1) return grand(kg / MASSE_LUNE, 'Lunes');
  if (kg < MASSE_SOLEIL * 0.01) return grand(kg / MASSE_TERRE, 'Terres');
  return grand(kg / MASSE_SOLEIL, 'Soleils');
}

export const masseCourte = (kg: number): string => formaterMasse(kg).join(' ');

export function formaterDuree(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

export function formaterMiettes(v: number): string {
  if (v < 1e4) return Math.floor(v).toLocaleString('fr-FR');
  if (v < 1e6) return `${(v / 1e3).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} k`;
  return `${(v / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M`;
}

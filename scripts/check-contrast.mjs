// Comprueba el contraste WCAG 2.2 AA de los pares de color de la base visual.
// Lee los valores de apps/web/src/app/globals.css: si alguien cambia un color, esto lo revisa.
// Uso: pnpm check:contrast
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../apps/web/src/app/globals.css', import.meta.url), 'utf8');
const theme = Object.fromEntries(
  [...css.matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]),
);
// Colores de Tailwind usados directamente en componentes.
const fixed = { white: '#ffffff', 'stone-100': '#f5f5f4', 'stone-50': '#fafaf9' };
const color = (name) => {
  const value = theme[name] ?? fixed[name];
  if (!value) throw new Error(`Color desconocido: ${name}`);
  return value;
};

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
const ratio = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// [texto, fondo, uso, mínimo]. 4,5:1 para texto normal; 3:1 para indicadores no textuales.
const pairs = [
  ['white', 'brand-700', 'botón principal', 4.5],
  ['white', 'brand-800', 'botón principal al pasar', 4.5],
  ['white', 'danger-700', 'botón de peligro', 4.5],
  ['ink', 'surface', 'texto sobre el fondo', 4.5],
  ['ink', 'white', 'texto sobre tarjeta', 4.5],
  ['muted', 'surface', 'texto secundario sobre el fondo', 4.5],
  ['muted', 'white', 'texto secundario y marcadores de campo', 4.5],
  ['muted', 'stone-100', 'etiqueta neutra', 4.5],
  ['muted', 'stone-50', 'cabecera de tabla', 4.5],
  ['brand-700', 'white', 'enlaces y botón sin fondo', 4.5],
  ['brand-700', 'surface', 'enlaces sobre el fondo', 4.5],
  ['brand-700', 'brand-50', 'botón sin fondo al pasar', 4.5],
  ['brand-800', 'brand-50', 'etiqueta de marca', 4.5],
  ['accent-700', 'accent-50', 'etiqueta y aviso de acento', 4.5],
  ['success-800', 'success-50', 'aviso de éxito', 4.5],
  ['warning-800', 'warning-50', 'aviso de advertencia', 4.5],
  ['danger-700', 'danger-50', 'aviso de error', 4.5],
  ['danger-700', 'white', 'error de campo', 4.5],
  ['info-800', 'info-50', 'aviso informativo', 4.5],
  ['brand-600', 'surface', 'anillo de foco', 3],
  ['brand-600', 'white', 'anillo de foco sobre tarjeta', 3],
];

let failures = 0;
for (const [fg, bg, use, min] of pairs) {
  const value = ratio(color(fg), color(bg));
  const ok = value >= min;
  if (!ok) failures++;
  console.log(
    `${ok ? 'ok   ' : 'FALLA'} ${value.toFixed(2).padStart(5)}:1 (mín. ${min}) ${use} — ${fg} / ${bg}`,
  );
}
if (failures) {
  console.error(`\n${failures} par(es) no cumplen WCAG 2.2 AA.`);
  process.exit(1);
}
console.log('\nTodos los pares cumplen WCAG 2.2 AA.');

import type { MatchedPhoto } from '@marketplace/contracts';

interface Candidate {
  id: string;
  title: string;
  externalRef: string | null;
}

/** Sin tildes, mayúsculas ni símbolos: un archivo no puede llamarse «AB/12», pero sí «AB-12». */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** «A100-2», «A100_2», «A100 (2)»: otra foto de A100. */
const NUMBERED = /^(.*?\S)(?:\s*\((\d{1,2})\)|[\s_-]+(\d{1,2}))$/u;

/**
 * Relaciona cada archivo con una publicación por su nombre: primero el código y luego el título.
 * El nombre completo manda sobre el número final, porque «TUB-12» puede ser un código. Si sirve
 * para dos publicaciones no se elige ninguna.
 */
export function matchPhotos(names: string[], candidates: Candidate[]): MatchedPhoto[] {
  const byCode = index(candidates, ({ externalRef }) => externalRef?.trim().toUpperCase());
  const byPlainCode = index(candidates, ({ externalRef }) => externalRef && plain(externalRef));
  const byTitle = index(candidates, ({ title }) => plain(title));

  const find = (text: string): string[] =>
    byCode.get(text.toUpperCase()) ??
    byPlainCode.get(plain(text)) ??
    byTitle.get(plain(text)) ??
    [];

  return names.map((name) => {
    // Un celular o una Mac pueden escribir la tilde como un carácter aparte.
    const text = name
      .normalize('NFC')
      .replace(/\.[^.]*$/, '')
      .trim();
    let found = find(text);
    let position = 1;
    const numbered = NUMBERED.exec(text);
    if (!found.length && numbered) {
      found = find(numbered[1]!);
      position = Number(numbered[2] ?? numbered[3]);
    }
    if (found.length === 1) return { name, listingId: found[0]!, position, problem: null };
    return { name, listingId: null, position, problem: found.length ? 'AMBIGUOUS' : 'NOT_FOUND' };
  });
}

function index(candidates: Candidate[], keyOf: (item: Candidate) => string | null | undefined) {
  const map = new Map<string, string[]>();
  for (const item of candidates) {
    const key = keyOf(item);
    if (key) map.set(key, [...(map.get(key) ?? []), item.id]);
  }
  return map;
}

export type TextCompareOptions = Pick<Intl.CollatorOptions, 'sensitivity' | 'numeric'>;

const collatorCache = new Map<string, Intl.Collator>();

function cacheKey(language: string | undefined, options: TextCompareOptions | undefined): string {
  return `${language ?? ''}|${options?.sensitivity ?? ''}|${options?.numeric ?? ''}`;
}

/** Vergleicht zwei Texte nach den Regeln der angegebenen Sprache; ungueltige Sprachkennungen fallen auf die Standardsprache zurueck. */
export function compareText(a: string, b: string, language: string | undefined, options?: TextCompareOptions): number {
  const key = cacheKey(language, options);
  let collator = collatorCache.get(key);
  if (!collator) {
    try {
      collator = new Intl.Collator(language, options);
    } catch {
      collator = new Intl.Collator(undefined, options);
    }
    collatorCache.set(key, collator);
  }
  return collator.compare(a, b);
}

/** Wandelt Text nach den Regeln der angegebenen Sprache in Kleinbuchstaben um; ungueltige Sprachkennungen fallen auf die Standardsprache zurueck. */
export function toLowerCaseFor(text: string, language: string | undefined): string {
  try {
    return text.toLocaleLowerCase(language);
  } catch {
    return text.toLocaleLowerCase(undefined);
  }
}

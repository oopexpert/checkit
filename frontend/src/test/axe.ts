import axe from 'axe-core';

/**
 * Fuehrt axe-core auf einem Container aus. Die Kontrastregel ist aus, weil jsdom keine
 * Farben berechnen kann; Kontraste werden in contrast.test.ts rechnerisch geprueft.
 */
export async function runAxe(container: Element): Promise<axe.Result[]> {
  const results = await axe.run(container, {
    rules: { 'color-contrast': { enabled: false } },
  });
  return results.violations;
}

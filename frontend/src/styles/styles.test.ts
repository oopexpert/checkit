import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Vitest laeuft im Projektverzeichnis (frontend/); jsdom-URLs sind fuer node:fs ungeeignet.
const read = (name: string) => readFileSync(join(process.cwd(), 'src', 'styles', name), 'utf8');
const tokensCss = read('tokens.css');
const baseCss = read('base.css');

/** Liest `--name: #rrggbb;` aus tokens.css. */
function colorToken(name: string): string {
  const match = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`).exec(tokensCss);
  if (!match) throw new Error(`Farb-Token --${name} nicht gefunden`);
  return match[1];
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(foreground: string, background: string): number {
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

const pairs: Array<{ name: string; fg: string; bg: string; min: number }> = [
  { name: 'Text auf Hintergrund', fg: 'color-text', bg: 'color-background', min: 4.5 },
  { name: 'Text auf Flaeche (Statuszeile)', fg: 'color-text', bg: 'color-surface', min: 4.5 },
  { name: 'Navigationslink auf ruhiger Flaeche', fg: 'color-text', bg: 'color-surface', min: 4.5 },
  { name: 'Hinweistext auf Hintergrund', fg: 'color-text-muted', bg: 'color-background', min: 4.5 },
  { name: 'Hinweistext auf Flaeche (deaktivierter Button)', fg: 'color-text-muted', bg: 'color-surface', min: 4.5 },
  { name: 'Buttontext auf Aktionsfarbe', fg: 'color-on-action', bg: 'color-action', min: 4.5 },
  { name: 'Buttontext auf Aktionsfarbe (Hover)', fg: 'color-on-action', bg: 'color-action-hover', min: 4.5 },
  { name: 'Inhaltslink auf Hintergrund', fg: 'color-action', bg: 'color-background', min: 4.5 },
  { name: 'Inhaltslink auf Flaeche', fg: 'color-action', bg: 'color-surface', min: 4.5 },
  { name: 'Inhaltslink im Hover auf Hintergrund', fg: 'color-action-hover', bg: 'color-background', min: 4.5 },
  { name: 'Inhaltslink im Hover auf Flaeche', fg: 'color-action-hover', bg: 'color-surface', min: 4.5 },
  { name: 'Sekundaerer Buttontext im Hover auf Hintergrund', fg: 'color-action-hover', bg: 'color-background', min: 4.5 },
  { name: 'Sekundaerer Buttontext im Hover auf Flaeche', fg: 'color-action-hover', bg: 'color-surface', min: 4.5 },
  { name: 'Buttontext auf Gefahrenfarbe (destruktive Aktion)', fg: 'color-on-action', bg: 'color-status-error', min: 4.5 },
  { name: 'Button-Rand auf Hintergrund', fg: 'color-action', bg: 'color-background', min: 3 },
  { name: 'Rand des deaktivierten Buttons auf Hintergrund', fg: 'color-border', bg: 'color-background', min: 3 },
  { name: 'Fokusring auf Hintergrund', fg: 'color-focus', bg: 'color-background', min: 3 },
  { name: 'Fokusring auf Flaeche', fg: 'color-focus', bg: 'color-surface', min: 3 },
  { name: 'Symbol ok auf Flaeche', fg: 'color-status-ok', bg: 'color-surface', min: 3 },
  { name: 'Symbol Fehler auf Flaeche', fg: 'color-status-error', bg: 'color-surface', min: 3 },
  { name: 'Symbol unbekannt auf Flaeche', fg: 'color-status-unknown', bg: 'color-surface', min: 3 },
  { name: 'Warndreieck auf Kartenflaeche', fg: 'color-status-warning', bg: 'color-surface', min: 3 },
  { name: 'Text auf Warnflaeche (nicht bewertetes Pruefobjekt)', fg: 'color-text', bg: 'color-warning-surface', min: 4.5 },
  { name: 'Warndreieck auf Warnflaeche', fg: 'color-status-warning', bg: 'color-warning-surface', min: 3 },
  { name: 'Rahmen der Warnflaeche auf Hintergrund', fg: 'color-warning-border', bg: 'color-background', min: 3 },
  { name: 'Rahmen der Warnflaeche auf Warnflaeche', fg: 'color-warning-border', bg: 'color-warning-surface', min: 3 },
  { name: 'Balken bewertet auf Spur', fg: 'color-status-ok', bg: 'color-surface', min: 3 },
  { name: 'Balken begruendet nicht bewertet auf Spur', fg: 'color-warning-border', bg: 'color-surface', min: 3 },
  { name: 'Text auf Erfolgsflaeche (abgeschlossene Pruefung)', fg: 'color-text', bg: 'color-success-surface', min: 4.5 },
  { name: 'Rahmen der Erfolgsflaeche auf Hintergrund', fg: 'color-status-ok', bg: 'color-background', min: 3 },
  { name: 'Rahmen der Erfolgsflaeche auf Erfolgsflaeche', fg: 'color-status-ok', bg: 'color-success-surface', min: 3 },
  { name: 'Haken/Kreuz auf Symbol ok', fg: 'color-on-status', bg: 'color-status-ok', min: 3 },
  { name: 'Haken/Kreuz auf Symbol Fehler', fg: 'color-on-status', bg: 'color-status-error', min: 3 },
  { name: 'Haken/Kreuz auf Symbol unbekannt', fg: 'color-on-status', bg: 'color-status-unknown', min: 3 },
  { name: 'Fragezeichen auf Symbol offen (Aktionsfarbe)', fg: 'color-on-status', bg: 'color-action', min: 3 },
];

describe('Kontraste der Design-Tokens (WCAG 2.x)', () => {
  it.each(pairs)('$name erreicht mindestens $min:1', ({ fg, bg, min }) => {
    expect(contrast(colorToken(fg), colorToken(bg))).toBeGreaterThanOrEqual(min);
  });

  it('gibt die berechneten Verhaeltnisse aus (Dokumentation)', () => {
    const table = pairs.map(
      ({ name, fg, bg, min }) =>
        `${name}: ${colorToken(fg)} auf ${colorToken(bg)} = ${contrast(colorToken(fg), colorToken(bg)).toFixed(2)}:1 (Soll ${min}:1)`,
    );
    console.info(table.join('\n'));
    expect(table).toHaveLength(pairs.length);
  });
});

describe('Stylesheet-Regeln (UI-Standards)', () => {
  it('Komponenten-CSS enthaelt keine Rohfarben, nur Tokens', () => {
    expect(baseCss).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(baseCss).not.toMatch(/\brgba?\(|\bhsla?\(/);
  });

  it('Fokus ist sichtbar und wird nie ohne Ersatz entfernt', () => {
    expect(baseCss).toMatch(/:focus-visible\s*\{[^}]*outline:\s*var\(--focus-ring-width\)/);
    expect(baseCss).not.toMatch(/outline:\s*(none|0)\b/);
  });

  it('respektiert prefers-reduced-motion', () => {
    expect(baseCss).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*transition:\s*none/);
  });

  it('setzt Erfassungsnamen vor Feldinhalten und hebt den Fortschritt mit Haupttextfarbe hervor', () => {
    expect(baseCss).toMatch(/\.check-capture__rating\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/);
    expect(baseCss).toMatch(/\.check-capture__rating label\s*\{[^}]*word-break:\s*normal/);
    expect(baseCss).toMatch(/\.check-capture__rating-input\s*\{[^}]*grid-template-columns:\s*var\(--capture-field-width\) auto/);
    expect(baseCss).toMatch(/\.check-capture\s*\{[^}]*--capture-field-width:\s*6rem/);
    expect(baseCss).toMatch(/\.check-capture__rating \.check-capture__hint\s*\{[^}]*color:\s*var\(--color-text\)/);
    expect(contrast(colorToken('color-text'), colorToken('color-background'))).toBeGreaterThanOrEqual(7);
  });

  it('reserviert in der offenen Abschlussspalte die Datumszeile ohne sichtbaren Platzhalter', () => {
    expect(baseCss).toMatch(/\.check-overview__completed\s*>\s*dd:first-of-type\s*\{[^}]*min-block-size:\s*1lh/);
  });

  it('zeigt die Hauptaktion der Erfassung auch als Link (a) in voller Breite, mit Abstand und ohne Unterstreichung (a ist ohne display inline und ignorierte Breite und Abstand)', () => {
    expect(baseCss).toMatch(/\.check-capture__primary\s*\{[^}]*display:\s*flex[^}]*width:\s*100%[^}]*margin-block:\s*var\(--space-4\)[^}]*text-decoration:\s*none/);
  });

  it('entfernt die Unterstreichung bei Link-Buttons auch im Hover und Fokus', () => {
    expect(baseCss).toMatch(/a\.button\s*,\s*a\.button:hover\s*,\s*a\.button:focus\s*\{\s*text-decoration:\s*none/);
    expect(baseCss).toMatch(/:focus-visible\s*\{[^}]*outline:\s*var\(--focus-ring-width\)/);
  });

  it('formatiert nur das Begründungsdialogfeld wie andere Textfelder und mindestens 7 rem hoch', () => {
    expect(baseCss).toMatch(/\.confirm-dialog--reason h2\s*\{[^}]*font-size:\s*var\(--font-size-heading-2\)/);
    expect(baseCss).toMatch(/\.confirm-dialog--reason textarea\s*\{[^}]*min-height:\s*7rem[^}]*border:\s*var\(--border-width\) solid var\(--color-border\)[^}]*border-radius:\s*var\(--radius-1\)[^}]*background:\s*var\(--color-background\)[^}]*font:\s*inherit/);
    expect(baseCss).toMatch(/:focus-visible\s*\{[^}]*outline:\s*var\(--focus-ring-width\)/);
    expect(tokensCss).toMatch(/--font-size-heading-2:\s*1\.375rem/);
  });

  it('rahmt erledigte Bewertungen kraeftig gruen (Eingabefeld bzw. ganze Zeile) mit ausreichendem Kontrast', () => {
    // Der Rahmen darf die Zeilenhoehe nicht aendern (Layout bleibt beim Speichern stabil): Feld per inset-Schatten, Zeile per outline.
    expect(baseCss).toMatch(/\.check-capture__rating--rated \.check-capture__rating-input input\s*\{[^}]*border-color:\s*var\(--color-status-ok\)[^}]*box-shadow:\s*inset 0 0 0 calc\(var\(--focus-ring-width\) - var\(--border-width\)\) var\(--color-status-ok\)/);
    expect(baseCss).toMatch(/\.check-capture__rating--reasoned\s*\{[^}]*outline:\s*var\(--focus-ring-width\) solid var\(--color-status-ok\)/);
    expect(contrast(colorToken('color-status-ok'), colorToken('color-background'))).toBeGreaterThanOrEqual(3);
  });

  it('laesst unter der Fehlermeldung der Pruefungsuebersicht Abstand zu den Angaben', () => {
    expect(baseCss).toMatch(/\.check-overview__content\s*>\s*\.form-error\s*\{[^}]*margin-block-end:\s*var\(--space-6\)/);
  });

  it('laesst die Fehlermeldung einer Bewertungszeile die Spaltenbreite nicht bestimmen (sonst verbreitert sie die Zeile)', () => {
    expect(baseCss).toMatch(/\.check-capture__rating \.check-capture__rating-controls \.check-capture__rating-error\s*\{[^}]*grid-column:\s*1 \/ -1;[^}]*width:\s*0;[^}]*min-width:\s*100%/);
  });

  it('laesst zwischen Ladefehler-Meldung und "Erneut versuchen" Abstand', () => {
    expect(baseCss).toMatch(/div:not\(\[class\]\)\s*>\s*\.form-error\s*\+\s*\.button\s*\{[^}]*margin-block-start:\s*var\(--space-3\)/);
  });

  it('blendet das Begruendungsfeld des Pruefmerkmals aus, solange es nicht aktiviert ist (hidden darf nicht von display: grid ueberschrieben werden)', () => {
    expect(baseCss).toMatch(/\.check-capture__reason-field\[hidden\]\s*\{[^}]*display:\s*none/);
    expect(baseCss).toMatch(/\.check-capture__ratings\[hidden\]\s*\{[^}]*display:\s*none/);
  });

  it('markiert fehlerhafte Mengen- und Bewertungsfelder mit rotem Rand, der den gruenen Rand erledigter Bewertungen uebertrifft', () => {
    expect(baseCss).toMatch(/\.check-capture__quantity-field input\[aria-invalid='true'\],\s*\.check-capture__rating \.check-capture__rating-input input\[aria-invalid='true'\]\s*\{[^}]*border-color:\s*var\(--color-status-error\)/);
  });

  it('zeigt den Umschalter "Pruefmerkmal nicht bewerten" zentriert und im aktiven Zustand hervorgehoben (wie die Bewertungsknoepfe)', () => {
    expect(baseCss).toMatch(/\.check-capture__reason-toggle\s*\{[^}]*justify-content:\s*center/);
    expect(baseCss).toMatch(/\.check-capture__reason-toggle\[aria-pressed="true"\]\s*\{[^}]*border-color:\s*var\(--color-action\)/);
  });

  it('platziert den Speichern-Toast fixiert, klickdurchlaessig und mit semantischem Statusgrün', () => {
    expect(baseCss).toMatch(/\.check-capture__toast\s*\{[^}]*position:\s*fixed[^}]*pointer-events:\s*none/);
    expect(contrast(colorToken('color-on-status'), colorToken('color-status-ok'))).toBeGreaterThanOrEqual(4.5);
  });

  it('Bedienelemente sind mindestens 24 px gross (Ziel 44 px) und Basisschrift 16 px', () => {
    const target = /--target-size:\s*([\d.]+)rem/.exec(tokensCss);
    const body = /--font-size-body:\s*([\d.]+)rem/.exec(tokensCss);
    expect(Number(target?.[1]) * 16).toBeGreaterThanOrEqual(44);
    expect(Number(body?.[1]) * 16).toBeGreaterThanOrEqual(16);
    expect(baseCss).toMatch(/\.button\s*\{[^}]*min-height:\s*var\(--target-size\)/);
  });

  it('Seite hat keine feste Breite und der Ergebnisbereich reserviert Platz', () => {
    const withoutVisuallyHidden = baseCss.replace(/\.visually-hidden\s*\{[^}]*\}/, '');
    expect(withoutVisuallyHidden).not.toMatch(/(^|[\s;{])width:\s*\d+(px|rem)/);
    expect(baseCss).toMatch(/\.status-results\s*\{[^}]*min-height:/);
  });

  it('destruktive Buttonvariante ueberschreibt die Grundfarbe (hoehere Spezifitaet, nach .button)', () => {
    const danger = /\.button\.button--danger\s*\{[^}]*background:\s*var\(--color-status-error\)/.exec(baseCss);
    expect(danger).not.toBeNull();
    expect(baseCss).not.toMatch(/^\.button--danger\s*\{/m);
  });

  it('sekundaerer Button behaelt im Hover helle Flaeche und lesbare Aktionsfarbe mit hoeherer Spezifitaet', () => {
    const secondary = /\.button\.button--secondary\s*\{[^}]*background:\s*var\(--color-background\)[^}]*color:\s*var\(--color-action\)/.exec(baseCss);
    const hover = /\.button\.button--secondary:hover:not\(:disabled\)\s*\{[^}]*background:\s*var\(--color-surface\)[^}]*border-color:\s*var\(--color-action-hover\)[^}]*color:\s*var\(--color-action-hover\)/.exec(baseCss);
    expect(secondary).not.toBeNull();
    expect(hover).not.toBeNull();
    expect(baseCss).not.toMatch(/^\.button--secondary(?:\s|:)/m);
    expect(baseCss.indexOf(secondary![0])).toBeGreaterThan(baseCss.indexOf(/\.button\s*\{/.exec(baseCss)![0]));
    expect(baseCss.indexOf(hover![0])).toBeGreaterThan(baseCss.indexOf(/\.button:hover:not\(:disabled\)\s*\{/.exec(baseCss)![0]));
    expect(contrast(colorToken('color-action-hover'), colorToken('color-surface'))).toBeGreaterThanOrEqual(4.5);
  });

  it('Kontomenü-Hover verwendet kontrastreiche Tokenfarben und der Menueintrag bleibt unverziert', () => {
    expect(baseCss).toMatch(/\.account-menu__trigger:hover[\s\S]*background:\s*var\(--color-surface\)[\s\S]*color:\s*var\(--color-action-hover\)/);
    expect(baseCss).toMatch(/\.account-menu__link-control:hover\s*\{[^}]*background:\s*var\(--color-surface\)[^}]*color:\s*var\(--color-action-hover\)[^}]*text-decoration:\s*none/);
    expect(contrast(colorToken('color-action-hover'), colorToken('color-surface'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colorToken('color-action-hover'), colorToken('color-background'))).toBeGreaterThanOrEqual(4.5);
  });

  it('Navigationslinks sind unverziert, kontrastreich und erhalten Hover sowie Aktivbalken', () => {
    expect(baseCss).toMatch(/\.app-header \.app-nav a\s*\{[^}]*color:\s*var\(--color-text\)[^}]*text-decoration:\s*none/);
    expect(baseCss).toMatch(/\.app-header \.app-nav a:visited\s*\{[^}]*color:\s*var\(--color-text\)/);
    expect(baseCss).toMatch(/\.app-header \.app-nav a:hover\s*\{[^}]*background:\s*var\(--color-surface\)[^}]*color:\s*var\(--color-action\)[^}]*text-decoration:\s*none/);
    expect(baseCss).toMatch(/\.app-header \.app-nav a\[aria-current='page'\]\s*\{[^}]*box-shadow:\s*inset 0 calc\(-1 \* var\(--focus-ring-width\)\) 0 var\(--color-action\)/);
    expect(contrast(colorToken('color-text'), colorToken('color-surface'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colorToken('color-action'), colorToken('color-surface'))).toBeGreaterThanOrEqual(4.5);
  });

  it('Inhaltslinks sind unterstrichen, besuchen/hovern konsistent und lassen Navigation sowie Knopflinks aus', () => {
    const selector = String.raw`\.page a:not\(\.button\):not\(\.app-brand\):not\(\.skip-link\)`;
    expect(baseCss).toMatch(new RegExp(`${selector}\\s*\\{[^}]*color:\\s*var\\(--color-action\\)[^}]*text-decoration-thickness:\\s*1px[^}]*text-underline-offset:\\s*0\\.18em[^}]*text-decoration-skip-ink:\\s*none`));
    expect(baseCss).toMatch(new RegExp(`${selector}:visited\\s*\\{[^}]*color:\\s*var\\(--color-action\\)`));
    expect(baseCss).toMatch(new RegExp(`${selector}:hover\\s*\\{[^}]*color:\\s*var\\(--color-action-hover\\)[^}]*text-decoration-thickness:\\s*2px`));
    expect(baseCss).not.toMatch(/\.app-nav\s+a[^{}]*text-decoration/);
    expect(baseCss).toMatch(/\.app-brand\s*\{[^}]*text-decoration:\s*none/);
    expect(baseCss).toMatch(/\.app-brand img\s*\{[^}]*display:\s*block[^}]*width:\s*min\(10rem, 100%\)[^}]*height:\s*auto/);
    expect(baseCss).toMatch(/\.login-logo\s*\{[^}]*display:\s*block[^}]*width:\s*min\(100%, 20rem\)[^}]*height:\s*auto[^}]*margin:\s*0 auto var\(--space-6\)/);
    expect(baseCss).toMatch(/\.skip-link\s*\{/);
    expect(baseCss).toMatch(/\.user-form__actions\s+\.button\s*\{[^}]*text-decoration:\s*none/);
    expect(baseCss).toMatch(/\.page a:not\(\.button\):not\(\.app-brand\):not\(\.skip-link\)/);
  });

  it('.page-heading umschliesst nur den Text und laesst lange Namen umbrechen', () => {
    expect(baseCss).toMatch(/\.page-heading\s*\{[^}]*width:\s*fit-content[^}]*max-width:\s*100%[^}]*overflow-wrap:\s*anywhere/);
  });

  it('Zuordnungszeilen trennen Marke und Aktion mit Flex-Gap und erlauben Umbruch', () => {
    expect(baseCss).toMatch(/\.assignment-list li\s*\{[^}]*display:\s*flex[^}]*flex-wrap:\s*wrap[^}]*gap:\s*var\(--space-3\)/);
    expect(baseCss).toMatch(/\.assignment-list__content\s*\{[^}]*display:\s*flex[^}]*flex-wrap:\s*wrap[^}]*min-width:\s*0/);
    expect(baseCss).toMatch(/\.assignment-list li\s*>\s*\.button\s*\{[^}]*margin-inline-start:\s*auto/);
    expect(baseCss).toMatch(/\.assignment-list \.users-new\s*\{[^}]*margin-inline-start:\s*0/);
  });

  it('Zuletzt-bearbeitet-Zeilen umbrechen und Links erhalten die Touch-Zielgroesse', () => {
    expect(baseCss).toMatch(/\.recent-changes__item\s*\{[^}]*display:\s*flex[^}]*flex-wrap:\s*wrap/);
    expect(baseCss).toMatch(/\.recent-changes__item\s*>\s*\*\s*\{[^}]*overflow-wrap:\s*anywhere/);
    expect(baseCss).toMatch(/\.recent-changes__name\s*\{[^}]*min-height:\s*var\(--target-size\)/);
    expect(baseCss).toMatch(/\.recent-changes__loading\s*\{[^}]*min-height:/);
    expect(contrast(colorToken('color-action'), colorToken('color-background'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(colorToken('color-text-muted'), colorToken('color-background'))).toBeGreaterThanOrEqual(4.5);
  });
});

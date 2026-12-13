// Laeuft einmal im Hauptprozess von vitest, bevor die Test-Worker starten (sie erben die Umgebung).
// Die Tests pruefen Datum und Uhrzeit in der deutschen Ortszeit der Oberflaeche; ohne feste Zeitzone haengen sie von
// der Zeitzone des Rechners ab (auf einem GitHub-Runner in UTC schlugen fuenf Tests fehl).
export default function setup(): void {
  process.env.TZ = 'Europe/Berlin';
}

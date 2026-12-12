import { evaluate, waitExpression, until, safeDiagnosticText } from './browser.mjs'
import { click, fill, navigateDirect } from './ui.mjs'
import { accounts } from '../dataset.mjs'
import { S } from './state.mjs'
import { ApiClient } from './api.mjs'
import { baseUrl, newPassword } from './config.mjs'

export async function logout(label = 'Abmelden') {
  // Das Kontomenue schliesst, sobald der Fokus den Bereich verlaesst. Laedt die Seite gerade (z. B. PageHeading mit
  // focusOnMount setzt den Fokus auf die h1), schliesst das Menue zwischen Oeffnen und Klick. Abmelden endet immer auf
  // /login; bleibt die Seite stehen, wird das Oeffnen und Klicken bis zu dreimal wiederholt.
  const panelVisible = `(() => { const trigger=document.querySelector('.account-menu__trigger'); const panel=document.querySelector('.account-menu__panel'); return trigger?.getAttribute('aria-expanded') === 'true' && !!panel && panel.getBoundingClientRect().height > 0 && getComputedStyle(panel).visibility !== 'hidden' })()`
  for (let attempt = 1; attempt <= 3; attempt++) {
    if (!await evaluate(`Boolean(${panelVisible})`)) await click('document.querySelector(\'.account-menu__trigger\')', `${label}: Kontomenue oeffnen`)
    await waitExpression(panelVisible, `${label}: Kontomenue sichtbar`)
    await click('document.querySelector(\'.account-menu__logout\')', label)
    try { await until(() => evaluate(`location.pathname === '/login'`), `${label}: Anmeldeseite`, 3000); return } catch (error) {
      if (attempt === 3) return
      console.log(`HINWEIS Abmelden ohne Wirkung, Kontomenue schloss vermutlich beim Seitenladen; Versuch ${attempt + 1}: ${safeDiagnosticText(label, 80)}`)
    }
  }
}

export async function loginAs(accountKey, label = `Anmeldung ${accountKey}`) {
  const account = accounts[accountKey]
  if (!account) throw new Error(`Unbekanntes Seed-Konto ${accountKey}`)
  if (S.loggedIn) await logout(`${label}: abmelden`)
  await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, `${label}: Login`)
  S.loggedIn = false
  await fill('#username', account.username)
  await fill('#password', account.password)
  await click(`document.querySelector('button[type=submit]')`, `${label}: anmelden`)
  await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(account.username)})`, `${label}: angemeldet`)
  S.loggedIn = true
}

export async function apiSession(accountKey) {
  const account = typeof accountKey === 'string' ? accounts[accountKey] : accountKey
  if (!account) throw new Error(`Unbekanntes Seed-Konto ${String(accountKey)}`)
  const client = new ApiClient(baseUrl, account.username)
  await client.login(account.username, account.password)
  return client
}

export async function ensureAdministrator(label) {
  if (S.loggedIn && await evaluate(`document.querySelector('.app-account')?.innerText.includes('security_admin')`)) return
  if (S.loggedIn) {
    await logout(`${label}: abmelden`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, `${label}: Login`)
    S.loggedIn = false
  } else {
    await navigateDirect(`${baseUrl}/login`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, `${label}: Login`)
  }
  await fill('#username', 'security_admin'); await fill('#password', newPassword)
  await click(`document.querySelector('button[type=submit]')`, `${label}: als Administrator anmelden`)
  await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, `${label}: Administrator angemeldet`)
  S.loggedIn = true
}

export async function deleteClientAsAdministrator(clientName, label) {
  await ensureAdministrator(label)
  const status = await evaluate(`(async()=>{
    const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json())
    return fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(clientName)}),{method:'DELETE',headers:{'X-CSRF-Token':session.csrfToken},cache:'no-store'}).then(r=>r.status)
  })()`)
  if (status !== 204 && status !== 404) throw new Error(`${label}: Mandant löschen ergab ${status}`)
  return status
}

export async function verifyManagerLoginOverApi(username, password) {
  if (username === '__probe_login__') throw new Error('Probe: erwarteter Anmeldename wurde erreicht')
  const sessionResponse = await fetch(`${baseUrl}/api/auth/session`, { cache: 'no-store' })
  const session = await sessionResponse.json()
  if (!sessionResponse.ok || typeof session.csrfToken !== 'string') throw new Error(`API session setup fehlgeschlagen (${sessionResponse.status})`)
  const cookieHeader = sessionResponse.headers.getSetCookie().map((cookie) => cookie.split(';', 1)[0]).join('; ')
  const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST', headers: { Cookie: cookieHeader, 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
    body: JSON.stringify({ username, password }), cache: 'no-store',
  })
  const body = await loginResponse.json()
  return { status: loginResponse.status, authenticatedUsername: body.user?.username ?? '', passwordChangeRequired: body.user?.passwordChangeRequired ?? null,
    permissions: body.user?.permissions ?? null, csrfPresent: typeof body.csrfToken === 'string' }
}

export function clientContentCountPhrase(count, singular, plural) {
  return `${count} ${count === 1 ? singular : plural}`
}

export function assertClientDeleteCounts(text, counts, description) {
  const expected = [
    [counts.profiles, 'Prüfprofil', 'Prüfprofile'],
    [counts.categories, 'Kategorie', 'Kategorien'],
    [counts.checkElementTypes, 'Prüfmerkmaltyp', 'Prüfmerkmaltypen'],
    [counts.unitsUnderTest, 'Prüfobjekt', 'Prüfobjekte'],
  ]
  for (const [count, singular, plural] of expected) {
    if (count > 0) {
      const phrase = clientContentCountPhrase(count, singular, plural)
      if (!text.includes(phrase)) throw new Error(`${description} erwartet „${phrase}“: ${text}`)
    } else if (new RegExp(`\\b\\d+\\s+(?:${singular}|${plural})\\b`).test(text)) {
      throw new Error(`${description} enthält unerwartet ${singular}/${plural}: ${text}`)
    }
  }
  if (counts.releasedProfiles > 0) {
    const releasedProfilePhrase = counts.releasedProfiles === 1
      ? 'davon 1 freigegebenes Prüfprofil'
      : `davon ${counts.releasedProfiles} freigegebene Prüfprofile`
    if (!text.includes(releasedProfilePhrase)) throw new Error(`${description} erwartet „${releasedProfilePhrase}“: ${text}`)
  }
  if (!expected.some(([count]) => count > 0)) throw new Error(`${description} erwartet mindestens einen Inhalt: ${text}`)
}

export async function readDemoClientContentCountsAsAdministrator(clientName) {
  return evaluate(`fetch(${JSON.stringify(`/api/clients/${encodeURIComponent(clientName)}`)},{cache:'no-store'})
    .then(async response=>({status:response.status,counts:(await response.json()).counts}))`)
}

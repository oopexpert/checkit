// Kleiner API-Client fuer die Datenbasis (Node 22+, globales fetch, kein Browser).
// Ein Client gehoert genau einem Benutzer: eigener Cookie-Speicher, eigenes CSRF-Token.
// Fehlertexte nennen Methode, Pfad, Status und den Fehlercode des Backends, nie Anfrage-Bodies (Passwoerter).

export class ApiError extends Error {
  constructor(method, path, status, code, expected) {
    super(`${method} ${path} -> ${status}${code ? ` ${code}` : ''} (erwartet ${expected.join('/')})`)
    this.name = 'ApiError'
    this.method = method
    this.path = path
    this.status = status
    this.code = code
  }
}

export class ApiClient {
  #base
  #jar = new Map()
  #csrf = null
  #label
  #timeoutMs
  calls = 0

  /**
   * @param {string} baseUrl Backend-Adresse, z. B. http://127.0.0.1:38090
   * @param {string} label Name des Benutzers nur fuer Meldungen (kein Passwort)
   */
  constructor(baseUrl, label = '', timeoutMs = 20000) {
    this.#base = baseUrl.replace(/\/+$/, '')
    this.#label = label
    this.#timeoutMs = timeoutMs
  }

  get label() { return this.#label }

  #storeCookies(response) {
    for (const raw of response.headers.getSetCookie()) {
      const [pair, ...attributes] = raw.split(';')
      const index = pair.indexOf('=')
      if (index < 1) continue
      const name = pair.slice(0, index).trim()
      const value = pair.slice(index + 1).trim()
      const expired = attributes.some((attribute) => /^\s*max-age\s*=\s*0\s*$/i.test(attribute))
      if (expired || value === '') this.#jar.delete(name)
      else this.#jar.set(name, value)
    }
  }

  async #send(method, path, body, headers) {
    this.calls++
    const cookie = [...this.#jar].map(([name, value]) => `${name}=${value}`).join('; ')
    const init = {
      method,
      headers: { Accept: 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      signal: AbortSignal.timeout(this.#timeoutMs),
      cache: 'no-store',
    }
    if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json'
      init.body = JSON.stringify(body)
    }
    const response = await fetch(`${this.#base}${path}`, init)
    this.#storeCookies(response)
    const text = await response.text()
    let data = null
    if (text) { try { data = JSON.parse(text) } catch { data = null } }
    return { status: response.status, data }
  }

  /** Holt das CSRF-Token (und das CSRF-Cookie) per GET /api/auth/session. */
  async refreshCsrf() {
    const { status, data } = await this.#send('GET', '/api/auth/session')
    if (status !== 200 || typeof data?.csrfToken !== 'string') throw new ApiError('GET', '/api/auth/session', status, data?.code, [200])
    this.#csrf = data.csrfToken
    return data
  }

  /** Meldet an; liefert den Benutzer-Teil der Antwort (username, passwordChangeRequired, permissions). */
  async login(username, password) {
    if (this.#csrf === null) await this.refreshCsrf()
    const { status, data } = await this.#send('POST', '/api/auth/login', { username, password }, { 'X-CSRF-Token': this.#csrf })
    if (status !== 200) throw new ApiError('POST', `/api/auth/login (${username})`, status, data?.code, [200])
    this.#csrf = data.csrfToken
    return data.user
  }

  /** Passwortwechsel der angemeldeten Sitzung (auch beim erzwungenen ersten Wechsel); danach neues CSRF-Token. */
  async changePassword(currentPassword, newPassword) {
    await this.request('POST', '/api/auth/password', { currentPassword, newPassword }, [204])
    await this.refreshCsrf()
  }

  /**
   * Allgemeiner Aufruf mit Statuspruefung. Bei 403 CSRF_INVALID wird das Token einmal erneuert und wiederholt
   * (die Ablehnung passiert vor dem Handler, es gab also keine Wirkung).
   * @returns {Promise<any>} geparster JSON-Body (oder null)
   */
  async request(method, path, body, expected = [200, 201, 204]) {
    const mutating = method !== 'GET'
    if (mutating && this.#csrf === null) await this.refreshCsrf()
    let result = await this.#send(method, path, body, mutating ? { 'X-CSRF-Token': this.#csrf } : {})
    if (mutating && result.status === 403 && result.data?.code === 'CSRF_INVALID') {
      await this.refreshCsrf()
      result = await this.#send(method, path, body, { 'X-CSRF-Token': this.#csrf })
    }
    if (!expected.includes(result.status)) throw new ApiError(method, path, result.status, result.data?.code, expected)
    return result.data
  }

  get(path, expected = [200]) { return this.request('GET', path, undefined, expected) }
  post(path, body, expected = [201]) { return this.request('POST', path, body ?? {}, expected) }
  put(path, body, expected = [200, 201]) { return this.request('PUT', path, body ?? {}, expected) }
  delete(path, expected = [204]) { return this.request('DELETE', path, undefined, expected) }
}

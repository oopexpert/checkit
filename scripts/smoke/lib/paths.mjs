export function installPaths(ctx) {
  const { K, CHECK_IDS, FREIGABE, accounts, S, logout, fill, click, waitExpression } = ctx

  K.checkBase = '/my-clients/Abschluss/checks'
  K.checkUrl = (key, suffix = '/summary') => `${K.checkBase}/${CHECK_IDS[key]}${suffix}`
  K.completionPath = (key) => `/api/clients/Abschluss/checks/${CHECK_IDS[key]}/completion`

  const releaseClientPath = (clientName) => `/my-clients/${encodeURIComponent(clientName)}`
  K.releaseProfileListPath = (clientName) => `${releaseClientPath(clientName)}/profiles`
  K.releaseProfilePath = (clientName, profileName) => `${K.releaseProfileListPath(clientName)}/${encodeURIComponent(profileName)}`

  const deleteClientPath = (clientName) => `/clients/${encodeURIComponent(clientName)}/rename`
  const clientDeleteTrigger = (clientName) => `button[aria-label=${JSON.stringify(`Mandant ‚${clientName}‘ mit allen Daten löschen`)}]`
  K.profileDeleteTrigger = (profileName) => `button[aria-label=${JSON.stringify(`Prüfprofil ‚${profileName}‘ löschen`)}]`

  K.inspectLogin = async (account, label) => {
    await logout(`${label}: abmelden`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, `${label}: Login`)
    S.loggedIn = false
    await fill('#username', accounts[account].username)
    await fill('#password', accounts[account].password)
    await click(`document.querySelector('button[type=submit]')`, `${label}: anmelden`)
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(accounts[account].username)})`, `${label}: angemeldet`)
    S.loggedIn = true
  }

  K.allDeleteName = FREIGABE.allesLoeschen.name
  K.allDeleteClientPath = deleteClientPath(K.allDeleteName)
  K.allDeleteTrigger = clientDeleteTrigger(K.allDeleteName)
}

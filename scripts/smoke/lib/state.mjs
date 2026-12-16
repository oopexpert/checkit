// Gemeinsamer, veraenderlicher Zustand des Smoke-Tests und seiner Abschnitte.
export const S = {
  dataPhase: false,
  inLoginPretest: false,
  activeDataSection: undefined,
  activeDataGroup: undefined,
  prepareDataSection: async () => {},
  profile: undefined,
  chrome: undefined,
  socket: undefined,
  nextId: 0,
  lastNetworkActivity: 0,
  loggedIn: false,
  pageTargetId: undefined,
  consecutiveCdpTimeouts: 0,
  browserDead: false,
  us421CheckId: undefined,
  startedCheckId: undefined,
}

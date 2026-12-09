import { StrictMode, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { createRoot } from 'react-dom/client';
import { createMemoryRouter, RouterProvider, useNavigate } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import { useTranslation } from 'react-i18next';
import { createI18n } from '../i18n';
import '../styles/tokens.css';
import '../styles/base.css';
import './sandbox.css';
import { registry, type SandboxEntry, type Scenario, type SandboxControl } from './registry';
import { FakeCategoryBackend } from './fakeCategoryBackend';
import { FakeProfileBackend } from './fakeProfileBackend';

type SandboxState = { entry: SandboxEntry; current: Scenario; backend: FakeCategoryBackend; profileBackend: FakeProfileBackend; marker?: string; delay: number; dirty: boolean; setDirty(value: boolean): void; setMarker(value: string | undefined): void; setLogs(value: (old: string[]) => string[]): void; openDiscard(): void; discardOpen: boolean; closeDiscard(): void; confirmDiscard(): void; setDiscardConfirm(callback: () => void): void };

function App() {
  const { t } = useTranslation();
  const [entryId, setEntryId] = useState(registry[0].id);
  const entry = registry.find(({ id }) => id === entryId) ?? registry[0];
  const [scenarioId, setScenarioId] = useState(entry.scenarios[0].id);
  const scenarioKey = entry.scenarios.some(({ id }) => id === scenarioId) ? scenarioId : entry.scenarios[0].id;
  const current = entry.scenarios.find(({ id }) => id === scenarioKey) ?? entry.scenarios[0];
  const [delay, setDelay] = useState(0);
  const [epoch, setEpoch] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const [marker, setMarker] = useState<string>();
  const [dirty, setDirty] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [discardConfirm, setDiscardConfirm] = useState<() => void>(() => () => undefined);
  const routeState = useRef<SandboxState>(null!);
  const routerRef = useRef<ReturnType<typeof createMemoryRouter> | undefined>(undefined);
  const backend = useMemo(() => {
    const instance = new FakeCategoryBackend();
      current.setup({ backend: instance, log: () => undefined, go: () => undefined, client: 'Demo', clearMarker: () => undefined,
      useLeaveGuard: () => ({ state: 'unblocked', reset: () => undefined, proceed: () => undefined, location: undefined }), openDiscard: () => undefined, cancelDiscard: () => undefined });
    return instance;
  }, [scenarioId, epoch]);
  const profileBackend = useMemo(() => {
    const instance = new FakeProfileBackend();
    current.setup({ backend, profileBackend: instance, log: () => undefined, go: () => undefined, client: 'Demo', clearMarker: () => undefined,
      useLeaveGuard: () => ({ state: 'unblocked' }), openDiscard: () => undefined, cancelDiscard: () => undefined });
    return instance;
  }, [scenarioId, epoch, backend]);
  routeState.current = { entry, current, backend, profileBackend, marker, delay, dirty, setDirty, setMarker, setLogs,
    openDiscard: () => setDiscardOpen(true), discardOpen, closeDiscard: () => setDiscardOpen(false), confirmDiscard: () => { setDiscardOpen(false); setDirty(false); }, setDiscardConfirm };
  const router = useMemo(() => createMemoryRouter([{ path: '*', element: <SandboxRoute state={routeState} /> }],
  { initialEntries: [sandboxPath(entry.id)] }), []);
  routerRef.current = router;
  useEffect(() => { backend.delayMs = delay; }, [backend, delay]);
  useEffect(() => { profileBackend.delayMs = delay; }, [profileBackend, delay]);
  return <div className="sandbox-layout">
       <nav aria-label={t('sandbox.title')}><h1>{t('sandbox.title')}</h1>{registry.map((item) => <button key={item.id} type="button" onClick={() => { setEntryId(item.id); setScenarioId(item.scenarios[0].id); routerRef.current?.navigate(sandboxPath(item.id)); }}>{item.title}</button>)}</nav>
    <main><div className="sandbox-controls"><label>{t('sandbox.scenario')} <select value={scenarioKey} onChange={(e) => setScenarioId(e.target.value)}>{entry.scenarios.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
      <label>{t('sandbox.delay')} <input type="number" min="0" value={delay} onChange={(e) => setDelay(Number(e.target.value))} /></label>
      <button type="button" onClick={() => { setLogs([]); setMarker(undefined); setDirty(false); setEpoch((value) => value + 1); routerRef.current?.navigate(routerRef.current.state.location.pathname); }}>{t('sandbox.reload')}</button></div>
      <p>{t('sandbox.scenarios')}: {entry.scenarios.map((item) => <button key={item.id} type="button" aria-pressed={item.id === scenarioKey}
        onClick={() => setScenarioId(item.id)}>{item.title}</button>)}</p>
      <RouterProvider router={router} /><section aria-label={t('sandbox.log')}><h2>{t('sandbox.log')}</h2><ul aria-live="polite">{logs.map((line, index) => <li key={`${index}-${line}`}>{line}</li>)}</ul></section>
      {discardOpen && <div role="dialog" aria-modal="true"><h2>{t('sandbox.discardTitle')}</h2><p>{t('sandbox.discardDescription')}</p><button autoFocus onClick={() => setDiscardOpen(false)}>{t('sandbox.continueEditing')}</button><button onClick={discardConfirm}>{t('sandbox.discard')}</button></div>}
    </main></div>;
}

function sandboxPath(entryId: string): string {
  if (entryId === 'category-create') return '/my-clients/Demo/categories/new';
  if (entryId === 'profiles') return '/my-clients/Demo/profiles';
  if (entryId === 'profile-create') return '/my-clients/Demo/profiles/new';
  if (entryId === 'profile-rename') return '/my-clients/Demo/profiles/Standard/rename';
  if (entryId === 'category-rename') return '/my-clients/Demo/categories/B%C3%BCro/rename';
  if (entryId === 'check-element-type-create') return '/my-clients/Demo/check-element-types/new';
  if (entryId === 'check-element-type-edit') return '/my-clients/Demo/check-element-types/Fenster/edit';
  if (entryId === 'check-element-types') return '/my-clients/Demo/check-element-types';
  if (entryId === 'units-under-test') return '/my-clients/Demo/units-under-test';
  if (entryId === 'unit-under-test-create') return '/my-clients/Demo/units-under-test/new';
  if (entryId === 'unit-under-test-detail') return '/my-clients/Demo/units-under-test/WC';
  return '/my-clients/Demo/categories';
}

function SandboxRoute({ state }: { state: MutableRefObject<SandboxState> }) {
  const navigate = useNavigate();
  const { current: scenario, backend, profileBackend, marker, delay, setDirty, setMarker, setLogs, openDiscard, discardOpen, closeDiscard, confirmDiscard, setDiscardConfirm } = state.current;
  backend.delayMs = delay;
  const control: SandboxControl = { backend, profileBackend, client: 'Demo', initialMarker: marker, log: (text: string) => setLogs((old) => [text, ...old].slice(0, 30)), clearMarker: () => setMarker(undefined),
    go: (path: string, nextState?: unknown) => { navigate(path, { state: nextState }); const name = (nextState as { newlyCreated?: string } | undefined)?.newlyCreated; if (name) setMarker(name); },
      useLeaveGuard: (isDirty) => ({ state: isDirty && discardOpen ? 'blocked' : 'unblocked', reset: closeDiscard, proceed: () => { confirmDiscard(); navigate(state.current.entry.id.startsWith('profile') ? `/my-clients/Demo/profiles` : `/my-clients/Demo/categories`); } }),
     openDiscard: () => { setDiscardConfirm(() => () => { confirmDiscard(); navigate(state.current.entry.id.startsWith('profile') ? `/my-clients/Demo/profiles` : `/my-clients/Demo/categories`); }); openDiscard(); }, cancelDiscard: closeDiscard };
  return <div onChange={(event) => { if ((event.target as HTMLElement).tagName === 'INPUT') setDirty(true); }}>{state.current.entry.render(scenario, control)}</div>;
}

const root = document.getElementById('root');
if (!root) throw new Error('Root element missing');
const i18n = createI18n({}, { language: 'de' });
createRoot(root).render(<StrictMode><I18nextProvider i18n={i18n}><App /></I18nextProvider></StrictMode>);

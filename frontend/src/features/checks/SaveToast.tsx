export function SaveToast({ visible, announced, label }: { visible: boolean; announced: boolean; label: string }) {
  return <>
    {visible && <div className="check-capture__toast" aria-hidden="true">
      <svg viewBox="0 0 24 24" focusable="false">
        <path d="m6 12 4 4 8-8" />
      </svg>
    </div>}
    <span className="visually-hidden" role="status" aria-live="polite">{announced ? label : ''}</span>
  </>;
}

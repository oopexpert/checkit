interface CountConflictNoticeProps {
  intro: string;
  hint: string;
}

export function CountConflictNotice({ intro, hint }: CountConflictNoticeProps) {
  return <div className="confirm-dialog__error" role="alert">
    <p>{intro}</p>
    <p>{hint}</p>
  </div>;
}

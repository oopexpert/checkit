import type { ReactNode } from 'react';

interface FormFieldProps {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  hintId?: string;
  error?: ReactNode;
  errorId?: string;
  children: ReactNode;
}

export function FormField({ id, label, hint, hintId, error, errorId, children }: FormFieldProps) {
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      {hint && <p className="form-hint" id={hintId}>{hint}</p>}
      {children}
      {error && <p className="field-error" id={errorId}>{error}</p>}
    </div>
  );
}

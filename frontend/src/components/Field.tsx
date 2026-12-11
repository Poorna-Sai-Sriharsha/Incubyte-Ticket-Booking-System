import { useId } from 'react';
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from 'react';

interface FieldShellProps {
  label: string;
  error?: string;
  hint?: string;
  /** A custom input id, so the label always points at the real control. */
  id?: string;
  children: (ids: { inputId: string; describedBy?: string }) => ReactNode;
}

export function Field({ label, error, hint, id, children }: FieldShellProps) {
  const generated = useId();
  const inputId = id ?? `field-${generated}`;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-medium text-cream">
        {label}
      </label>
      {children({ inputId, describedBy: describedBy || undefined })}
      {hint ? (
        <p id={hintId} className="text-xs text-mist">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export const inputClasses =
  'w-full rounded-xl border border-cream/20 bg-ink-900 px-3 py-2 text-cream placeholder:text-mist/60 focus:border-amber-brand focus:outline-none';

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
}

export function TextField({ label, error, hint, id, ...props }: TextFieldProps) {
  return (
    <Field label={label} error={error} hint={hint} id={id}>
      {({ inputId, describedBy }) => (
        <input
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={inputClasses}
          {...props}
        />
      )}
    </Field>
  );
}

export interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  error?: string;
  hint?: string;
}

export function SelectField({ label, error, hint, id, children, ...props }: SelectFieldProps) {
  return (
    <Field label={label} error={error} hint={hint} id={id}>
      {({ inputId, describedBy }) => (
        <select
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={inputClasses}
          {...props}
        >
          {children}
        </select>
      )}
    </Field>
  );
}

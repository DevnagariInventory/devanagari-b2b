"use client";

import { useId, useState, useTransition } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Field, FormFooter, formErrorOf, inputCls, type SubmitFn } from "./Field";
import type { FieldErrors } from "@/lib/validation";

export interface FieldDef<K extends string = string> {
  key: K;
  label: string;
  type?: "text" | "textarea" | "select" | "date" | "password";
  options?: { value: string; label: string }[];
  placeholder?: string;
  inputMode?: "numeric" | "decimal" | "text" | "tel" | "email";
  /** Spans both columns. */
  full?: boolean;
  /** Suggestions shown while typing (the user can still type anything). */
  suggestions?: readonly string[];
  readOnly?: boolean;
  maxLength?: number;
  rows?: number;
  /** Fixed text shown after what is typed (hidden once the person types a full address with "@"). */
  suffix?: string;
}

/** Any object whose values are all strings (interfaces included). */
type StringRecord<Raw> = { [K in keyof Raw]: string };

interface Props<Raw extends StringRecord<Raw>> {
  fields: FieldDef<Extract<keyof Raw, string>>[];
  initial: Raw;
  parse: (raw: Raw) => { errors: FieldErrors };
  onSubmit: SubmitFn<Raw>;
  submitLabel: string;
  onCancel: () => void;
  /** For inline (non-modal) forms that have nothing to cancel. */
  hideCancel?: boolean;
  /** Extra content between the fields and the buttons. */
  footerNote?: React.ReactNode;
}

/** A password box with an eye button to check what was typed. */
function PasswordInput({ error, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { error?: string }) {
  const [show, setShow] = useState(false);
  return (
    <span className="relative block">
      <input
        {...props}
        type={show ? "text" : "password"}
        autoComplete="new-password"
        className={inputCls(error) + " block pr-12 [&::-ms-reveal]:hidden"}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
        className="absolute bottom-0 right-0 flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground"
      >
        {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
      </button>
    </span>
  );
}

/** A form described by data: validates with the shared parser, then calls the server action. */
export default function DataForm<Raw extends StringRecord<Raw>>({
  fields, initial, parse, onSubmit, submitLabel, onCancel, hideCancel, footerNote,
}: Props<Raw>) {
  const [v, setV] = useState<Raw>(initial);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, startTransition] = useTransition();
  const listId = useId();

  const set = (key: string, value: string) => setV((cur) => ({ ...cur, [key]: value }) as Raw);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const { errors: local } = parse(v);
    setErrors(local);
    if (Object.keys(local).length) return;
    startTransition(async () => {
      const res = await onSubmit(v);
      if (!res.ok) setErrors(res.errors);
    });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((f, i) => {
          const err = errors[f.key];
          const common = {
            value: v[f.key] ?? "",
            onChange: (e: React.ChangeEvent<HTMLInputElement & HTMLTextAreaElement & HTMLSelectElement>) =>
              set(f.key, e.target.value),
            readOnly: f.readOnly,
            placeholder: f.placeholder,
          };
          return (
            <div key={f.key} className={f.full || f.type === "textarea" ? "sm:col-span-2" : ""}>
              <Field label={f.label} error={err}>
                {f.type === "select" ? (
                  <select
                    value={common.value}
                    onChange={common.onChange}
                    className={inputCls(err)}
                    disabled={f.readOnly}
                  >
                    {f.options?.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                ) : f.type === "textarea" ? (
                  <textarea
                    {...common}
                    rows={f.rows ?? 3}
                    maxLength={f.maxLength}
                    className={inputCls(err).replace("h-11", "py-2")}
                  />
                ) : f.suffix ? (
                  <span
                    // Written out in full (not built from inputCls) so Tailwind sees the focus-within classes.
                    className={
                      "mt-1 flex h-11 w-full items-center overflow-hidden rounded-lg border bg-card pr-3 text-base focus-within:ring-2 " +
                      (err
                        ? "border-red-500 focus-within:ring-red-500/20"
                        : "border-border focus-within:border-primary focus-within:ring-primary/20")
                    }
                  >
                    <input
                      {...common}
                      type="text"
                      inputMode={f.inputMode}
                      autoComplete="off"
                      className="h-full min-w-0 flex-1 bg-transparent px-3 text-foreground outline-none placeholder:text-muted-foreground"
                    />
                    {!common.value.includes("@") && <span className="shrink-0 text-muted-foreground">{f.suffix}</span>}
                  </span>
                ) : f.type === "password" ? (
                  <PasswordInput {...common} error={err} maxLength={f.maxLength} autoFocus={i === 0} />
                ) : (
                  <>
                    <input
                      {...common}
                      type={f.type === "date" ? "date" : "text"}
                      inputMode={f.inputMode}
                      maxLength={f.maxLength}
                      autoFocus={i === 0}
                      list={f.suggestions ? `${listId}-${f.key}` : undefined}
                      className={inputCls(err) + (f.readOnly ? " bg-muted text-muted-foreground" : "")}
                    />
                    {f.suggestions && (
                      <datalist id={`${listId}-${f.key}`}>
                        {f.suggestions.map((s) => (
                          <option key={s} value={s} />
                        ))}
                      </datalist>
                    )}
                  </>
                )}
              </Field>
            </div>
          );
        })}
      </div>
      {footerNote}
      <FormFooter
        submitLabel={submitLabel}
        pending={pending}
        formError={formErrorOf(errors)}
        onCancel={onCancel}
        hideCancel={hideCancel}
      />
    </form>
  );
}

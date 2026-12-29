"use client";

import { FormikProvider, useFormik, type FormikConfig, type FormikErrors, type FormikProps, type FormikTouched, type FormikValues } from "formik";
import { startTransition, useEffect, type ReactNode } from "react";
import type { SimpleFormState } from "@/lib/form-state";

export type ServerFormState = SimpleFormState & { errors?: Record<string, string[] | undefined> };

/**
 * Bridges Formik (client-side, Yup validation) with a Next.js server action
 * dispatched via useActionState. Validates on change + blur; messages show only on touch.
 */
export function useServerForm<T extends FormikValues>({
  initialValues,
  validationSchema,
  action,
  state,
  toFormData,
  validateOnMount = true,
}: {
  initialValues: T;
  validationSchema: FormikConfig<T>["validationSchema"];
  action: (payload: FormData) => void;
  state: ServerFormState;
  toFormData?: (values: T) => FormData;
  /** Show required/format issues upfront before the user touches fields. */
  validateOnMount?: boolean;
}) {
  const form = useFormik<T>({
    initialValues,
    validationSchema,
    validateOnBlur: true,
    validateOnChange: true,
    validateOnMount,
    onSubmit: (values, helpers) => {
      const fd = toFormData ? toFormData(values) : defaultFormData(values);
      startTransition(() => {
        action(fd);
        helpers.setSubmitting(false);
      });
    },
  });

  // Surface server-side field errors into Formik after a failed action.
  useEffect(() => {
    if (state.status === "error" && state.errors) {
      const fieldErrors: Record<string, string> = {};
      for (const [key, messages] of Object.entries(state.errors)) {
        if (messages && messages.length > 0) fieldErrors[key] = messages[0];
      }
      if (Object.keys(fieldErrors).length > 0) {
        form.setErrors({ ...form.errors, ...fieldErrors } as FormikErrors<T>);
        const touched: Record<string, boolean> = {};
        for (const key of Object.keys(fieldErrors)) touched[key] = true;
        form.setTouched({ ...form.touched, ...touched } as FormikTouched<T>, false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return form;
}

export function defaultFormData(values: FormikValues): FormData {
  const fd = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const v of value) fd.append(key, String(v));
    } else if (typeof value === "boolean") {
      if (value) fd.append(key, "on");
    } else {
      fd.append(key, String(value));
    }
  }
  return fd;
}

export function AppForm<T extends FormikValues>({
  form,
  children,
  className,
  noValidate = true,
  ...props
}: {
  form: FormikProps<T>;
  children: ReactNode;
  className?: string;
  noValidate?: boolean;
} & React.FormHTMLAttributes<HTMLFormElement>) {
  return (
    <FormikProvider value={form}>
      <form {...props} onSubmit={form.handleSubmit} className={className} noValidate={noValidate} aria-busy={form.isSubmitting}>
        {children}
      </form>
    </FormikProvider>
  );
}

/** Returns the error to display for a field (only after touch). */
export function fieldError<T extends FormikValues>(form: FormikProps<T>, name: keyof T & string): string | undefined {
  const touched = (form.touched as Record<string, unknown>)[name];
  const error = (form.errors as Record<string, unknown>)[name];
  if (touched && typeof error === "string" && error) return error;
  return undefined;
}

/** Convenience props for a standard text/select/textarea bound to Formik. */
export function bind<T extends FormikValues>(form: FormikProps<T>, name: keyof T & string) {
  return {
    name,
    id: name,
    value: String((form.values as Record<string, unknown>)[name] ?? ""),
    onChange: form.handleChange,
    onBlur: form.handleBlur,
  } as const;
}

export function bindCheck<T extends FormikValues>(form: FormikProps<T>, name: keyof T & string) {
  return {
    name,
    id: name,
    checked: Boolean((form.values as Record<string, unknown>)[name]),
    onChange: form.handleChange,
    onBlur: form.handleBlur,
  } as const;
}

/** Shows server-side error message with per-field details when available. */
export function FormError({ state, className }: { state: { status: string; message?: string; errors?: Record<string, string[] | undefined> }; className?: string }) {
  if (state.status !== "error" || !state.message) return null;
  const entries = state.errors ? Object.entries(state.errors).filter(([, msgs]) => msgs && msgs.length > 0) : [];
  return (
    <div role="alert" className={`rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 ${className ?? ""}`}>
      <p className="font-medium">{state.message}</p>
      {entries.length > 0 && (
        <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs">
          {entries.flatMap(([field, msgs]) =>
            (msgs ?? []).map((msg) => <li key={`${field}-${msg}`}><span className="font-semibold capitalize">{field}:</span> {msg}</li>)
          )}
        </ul>
      )}
    </div>
  );
}

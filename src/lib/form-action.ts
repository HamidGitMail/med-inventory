"use client";

import type { FormEvent } from "react";
import { startTransition } from "react";

/**
 * React resets uncontrolled fields after a `<form action>` finishes, even when the
 * action only returns a validation error. Submitting through onSubmit keeps the
 * values the user typed; the action is dispatched inside a transition instead.
 */
export function submitFormAction(dispatch: (payload: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload = new FormData(event.currentTarget);
    startTransition(() => dispatch(payload));
  };
}

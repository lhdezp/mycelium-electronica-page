"use client";

import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/action-result";

type ActionFormProps = Omit<React.FormHTMLAttributes<HTMLFormElement>, "action"> & {
  /** Server action that reports the real outcome. */
  action: (formData: FormData) => Promise<ActionResult | void>;
  /** Toast shown on success when the action does not provide a message. */
  successMessage: string;
  /** Fallback message for unexpected failures. */
  errorMessage?: string;
  /** Clears the inputs after a successful submit (useful for create forms). */
  resetOnSuccess?: boolean;
};

/**
 * The browser kept JS from a previous build, so the action ID it sends no
 * longer exists on the server. Only a full reload can recover from that.
 */
const STALE_ACTION_PATTERN =
  /Failed to find Server Action|was not found on the server|Server Reference ID did not match the expected format/i;

function isStaleActionError(error: unknown) {
  return error instanceof Error && STALE_ACTION_PATTERN.test(error.message);
}

/**
 * Form wrapper for server actions that reports progress and outcome:
 * disables the submit while pending and shows a toast with the real result.
 */
export function ActionForm({
  action,
  successMessage,
  errorMessage = "No pudimos completar la acción.",
  resetOnSuccess = false,
  children,
  ...props
}: ActionFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction] = useActionState<ActionResult | null, FormData>(
    async (_previous, formData) => {
      try {
        return (await action(formData)) ?? { ok: true };
      } catch (error) {
        // Control-flow errors (redirect/unauthorized) must keep propagating.
        if (
          typeof error === "object" &&
          error !== null &&
          "digest" in error &&
          String((error as { digest?: unknown }).digest).startsWith("NEXT_")
        ) {
          throw error;
        }
        if (isStaleActionError(error)) {
          toast.error("La página quedó desactualizada. Recargala para continuar.", {
            id: "stale-server-action",
            duration: 10000,
            action: { label: "Recargar", onClick: () => window.location.reload() },
          });
          // The reload prompt already covers the outcome; skip the generic toast.
          return null;
        }
        return {
          ok: false,
          error:
            error instanceof Error && error.message ? error.message : errorMessage,
        };
      }
    },
    null,
  );

  useEffect(() => {
    if (!state) return;
    if (state.ok) {
      toast.success(state.message ?? successMessage);
      if (resetOnSuccess) formRef.current?.reset();
    } else {
      toast.error(state.error || errorMessage);
    }
    // Only announce each new outcome.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <form ref={formRef} action={formAction} {...props}>
      {children}
    </form>
  );
}

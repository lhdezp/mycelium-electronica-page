"use client";

import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";

type ConfirmSubmitProps = ButtonProps & {
  /** Message shown in the native confirmation dialog before submitting. */
  confirmMessage: string;
  /**
   * When true, the form's constraint validation runs before asking for
   * confirmation. Prevents the dialog from appearing (and the user confirming)
   * on a form that would never submit, such as a `required` select left empty.
   */
  validateFirst?: boolean;
  /** Optional label shown while the form action is running. */
  pendingLabel?: string;
};

/**
 * Submit button that asks for confirmation first. It works inside regular forms
 * and inside forms backed by a server action. While the action is pending it
 * disables itself and shows a spinner, blocking double submissions.
 */
export function ConfirmSubmit({
  confirmMessage,
  onClick,
  validateFirst = false,
  pendingLabel,
  disabled,
  children,
  type = "submit",
  ...props
}: ConfirmSubmitProps) {
  const { pending } = useFormStatus();

  return (
    <Button
      type={type}
      disabled={pending || disabled}
      aria-busy={pending}
      {...props}
      onClick={(event: React.MouseEvent<HTMLButtonElement>) => {
        onClick?.(event);
        if (event.defaultPrevented || pending) return;

        if (validateFirst) {
          const form = event.currentTarget.form;
          if (form && !form.checkValidity()) {
            form.reportValidity();
            event.preventDefault();
            return;
          }
        }

        if (!window.confirm(confirmMessage)) event.preventDefault();
      }}
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}

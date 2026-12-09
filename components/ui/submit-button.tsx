"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";

type SubmitButtonProps = ButtonProps & {
  /** Optional label shown while the form action is running. */
  pendingLabel?: string;
  /** Optional icon shown when the button is idle. */
  icon?: ReactNode;
};

/**
 * Submit button that disables itself and shows a spinner while its form action
 * is pending, preventing accidental double submissions.
 */
export function SubmitButton({
  children,
  pendingLabel,
  icon,
  disabled,
  type = "submit",
  ...props
}: SubmitButtonProps) {
  const { pending } = useFormStatus();

  return (
    <Button type={type} disabled={pending || disabled} aria-busy={pending} {...props}>
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {pending && pendingLabel ? pendingLabel : children}
    </Button>
  );
}

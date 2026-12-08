"use client";

import { Button, type ButtonProps } from "@/components/ui/button";

type ConfirmSubmitProps = ButtonProps & {
  /** Message shown in the native confirmation dialog before submitting. */
  confirmMessage: string;
};

/**
 * Submit button that asks for confirmation first. It works with regular forms
 * and with a server action passed through `formAction`.
 */
export function ConfirmSubmit({
  confirmMessage,
  onClick,
  type = "submit",
  ...props
}: ConfirmSubmitProps) {
  return (
    <Button
      type={type}
      {...props}
      onClick={(event: React.MouseEvent<HTMLButtonElement>) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        if (!window.confirm(confirmMessage)) event.preventDefault();
      }}
    />
  );
}

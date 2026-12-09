"use client";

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
};

export function ConfirmSubmit({
  confirmMessage,
  onClick,
  validateFirst = false,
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
    />
  );
}

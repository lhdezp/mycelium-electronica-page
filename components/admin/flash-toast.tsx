"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

/**
 * Shows a one-time toast after a redirect-based action (for example, saving an
 * item navigates back to the catalog) and cleans the flag from the URL,
 * preserving any other query parameters.
 */
export function FlashToast({ message }: { message: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    toast.success(message);
    const params = new URLSearchParams(searchParams.toString());
    params.delete("ok");
    const query = params.toString();
    router.replace(query ? `?${query}` : ".", { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}

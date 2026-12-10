import Link from "next/link";
import { Trash2 } from "lucide-react";
import { ActionForm } from "@/components/forms/action-form";
import { ConfirmSubmit } from "@/components/admin/confirm-submit";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/action-result";
import type { AgentThreadSummary, ImageThreadSummary } from "@/lib/chat-types";

const shortDate = new Intl.DateTimeFormat("es-419", { dateStyle: "short" });

export function ThreadList({
  threads,
  activeId,
  basePath,
  deleteAction,
  deleteConfirmMessage = "¿Eliminar esta conversación? No se puede deshacer.",
}: {
  threads: (AgentThreadSummary | ImageThreadSummary)[];
  activeId: string | null;
  basePath: string;
  deleteAction: (formData: FormData) => Promise<ActionResult | void>;
  deleteConfirmMessage?: string;
}) {
  if (threads.length === 0) return null;

  return (
    <aside className="min-w-0 lg:sticky lg:top-20">
      <p className="mb-2 hidden text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500 lg:block">
        Conversaciones
      </p>
      <div className="scrollbar-thin flex min-w-0 gap-2 overflow-x-auto pb-1 lg:max-h-[70vh] lg:flex-col lg:overflow-y-auto lg:pb-0">
        {threads.map((thread) => {
          const active = thread.id === activeId;
          return (
            <div
              key={thread.id}
              className={cn(
                "flex min-w-0 shrink-0 items-center gap-1 rounded-xl border py-1 pl-3 pr-1 transition lg:shrink",
                active
                  ? "border-brand-blue bg-brand-blue/5"
                  : "border-slate-200 bg-white hover:border-brand-blue",
              )}
            >
              <Link href={`${basePath}?hilo=${thread.id}`} className="min-w-0 flex-1 py-1">
                <span className="block max-w-[220px] truncate text-xs font-semibold text-brand-navy lg:max-w-none">
                  {thread.title}
                </span>
                <span className="mt-0.5 block text-[10px] text-slate-400">
                  {shortDate.format(new Date(thread.updatedAt))}
                </span>
              </Link>
              <ActionForm
                action={deleteAction}
                successMessage="Conversación eliminada."
                className="shrink-0"
              >
                <input type="hidden" name="id" value={thread.id} />
                <input type="hidden" name="wasActive" value={active ? "1" : "0"} />
                <ConfirmSubmit
                  confirmMessage={deleteConfirmMessage}
                  size="sm"
                  variant="ghost"
                  className="h-8 w-8 px-0 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  aria-label="Eliminar conversación"
                  title="Eliminar conversación"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </ConfirmSubmit>
              </ActionForm>
            </div>
          );
        })}
      </div>
    </aside>
  );
}

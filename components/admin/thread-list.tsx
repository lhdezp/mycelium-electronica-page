import Link from "next/link";
import { cn } from "@/lib/utils";
import type { AgentThreadSummary, ImageThreadSummary } from "@/lib/chat-types";

const shortDate = new Intl.DateTimeFormat("es-419", { dateStyle: "short" });

export function ThreadList({
  threads,
  activeId,
  basePath,
}: {
  threads: (AgentThreadSummary | ImageThreadSummary)[];
  activeId: string | null;
  basePath: string;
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
            <Link
              key={thread.id}
              href={`${basePath}?hilo=${thread.id}`}
              className={cn(
                "min-w-0 shrink-0 rounded-xl border px-3 py-2 transition lg:shrink",
                active
                  ? "border-brand-blue bg-brand-blue/5"
                  : "border-slate-200 bg-white hover:border-brand-blue",
              )}
            >
              <span className="block max-w-[220px] truncate text-xs font-semibold text-brand-navy lg:max-w-none">
                {thread.title}
              </span>
              <span className="mt-0.5 block text-[10px] text-slate-400">
                {shortDate.format(new Date(thread.updatedAt))}
              </span>
            </Link>
          );
        })}
      </div>
    </aside>
  );
}

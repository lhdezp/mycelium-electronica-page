import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        <h1 className="break-words text-2xl font-extrabold tracking-tight text-brand-navy sm:text-3xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-2xl break-words text-sm leading-6 text-slate-500">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex w-full min-w-0 flex-wrap gap-2 sm:w-auto">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
      <p className="text-base font-extrabold text-brand-navy">{title}</p>
      {description ? <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">{description}</p> : null}
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = "blue",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "blue" | "green" | "navy" | "amber";
}) {
  const tones = {
    blue: "bg-brand-blue/10 text-brand-blue",
    green: "bg-brand-green/20 text-[#267a0a]",
    navy: "bg-brand-navy/10 text-brand-navy",
    amber: "bg-amber-100 text-amber-800",
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(12,34,53,0.04)]">
      <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">{label}</p>
      <p className="mt-2 break-words text-2xl font-extrabold tracking-tight text-brand-navy tabular-nums">
        {value}
      </p>
      {hint ? (
        <p className={`mt-3 inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${tones[tone]}`}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

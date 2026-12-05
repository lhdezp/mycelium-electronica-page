import { cn } from "@/lib/utils";

export function Badge({
  className,
  tone = "blue",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & {
  tone?: "blue" | "green" | "navy" | "amber" | "red" | "slate";
}) {
  const tones = {
    blue: "bg-brand-blue/10 text-brand-blue",
    green: "bg-brand-green/20 text-[#267a0a]",
    navy: "bg-brand-navy/10 text-brand-navy",
    amber: "bg-amber-100 text-amber-800",
    red: "bg-red-100 text-red-700",
    slate: "bg-slate-100 text-slate-600",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

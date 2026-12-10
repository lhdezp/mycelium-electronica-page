"use client";

import { Children, useEffect, useRef } from "react";
import { Loader2, Send } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function TypingDots({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1", className)} aria-label="Pensando">
      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:120ms]" />
      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:240ms]" />
    </span>
  );
}

export function ChatBubble({
  role,
  children,
  pending = false,
  className,
}: {
  role: "USER" | "ASSISTANT";
  children?: React.ReactNode;
  pending?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "max-w-[92%] break-words rounded-2xl px-3.5 py-2.5 text-sm leading-6 sm:max-w-[88%]",
        role === "USER"
          ? "ml-auto bg-brand-blue text-white"
          : "bg-white text-slate-700 shadow-sm",
        className,
      )}
    >
      {pending ? <TypingDots /> : children}
    </div>
  );
}

export function ChatEmptyState({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex h-full w-full max-w-xl flex-col items-center justify-center gap-4 px-2 text-center sm:gap-5">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-blue/10 text-brand-blue sm:h-14 sm:w-14">
        {icon}
      </span>
      <div>
        <p className="text-base font-extrabold text-brand-navy sm:text-lg">{title}</p>
        <p className="mt-1 text-xs leading-5 text-slate-500 sm:text-sm sm:leading-6">{description}</p>
      </div>
      {children ? <div className="w-full">{children}</div> : null}
    </div>
  );
}

export function ChatThread({
  scrollKey,
  children,
  className,
  empty,
}: {
  scrollKey: string | number;
  children: React.ReactNode;
  className?: string;
  empty?: React.ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const hasContent = Children.toArray(children).length > 0;

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    element.scrollTop = element.scrollHeight;
  }, [scrollKey]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "scrollbar-thin flex-1 space-y-3 overflow-y-auto overflow-x-hidden bg-[#f8fbfd] px-3 py-4 sm:px-4",
        className,
      )}
      role="log"
      aria-live="polite"
    >
      {hasContent ? children : empty}
    </div>
  );
}

export function ChatComposer({
  value,
  onChange,
  onSubmit,
  pending,
  disabled = false,
  placeholder,
  toolbar,
  attachments,
  hint,
  submitLabel = "Enviar",
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  pending: boolean;
  disabled?: boolean;
  placeholder?: string;
  toolbar?: React.ReactNode;
  attachments?: React.ReactNode;
  hint?: React.ReactNode;
  submitLabel?: string;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const canSend = !pending && !disabled && value.trim().length > 0;

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 160)}px`;
  }, [value]);

  return (
    <div className="border-t border-slate-100 bg-white px-3 py-3 sm:px-4">
      {toolbar ? <div className="mb-2">{toolbar}</div> : null}
      {attachments ? <div className="mb-2">{attachments}</div> : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (canSend) onSubmit();
        }}
        className="flex items-end gap-2"
      >
        <textarea
          ref={textareaRef}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (canSend) onSubmit();
            }
          }}
          rows={1}
          placeholder={placeholder}
          aria-label={submitLabel}
          className="max-h-40 min-h-10 min-w-0 flex-1 resize-none rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm leading-6 text-brand-black shadow-sm outline-none transition placeholder:text-slate-400 focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={disabled}
        />
        <Button
          type="submit"
          size="icon"
          disabled={!canSend}
          aria-label={submitLabel}
          title={pending ? "Procesando…" : submitLabel}
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </Button>
      </form>
      {hint ? <div className="mt-2 text-[11px] leading-5 text-slate-400">{hint}</div> : null}
    </div>
  );
}

export function ChatPanel({
  header,
  children,
  className,
}: {
  header?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white",
        className,
      )}
    >
      {header ? (
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3">
          {header}
        </header>
      ) : null}
      {children}
    </section>
  );
}

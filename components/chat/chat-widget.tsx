"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, MessageCircle, Send, Sparkles, X } from "lucide-react";
import type { ChromeSettings } from "@/components/layout/site-chrome";

type ChatMessage = { role: "user" | "assistant"; content: string };

const quickPrompts = [
  "¿Qué servicios ofrecen?",
  "¿Cuánto sale un diagnóstico?",
  "¿Tienen stock de SSD?",
];

export function ChatWidget({ settings }: { settings: ChromeSettings }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<"checking" | "ready" | "unavailable">("checking");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "Hola, soy el asistente de Mycelium Electrónica. Puedo ayudarte con productos, servicios, precios y disponibilidad.",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/chat/status")
      .then((response) => response.json())
      .then((data) => {
        if (!cancelled) setStatus(data.available ? "ready" : "unavailable");
      })
      .catch(() => {
        if (!cancelled) setStatus("unavailable");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function send(text: string) {
    const clean = text.trim();
    if (!clean || loading) return;

    const nextMessages: ChatMessage[] = [...messages, { role: "user", content: clean }];
    setMessages([...nextMessages, { role: "assistant", content: "" }]);
    setInput("");
    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages.map((message) => ({
            role: message.role,
            content: message.content,
          })),
        }),
      });

      if (!response.ok || !response.body) {
        setStatus("unavailable");
        setMessages((current) => {
          const copy = [...current];
          const last = copy[copy.length - 1];
          if (last?.role === "assistant" && !last.content) {
            copy[copy.length - 1] = {
              role: "assistant",
              content:
                "El asistente no está disponible en este momento. Escribinos por WhatsApp y te respondemos directo.",
            };
          }
          return copy;
        });
        return;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let assistant = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        assistant += decoder.decode(value, { stream: true });
        setMessages((current) => {
          const copy = [...current];
          copy[copy.length - 1] = { role: "assistant", content: assistant };
          return copy;
        });
      }
    } catch {
      setStatus("unavailable");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {open ? (
        <div className="fixed bottom-4 right-4 z-50 flex max-h-[min(680px,calc(100vh-2rem))] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl sm:bottom-6 sm:right-6">
          <header className="flex items-center justify-between bg-brand-navy px-4 py-3 text-white">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-green/20 text-brand-green">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-extrabold">Asistente Mycelium</p>
                <p className="text-[11px] text-slate-300">
                  {status === "ready" ? "En línea" : status === "checking" ? "Conectando..." : "No disponible"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-full p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
              aria-label="Cerrar chat"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="scrollbar-thin flex-1 space-y-3 overflow-y-auto bg-[#f8fbfd] px-4 py-4">
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-6 ${
                  message.role === "user"
                    ? "ml-auto bg-brand-blue text-white"
                    : "bg-white text-slate-700 shadow-sm"
                }`}
              >
                {message.content || (
                  <span className="inline-flex gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:120ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:240ms]" />
                  </span>
                )}
              </div>
            ))}
          </div>

          {status === "unavailable" ? (
            <div className="border-t border-amber-100 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900">
              Servicio no disponible. Podés escribirnos por WhatsApp y te atendemos igual.
            </div>
          ) : null}

          {status === "ready" ? (
            <div className="border-t border-slate-100 px-4 py-3">
              <div className="mb-2 flex flex-wrap gap-1.5">
                {quickPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => send(prompt)}
                    disabled={loading}
                    className="rounded-full border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:border-brand-blue hover:text-brand-blue disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void send(input);
                }}
                className="flex items-center gap-2"
              >
                <input
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder="Escribí tu consulta..."
                  className="h-10 min-w-0 flex-1 rounded-xl border border-slate-200 px-3 text-sm outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/15"
                  aria-label="Mensaje"
                />
                <button
                  type="submit"
                  disabled={loading || !input.trim()}
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-blue text-white transition hover:bg-brand-blue-dark disabled:opacity-40"
                  aria-label="Enviar"
                >
                  <Send className="h-4 w-4" />
                </button>
              </form>
            </div>
          ) : null}

          <a
            href={`https://wa.me/${settings.whatsapp.replace(/\D/g, "")}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-2 border-t border-slate-100 bg-white px-4 py-3 text-xs font-bold text-brand-navy hover:bg-brand-mist"
          >
            <MessageCircle className="h-4 w-4 text-brand-circuit" />
            Prefiero hablar por WhatsApp
          </a>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full bg-brand-navy px-4 py-3 text-sm font-bold text-white shadow-2xl transition hover:bg-brand-blue sm:bottom-6 sm:right-6"
          aria-label="Abrir asistente"
        >
          <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-brand-green text-brand-navy">
            <Sparkles className="h-4 w-4" />
            <CheckCircle2 className="absolute -right-1 -top-1 h-3.5 w-3.5 fill-white text-brand-green" />
          </span>
          <span className="hidden sm:inline">Asistente IA</span>
        </button>
      )}
    </>
  );
}

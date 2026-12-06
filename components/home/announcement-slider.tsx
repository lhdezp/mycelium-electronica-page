"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type AnnouncementView = {
  id: string;
  title: string;
  details: string | null;
  imageUrl: string;
};

export function AnnouncementSlider({ announcements }: { announcements: AnnouncementView[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const total = announcements.length;

  useEffect(() => {
    if (total <= 1 || paused) return;
    const timer = setInterval(() => {
      setIndex((current) => (current + 1) % total);
    }, 6000);
    return () => clearInterval(timer);
  }, [total, paused]);

  useEffect(() => {
    if (index >= total) setIndex(0);
  }, [index, total]);

  if (total === 0) return null;

  function go(delta: number) {
    setIndex((current) => (current + delta + total) % total);
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div
        className="relative overflow-hidden rounded-3xl border border-slate-200 bg-brand-navy shadow-xl shadow-brand-navy/10"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
      >
        {/* Fixed 16:7 frame: images are cropped with object-cover, never stretch. */}
        <div className="relative aspect-[16/7] w-full">
          {announcements.map((announcement, position) => (
            <div
              key={announcement.id}
              className={cn(
                "absolute inset-0 transition-opacity duration-700",
                position === index ? "opacity-100" : "pointer-events-none opacity-0",
              )}
              aria-hidden={position !== index}
            >
              <Image
                src={announcement.imageUrl}
                alt={announcement.title}
                fill
                sizes="(max-width: 768px) 100vw, 1200px"
                className="object-cover"
                priority={position === 0}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-brand-navy/90 via-brand-navy/30 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8">
                <h3 className="max-w-2xl text-balance text-xl font-extrabold text-white sm:text-3xl">
                  {announcement.title}
                </h3>
                {announcement.details ? (
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-200 sm:text-base">
                    {announcement.details}
                  </p>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        {total > 1 ? (
          <>
            <button
              type="button"
              onClick={() => go(-1)}
              className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-2 text-brand-navy shadow transition hover:bg-white"
              aria-label="Anuncio anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => go(1)}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/85 p-2 text-brand-navy shadow transition hover:bg-white"
              aria-label="Siguiente anuncio"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <div className="absolute bottom-4 right-4 flex gap-1.5">
              {announcements.map((announcement, position) => (
                <button
                  key={announcement.id}
                  type="button"
                  onClick={() => setIndex(position)}
                  className={cn(
                    "h-2 rounded-full transition-all",
                    position === index ? "w-6 bg-brand-green" : "w-2 bg-white/60 hover:bg-white",
                  )}
                  aria-label={`Ir al anuncio ${position + 1}`}
                />
              ))}
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}

import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

async function getAnnouncement(id: string) {
  return db.announcement.findFirst({ where: { id, isActive: true } });
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const announcement = await getAnnouncement(id);
  if (!announcement) return { title: "Anuncio no encontrado" };
  return {
    title: announcement.title,
    description: announcement.details ?? announcement.title,
  };
}

export default async function AnnouncementDetailPage({ params }: Params) {
  const { id } = await params;
  const [announcement, settings] = await Promise.all([getAnnouncement(id), getSettings()]);

  if (!announcement) notFound();

  const whatsappHref = settings.whatsapp
    ? `https://wa.me/${settings.whatsapp.replace(/\D/g, "")}`
    : null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <Link
        href="/"
        className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-brand-blue"
      >
        <ArrowLeft className="h-4 w-4" />
        Volver al inicio
      </Link>

      <article className="mt-6 overflow-hidden rounded-3xl border border-slate-200 bg-white">
        <div className="relative aspect-[16/7] w-full bg-brand-mist">
          <Image
            src={announcement.imageUrl}
            alt={announcement.title}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 1024px"
            className="object-cover"
          />
        </div>

        <div className="p-5 sm:p-8">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-brand-blue">Anuncio</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-brand-navy sm:text-4xl">
            {announcement.title}
          </h1>
          {announcement.details ? (
            <p className="mt-4 whitespace-pre-line text-sm leading-7 text-slate-600 sm:text-base">
              {announcement.details}
            </p>
          ) : null}

          {whatsappHref ? (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(buttonVariants({ variant: "green", size: "lg" }), "mt-6")}
            >
              <MessageCircle className="h-5 w-5" />
              Consultar por WhatsApp
            </a>
          ) : null}
        </div>
      </article>
    </div>
  );
}

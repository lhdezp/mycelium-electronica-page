import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Clock,
  Cpu,
  HardDrive,
  Laptop,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import { getPublicCatalog } from "@/lib/catalog";
import { getSettings } from "@/lib/settings";
import { db } from "@/lib/db";
import { CatalogClient } from "@/components/catalog/catalog-client";
import { CatalogCard } from "@/components/catalog/catalog-card";
import { AnnouncementSlider } from "@/components/home/announcement-slider";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

const trustPoints = [
  {
    icon: BadgeCheck,
    title: "Diagnóstico claro",
    text: "Revisamos tu equipo y te explicamos qué tiene antes de intervenir. Sin sorpresas.",
  },
  {
    icon: ShieldCheck,
    title: "Garantía real",
    text: "Cada reparación y cada componente sale con garantía y respaldo del taller.",
  },
  {
    icon: Clock,
    title: "Tiempos concretos",
    text: "Te damos un plazo estimado y te avisamos cuando el equipo está listo.",
  },
  {
    icon: Cpu,
    title: "Nivel componente",
    text: "Microsoldadura, reparación de placas y recuperación de equipos que otros descartan.",
  },
];

const steps = [
  {
    number: "01",
    title: "Cuéntanos qué te sucede",
    text: "Elige el servicio en el catálogo o escríbenos por WhatsApp y armamos el pedido.",
  },
  {
    number: "02",
    title: "Diagnóstico y presupuesto",
    text: "Revisamos el equipo, identificamos la falla y te enviamos el presupuesto final.",
  },
  {
    number: "03",
    title: "Reparación y entrega",
    text: "Ejecutamos el trabajo, probamos el equipo y coordinamos la entrega con garantía.",
  },
];

const categoriesIcons = [Wrench, Laptop, HardDrive, Cpu, Sparkles];

export default async function HomePage() {
  const [catalog, settings, announcements] = await Promise.all([
    getPublicCatalog(),
    getSettings(),
    db.announcement
      .findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
        take: 8,
      })
      .catch(() => []),
  ]);
  const whatsappHref = `https://wa.me/${settings.whatsapp.replace(/\D/g, "")}`;
  const featured = catalog.featured.length > 0 ? catalog.featured : catalog.items.slice(0, 6);
  const services = catalog.items.filter((item) => item.kind === "SERVICE").slice(0, 4);
  const totalCategories = catalog.categories.filter((category) => category.items.length > 0).length;

  return (
    <>
      <section className="circuit-glow relative overflow-hidden text-white">
        <div className="circuit-grid absolute inset-0 opacity-70" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:px-8 lg:pb-24 lg:pt-20">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-green/40 bg-brand-green/10 px-3.5 py-1.5 text-xs font-bold uppercase tracking-[0.16em] text-brand-green">
              <Sparkles className="h-3.5 w-3.5" />
              Taller de electrónica
            </span>
            <h1 className="text-balance mt-5 max-w-2xl text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
              {settings.heroTitle}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
              {settings.heroSubtitle}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="#catalogo"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-brand-green px-6 text-sm font-bold text-brand-navy transition hover:bg-[#6fc44d]"
              >
                Ver catálogo
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-12 items-center gap-2 rounded-full border border-white/25 px-6 text-sm font-bold text-white transition hover:border-brand-green hover:text-brand-green"
              >
                <MessageCircle className="h-4 w-4" />
                Consultar por WhatsApp
              </a>
            </div>
            <dl className="mt-10 grid max-w-lg grid-cols-3 gap-4 border-t border-white/10 pt-6">
              <div>
                <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
                  Productos y servicios
                </dt>
                <dd className="mt-1 text-2xl font-extrabold text-white">{catalog.items.length}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
                  Categorías
                </dt>
                <dd className="mt-1 text-2xl font-extrabold text-white">{totalCategories}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
                  Respuesta
                </dt>
                <dd className="mt-1 text-2xl font-extrabold text-white">24 h</dd>
              </div>
            </dl>
          </div>

          <div className="relative hidden lg:block">
            <div className="absolute -right-10 -top-6 h-64 w-64 rounded-full bg-brand-blue/30 blur-3xl" />
            <div className="absolute -bottom-10 left-4 h-52 w-52 rounded-full bg-brand-circuit/20 blur-3xl" />
            <div className="relative rounded-[2rem] border border-white/15 bg-white/5 p-8 backdrop-blur">
              <div className="flex items-center justify-between">
                <Image
                  src="/logo.svg"
                  alt={settings.businessName}
                  width={64}
                  height={64}
                  className="h-14 w-14"
                  priority
                />
                <Badge tone="green">Servicio técnico</Badge>
              </div>
              <p className="mt-6 text-sm font-bold uppercase tracking-[0.2em] text-brand-green">
                {settings.tagline}
              </p>
              <p className="mt-3 text-2xl font-extrabold leading-snug">
                Reparamos, mejoramos y equipamos tu tecnología.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-slate-300">
                {[
                  "Diagnóstico de PC y laptops",
                  "Reparación de placas y microsoldadura",
                  "Componentes y accesorios con garantía",
                  "Mantenimiento preventivo programado",
                ].map((entry) => (
                  <li key={entry} className="flex items-start gap-2.5">
                    <BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-green" />
                    {entry}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {announcements.length > 0 ? (
        <AnnouncementSlider
          announcements={announcements.map((announcement) => ({
            id: announcement.id,
            title: announcement.title,
            details: announcement.details,
            imageUrl: announcement.imageUrl,
          }))}
        />
      ) : null}

      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          {trustPoints.map((point) => (
            <div key={point.title} className="flex gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-blue/10 text-brand-blue">
                <point.icon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-extrabold text-brand-navy">{point.title}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">{point.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="servicios" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-blue">
              Servicios del taller
            </p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-brand-navy sm:text-4xl">
              Lo que hacemos por tu equipo
            </h2>
          </div>
          <Link
            href="#catalogo"
            className="inline-flex items-center gap-2 text-sm font-bold text-brand-blue hover:underline"
          >
            Ver todo el catálogo
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {services.map((service, index) => {
            const Icon = categoriesIcons[index % categoriesIcons.length];
            return (
              <Link
                key={service.id}
                href={`/servicio/${service.slug}`}
                className="group rounded-2xl border border-slate-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-brand-blue/40 hover:shadow-xl hover:shadow-brand-navy/5"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-mist text-brand-blue transition group-hover:bg-brand-blue group-hover:text-white">
                  <Icon className="h-6 w-6" />
                </span>
                <h3 className="mt-4 text-base font-extrabold leading-snug text-brand-navy">
                  {service.name}
                </h3>
                <p className="mt-2 line-clamp-3 text-sm leading-6 text-slate-500">
                  {service.description}
                </p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-brand-blue">
                  Ver detalle
                  <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <section id="catalogo" className="border-y border-slate-200 bg-brand-mist/60">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-blue">Catálogo</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-brand-navy sm:text-4xl">
              Productos y servicios disponibles
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Arma tu pedido, revisa precios y envíanoslo por WhatsApp. Los descuentos vigentes se
              aplican automáticamente.
            </p>
          </div>

          {featured.length > 0 ? (
            <div className="mt-8">
              <div className="mb-4 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-brand-circuit" />
                <h3 className="text-sm font-bold uppercase tracking-[0.16em] text-brand-navy">
                  Destacados
                </h3>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {featured.slice(0, 3).map((item) => (
                  <CatalogCard key={item.id} item={item} />
                ))}
              </div>
            </div>
          ) : null}

          <div className="mt-10">
            <CatalogClient categories={catalog.categories} items={catalog.items} />
          </div>
        </div>
      </section>

      <section id="nosotros" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-blue">Nosotros</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-brand-navy sm:text-4xl">
              Electrónica con criterio técnico y trato directo
            </h2>
            <p className="mt-4 text-sm leading-7 text-slate-600">
              {settings.about ??
                "Somos un taller de electrónica especializado en reparación, mantenimiento y venta de componentes. Trabajamos con diagnóstico claro, presupuesto sin sorpresas y garantía real."}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center gap-2 rounded-full bg-brand-navy px-5 text-sm font-bold text-white transition hover:bg-brand-blue"
              >
                <MessageCircle className="h-4 w-4" />
                Hablemos de tu equipo
              </a>
              <Link
                href="/login"
                className="inline-flex h-11 items-center gap-2 rounded-full border border-slate-200 px-5 text-sm font-bold text-brand-navy transition hover:border-brand-blue hover:text-brand-blue"
              >
                Acceso administración
              </Link>
            </div>
          </div>

          <ol className="grid gap-4 sm:grid-cols-3">
            {steps.map((step) => (
              <li key={step.number} className="rounded-2xl border border-slate-200 bg-white p-5">
                <span className="text-xs font-extrabold tracking-[0.2em] text-brand-circuit">
                  {step.number}
                </span>
                <p className="mt-2 text-sm font-extrabold text-brand-navy">{step.title}</p>
                <p className="mt-2 text-xs leading-5 text-slate-500">{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="bg-brand-navy">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-14 text-white sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-green">
              ¿Listo para arrancar?
            </p>
            <h2 className="mt-2 max-w-xl text-3xl font-extrabold tracking-tight">
              Envíanos tu consulta y te respondemos con un presupuesto claro.
            </h2>
          </div>
          <div className="flex flex-wrap gap-3">
            <a
              href={whatsappHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-12 items-center gap-2 rounded-full bg-brand-green px-6 text-sm font-bold text-brand-navy transition hover:bg-[#6fc44d]"
            >
              <MessageCircle className="h-4 w-4" />
              Escribir por WhatsApp
            </a>
            <Link
              href="#catalogo"
              className="inline-flex h-12 items-center gap-2 rounded-full border border-white/25 px-6 text-sm font-bold text-white transition hover:border-brand-green hover:text-brand-green"
            >
              Explorar catálogo
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

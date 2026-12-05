# Mycelium Electrónica — Página web

Aplicación Next.js completa para el taller **Mycelium Electrónica**: catálogo público de
productos y servicios, carrito con cierre por WhatsApp, panel de administración con
control granular de permisos, inventario y ventas por sede, reportes y exportación XLSX,
generación de imágenes y publicaciones con IA, PWA instalable y flujo offline para
inventario/ventas.

Moneda: **ARS**. Los precios se almacenan siempre como **enteros en centavos** y se
formatean con `Intl.NumberFormat("es-AR")`.

## Stack

- **Next.js 16** (App Router) + TypeScript
- **Prisma 6** + **Postgres** (Vercel Postgres)
- **Auth.js v5** (credenciales + JWT) — login en `/login`
- **Tailwind CSS 4** (`@tailwindcss/postcss`) + tokens de marca
- **AI SDK** (`ai`) con proveedores OpenAI, OpenRouter y Google AI Studio
- **Cloudinary** (subida de imágenes y generación promocional)
- **exceljs** (exportación/importación de catálogo y ventas)
- **Zustand** (carrito) + **Dexie** ( IndexedDB, capa offline)
- **Service worker** propio en `public/sw.js`

## Estructura

- `app/` — páginas públicas (`/`, `/producto`, `/servicio`, `/carrito`) y admin (`/admin/*`)
- `app/api/` — rutas: `chat`, `cart/validate`, `sync`, `admin/*`
- `lib/` — lógica de dominio (catalogo, descuentos, ventas, inventario, reportes, IA)
- `components/` — UI compartida y específica de dominio
- `prisma/` — `schema.prisma` y `seed.ts`
- `stores/` — estado de cliente (carrito)
- `proxy.ts` — redirige `/admin/*` sin sesión a `/login`

## Requisitos

- Node.js 20+
- pnpm
- Una base de datos Postgres (Vercel Postgres u otra)

## Puesta en marcha local

```bash
# 1. Instalar dependencias
pnpm install

# 2. Generar el cliente de Prisma
pnpm prisma generate

# 3. Crear el archivo de entorno
cp .env.example .env
#    Editar .env con los valores reales (ver tabla abajo)

# 4. Cargar el esquema y datos iniciales
pnpm db:push        # o: pnpm db:migrate
pnpm db:seed

# 5. Arrancar el servidor
pnpm dev
```

Abri `http://localhost:3000`. El seed crea el administrador, una sede, categorías,
productos/servicios de ejemplo, un descuento y una plantilla de redes.

Credenciales del administrador (según `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` en
`.env`): por defecto `admin@myceliumelectronica.com` / `cambiar-esta-clave`.

## Variables de entorno

| Variable | Uso |
| --- | --- |
| `DATABASE_URL` | Conexión a Postgres (obligatoria). |
| `AUTH_SECRET` | Secreto de Auth.js (obligatorio). |
| `AUTH_TRUST_HOST` | `true` para producción. |
| `ENCRYPTION_KEY` | 32 bytes en base64 para cifrar claves de IA (`openssl rand -base64 32`). |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | WhatsApp público con código de país (p. ej. `54911...`). |
| `BUSINESS_EMAIL`, `FACEBOOK_URL` | Datos de contacto por defecto. |
| `NEXT_PUBLIC_SITE_URL` | URL pública del sitio. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Subida y generación de imágenes. |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | URL pública de Cloudinary (opcional). |
| `OPENAI_API_KEY`, `OPENROUTER_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` | Claves de IA (opcionales; también se pueden guardar cifradas en el admin). |
| `OPENAI_MODEL`, `OPENAI_IMAGE_MODEL`, `OPENROUTER_MODEL`, `GOOGLE_MODEL` | Modelos por defecto. |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME` | Datos del seed. |

Los datos de negocio (WhatsApp, email, Facebook, etc.) se editan desde
`/admin/ajustes` y se guardan en la base; las variables de entorno son el *fallback*
cuando la base no tiene valores.

## Base de datos en Vercel (Vercel Postgres / Neon)

1. En Vercel, crea el proyecto y el Postgres (Neon) asociado.
2. Copiá la cadena de conexión y pusalá en `DATABASE_URL` del `.env` (o en las
   variables del proyecto Vercel).
3. Al hacer deploy, Vercel ejecuta `prisma generate` (vía `postinstall`) y
   `prisma migrate deploy` si se lo configuras; localmente usá `pnpm db:push` o
   `pnpm db:migrate` para crear la estructura.
4. Después de cada deploy que modifique el esquema, ejecutá `pnpm db:deploy`.

## Cloudinary

Creá una cuenta en Cloudinary y agregá las tres variables del entorno. La subida de
imágenes del catálogo y la generación promocional pasan por `lib/cloudinary.ts` y
`lib/ai/image.ts`. Si no está configurado, el botón de subir/generar devuelve un error
503 con mensaje claro; el resto de la app sigue funcionando.

## Proveedores de IA

El chat público (`/api/chat`) y el agente de admin (`/api/admin/agent`) resuelven el
proveedor en este orden:

1. Configuración guardada en `/admin/ia` (clave cifrada con AES-256-GCM) si existe y
   está habilitada.
2. Clave de entorno del proveedor.

Si `aiEnabled` es `false` en `/admin/ajustes`, o no hay ningún proveedor usable, el
widget muestra **"Servicio no disponible"** y `/api/chat` devuelve `503`. El estado lo
devuelve `GET /api/chat/status`.

## PWA y modo offline

- `app/manifest.ts` expone `/manifest.webmanifest`.
- `public/sw.js` precachea `/`, `/carrito`, `/offline` y el logo, y sirve la
  versión *stale-while-revalidate* para páginas y *cache-first* para assets.
- `components/pwa/pwa-register.tsx` registra el SW en páginas públicas.

El modo offline aplica solo a **inventario y ventas**:

- El bootstrap `GET /api/admin/offline/bootstrap` descarga sedes, ítems e inventario.
- `lib/offline/db.ts` (Dexie) guarda operaciones pendientes y un snapshot local.
- `POST /api/sync` aplica operaciones de forma idempotente usando
  `clientOperationId`; si hay conflicto de versión, devuelve el estado servidor y la
  UI (`/admin/offline`) deja que el usuario elija reintentar con la versión nueva o
  descartar.

## Scripts

```bash
pnpm dev          # desarrollo
pnpm build        # prisma generate + next build
pnpm start        # servidor de producción
pnpm lint         # eslint
pnpm db:push      # aplicar el esquema (sin migraciones)
pnpm db:migrate   # crear/actualizar migraciones (desarrollo)
pnpm db:deploy    # aplicar migraciones (producción)
pnpm db:seed      # seed de datos
pnpm db:studio    # Prisma Studio
```

## Permisos del panel

El admin puede crear usuarios y sedes y otorgar permisos granulares. Un usuario
normal solo opera inventario y ventas en las sedes donde tiene permiso de escritura
(`LOCATIONS_MANAGE` y `USERS_MANAGE` reservadas a admin). Cada venta queda asociada
al usuario responsable, a la sede y a un *snapshot* de precios al momento de la
operación.

## Marca

Colores: `#0387D1` `#81CF5F` `#3EB30D` `#0C2235` `#111111` `#FFFFFF`.
Tipografías: **Inter** y **Lato**. Logo: `public/logo.svg`.

## Despliegue en Vercel

1. Subí el código a un repo y conectalo a Vercel.
2. Agregá todas las variables del `.env` (incluida `DATABASE_URL` y `AUTH_SECRET`).
3. Vercel ejecuta `pnpm install` → `prisma generate` → `next build`.
4. Tras el deploy, corré `pnpm db:deploy` para aplicar el esquema a Postgres.
5. Ingresá a `/login` con las credenciales del seed y configurá WhatsApp, Cloudinary
   y proveedores de IA desde el panel.

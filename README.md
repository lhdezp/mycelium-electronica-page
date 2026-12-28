# Mycelium Electrónica — Página web

Aplicación Next.js completa para el taller **Mycelium Electrónica**: catálogo público de
productos y servicios, carrito con cierre por WhatsApp, panel de administración con
control granular de permisos, inventario y ventas por sede, reportes y exportación XLSX,
generación de imágenes y publicaciones con IA, PWA instalable y flujo offline para
inventario/ventas.

Moneda base: **CUP**. Los precios se almacenan como **pesos con 2 decimales** (`Decimal(12,2)`) y se formatean con `Intl.NumberFormat("es-419")`. El admin puede cargar precios en
CUP o USD: si elige USD, la equivalencia configurada en `/admin/ajustes`
(`exchangeRateCupPerUsd`) los convierte a CUP antes de guardar. La página principal muestra CUP
como precio principal y, si está activado, el equivalente aproximado en USD. Cada venta
guarda una copia de la moneda y la tasa usadas en ese momento para los reportes
históricos.

## Stack

- **Next.js 16** (App Router) + TypeScript
- **Prisma 6** + **Postgres** (Vercel Postgres)
- **Auth.js v5** (credenciales + JWT) — login en `/login`
- **Tailwind CSS 4** (`@tailwindcss/postcss`) + tokens de marca
- **AI SDK** (`ai`) con proveedores OpenAI, OpenRouter, Google AI Studio y Agnes AI; las entradas OpenAI admiten además una URL base propia para proveedores compatibles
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

# 4. Aplicar migraciones y datos iniciales
pnpm db:deploy      # aplica prisma/migrations (o pnpm db:migrate en desarrollo)
pnpm db:seed

# 5. Arrancar el servidor
pnpm dev
```

Abre `http://localhost:3000`. El seed crea el administrador, una sede, categorías,
productos/servicios de ejemplo y un descuento. Las publicaciones de redes usan presets
fijos en código (no se guardan como entidades).

Credenciales del administrador (según `SEED_ADMIN_USERNAME` / `SEED_ADMIN_PASSWORD` en
`.env`). En desarrollo, si no defines `SEED_ADMIN_PASSWORD`, el seed usa
`cambiar-esta-clave`. En producción el seed exige una contraseña propia y nunca
modifica un administrador existente.

## Variables de entorno

| Variable | Uso |
| --- | --- |
| `DB_DATABASE_URL_POOLED` | Conexión *pooled* (`pooled.db.prisma.io`) para el Prisma Client (runtime). Obligatoria. |
| `DB_DATABASE_URL` | Conexión *direct* (`db.prisma.io`) para `db:deploy`, migraciones y Prisma Studio. Obligatoria. |
| `AUTH_SECRET` | Secreto de Auth.js (obligatorio). Genera uno con `npx auth secret` u `openssl rand -base64 33`. También firma los access tokens de la API móvil cuando `MOBILE_AUTH_SECRET` está vacío. |
| `AUTH_TRUST_HOST` | `true` para producción. |
| `MOBILE_AUTH_SECRET` | Opcional. Secreto propio para firmar los access tokens móviles (mínimo 32 caracteres); si está vacío se reutiliza `AUTH_SECRET`. |
| `MOBILE_MIN_APP_VERSION` | Opcional. Versión mínima de la app móvil aceptada (semver; por defecto `1.0.0`). |
| `ENCRYPTION_KEY` | 32 bytes en base64 para cifrar claves de IA (`openssl rand -base64 32`). Es la única variable de IA: los proveedores y modelos se configuran desde `/admin/ia`. |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | WhatsApp público con código de país (p. ej. `54911...`). |
| `NEXT_PUBLIC_CUP_PER_USD` | Equivalencia inicial de CUP por 1 USD (fallback; se configura en Ajustes). |
| `BUSINESS_EMAIL`, `FACEBOOK_URL` | Datos de contacto por defecto. |
| `NEXT_PUBLIC_SITE_URL` | URL pública del sitio. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Subida y generación de imágenes. |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | URL pública de Cloudinary (opcional). |
| `SEED_ADMIN_USERNAME`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME` | Datos del seed. |
| `SEED_CUP_PER_USD` | Tasa CUP/USD inicial del seed (por defecto `400`). |

Los datos de negocio (WhatsApp, email, Facebook, etc.) se editan desde
`/admin/ajustes` y se guardan en la base; las variables de entorno son el *fallback*
cuando la base no tiene valores.

## Base de datos en Vercel (Prisma Postgres)

1. En Vercel, crea el proyecto y la base **Prisma Postgres** desde el Marketplace
   (Storage → Prisma), con el prefijo `DB`. La integración inyecta cuatro variables:
   `DB_DATABASE_URL`, `DB_POSTGRES_URL`, `DB_PRISMA_DATABASE_URL` (las tres con la
   conexión *direct*) y `DB_DATABASE_URL_POOLED` (la *pooled*).
2. El schema espera `DB_DATABASE_URL_POOLED` (runtime) y `DB_DATABASE_URL`
   (migraciones/CLI). Si tu base es anterior al 29/10/2026 no trae
   `DATABASE_URL_POOLED`: genera la cadena pooled en Prisma Console y agrégala a mano
   como `DB_DATABASE_URL_POOLED`. No sobrescribas las que gestiona la integración.
3. El comando `vercel-build` ejecuta `prisma migrate deploy` antes de `next build`,
   así que las migraciones se aplican en cada deploy. Las migraciones viven en
   `prisma/migrations`.
4. Para cambios de esquema locales usa `pnpm db:migrate`; para aplicar en producción
   manualmente, `pnpm db:deploy`.
5. Si la base de producción ya tenía tablas creadas con `prisma db push`, marca la
   migración inicial como aplicada antes del primer deploy con migraciones:
   `pnpm prisma migrate resolve --applied 20261206000000_init`. Haz un backup antes.

## Cloudinary

Crea una cuenta en Cloudinary y agrega las tres variables del entorno. La subida de
imágenes del catálogo y la generación promocional pasan por `lib/cloudinary.ts` y
`lib/ai/image.ts`. Si no está configurado, el botón de subir/generar devuelve un error
503 con mensaje claro; el resto de la app sigue funcionando.

## Proveedores de IA

El chat público (`/api/chat`) y el agente de admin (`/api/admin/agent`) resuelven el
proveedor en este orden:

1. Configuración guardada en `/admin/ia` (clave cifrada con AES-256-GCM) si existe y
   está habilitada.
2. Clave de entorno del proveedor.

Agnes AI se configura como proveedor propio con su URL base fija
(`https://apihub.agnes-ai.com/v1`). Usa Chat Completions para texto y
`/v1/images/generations` para imágenes, incluyendo imagen guía; los modelos se
listan automáticamente desde `/v1/models`.

Si `aiEnabled` es `false` en `/admin/ajustes`, o no hay ningún proveedor usable, el
widget muestra **"Servicio no disponible"** y `/api/chat` devuelve `503`. El estado lo
devuelve `GET /api/chat/status`.

## PWA y modo offline

- `app/manifest.ts` expone `/manifest.webmanifest`.
- `public/sw.js` precachea `/`, `/carrito`, `/offline` y el logo; usa
  *network-first* para páginas, *stale-while-revalidate* para imágenes de Cloudinary y
  un fallback de catálogo cacheado para `/api/catalog`. Las navegaciones de `/admin`
  van siempre a la red y los assets de build (`/_next/static`) no se cachean: servir
  chunks viejos rompe los Server Actions ("Failed to find Server Action").
- `components/pwa/pwa-register.tsx` registra el SW solo en producción. En desarrollo
  desregistra cualquier worker previo y limpia las cachés `mycelium-*`.

### Catálogo offline

- `GET /api/catalog` devuelve el catálogo público (precios ya con descuentos).
- `components/offline/catalog-cache.tsx` guarda una copia en IndexedDB (tabla `meta`).
- `/offline` muestra ese catálogo cuando no hay conexión.
- Al cerrar sesión desde el panel se borran IndexedDB y las cachés `mycelium-*`
  (`lib/offline/clear.ts`), para que no queden datos de admin en un dispositivo compartido.

### Inventario y ventas offline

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

## Servicios en taller

- Al registrar una venta, cada línea de servicio puede marcarse como **de ingreso**:
  en la misma transacción se crea una prestación pendiente (`ServiceOrder`) asociada a
  la sede, la venta y el cliente.
- `/admin/servicios` lista las prestaciones por sede (requiere `SALES_READ`; para
  marcarlas como finalizadas, `SALES_WRITE` y permiso de escritura en la sede).
- Anular una venta cancela sus prestaciones pendientes; las ya finalizadas se conservan
  como historial. Finalizar una prestación registra `AuditLog` y es idempotente.
- En modo offline, las ventas con servicios de ingreso y la finalización de
  prestaciones se encolan y sincronizan en `/api/sync` (`FINISH_SERVICE_ORDER`).

## Permisos del panel

El admin puede crear usuarios y sedes y otorgar permisos granulares. Un usuario
normal solo opera inventario y ventas en las sedes donde tiene permiso de escritura
(`LOCATIONS_MANAGE` y `USERS_MANAGE` reservadas a admin). Cada venta queda asociada
al usuario responsable, a la sede y a un *snapshot* de precios al momento de la
operación.

## Marca

Colores: `#0387D1` `#81CF5F` `#3EB30D` `#0C2235` `#111111` `#FFFFFF`.
Tipografías: **Inter** y **Lato**. Logo: `public/logo.svg`.

## Despliegue en Vercel (plan gratuito)

1. Sube el código a un repo y conéctalo a Vercel.
2. Agrega todas las variables del `.env` (incluidas `DB_DATABASE_URL_POOLED`, `DB_DATABASE_URL`, `AUTH_SECRET` y `ENCRYPTION_KEY`).
3. Vercel ejecuta `vercel-build`: `prisma migrate deploy` y después `next build`
   (el `postinstall` corre `prisma generate`).
4. Ingresa a `/login` con el usuario del seed y configura WhatsApp, Cloudinary y
   proveedores de IA desde el panel.

### Límites que condicionan el diseño

- **Duración de funciones**: el plan gratuito corta a **60 s**. Todas las rutas usan
  `maxDuration` ≤ 60 (chat 45 s, agente/sync/import/generación de imágenes 60 s).
- **Tamaño del request**: Vercel limita el body a ~**4.5 MB**. Las imágenes se
  comprimen en el navegador y las Server Actions tienen `bodySizeLimit: "4mb"`.
- **Conexiones a Postgres**: usa la URL *pooled* (`DB_DATABASE_URL_POOLED`) para el
  Prisma Client y la *direct* (`DB_DATABASE_URL`) para migraciones/CLI, para
  evitar agotar conexiones con el serverless. Los planes Free/Starter permiten 10
  conexiones directas (5 reservadas para la plataforma).
- **Cron / trabajos largos**: no hay procesos en background; la sincronización offline
  se dispara desde el navegador y la IA responde en una sola llamada REST.
- **Chat sin WebSockets**: `/api/chat` devuelve JSON `{ reply }`; no hay streaming ni
  conexiones persistentes.

### Seguridad

- No hay secretos hardcodeados: todo pasa por variables de entorno.
- El login tiene rate limit por IP (10 intentos / 10 minutos) usando la tabla
  `RateLimit`.
- Las rutas de admin validan sesión y permisos; las descargas XLSX filtran por sede.
- Los uploads validan tipo y tamaño antes de llegar a Cloudinary.

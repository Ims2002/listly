# Listly

Listas compartidas sin login. Creas una lista, compartes el enlace (`/l/<código>`) y cualquiera que lo tenga puede verla y editarla en tiempo real.

- **Frontend:** React + Vite (estático, desplegable tal cual en Vercel)
- **Backend:** PocketBase (la misma instancia que shopping-list), con colecciones propias `listly_lists` y `listly_items` para no tocar las de shopping-list.

## Cómo funciona sin login

- El **id del registro de PocketBase** (15 caracteres aleatorios `a-z0-9`) es el código de la lista. Hay unos 2·10²³ combinaciones, así que no se puede adivinar.
- Nadie puede listar todas las listas (`listRule = null`); solo se accede a una si tienes su id.
- Los items solo se pueden leer pidiendo `?list=<id>` (regla `list = @request.query.list`), así que tampoco se pueden enumerar.
- "Mis listas" se guarda en `localStorage` del navegador (listas creadas o abiertas en ese dispositivo).

## Puesta en marcha

```bash
npm install
cp .env.example .env        # rellena PB_URL y, para el setup, las credenciales de superuser
node --env-file=.env scripts/setup-pocketbase.mjs   # crea las colecciones (idempotente)
npm run dev
```

> Si prefieres crearlas a mano en el panel de PocketBase:
>
> | Colección | Campos | Reglas |
> |---|---|---|
> | `listly_lists` | `title` (text, requerido, máx. 120), `created`/`updated` (autodate) | list: *bloqueada*; view/create/update/delete: vacía (pública) |
> | `listly_items` | `list` (relation → listly_lists, 1, requerido, cascade delete), `text` (text, requerido, máx. 300), `done` (bool), `created`/`updated` (autodate) | list: `list = @request.query.list`; view/create/update/delete: vacía |

## Despliegue en Vercel

1. Sube la carpeta a un repo de GitHub e impórtalo en Vercel (detecta Vite automáticamente), o `npx vercel` desde la carpeta.
2. En *Settings → Environment Variables* añade `PB_URL` con la URL pública (**https**) de PocketBase (opcional: `PB_LISTS_COLLECTION`, `PB_ITEMS_COLLECTION`). Tras cambiarlas, vuelve a desplegar: se inyectan en el build.
   `vite.config.js` expone al navegador solo esas tres variables, así que `PB_ADMIN_*` nunca acaba en el bundle.
3. `vercel.json` ya reescribe todas las rutas a `index.html` para que `/l/<id>` funcione al recargar.

Las credenciales de superuser **solo** se usan en el script local; no las pongas en Vercel.

## Funcionalidades

- Crear lista, renombrarla (toca el título), borrarla.
- Añadir, marcar, editar (toca el texto) y borrar elementos; "Borrar hechos".
- Sincronización en tiempo real entre todas las personas con el enlace.
- Compartir con el menú nativo del móvil o copiando el enlace.
- Abrir una lista pegando el enlace o el código.
- Modo oscuro automático.

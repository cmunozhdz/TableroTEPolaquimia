<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/29c946e4-6899-47ac-957e-5f85e3406546

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Build y despliegue en Windows IIS

La aplicación está configurada para publicarse como sub-aplicación en IIS bajo la URL `https://cdd.polakgrupo.com/PolaquimiaTE` (ruta base `/PolaquimiaTE/`).

### 1. Generar el build de producción

Ejecuta dentro del DevContainer (o en un entorno con Node.js `>=26.0.0`):

```bash
npm ci
npm run build:iis
```

> `npm run build` también utiliza `/PolaquimiaTE/` como ruta base por defecto en producción (mientras `npm run dev` mantiene `/` en local). Si necesitas otra ruta base, puedes definir `VITE_BASE_PATH` (por ejemplo `VITE_BASE_PATH=/Tablero-TE-y-Ausentismo/` para GitHub Pages).

El paquete listo para publicar se genera en la carpeta `dist/` e incluye:

- `index.html` (con rutas hacia `/PolaquimiaTE/...`)
- `web.config` (copiado desde `public/web.config`)
- `logo.png`
- `assets/` (JS, CSS, fuentes y Web Worker con hash)

Para previsualizar localmente el build bajo la misma ruta base:

```bash
npm run preview:iis
```

### 2. Publicar en el servidor Windows IIS

1. Copia **todo el contenido** de `dist/` a la carpeta física del servidor IIS (por ejemplo, `C:\inetpub\wwwroot\PolaquimiaTE`).
2. En **IIS Manager**, dentro del sitio `cdd.polakgrupo.com`, crea la aplicación (o convierte la carpeta en aplicación) con alias `PolaquimiaTE` apuntando a esa ruta física.
3. Configura el **Application Pool** en modo **No Managed Code** (la app es una SPA estática).
4. Asegúrate de tener instalado el módulo **IIS URL Rewrite 2.1** en el servidor (requerido por la sección `<rewrite>` de `web.config`; sin este módulo IIS responderá con `HTTP 500.19`).

### Notas sobre `web.config`

- Define `index.html` como documento por defecto y los tipos MIME para módulos ES (`.js`, `.mjs`), fuentes (`.woff`, `.woff2`) y recursos estáticos.
- Incluye la regla `SPA Fallback Routes` con reescritura relativa a `index.html`, excluyendo `assets/`, archivos físicos y directorios.
- Limpia encabezados heredados (`<remove />`) antes de establecer `Cache-Control` para evitar conflictos `500.19` con el sitio raíz `cdd.polakgrupo.com`: `no-cache` en `index.html` y caché inmutable de 1 año en `assets/`.

# AGENTS.md

Guía de contexto y reglas de trabajo para agentes de IA en **Panel de Control de Ausentismo y TE** (`panel-control-ausentismo-te`).

## 1. Descripción del proyecto

Aplicación web SPA (React + TypeScript + Vite) para el análisis, auditoría y seguimiento de reportes de asistencia, ausentismo y tiempo extra exportados de BioTime.

## 2. Entorno en contenedores optimizados para React y Node.js

El desarrollo y la ejecución de comandos se realizan **dentro del DevContainer** definido en `.devcontainer/Dockerfile` y `.devcontainer/devcontainer.json`.

- **Contenedor:** `TableroTePolaquimia` (`node:26-bookworm`).
- **Runtime:** Node.js `>=26.0.0` (LTS) y `npm@12.2.3`, ejecutándose como usuario no-root `node` en `/workspaces/${localWorkspaceFolderBasename}` con `NODE_ENV=development`.
- **Volúmenes Docker para rendimiento y aislamiento:**
  - `node_modules` vive en el volumen nombrado `tablero-te-polaquimia-node_modules` dentro del contenedor (evita sobrecarga de I/O sobre montajes del host y mantiene dependencias compiladas para Linux).
  - La caché de npm vive en el volumen nombrado `tablero-te-polaquimia-npm-cache` (`/home/node/.npm`).
  - Ejecutar todos los comandos de Node/npm directamente dentro del contenedor; no asumir ni reutilizar un `node_modules` del host.
- **Exclusiones de indexación y watchers:** `node_modules/`, `dist/`, `build/` y `coverage/` están excluidos en `.devcontainer/devcontainer.json`, `.geminiignore`, `.aiexclude`, `.dockerignore` y `.gitignore`.
- **Servidor Vite en contenedor:**
  - Puerto expuesto y reenviado: `5173`.
  - `vite.config.ts` usa `server.host: true` y `server.port: 5173`.
  - Se puede desactivar HMR y watchers mediante `DISABLE_HMR=true`.
- **Git en contenedor:** Git y Git LFS están preinstalados y `safe.directory` está configurado globalmente (`*`) para evitar errores de propiedad en directorios montados.

## 3. Gestor de paquetes

- **Usar exclusivamente `npm`** (`npm install`, `npm ci`, `npm run ...`).
- El lockfile fuente de verdad es `package-lock.json` (usado tanto en el DevContainer como en GitHub Actions).
- **No usar** `bun`, `yarn` ni `pnpm`, e ignorar `bun.lock` si existe en el repositorio.

## 4. Stack tecnológico

- **Frontend:** React `19.3.1`, TypeScript `5.7.3` (`strictNullChecks: true`, `noEmit: true`), Vite `8.3.0` (`"type": "module"`).
- **Estilos y UI:** Tailwind CSS `4.3.3` (`@tailwindcss/vite`), `lucide-react`, `bootstrap-icons`, `motion`.
- **Tablas, gráficas y validación:** `@tanstack/react-table` `8`, `recharts` `3`, `date-fns` `4`, `zod` `4`.
- **Persistencia local y Excel:** `dexie` `4` + `dexie-react-hooks` (IndexedDB), `exceljs`, `xlsx` (SheetJS) y Web Workers (`src/workers/`).
- **Pruebas:** `vitest` `5.1.0` (`environment: 'node'`, `globals: true`) y `fake-indexeddb`.

## 5. Comandos principales (dentro del contenedor)

```bash
npm install      # Instala dependencias en el volumen node_modules del contenedor
npm run dev      # Inicia Vite Dev Server en el puerto 5173
npm run lint     # Verificación de tipos TypeScript (tsc --noEmit)
npm run test     # Ejecuta pruebas unitarias con Vitest (vitest run)
npm run build    # Genera build de producción en dist/
npm run preview  # Previsualiza el build de producción
```

## 6. Estructura del repositorio

```text
.devcontainer/       # Dockerfile y devcontainer.json del entorno React/Node.js
.github/workflows/   # CI/CD (deploy.yml a GitHub Pages)
src/
├── App.tsx          # Componente raíz y orquestación de vistas
├── main.tsx         # Punto de entrada React
├── index.css        # Estilos globales / Tailwind CSS
├── components/      # Componentes UI compartidos, modals/ y views/
├── hooks/           # Hooks personalizados (p. ej. useOvertimeAggregation.ts)
├── schemas/         # Esquemas de validación con Zod
├── services/        # Reglas de negocio, motor KPI, parsers Excel/TE, Dexie/storage, cloudSync y tests (*.test.ts)
├── types/           # Definiciones de tipos TypeScript
└── workers/         # Web Worker para procesamiento de datos (dataProcessor.worker.ts, workerClient.ts)
```

- **Alias de rutas:** `vite.config.ts` define `@` hacia `./src` (revisar coherencia con `tsconfig.json` al agregar imports con alias).
- **Build optimizado:** `vite.config.ts` divide chunks de vendor para `xlsx`, `recharts` y `lucide-react`.

## 7. Variables de entorno y archivos sensibles

- Consultar `.env.example` para ver las variables soportadas (`VITE_BASE_PATH`, URLs `VITE_SHEETS_*`, etc.).
- Nunca commitear archivos `.env` ni credenciales reales (`.env*` está ignorado en `.gitignore`, salvo `.env.example`).

## 8. Idioma y convenciones

- **Idioma:** Documentación, textos visibles en la UI y respuestas al usuario en **español**.
- **Código e identificadores:** Seguir la convención existente del repositorio (componentes, hooks, servicios y tipos en inglés con `PascalCase`/`camelCase`, respetando términos de dominio en español ya existentes).
- **Pruebas:** Ubicadas junto al módulo correspondiente bajo el patrón `src/**/*.{test,spec}.{ts,tsx}`.

## 9. Flujo de Git y despliegue (CI/CD)

- **Rama principal:** `main`.
- **Despliegue a GitHub Pages (solo bajo indicación explícita):** El despliegue a GitHub Pages **no** se ejecuta automáticamente al hacer commit/push a `main`; `.github/workflows/deploy.yml` está configurado con disparo manual (`workflow_dispatch`, build con Node 26, `npm ci` y `VITE_BASE_PATH=/Tablero-TE-y-Ausentismo/`) y solo debe ejecutarse cuando el usuario lo indique explícitamente.
- **Commits:** Mensajes breves y descriptivos en español siguiendo el estilo del historial (p. ej. `fix:...`, `features:...`).

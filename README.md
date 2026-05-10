# SAErpado

Centro de mando para gestión personal de expedientes judiciales.

La app no reemplaza al SAE. Funciona como una capa privada de organización, monitoreo, triage, tareas y alertas sobre expedientes judiciales, con una arquitectura preparada para sincronizar una fuente externa cambiante.

## Stack actual

- `Vite + React + TypeScript`
- `Tailwind CSS`
- `React Router`
- `TanStack Query`
- `Zustand`
- `Supabase` como base, auth y storage futuro

## Qué quedó implementado

### Frontend base

- Shell principal con sidebar fija, topbar contextual y dark mode profesional.
- Rutas:
  - `/dashboard`
  - `/expedientes`
  - `/expedientes/nuevo`
  - `/expedientes/:caseId`
  - `/novedades`
  - `/tareas`
  - `/alertas`
  - `/configuracion`
  - `/configuracion/integraciones`
- Pantallas iniciales con mocks tipados para dashboard, listado de expedientes, ficha de expediente, bandeja de novedades, tareas, alertas y configuración.

### Dominio y datos

- Tipos de dominio en `src/types/domain.ts`.
- Tipos cercanos a base de datos en `src/types/api.ts`.
- Servicios mock y mappers en `src/services/`.
- Cliente Supabase browser-ready en `src/services/api/client.ts`.

### Integración externa

- Subsistema `src/modules/external-sync/` con:
  - contrato `ExternalConnector`
  - modelos raw y normalizados
  - `ConnectorFactory`
  - `NormalizerService`
  - `DeduplicationService`
  - `SyncService`
  - `RequestConnector`
  - `BrowserConnector` como worker local Playwright
- La capa está lista para extenderse sin acoplar el resto de la app a una sola técnica de acceso al SAE.

### Supabase

- Migración inicial en `supabase/migrations/202603200001_initial_foundation.sql`
- Incluye:
  - `profiles`
  - `integration_accounts`
  - `tracked_cases`
  - `case_parties`
  - `case_movements`
  - `case_notifications`
  - `case_documents`
  - `case_tasks`
  - `sync_logs`
  - `case_alerts`
- También deja índices, checks, triggers de `updated_at` y RLS base.

## Variables de entorno

Usá `.env.local` para valores reales y `.env.example` como plantilla compartible.

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_ANON_KEY`
- `SUPABASE_MCP_URL`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_SAE_BROWSER_CONNECTOR_URL`
- `SAE_BROWSER_CONNECTOR_PORT`
- `SAE_BROWSER_HEADLESS`
- `SAE_BROWSER_STORAGE_DIR`
- `SAE_DOCUMENTS_STORAGE_BUCKET`
- `OPENROUTER_API_KEY`
- `OPENROUTER_MODEL`
- `OPENROUTER_SITE_URL`
- `OPENROUTER_APP_NAME`

## Scripts

- `npm run dev`: servidor local de Vite
- `npm run build`: typecheck + build de producción
- `npm run preview`: preview del build
- `npm run typecheck`: chequeo TypeScript
- `npm run test:connection`: verificación de conectividad con Supabase
- `npm run sae:browser-worker`: worker local con Playwright para fallback browser de SAE

## Estado de la integración SAE

- `RequestConnector`: búsqueda mínima real desplegada en `sae-search-case`
- `BrowserConnector`: fallback local con Playwright para login, captura de sesión y búsqueda por número
- importación real de `Mis Expedientes` hacia `tracked_cases` desde `/expedientes`
- sincronización real de actuaciones por expediente hacia `case_movements` desde la ficha con `Sincronizar ahora`
- detección de adjuntos PDF, visualización on-demand y cache en Storage al primer acceso exitoso
- síntesis operativa opcional con OpenRouter guardada sobre la ficha del expediente
- notificaciones todavía no están sincronizadas en esta etapa

## Próximo paso recomendado

1. Aplicar la migración a Supabase.
2. Reemplazar mocks por queries reales a `tracked_cases`, `case_notifications`, `case_tasks` y `sync_logs`.
3. Expandir el `BrowserConnector` desde actuaciones a notificaciones y documentos.

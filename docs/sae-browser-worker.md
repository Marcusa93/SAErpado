# BrowserConnector SAE

Worker local con Playwright para usar SAE por navegador automatizado cuando el canal `request` no alcanza.

## Qué hace

- reutiliza sesión local con `storageState`
- hace login real al portal SAE
- visita `consultaexpedientes`
- captura `saeToken`
- consulta `/user/proceedings` por número de expediente
- consulta `/user` para traer `Mis Expedientes`
- consulta `/user/proceedings/history` para bajar actuaciones de un expediente
- consulta `/user/proceedings/history/text` para enriquecer las actuaciones más recientes
- genera una síntesis IA opcional con OpenRouter y la guarda en la ficha
- normaliza candidatos
- hace upsert en `tracked_cases`
- inserta nuevas filas en `case_movements`
- escribe `sync_logs` con `connector_mode = browser`
- actualiza `integration_accounts` bajo la sesión del usuario autenticado

## Requisitos

- `Google Chrome` instalado en macOS
- `.env.local` con:
  - `SUPABASE_URL`
  - `SUPABASE_PUBLISHABLE_KEY`
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_PUBLISHABLE_KEY`
  - `VITE_SAE_BROWSER_CONNECTOR_URL=http://127.0.0.1:4318`
  - `SAE_BROWSER_CONNECTOR_PORT=4318`
  - `SAE_BROWSER_HEADLESS=true`
  - `SAE_BROWSER_STORAGE_DIR=.sae-browser`
  - `OPENROUTER_API_KEY` opcional para síntesis IA
  - `OPENROUTER_MODEL` opcional

## Levantar el worker

```bash
npm run sae:browser-worker
```

Health check:

```bash
curl -fsSL http://127.0.0.1:4318/health
```

## Cómo se usa desde la app

1. iniciar sesión en la app con Supabase Auth
2. guardar una cuenta SAE en `/configuracion/integraciones`
3. elegir `Browser` o `Auto`
4. usar `Importar desde SAE` en `/expedientes` para traer `Mis Expedientes`
5. o abrir `Vincular con SAE` para buscar un expediente puntual por número
6. abrir un expediente y usar `Sincronizar ahora` para traer actuaciones reales

## Semántica de modos

- `request`: usa solo la edge function `sae-search-case`
- `browser`: usa solo el worker local con Playwright
- `auto`: intenta `request` primero y cae a `browser` si aparece un error compatible, por ejemplo `SAE_SEARCH_UNCONFIRMED_SESSION`

## Errores esperados

- `SAE_BROWSER_LOGIN_INVALID`: SAE rechazó usuario o contraseña
- `SAE_BROWSER_TIMEOUT`: la navegación o la captura de `saeToken` demoró demasiado
- `SAE_BROWSER_SELECTOR_MISSING`: el login cambió y no se encontró un selector esperado
- `SAE_BROWSER_UNEXPECTED_PAGE`: el navegador llegó a una pantalla no contemplada
- `SAE_BROWSER_SESSION_REJECTED`: el token obtenido por browser no fue aceptado por `/user/proceedings`
- `SAE_BROWSER_WORKER_UNAVAILABLE`: la app no pudo alcanzar el worker local
- `SAE_BROWSER_CASE_LOCATOR_MISSING`: el expediente no tiene `procid` o `jurisdiction_id` suficientes para bajar historia
- `OPENROUTER_AUTH_ERROR`: la clave de OpenRouter es inválida o fue rechazada

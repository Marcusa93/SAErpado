# Deploy de `sae-search-case`

## Qué hace esta función

`sae-search-case` ejecuta el primer flujo real mínimo de SAE:

1. valida la sesión del usuario Supabase que invoca la función
2. carga su cuenta `integration_accounts`
3. decodifica el secreto SAE guardado
4. autentica contra `login.justucuman.gov.ar`
5. consulta `/api/user/proceedings` por número de expediente
6. normaliza candidatos
7. registra trazabilidad en `sync_logs`

No sincroniza todavía movimientos, notificaciones ni documentos.

## Requisitos previos

- Supabase CLI instalada
- acceso al proyecto `oostwodfuzlxuvoewqth`
- `SUPABASE_ACCESS_TOKEN` válido o `supabase login`
- migración base aplicada en el proyecto
- al menos un usuario autenticado en la app
- una fila válida en `integration_accounts` con `provider = 'sae'`

## Archivos relevantes

- `supabase/config.toml`
- `supabase/functions/sae-search-case/index.ts`
- `supabase/functions/_shared/sae-request-connector.ts`
- `supabase/functions/_shared/sae-case-parser.ts`
- `supabase/migrations/202603200001_initial_foundation.sql`

## Variables de entorno

### En deploy remoto

No requiere secretos custom adicionales si se ejecuta dentro de Supabase Edge Functions.
La función usa los defaults que Supabase inyecta:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`

Las credenciales SAE no viven como secret de función: se leen desde `integration_accounts.encrypted_secret`.

### En desarrollo local

Si quieres servirla localmente, crea `supabase/functions/.env.local` a partir de `supabase/functions/.env.example`:

```env
SUPABASE_URL=https://oostwodfuzlxuvoewqth.supabase.co
SUPABASE_ANON_KEY=tu_supabase_anon_key
```

## Deploy

1. Autenticá la CLI:

```bash
supabase login
```

2. Vinculá el repo al proyecto si todavía no está vinculado:

```bash
supabase link --project-ref oostwodfuzlxuvoewqth
```

3. Aplicá migraciones pendientes si hace falta:

```bash
supabase db push --project-ref oostwodfuzlxuvoewqth
```

4. Desplegá la función:

```bash
supabase functions deploy sae-search-case --project-ref oostwodfuzlxuvoewqth
```

Si no quieres depender de Docker para el deploy, puedes forzar el modo API:

```bash
supabase functions deploy sae-search-case --project-ref oostwodfuzlxuvoewqth --use-api
```

5. Verificá que quedó publicada:

```bash
supabase functions list --project-ref oostwodfuzlxuvoewqth
```

## Validación extremo a extremo

### Preparación

1. Iniciar sesión en la app con un usuario real Supabase.
2. Ir a `Configuración > Integraciones`.
3. Guardar una cuenta SAE válida.
4. Verificar que la cuenta quede en estado visible y con secreto almacenado.

### Flujo funcional

1. Abrir un expediente propio en `/expedientes/:caseId`.
2. Ejecutar `Vincular con SAE`.
3. Buscar por número oficial de expediente.
4. Confirmar uno de estos resultados:
   - éxito con candidatos reales
   - vacío real sin candidatos
   - error clasificado con causa probable
5. Elegir un candidato real y vincularlo.
6. Refrescar la ficha y confirmar:
   - `external_case_id` visible en header
   - badge de SAE vinculado
   - datos básicos actualizados si correspondía

### Si quieres servir la función localmente

`supabase functions serve` requiere un runtime compatible con Docker APIs. En macOS, Docker Desktop es la opción más directa.

### Validaciones en base

1. `tracked_cases.external_provider = 'sae'`
2. `tracked_cases.external_case_id` poblado
3. `tracked_cases.metadata->'saeLink'` con:
   - `linkedAt`
   - `externalCaseId`
   - `matchReason`
   - `connectorMode`
   - `source`

### Validaciones de auditoría

1. En `sync_logs` debe existir una entrada `case_search`:
   - `status = success` si la búsqueda respondió
   - `status = failed` si hubo error
2. En `sync_logs.raw_meta` revisar:
   - `code`
   - `scope`
   - `probableCause`
   - `jurisdictionsScanned`
   - `searchStatus`
3. En `integration_accounts` revisar:
   - `last_login_at`
   - `last_sync_at`
   - `last_error`

## Códigos de error esperables

- `SAE_AUTH_INVALID_CREDENTIALS`
  - SAE devolvió nuevamente la pantalla de login.
- `SAE_AUTH_SESSION_REJECTED`
  - el portal no aceptó la sesión capturada por request.
- `SAE_SEARCH_SESSION_REJECTED`
  - `/api/user/proceedings` respondió como si la sesión autenticada no fuera válida.
- `SAE_SEARCH_UNCONFIRMED_SESSION`
  - el login no alcanzó para obtener ni una sola respuesta utilizable de `/user/proceedings`.
- `SAE_RESPONSE_PARSE`
  - SAE respondió con un formato inesperado.
- `SAE_CATALOG_UNAVAILABLE`
  - falló el catálogo público de centros/jurisdicciones.
- `SAE_NETWORK`
  - la edge function no logró llegar a los dominios de SAE.
- `SAE_AUTH_CSRF_MISSING`
  - cambió el formulario de login.
- `SAE_UNKNOWN_ERROR`
  - error no clasificado todavía.

## Resultado esperado de la primera prueba real

La prueba se considera exitosa si:

- la función responde 200
- devuelve candidatos reales o vacío real
- la UI no cae a demo ni a stub
- el vínculo persiste en `tracked_cases`
- `sync_logs` deja rastro técnico completo

## Límites conocidos de esta etapa

- `encrypted_secret` sigue siendo placeholder base64, no cifrado productivo
- no hay sincronización de detalle, movimientos ni notificaciones
- si SAE rechaza la sesión request, el siguiente paso natural es `BrowserConnector`

## Nota sobre JWT

`sae-search-case` quedó con `verify_jwt = false` en `config.toml`.

Esto es deliberado: la función valida la sesión adentro con `supabase.auth.getUser()` usando el `Authorization` recibido.

En esta integración conviene así porque:

- evita rechazos prematuros del gateway
- mantiene control explícito del error dentro de la función
- sigue exigiendo una sesión válida antes de tocar `integration_accounts`, `tracked_cases` o `sync_logs`

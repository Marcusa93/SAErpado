# SAErpado

Base minima para conectar este repo con Supabase.

## Variables locales

Las credenciales viven en `.env.local` y el ejemplo compartible en `.env.example`.

## Uso

1. Instala dependencias con `npm install @supabase/supabase-js`.
2. Prueba la conexion con `npm run test:connection`.
3. Reutiliza el cliente desde `src/lib/supabase.js`.

## Notas

- El cliente usa `SUPABASE_PUBLISHABLE_KEY` por defecto.
- `SUPABASE_ANON_KEY` queda disponible por compatibilidad.
- `SUPABASE_MCP_URL` se guarda como referencia, pero no registra un servidor MCP automaticamente en este entorno.

# DirectorioSW v1

## Desarrollo

Instala Node.js 24 y ejecuta `npm ci` y `npm run dev`. Sin `.env.local` puedes abrir las rutas, ver los planes y recorrer los formularios hasta las acciones que requieren servidor. Los datos sintéticos pertenecen al entorno de pruebas.

1. Copia `.env.example` a `.env.local` y configura la URL y clave publicable de un proyecto Supabase aislado. El entorno de prueba autorizado para este repositorio es `directoriosw-v2`.
2. Aplica la migración de `supabase/migrations` y despliega `directorio` en el proyecto autorizado si se configura un entorno nuevo. Desactiva el registro público y configura los secretos de la función según la sección de SW.
3. Abre `http://localhost:5173`. La lista y los perfiles usan las marcas publicadas del proyecto. F1 requiere Turnstile y una política de privacidad aprobada. Revisión requiere la cuenta autorizada de SW. F2 requiere el enlace privado de una marca aprobada y solo acepta comprobantes con el pago configurado.

## Comprobaciones

- `npm run typecheck`, `npm run build` y `npm test`.
- `npx deno@2.9.6 check --no-lock supabase/functions/directorio/index.ts`.
- `npx playwright install chromium webkit` y `npm run test:e2e`. Añade `SW_WEBKIT=1` al entorno para repetir en WebKit y `SW_VISUAL=1` para guardar capturas Chromium en `design/references/`.
- Ejecuta `supabase/tests/workflow.sql` con `psql -v ON_ERROR_STOP=1` en la base local. La transacción revierte sus datos al terminar.
- Para la prueba HTTP contra `directoriosw-v2`, exporta `SW_TEST_HOSTED_SUPABASE=1`, `SW_TEST_PUBLISHABLE_KEY`, `SW_TEST_SERVICE_ROLE_KEY`, `SW_TEST_ADMIN_EMAIL` y `SW_TEST_ADMIN_PASSWORD` del entorno aislado. Ejecuta `node --test tests/supabase.integration.mjs`. Usa exclusivamente un entorno de prueba y configura el pago sintético durante la ejecución. El script valida Auth de SW, tokens, Storage y publicación, y retira sus marcas, archivos y el usuario secundario de prueba. Inicia sus casos de F2 con una F1 sintética creada por la transacción SQL.

## Configuración para SW

- Identificar y autorizar el nuevo proyecto Supabase antes de aplicar la migración alojada. Desactivar el registro público, crear la cuenta de revisión y guardar su UID como `ADMIN_USER_ID`. Desplegar la función `directorio` con `verify_jwt=false` según `supabase/config.toml`. La función verifica los JWT de revisión mediante Supabase Auth.
- Confirmar los orígenes permitidos y configurar `ALLOWED_ORIGINS`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_HOSTNAME` y `CONSENT_VERSION`. Publicar los documentos legales y configurar la clave pública de Turnstile y las URLs confirmadas de SW en el frontend.
- Confirmar titular y llave bancaria en los secretos `PAYMENT_HOLDER` y `PAYMENT_KEY`. Mantener `DELETE_VERIFIED_RECEIPTS=false` hasta aprobar la política de conservación. Si se habilita, revisión puede reintentar el retiro de comprobantes verificados tras publicar.
- Para Cloudflare Pages usa `npm run build` y publica `dist`. Configura solo variables `VITE_*` publicables en el build. Prueba la URL de preview y el acceso directo a rutas profundas.
- Configura slugs autorizados en `src/editorial.ts`. Antes de adoptar el dominio, concilia permisos, marcas, personas, pagos y continuidad de enlaces antiguos según SPEC §8.

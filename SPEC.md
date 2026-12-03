# DirectorioSW — especificación de implementación v1

Estado: decisiones de producto aprobadas el 2 de diciembre de 2026. Este archivo reemplaza el boceto anterior. Implementar en un repositorio nuevo, sin trasladar el administrador ni la arquitectura anterior. Figma manda sobre la apariencia; este documento manda sobre el comportamiento y las correcciones expresamente aprobadas (incluidos precios, etiquetas y pantalla excluida). DESIGN_SYSTEM.md complementa, no sustituye, Figma. AGENTS.md controla el trabajo del agente.

## 1. Producto y límites

Directorio editorial mobile-first de negocios locales, servicios y profesionales. Las consumidoras llegan principalmente desde Instagram, descubren marcas y las contactan fuera del sitio. SW revisa manualmente las postulaciones, membresía y transferencias; envía el enlace del segundo formulario por WhatsApp. Una persona puede ser responsable de varias marcas.

Entregar todas las pantallas y estados de Figma excepto el frame `27:413` («10», persona detrás de la marca). Incluir además una revisión privada con edición de fichas y responsables, confirmación de F2 y estados técnicos indispensables. Sin cuentas de emprendedoras, marketplace, suscripciones automáticas, inventario, correo automatizado, mensajería propia, geolocalización, roles complejos, directorio personal, analítica avanzada ni constructor de formularios.

Stack aprobado: React + TypeScript + Vite, React Router, CSS nativo, Supabase (Postgres, Auth de SW, Storage y backend pequeño), Cloudflare Pages (SPA). Mantener dependencias mínimas y lockfile. No copiar el repositorio antiguo completo ni conectar el proyecto anterior como backend de la aplicación nueva.

## 2. Rutas y navegación

| Ruta | Comportamiento |
|---|---|
| `/` | Home, navegación y descubrimiento |
| `/directorio` | Listado, búsqueda, categorías, filtros, orden |
| `/directorio/:slug` | Marca publicada; inexistente/no publicada = 404 |
| `/planes` | Beneficios y planes; elegir plan abre `/postular?plan=...` |
| `/postular` | F1 en dos pasos |
| `/postular/confirmacion` | F1 guardado correctamente |
| `/completar/#TOKEN` | F2 privado, una marca por enlace |
| `/completar/confirmacion` | F2 enviado correctamente |
| `/revision/login` | Inicio de sesión exclusivo de SW |
| `/revision` | Cola y detalle de revisión privada |
| `/privacidad`, `/terminos` | Documentos reales aprobados por SW; no inventar texto legal |
| `*` | 404 de Figma |

Menú, búsqueda expandida, filtros, ordenamiento, selectores y pasos no son rutas independientes. Parámetros de listado: `q`, `categoria`, `ciudad`, `zona`, `modalidad`, `orden`; usar valores canónicos, admitir selección múltiple cuando aplique. Restaurar búsqueda/filtros y scroll razonablemente al volver desde una marca. El header enlaza a inicio, menú, buscador; footer y CTA comercial llevan a rutas reales. «Sobre nosotras»/«Nuestra comunidad» y redes apuntan a enlaces de SW confirmados (no crear otra página sin requerimiento). No crear rutas para botones sin destino confirmado. Configurar fallback SPA y probar acceso directo/recarga de rutas profundas y 404 de aplicación (el fallback estático puede responder HTTP 200).

## 3. Inventario Figma y aceptación funcional

Archivo: https://www.figma.com/design/yogiUJvUdzW0D1km4gMfN1/Sin-t%C3%ADtulo?node-id=0-1 . Node IDs se expresan `a:b`; en URL `node-id=a-b`. Los 26 frames dentro del alcance se agrupan abajo. El botón aislado `60:621` no es una página. No leer de nuevo todo el documento ni modificar Figma. Los dos listados son visualmente equivalentes. Planes contiene dos representaciones del mismo selector, no dos secciones finales.

| Bloque | Nodes | Aceptación |
|---|---|---|
| Listado | `1:647`, `1:1776` | Header claro; búsqueda expandible/cerrada, categorías horizontales siempre visibles, chips removibles, tarjetas de datos reales, CTA y footer |
| Vacío | `1:515`, `1:1629` | Con filtros: eliminar filtros conserva q; sin filtros: ver todas limpia q y filtros. Mantener búsqueda, categorías, controles pertinentes. Distinguir sin marcas, carga y fallo de red |
| Menú | `1:1084` | Pantalla completa borgoña, cierre, destinos reales, descubrir al azar |
| Filtros | `1:1159` | Pantalla completa, categorías/ubicación/modalidad; selección provisional, limpiar, aplicar y contador real de coincidencias |
| Orden | `1:850` | Bottom sheet borgoña; descubrir, recientes, nombre A–Z/Z–A y dos órdenes de precio nuevos; eliminar cercanía |
| Perfil | `1:47` | Nombre, categorías, precio, galería, descripción, destacados, video, historia, información útil, contactos, footer y barra fija; ocultar secciones opcionales vacías |
| Home | `1:221` | Hero borgoña, buscador, categorías, destacada, intenciones, proyectos, sorpresa, edición diciembre, CTA y footer; sin marcas ficticias |
| Planes | `1:1242` | Hero, beneficios, selector miembro/no miembro, dos planes, ejemplo de perfil, tres pasos, FAQ, CTA; precio único por configuración |
| 404 | `1:1750` | Mensaje y acciones reales a directorio/inicio |
| F1 plan | `58:476`, `60:631` | Selector sí/no; Facebook solo si declara membresía; preselección editable; precio indicativo |
| F1 datos | `3:2938` | Nombre completo, marca, WhatsApp, enlace, qué ofrece, consentimiento; guardar una vez |
| F1 éxito | `3:2969` | Confirmación tras respuesta exitosa, volver a inicio |
| F2 plan | `65:1757` | Plan anterior, editable, precio de membresía verificada por SW |
| F2 marca | `3:3019` | Nombre, categorías existentes/nuevas, nivel de precio, descripción única; corregir etiqueta repetida «Categoría(s)» por «Rango de precios» |
| F2 imágenes | `27:237`, `27:268` | Logo y galería vacía/cargada; portada entre las fotos; eliminar, ordenar, contador; corregir etiqueta repetida de logo |
| F2 destacados | `27:299` | Tres imágenes y nombres o saltar sección completa |
| F2 historia/ubicación | `39:370`, `77:2461`, `87:424` | Historia, modalidad, selectores ciudad/zona dependientes, multiubicación, atributos útiles; estados abierto/cerrado |
| F2 contacto | `27:379` | Al menos un canal válido, uno principal; otros opcionales, incluidos WhatsApp e Instagram |
| F2 preview | `27:444` | Mismo componente de contenido del perfil público, sin header/footer duplicado, editar volviendo al paso correspondiente |
| F2 pago | `27:475` | Plan, monto de servidor, titular, llave copiable, comprobante, envío. Reutilizar confirmación F1 con texto F2 |

F2: siete segmentos de progreso (plan, marca, imágenes, destacados, historia/ubicación, contactos+vista previa, pago); no añadir el paso 10. Vista previa debe tener acción para continuar al pago y volver a corregir; la confirmación F2 informa que SW revisará contenido y transferencia. El back de los formularios conserva valores; la entrada directa a confirmación no debe simular un envío. Si se pierde conexión, reintentar sin duplicar ni perder datos.

### Búsqueda, filtros y orden

Buscar por nombre, descripción, categorías y nombres de destacados; normalizar mayúsculas, tildes y espacios, coincidencia de todos los términos. Para ~50 marcas basta una consulta pública compacta y filtrado/orden local; no implementar motor de búsqueda. Dentro de un grupo multiopción usar OR, entre grupos AND. Ciudad y zona deben corresponder a una misma ubicación; modalidad `both` coincide con presencial y virtual. «Atención a domicilio» y «Domicilios» son atributos distintos: no inferir uno del otro. Mostrar chips y conteo reales; los filtros se aplican solo al confirmar. Los catálogos de categorías públicas se derivan exclusivamente de categorías normalizadas de marcas publicadas.

Orden `discover` = mezcla estable durante la sesión (no cambia al renderizar); `recent` = published_at descendente; `name_asc`/`name_desc` = locale es-CO; `price_asc`/`price_desc` = nivel 1→5 / 5→1. Mostrar «Precio: menor a mayor» y «Precio: mayor a menor» con los signos de pesos si procede. Desempate por nombre y slug, desconocidos al final; no interpretar nivel como precio exacto. Eliminar «Más cerca de ti». «Déjate sorprender» elige una marca publicada al azar; con cero marcas mostrar estado vacío. No pedir ubicación del dispositivo.

Home: destacada/selección de diciembre configurables por slugs de marcas reales en un archivo pequeño; si no hay selección válida, ocultar la sección o mostrar marcas publicadas sin atribuirles una selección editorial falsa. Intenciones se vinculan a categorías reales con una configuración simple (o búsquedas explícitas); no inventar recomendaciones. Ejemplo de planes puede usar una marca publicada autorizada; si no existe, un ejemplo identificado como tal, sin contaminar búsqueda ni datos públicos. No usar fotografías de prueba como marcas reales.

## 4. Planes: única fuente de precios

`founder` = Aliada Fundadora; `founder_video` = Aliada Fundadora + Video. Duración: 3 meses. COP, enteros. Miembros SW: 60000 / 160000. Externos: 90000 / 190000. En Figma, el bloque de planes tiene tarifas antiguas 80000/180000: corregir en código. Para miembros mostrar precio externo tachado cuando corresponda. F1 usa declaración, F2 usa verificación manual; jamás confiar en amount enviado desde cliente. Una configuración compartida de tarifas y beneficios, usada también por el servidor; guardar tarifa calculada por el servidor al confirmar el plan en F2, y validarla nuevamente al enviar; congelar el monto al pasar a submitted. No crear tabla de planes ni pasarela. Beneficios aprobados tal como figuran en Figma:

- Fundadora: perfil propio en DirectorioSW; derecho a 1 publicación comercial semanal en Facebook; ninguna publicación requiere aprobación antes de ser visible; presentación de la marca en Instagram, TikTok, YouTube y Facebook.
- + Video: todo lo anterior, video promocional personalizado, grabación/edición/subtítulos, publicación en Instagram Reels/Facebook/Shorts/TikTok, publicidad paga en TikTok, entrega del video final.

Titular y llave bancaria reales son configuración de servidor confirmada por SW; no usar el texto del mockup como cuenta de producción sin confirmación. Si faltan, bloquear envío de pago real y explicar cómo contactar a SW. No pedir transferencias de prueba.

## 5. Datos — dos tablas de negocio

Nombre físico `profiles` (persona privada, no perfil público) y `brands`. UUID generados en servidor, timestamps timestamptz UTC; FK no nullable; no eliminar en cascada por defecto. SQL snake_case, TS camelCase (mapeo pequeño en frontera); tipos explícitos, sin ORM. Las estructuras internas de Brand son valores de la fila, no nuevas tablas. El contrato público es una proyección independiente por campos permitidos, no un objeto privado filtrado en el navegador. No implementar campos de pantalla 10.

### profiles

| Campo | Tipo PostgreSQL | Reglas |
|---|---|---|
| id | uuid PK | generado |
| full_name | text | obligatorio, trim |
| phone | text | WhatsApp privado E.164; no usar como prueba de identidad |
| email | text nullable | opcional; no añadir campo a F1 por defecto |
| facebook_url | text nullable | necesario si declara ser miembro |
| is_sw_member | boolean | declaración |
| membership_verified | boolean nullable | null = sin decidir; true = miembro verificado; false = externo/no verificado por SW |
| consent_at | timestamptz | autorización informada registrada |
| consent_version | text | versión real del aviso/política aceptada |
| created_at | timestamptz | generado |

No hacer upsert público por teléfono. En F1 crear persona y marca en una transacción; si existe coincidencia, mostrarla solo en revisión para que SW pueda confirmar y vincular a perfil existente sin sobrescribirlo ni perder una marca. Reasignar profile_id solo mediante acción de SW y no eliminar registros históricos automáticamente; no implementar deduplicación automática. Revisar identidad de personas existentes antes de migrar.

### brands

| Campo | Tipo | Reglas |
|---|---|---|
| id | uuid PK | generado |
| profile_id | uuid FK profiles | NOT NULL |
| name | text | obligatorio |
| slug | text UNIQUE | reservar antes de publicar; estable al renombrar; colisión resuelta en servidor |
| description | text nullable | hasta 400 caracteres; única descripción pública |
| story | text nullable | hasta 1000 caracteres |
| price_range | smallint nullable | 1–5 |
| categories | jsonb | Category[] de objetos `{id,label}` canónicos, sin duplicados; al publicar al menos 1 |
| category_proposals | text[] | privadas, pendientes de normalizar |
| locations | jsonb | Location[] |
| location_proposals | jsonb | privadas, pendientes de revisión |
| modality | text nullable | `physical`, `virtual`, `both` |
| logo_path | text nullable | ruta de Storage, no URL firmada persistida |
| gallery | jsonb | Image[] ordenado |
| cover_image_id | text nullable | referencia a un ID de gallery; sin segunda copia |
| offerings | jsonb | Offering[], 0 o 3 al enviar/publicar |
| useful_info | jsonb | UsefulInfo[] |
| contacts | jsonb | Contact[] |
| primary_contact_id | text nullable | exactamente uno de contacts |
| video_url | text nullable | URL de publicación/reel de Instagram, solo SW |
| status | text | `pending`, `approved`, `submitted`, `published`, `rejected`, `archived` |
| reference_url | text | enlace F1 para evaluación, privado |
| initial_description | text | qué ofrece, F1, privado |
| plan | text | founder / founder_video |
| amount_cop | integer nullable | tarifa aprobada/calculada servidor; privada |
| form_token_hash | text nullable | hash SHA-256 de token aleatorio criptográfico |
| form_token_expires_at | timestamptz nullable | 30 días; regenerable |
| payment_receipt_path | text nullable | privado |
| payment_verified_at | timestamptz nullable | fecha de verificación bancaria manual |
| approved_at | timestamptz nullable | aprobación F1 |
| submitted_at | timestamptz nullable | envío F2 |
| published_at | timestamptz nullable | primera publicación |
| request_key | uuid UNIQUE | idempotencia de F1 |
| created_at, updated_at | timestamptz | servidor |

Campos de F2 inicialmente nullable o arreglos vacíos; validar completitud al enviar y publicar, no al postular. Restricciones DB para enums, rango, unicidad, FK, tipos básicos de JSON y precio no negativo; validación semántica y límites en backend, no confiar solo en TypeScript. No duplicar campo de cobertura o delivery si ya es atributo útil. No guardar URLs firmadas en Postgres. El backend devuelve URLs de lectura temporales para medios autorizados.

Estructuras (TS conceptual):
- `Image = { id: string; path: string }`. Orden de array = presentación; portada pertenece a galería. Logo separado. Galería 1–10; logo requerido. Borrar/reordenar sin duplicar objetos.
- `Offering = { name: string; imagePath: string; description?: string }`. Foto puede reutilizar una ruta de galería o ser propia; sin campo descripción en UI si no aparece en Figma. Cero o tres completos.
- `Location = { cityId: string; zoneId?: string; address?: string }`. Varias ubicaciones; no exigir dirección. Virtual sin local físico puede omitir ubicación. Solo dirección comercial voluntariamente autorizada. Propuestas libres separadas, nunca filtro público sin normalizar.
- `Contact = { id: string; type: 'whatsapp'|'instagram'|'facebook'|'website'|'other'; label: string; value: string }`. Al menos uno; primaryContactId corresponde a canal válido. Normalizar teléfonos, validar URL https/http donde proceda, convertir handle de IG a URL, no permitir esquemas ejecutables. No publicar WhatsApp privado de profiles por defecto.
- `UsefulInfo = { type: string; value: boolean|string|string[]|BusinessHours|{ label: string; text: string } }`; tipo discrimina valores permitidos. Horarios: `{mode:'fixed'|'weekly'|'appointment'|'flexible', timezone:'America/Bogota', weekly?: Partial<Record<Day, {start:string;end:string}[]>>}` con días lunes–domingo canónicos, cerrado = []; franjas sin solaparse, horas HH:mm. UI de horarios sencilla; validar límites.

### Catálogos (datos de configuración, no tablas)

Un archivo/pequeño módulo por necesidad real: planes, locations, usefulInfo, editorial. Locations: IDs estables y nombres de municipios (Medellín, Envigado, Sabaneta son municipios distintos) y sus zonas, empezar por Medellín/Valle de Aburrá y ciudades que aparecen en Figma; verificar fuente municipal/DANE antes de declarar catálogo exhaustivo. No inventar barrios; permitir propuesta «Otra» y revisión manual. Catálogo útil: horarios, cita previa, cobertura, domicilios, envíos, atención a domicilio, recogida, personalización, modalidad de compra, tiempo entrega, métodos de pago, tipo venta, público, idiomas, formación, experiencia, certificaciones, estacionamiento, accesibilidad, pet friendly y otro personalizado. Usar pocos tipos de control (texto, booleano, selección, multiselección, horario), no un motor de formularios genérico. Mostrar solo atributos con valor significativo. Las categorías son objetos `Category = {id: string; label: string}` en JSONB, normalizados al aprobar (slug estable, etiqueta canónica reutilizada de las marcas publicadas); no guardar un segundo catálogo. Filtrar por id; si dos propuestas equivalen, elegir la categoría existente. Propuestas de nuevas categorías se revisan en /revision antes de publicar.

## 6. Flujo operativo y seguridad

Estado `pending` tras F1; SW decide membresía y acepta → `approved`, emite enlace privado; F2 se guarda por paso mientras aprobado y token vigente; envío completo y comprobante existente → `submitted` e invalida token de escritura; SW verifica transferencia real, normaliza propuestas, revisa ficha → `published`; rechazo → `rejected`; despublicar → `archived`. Para correcciones de F2, SW puede volver de submitted a approved y emitir token nuevo sin perder datos; no automatizar. Publicación solo por SW con validación final. No confiar en el estado del cliente. No implementar renovación automática: controlar expiración de los 3 meses manualmente. Mantener precio, fecha de verificación y datos mínimos del pago; sin tabla de pagos.

Revisión privada: login Supabase Auth con registro público desactivado; backend compara UID verificado con `ADMIN_USER_ID` configurado en servidor (no email del cliente ni user_metadata). Pestañas pending/approved/submitted/published; acceso a rechazadas/archivadas si se necesita consultar. Detalle muestra F1 + persona, decisión de membresía, coincidencias de personas y propuestas, enlace privado generado/regenerado, preview de ficha, comprobante, aprobar/publicar/rechazar/despublicar. SW puede editar los datos públicos de la ficha (incluidos video, logo, galería, portada y destacados) y los datos de postulación y contacto privado de la responsable. Si varias marcas están vinculadas a la misma persona, comparten esas correcciones privadas. El plan se puede corregir antes de recibir un comprobante o un envío de F2. Consentimiento, estado, verificación de membresía y de pago, tokens y fechas siguen sus flujos operativos. Enlace se muestra al generar; no puede recuperarse del hash; regenerar revoca anterior. Copiar y abrir WhatsApp manual, sin API WhatsApp.

Backend mínimo (una Edge Function con acciones explícitas o módulos pequeños si se justifica): lectura pública lista/detalle; F1 transaccional/idempotente; F2 validar/leer/guardar/subir/enviar por token; revisión privada por JWT verificado y UID; normalizar, aprobar y publicar. Token al menos 32 bytes aleatorios, fragmento URL, hash en DB, expira, no loguear, no enviar a analítica ni terceros, no mostrar en respuestas públicas. No cargar embeds externos en F2/preview privada. Validar estado/hash/expiración en todas las operaciones; usar controles de carrera para envíos concurrentes. En F2 solo permitir campos de formulario y el código de plan permitido; nunca aceptar owner/status/monto/token/video/fecha de aprobación como campos editables. Reintentos idempotentes; no exponer errores SQL ni datos ajenos. En F1 validar URL, número, consentimiento y longitud; rate limit y protección de abuso real (p. ej. challenge servidor/configurado); no recibir públicamente si protección no está configurada.

RLS habilitado en ambas tablas; revocar acceso directo anon/authenticated a filas privadas (no grants abiertos, no políticas de escritura anónima). API de servidor usa service role solo en servidor y proyecta explícitamente campos públicos publicados (sin profile_id, comprobante, token, precio del plan ni datos F1). Las funciones SQL privilegiadas no deben ser ejecutables por anon/authenticated; grants explícitos. Edge Function que admite F1/token sin JWT requiere validación propia de cada acción, incluido JWT real para admin. CORS permite solo origen de producción y desarrollo autorizado; no sustituye autenticación. No incluir secret/service role en VITE_ ni Git. Probar acceso cruzado con token A a marca B, token vencido, anónimo a admin, JWT no admin, intento de publicación/precio desde cliente, lectura de no publicados y comprobantes.

Storage: `brand-media` privado para logos/galería/destacados, `private-documents` privado para comprobantes. Ruta por brand UUID; acceso limitado por estado/token/admin, no listar buckets públicamente; emitir URL firmada de lectura solo para medios de marca publicada o revisión/token autorizado; TTL corto y renovar cuando haga falta. Validar tipo real, tamaño y pertenencia en servidor; no confiar en extensión ni MIME del cliente. Logo PNG/JPG/SVG máximo 5 MB; SVG solo sanitizado de forma comprobable o rasterizado en flujo seguro (si no hay solución segura, bloquear SVG con aviso y registrar limitación). Galería JPG/PNG máx. 10 MB por archivo, 10 fotos; productos mismo límite por foto. Comprimir fotografías razonablemente; conservar proporción y evitar Base64 en DB. Comprobante PDF/JPG/PNG máx. 10 MB. Evitar render activo de archivos no confiables; vista previa/descarga privada autorizada. No dejar uploads huérfanos al quitar una foto o reintentar; no eliminar imagen reutilizada por un destacado. No eliminar datos de producción ajenos.

Tras verificar pago y aprobar publicación, eliminar comprobante del Storage y limpiar path solo si se confirma eliminación; si falla, conservar path y mostrar acción de reintento en revisión. No despublicar por fallo de limpieza. Registrar fecha/monto verificados. Antes de habilitar borrado real, SW confirma requisitos de conservación contable/privacidad; si no confirmados, conservar privado y señalar pendiente. No automatizar eliminación de recibos históricos.

Video: SW incorpora URL Instagram post/reel, no carga de video por emprendedora. Validar dominio y formato; embed público diferido (si no carga, enlace externo), no insertar HTML arbitrario ni scripts de usuario. Nunca reproducir video/imagen ficticios como contenido real.

## 7. Implementación y Definition of Done

Orden: (1) scaffold, rutas, tipos, fixtures aislados, catálogo/precios y tokens visuales; (2) listado/estados/overlays + tarjeta, header/footer; (3) perfil/preview, Home, planes y 404; (4) F1 y F2 completos; (5) migración y backend/revisión/Storage; (6) pruebas, build y revisión visual; integrar antes de declarar terminado. Puede avanzar en una sola sesión por fases, no detenerse tras cada commit si no hay bloqueo real. Las fixtures son solo desarrollo/pruebas, jamás fallback silencioso de producción. Si backend no está configurado, mostrar error explícito y bloquear escrituras; no simular éxito.

Pruebas mínimas: TypeScript y build; navegación directa; búsqueda con tilde; filtros combinados y estados vacíos; orden precio ambos sentidos; F1 preselección, miembro/no miembro, doble envío; F2 token válido/vencido/ajeno, plan autorizado, volver y guardar, 0/3 destacados, portada, contactos, uploads inválidos, fallo de red; F1→aprobación→F2→revisión→publicación; anónimo no ve borradores ni datos privados; limpieza de comprobante con fallo/reintento. Playwright: capturas a 390 de todos los frames únicos relevantes, anchos 320/375/440 y desktop para layouts críticos; Safari/WebKit si disponible. Comparar referencia sin chrome nativo. Corregir diferencias materiales, no declarar pixel-perfect sin comparación real. No exigir test duplicado por cada mockup equivalente.

## 8. Puesta en producción (puertas de salida)

No modificar ni borrar `SailBliss/last-directorio-`, proyecto `final-directorio` ni el dominio existente durante el desarrollo. Crear proyecto Supabase nuevo/aislado. La base anterior contiene registros de prueba y potencialmente reales: 13 personas/negocios, 11 perfiles, 6 pagos (3 confirmados en estado), 53 registros media; no asumir que todos son clientes. Reconciliar personas, marcas, permisos de publicación, pagos y fotos antes de migrar; no pedirles pagar otra vez. Conservar copia histórica privada y enlaces activos; prever redirección/continuidad de formularios antiguos antes de mover dominio. No copiar PII ni recibos a Git ni fixtures. No publicar datos sin autorización.

SW confirma: proyecto nuevo, UID admin, orígenes, protección de F1, titular/llave de pago, textos legales y autorización, enlaces sociales/comunidad, conservación de recibos, datos reales autorizados. Limitar textos a longitudes razonables (F1 nombre y marca 120, enlace 2048, descripción inicial 500; F2 nombre 120, categoría propuesta 80, canal 100/2048 según tipo); estos límites operativos son defaults técnicos, no nuevos campos. Si falta algo, implementar y probar local/preview lo restante, listar bloqueo y dejar la acción sensible deshabilitada. No cambiar DNS, deploy productivo, aplicar migraciones al proyecto anterior ni enviar comunicaciones. Para Cloudflare Pages: build `npm run build`, salida `dist`, fallback SPA; probar preview antes de mover dominio. Variables públicas VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY (o anon legacy compatible), secretos únicamente en servidor. Entregar instrucciones reproducibles de configuración, comandos realmente ejecutados y lista breve de pendientes; no inventar resultados.

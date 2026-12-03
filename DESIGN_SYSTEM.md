# DirectorioSW — guía visual de implementación

Mobile-first, editorial, Newsreader. Fuente visual normativa: Figma https://www.figma.com/design/yogiUJvUdzW0D1km4gMfN1/Sin-t%C3%ADtulo?node-id=0-1. Consultar inventario en SPEC.md §3. Esta guía reemplaza las instrucciones contradictorias del Markdown anterior; no impone cambios a Figma. Los valores medidos en la estructura de Figma se identifican como tales; los demás son defaults heredados/aprobados y se ajustan a la referencia real al implementar. Las excepciones funcionales de SPEC prevalecen (precio, etiquetas, orden, pantalla 10, datos reales). No inventar estilos, ni convertir cada token en una variante que no existe.

## 1. Fundamentos

- Ancho de referencia 390 px; margen lateral habitual 20 px → contenido 350 px. Los frames de página son largos: altura hug/auto, no fijar a la altura total de Figma. Mockups de teléfono incluyen 56 px de barra de estado iPhone (confirmado en perfil y formularios); excluirla y cualquier chrome nativo del navegador. No eliminar header, barra fija de contacto, progreso ni botones web. Si hay barra nativa inferior simulada, excluirla; safe areas reales vía CSS.
- Fondo claro `#FCFBF9`, borgoña `#822D3C` (aprobados). Hero y header de Home/Planes en borgoña cuando corresponda; header de listado/perfil/formularios claro. Menú y filtros full screen borgoña; ordenar y selectores de ciudad/zona en bottom sheet borgoña con overlay. Footer borgoña grande, no el footer compacto del MD anterior. No alternar fondos salvo secciones presentes en Figma.
- Usar logo original SW (no texto, reconstrucción o emoji); iconos originales o equivalentes vectoriales fieles. No introducir fotografías, adornos, sombras, gradientes, ilustraciones o copy por iniciativa propia. Logo con object-fit contain; fotos object-fit cover y **radius 8 px** en todas las fotografías. Mantener recortes/proporciones de cada sección; no aplicar una proporción global. Fotos editoriales de Home y ejemplo de planes deben ser autorizadas y etiquetadas cuando son demo; no copiar datos reales a Git.
- Newsreader única familia; cargar fuente real (regular, light, medium, semibold e italic solo según uso), con fallback serif y `font-display: swap`. No simular estilos. Confirmar que la carga termina antes de capturas. Usar proporciones y tamaños medidos del frame, no alturas de glifos del XML como font-size.

## 2. Tokens reutilizables

Crear CSS variables para valores semánticos realmente usados, sin duplicar por componente. Paleta de la guía previa (base, no extracción de todos los fills):

| Uso | Valor |
|---|---|
| brand / action | #822D3C |
| background | #FCFBF9 |
| surface | #FFFFFF |
| subtle | #F7F5F2 |
| selected | #F4E8EB |
| skeleton / border subtle | #E9E2DD |
| primary text | #262321 |
| secondary text | #514B48 |
| muted text | #716963 |
| placeholder | #786B65 |
| border | #D5CDC7 |
| interactive border | #8B817B |
| on brand | #FFFFFF |
| secondary on brand | #F2DDE1 |
| inverse divider | #A1646F |
| hover / pressed | #742534 / #6B2230 |
| error text / background | #B42318 / #FCEDEC |
| success text / background | #276443 / #EDF5EF |

El fondo rosado del selector de membresía y del plan/pago se verifica contra sus frames; no confundirlos con el fondo global. Mantener contraste y foco visible. No usar opacidad para ocultar texto necesario.

Espacios habituales: 4, 8, 12, 16, 20, 24, 32, 40, 48, 56, 64, 72, 80, 96. Es una escala, no una obligación de redondear medidas reales de Figma (ej. tarjeta Home usa gap 10). Margen móvil 20 (16 a 320–359), 24 desde 480, 32 desde 768, 48 desde 1024, 64 desde 1280; ancho máximo general 1280 y lectura 680 como defaults de desktop no diseñado. No imponer grid a una pantalla que no lo necesita.

### Tipografía base (px CSS)

| Estilo | Tamaño / interlineado | Peso | Uso |
|---|---|---|---|
| Display XL | 68/72 | 300 | Nombre grande de marca |
| Display L | 56/60 | 300 | Hero Home |
| Display S | 40/44 | 400 | CTA editorial |
| Heading XL | 36/40 | 400 | Titular grande |
| Heading L | 28/34 | 400 | Título editorial/overlay |
| Heading M | 24/30 | 400 | Título formulario/sección |
| Heading S | 20/24 | 500 | Nombre tarjeta |
| Heading XS | 18/24 | 500 | Título pequeño |
| Body L | 18/28 | 400 | Intro editorial |
| Body M | 16/24 | 400 | Lectura y campos |
| Body S | 14/20 | 400 | Texto compacto y ayudas |
| Label M | 14/20 | 500 | Botón pequeño/label |
| Label L | 16/20 | 500 | CTA principal |
| Overline | 11/16 | 500 | Categoría mayúscula |
| Metadata / Caption | 12/18 o 12/16 | 400 | Datos secundarios |

Estos valores proceden de la guía anterior: usar únicamente si coinciden visualmente con Figma; extraer propiedad tipográfica de nodos dudosos si es necesario. Display -1% tracking cuando corresponda, overline +3%; no forzar tracking en otros textos. Input editable mínimo 16px para evitar zoom automático en Safari. Nombre de marca no truncado en perfil; bajar tamaño en nombres largos; tarjetas 2 líneas nombre, 3 descripción (line-clamp). No justificar párrafos. Cursiva real para titulares editoriales y pago/confirmación donde Figma la utiliza.

## 3. Medidas confirmadas y componentes

| Elemento | Referencia y regla |
|---|---|
| Header perfil `1:47` | 64 px después de barra nativa 56; logo 40×39; menú 16 visual, búsqueda 24; áreas táctiles ≥44 |
| Tarjeta Home/listado | Home `1:221` muestra imagen 112×140, 4:5; gap 10; texto flexible (228 px a 390); altura mínima 140, permitir crecer. Radius 8 aprobado. Divisor discreto. Categoría+precio arriba, nombre, descripción, ubicación/atributo y flecha abajo |
| Perfil `1:47` | Contenedor 350 px; galería protagonista en torno a 350×487 en frame (usar proporción aproximada 350:487 y contrastar recorte real). Tres destacados de 108.67 px de ancho, gap 12, foto ~149 de alto. Nombre centrado, márgenes editoriales amplios. No fijar alturas de historia/descripción. No dejar huecos de video si falta |
| Footer perfil | Frame ~683 px a 390, logo 160×155, padding superior 60, eslogan centrado, redes, divisores, columnas, CTA y legal. Altura se deriva del contenido. Resolver columna duplicada de Figma con enlaces reales no repetidos, conservar composición |
| Barra contacto | Frame 84 px en perfil (medir botones, no sumar barra nativa ficticia); botón icono ~52×52, gaps 8, margen 20; CTA principal flexible; añadir safe-area inferior real y padding del contenido para no tapar footer |
| Imágenes | Radio 8 px, sin deformar. Galería F2 en 3 columnas a 390, contador, portada seleccionada visible. No convertir logo en foto recortada |

Botones, inputs y enlaces: tomar medidas de los frames de formulario, donde se ven campos rectangulares con borde tenue, radio pequeño y CTA borgoña ancho completo. Default input visual ~48 px, CTA ~52 px, radio botones ~8 (confirmar por frame), labels y errores fuera del campo. Search rectangular (radio pequeño), en hero borgoña con contraste; categorías son enlaces de texto scrolleables según Figma, no inventar chips rellenos. Chips activos del listado tienen borde y X. No usar estilos del antiguo repo como referencia visual.

Header/footer/tarjeta/CTA se comparten; variantes por contexto real (p. ej. header claro o borgoña, formulario con back y progreso). PlanSelector reutiliza contenido y precio, presentación de /planes vs F1/F2 conserva diferencias visuales reales. Vista previa F2 comparte `BrandProfileContent`, envuelto en tarjeta clara con borde, no copia HTML/JSX del perfil. Usar confirmación borgoña de F1 para F2 con mensaje aprobado. Menú/filtros fullscreen con altura dinámica; ordenar, ciudad y barrio bottom sheets borgoña con título, buscador cuando corresponda, cerrar, scrim teñido; no convertir todo en modal blanco. Orden nuevo agrega dos filas de precio en el estilo existente y quita cercanía. Mantener scroll interno, foco y bloqueo de fondo.

## 4. Layout y responsive

Mobile-first: 390 como referencia de comparación, comprobar 320, 375, 440, 768 y desktop. Para escritorio no hay diseño verificado: adaptar max-width, márgenes y columnas con CSS sin inventar otro producto; overlays centrados/limitados donde convenga. Mantener tarjeta horizontal y orden de contenido. Uso de flex/grid, gap, min/max-width, aspect-ratio; evitar absolute salvo superposición real (flechas de galería, badges, barra fija). No posicionar todos los textos por X/Y ni fijar altura de páginas. Scroll horizontal solo categorías/carruseles. `100dvh` y `env(safe-area-inset-bottom)` cuando aplique; no desactivar zoom. Teclado móvil no tapa acción/inputs; enlaces y botones accesibles, áreas táctiles ≥44px aunque iconos visuales pequeños, foco visible, keyboard/escape/focus return en overlays; `prefers-reduced-motion`.

Formularios: header/progreso y CTA persistentes según referencia, no tapar contenido largo; progreso 2 pasos F1 y 7 segmentos F2, conservar proporciones al excluir pantalla 10. Campos con label, required solo cuando realmente lo es, errores claros, contador 400/1000, estado disabled y loading. Selecciones se distinguen por borde/icono y no solo color. No pintar éxito si request falla. Loading/empty/error sin contenido ficticio; conservar estructura de navegación. La vista previa no muestra controles del navegador ni una segunda barra fija que bloquee continuar.

## 5. Referencias y verificación (ahorro MCP)

Los Node IDs y sus estados están en SPEC §3; no pedir un nuevo inventario general. Primero usar capturas locales que ya estén en `design/references/`; si no existen, capturar solo los frames únicos necesarios mediante Figma MCP con enlaces de nodo; guardar PNG (390px de ancho si es posible) y recursos originales en local. Las capturas de conversaciones anteriores no se transfieren automáticamente al repo. Para pantallas largas mantener resolución que permita comparar textos; no usar captura como sitio web. `get_design_context` aporta estilos/medidas/assets; usarlo selectivamente donde el screenshot y tokens no basten. Excluir barra de teléfono de comparación; preservar header real. No tocar Figma, no reorganizar capas ni generar componentes allí. El repo contiene referencias de desarrollo fuera de `public`; no incluirlas en dist.

Orden de prioridad para capturas: listado normal/cerrado y con búsqueda, perfil, Home, planes, menú/filtros/orden, estados vacíos, formularios (variantes si el estado cambia composición), 404. No repetir screenshot durante ajustes; comparar render local con la referencia guardada. Si hay presupuesto o acceso insuficiente, no inventar medidas como extraídas: usar referencia disponible y registrar nodo no verificado. Logo/íconos originales preferir assets recuperados del repo previo si coinciden; no usar versiones provisionales equivocadas ni copiar un sitio viejo. Verificar derechos de fotos antes de publicar.

Aceptación: comparar layout, tipografía, color, recorte, radios, espacios, estados y textos corregidos; no afirmar pixel-perfect si no se pudo contrastar cada frame. Verificar nombres largos, ausencia de video/offerings, falta de fotos, 0 resultados, datos reales y navegación. Capturas temporales en carpeta ignorada por Git; no añadir cientos de PNG al repo ni desplegarlas.

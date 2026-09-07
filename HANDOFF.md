# Traspaso del proyecto Comparator

Este documento reúne el contexto funcional y técnico necesario para continuar ampliando Comparator. Describe el alcance actual, la división entre repositorios, la propiedad de los datos, los flujos principales y las decisiones que deben preservarse al incorporar nuevas funcionalidades.

No reemplaza las instrucciones de instalación y ejecución de los README de cada repositorio.

## 1. Resumen del proyecto

Comparator es una aplicación para consultar y comparar precios de productos por sucursal. El usuario elige una sucursal, busca o escanea productos, mantiene un carrito activo y registra precios.

El sistema permite actualmente:

- Autenticarse mediante Supabase.
- Seleccionar una sucursal y crear un carrito activo.
- Buscar por nombre productos disponibles en esa sucursal.
- Escanear códigos de barras desde un celular.
- Distinguir si el producto está disponible en la sucursal, si existe solamente en el catálogo o si todavía no existe.
- Registrar un producto nuevo con sus datos, imagen y precio inicial.
- Recuperar un formulario de registro interrumpido.
- Consultar el detalle y el historial de precios.
- Actualizar el precio de un producto.
- Agregar productos al carrito, modificar cantidades, quitarlos o vaciarlo.

El proyecto separa deliberadamente dos dominios:

- El **catálogo** describe qué es un producto.
- Comparator registra dónde está disponible y cuánto cuesta.

Esta separación evita duplicar nombres, marcas, categorías e imágenes en la base de Comparator.

## 2. Repositorios

Los tres repositorios trabajan juntos, pero tienen responsabilidades diferentes.

| Repositorio | Rama utilizada | Responsabilidad principal |
| --- | --- | --- |
| [`comparator-front`](https://github.com/TomasGiudici/comparator-front) | `develop` | Interfaz web, navegación, sesión de Supabase, cámara, formularios y borradores locales. |
| [`comparator`](https://github.com/TomasGiudici/comparator.git) | `develop` | Backend de Comparator: sucursales, productos por sucursal, precios, historial, carritos y coordinación con el catálogo. |
| [`products-api`](https://github.com/TomasGiudici/products-api.git) | `main` | Catálogo general: productos, marcas, categorías, unidades, datos descriptivos e imágenes. |

### Comparator Front

Está construido con React, TypeScript y Vite. Es responsable de la experiencia del usuario y no persiste datos de negocio en una base propia.

Se comunica con:

- Supabase Auth, para iniciar y mantener la sesión.
- Comparator Back, para todas las operaciones de negocio.
- IndexedDB del navegador, exclusivamente para conservar borradores de registro.

El frontend no debe llamar directamente a los endpoints privados de Products API ni contener claves privadas.

### Comparator Back

Está construido con NestJS y Prisma. Es la capa de aplicación y coordinación del sistema.

Es responsable de:

- Administrar supermercados y sucursales.
- Relacionar un EAN con una sucursal.
- Registrar precios e historial.
- Mantener el carrito activo de cada usuario.
- Combinar datos locales con información obtenida desde Products API.
- Validar tokens de Supabase en las operaciones protegidas.
- Coordinar el alta completa de un producto nuevo.

Comparator Back es dueño únicamente del esquema PostgreSQL `comparator`. No debe consultar directamente tablas del esquema `catalog`.

### Products API

Está construida con NestJS y Prisma. Es la fuente de verdad para la descripción de los productos.

Es responsable de:

- Identificar productos por EAN.
- Mantener nombre, descripción, marca, categoría, cantidad y unidad.
- Mantener los datos de referencia utilizados por el formulario de registro.
- Validar, procesar y almacenar imágenes.
- Exponer búsquedas y operaciones de catálogo mediante HTTP.

Products API no conoce sucursales, carritos ni precios.

## 3. Arquitectura

```text
Celular o computadora
        |
        v
Comparator Front --------------------> Supabase Auth
        |                                  |
        | /comparator                      | validación del token
        v                                  v
Comparator Back <--------------------- Supabase Auth
        |
        |-- Prisma --> PostgreSQL, esquema comparator
        |
        |-- HTTP /catalog + x-api-key --> Products API
                                              |
                                              |-- Prisma --> PostgreSQL, esquema catalog
                                              |
                                              `-- Supabase Storage --> imágenes de productos
```

### Comunicación del frontend

Comparator Front agrega el token de la sesión como `Authorization: Bearer <token>` cuando llama al backend. Durante el desarrollo utiliza la ruta relativa `/comparator`, que Vite redirige a Comparator Back.

El navegador no recibe la clave privada utilizada entre ambos backends.

### Comunicación entre backends

Comparator Back consume Products API mediante HTTP. Envía una clave privada en `x-api-key` para las operaciones protegidas del catálogo.

Esta integración se concentra en la capa `catalog-api` del backend. Los controladores y repositorios de Comparator no deben implementar llamadas HTTP al catálogo por su cuenta.

### Unión de datos

El EAN es la identidad compartida entre ambos dominios:

```text
catalog.items.ean
        |
        | relación lógica, no clave foránea entre esquemas
        v
comparator.product_branches.ean
```

Cuando el frontend necesita mostrar un producto con su precio, Comparator Back obtiene:

1. Los datos descriptivos desde Products API.
2. La sucursal, asociación y precios desde su propio esquema.
3. Una respuesta combinada para el frontend.

## 4. Propiedad de los datos

| Información | Fuente de verdad | Observaciones |
| --- | --- | --- |
| Identidad, contraseña y sesión | Supabase Auth | El frontend obtiene la sesión y el backend valida el token. |
| Referencia local del usuario | Esquema `comparator` | Permite relacionar al usuario autenticado con su carrito. |
| Supermercados | Esquema `comparator` | No forman parte del catálogo general. |
| Sucursales | Esquema `comparator` | Cada carrito y asociación de producto pertenece a una sucursal. |
| Asociación producto-sucursal | Esquema `comparator` | Guarda el EAN y la sucursal, sin duplicar la descripción del producto. |
| Precio e historial | Esquema `comparator` | Cada actualización agrega una entrada al historial. |
| Carrito y sus ítems | Esquema `comparator` | Existe como máximo un carrito activo por usuario. |
| Nombre y descripción del producto | Esquema `catalog` | Se consultan a través de Products API. |
| Marca, categoría, tipo y unidad | Esquema `catalog` | Son datos propios del catálogo. |
| Ruta de la imagen | Esquema `catalog` | El producto conserva la referencia a su archivo. |
| Archivo de imagen | Supabase Storage | Products API es el único servicio que lo administra. |
| Borrador de un registro incompleto | IndexedDB del navegador | Es local al dispositivo y navegador donde se inició. |

### Reglas de propiedad

- Comparator no debe guardar copias del nombre, marca, categoría o imagen del producto.
- Products API no debe incorporar precios ni referencias a sucursales.
- Una asociación en `product_branches` debe ser única para la combinación de EAN y sucursal.
- El precio visible se obtiene de la información de precios de esa asociación; actualizarlo no modifica los datos descriptivos del catálogo.
- El borrador local no es una fuente de verdad del negocio. Solamente permite reconstruir el formulario y reintentar la operación.

## 5. Flujos principales

### 5.1 Inicio de sesión

1. El usuario inicia sesión desde Comparator Front.
2. Supabase Auth devuelve y mantiene la sesión en el navegador.
3. El cliente HTTP del frontend obtiene el `access_token` actual.
4. En operaciones protegidas, el token se envía a Comparator Back como `Bearer token`.
5. `SupabaseAuthGuard` valida el token y expone el identificador del usuario al servicio correspondiente.

El backend no confía en un identificador de usuario enviado en el cuerpo de la solicitud.

### 5.2 Selección de sucursal y carrito activo

1. El usuario elige una sucursal.
2. El frontend solicita crear o seleccionar el carrito correspondiente.
3. Comparator Back valida que la sucursal exista y esté activa.
4. Si el usuario ya tiene un carrito para esa misma sucursal, lo reutiliza.
5. Si tenía un carrito de otra sucursal, lo reemplaza.
6. El carrito vence después de 24 horas.

El carrito conserva solamente referencias a productos de la sucursal seleccionada. Al construir la respuesta, Comparator Back consulta Products API para completar nombres e imágenes.

### 5.3 Búsqueda por nombre

1. El usuario escribe al menos dos caracteres.
2. Comparator Front envía la búsqueda junto con la sucursal del carrito.
3. Comparator Back obtiene los EAN activos de esa sucursal.
4. Products API busca por nombre únicamente dentro de esos EAN candidatos.
5. Comparator Back combina los resultados del catálogo con la asociación y el precio local.
6. El frontend muestra una lista paginada.
7. Al seleccionar un resultado, abre el detalle del producto, donde se puede consultar y actualizar el precio.

La búsqueda no devuelve productos del catálogo que todavía no hayan sido asociados a la sucursal.

### 5.4 Escaneo de un producto

1. La cámara detecta un código de barras.
2. El frontend envía el EAN y la sucursal a Comparator Back.
3. Comparator Back consulta Products API y después busca la asociación local.
4. El backend devuelve uno de estos estados:

| Estado | Significado | Continuación del frontend |
| --- | --- | --- |
| `AVAILABLE` | Existe en el catálogo y en la sucursal. | Muestra producto y precio; permite agregarlo al carrito o actualizar el precio. |
| `NOT_REGISTERED_IN_BRANCH` | Existe en el catálogo, pero no en esa sucursal. | Solicita solamente el precio inicial y crea la asociación local. |
| `NOT_REGISTERED_IN_CATALOG` | El EAN no existe en el catálogo. | Abre el formulario completo de registro. |

Esta decisión evita pedir datos descriptivos cuando el producto ya existe globalmente.

### 5.5 Registro de un producto inexistente

1. El frontend explica que el escaneo fue correcto, pero que el producto todavía no está registrado.
2. Solicita a Comparator Back las categorías y unidades disponibles en el catálogo.
3. El usuario completa nombre, marca, categoría, presentación, imagen y precio inicial.
4. El frontend valida el checksum EAN-13, los campos obligatorios, el precio y la relación entre cantidad y unidad.
5. Mientras se completa el formulario, guarda un borrador en IndexedDB con una clave formada por sucursal y EAN.
6. El borrador incluye la imagen y un `registrationId` UUID. Se actualiza después de los cambios y también cuando la página se oculta.
7. Al confirmar, el frontend envía un `multipart/form-data` autenticado a Comparator Back.
8. Comparator Back valida la sucursal y busca nuevamente el EAN en Products API.
9. Si el producto no existe, Comparator Back solicita su creación a Products API y transmite el `registrationId` para correlacionar los registros.
10. Products API resuelve o crea la marca, valida las referencias y procesa la imagen.
11. Comparator Back comprueba si ya existe la asociación EAN-sucursal.
12. Si falta, crea la asociación junto con el precio inicial.
13. Si todo termina correctamente, el frontend elimina el borrador.
14. Si alguna parte falla, el borrador y el mismo `registrationId` se conservan para reintentar.

La respuesta distingue tres resultados:

| Estado | Significado |
| --- | --- |
| `CREATED` | Se creó el producto en el catálogo y se completó el alta en la sucursal. |
| `RESUMED` | El producto ya estaba en el catálogo y se completó la parte pendiente en Comparator. |
| `ALREADY_COMPLETED` | La asociación y el precio ya habían sido creados; se devuelve el resultado existente. |

### 5.6 Actualización e historial de precios

1. El usuario abre el detalle desde una búsqueda o después de escanear.
2. Comparator Back combina los datos del catálogo con la asociación de la sucursal.
3. Al confirmar un precio nuevo, el backend identifica la asociación mediante sucursal y EAN.
4. Se agrega una nueva entrada a `price_history`.
5. La entrada anterior no se sobrescribe, por lo que el historial permanece disponible.
6. El frontend actualiza el precio mostrado con la respuesta recibida.

### 5.7 Administración del carrito

1. Todas las operaciones del carrito requieren una sesión válida.
2. Al agregar un producto, Comparator Back comprueba que pertenezca a la misma sucursal del carrito.
3. El usuario puede modificar la cantidad, quitar un ítem o vaciar el carrito.
4. Comparator Back mantiene las referencias y cantidades en su base.
5. Para responder al frontend, completa los datos de producto consultando Products API.

## 6. Decisiones importantes

### 6.1 Separación entre catálogo y comparación

La separación de esquemas y servicios es intencional. Products API es reutilizable como catálogo general, mientras Comparator agrega el contexto de sucursal, precio y carrito.

La comunicación debe seguir siendo HTTP. Agregar consultas directas desde Comparator al esquema `catalog` produciría acoplamiento entre bases, permisos y modelos de Prisma.

### 6.2 Proxy de Vite solamente para desarrollo

Comparator Front usa `/comparator` como ruta relativa. En desarrollo, Vite la redirige al backend mediante `COMPARATOR_PROXY_TARGET`.

Este proxy no forma parte de la compilación de producción. La forma de publicar ambos servicios debe resolverse en la infraestructura o mediante `VITE_API_BASE_URL`, sin introducir direcciones fijas en el código.

El servidor de desarrollo escucha en `localhost` por defecto. La exposición a la red y los hostnames de túneles deben habilitarse explícitamente para cada prueba.

### 6.3 Borradores locales recuperables

El formulario de registro puede contener texto y una fotografía, por lo que se eligió IndexedDB en lugar de `localStorage`.

Los borradores:

- Se identifican por sucursal y EAN.
- Conservan el `registrationId` original.
- Caducan después de siete días.
- Se eliminan al completar o cancelar voluntariamente el registro.
- Permanecen si la solicitud falla o el navegador se cierra.
- Son propios del navegador y dispositivo; no se sincronizan con la cuenta.

### 6.4 Registro reintentable y sin duplicados

El `registrationId` permite relacionar el borrador del frontend y sus reintentos con los logs de ambos backends. No existe una tabla central de solicitudes idempotentes.

La prevención efectiva de duplicados se basa en:

- Buscar nuevamente el EAN antes de crear el producto.
- La unicidad del EAN en el catálogo.
- La unicidad de la combinación EAN-sucursal en Comparator.
- Recuperar el registro ganador cuando dos solicitudes compiten.
- Devolver `RESUMED` o `ALREADY_COMPLETED` en lugar de repetir el alta.

Por este motivo, las restricciones únicas de ambas bases son parte del comportamiento funcional y no deben eliminarse.

### 6.5 Creación diferida de marcas

Escribir una marca nueva en el autocompletado no la crea inmediatamente. El frontend la conserva como una selección pendiente y Products API la resuelve o crea solamente cuando el usuario confirma el producto.

Esto evita dejar marcas huérfanas cuando el usuario abandona o cancela el formulario.

### 6.6 Validación del EAN

El frontend valida que el código sea un EAN-13 correcto, incluyendo su dígito verificador, antes de enviar el registro. Los DTO de los backends vuelven a validar el formato recibido.

La validación del frontend mejora la experiencia, pero no reemplaza la validación del servidor.

### 6.7 Tratamiento de imágenes

Products API es el único componente que acepta y almacena imágenes definitivas.

Antes de subir una imagen:

- Acepta JPG, PNG o WEBP.
- Comprueba que el contenido coincida con el MIME declarado.
- Rechaza archivos mayores a 2 MB o imágenes inválidas.
- Limita la cantidad de píxeles procesados.
- Corrige la orientación.
- Reduce las dimensiones a un máximo de 1600 por 1600 sin agrandar imágenes pequeñas.
- Recodifica el resultado como JPEG, eliminando metadata del archivo original.
- Reduce progresivamente la calidad hasta respetar el límite de tamaño.

El archivo queda en Supabase Storage y el catálogo conserva solamente su ruta.

### 6.8 Precios como historial

Actualizar un precio crea una entrada nueva en `price_history`; no sobrescribe la entrada anterior. Esto permite reconstruir la evolución del precio y mantiene el historial como información append-only dentro del flujo normal.

### 6.9 Carrito único y temporal

Cada usuario tiene como máximo un carrito activo. Elegir otra sucursal reemplaza el carrito anterior y evita mezclar productos de sucursales diferentes.

El carrito vence después de 24 horas. El backend elimina el carrito vencido cuando el usuario intenta recuperarlo o crear uno nuevo.

### 6.10 Correlación y observabilidad del registro

Comparator Back y Products API escriben logs estructurados durante el registro. El contexto incluye, según corresponda:

- `registrationId`.
- EAN.
- Sucursal.
- Etapa alcanzada.
- Resultado o error.

El `registrationId` no debe reemplazarse durante un reintento recuperado desde el borrador, porque permite seguir el mismo flujo a través de ambos servicios.

## 7. Supabase

Esta sección describe el estado comprobado del proyecto Supabase compartido por los tres componentes. La información fue verificada mediante consultas de solo lectura el 1 de septiembre de 2026.

### 7.1 Proyecto

Comparator Front, Comparator Back y Products API apuntan al mismo proyecto:

| Dato | Valor |
| --- | --- |
| Referencia del proyecto | `ewkbvykienhignzwkmdx` |
| URL pública | `https://ewkbvykienhignzwkmdx.supabase.co` |
| Base PostgreSQL | `postgres` |

La URL y la referencia identifican al proyecto, pero no son credenciales secretas. Las contraseñas, claves privadas y cadenas de conexión no deben incorporarse a este documento.

Supabase cumple tres funciones dentro del sistema:

- Proporciona autenticación y sesiones.
- Aloja la base PostgreSQL compartida.
- Almacena las imágenes definitivas de productos.

### 7.2 Esquemas

| Esquema | Responsable | Contenido |
| --- | --- | --- |
| `auth` | Supabase | Usuarios, identidades, sesiones y estructuras internas de autenticación. |
| `catalog` | Products API | Productos, marcas, categorías, tipos y unidades. |
| `comparator` | Comparator Back | Supermercados, sucursales, usuarios locales, asociaciones, precios y carritos. |
| `storage` | Supabase Storage | Buckets, objetos y estructuras internas de almacenamiento. |

Los esquemas `auth` y `storage` son administrados por la plataforma. No deben modificarse directamente desde Prisma ni mediante SQL de aplicación.

Cada backend limita su esquema Prisma al dominio que posee:

- Products API declara únicamente `catalog`.
- Comparator Back declara únicamente `comparator`.

Aunque ambos dominios están alojados en la misma base física, su integración debe seguir realizándose por HTTP. Compartir la instancia no autoriza consultas cruzadas entre los esquemas de aplicación.

### 7.3 Bucket de imágenes

| Propiedad | Estado actual |
| --- | --- |
| Nombre e identificador | `product-images` |
| Acceso público de lectura | Sí |
| Límite configurado en el bucket | No definido |
| MIME permitidos configurados en el bucket | No definidos |
| Servicio autorizado para escribir y borrar | Products API |

Products API utiliza la clave `service_role` para administrar los archivos. Comparator Front y Comparator Back no deben recibir esa clave.

Las imágenes nuevas se guardan normalmente con una ruta de la forma:

```text
products/<ean>.jpg
```

Que el bucket no tenga límites propios configurados no significa que acepte cualquier archivo desde la aplicación. Products API aplica antes de subirlo las restricciones descritas en la sección 6.7: formatos permitidos, límite de 2 MB, validación del contenido, reducción de dimensiones y recodificación como JPEG.

El bucket es público para que las imágenes puedan mostrarse mediante su URL pública. Las altas, reemplazos y eliminaciones deben continuar pasando por Products API.

### 7.4 Políticas y RLS

Row Level Security está habilitado en todas las tablas de aplicación inspeccionadas.

En `catalog`:

- `brands`.
- `categories`.
- `item_types`.
- `items`.
- `units_of_measure`.

En `comparator`:

- `branches`.
- `cart_items`.
- `carts`.
- `price_history`.
- `product_branches`.
- `supermarkets`.
- `users`.

Al momento de la verificación no existen políticas explícitas en `pg_policies` para `catalog`, `comparator` ni `storage`. En consecuencia, no se debe asumir que un cliente `anon` o `authenticated` puede consultar directamente esas tablas.

El acceso utilizado actualmente es:

- Comparator Front usa Supabase solamente para Auth y no consulta las tablas de aplicación de forma directa.
- Ambos backends acceden a PostgreSQL mediante sus conexiones de servidor.
- Products API usa `service_role` para operar sobre Supabase Storage.
- El bucket público permite mostrar las imágenes, pero las escrituras no se realizan desde el navegador.

Si en el futuro se agregan políticas, deben documentarse y versionarse junto al servicio propietario del esquema. Una política de `catalog` corresponde a Products API y una política de `comparator` corresponde a Comparator Back.

### 7.5 Migraciones

El estado actual es el siguiente:

- Comparator Back configura `prisma/migrations` como ruta, pero esa carpeta no existe en el repositorio.
- Products API configura `prisma/migrations` como ruta, pero esa carpeta tampoco existe en el repositorio.
- Ambos archivos `schema.prisma` representan bases previamente introspectadas.
- No existe el esquema `supabase_migrations` ni una tabla de migraciones de la aplicación.
- Existen tablas internas de migración para `auth`, `realtime` y `storage`; pertenecen a Supabase y no representan cambios de los dominios `catalog` o `comparator`.

Por lo tanto, el historial de creación y modificación de los esquemas de aplicación no puede reconstruirse actualmente desde los repositorios.

Para cambios futuros:

- Las migraciones de `catalog` deben vivir en Products API.
- Las migraciones de `comparator` deben vivir en Comparator Back.
- No se debe usar `prisma db push` contra el proyecto compartido como sustituto de una migración revisable.
- Una migración debe preservar las restricciones, índices, claves foráneas, checks y RLS existentes.
- Las modificaciones de `auth` o `storage` deben realizarse mediante mecanismos compatibles con Supabase y no desde los modelos Prisma de la aplicación.

### 7.6 Administración de credenciales

Los repositorios y archivos de configuración no identifican a una persona concreta como administradora del proyecto Supabase. Ese responsable humano debe asignarse explícitamente antes del traspaso. No debe inferirse que el propietario de los repositorios de GitHub también administra Supabase.

| Credencial o acceso | Quién lo utiliza | Sensibilidad |
| --- | --- | --- |
| Acceso al Dashboard de Supabase | Responsable designado del proyecto | Administración total del proyecto. |
| Contraseñas y conexiones PostgreSQL | Comparator Back y Products API | Secretas; únicamente en entornos de servidor o desarrollo autorizado. |
| Clave publicable | Frontend y validación de Auth en Comparator Back | Pública, pero debe pertenecer al proyecto correcto. |
| Clave `service_role` | Products API | Altamente sensible; permite omitir RLS y nunca debe llegar al navegador. |
| Administración del bucket | Products API mediante `service_role` | Privilegiada. |

La responsabilidad recomendada queda dividida de esta forma:

- El **administrador designado de Supabase** controla miembros del proyecto, claves, rotaciones, conexiones, backups y cambios globales.
- El **responsable de Products API** recibe únicamente los secretos necesarios para el catálogo y Storage.
- El **responsable de Comparator Back** recibe únicamente las conexiones y valores necesarios para Comparator y la validación de Auth.
- El **responsable del frontend** utiliza solamente la URL y la clave publicable.

Dato pendiente para completar manualmente:

```text
Administrador actual de Supabase: ______________________________
Medio de contacto: _____________________________________________
Administrador suplente: ________________________________________
```

Las credenciales reales deben transferirse mediante un gestor de secretos o un canal seguro. No deben copiarse al README, a este documento, a un chat ni al historial de Git.

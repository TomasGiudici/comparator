# Comparator Back

API de comparación de precios. Administra supermercados, sucursales, productos disponibles por sucursal, precios, historial de precios y carritos. Obtiene la información descriptiva de los productos a través de la API de catálogo.

## Responsabilidades

- Mantener los datos del esquema PostgreSQL `comparator`.
- Asociar productos del catálogo con sucursales.
- Registrar y actualizar precios conservando su historial.
- Administrar el carrito activo de cada usuario autenticado.
- Coordinar el alta de productos con la API de catálogo.
- Validar tokens de usuario mediante Supabase Auth.

Este servicio no debe consultar directamente las tablas del esquema `catalog`. Toda interacción con esos datos se realiza por HTTP mediante la API de catálogo.

## Tecnologías principales

- NestJS 11 y TypeScript.
- Prisma 7.
- PostgreSQL.
- Supabase Auth.
- Axios para la integración con la API de catálogo.

## Requisitos

- Node.js 20 o superior y npm.
- Acceso a la base PostgreSQL/Supabase que contiene el esquema `comparator`.
- La API de catálogo en ejecución y una clave válida para consumirla.
- Un proyecto de Supabase con autenticación configurada.

## Configuración inicial

1. Instalar las dependencias:

```powershell
npm ci
```

2. Crear el archivo de entorno local:

```powershell
Copy-Item .env.template .env
```

3. Completar `.env` con los valores del entorno.

4. Generar el cliente de Prisma:

```powershell
npx prisma generate
```

### Variables de entorno

| Variable | Requerida | Uso |
| --- | --- | --- |
| `NODE_ENV` | No | Entorno de ejecución. La plantilla usa `development`. |
| `PORT` | No | Puerto HTTP. El valor predeterminado es `3001`. |
| `DATABASE_URL` | Sí | Conexión utilizada por la aplicación en ejecución. |
| `DIRECT_URL` | Sí | Conexión directa utilizada por las herramientas de Prisma. |
| `CATALOG_API_BASE_URL` | Sí | URL base de la API de catálogo, incluyendo el prefijo `/catalog`. |
| `CATALOG_API_TIMEOUT_MS` | No | Tiempo máximo de espera de la API de catálogo. El valor predeterminado es `5000`. |
| `CATALOG_API_KEY` | Sí | Clave privada enviada por el backend a la API de catálogo. |
| `SUPABASE_URL` | Sí | URL del proyecto utilizada para validar sesiones. |
| `SUPABASE_PUBLISHABLE_KEY` | Sí | Clave publicable utilizada por el cliente de autenticación del backend. |
| `CORS_ORIGINS` | Sí para el navegador | Lista de orígenes permitidos, separados por comas. |

No se deben versionar valores reales de `.env`, `CATALOG_API_KEY` ni otras credenciales.

## Ejecución local

El orden recomendado para levantar el sistema completo es:

1. API de catálogo, normalmente en el puerto `3000`.
2. Comparator Back, normalmente en el puerto `3001`.
3. Comparator Front, normalmente en el puerto `5173`.

Iniciar este servicio en modo desarrollo con:

```powershell
npm run start:dev
```

Todas las rutas tienen el prefijo `/comparator`. La ruta `GET /comparator` puede utilizarse como comprobación básica de disponibilidad.

## Autenticación

Los carritos y las operaciones protegidas del registro de productos requieren el encabezado:

```http
Authorization: Bearer <access-token-de-supabase>
```

El guard de autenticación valida el token contra Supabase y proporciona el identificador del usuario a la aplicación. Otros endpoints administrativos o de consulta conservan actualmente el nivel de protección definido en sus controladores; agregar autorización global implicaría un cambio de contrato y debe planificarse por separado.

## Recursos principales

| Prefijo | Responsabilidad |
| --- | --- |
| `/comparator/supermarkets` | Supermercados. |
| `/comparator/branches` | Sucursales. |
| `/comparator/products` | Productos por sucursal, búsqueda, escaneo, registro y precios. |
| `/comparator/price-history` | Historial de precios. |
| `/comparator/carts` | Carrito activo del usuario autenticado. |

No hay documentación Swagger/OpenAPI generada actualmente. Los DTO y controladores dentro de `src/` son la referencia vigente del contrato HTTP.

## Integración con la API de catálogo

Comparator Back utiliza `CATALOG_API_BASE_URL` y `CATALOG_API_KEY` para:

- Buscar productos y marcas.
- Obtener opciones necesarias para registrar productos.
- Crear marcas cuando el flujo de registro lo requiere.
- Registrar el producto y subir su imagen.

Los errores de disponibilidad, timeout o validación del catálogo se traducen en respuestas controladas por la capa de integración.

## Base de datos y Prisma

El esquema Prisma se encuentra en `prisma/schema.prisma` y representa únicamente el esquema PostgreSQL `comparator`. El cliente generado no se versiona.

La base fue introspectada y contiene restricciones y políticas de seguridad que deben preservarse. No se deben ejecutar `prisma db push`, reinicios de migraciones ni operaciones destructivas sin revisar previamente su efecto sobre el entorno compartido.

## Comandos disponibles

| Comando | Descripción |
| --- | --- |
| `npm run start:dev` | Inicia NestJS con recarga automática. |
| `npm run build` | Compila el proyecto en `dist/`. |
| `npm run start:prod` | Ejecuta la compilación de producción. |
| `npm run lint` | Ejecuta ESLint y aplica correcciones permitidas. |
| `npm run test` | Ejecuta las pruebas unitarias. |
| `npm run test:e2e` | Ejecuta las pruebas end-to-end configuradas. |
| `npm run test:cov` | Genera el informe de cobertura. |

## Producción

Compilar y ejecutar con:

```powershell
npm run build
npm run start:prod
```

Antes de publicar, configurar los orígenes reales del frontend en `CORS_ORIGINS`, usar conexiones de base de datos adecuadas para producción y comprobar que la API de catálogo sea accesible desde este servicio.

## Estructura del código

Cada recurso sigue el flujo:

```text
Controller
  -> Service
    -> Repository interface
      -> Prisma repository
        -> PrismaService
```

Las integraciones HTTP permanecen en `src/catalog-api/`, la autenticación en `src/auth/` y el acceso común a Prisma en `src/prisma/`.

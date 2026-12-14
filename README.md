## Migración desde la terminal

Con `DATABASE_URL` configurada en `backend/.env`, ejecuta:

```powershell
npm run db:migrate
npm run db:migrate:status
```

`db:migrate` aplica los archivos numerados de `database/` (excepto `03-administrador.sql`) en una sola transacción y registra su checksum en `migraciones_node`. Puedes repetir el comando: solo ejecuta archivos pendientes. Si un SQL falla, revierte los cambios de esa ejecución. El bloqueo de transacción es compatible con el pooler del puerto 6543.

Esta opción sustituye la ejecución manual de los SQL de instalación. No combina automáticamente una instalación SQL manual previa con el historial nuevo: si ya creaste las tablas manualmente, conserva esa instalación y no vuelvas a ejecutar los scripts iniciales. Las migraciones nuevas pueden retirar tablas de forma explícita; respalda antes de aplicarlas.

La migración `11-reducir-alcance-pacientes-radiografias.sql` elimina 24 tablas de módulos fuera del alcance y sus permisos. Conserva pacientes, odontólogos, asignaciones, solicitudes, radiografías, accesos temporales, auditoría y notificaciones, además de la infraestructura de cuentas y configuración. También retira la dependencia de departamentos del perfil del odontólogo. No utiliza `CASCADE` para borrar tablas.

La versión publicada debe actualizarse con el código de esta reducción: las versiones anteriores del panel y de la API todavía consultan las tablas retiradas. Para aplicar esta reducción a una instalación ya migrada, `node backend/scripts/apply-scope-reduction.js` verifica dentro de la transacción que los registros de usuarios y del flujo radiográfico no cambien antes de confirmar.

Antes de actualizar una base existente puedes ejecutar `node backend/scripts/backup-db.js`. Necesita `pg_dump` y `pg_restore` instalados (o `PG_DUMP_PATH` configurado), crea un respaldo del esquema de la aplicación en `.local-backups/` y comprueba el archivo. Esa carpeta está excluida de Git.

El administrador sigue creándose con `database/03-administrador.sql`: reemplaza tu correo y contraseña antes de ejecutarlo en Supabase. Ese archivo se excluye de las migraciones automáticas. Para futuros cambios agrega archivos `04-descripcion.sql`, `05-descripcion.sql`, etc.; no edites los ya aplicados. Los nuevos archivos no deben contener `BEGIN`/`COMMIT`: el ejecutor administra la transacción.
# Clínica Dental · Angular + Node.js

## Despliegue público

- Frontend: https://proyecto-diplomado-angular-frontend.vercel.app
- Salud de la API: https://proyecto-diplomado-angular-frontend.vercel.app/api/v1/salud

La API y el frontend comparten el mismo dominio. Las variables de producción se configuran en Vercel; `backend/.env` se mantiene fuera del repositorio.

Aplicación independiente del proyecto PHP. La interfaz usa Angular 21 y Angular Material; la API usa Node.js, Express y PostgreSQL. No requiere Laravel, Artisan, Composer ni una copia de su base de datos.

## Instalación manual en un proyecto NUEVO de Supabase

1. Crea un proyecto nuevo en Supabase.
2. Abre **SQL Editor**. Ejecuta, en este orden, los archivos:
   - `database/01-esquema.sql`: crea las tablas, índices y relaciones de la aplicación. Debe ejecutarse en una base vacía; no borra ni reemplaza tablas existentes.
   - `database/02-datos-iniciales.sql`: carga los datos iniciales de la instalación histórica. No copia pacientes ni datos de Laravel.
   - `database/04-*.sql` hasta `database/15-*.sql`, en orden numérico: incorporan radiografías, almacenamiento, permisos, fichas odontológicas, apellidos separados, acceso del paciente y citas. Los SQL antiguos se conservan para respetar su historial y checksum; la migración 15 recupera las citas después de la reducción histórica del alcance.
   - `database/03-administrador.sql`: cambia `TU_CORREO` y `TU_CONTRASENA` antes de ejecutarlo. Crea tu administrador con contraseña cifrada. El archivo rechaza los valores de ejemplo.
3. Abre una terminal en esta carpeta:

   ```powershell
   npm install
   npm run setup:env
   ```

4. Edita `backend/.env` y completa `DATABASE_URL` con la URI que entrega **Connect** en el nuevo proyecto. Reemplaza la contraseña y codifica sus caracteres especiales para una URL. La URL y las claves solo pertenecen al backend.
5. Ejecuta `npm run check:db` para verificar la conexión y las tablas.
6. Ejecuta `npm run dev`. Abre **http://127.0.0.1:4200** para ver la portada y **http://127.0.0.1:4200/login** para iniciar sesión y acceder al panel.

No ejecutes `php artisan migrate` ni `php artisan db:seed` para esta versión. Los datos no se comparten con Laravel.

## Acceso y roles

En desarrollo, `LOCAL_ACCESS=true` habilita el acceso automático **solo desde localhost**, usando un administrador existente. `ENFORCE_ROLES=false` mantiene los permisos desactivados temporalmente, como en el prototipo anterior.

Para probar usuarios y roles:

```dotenv
LOCAL_ACCESS=false
ENFORCE_ROLES=true
```

Reinicia la API y entra con el correo y la contraseña creados en el paso 03. Las migraciones retiran los roles de contabilidad y laboratorio. La pantalla **Roles y permisos** permite al administrador crear roles y asignar permisos; en **Usuarios**, el botón de escudo asigna roles a cada cuenta. En producción los permisos se aplican siempre. CERPAX entrega los archivos mediante un enlace temporal, sin necesitar una cuenta interna.

El rol **Paciente** permite iniciar sesión y acceder a **Mi espacio**, **Mis citas**, **Mis radiografías** y **Mi perfil**. El registro de un paciente lo vincula automáticamente a ese rol. El administrador puede establecer una contraseña de al menos 12 caracteres desde **Pacientes → Editar registro → Contraseña**; dejarla vacía conserva la actual. No se crean contraseñas compartidas ni se cambian las existentes durante las migraciones. El paciente puede cambiar su propia contraseña y datos personales, pero no puede darse de baja, asignarse roles, modificar fichas clínicas ni consultar registros de otros pacientes. El administrador sigue asignando los roles; el perfil solo muestra los que ya tiene el usuario.

El selector del encabezado cambia entre las empresas vinculadas al usuario. La API comprueba la pertenencia a la empresa y los permisos, además de las restricciones de pacientes y médicos sobre sus registros.

## Módulos

- Resumen e indicadores; consultas paginadas, búsqueda, exportación CSV y Excel.
- Registro, consulta, modificación y baja de pacientes; perfiles de odontólogos y asignación de pacientes responsables.
- Citas conforme a la clase `Cita` del modelo conceptual: paciente, odontólogo, fecha, hora de inicio y fin, número de turno y motivo de consulta. El paciente reserva, consulta, reprograma y cancela únicamente sus citas. El odontólogo gestiona su propia agenda y el administrador puede gestionar las citas de la clínica. Las citas requieren una asignación activa entre paciente y odontólogo. Se comprueban fechas, horas y solapamientos tanto del profesional como del paciente; un bloqueo transaccional impide reservas concurrentes superpuestas. Cancelar conserva la cita y libera el horario. La fecha y hora de validación corresponden a `America/La_Paz`.
- Nombre, apellido paterno y apellido materno en campos separados. Las listas, búsquedas, fichas y solicitudes muestran el nombre completo. La migración 13 conserva los nombres anteriores y deja los apellidos vacíos para completarlos manualmente, sin inferirlos de los datos históricos.
- Ficha odontológica sin odontograma en el registro de pacientes para el odontólogo: antecedentes personales y familiares, motivo de consulta, exploración bucal y pedido de radiografía. Cada atención se conserva con fecha y autor en `fichas_odontologicas`; una nueva ficha no sobrescribe las anteriores. El pedido crea una solicitud CERPAX vinculada mediante `solicitudes_radiografias.ficha_id`.
- Solicitudes radiográficas, enlaces temporales y códigos QR para CERPAX, recepción y consulta de archivos, auditoría y notificaciones.
- Configuración de la clínica, usuarios, roles, permisos, perfil y contraseñas.
- Adjuntos PDF, PNG, JPEG y WebP, con límite de 50 MB. Los archivos clínicos se descargan mediante la API autenticada. Solo las imágenes publicadas expresamente se sirven sin sesión.

En los documentos, **Imprimir / guardar PDF** utiliza la impresión del navegador. Horarios semanales configurables, recetas, departamentos, laboratorio, contabilidad, campañas y edición de contenido público quedan fuera del alcance actual. Las citas guardan su hora de inicio y fin, como en el diagrama de clases. Los antecedentes forman parte de la ficha odontológica del paciente.

Las migraciones 14 y 15 habilitan el acceso personal del paciente y recuperan `citas_pacientes` sin restaurar los módulos retirados. Las radiografías propias se autorizan por paciente y empresa; los avisos de nuevas entregas llegan al paciente y al odontólogo. Los permisos del rol Paciente se limitan a su perfil, sus citas y sus estudios, incluso si se le intentan conceder permisos directos de administración.

La migración 12 incorpora las fichas sin modificar los registros existentes. El odontólogo puede crear fichas para sus pacientes asignados; el administrador puede consultar el historial. Recepción y los accesos externos CERPAX no tienen acceso a las fichas clínicas. La nueva atención también se puede registrar desde el botón **Ficha odontológica** de la lista de pacientes.

La portada con imagen de `/sitio/home` se conserva como presentación estática de la clínica, con acceso al login. No consulta tablas de páginas públicas ni incorpora reservas o formularios de contacto.

## Recuperación de contraseña por correo

1. Configura SMTP en **Servidor de correo**.
2. Configura `APP_URL` con la URL real de la interfaz, para los enlaces de recuperación de contraseña.
3. Activa `MESSAGING_ENABLED=true` en `backend/.env`.
El correo de recuperación es transaccional y no utiliza campañas ni un worker. Las notificaciones de entrega de radiografías se conservan dentro del sistema. No se envían correos durante las pruebas automatizadas.

## Producción con Node.js

```powershell
npm install
npm run build
npm start
```

Node sirve la API y el Angular compilado desde el mismo servidor. Configura:

```dotenv
NODE_ENV=production
HOST=0.0.0.0
PORT=3001
LOCAL_ACCESS=false
ENFORCE_ROLES=true
APP_URL=https://tu-dominio.example
```

Usa una clave `JWT_SECRET` privada de al menos 32 caracteres, HTTPS mediante tu alojamiento y almacenamiento persistente para `backend/uploads`. La verificación del certificado PostgreSQL está activada por defecto: configura `DB_CA_FILE` si tu conexión necesita una CA específica. Las tablas tienen RLS activado y no exponen acceso directo al navegador; Node se conecta mediante el usuario de servidor propietario de las tablas. Las radiografías nuevas se almacenan en el bucket privado configurado de Supabase Storage.

## Pruebas y organización

```powershell
npm test
npm run build
```

Las pruebas de integración ejecutan los SQL de instalación en PostgreSQL en memoria (PGlite), con cuentas ficticias y proveedores simulados. No necesitan Supabase ni modifican bases externas. `npm run test:e2e` valida la interfaz sobre otra base en memoria; necesita Microsoft Edge instalado o Chromium de Playwright.

```text
frontend/       Angular, pantallas y componentes Material
backend/src/    API, autenticación, pacientes y entrega de radiografías
backend/test/   Pruebas aisladas de API, reglas y base de datos
database/       Instalación SQL manual e independiente
docs/           Matriz de conversión y comprobaciones
```

La actualización de esta versión se hace con código y despliegue de Node; el instalador y actualizador específicos de PHP no se ejecutan aquí.

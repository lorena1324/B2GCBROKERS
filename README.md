# B²GC Brokers — Entorno de pruebas funcional

Prototipo front-end de B²GC Brokers preparado para pruebas manuales con datos completamente ficticios.

**Modelo de negocio:** B²GC Brokers es el intermediario. Los **bancos, fintech y cooperativas** (vendedores) publican su cartera; **B²GC Brokers** verifica a las empresas, gestiona la subasta y acompaña el cierre; las **casas de cobranza** (compradores) compran la cartera para gestionar su cobro.

## Modo real (Supabase)

La plataforma tiene dos modos:

- **Real:** cualquier correo que no sea de demo entra con una cuenta real en Supabase. Los datos se comparten entre la entidad vendedora, la casa de cobranza y B²GC Brokers desde cualquier computador.
- **Demo:** las cuentas `*@demo.b2gc.co` y `admin@b2gc.co` usan datos ficticios guardados solo en el navegador.

### Puesta en marcha (una sola vez)

1. En Supabase → **SQL Editor** → **New query**, pega todo `supabase/schema.sql` y pulsa **Run**.
2. **Authentication → Users → Add user → Create new user**: tu correo de administradora, una contraseña y **Auto Confirm User**.
3. En el SQL Editor ejecuta (con tu correo):
   `insert into public.admins (user_id) select id from auth.users where email = 'TU_CORREO' on conflict do nothing;`
4. **Authentication → URL Configuration**: Site URL y Redirect URL = la dirección donde publicas la web (por ejemplo GitHub Pages).

### Flujo de una operación real

1. La entidad vendedora (banco, fintech o cooperativa) y la casa de cobranza se registran, confirman su correo y suben RUT, Cámara de Comercio y cédula.
2. B²GC Brokers entra con su cuenta de administradora y aprueba a las dos empresas.
3. La entidad vendedora publica la cartera (con tarifa mínima, fechas y data room).
4. La casa de cobranza oferta durante la ventana de la subasta.
5. La entidad vendedora adjudica la oferta y se abre el cierre: firmas, pago (con comprobante), confirmación, entrega y paz y salvo.

Todas las reglas (quién puede hacer qué, orden de los pasos, valor exacto del pago, tarifa oculta para compradores, postores anónimos) se validan en el servidor.

## Usuarios del equipo (modo real, desde cero)

Para probar una operación completa con datos reales, sin el demo:

| Empresa | Rol | Correo |
|---|---|---|
| Bancolombia (prueba) | Entidad vendedora (banco) | `bancolombia@usuario.com` |
| Tolumar (prueba) | Casa de cobranza (compradora) | `lorena.medina@tolumar.com` |
| B²GC Brokers | Administración | `admin@usuario.com` |

1. Ejecuta de nuevo todo `supabase/schema.sql` en el SQL Editor (trae el orden nuevo de firmas y las reglas de la puja).
2. En **Authentication → Users → Add user**, crea los dos correos con la contraseña que defina el equipo y marca **Auto Confirm User**.
3. Ejecuta `supabase/usuarios_equipo.sql`. Las dos empresas quedan aprobadas.
4. Ejecuta `supabase/cierre_automatico.sql`: programa una tarea que cada minuto cierra las subastas vencidas, adjudica la mejor oferta (o la deja desierta) y envía los avisos, aunque nadie tenga la plataforma abierta.
5. El banco envía la cartera a revisión, B²GC la publica (la subasta dura 1 hora), la casa de cobranza pide participar (NDA, LOI y póliza), el banco la aprueba, ella oferta y, al cerrar la subasta, el servidor adjudica solo la mejor oferta. Luego firma el comprador, firma el banco, pago con comprobante, confirmación, entrega y paz y salvo.

## Entorno de pruebas (demo)

Queda aparte: se abre con `?pruebas` al final de la dirección (o con el enlace “Entorno de pruebas” al pie de la página). Fuera de ese enlace no se ven los botones ni se aceptan las cuentas demo.

## Credenciales del entorno de pruebas

### Administrador
- Correo: `admin@b2gc.co`
- Contraseña: `Admin123!`

### Vendedor
- Correo: `vendedor@demo.b2gc.co`
- Contraseña: `Demo123!`

### Comprador
- Correo: `comprador@demo.b2gc.co`
- Contraseña: `Demo123!`

## Flujos disponibles

- Dashboard con KPIs y gráficas de prueba.
- Mis carteras, Oportunidades y Mercado con 5 lotes `LOTE-TEST-*`.
- Detalle de lote y simulador de oferta.
- Creación y persistencia de ofertas en `localStorage`.
- Mis ofertas segmentadas por lote, de la más alta a la más baja (el vendedor ve todo el detalle; el comprador ve a los demás postores en anónimo).
- Carteras en subasta: tiempo de cierre en vivo, estado (en vivo / próxima / cerrada) y progreso de la ventana.
- Mercado del comprador: favoritas (★) arriba, la más vendida y la que vence más rápido destacadas.
- Alerta al comprador cuando oferta por debajo de la última ofertada; el vendedor acepta o rechaza cada oferta y ve si supera su tarifa.
- Línea de proceso del comprador (fase 1 a 6) en el dashboard.
- Cierre de operaciones de punta a punta: el vendedor adjudica una oferta y la operación avanza por firma del vendedor, firma del comprador, pago, confirmación del pago, entrega de la cartera y paz y salvo. Cada paso tiene responsable y validaciones; al final se descarga el acta de cierre.
- En **Pruebas → Simular operación completa** se ejecuta automáticamente una operación entera (con casos de error) y luego se restauran los datos.
- Panel de administración con analítica de subastas, tiempos, conversión y asistente IA (reglas sobre datos demo).
- Negociaciones y adjudicaciones con escenarios demo.
- Documentos y Data Room con documentos ficticios consultables.
- Vista de documento de prueba y descarga del contenido demo.
- Carga real de archivos locales para prueba, con límite de 2 MB por archivo.
- Reemplazo y eliminación de archivos cargados.
- Reportes calculados a partir de los lotes demo.
- Centro de pruebas con validaciones automáticas y restauración del escenario.

## Cómo cerrar una operación (paso a paso)

1. Entra como **comprador**, abre una cartera en **Carteras en subasta** y presenta una oferta.
2. Cambia a **vendedor** (selector arriba a la derecha) → **Ofertas recibidas** → **Aceptar y adjudicar**.
3. En **Cierre de operaciones**, el vendedor firma el contrato.
4. Cambia a **comprador**: firma y registra el pago (referencia y valor exacto adjudicado).
5. Cambia a **vendedor**: confirma el pago y entrega la cartera.
6. Cambia a **comprador**: confirma la recepción. La operación queda **Cerrada** y el lote **Vendida**.

Si la contraparte es un comprador demo, el botón **Simular respuesta** completa su paso.

## Documentos de prueba

El módulo incluye documentos ficticios de tipo PDF/XLSX/DOCX como registros de prueba. No son archivos reales de clientes y no contienen información personal real.

## Registro de empresas

Al registrarse, la empresa ve una alerta que le indica que debe esperar la aprobación de B²GC Brokers. La solicitud aparece como **Pendiente** en **Administración** (`admin@b2gc.co`), donde se aprueba o se rechaza.

Si el servidor de Supabase no responde, la solicitud se guarda solo en ese navegador: el administrador debe entrar desde el mismo navegador para verla.

## Probar desde cero

Las cuentas demo de vendedor y comprador tienen dos botones en la barra superior y en **Pruebas**:

- **Eliminar todo:** borra las carteras, ofertas, operaciones, documentos y solicitudes de este navegador. La plataforma queda vacía para ambos roles.
- **Restablecer datos:** borra lo creado en las pruebas y devuelve los datos de ejemplo.

Después de eliminar todo: entra como **vendedor**, publica una cartera, cambia a **comprador** con el selector de arriba (o abre otra pestaña con la otra cuenta) y presenta una oferta. Los datos se comparten entre pestañas del mismo navegador. Estos botones no tocan las cuentas reales de Supabase.

## Cómo ejecutar

1. Abre `index.html` en Chrome, Edge o Firefox.
2. Entra con una de las cuentas demo.
3. Navega por los módulos del menú lateral.
4. En **Documentos** o **Data room**, usa **Subir documento** para seleccionar un archivo local.
5. Usa **Ver** y **Descargar** para probar el flujo documental.
6. En **Pruebas**, ejecuta las pruebas automáticas y usa **Restaurar datos** para volver al escenario inicial.

Para un comportamiento de almacenamiento más consistente en todos los navegadores, también puedes servir la carpeta con un servidor estático local, por ejemplo `python -m http.server 8080`, y entrar a `http://localhost:8080`.

## Alcance técnico

Es un entorno demo local: no hay backend, base de datos, autenticación segura, pagos ni conexión con información productiva. Los archivos cargados y las ofertas se almacenan localmente en el navegador para facilitar el testeo.

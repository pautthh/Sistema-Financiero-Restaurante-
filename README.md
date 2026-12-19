# Sistema Financiero · Solo Pinchos de Casa

Programa de escritorio para Windows que lleva las cuentas de un restaurante de parrilla. Los datos se guardan
cifrados en la computadora, protegidos con una contraseña, y se respaldan solos cada vez que se cierra el programa.

## Novedades de la 0.3

- **Acompañante al vender**: al tocar un pincho o un chorizo se escoge papa salada, arepa pequeña, arepa grande o sin
  acompañante. Se descuenta del inventario, suma su costo y sale en Reportes. Los acompañantes se editan en
  Configuración, y en cada producto se puede desactivar la pregunta.
- **Pinchos por unidades**: en Inventario, la sección *Pinchos listos* cuenta pinchos, no kilos. Las compras de carne
  siguen en kilos.
- **Conteo al abrir caja**: antes de abrir se cuentan los pinchos. Si hay más de lo que calcula el sistema, la diferencia
  se toma como pinchos preparados y se descuenta la carne y los palos según la receta. Cada venta descuenta un pincho.

## Qué trae la versión 0.2

- **Costeo de productos**: costo, ganancia y margen de cada producto, en el local y en Rappi, con foto de cada
  producto. Las recetas, los precios, las fotos y los porcentajes de Rappi se editan desde el programa.
- **Compras e insumos**: registro de compras por cantidad (por ejemplo, 5 paquetes de palos). El precio nuevo
  actualiza el costo de los productos y la cantidad entra al inventario.
- **Inventario**: existencia de cada insumo. Las ventas la descuentan según la receta, las ventas anuladas la
  devuelven, y hay conteo físico, mermas y aviso de stock mínimo.
- **Ventas y caja**: ventas del local (efectivo, tarjeta, Nequi, Daviplata, transferencia) y de Rappi, con fotos de
  los productos, y apertura y cierre de caja.
- **Gastos**: gastos fijos y variables por categoría y por mes.
- **Reportes**: productos que más dejan, local contra Rappi, formas de pago, ventas por día y por hora, gastos por
  categoría, y exportación a Excel (CSV).
- **Panel principal**: ventas, costos, gastos y ganancia del día y del mes, insumos por agotarse.
- **Configuración**: nombre, logo, recargo y comisión de Rappi, respaldo manual.

Facturación electrónica (DIAN), nómina y el asistente de IA llegan en próximas versiones.

## Cómo usarlo en Windows

No hace falta instalar Visual Studio ni herramientas de C++: la base de datos ya trae su versión para Windows.

1. Instala [Node.js](https://nodejs.org) (versión 22 o más reciente).
2. Pon la carpeta del proyecto **fuera de OneDrive**, por ejemplo en `C:\Proyectos\Sistema-Financiero-Restaurante-`.
   OneDrive bloquea archivos mientras sincroniza y la instalación falla con errores `EPERM`.
3. Abre PowerShell en esa carpeta y ejecuta:

   ```
   npm.cmd install
   npm.cmd run dev
   ```

   Se usa `npm.cmd` porque PowerShell bloquea `npm` por su política de scripts. Si prefieres escribir solo `npm`,
   ejecuta una vez `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
4. La primera vez que se abre, el programa descarga Electron (unos minutos).
5. Para instalarlo como programa de escritorio: `npm.cmd run dist`. Se crea el instalador
   `dist\Solo Pinchos de Casa Setup 0.3.0.exe`. Al abrirlo se instala con un acceso directo en el escritorio y en el
   menú Inicio, y desde ahí se abre como cualquier programa, sin usar la terminal.

La primera vez el programa pide crear una contraseña. Sin ella no se pueden abrir los datos ni los respaldos.

## Dónde quedan los datos

- Base de datos: `%APPDATA%\sistema-financiero-restaurante\datos.db` (cifrada). Es la misma con `npm run dev` y con
  el programa instalado.
- Respaldos automáticos: `Documentos\Respaldos Sistema Financiero` (se guardan los últimos 30).

Para pasar el sistema a otra computadora, instala el programa allí y copia un respaldo como `datos.db` en la carpeta
de datos. Se abre con la misma contraseña.

La base de datos **nunca** se sube a GitHub: el archivo `.gitignore` la excluye.

## Para desarrollar

- `npm test`: pruebas de los cálculos y de la base de datos.
- `npm run typecheck`: revisión de tipos.

Estructura:

- `src/main`: proceso principal de Electron, base de datos (`db/`) y cálculos de costeo (`domain/`).
- `src/preload`: puente seguro entre la ventana y el proceso principal.
- `src/renderer`: la interfaz (React), con el estilo C elegido.
- `src/shared`: tipos compartidos.

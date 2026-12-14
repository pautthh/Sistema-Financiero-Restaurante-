# Sistema Financiero del Restaurante

Programa de escritorio para Windows que lleva las cuentas de un restaurante de parrilla. Los datos se guardan
cifrados en la computadora, protegidos con una contraseña, y se respaldan solos cada vez que se cierra el programa.

## Qué trae esta versión (0.1)

- **Costeo de productos**: costo, ganancia y margen de cada producto, en el local y en Rappi. Las recetas, los
  precios y los porcentajes de Rappi se editan desde el programa.
- **Compras e insumos**: registro de compras por cantidad (por ejemplo, 5 paquetes de palos). El precio nuevo
  actualiza el costo de los productos.
- **Ventas y caja**: ventas del local (efectivo, tarjeta, Nequi, Daviplata, transferencia) y de Rappi, con apertura
  y cierre de caja.
- **Gastos**: gastos fijos y variables por categoría y por mes.
- **Panel principal**: ventas, costos, gastos y ganancia del día y del mes.
- **Configuración**: nombre del restaurante, recargo y comisión de Rappi, respaldo manual.

Inventario, facturación electrónica (DIAN), nómina, reportes y el asistente de IA llegan en próximas versiones.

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
5. Para crear el instalador: `npm.cmd run dist`. El instalador queda en la carpeta `dist`.

La primera vez el programa pide crear una contraseña. Sin ella no se pueden abrir los datos ni los respaldos.

## Dónde quedan los datos

- Base de datos: `%APPDATA%\sistema-financiero-restaurante\datos.db` (cifrada).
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

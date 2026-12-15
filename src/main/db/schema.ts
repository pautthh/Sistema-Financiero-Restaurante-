import Database from 'better-sqlite3-multiple-ciphers'

export type DB = Database.Database

const MIGRACIONES: string[] = [
  `
  CREATE TABLE config (
    clave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
  );

  CREATE TABLE insumos (
    id INTEGER PRIMARY KEY,
    nombre TEXT NOT NULL UNIQUE,
    unidad TEXT NOT NULL CHECK (unidad IN ('g', 'unidad')),
    presentacion TEXT NOT NULL,
    precio_compra INTEGER,
    cantidad_por_compra REAL,
    activo INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE productos (
    id INTEGER PRIMARY KEY,
    nombre TEXT NOT NULL UNIQUE,
    precio_local INTEGER,
    activo INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE recetas (
    producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE CASCADE,
    insumo_id INTEGER NOT NULL REFERENCES insumos(id),
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    PRIMARY KEY (producto_id, insumo_id)
  );

  CREATE TABLE compras (
    id INTEGER PRIMARY KEY,
    fecha TEXT NOT NULL,
    insumo_id INTEGER NOT NULL REFERENCES insumos(id),
    cantidad REAL NOT NULL CHECK (cantidad > 0),
    precio_por_presentacion INTEGER NOT NULL CHECK (precio_por_presentacion >= 0),
    total INTEGER NOT NULL,
    proveedor TEXT,
    nota TEXT
  );

  CREATE TABLE caja_turnos (
    id INTEGER PRIMARY KEY,
    abierta_en TEXT NOT NULL,
    efectivo_inicial INTEGER NOT NULL,
    cerrada_en TEXT,
    efectivo_contado INTEGER
  );

  CREATE TABLE ventas (
    id INTEGER PRIMARY KEY,
    fecha TEXT NOT NULL,
    turno_id INTEGER REFERENCES caja_turnos(id),
    canal TEXT NOT NULL CHECK (canal IN ('local', 'rappi')),
    forma_pago TEXT NOT NULL,
    total INTEGER NOT NULL,
    comision INTEGER NOT NULL DEFAULT 0,
    costo INTEGER NOT NULL,
    anulada INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE venta_items (
    venta_id INTEGER NOT NULL REFERENCES ventas(id) ON DELETE CASCADE,
    producto_id INTEGER NOT NULL REFERENCES productos(id),
    cantidad INTEGER NOT NULL CHECK (cantidad > 0),
    precio_unitario INTEGER NOT NULL,
    costo_unitario INTEGER NOT NULL
  );

  CREATE TABLE gastos (
    id INTEGER PRIMARY KEY,
    fecha TEXT NOT NULL,
    categoria TEXT NOT NULL,
    tipo TEXT NOT NULL CHECK (tipo IN ('fijo', 'variable')),
    descripcion TEXT,
    monto INTEGER NOT NULL CHECK (monto > 0)
  );
  `,
  // Versión 2: inventario y nombre del restaurante.
  `
  ALTER TABLE insumos ADD COLUMN stock_minimo REAL;

  -- Cada entrada o salida de un insumo, en su unidad de uso (gramos o unidades).
  -- La existencia de un insumo es la suma de sus movimientos.
  CREATE TABLE movimientos (
    id INTEGER PRIMARY KEY,
    fecha TEXT NOT NULL,
    insumo_id INTEGER NOT NULL REFERENCES insumos(id),
    tipo TEXT NOT NULL CHECK (tipo IN ('compra', 'venta', 'anulacion', 'conteo', 'merma')),
    cantidad REAL NOT NULL,
    nota TEXT,
    compra_id INTEGER REFERENCES compras(id),
    venta_id INTEGER REFERENCES ventas(id)
  );
  CREATE INDEX movimientos_insumo ON movimientos(insumo_id);

  UPDATE config SET valor = 'Solo Pinchos de Casa' WHERE clave = 'nombre_restaurante' AND valor = '';
  `,
  // Versión 3: foto de cada producto. 'predeterminada:<clave>' usa una de las fotos que trae el programa.
  `
  ALTER TABLE productos ADD COLUMN imagen TEXT;
  UPDATE productos SET imagen = 'predeterminada:res' WHERE nombre = 'Pincho de res';
  UPDATE productos SET imagen = 'predeterminada:pechuga' WHERE nombre = 'Pincho de pechuga';
  UPDATE productos SET imagen = 'predeterminada:chunchulla' WHERE nombre = 'Pincho de chunchulla';
  UPDATE productos SET imagen = 'predeterminada:mixto' WHERE nombre IN ('Mixto de res y pechuga', 'Mixto de res, pechuga y chorizo');
  UPDATE productos SET imagen = 'predeterminada:chorizo' WHERE nombre = 'Chorizo';
  `,
  // Versión 4: acompañantes (papa, arepas) e inventario de pinchos listos por unidades.
  `
  -- Los movimientos de insumos admiten ahora la preparación de pinchos.
  CREATE TABLE movimientos_nueva (
    id INTEGER PRIMARY KEY,
    fecha TEXT NOT NULL,
    insumo_id INTEGER NOT NULL REFERENCES insumos(id),
    tipo TEXT NOT NULL CHECK (tipo IN ('compra', 'venta', 'anulacion', 'conteo', 'merma', 'preparacion')),
    cantidad REAL NOT NULL,
    nota TEXT,
    compra_id INTEGER REFERENCES compras(id),
    venta_id INTEGER REFERENCES ventas(id)
  );
  INSERT INTO movimientos_nueva SELECT * FROM movimientos;
  DROP TABLE movimientos;
  ALTER TABLE movimientos_nueva RENAME TO movimientos;
  CREATE INDEX movimientos_insumo ON movimientos(insumo_id);

  -- Un producto "por unidades" se cuenta ya preparado (pinchos listos): la venta descuenta el pincho,
  -- no la carne. Un producto que "lleva acompañante" pide escoger uno al venderlo.
  ALTER TABLE productos ADD COLUMN por_unidades INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE productos ADD COLUMN lleva_acompanante INTEGER NOT NULL DEFAULT 1;

  CREATE TABLE movimientos_producto (
    id INTEGER PRIMARY KEY,
    fecha TEXT NOT NULL,
    producto_id INTEGER NOT NULL REFERENCES productos(id),
    tipo TEXT NOT NULL CHECK (tipo IN ('conteo', 'preparacion', 'venta', 'anulacion', 'merma')),
    cantidad REAL NOT NULL,
    nota TEXT,
    venta_id INTEGER REFERENCES ventas(id),
    turno_id INTEGER REFERENCES caja_turnos(id)
  );
  CREATE INDEX movimientos_producto_producto ON movimientos_producto(producto_id);

  CREATE TABLE acompanantes (
    id INTEGER PRIMARY KEY,
    nombre TEXT NOT NULL UNIQUE,
    insumo_id INTEGER REFERENCES insumos(id),
    orden INTEGER NOT NULL DEFAULT 0,
    activo INTEGER NOT NULL DEFAULT 1
  );

  ALTER TABLE venta_items ADD COLUMN acompanante_id INTEGER REFERENCES acompanantes(id);

  -- Insumos y acompañantes iniciales (precios por definir).
  INSERT OR IGNORE INTO insumos (nombre, unidad, presentacion, cantidad_por_compra) VALUES
    ('Papa salada', 'unidad', 'unidad', 1),
    ('Arepa pequeña', 'unidad', 'unidad', 1),
    ('Arepa grande', 'unidad', 'unidad', 1);
  INSERT OR IGNORE INTO acompanantes (nombre, insumo_id, orden)
    SELECT nombre, id, CASE nombre WHEN 'Papa salada' THEN 1 WHEN 'Arepa pequeña' THEN 2 ELSE 3 END
    FROM insumos WHERE nombre IN ('Papa salada', 'Arepa pequeña', 'Arepa grande');
  `
]

/** Abre (o crea) la base de datos cifrada con la contraseña dada. Lanza error si la contraseña no coincide. */
export function abrirBase(ruta: string, clave: string): DB {
  const db = new Database(ruta)
  db.pragma(`cipher='sqlcipher'`)
  db.pragma(`legacy=4`)
  db.pragma(`key=${citar(clave)}`)
  try {
    db.prepare('SELECT count(*) FROM sqlite_master').get()
  } catch {
    db.close()
    throw new Error('CLAVE_INCORRECTA')
  }
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  migrar(db)
  return db
}

/** Base sin cifrar, para pruebas. */
export function abrirBaseEnMemoria(): DB {
  const db = new Database(':memory:')
  db.pragma('foreign_keys = ON')
  migrar(db)
  return db
}

function citar(texto: string) {
  return `'${texto.replace(/'/g, "''")}'`
}

/** Aplica las migraciones pendientes. `hasta` sirve en las pruebas para dejar una base en una versión vieja. */
export function migrar(db: DB, hasta = MIGRACIONES.length) {
  const version = db.pragma('user_version', { simple: true }) as number
  for (let i = version; i < hasta; i++) {
    db.transaction(() => {
      db.exec(MIGRACIONES[i])
      db.pragma(`user_version = ${i + 1}`)
    })()
  }
}

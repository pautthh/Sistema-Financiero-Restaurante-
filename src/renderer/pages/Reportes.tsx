import { useEffect, useState } from 'react'
import { api, hoyISO, pesos } from '../api'
import type { FilaGrupoReporte, Reporte } from '../../shared/tipos'

function iso(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const PERIODOS = {
  Hoy: () => [hoyISO(), hoyISO()],
  'Últimos 7 días': () => { const d = new Date(); d.setDate(d.getDate() - 6); return [iso(d), hoyISO()] },
  'Este mes': () => [`${hoyISO().slice(0, 7)}-01`, hoyISO()],
  'Mes pasado': () => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1)
    const fin = new Date(d.getFullYear(), d.getMonth() + 1, 0)
    return [iso(d), iso(fin)]
  }
} as const

function TablaGrupo({ titulo, filas, barra }: { titulo: string; filas: FilaGrupoReporte[]; barra?: boolean }) {
  const max = Math.max(1, ...filas.map((f) => f.ventas))
  return (
    <div className="panel">
      <h2>{titulo}</h2>
      {filas.length === 0 ? <p className="sub">Sin ventas en el periodo.</p> : (
        <div className="tabla-caja">
          <table className="t">
            <thead>
              <tr>
                <th scope="col" style={{ width: barra ? '18%' : '28%' }}><span hidden>Grupo</span></th>
                {barra && <th scope="col" style={{ width: '26%' }}><span hidden>Gráfico</span></th>}
                <th scope="col" className="num">Ventas</th>
                <th scope="col" className="num">Total</th>
                <th scope="col" className="num">Comisiones</th>
                <th scope="col" className="num">Ganancia bruta</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.grupo}>
                  <th scope="row">{f.grupo}</th>
                  {barra && (
                    <td aria-hidden="true">
                      <div className="barra"><div style={{ width: `${(f.ventas / max) * 100}%` }} /></div>
                    </td>
                  )}
                  <td className="num">{f.numeroVentas}</td>
                  <td className="num">{pesos(f.ventas)}</td>
                  <td className="num">{f.comisiones ? pesos(f.comisiones) : ''}</td>
                  <td className="num pos">{pesos(f.ganancia)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default function Reportes() {
  const [rango, setRango] = useState<[string, string]>(() => PERIODOS['Este mes']() as [string, string])
  const [r, setR] = useState<Reporte | null>(null)
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'error'; texto: string } | null>(null)

  useEffect(() => { api.reportes.periodo(rango[0], rango[1]).then(setR) }, [rango])

  async function exportar() {
    const res = await api.reportes.exportar(rango[0], rango[1])
    if (res.ok) setMensaje({ tipo: 'ok', texto: `Reporte guardado en ${res.ruta}` })
    else if (res.error !== 'Cancelado') setMensaje({ tipo: 'error', texto: res.error })
  }

  const s = r?.resumen
  const margen = s && s.ventasLocal + s.ventasRappi > 0 ? Math.round((s.ganancia / (s.ventasLocal + s.ventasRappi)) * 100) : null

  return (
    <>
      <div className="encabezado">
        <div>
          <h1>Reportes</h1>
          <p className="sub">Qué se vendió, qué dejó más ganancia y por dónde entró el dinero.</p>
        </div>
        <button className="btn primario" onClick={exportar}>Exportar a Excel</button>
      </div>

      <div className="fila">
        {Object.entries(PERIODOS).map(([nombre, f]) => (
          <button key={nombre} className="btn peque" onClick={() => setRango(f() as [string, string])}>{nombre}</button>
        ))}
        <label className="campo">Desde<input type="date" value={rango[0]} onChange={(e) => setRango([e.target.value, rango[1]])} /></label>
        <label className="campo">Hasta<input type="date" value={rango[1]} onChange={(e) => setRango([rango[0], e.target.value])} /></label>
      </div>
      {mensaje && <div className={mensaje.tipo} role="status">{mensaje.texto}</div>}

      <div className="tarjetas">
        <div className="tarjeta"><span className="etiqueta">Ventas</span><span className="grande">{pesos(s ? s.ventasLocal + s.ventasRappi : null)}</span><span className="chico">{s?.numeroVentas ?? 0} ventas</span></div>
        <div className="tarjeta"><span className="etiqueta">Costo de insumos</span><span className="grande">{pesos(s?.costoInsumos)}</span><span className="chico">Comisiones Rappi {pesos(s?.comisionesRappi)}</span></div>
        <div className="tarjeta"><span className="etiqueta">Gastos</span><span className="grande">{pesos(s?.gastos)}</span><span className="chico">Fijos y variables</span></div>
        <div className="tarjeta"><span className="etiqueta">Ganancia</span><span className="grande">{pesos(s?.ganancia)}</span><span className="chico">{margen == null ? '—' : `${margen}% de lo vendido`}</span></div>
      </div>

      <div className="panel">
        <h2>Productos, del que más deja al que menos</h2>
        {!r || r.productos.length === 0 ? <p className="sub">Sin ventas en el periodo.</p> : (
          <div className="tabla-caja">
            <table className="t">
              <thead>
                <tr>
                  <th scope="col" style={{ width: '32%' }}>Producto</th>
                  <th scope="col" className="num">Unidades</th>
                  <th scope="col" className="num">Ventas</th>
                  <th scope="col" className="num">Comisiones</th>
                  <th scope="col" className="num">Costo</th>
                  <th scope="col" className="num">Ganancia</th>
                </tr>
              </thead>
              <tbody>
                {r.productos.map((p) => (
                  <tr key={p.productoId}>
                    <th scope="row">{p.nombre}</th>
                    <td className="num">{p.unidades}</td>
                    <td className="num">{pesos(p.ventas)}</td>
                    <td className="num">{p.comisiones ? pesos(p.comisiones) : ''}</td>
                    <td className="num">{pesos(p.costo)}</td>
                    <td className="num pos">{pesos(p.ganancia)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="dos-mitades">
        <TablaGrupo titulo="Local contra Rappi" filas={r?.canales ?? []} />
        <TablaGrupo titulo="Formas de pago" filas={r?.formasPago ?? []} />
      </div>
      <TablaGrupo titulo="Por día" filas={r?.dias ?? []} barra />
      <TablaGrupo titulo="Por hora" filas={r?.horas ?? []} barra />

      <div className="panel">
        <h2>Gastos por categoría</h2>
        {!r || r.gastos.length === 0 ? <p className="sub">Sin gastos en el periodo.</p> : (
          <div className="tabla-caja">
            <table className="t">
              <thead><tr><th scope="col" style={{ width: '60%' }}>Categoría</th><th scope="col" className="num">Monto</th></tr></thead>
              <tbody>{r.gastos.map((g) => <tr key={g.categoria}><th scope="row">{g.categoria}</th><td className="num">{pesos(g.monto)}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </div>
      <div className="panel">
        <h2>Acompañantes vendidos</h2>
        {!r || r.acompanantes.length === 0 ? <p className="sub">Sin ventas en el periodo.</p> : (
          <div className="tabla-caja">
            <table className="t">
              <thead><tr><th scope="col" style={{ width: '60%' }}>Acompañante</th><th scope="col" className="num">Unidades</th></tr></thead>
              <tbody>{r.acompanantes.map((a) => <tr key={a.nombre}><th scope="row">{a.nombre}</th><td className="num">{a.unidades}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </div>
      <p className="chico">
        La ganancia bruta de cada grupo es ventas menos comisiones menos costo de insumos; la ganancia de arriba descuenta
        además los gastos.
      </p>
    </>
  )
}

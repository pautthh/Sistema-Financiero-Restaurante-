import { useEffect, useState } from 'react'
import { api, hoyISO, pesos } from '../api'
import type { CosteoProducto, InsumoInventario, ResumenPeriodo } from '../../shared/tipos'
import { cantidadVisible } from './Inventario'

function Bloque({ titulo, r }: { titulo: string; r: ResumenPeriodo | null }) {
  return (
    <div className="panel">
      <h2>{titulo}</h2>
      <div className="tarjetas">
        <div className="tarjeta"><span className="etiqueta">Ventas</span><span className="grande">{pesos(r ? r.ventasLocal + r.ventasRappi : null)}</span><span className="chico">Local {pesos(r?.ventasLocal)} · Rappi {pesos(r?.ventasRappi)}</span></div>
        <div className="tarjeta"><span className="etiqueta">Costo de insumos</span><span className="grande">{pesos(r?.costoInsumos)}</span><span className="chico">Comisiones Rappi {pesos(r?.comisionesRappi)}</span></div>
        <div className="tarjeta"><span className="etiqueta">Gastos</span><span className="grande">{pesos(r?.gastos)}</span><span className="chico">{r?.numeroVentas ?? 0} ventas</span></div>
        <div className="tarjeta"><span className="etiqueta">Ganancia</span><span className="grande">{pesos(r?.ganancia)}</span><span className="chico">Ventas − comisiones − insumos − gastos</span></div>
      </div>
    </div>
  )
}

export default function Panel() {
  const [dia, setDia] = useState<ResumenPeriodo | null>(null)
  const [mes, setMes] = useState<ResumenPeriodo | null>(null)
  const [incompletos, setIncompletos] = useState<CosteoProducto[]>([])
  const [bajos, setBajos] = useState<InsumoInventario[]>([])

  useEffect(() => {
    const h = hoyISO()
    api.resumen.periodo(h, h).then(setDia)
    api.resumen.periodo(`${h.slice(0, 7)}-01`, h).then(setMes)
    api.productos.costeo().then((c) => setIncompletos(c.filter((x) => x.faltantes.length > 0)))
    api.insumos.listar().then((i) => setBajos(i.filter((x) => x.bajo)))
  }, [])

  return (
    <>
      <div>
        <h1>Panel principal</h1>
        <p className="sub">Resumen de hoy y del mes en curso.</p>
      </div>
      <Bloque titulo="Hoy" r={dia} />
      <Bloque titulo="Este mes" r={mes} />
      {bajos.length > 0 && (
        <div className="panel alerta" role="status">
          <h2>Insumos por agotarse</h2>
          <p className="sub">{bajos.map((i) => `${i.nombre} (${cantidadVisible(i, i.existencia)})`).join(', ')}</p>
        </div>
      )}
      {incompletos.length > 0 && (
        <div className="panel">
          <h2>Pendientes</h2>
          <p className="sub">
            A {incompletos.length} productos les falta el costo de algún insumo:{' '}
            {[...new Set(incompletos.flatMap((c) => c.faltantes))].join(', ')}. Complétalo en Compras e insumos para que la ganancia sea exacta.
          </p>
        </div>
      )}
    </>
  )
}

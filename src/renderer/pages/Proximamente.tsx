export default function Proximamente({ titulo }: { titulo: string }) {
  return (
    <div className="panel">
      <h1>{titulo}</h1>
      <p className="sub">Esta herramienta llega en una próxima versión.</p>
    </div>
  )
}

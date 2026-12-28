import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from './api'

export function useData(path) {
  const [state, setState] = useState({ loading: true })
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (!path) return
    let live = true
    api(path).then((data) => live && setState({ data }), (e) => live && setState({ error: e.message }))
    return () => { live = false }
  }, [path, version])
  return { ...state, reload: () => setVersion((v) => v + 1) }
}

export const Status = ({ loading, error }) =>
  loading ? <p className="muted">Cargando…</p> : error ? <p className="error" role="alert">{error}</p> : null

export const Mark = ({ className = 'mark' }) => (
  <svg className={className} viewBox="0 0 40 48" aria-hidden="true">
    <path d="M5 46 20 14" className="leg" />
    <path d="M20 14 35 46" className="beam" />
    <circle cx="20" cy="6" r="4" />
  </svg>
)

// Portada generada cuando el proyecto no tiene foto
export function Cover({ src, seed }) {
  const [broken, setBroken] = useState(false)
  if (src && !broken) return <img className="cover" src={src} alt="" onError={() => setBroken(true)} />
  const x = 90 + ((seed * 83) % 150)
  return (
    <svg className={`cover art tone-${seed % 3}`} viewBox="0 0 320 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <path d={`M${x} 70 L${x - 90} 240`} className="leg" />
      <path d={`M${x} 70 L${x + 90} 240`} className="beam" />
      <circle cx={x} cy="42" r="15" />
    </svg>
  )
}

const place = (p) => [p.city, p.country].filter(Boolean).join(', ')

export const ProjectList = ({ projects, action }) => (
  <ul className="index">
    {projects?.map((p) => (
      <li key={p.id}>
        <Link to={`/proyectos/${p.id}`}>
          <Cover src={p.image} seed={p.id} />
          <div>
            <h3>{p.name}</h3>
            <p className="clamp">{p.description}</p>
          </div>
          <p className="where">{p.org !== p.name && <span>{p.org}</span>}<span>{place(p)}</span></p>
        </Link>
        {action && action(p)}
      </li>
    ))}
  </ul>
)

export function Form({ fields, submit, onSubmit }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function handle(e) {
    e.preventDefault()
    const form = e.currentTarget
    setError('')
    setBusy(true)
    try {
      await onSubmit(Object.fromEntries(new FormData(form)), form)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={handle}>
      {fields.map(([name, label, type = 'text', optional]) =>
        type === 'trap'
          ? <input key={name} name={name} className="trap" tabIndex={-1} autoComplete="off" aria-hidden="true" />
          : (
            <label key={name}>
              <span>{label}{optional && <span className="muted"> (opcional)</span>}</span>
              {type === 'textarea'
                ? <textarea name={name} rows="4" required={!optional} />
                : <input name={name} type={type} required={!optional} />}
            </label>
          ))}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button" disabled={busy}>{submit}</button>
    </form>
  )
}

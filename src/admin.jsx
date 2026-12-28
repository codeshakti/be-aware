import { Navigate } from 'react-router-dom'
import { api } from './api'
import { Status, useData } from './ui'

const Rows = ({ items, render, actions }) => items.length === 0
  ? <p className="muted">Nada que mostrar.</p>
  : (
    <ul className="rows">
      {items.map((item) => (
        <li key={item.id}>
          <span>{render(item)}</span>
          {actions && (
            <span className="acts">
              {actions(item).map(([label, fn]) => <button key={label} className="link" onClick={fn}>{label}</button>)}
            </span>
          )}
        </li>
      ))}
    </ul>
  )

export function Admin({ user }) {
  const { data: d, error, loading, reload } = useData(user?.is_admin ? '/admin/overview' : null)
  if (user === undefined) return <Status loading />
  if (!user?.is_admin) return <Navigate to="/" replace />
  if (!d) return <Status loading={loading} error={error} />

  const act = async (fn) => {
    try { await fn(); reload() } catch (e) { alert(e.message) }
  }
  const ask = (text, fn) => () => confirm(text) && act(fn)

  return (
    <>
      <h1>Administración</h1>
      <p className="muted">Las contraseñas nunca se muestran. Cada acción queda registrada abajo.</p>

      <h2>Denuncias pendientes</h2>
      <Rows items={d.reports}
        render={(r) => <><strong>{r.project}</strong>: {r.reason}</>}
        actions={(r) => [['Marcar como resuelta', () => act(() => api(`/admin/reports/${r.id}/resolve`, { method: 'POST' }))]]} />

      <h2>Proyectos</h2>
      <Rows items={d.projects}
        render={(p) => <><strong>{p.name}</strong>{p.org !== p.name && <> · {p.org}</>}{!!p.hidden && <em> · oculto</em>}</>}
        actions={(p) => [
          [p.hidden ? 'Mostrar' : 'Ocultar', () => act(() => api(`/admin/projects/${p.id}/visibility`, { method: 'POST', body: { hidden: !p.hidden } }))],
          ['Borrar', ask(`¿Borrar «${p.name}» de forma definitiva?`, () => api(`/admin/projects/${p.id}`, { method: 'DELETE' }))],
        ]} />

      <h2>Usuarios</h2>
      <Rows items={d.users}
        render={(u) => <><strong>{u.firstname} {u.lastname}</strong> · {u.email}{!u.verified && <em> · sin confirmar</em>}{u.is_admin && <em> · admin</em>}</>}
        actions={(u) => [['Enviar restablecimiento', ask(`¿Enviar a ${u.email} un enlace para cambiar la contraseña?`, () => api(`/admin/users/${u.id}/send-reset`, { method: 'POST' }))]]} />

      <h2>Organizaciones</h2>
      <Rows items={d.orgs}
        render={(o) => <><strong>{o.name}</strong> · {o.nif ? `NIF ${o.nif}` : 'sin NIF'} · {o.owner ?? 'sin propietario'}</>} />

      <h2>Mensajes de contacto</h2>
      <Rows items={d.messages}
        render={(m) => <><strong>{m.name}</strong> · {m.email}<br /><span className="muted">{m.body}</span></>}
        actions={(m) => [['Borrar', ask('¿Borrar este mensaje?', () => api(`/admin/messages/${m.id}`, { method: 'DELETE' }))]]} />

      <h2>Actividad</h2>
      <Rows items={d.log}
        render={(l) => <>{l.created} · {l.admin ?? 'desconocido'} · {l.action} · {l.target}</>} />
    </>
  )
}

import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { api } from './api'
import { Cover, Form, Mark, ProjectList, Status, useData } from './ui'

const param = (search, key) => new URLSearchParams(search).get(key) ?? ''
const place = (...parts) => parts.filter(Boolean).join(', ')

export function Home() {
  const projects = useData('/projects')
  return (
    <>
      <section className="hero">
        <div>
          <h1>Mirar de cerca es el primer paso para ayudar</h1>
          <p>Proyectos solidarios y las organizaciones que los sostienen. Conócelos con calma y elige dónde quieres estar.</p>
          <div className="actions">
            <Link className="button" to="/proyectos">Explorar proyectos</Link>
            <Link className="quiet" to="/registro">Registrar mi organización</Link>
          </div>
        </div>
        <div className="emblem"><Mark className="mark big" /></div>
      </section>
      <section className="section">
        <h2>Proyectos abiertos</h2>
        <Status {...projects} />
        <ProjectList projects={projects.data?.slice(0, 3)} />
      </section>
    </>
  )
}

export function Projects() {
  const projects = useData('/projects')
  const [q, setQ] = useState('')
  const found = projects.data?.filter((p) => `${p.name} ${p.org} ${p.country} ${p.city} ${p.description}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <>
      <h1>Proyectos</h1>
      <input type="search" placeholder="Buscar por nombre, país, tema…" aria-label="Buscar proyectos" value={q} onChange={(e) => setQ(e.target.value)} />
      <Status {...projects} />
      {found?.length === 0 && <p className="muted">No hay proyectos que coincidan.</p>}
      <ProjectList projects={found} />
    </>
  )
}

function Report({ id }) {
  const [sent, setSent] = useState(false)
  if (sent) return <p role="status">Gracias. Revisaremos la denuncia.</p>
  return (
    <Form submit="Enviar denuncia" fields={[['reason', 'Motivo', 'textarea']]}
      onSubmit={async (body) => { await api(`/projects/${id}/report`, { method: 'POST', body }); setSent(true) }} />
  )
}

export function Project() {
  const { id } = useParams()
  const { data: p, ...status } = useData(`/projects/${id}`)
  if (!p) return <Status {...status} />
  return (
    <article className="narrow">
      <Cover src={p.image} seed={p.id} />
      <h1>{p.name}</h1>
      <p className="muted">Un proyecto de <Link to={`/organizaciones/${p.org_id}`}>{p.org}</Link>{place(p.city, p.country) && ` en ${place(p.city, p.country)}`}</p>
      <p>{p.description}</p>
      {p.website && <a className="button" href={p.website} target="_blank" rel="noreferrer">Colaborar en su web</a>}
      <details className="report">
        <summary>Denunciar este proyecto</summary>
        <Report id={p.id} />
      </details>
    </article>
  )
}

export function Contact() {
  const [sent, setSent] = useState(false)
  return (
    <div className="narrow">
      <h1>Contacto</h1>
      {sent ? <p role="status">Mensaje recibido. Gracias.</p> : (
        <Form submit="Enviar" fields={[['name', 'Nombre'], ['email', 'Email', 'email'], ['body', 'Mensaje', 'textarea'], ['nickname', '', 'trap']]}
          onSubmit={async (body) => { await api('/messages', { method: 'POST', body }); setSent(true) }} />
      )}
    </div>
  )
}

export const SignUp = ({ refresh }) => {
  const navigate = useNavigate()
  return (
    <div className="narrow">
      <h1>Crear cuenta</h1>
      <Form submit="Crear cuenta" fields={[
        ['firstname', 'Nombre'], ['lastname', 'Apellidos'], ['email', 'Email', 'email'], ['country', 'País', 'text', true],
        ['password', 'Contraseña (mínimo 8 caracteres)', 'password'], ['confirm_password', 'Repite la contraseña', 'password']]}
        onSubmit={async (body) => {
          await api('/users', { method: 'POST', body })
          await refresh()
          navigate('/perfil')
        }} />
    </div>
  )
}

export const Login = ({ refresh }) => {
  const navigate = useNavigate()
  const { search } = useLocation()
  return (
    <div className="narrow">
      <h1>Entrar</h1>
      {param(search, 'reset') && <p role="status">Contraseña cambiada. Ya puedes entrar.</p>}
      <Form submit="Entrar" fields={[['email', 'Email', 'email'], ['password', 'Contraseña', 'password']]}
        onSubmit={async (body) => {
          await api('/session', { method: 'POST', body })
          await refresh()
          navigate('/perfil')
        }} />
      <p className="muted"><Link to="/olvide">He olvidado mi contraseña</Link></p>
    </div>
  )
}

export function Forgot() {
  const [sent, setSent] = useState(false)
  return (
    <div className="narrow">
      <h1>Recuperar contraseña</h1>
      {sent ? <p role="status">Si el email está registrado, te hemos enviado un enlace. Caduca en 1 hora.</p> : (
        <Form submit="Enviar enlace" fields={[['email', 'Email', 'email']]}
          onSubmit={async (body) => { await api('/password-reset', { method: 'POST', body }); setSent(true) }} />
      )}
    </div>
  )
}

export function Reset() {
  const token = param(useLocation().search, 'token')
  const navigate = useNavigate()
  if (!token) return <div className="narrow"><h1>Enlace incompleto</h1><p>Pide un enlace nuevo desde «He olvidado mi contraseña».</p></div>
  return (
    <div className="narrow">
      <h1>Nueva contraseña</h1>
      <Form submit="Guardar contraseña" fields={[['password', 'Contraseña nueva (mínimo 8 caracteres)', 'password']]}
        onSubmit={async (body) => {
          await api('/password-reset/confirm', { method: 'POST', body: { token, password: body.password } })
          navigate('/entrar?reset=1')
        }} />
    </div>
  )
}

export function Verify({ refresh }) {
  const token = param(useLocation().search, 'token')
  const [result, setResult] = useState(null)
  useEffect(() => {
    api('/verify', { method: 'POST', body: { token } })
      .then(async () => { await refresh(); setResult({ ok: true }) }, (e) => setResult({ error: e.message }))
  }, [token])
  if (!result) return <Status loading />
  return (
    <div className="narrow">
      <h1>{result.ok ? 'Email confirmado' : 'No se pudo confirmar'}</h1>
      {result.ok
        ? <Link className="button" to="/perfil">Ir a mi perfil</Link>
        : <><p className="error" role="alert">{result.error}</p><Link to="/perfil">Pedir un enlace nuevo</Link></>}
    </div>
  )
}

export function Profile({ user, refresh }) {
  const navigate = useNavigate()
  const [note, setNote] = useState('')
  if (user === undefined) return <Status loading />
  if (!user) return <Navigate to="/entrar" replace />
  return (
    <div className="narrow">
      <h1>{user.firstname} {user.lastname}</h1>
      <p className="muted">{place(user.email, user.country)}</p>
      {!user.verified && (
        <div className="notice" role="status">
          <p>Confirma tu email para poder registrar una organización. Revisa tu bandeja de entrada.</p>
          {note && <p>{note}</p>}
          <button className="link" onClick={async () => {
            try { await api('/verify/resend', { method: 'POST' }); setNote('Te hemos enviado otro enlace.') } catch (e) { setNote(e.message) }
          }}>Reenviar el enlace</button>
        </div>
      )}
      <h2>Mis organizaciones</h2>
      {user.orgs.length === 0 && <p className="muted">Todavía no tienes ninguna.</p>}
      <ul>{user.orgs.map((o) => <li key={o.id}><Link to={`/organizaciones/${o.id}`}>{o.name}</Link></li>)}</ul>
      <h2>Registrar organización</h2>
      {user.verified
        ? <Form submit="Registrar" fields={[['name', 'Nombre'], ['nif', 'NIF'], ['website', 'Web', 'url', true], ['country', 'País', 'text', true], ['description', 'Descripción', 'textarea', true]]}
          onSubmit={async (body) => {
            const { id } = await api('/orgs', { method: 'POST', body })
            await refresh()
            navigate(`/organizaciones/${id}`)
          }} />
        : <p className="muted">Disponible cuando confirmes tu email.</p>}
    </div>
  )
}

export function Org() {
  const { id } = useParams()
  const { data: org, reload, ...status } = useData(`/orgs/${id}`)
  if (!org) return <Status {...status} />
  return (
    <>
      <h1>{org.name}</h1>
      <p className="muted">{place(org.country, org.mine && `NIF ${org.nif}`)}</p>
      <p>{org.description}</p>
      {org.website && <p><a href={org.website} target="_blank" rel="noreferrer">{org.website}</a></p>}
      <h2>Proyectos</h2>
      {org.projects.length === 0 && <p className="muted">Sin proyectos todavía.</p>}
      <ProjectList projects={org.projects} action={org.mine && ((p) => (
        <button className="link danger" onClick={async () => {
          if (!confirm(`¿Borrar «${p.name}»?`)) return
          await api(`/projects/${p.id}`, { method: 'DELETE' })
          reload()
        }}>Borrar proyecto</button>
      ))} />
      {org.mine && (
        <div className="narrow">
          <h2>Nuevo proyecto</h2>
          <Form submit="Publicar" fields={[['name', 'Nombre'], ['description', 'Descripción', 'textarea'], ['city', 'Ciudad', 'text', true], ['country', 'País', 'text', true], ['website', 'Web', 'url', true], ['image', 'URL de imagen', 'url', true]]}
            onSubmit={async (body, form) => {
              await api(`/orgs/${id}/projects`, { method: 'POST', body })
              form.reset()
              reload()
            }} />
        </div>
      )}
    </>
  )
}

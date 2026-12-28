import { createRoot } from 'react-dom/client'
import { useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, NavLink, Link, useNavigate, useLocation } from 'react-router-dom'
import { api } from './api'
import { Home, Projects, Project, Contact, SignUp, Login, Forgot, Reset, Verify, Profile, Org } from './pages'
import { Admin } from './admin'
import { Legal, Privacy, Cookies } from './legal'
import { Mark } from './ui'
import '@fontsource-variable/geist'
import './styles.css'

const titles = {
  '/proyectos': 'Proyectos', '/contacto': 'Contacto', '/entrar': 'Entrar', '/registro': 'Crear cuenta',
  '/olvide': 'Recuperar contraseña', '/nueva-contrasena': 'Nueva contraseña', '/verificar': 'Confirmar email',
  '/perfil': 'Mi perfil', '/admin': 'Administración', '/aviso-legal': 'Aviso legal',
  '/privacidad': 'Privacidad', '/cookies': 'Cookies',
}

function App() {
  const [user, setUser] = useState(undefined)
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const refresh = () => api('/me').then(setUser, () => setUser(null))
  useEffect(() => { refresh() }, [])
  useEffect(() => {
    setOpen(false)
    window.scrollTo(0, 0)
    document.title = titles[pathname] ? `${titles[pathname]} · Be Aware` : 'Be Aware'
  }, [pathname])
  useEffect(() => {
    const close = (e) => e.key === 'Escape' && setOpen(false)
    addEventListener('keydown', close)
    return () => removeEventListener('keydown', close)
  }, [])
  const logout = async () => {
    await api('/session', { method: 'DELETE' })
    setUser(null)
    navigate('/')
  }
  return (
    <>
      <header>
        <Link to="/" className="brand"><Mark />be aware</Link>
        <button className="menu" aria-expanded={open} aria-controls="nav" aria-label={open ? 'Cerrar menú' : 'Abrir menú'} onClick={() => setOpen(!open)}>
          <span /><span />
        </button>
        <nav id="nav" className={open ? 'open' : undefined}>
          <NavLink to="/proyectos">Proyectos</NavLink>
          <NavLink to="/contacto">Contacto</NavLink>
          {user?.is_admin && <NavLink to="/admin">Admin</NavLink>}
          {user ? (
            <>
              <NavLink to="/perfil">{user.firstname}</NavLink>
              <button className="link" onClick={logout}>Salir</button>
            </>
          ) : (
            <>
              <NavLink to="/entrar">Entrar</NavLink>
              <Link className="button" to="/registro">Crear cuenta</Link>
            </>
          )}
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/proyectos" element={<Projects />} />
          <Route path="/proyectos/:id" element={<Project />} />
          <Route path="/contacto" element={<Contact />} />
          <Route path="/registro" element={<SignUp refresh={refresh} />} />
          <Route path="/entrar" element={<Login refresh={refresh} />} />
          <Route path="/olvide" element={<Forgot />} />
          <Route path="/nueva-contrasena" element={<Reset />} />
          <Route path="/verificar" element={<Verify refresh={refresh} />} />
          <Route path="/perfil" element={<Profile user={user} refresh={refresh} />} />
          <Route path="/organizaciones/:id" element={<Org />} />
          <Route path="/admin" element={<Admin user={user} />} />
          <Route path="/aviso-legal" element={<Legal />} />
          <Route path="/privacidad" element={<Privacy />} />
          <Route path="/cookies" element={<Cookies />} />
          <Route path="*" element={<div className="narrow"><h1>Página no encontrada</h1><p><Link to="/">Volver al inicio</Link></p></div>} />
        </Routes>
      </main>
      <footer>
        <span className="brand"><Mark />be aware</span>
        <div className="legal-links">
          <Link to="/aviso-legal">Aviso legal</Link>
          <Link to="/privacidad">Privacidad</Link>
          <Link to="/cookies">Cookies</Link>
        </div>
        <span>© {new Date().getFullYear()} Be Aware</span>
      </footer>
    </>
  )
}

createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>)

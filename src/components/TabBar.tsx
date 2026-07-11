import { NavLink } from 'react-router-dom'
import { IconCompass, IconHome, IconLibrary } from './icons'

// Estilo "Aria": solo íconos, sin etiquetas.
export function TabBar() {
  return (
    <nav className="tabbar">
      <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')} aria-label="Inicio">
        <IconHome size={26} />
      </NavLink>
      <NavLink to="/buscar" className={({ isActive }) => (isActive ? 'active' : '')} aria-label="Explorar">
        <IconCompass size={26} />
      </NavLink>
      <NavLink
        to="/biblioteca"
        className={({ isActive }) => (isActive ? 'active' : '')}
        aria-label="Biblioteca"
      >
        <IconLibrary size={26} />
      </NavLink>
    </nav>
  )
}

import { NavLink } from 'react-router-dom'
import { IconHome, IconLibrary, IconSearch } from './icons'

export function TabBar() {
  return (
    <nav className="tabbar">
      <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')}>
        <IconHome size={24} />
        Inicio
      </NavLink>
      <NavLink to="/buscar" className={({ isActive }) => (isActive ? 'active' : '')}>
        <IconSearch size={24} />
        Buscar
      </NavLink>
      <NavLink to="/biblioteca" className={({ isActive }) => (isActive ? 'active' : '')}>
        <IconLibrary size={24} />
        Biblioteca
      </NavLink>
    </nav>
  )
}

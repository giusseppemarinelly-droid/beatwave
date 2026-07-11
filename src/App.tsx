import { useEffect, useState } from 'react'
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom'
import { requestPersistentStorage } from './lib/downloads'
import { useAuth } from './state/AuthContext'
import { Login } from './pages/Login'
import { Home } from './pages/Home'
import { Search } from './pages/Search'
import { Library } from './pages/Library'
import { AlbumPage } from './pages/AlbumPage'
import { ArtistPage } from './pages/ArtistPage'
import { PlaylistPage } from './pages/PlaylistPage'
import { GenrePage } from './pages/GenrePage'
import { TabBar } from './components/TabBar'
import { TopAppBar } from './components/TopAppBar'
import { MiniPlayer } from './components/MiniPlayer'
import { FullPlayer } from './components/FullPlayer'

const MAIN_ROUTES = ['/', '/buscar', '/biblioteca']

function Shell() {
  const location = useLocation()
  const [playerOpen, setPlayerOpen] = useState(false)
  const isMain = MAIN_ROUTES.includes(location.pathname)

  return (
    <div className="app">
      {isMain && <TopAppBar showSearch={location.pathname === '/biblioteca'} />}
      <main className={`page${isMain ? '' : ' plain'}`}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/buscar" element={<Search />} />
          <Route path="/biblioteca" element={<Library />} />
          <Route path="/album/:id" element={<AlbumPage />} />
          <Route path="/artista/:id" element={<ArtistPage />} />
          <Route path="/playlist/:id" element={<PlaylistPage />} />
          <Route path="/genero/:name" element={<GenrePage />} />
        </Routes>
      </main>
      <MiniPlayer onOpen={() => setPlayerOpen(true)} />
      <TabBar />
      <FullPlayer open={playerOpen} onClose={() => setPlayerOpen(false)} />
    </div>
  )
}

export default function App() {
  const { isLoggedIn } = useAuth()

  // Pedir al navegador que proteja nuestras descargas de limpiezas automáticas.
  useEffect(() => {
    if (isLoggedIn) void requestPersistentStorage()
  }, [isLoggedIn])

  if (!isLoggedIn) return <Login />

  return (
    <BrowserRouter>
      <Shell />
    </BrowserRouter>
  )
}

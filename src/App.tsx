import { useEffect, useState } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { requestPersistentStorage } from './lib/downloads'
import { useAuth } from './state/AuthContext'
import { Login } from './pages/Login'
import { Home } from './pages/Home'
import { Search } from './pages/Search'
import { Library } from './pages/Library'
import { AlbumPage } from './pages/AlbumPage'
import { ArtistPage } from './pages/ArtistPage'
import { PlaylistPage } from './pages/PlaylistPage'
import { TabBar } from './components/TabBar'
import { MiniPlayer } from './components/MiniPlayer'
import { FullPlayer } from './components/FullPlayer'

export default function App() {
  const { isLoggedIn } = useAuth()
  const [playerOpen, setPlayerOpen] = useState(false)

  // Pedir al navegador que proteja nuestras descargas de limpiezas automáticas.
  useEffect(() => {
    if (isLoggedIn) void requestPersistentStorage()
  }, [isLoggedIn])

  if (!isLoggedIn) return <Login />

  return (
    <BrowserRouter>
      <div className="app">
        <main className="page">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/buscar" element={<Search />} />
            <Route path="/biblioteca" element={<Library />} />
            <Route path="/album/:id" element={<AlbumPage />} />
            <Route path="/artista/:id" element={<ArtistPage />} />
            <Route path="/playlist/:id" element={<PlaylistPage />} />
          </Routes>
        </main>
        <MiniPlayer onOpen={() => setPlayerOpen(true)} />
        <TabBar />
        <FullPlayer open={playerOpen} onClose={() => setPlayerOpen(false)} />
      </div>
    </BrowserRouter>
  )
}

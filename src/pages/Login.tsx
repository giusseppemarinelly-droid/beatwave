import { useState, type FormEvent } from 'react'
import { useAuth } from '../state/AuthContext'
import { IconNote } from '../components/icons'

const ERROR_ES: Record<string, string> = {
  'Wrong username or password': 'Usuario o contraseña incorrectos',
}

export function Login() {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      // server '' = mismo origen: en dev el proxy de Vite reenvía a Navidrome.
      await login({ server: '', username, password })
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo conectar'
      setError(ERROR_ES[msg] ?? msg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <form className="login-card" onSubmit={onSubmit}>
        <div className="login-logo">
          <IconNote size={28} />
        </div>
        <h1>BeatWave</h1>
        <p>Conéctate a tu servidor de música</p>
        <input
          placeholder="Usuario"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          required
        />
        <input
          placeholder="Contraseña"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {error && <div className="login-error">{error}</div>}
        <button type="submit" disabled={busy}>
          {busy ? 'Conectando…' : 'Entrar'}
        </button>
      </form>
    </div>
  )
}

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { api, loadCredentials, type Credentials } from '../lib/api'

interface AuthState {
  isLoggedIn: boolean
  username: string
  login: (creds: Credentials) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [creds, setCreds] = useState<Credentials | null>(loadCredentials())

  const login = useCallback(async (next: Credentials) => {
    await api.ping(next) // lanza si las credenciales son inválidas
    api.setCredentials(next)
    setCreds(next)
  }, [])

  const logout = useCallback(() => {
    api.setCredentials(null)
    setCreds(null)
  }, [])

  return (
    <AuthContext.Provider
      value={{ isLoggedIn: creds !== null, username: creds?.username ?? '', login, logout }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>')
  return ctx
}

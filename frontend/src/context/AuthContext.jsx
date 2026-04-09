import React, { createContext, useContext, useState, useCallback } from 'react'
import { authService } from '../services/authService.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => authService.getUser())

  const login = useCallback(async (username, password) => {
    const data = await authService.login(username, password)
    setUser({
      id: data.userId,
      username: data.username,
      fullName: data.fullName,
      role: data.role,
      locationId: data.locationId,
    })
    return data
  }, [])

  const logout = useCallback(() => {
    authService.logout()
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, login, logout, isAuthenticated: !!user }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

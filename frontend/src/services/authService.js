import axios from 'axios'

const AUTH_URL = '/api/v1/auth'

export const authService = {
  async login(username, password) {
    const { data } = await axios.post(`${AUTH_URL}/login`, { username, password })
    localStorage.setItem('accessToken', data.accessToken)
    localStorage.setItem('refreshToken', data.refreshToken)
    localStorage.setItem('user', JSON.stringify({
      id: data.userId,
      username: data.username,
      fullName: data.fullName,
      role: data.role,
      locationId: data.locationId,
    }))
    return data
  },

  logout() {
    localStorage.clear()
  },

  getUser() {
    try {
      const raw = localStorage.getItem('user')
      return raw ? JSON.parse(raw) : null
    } catch {
      localStorage.clear()
      return null
    }
  },

  isAuthenticated() {
    return !!localStorage.getItem('accessToken')
  },
}

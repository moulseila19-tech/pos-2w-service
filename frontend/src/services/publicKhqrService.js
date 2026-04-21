import axios from 'axios'

const publicApi = axios.create({
  baseURL: '/api/v1',
  headers: { 'Content-Type': 'application/json' },
})

export const publicKhqrService = {
  initiate: (data) => publicApi.post('/payments/khqr/initiate', data).then(r => r.data),
}

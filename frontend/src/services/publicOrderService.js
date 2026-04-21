import axios from 'axios'

const publicApi = axios.create({
  baseURL: '/api/v1',
  headers: { 'Content-Type': 'application/json' },
})

export const publicOrderService = {
  createOrder: (data) => publicApi.post('/orders/public', data).then(r => r.data),
}

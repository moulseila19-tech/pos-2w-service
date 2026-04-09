import api from './api.js'

export const orderService = {
  getByLocation: (locationId, params) =>
    api.get('/orders', { params: { locationId, ...params } }).then(r => r.data),
  getById: (id) => api.get(`/orders/${id}`).then(r => r.data),
  create: (data) => api.post('/orders', data).then(r => r.data),
  updateStatus: (id, status) => api.put(`/orders/${id}/status`, { status }).then(r => r.data),
}

import api from './api.js'

export const saleService = {
  getByLocation: (locationId, params) =>
    api.get('/sales', { params: { locationId, ...params } }).then(r => r.data),
  getById: (id) => api.get(`/sales/${id}`).then(r => r.data),
  create: (data) => api.post('/sales', data).then(r => r.data),
}

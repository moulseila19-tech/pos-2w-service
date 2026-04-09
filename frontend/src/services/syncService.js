import api from './api.js'

export const syncService = {
  processBatch: (data) => api.post('/sync/batch', data).then(r => r.data),
  getStatus: (locationId) =>
    api.get('/sync/status', { params: { locationId } }).then(r => r.data),
}

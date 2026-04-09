import api from './api.js'

export const reportService = {
  getSalesReport: (locationId, from, to) =>
    api.get('/reports/sales', { params: { locationId, from, to } }).then(r => r.data),
}

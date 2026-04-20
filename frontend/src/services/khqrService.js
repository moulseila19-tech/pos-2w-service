import api from './api.js'

export const khqrService = {
  initiate: (data) => api.post('/payments/khqr/initiate', data).then(r => r.data),
  cancel: (paymentId) => api.delete(`/payments/khqr/${paymentId}/cancel`),
  getStatus: (paymentId) => api.get(`/payments/khqr/${paymentId}/status`).then(r => r.data),
}

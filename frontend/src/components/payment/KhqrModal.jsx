import React, { useEffect, useRef, useState } from 'react'
import { Modal, Button, Space, Typography, Statistic, Alert, Spin, Tag } from 'antd'
import { QRCodeSVG } from 'qrcode.react'
import { useWebSocket } from '../../hooks/useWebSocket.js'
import { khqrService } from '../../services/khqrService.js'

const { Text } = Typography
const { Countdown } = Statistic

export default function KhqrModal({ open, paymentId, qrString, expiresAt, currency, amount, onSuccess, onClose }) {
  const [status, setStatus] = useState('PENDING')
  const [errorMsg, setErrorMsg] = useState(null)
  const [cancelling, setCancelling] = useState(false)
  const fallbackRef = useRef(null)

  const topic = paymentId ? `/topic/payment/${paymentId}` : null

  useWebSocket(topic, (event) => {
    if (!event?.status) return
    setStatus(event.status)
    if (event.status === 'COMPLETED') {
      clearFallback()
      onSuccess?.()
    } else if (event.status === 'EXPIRED' || event.status === 'FAILED') {
      clearFallback()
      setErrorMsg('QR code expired. Please try again.')
    } else if (event.status === 'CANCELLED') {
      clearFallback()
    }
  })

  useEffect(() => {
    if (!open || !paymentId) return
    fallbackRef.current = setInterval(async () => {
      try {
        const { status: s } = await khqrService.getStatus(paymentId)
        if (s === 'COMPLETED') { clearFallback(); onSuccess?.() }
        if (s === 'FAILED') { clearFallback(); setErrorMsg('Payment failed. Please try again.') }
      } catch { /* ignore */ }
    }, 3000)
    return clearFallback
  }, [open, paymentId])

  const clearFallback = () => {
    if (fallbackRef.current) { clearInterval(fallbackRef.current); fallbackRef.current = null }
  }

  const handleCancel = async () => {
    if (!paymentId || cancelling) return
    setCancelling(true)
    try {
      await khqrService.cancel(paymentId)
    } finally {
      setCancelling(false)
      clearFallback()
      onClose?.()
    }
  }

  const handleCountdownFinish = () => {
    setStatus('EXPIRED')
    setErrorMsg('QR code has expired. Please try again.')
    clearFallback()
  }

  const deadline = expiresAt ? new Date(expiresAt).getTime() : null

  return (
    <Modal
      open={open}
      title="Pay with KHQR (ABA)"
      onCancel={handleCancel}
      footer={null}
      centered
      maskClosable={false}
      width={360}
    >
      <Space direction="vertical" style={{ width: '100%', textAlign: 'center' }} size="middle">
        {status === 'PENDING' && (
          <>
            <Text type="secondary">Scan with ABA Mobile to pay</Text>
            <Tag color="blue">{currency} {Number(amount).toFixed(2)}</Tag>
            {qrString ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: 16, background: '#fff', borderRadius: 8, border: '1px solid #f0f0f0' }}>
                <QRCodeSVG value={qrString} size={220} />
              </div>
            ) : (
              <Spin size="large" />
            )}
            {deadline && (
              <Countdown
                title="Expires in"
                value={deadline}
                onFinish={handleCountdownFinish}
                format="mm:ss"
              />
            )}
            <Button danger onClick={handleCancel} loading={cancelling} block>
              Cancel Payment
            </Button>
          </>
        )}
        {status === 'COMPLETED' && (
          <Alert message="Payment Received!" type="success" showIcon />
        )}
        {(status === 'EXPIRED' || status === 'FAILED' || status === 'CANCELLED') && errorMsg && (
          <Alert message={errorMsg} type="error" showIcon />
        )}
      </Space>
    </Modal>
  )
}

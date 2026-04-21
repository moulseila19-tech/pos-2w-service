import React from 'react'
import { useLocation, useNavigate, Navigate } from 'react-router-dom'
import { Result, Button, Card, Typography, Divider } from 'antd'
import { CheckCircleOutlined } from '@ant-design/icons'

const { Text } = Typography

export default function ConfirmationPage() {
  const { state } = useLocation()
  const navigate = useNavigate()

  if (!state?.orderNumber) {
    return <Navigate to="/store" replace />
  }

  const { orderNumber, items = [], total = 0, paid = false } = state

  return (
    <div style={{ maxWidth: 500, margin: '0 auto', padding: 24 }}>
      <Result
        icon={<CheckCircleOutlined style={{ color: '#52c41a' }} />}
        title="Order Received!"
        subTitle={
          <>
            <div>Order #{orderNumber}</div>
            {paid
              ? <div style={{ color: '#52c41a', marginTop: 4 }}>Payment confirmed via KHQR</div>
              : <div style={{ color: '#8c8c8c', marginTop: 4 }}>Please complete payment at the store</div>
            }
          </>
        }
      />

      <Card title="Order Summary">
        {items.map(item => (
          <div key={item.productId}
               style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <Text>{item.name} × {item.quantity}</Text>
            <Text>${(item.unitPrice * item.quantity).toFixed(2)}</Text>
          </div>
        ))}
        <Divider />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <Text strong>Total</Text>
          <Text strong style={{ color: '#1677ff' }}>${Number(total).toFixed(2)}</Text>
        </div>
      </Card>

      <Button type="primary" block style={{ marginTop: 16 }} onClick={() => navigate('/store')}>
        Continue Shopping
      </Button>
    </div>
  )
}

import React, { useState } from 'react'
import { useNavigate, Navigate } from 'react-router-dom'
import {
  Form, Input, Radio, Button, Card, Divider, Alert, Typography,
} from 'antd'
import { useCart } from '../../context/CartContext.jsx'
import { publicOrderService } from '../../services/publicOrderService.js'
import KhqrModal from '../../components/payment/KhqrModal.jsx'
import { publicKhqrService } from '../../services/publicKhqrService.js'

const { Title, Text } = Typography

export default function CheckoutPage() {
  const { items, total, clearCart } = useCart()
  const navigate = useNavigate()
  const [form] = Form.useForm()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [khqrData, setKhqrData] = useState(null)

  if (items.length === 0) {
    return <Navigate to="/store" replace />
  }

  async function handleSubmit(values) {
    setError(null)
    setLoading(true)
    try {
      const resp = await publicOrderService.createOrder({
        customerName: values.customerName,
        customerPhone: values.customerPhone,
        fulfillmentType: values.fulfillmentType,
        deliveryAddress: values.deliveryAddress,
        paymentMethod: values.paymentMethod,
        items: items.map(i => ({ productId: i.productId, quantity: i.quantity })),
      })

      if (values.paymentMethod === 'KHQR') {
        const khqrResp = await publicKhqrService.initiate({
          orderId: resp.orderId,
          currency: 'USD',
          amount: total,
        })
        setKhqrData({
          paymentId: khqrResp.paymentId,
          qrString: khqrResp.qrString,
          expiresAt: khqrResp.expiresAt,
          orderNumber: resp.orderNumber,
        })
      } else {
        clearCart()
        navigate('/store/confirmation', {
          state: { orderNumber: resp.orderNumber, items, total },
        })
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to place order. Please try again.'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  function handleKhqrSuccess() {
    clearCart()
    navigate('/store/confirmation', {
      state: { orderNumber: khqrData.orderNumber, items, total, paid: true },
    })
  }

  return (
    <div style={{ maxWidth: 600, margin: '0 auto', padding: 24 }}>
      <Title level={3}>Checkout</Title>

      <Card title="Order Summary" style={{ marginBottom: 16 }}>
        {items.map(item => (
          <div key={item.productId}
               style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <Text>{item.name} × {item.quantity}</Text>
            <Text strong>${(item.unitPrice * item.quantity).toFixed(2)}</Text>
          </div>
        ))}
        <Divider />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <Text strong>Total</Text>
          <Text strong style={{ color: '#1677ff' }}>${total.toFixed(2)}</Text>
        </div>
      </Card>

      {error && (
        <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} />
      )}

      <Form
        form={form}
        layout="vertical"
        onFinish={handleSubmit}
        initialValues={{ fulfillmentType: 'PICKUP', paymentMethod: 'PAY_IN_STORE' }}
      >
        <Form.Item
          name="customerName"
          label="Full Name"
          rules={[{ required: true, message: 'Please enter your name' }]}
        >
          <Input placeholder="Your full name" />
        </Form.Item>

        <Form.Item
          name="customerPhone"
          label="Phone Number"
          rules={[
            { required: true, message: 'Please enter your phone number' },
            { pattern: /^[0-9+\- ]{6,20}$/, message: 'Invalid phone number' },
          ]}
        >
          <Input placeholder="012 345 678" />
        </Form.Item>

        <Form.Item name="fulfillmentType" label="Fulfillment">
          <Radio.Group>
            <Radio.Button value="PICKUP">Pickup</Radio.Button>
            <Radio.Button value="DELIVERY">Delivery</Radio.Button>
          </Radio.Group>
        </Form.Item>

        <Form.Item
          noStyle
          shouldUpdate={(prev, cur) => prev.fulfillmentType !== cur.fulfillmentType}
        >
          {({ getFieldValue }) =>
            getFieldValue('fulfillmentType') === 'DELIVERY' && (
              <Form.Item
                name="deliveryAddress"
                label="Delivery Address"
                rules={[{ required: true, message: 'Please enter delivery address' }]}
              >
                <Input.TextArea rows={2} placeholder="Enter delivery address" />
              </Form.Item>
            )
          }
        </Form.Item>

        <Form.Item name="paymentMethod" label="Payment">
          <Radio.Group>
            <Radio.Button value="PAY_IN_STORE">Pay in Store</Radio.Button>
            <Radio.Button value="KHQR">KHQR (ABA)</Radio.Button>
          </Radio.Group>
        </Form.Item>

        <Form.Item>
          <Button type="primary" htmlType="submit" block size="large" loading={loading}>
            Place Order
          </Button>
          <Button type="link" block style={{ marginTop: 8 }} onClick={() => navigate('/store')}>
            ← Back to Store
          </Button>
        </Form.Item>
      </Form>

      {khqrData && (
        <KhqrModal
          open={!!khqrData}
          paymentId={khqrData.paymentId}
          qrString={khqrData.qrString}
          expiresAt={khqrData.expiresAt}
          currency="USD"
          amount={total}
          onSuccess={handleKhqrSuccess}
          onClose={() => setKhqrData(null)}
        />
      )}
    </div>
  )
}

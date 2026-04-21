import React from 'react'
import { Button, InputNumber, Empty, Divider } from 'antd'
import { DeleteOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { useCart } from '../../context/CartContext.jsx'

export default function CartDrawer() {
  const { items, removeItem, updateQty, total, itemCount } = useCart()
  const navigate = useNavigate()

  return (
    <div style={{
      width: 240,
      minWidth: 240,
      background: '#fff',
      borderLeft: '1px solid #f0f0f0',
      display: 'flex',
      flexDirection: 'column',
      height: 'calc(100vh - 54px)',
      position: 'sticky',
      top: 54,
    }}>
      <div style={{
        padding: '12px 16px',
        borderBottom: '1px solid #f0f0f0',
        fontWeight: 'bold',
        color: '#1677ff',
      }}>
        Cart ({itemCount} {itemCount === 1 ? 'item' : 'items'})
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 16px' }}>
        {items.length === 0
          ? <Empty description="Your cart is empty" style={{ marginTop: 40 }} />
          : items.map(item => (
            <div key={item.productId} style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>{item.name}</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <InputNumber
                  min={1}
                  max={99}
                  value={item.quantity}
                  size="small"
                  style={{ width: 70 }}
                  onChange={val => val > 0
                    ? updateQty(item.productId, val)
                    : removeItem(item.productId)}
                />
                <span style={{ fontWeight: 'bold', color: '#1677ff' }}>
                  ${(item.unitPrice * item.quantity).toFixed(2)}
                </span>
                <Button
                  size="small"
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  onClick={() => removeItem(item.productId)}
                />
              </div>
              <Divider style={{ margin: '8px 0' }} />
            </div>
          ))
        }
      </div>

      <div style={{ padding: '12px 16px', borderTop: '1px solid #f0f0f0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', marginBottom: 12 }}>
          <span>Total</span>
          <span style={{ color: '#1677ff' }}>${total.toFixed(2)}</span>
        </div>
        <Button
          type="primary"
          block
          disabled={items.length === 0}
          onClick={() => navigate('/store/checkout')}
        >
          Checkout →
        </Button>
        <div style={{ textAlign: 'center', marginTop: 8 }}>
          <a style={{ color: '#8c8c8c', fontSize: 12, cursor: 'pointer' }}
             onClick={() => navigate('/store')}>
            Continue shopping
          </a>
        </div>
      </div>
    </div>
  )
}

import React from 'react'
import { Button, Tag } from 'antd'
import { useCart } from '../../context/CartContext.jsx'

export default function ProductCard({ product }) {
  const { items, addItem } = useCart()
  const inCart = items.find(i => i.productId === product.id)
  const outOfStock = (product.stockQuantity ?? 0) <= 0

  function handleAdd() {
    if (outOfStock) return
    addItem({
      productId: product.id,
      name: product.name,
      unitPrice: Number(product.unitPrice),
      categoryName: product.categoryName,
    })
  }

  return (
    <div style={{
      background: '#fff',
      borderRadius: 8,
      boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column',
    }}>
      <div style={{
        background: '#e8f4fd',
        height: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 36,
        position: 'relative',
      }}>
        {product.imageUrl
          ? (
            <img
              src={product.imageUrl}
              alt={product.name}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          )
          : '🛒'}
        {outOfStock && (
          <Tag color="red" style={{ position: 'absolute', top: 6, right: 6 }}>Out of Stock</Tag>
        )}
      </div>
      <div style={{ padding: '10px 12px', flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ fontSize: 13, fontWeight: 600 }}>{product.name}</div>
        <div style={{ fontSize: 11, color: '#8c8c8c' }}>{product.categoryName || '—'}</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto' }}>
          <span style={{ fontSize: 14, fontWeight: 'bold', color: '#1677ff' }}>
            ${Number(product.unitPrice).toFixed(2)}
          </span>
          <Button
            size="small"
            type={inCart ? 'default' : 'primary'}
            disabled={outOfStock}
            onClick={handleAdd}
          >
            {inCart ? `In Cart (${inCart.quantity})` : '+ Add'}
          </Button>
        </div>
      </div>
    </div>
  )
}

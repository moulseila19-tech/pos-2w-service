import React, { useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import { Badge, Button, Input } from 'antd'
import { ShoppingCartOutlined } from '@ant-design/icons'
import { CartProvider, useCart } from '../context/CartContext.jsx'

function StoreNavbar({ searchValue, onSearch }) {
  const { itemCount } = useCart()
  const navigate = useNavigate()
  return (
    <div style={{
      background: '#1677ff',
      padding: '10px 16px',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      position: 'sticky',
      top: 0,
      zIndex: 100,
    }}>
      <div
        style={{ color: '#fff', fontWeight: 'bold', fontSize: 16, cursor: 'pointer' }}
        onClick={() => navigate('/store')}
      >
        POS 2 Ways Store
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <Input.Search
          value={searchValue}
          onChange={e => onSearch(e.target.value)}
          onSearch={onSearch}
          placeholder="Search products..."
          style={{ width: 200 }}
          size="small"
        />
        <Badge count={itemCount} showZero={false}>
          <Button
            shape="circle"
            icon={<ShoppingCartOutlined />}
            style={{ background: '#fff', color: '#1677ff' }}
            onClick={() => navigate('/store/checkout')}
          />
        </Badge>
      </div>
    </div>
  )
}

function StoreLayoutInner() {
  const [search, setSearch] = useState('')
  return (
    <div style={{ minHeight: '100vh', background: '#f8f9fa' }}>
      <StoreNavbar searchValue={search} onSearch={setSearch} />
      <Outlet context={{ search }} />
    </div>
  )
}

export default function StoreLayout() {
  return (
    <CartProvider>
      <StoreLayoutInner />
    </CartProvider>
  )
}

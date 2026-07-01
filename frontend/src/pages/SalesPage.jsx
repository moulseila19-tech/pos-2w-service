import React, { useState, useEffect } from 'react'
import {
  Row, Col, Card, Input, Button, Table, InputNumber, Select, Space,
  Typography, Divider, message, Modal, Tag
} from 'antd'
import { PlusOutlined, DeleteOutlined, BarcodeOutlined } from '@ant-design/icons'
import axios from 'axios'
import { productService } from '../services/productService.js'
import { saleService } from '../services/saleService.js'
import { customerService } from '../services/customerService.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useSync } from '../context/SyncContext.jsx'
import { PAYMENT_METHODS } from '../utils/constants.js'
import ReceiptTemplate from '../components/receipt/ReceiptTemplate.jsx'

const { Title, Text } = Typography
const { Search } = Input

export default function SalesPage() {
  const { user } = useAuth()
  const { isOnline, queueOperation } = useSync()

  const [cart, setCart] = useState([])
  const [discount, setDiscount] = useState(0)
  const [paymentMethod, setPaymentMethod] = useState('CASH')
  const [amountTendered, setAmountTendered] = useState(0)
  const [loading, setLoading] = useState(false)
  const [searchResults, setSearchResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [customers, setCustomers] = useState([])
  const [selectedCustomer, setSelectedCustomer] = useState(null)
  const [customerLoyalty, setCustomerLoyalty] = useState(0)
  const [loyaltyRedeem, setLoyaltyRedeem] = useState(0)
  const [completedSale, setCompletedSale] = useState(null)
  const [khrRate, setKhrRate] = useState(4100)

  const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  const loyaltyDiscount = Math.floor((loyaltyRedeem || 0) / 100)
  const total = Math.max(0, subtotal - discount - loyaltyDiscount)
  const change = amountTendered - total

  useEffect(() => {
    customerService.getAll({ size: 200 }).then(data => setCustomers(data.content || [])).catch(() => {})
    const token = localStorage.getItem('accessToken')
    axios.get('/api/v1/reports/config', { headers: { Authorization: `Bearer ${token}` } })
      .then(res => setKhrRate(res.data.khrRate || 4100))
      .catch(() => {})
  }, [])

  const handleCustomerChange = async (customerId) => {
    setSelectedCustomer(customerId)
    setLoyaltyRedeem(0)
    if (!customerId) { setCustomerLoyalty(0); return }
    try {
      const c = await customerService.getById(customerId)
      setCustomerLoyalty(c.loyaltyPoints || 0)
    } catch {
      setCustomerLoyalty(0)
    }
  }

  const searchProduct = async (value) => {
    if (!value) return
    setSearching(true)
    try {
      // Try barcode first
      if (/^\d+$/.test(value)) {
        const product = await productService.getByBarcode(value)
        addToCart(product)
        return
      }
      const result = await productService.getAll({ search: value, size: 10 })
      setSearchResults(result.content || [])
    } catch {
      setSearchResults([])
    } finally {
      setSearching(false)
    }
  }

  const addToCart = (product) => {
    setCart(prev => {
      const existing = prev.find(i => i.productId === product.id)
      if (existing) {
        return prev.map(i =>
          i.productId === product.id ? { ...i, quantity: i.quantity + 1 } : i
        )
      }
      return [...prev, {
        productId: product.id,
        productName: product.name,
        sku: product.sku,
        unitPrice: Number(product.unitPrice),
        quantity: 1,
        discount: 0,
      }]
    })
    setSearchResults([])
  }

  const removeFromCart = (productId) => {
    setCart(prev => prev.filter(i => i.productId !== productId))
  }

  const updateQuantity = (productId, qty) => {
    if (qty < 1) return
    setCart(prev => prev.map(i => i.productId === productId ? { ...i, quantity: qty } : i))
  }

  const completeSale = async () => {
    if (cart.length === 0) { message.warning('Cart is empty'); return }
    if (paymentMethod === 'CASH' && amountTendered < total) {
      message.warning('Amount tendered is less than total'); return
    }

    setLoading(true)
    const payload = {
      locationId: user.locationId,
      customerId: selectedCustomer || undefined,
      items: cart.map(i => ({
        productId: i.productId,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        discount: i.discount || 0,
      })),
      paymentMethod,
      discountAmount: discount + loyaltyDiscount,
      loyaltyPointsRedeemed: loyaltyRedeem || 0,
      amountTendered: paymentMethod === 'CASH' ? amountTendered : total,
    }

    try {
      if (isOnline) {
        const sale = await saleService.create(payload)
        message.success(`Sale ${sale.saleNumber} completed!`)
        setCompletedSale(sale)
      } else {
        await queueOperation('SALE', 'CREATE', payload)
        message.success('Sale saved offline. Will sync when online.')
      }
      setCart([])
      setDiscount(0)
      setAmountTendered(0)
      setLoyaltyRedeem(0)
      setCustomerLoyalty(0)
      setSelectedCustomer(null)
      // completedSale kept so user can print receipt; cleared on next sale start
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to complete sale')
    } finally {
      setLoading(false)
    }
  }

  const cartColumns = [
    { title: 'Product', dataIndex: 'productName', key: 'name' },
    {
      title: 'Price',
      dataIndex: 'unitPrice',
      key: 'price',
      render: v => `$${v.toFixed(2)}`,
    },
    {
      title: 'Qty',
      key: 'qty',
      render: (_, r) => (
        <InputNumber min={1} value={r.quantity} size="small"
          onChange={v => updateQuantity(r.productId, v)} />
      ),
    },
    {
      title: 'Total',
      key: 'total',
      render: (_, r) => `$${(r.unitPrice * r.quantity).toFixed(2)}`,
    },
    {
      title: '',
      key: 'del',
      render: (_, r) => (
        <Button danger size="small" icon={<DeleteOutlined />}
          onClick={() => removeFromCart(r.productId)} />
      ),
    },
  ]

  return (
    <Row gutter={16} style={{ height: '100%' }}>
      {/* Left: Product Search */}
      <Col xs={24} lg={14}>
        <Card title="Products">
          <Search
            placeholder="Search product name or scan barcode"
            prefix={<BarcodeOutlined />}
            onSearch={searchProduct}
            loading={searching}
            enterButton
            size="large"
            allowClear
          />
          {searchResults.length > 0 && (
            <div style={{ marginTop: 8 }}>
              {searchResults.map(p => (
                <Card
                  key={p.id}
                  size="small"
                  style={{ marginBottom: 4, cursor: 'pointer' }}
                  onClick={() => addToCart(p)}
                  hoverable
                >
                  <Space>
                    <Text strong>{p.name}</Text>
                    <Tag>{p.sku}</Tag>
                    <Text type="success">${Number(p.unitPrice).toFixed(2)}</Text>
                  </Space>
                </Card>
              ))}
            </div>
          )}

          {completedSale && (
            <div style={{ marginBottom: 16 }}>
              <Button className="no-print" onClick={() => window.print()} style={{ marginBottom: 8 }}>
                Print Receipt
              </Button>
              <Button className="no-print" style={{ marginLeft: 8 }} onClick={() => setCompletedSale(null)}>
                New Sale
              </Button>
              <ReceiptTemplate sale={completedSale} khrRate={khrRate} shopName="Spa & Wellness" />
            </div>
          )}

          <Divider style={{ margin: '16px 0' }}>Cart</Divider>
          <Table
            dataSource={cart}
            columns={cartColumns}
            rowKey="productId"
            pagination={false}
            size="small"
            locale={{ emptyText: 'No items in cart' }}
          />
        </Card>
      </Col>

      {/* Right: Payment Panel */}
      <Col xs={24} lg={10}>
        <Card title="Payment">
          <Space direction="vertical" style={{ width: '100%' }} size="middle">
            <Select
              placeholder="Customer (optional)"
              allowClear showSearch
              style={{ width: '100%' }}
              value={selectedCustomer}
              onChange={handleCustomerChange}
              filterOption={(input, opt) => opt.label.toLowerCase().includes(input.toLowerCase())}
              options={customers.map(c => ({ value: c.id, label: `${c.fullName}${c.phone ? ` · ${c.phone}` : ''}` }))}
            />
            {selectedCustomer && customerLoyalty > 0 && (
              <Row justify="space-between" align="middle">
                <Text>
                  Loyalty: <strong>{customerLoyalty} pts</strong>
                  <Text type="secondary"> (max ${Math.floor(customerLoyalty / 100)} off)</Text>
                </Text>
                <InputNumber
                  min={0}
                  max={customerLoyalty}
                  step={100}
                  value={loyaltyRedeem}
                  onChange={v => setLoyaltyRedeem(v || 0)}
                  addonAfter="pts"
                  style={{ width: 140 }}
                />
              </Row>
            )}
            <Row justify="space-between">
              <Text>Subtotal:</Text>
              <Text strong>${subtotal.toFixed(2)}</Text>
            </Row>
            <Row justify="space-between" align="middle">
              <Text>Discount:</Text>
              <InputNumber
                min={0} max={subtotal}
                value={discount}
                onChange={v => setDiscount(v || 0)}
                prefix="$"
                style={{ width: 120 }}
              />
            </Row>
            {loyaltyDiscount > 0 && (
              <Row justify="space-between">
                <Text>Loyalty Discount:</Text>
                <Text type="success">-${loyaltyDiscount.toFixed(2)}</Text>
              </Row>
            )}
            <Divider style={{ margin: '8px 0' }} />
            <Row justify="space-between">
              <Title level={4} style={{ margin: 0 }}>Total:</Title>
              <Title level={4} style={{ margin: 0, color: '#1677ff' }}>${total.toFixed(2)}</Title>
            </Row>

            <Select
              value={paymentMethod}
              onChange={setPaymentMethod}
              style={{ width: '100%' }}
              size="large"
              options={Object.entries(PAYMENT_METHODS).map(([k, v]) => ({ value: k, label: v }))}
            />

            {paymentMethod === 'CASH' && (
              <>
                <Row justify="space-between" align="middle">
                  <Text>Tendered:</Text>
                  <InputNumber
                    min={0}
                    value={amountTendered}
                    onChange={v => setAmountTendered(v || 0)}
                    prefix="$"
                    style={{ width: 140 }}
                  />
                </Row>
                <Row justify="space-between">
                  <Text>Change:</Text>
                  <Text strong style={{ color: change >= 0 ? '#3f8600' : '#cf1322' }}>
                    ${change.toFixed(2)}
                  </Text>
                </Row>
              </>
            )}

            <Button
              type="primary"
              size="large"
              block
              loading={loading}
              onClick={completeSale}
              disabled={cart.length === 0}
            >
              Complete Sale
            </Button>
          </Space>
        </Card>
      </Col>
    </Row>
  )
}

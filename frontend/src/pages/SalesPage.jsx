import React, { useState } from 'react'
import {
  Row, Col, Card, Input, Button, Table, InputNumber, Select, Space,
  Typography, Divider, message, Tag, Avatar, Image
} from 'antd'
import {
  DeleteOutlined, BarcodeOutlined, PictureOutlined, ShoppingCartOutlined
} from '@ant-design/icons'
import { productService } from '../services/productService.js'
import { saleService } from '../services/saleService.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useSync } from '../context/SyncContext.jsx'
import { PAYMENT_METHODS } from '../utils/constants.js'
import { khqrService } from '../services/khqrService.js'
import KhqrModal from '../components/payment/KhqrModal.jsx'

const { Title, Text } = Typography
const { Search } = Input

const PLACEHOLDER = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjQiIGhlaWdodD0iNjQiIHZpZXdCb3g9IjAgMCA2NCA2NCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iNjQiIGhlaWdodD0iNjQiIGZpbGw9IiNmMGYwZjAiLz48dGV4dCB4PSI1MCUiIHk9IjUwJSIgZG9taW5hbnQtYmFzZWxpbmU9Im1pZGRsZSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZmlsbD0iI2JmYmZiZiIgZm9udC1zaXplPSIxMCI+Tm8gSW1hZ2U8L3RleHQ+PC9zdmc+'

function ProductThumb({ imageUrl, size = 40 }) {
  if (imageUrl) {
    return (
      <Image
        src={imageUrl}
        alt="product"
        width={size}
        height={size}
        style={{ objectFit: 'cover', borderRadius: 6 }}
        fallback={PLACEHOLDER}
        preview={false}
      />
    )
  }
  return (
    <Avatar shape="square" size={size} icon={<PictureOutlined />}
      style={{ background: '#f0f0f0', color: '#bfbfbf' }} />
  )
}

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
  const [khqrCurrency, setKhqrCurrency] = useState('USD')
  const [khqrModal, setKhqrModal] = useState({ open: false, paymentId: null, qrString: null, expiresAt: null })

  const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
  const total = Math.max(0, subtotal - discount)
  const change = amountTendered - total

  const searchProduct = async (value) => {
    if (!value) { setSearchResults([]); return }
    setSearching(true)
    try {
      if (/^\d{8,}$/.test(value)) {
        const product = await productService.getByBarcode(value)
        addToCart(product)
        setSearchResults([])
        return
      }
      const result = await productService.getAll({ search: value, size: 12 })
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
        imageUrl: product.imageUrl || null,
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
    if (paymentMethod === 'KHQR' && !isOnline) {
      message.error('KHQR requires an internet connection'); return
    }
    if (paymentMethod === 'KHQR') {
      await initiateKhqrSale()
      return
    }
    setLoading(true)
    const payload = {
      locationId: user.locationId,
      items: cart.map(i => ({
        productId: i.productId,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        discount: i.discount || 0,
      })),
      paymentMethod,
      discountAmount: discount,
      amountTendered: paymentMethod === 'CASH' ? amountTendered : total,
    }
    try {
      if (isOnline) {
        const sale = await saleService.create(payload)
        message.success(`Sale ${sale.saleNumber} completed!`)
      } else {
        await queueOperation('SALE', 'CREATE', payload)
        message.success('Sale saved offline. Will sync when online.')
      }
      setCart([])
      setDiscount(0)
      setAmountTendered(0)
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to complete sale')
    } finally {
      setLoading(false)
    }
  }

  const initiateKhqrSale = async () => {
    setLoading(true)
    try {
      const salePayload = {
        locationId: user.locationId,
        items: cart.map(i => ({
          productId: i.productId,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          discount: i.discount || 0,
        })),
        paymentMethod: 'KHQR',
        discountAmount: discount,
        amountTendered: total,
      }
      const sale = await saleService.create(salePayload)
      const khqr = await khqrService.initiate({
        saleId: sale.id,
        currency: khqrCurrency,
        amount: total,
      })
      setKhqrModal({ open: true, paymentId: khqr.paymentId, qrString: khqr.qrString, expiresAt: khqr.expiresAt })
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to initiate KHQR payment')
    } finally {
      setLoading(false)
    }
  }

  const handleKhqrSuccess = () => {
    setKhqrModal({ open: false, paymentId: null, qrString: null, expiresAt: null })
    message.success('KHQR payment received!')
    setCart([])
    setDiscount(0)
    setAmountTendered(0)
  }

  const handleKhqrClose = () => {
    setKhqrModal({ open: false, paymentId: null, qrString: null, expiresAt: null })
  }

  const cartColumns = [
    {
      title: '',
      dataIndex: 'imageUrl',
      key: 'img',
      width: 52,
      render: (url) => <ProductThumb imageUrl={url} size={36} />,
    },
    {
      title: 'Product',
      key: 'name',
      render: (_, r) => (
        <Space direction="vertical" size={0}>
          <Text strong style={{ fontSize: 13 }}>{r.productName}</Text>
          <Text type="secondary" style={{ fontSize: 11 }}>{r.sku}</Text>
        </Space>
      ),
    },
    {
      title: 'Price',
      dataIndex: 'unitPrice',
      key: 'price',
      width: 90,
      render: v => `฿${v.toLocaleString('th-TH', { minimumFractionDigits: 2 })}`,
    },
    {
      title: 'Qty',
      key: 'qty',
      width: 90,
      render: (_, r) => (
        <InputNumber min={1} value={r.quantity} size="small" style={{ width: 70 }}
          onChange={v => updateQuantity(r.productId, v)} />
      ),
    },
    {
      title: 'Total',
      key: 'total',
      width: 100,
      render: (_, r) => `฿${(r.unitPrice * r.quantity).toLocaleString('th-TH', { minimumFractionDigits: 2 })}`,
    },
    {
      title: '',
      key: 'del',
      width: 44,
      render: (_, r) => (
        <Button danger size="small" icon={<DeleteOutlined />}
          onClick={() => removeFromCart(r.productId)} />
      ),
    },
  ]

  return (
    <Row gutter={16} style={{ height: '100%' }}>
      {/* Left: Product Search */}
      <Col xs={24} lg={15}>
        <Card title={<Space><ShoppingCartOutlined />Products</Space>}>
          <Search
            placeholder="Search product name or scan barcode"
            prefix={<BarcodeOutlined />}
            onSearch={searchProduct}
            loading={searching}
            enterButton
            size="large"
            allowClear
            onChange={e => { if (!e.target.value) setSearchResults([]) }}
          />

          {/* Search results grid */}
          {searchResults.length > 0 && (
            <Row gutter={[8, 8]} style={{ marginTop: 12 }}>
              {searchResults.map(p => (
                <Col key={p.id} xs={12} sm={8} md={6}>
                  <Card
                    size="small"
                    hoverable
                    onClick={() => addToCart(p)}
                    bodyStyle={{ padding: 8, textAlign: 'center' }}
                    style={{ cursor: 'pointer' }}
                  >
                    <div style={{ marginBottom: 6, display: 'flex', justifyContent: 'center' }}>
                      <ProductThumb imageUrl={p.imageUrl} size={56} />
                    </div>
                    <Text strong style={{ fontSize: 12, display: 'block' }}
                      ellipsis={{ tooltip: p.name }}>
                      {p.name}
                    </Text>
                    <Text type="secondary" style={{ fontSize: 11 }}>{p.sku}</Text>
                    <div>
                      <Text type="success" style={{ fontSize: 13, fontWeight: 600 }}>
                        ฿{Number(p.unitPrice).toLocaleString('th-TH', { minimumFractionDigits: 2 })}
                      </Text>
                    </div>
                  </Card>
                </Col>
              ))}
            </Row>
          )}

          <Divider style={{ margin: '16px 0 8px' }}>
            Cart {cart.length > 0 && <Tag color="blue">{cart.length} items</Tag>}
          </Divider>
          <Table
            dataSource={cart}
            columns={cartColumns}
            rowKey="productId"
            pagination={false}
            size="small"
            locale={{ emptyText: 'No items in cart — search and add products above' }}
          />
        </Card>
      </Col>

      {/* Right: Payment Panel */}
      <Col xs={24} lg={9}>
        <Card title="Payment">
          <Space direction="vertical" style={{ width: '100%' }} size="middle">
            <Row justify="space-between">
              <Text>Subtotal:</Text>
              <Text strong>฿{subtotal.toLocaleString('th-TH', { minimumFractionDigits: 2 })}</Text>
            </Row>
            <Row justify="space-between" align="middle">
              <Text>Discount:</Text>
              <InputNumber
                min={0} max={subtotal}
                value={discount}
                onChange={v => setDiscount(v || 0)}
                prefix="฿"
                style={{ width: 130 }}
              />
            </Row>
            <Divider style={{ margin: '4px 0' }} />
            <Row justify="space-between">
              <Title level={4} style={{ margin: 0 }}>Total:</Title>
              <Title level={4} style={{ margin: 0, color: '#1677ff' }}>
                ฿{total.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
              </Title>
            </Row>

            <Select
              value={paymentMethod}
              onChange={setPaymentMethod}
              style={{ width: '100%' }}
              size="large"
              options={Object.entries(PAYMENT_METHODS).map(([k, v]) => ({
                value: k,
                label: v,
                disabled: k === 'KHQR' && !isOnline,
              }))}
            />

            {paymentMethod === 'KHQR' && (
              <Row justify="space-between" align="middle">
                <Text>Currency:</Text>
                <Select
                  value={khqrCurrency}
                  onChange={setKhqrCurrency}
                  style={{ width: 130 }}
                  options={[
                    { value: 'USD', label: 'USD ($)' },
                    { value: 'KHR', label: 'KHR (៛)' },
                  ]}
                />
              </Row>
            )}

            {paymentMethod === 'CASH' && (
              <>
                <Row justify="space-between" align="middle">
                  <Text>Tendered:</Text>
                  <InputNumber
                    min={0}
                    value={amountTendered}
                    onChange={v => setAmountTendered(v || 0)}
                    prefix="฿"
                    style={{ width: 140 }}
                  />
                </Row>
                <Row justify="space-between">
                  <Text>Change:</Text>
                  <Text strong style={{ color: change >= 0 ? '#3f8600' : '#cf1322', fontSize: 16 }}>
                    ฿{change.toLocaleString('th-TH', { minimumFractionDigits: 2 })}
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
      <KhqrModal
        open={khqrModal.open}
        paymentId={khqrModal.paymentId}
        qrString={khqrModal.qrString}
        expiresAt={khqrModal.expiresAt}
        currency={khqrCurrency}
        amount={total}
        onSuccess={handleKhqrSuccess}
        onClose={handleKhqrClose}
      />
    </Row>
  )
}

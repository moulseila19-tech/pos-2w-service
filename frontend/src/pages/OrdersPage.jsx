import React, { useState, useEffect } from 'react'
import { Table, Card, Tag, Button, Space, Select, Typography, message } from 'antd'
import { orderService } from '../services/orderService.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useWebSocket } from '../hooks/useWebSocket.js'
import { ORDER_STATUSES } from '../utils/constants.js'
import dayjs from 'dayjs'
import { khqrService } from '../services/khqrService.js'
import KhqrModal from '../components/payment/KhqrModal.jsx'
import { useSync } from '../context/SyncContext.jsx'

const { Title } = Typography

const STATUS_COLORS = {
  PENDING: 'orange',
  PROCESSING: 'blue',
  COMPLETED: 'green',
  CANCELLED: 'red',
}

export default function OrdersPage() {
  const { user } = useAuth()
  const { isOnline } = useSync()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(false)
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10, total: 0 })
  const [khqrCurrency, setKhqrCurrency] = useState('USD')
  const [khqrModal, setKhqrModal] = useState({ open: false, paymentId: null, qrString: null, expiresAt: null, orderId: null, orderTotal: 0 })

  useWebSocket('/topic/orders', (newOrder) => {
    setOrders(prev => {
      const exists = prev.find(o => o.id === newOrder.id)
      if (exists) return prev.map(o => o.id === newOrder.id ? newOrder : o)
      return [newOrder, ...prev]
    })
  })

  const fetchOrders = async (page = 0) => {
    if (!user?.locationId) return
    setLoading(true)
    try {
      const data = await orderService.getByLocation(user.locationId, { page, size: pagination.pageSize })
      setOrders(data.content || [])
      setPagination(p => ({ ...p, total: data.totalElements, current: page + 1 }))
    } catch {
      message.error('Failed to load orders')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchOrders() }, [user?.locationId])

  const updateStatus = async (id, status) => {
    try {
      await orderService.updateStatus(id, status)
      setOrders(prev => prev.map(o => o.id === id ? { ...o, status } : o))
      message.success('Status updated')
    } catch {
      message.error('Failed to update status')
    }
  }

  const initiateKhqrPayment = async (order) => {
    if (!isOnline) { message.error('KHQR requires an internet connection'); return }
    try {
      const khqr = await khqrService.initiate({
        orderId: order.id,
        currency: khqrCurrency,
        amount: order.totalAmount,
      })
      setKhqrModal({ open: true, paymentId: khqr.paymentId, qrString: khqr.qrString, expiresAt: khqr.expiresAt, orderId: order.id, orderTotal: order.totalAmount })
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to initiate KHQR payment')
    }
  }

  const handleKhqrSuccess = () => {
    setKhqrModal({ open: false, paymentId: null, qrString: null, expiresAt: null, orderId: null, orderTotal: 0 })
    message.success('KHQR payment received!')
    fetchOrders()
  }

  const handleKhqrClose = () => {
    setKhqrModal({ open: false, paymentId: null, qrString: null, expiresAt: null, orderId: null, orderTotal: 0 })
  }

  const columns = [
    { title: 'Order #', dataIndex: 'orderNumber', key: 'orderNumber' },
    { title: 'Customer', dataIndex: 'customerName', key: 'customer', render: v => v || '-' },
    {
      title: 'Total',
      dataIndex: 'totalAmount',
      key: 'total',
      render: v => `$${Number(v).toFixed(2)}`,
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      render: (_, record) => (
        <Space>
          <Select
            size="small"
            value={record.status}
            style={{ width: 130 }}
            onChange={(val) => updateStatus(record.id, val)}
            options={Object.entries(ORDER_STATUSES).map(([k, v]) => ({ value: k, label: v }))}
          />
          {record.status === 'PENDING' && (
            <Space>
              <Select
                size="small"
                value={khqrCurrency}
                onChange={setKhqrCurrency}
                style={{ width: 90 }}
                options={[
                  { value: 'USD', label: 'USD' },
                  { value: 'KHR', label: 'KHR' },
                ]}
              />
              <Button
                size="small"
                type="primary"
                disabled={!isOnline}
                onClick={() => initiateKhqrPayment(record)}
              >
                Pay KHQR
              </Button>
            </Space>
          )}
        </Space>
      ),
    },
    {
      title: 'Date',
      dataIndex: 'orderDate',
      key: 'date',
      render: v => dayjs(v).format('DD/MM/YYYY HH:mm'),
    },
  ]

  return (
    <Card title={<Title level={4} style={{ margin: 0 }}>Orders</Title>}>
      <Table
        dataSource={orders}
        columns={columns}
        rowKey="id"
        loading={loading}
        pagination={{
          ...pagination,
          onChange: (page) => fetchOrders(page - 1),
        }}
      />
      <KhqrModal
        open={khqrModal.open}
        paymentId={khqrModal.paymentId}
        qrString={khqrModal.qrString}
        expiresAt={khqrModal.expiresAt}
        currency={khqrCurrency}
        amount={khqrModal.orderTotal}
        onSuccess={handleKhqrSuccess}
        onClose={handleKhqrClose}
      />
    </Card>
  )
}

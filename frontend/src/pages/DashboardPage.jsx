import React, { useState, useEffect } from 'react'
import {
  Row, Col, Card, Statistic, Table, Tag, Typography,
  Space, Button, Spin, Alert, Divider
} from 'antd'
import {
  DollarOutlined,
  ShoppingCartOutlined,
  InboxOutlined,
  TeamOutlined,
  ArrowUpOutlined,
  ArrowDownOutlined,
  ReloadOutlined,
  RightOutlined,
} from '@ant-design/icons'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, LineChart, Line, Legend,
} from 'recharts'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useSync } from '../context/SyncContext.jsx'
import { saleService } from '../services/saleService.js'
import { orderService } from '../services/orderService.js'
import { productService } from '../services/productService.js'
import { customerService } from '../services/customerService.js'
import dayjs from 'dayjs'

const { Title, Text } = Typography

const ORDER_STATUS_COLOR = {
  PENDING: 'orange',
  PROCESSING: 'blue',
  COMPLETED: 'green',
  CANCELLED: 'red',
}

// Mock weekly chart data (replace with real API when available)
const buildWeeklyData = () => {
  const days = []
  for (let i = 6; i >= 0; i--) {
    days.push({
      day: dayjs().subtract(i, 'day').format('ddd'),
      sales: Math.floor(Math.random() * 5000) + 500,
      orders: Math.floor(Math.random() * 20) + 1,
    })
  }
  return days
}

export default function DashboardPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { isOnline } = useSync()

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [stats, setStats] = useState({
    todaySales: 0,
    todayTransactions: 0,
    pendingOrders: 0,
    totalProducts: 0,
    totalCustomers: 0,
  })
  const [recentSales, setRecentSales] = useState([])
  const [recentOrders, setRecentOrders] = useState([])
  const [weeklyData] = useState(buildWeeklyData)

  const fetchDashboard = async () => {
    setLoading(true)
    setError(null)
    try {
      const locationId = user?.locationId || 1

      const [salesData, ordersData, productsData, customersData] = await Promise.allSettled([
        saleService.getByLocation(locationId, { page: 0, size: 5 }),
        orderService.getByLocation(locationId, { page: 0, size: 5 }),
        productService.getAll({ page: 0, size: 1 }),
        customerService.getAll({ page: 0, size: 1 }),
      ])

      // Recent sales
      const sales = salesData.status === 'fulfilled' ? salesData.value : { content: [], totalElements: 0 }
      const orders = ordersData.status === 'fulfilled' ? ordersData.value : { content: [], totalElements: 0 }
      const products = productsData.status === 'fulfilled' ? productsData.value : { totalElements: 0 }
      const customers = customersData.status === 'fulfilled' ? customersData.value : { totalElements: 0 }

      setRecentSales(sales.content || [])
      setRecentOrders(orders.content || [])

      // Today's totals from sales list
      const todaySales = (sales.content || []).filter(s =>
        dayjs(s.saleDate).isSame(dayjs(), 'day')
      )
      const todayTotal = todaySales.reduce((sum, s) => sum + Number(s.totalAmount || 0), 0)

      const pendingOrders = (orders.content || []).filter(o => o.status === 'PENDING').length

      setStats({
        todaySales: todayTotal,
        todayTransactions: todaySales.length,
        pendingOrders,
        totalProducts: products.totalElements || 0,
        totalCustomers: customers.totalElements || 0,
      })
    } catch (err) {
      setError('Failed to load dashboard data. ' + (err.message || ''))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDashboard()
  }, [user?.locationId])

  const salesColumns = [
    {
      title: 'Sale #',
      dataIndex: 'saleNumber',
      key: 'saleNumber',
      render: v => <Text code>{v}</Text>,
    },
    {
      title: 'Cashier',
      dataIndex: 'cashierName',
      key: 'cashier',
      render: v => v || '-',
    },
    {
      title: 'Total',
      dataIndex: 'totalAmount',
      key: 'total',
      render: v => (
        <Text strong style={{ color: '#3f8600' }}>
          ${Number(v).toFixed(2)}
        </Text>
      ),
    },
    {
      title: 'Payment',
      dataIndex: 'items',
      key: 'payment',
      render: () => <Tag color="blue">Sale</Tag>,
    },
    {
      title: 'Time',
      dataIndex: 'saleDate',
      key: 'time',
      render: v => dayjs(v).format('HH:mm DD/MM'),
    },
  ]

  const orderColumns = [
    {
      title: 'Order #',
      dataIndex: 'orderNumber',
      key: 'orderNumber',
      render: v => <Text code>{v}</Text>,
    },
    {
      title: 'Customer',
      dataIndex: 'customerName',
      key: 'customer',
      render: v => v || <Text type="secondary">Walk-in</Text>,
    },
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
      render: s => <Tag color={ORDER_STATUS_COLOR[s] || 'default'}>{s}</Tag>,
    },
    {
      title: 'Date',
      dataIndex: 'orderDate',
      key: 'date',
      render: v => dayjs(v).format('HH:mm DD/MM'),
    },
  ]

  return (
    <div>
      {/* Header */}
      <Row justify="space-between" align="middle" style={{ marginBottom: 20 }}>
        <Col>
          <Title level={4} style={{ margin: 0 }}>
            Dashboard
          </Title>
          <Text type="secondary">
            {dayjs().format('dddd, DD MMMM YYYY')} &nbsp;·&nbsp;
            {user?.fullName} &nbsp;·&nbsp;
            <Tag color={isOnline ? 'success' : 'error'} style={{ marginLeft: 4 }}>
              {isOnline ? 'Online' : 'Offline'}
            </Tag>
          </Text>
        </Col>
        <Col>
          <Button icon={<ReloadOutlined />} onClick={fetchDashboard} loading={loading}>
            Refresh
          </Button>
        </Col>
      </Row>

      {error && (
        <Alert message={error} type="warning" showIcon closable style={{ marginBottom: 16 }} />
      )}

      <Spin spinning={loading}>
        {/* Stat Cards */}
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} lg={6}>
            <Card hoverable onClick={() => navigate('/sales')} style={{ cursor: 'pointer' }}>
              <Statistic
                title="Today's Revenue"
                value={stats.todaySales}
                precision={2}
                prefix={<DollarOutlined style={{ color: '#3f8600' }} />}
                valueStyle={{ color: '#3f8600', fontSize: 24 }}
                suffix={
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    &nbsp;{stats.todayTransactions} txn
                  </Text>
                }
              />
            </Card>
          </Col>

          <Col xs={24} sm={12} lg={6}>
            <Card hoverable onClick={() => navigate('/orders')} style={{ cursor: 'pointer' }}>
              <Statistic
                title="Pending Orders"
                value={stats.pendingOrders}
                prefix={<ShoppingCartOutlined style={{ color: '#fa8c16' }} />}
                valueStyle={{ color: stats.pendingOrders > 0 ? '#fa8c16' : '#595959', fontSize: 24 }}
              />
              <Text type="secondary" style={{ fontSize: 12 }}>
                Click to manage orders
              </Text>
            </Card>
          </Col>

          <Col xs={24} sm={12} lg={6}>
            <Card hoverable onClick={() => navigate('/inventory')} style={{ cursor: 'pointer' }}>
              <Statistic
                title="Total Products"
                value={stats.totalProducts}
                prefix={<InboxOutlined style={{ color: '#1677ff' }} />}
                valueStyle={{ color: '#1677ff', fontSize: 24 }}
              />
              <Text type="secondary" style={{ fontSize: 12 }}>
                Active products in catalog
              </Text>
            </Card>
          </Col>

          <Col xs={24} sm={12} lg={6}>
            <Card hoverable onClick={() => navigate('/customers')} style={{ cursor: 'pointer' }}>
              <Statistic
                title="Total Customers"
                value={stats.totalCustomers}
                prefix={<TeamOutlined style={{ color: '#722ed1' }} />}
                valueStyle={{ color: '#722ed1', fontSize: 24 }}
              />
              <Text type="secondary" style={{ fontSize: 12 }}>
                Registered customers
              </Text>
            </Card>
          </Col>
        </Row>

        {/* Quick Actions */}
        <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
          <Col xs={24}>
            <Card title="Quick Actions" size="small">
              <Space wrap>
                <Button type="primary" icon={<ShoppingCartOutlined />} size="large"
                  onClick={() => navigate('/sales')}>
                  New Sale
                </Button>
                <Button icon={<ShoppingCartOutlined />} size="large"
                  onClick={() => navigate('/orders')}>
                  New Order
                </Button>
                <Button icon={<InboxOutlined />} size="large"
                  onClick={() => navigate('/inventory')}>
                  Add Product
                </Button>
                <Button icon={<TeamOutlined />} size="large"
                  onClick={() => navigate('/customers')}>
                  Add Customer
                </Button>
              </Space>
            </Card>
          </Col>
        </Row>

        {/* Charts */}
        <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
          <Col xs={24} lg={14}>
            <Card title="Weekly Sales Revenue" size="small">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={weeklyData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `$${v}`} />
                  <Tooltip formatter={(v) => [`$${v.toFixed(2)}`, 'Revenue']} />
                  <Bar dataKey="sales" fill="#1677ff" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </Col>

          <Col xs={24} lg={10}>
            <Card title="Weekly Orders" size="small">
              <ResponsiveContainer width="100%" height={240}>
                <LineChart data={weeklyData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="orders"
                    stroke="#52c41a"
                    strokeWidth={2}
                    dot={{ r: 4 }}
                    activeDot={{ r: 6 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </Card>
          </Col>
        </Row>

        {/* Recent Activity */}
        <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
          <Col xs={24} lg={12}>
            <Card
              title="Recent Sales"
              size="small"
              extra={
                <Button type="link" size="small" icon={<RightOutlined />}
                  onClick={() => navigate('/sales')}>
                  View All
                </Button>
              }
            >
              <Table
                dataSource={recentSales}
                columns={salesColumns}
                rowKey="id"
                pagination={false}
                size="small"
                locale={{ emptyText: 'No sales yet today' }}
              />
            </Card>
          </Col>

          <Col xs={24} lg={12}>
            <Card
              title="Recent Orders"
              size="small"
              extra={
                <Button type="link" size="small" icon={<RightOutlined />}
                  onClick={() => navigate('/orders')}>
                  View All
                </Button>
              }
            >
              <Table
                dataSource={recentOrders}
                columns={orderColumns}
                rowKey="id"
                pagination={false}
                size="small"
                locale={{ emptyText: 'No orders yet' }}
              />
            </Card>
          </Col>
        </Row>

        {/* System Info */}
        <Row gutter={[16, 16]} style={{ marginTop: 16 }}>
          <Col xs={24}>
            <Card size="small" style={{ background: '#fafafa' }}>
              <Row gutter={32}>
                <Col>
                  <Text type="secondary">System: </Text>
                  <Text strong>POS 2 Ways v1.0.0</Text>
                </Col>
                <Col>
                  <Text type="secondary">Mode: </Text>
                  <Tag color={isOnline ? 'success' : 'warning'}>
                    {isOnline ? 'Online' : 'Offline Mode'}
                  </Tag>
                </Col>
                <Col>
                  <Text type="secondary">User: </Text>
                  <Text strong>{user?.fullName}</Text>
                  <Tag style={{ marginLeft: 8 }} color="blue">{user?.role}</Tag>
                </Col>
                <Col>
                  <Text type="secondary">Last updated: </Text>
                  <Text>{dayjs().format('HH:mm:ss')}</Text>
                </Col>
              </Row>
            </Card>
          </Col>
        </Row>
      </Spin>
    </div>
  )
}

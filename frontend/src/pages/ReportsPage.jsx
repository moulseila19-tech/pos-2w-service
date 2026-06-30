import React, { useState } from 'react'
import { Tabs, DatePicker, Button, Table, Typography, Space, Tag, Card, Row, Col, Statistic, message } from 'antd'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import axios from 'axios'
import dayjs from 'dayjs'
import { useAuth } from '../context/AuthContext.jsx'

const { RangePicker } = DatePicker
const { Title } = Typography

const presets = [
  { label: 'Today', value: [dayjs(), dayjs()] },
  { label: 'This Week', value: [dayjs().startOf('week'), dayjs()] },
  { label: 'This Month', value: [dayjs().startOf('month'), dayjs()] },
  { label: 'Last Month', value: [dayjs().subtract(1, 'month').startOf('month'), dayjs().subtract(1, 'month').endOf('month')] },
]

function useReport(path, buildParams) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const load = async (dates) => {
    setLoading(true)
    const token = localStorage.getItem('accessToken')
    try {
      const res = await axios.get(path, {
        params: buildParams(dates),
        headers: { Authorization: `Bearer ${token}` },
      })
      setData(res.data)
    } catch { message.error('Failed to load report') }
    finally { setLoading(false) }
  }
  return { data, loading, load }
}

function DateRangePanel({ children, onRun, loading }) {
  const [dates, setDates] = useState([dayjs().startOf('month'), dayjs()])
  return (
    <div>
      <Space style={{ marginBottom: 16 }}>
        <RangePicker value={dates} onChange={setDates} presets={presets} allowClear={false} />
        <Button type="primary" onClick={() => onRun(dates)} loading={loading}>Run</Button>
      </Space>
      {children}
    </div>
  )
}

export default function ReportsPage() {
  const { user } = useAuth()
  const locationId = user?.locationId || 1

  const salesReport = useReport('/api/v1/reports/sales', ([from, to]) => ({
    locationId, from: from.format('YYYY-MM-DD'), to: to.format('YYYY-MM-DD'),
  }))

  const topProducts = useReport('/api/v1/reports/top-products', ([from, to]) => ({
    locationId, from: from.format('YYYY-MM-DD'), to: to.format('YYYY-MM-DD'), limit: 20,
  }))

  const staffRevenue = useReport('/api/v1/reports/staff-revenue', ([from, to]) => ({
    locationId, from: from.format('YYYY-MM-DD'), to: to.format('YYYY-MM-DD'),
  }))

  const lowStock = useReport('/api/v1/reports/low-stock', () => ({}))

  const productCols = [
    { title: '#', render: (_, __, i) => i + 1, width: 40 },
    { title: 'Service / Product', dataIndex: 'productName' },
    { title: 'Qty Sold', dataIndex: 'totalQuantity' },
    { title: 'Revenue', dataIndex: 'totalRevenue', render: v => `$${Number(v).toFixed(2)}` },
  ]

  const staffCols = [
    { title: 'Staff', dataIndex: 'staffName' },
    { title: 'Sales', dataIndex: 'saleCount' },
    { title: 'Revenue', dataIndex: 'totalRevenue', render: v => `$${Number(v).toFixed(2)}` },
  ]

  const lowStockCols = [
    { title: 'Product', dataIndex: 'productName' },
    { title: 'Location', dataIndex: 'locationName' },
    { title: 'On Hand', dataIndex: 'quantityOnHand', render: v => <Tag color="red">{v}</Tag> },
    { title: 'Reorder Point', dataIndex: 'reorderPoint' },
    { title: 'Reorder Qty', dataIndex: 'reorderQuantity' },
  ]

  return (
    <div style={{ padding: 24 }}>
      <Title level={4} style={{ marginBottom: 16 }}>Reports</Title>
      <Tabs defaultActiveKey="sales" items={[
        {
          key: 'sales',
          label: 'Sales Summary',
          children: (
            <DateRangePanel onRun={salesReport.load} loading={salesReport.loading}>
              {salesReport.data && (
                <Row gutter={[16, 16]}>
                  <Col xs={24} sm={12}>
                    <Card>
                      <Statistic title="Total Revenue" value={Number(salesReport.data.totalRevenue)}
                        precision={2} prefix="$" valueStyle={{ color: '#3f8600' }} />
                    </Card>
                  </Col>
                  <Col xs={24} sm={12}>
                    <Card>
                      <Statistic title="Transactions" value={salesReport.data.transactionCount} />
                    </Card>
                  </Col>
                  <Col xs={24}>
                    <Card title="Revenue">
                      <ResponsiveContainer width="100%" height={200}>
                        <BarChart data={[{ name: 'Period', revenue: Number(salesReport.data.totalRevenue) }]}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="name" /><YAxis />
                          <Tooltip formatter={v => `$${Number(v).toFixed(2)}`} />
                          <Bar dataKey="revenue" fill="#1677ff" name="Revenue" />
                        </BarChart>
                      </ResponsiveContainer>
                    </Card>
                  </Col>
                </Row>
              )}
            </DateRangePanel>
          ),
        },
        {
          key: 'top-products',
          label: 'Best Sellers',
          children: (
            <DateRangePanel onRun={topProducts.load} loading={topProducts.loading}>
              <Table rowKey="productId" dataSource={topProducts.data || []}
                columns={productCols} loading={topProducts.loading} pagination={false} />
            </DateRangePanel>
          ),
        },
        {
          key: 'staff',
          label: 'Staff Revenue',
          children: (
            <DateRangePanel onRun={staffRevenue.load} loading={staffRevenue.loading}>
              <Table rowKey="userId" dataSource={staffRevenue.data || []}
                columns={staffCols} loading={staffRevenue.loading} pagination={false} />
            </DateRangePanel>
          ),
        },
        {
          key: 'low-stock',
          label: 'Low Stock',
          children: (
            <div>
              <Button type="primary" style={{ marginBottom: 16 }}
                onClick={() => lowStock.load([])} loading={lowStock.loading}>
                Check Now
              </Button>
              <Table rowKey={(r) => `${r.productId}-${r.locationId}`}
                dataSource={lowStock.data || []} columns={lowStockCols}
                pagination={false} loading={lowStock.loading} />
            </div>
          ),
        },
      ]} />
    </div>
  )
}

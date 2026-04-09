import React, { useState } from 'react'
import { Card, DatePicker, Button, Row, Col, Statistic, Typography, message } from 'antd'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { reportService } from '../services/reportService.js'
import { useAuth } from '../context/AuthContext.jsx'
import dayjs from 'dayjs'

const { Title } = Typography
const { RangePicker } = DatePicker

export default function ReportsPage() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(false)
  const [report, setReport] = useState(null)
  const [dates, setDates] = useState([dayjs().startOf('month'), dayjs()])

  const fetchReport = async () => {
    if (!user?.locationId || !dates || dates.length < 2) return
    setLoading(true)
    try {
      const data = await reportService.getSalesReport(
        user.locationId,
        dates[0].format('YYYY-MM-DD'),
        dates[1].format('YYYY-MM-DD')
      )
      setReport(data)
    } catch {
      message.error('Failed to load report')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div>
      <Card
        title={<Title level={4} style={{ margin: 0 }}>Sales Report</Title>}
        style={{ marginBottom: 16 }}
      >
        <Row gutter={16} align="middle">
          <Col>
            <RangePicker
              value={dates}
              onChange={d => setDates(d)}
              format="DD/MM/YYYY"
            />
          </Col>
          <Col>
            <Button type="primary" loading={loading} onClick={fetchReport}>
              Generate Report
            </Button>
          </Col>
        </Row>
      </Card>

      {report && (
        <>
          <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
            <Col xs={24} sm={12}>
              <Card>
                <Statistic
                  title="Total Revenue"
                  value={Number(report.totalRevenue)}
                  precision={2}
                  prefix="$"
                  valueStyle={{ color: '#3f8600' }}
                />
              </Card>
            </Col>
            <Col xs={24} sm={12}>
              <Card>
                <Statistic
                  title="Transactions"
                  value={report.transactionCount}
                />
              </Card>
            </Col>
          </Row>

          <Card title="Revenue Overview">
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={[{ name: 'Period', revenue: Number(report.totalRevenue) }]}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip formatter={v => `$${v.toFixed(2)}`} />
                <Bar dataKey="revenue" fill="#1677ff" name="Revenue" />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </>
      )}
    </div>
  )
}

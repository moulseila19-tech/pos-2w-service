import React from 'react'
import { Row, Col, Card, Statistic, Typography } from 'antd'
import {
  ShoppingCartOutlined,
  OrderedListOutlined,
  TeamOutlined,
  DollarOutlined,
} from '@ant-design/icons'
import { useAuth } from '../context/AuthContext.jsx'

const { Title } = Typography

export default function HomePage() {
  const { user } = useAuth()

  return (
    <div>
      <Title level={4} style={{ marginBottom: 24 }}>
        Welcome back, {user?.fullName || user?.username}
      </Title>

      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="Today's Sales"
              value={0}
              prefix={<DollarOutlined />}
              precision={2}
              valueStyle={{ color: '#3f8600' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="Transactions"
              value={0}
              prefix={<ShoppingCartOutlined />}
              valueStyle={{ color: '#1677ff' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="Pending Orders"
              value={0}
              prefix={<OrderedListOutlined />}
              valueStyle={{ color: '#cf1322' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <Card>
            <Statistic
              title="Customers"
              value={0}
              prefix={<TeamOutlined />}
            />
          </Card>
        </Col>
      </Row>
    </div>
  )
}

import React, { useState, useEffect } from 'react'
import {
  Table, Card, Button, Input, Typography, Modal, Form, message, Space
} from 'antd'
import { PlusOutlined, EditOutlined } from '@ant-design/icons'
import { customerService } from '../services/customerService.js'

const { Title } = Typography
const { Search } = Input

export default function CustomersPage() {
  const [customers, setCustomers] = useState([])
  const [loading, setLoading] = useState(false)
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10, total: 0 })
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)

  const fetchCustomers = async (page = 0, q = search) => {
    setLoading(true)
    try {
      const data = await customerService.getAll({ search: q || undefined, page, size: pagination.pageSize })
      setCustomers(data.content || [])
      setPagination(p => ({ ...p, total: data.totalElements, current: page + 1 }))
    } catch {
      message.error('Failed to load customers')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchCustomers() }, [])

  const openModal = (customer = null) => {
    setEditing(customer)
    form.setFieldsValue(customer || {})
    setModalOpen(true)
  }

  const handleSave = async (values) => {
    setSaving(true)
    try {
      if (editing) {
        await customerService.update(editing.id, values)
        message.success('Customer updated')
      } else {
        await customerService.create(values)
        message.success('Customer created')
      }
      setModalOpen(false)
      fetchCustomers(pagination.current - 1)
    } catch (err) {
      message.error(err.response?.data?.message || 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const columns = [
    { title: 'Code', dataIndex: 'customerCode', key: 'code', width: 100 },
    { title: 'Name', dataIndex: 'fullName', key: 'name' },
    { title: 'Email', dataIndex: 'email', key: 'email', render: v => v || '-' },
    { title: 'Phone', dataIndex: 'phone', key: 'phone', render: v => v || '-' },
    { title: 'Points', dataIndex: 'loyaltyPoints', key: 'points' },
    {
      title: 'Credit',
      dataIndex: 'storeCredit',
      key: 'credit',
      render: v => `$${Number(v).toFixed(2)}`,
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_, r) => (
        <Button size="small" icon={<EditOutlined />} onClick={() => openModal(r)} />
      ),
    },
  ]

  return (
    <>
      <Card
        title={<Title level={4} style={{ margin: 0 }}>Customers</Title>}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal()}>
            Add Customer
          </Button>
        }
      >
        <Search
          placeholder="Search customers..."
          allowClear
          style={{ marginBottom: 16, maxWidth: 300 }}
          onSearch={q => { setSearch(q); fetchCustomers(0, q) }}
        />
        <Table
          dataSource={customers}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{ ...pagination, onChange: page => fetchCustomers(page - 1) }}
        />
      </Card>

      <Modal
        title={editing ? 'Edit Customer' : 'Add Customer'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saving}
      >
        <Form form={form} layout="vertical" onFinish={handleSave}>
          <Form.Item name="fullName" label="Full Name" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="email" label="Email" rules={[{ type: 'email' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="phone" label="Phone">
            <Input />
          </Form.Item>
          <Form.Item name="address" label="Address">
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}

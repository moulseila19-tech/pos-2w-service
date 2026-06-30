import React, { useState, useEffect } from 'react'
import {
  Table, Card, Button, Space, Input, Typography, Tag,
  Modal, Form, InputNumber, Select, Switch, message
} from 'antd'
import { PlusOutlined, EditOutlined, DeleteOutlined, SearchOutlined } from '@ant-design/icons'
import { productService } from '../services/productService.js'

const { Title } = Typography
const { Search } = Input

export default function InventoryPage() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(false)
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10, total: 0 })
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)

  const fetchProducts = async (page = 0, q = search) => {
    setLoading(true)
    try {
      const data = await productService.getAll({ search: q || undefined, page, size: pagination.pageSize })
      setProducts(data.content || [])
      setPagination(p => ({ ...p, total: data.totalElements, current: page + 1 }))
    } catch {
      message.error('Failed to load products')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchProducts() }, [])

  const openModal = (product = null) => {
    setEditing(product)
    form.setFieldsValue(product ? {
      ...product,
      unitPrice: Number(product.unitPrice),
      costPrice: Number(product.costPrice),
    } : { unitPrice: 0, costPrice: 0, isActive: true })
    setModalOpen(true)
  }

  const handleSave = async (values) => {
    setSaving(true)
    try {
      if (editing) {
        await productService.update(editing.id, values)
        message.success('Product updated')
      } else {
        await productService.create(values)
        message.success('Product created')
      }
      setModalOpen(false)
      fetchProducts(pagination.current - 1)
    } catch (err) {
      message.error(err.response?.data?.message || 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    try {
      await productService.delete(id)
      message.success('Product deactivated')
      fetchProducts(pagination.current - 1)
    } catch {
      message.error('Delete failed')
    }
  }

  const columns = [
    { title: 'SKU', dataIndex: 'sku', key: 'sku', width: 100 },
    { title: 'Name', dataIndex: 'name', key: 'name' },
    {
      title: 'Type',
      dataIndex: 'serviceType',
      key: 'serviceType',
      width: 100,
      render: t => t === 'SERVICE' ? <Tag color="blue">Service</Tag> : <Tag>Product</Tag>,
    },
    { title: 'Category', dataIndex: 'categoryName', key: 'category', render: v => v || '-' },
    { title: 'Price', dataIndex: 'unitPrice', key: 'price', render: v => `$${Number(v).toFixed(2)}` },
    { title: 'Cost', dataIndex: 'costPrice', key: 'cost', render: v => `$${Number(v).toFixed(2)}` },
    {
      title: 'Status',
      dataIndex: 'isActive',
      key: 'status',
      render: v => <Tag color={v ? 'green' : 'red'}>{v ? 'Active' : 'Inactive'}</Tag>,
    },
    {
      title: 'Actions',
      key: 'actions',
      render: (_, r) => (
        <Space>
          <Button size="small" icon={<EditOutlined />} onClick={() => openModal(r)} />
          <Button size="small" danger icon={<DeleteOutlined />}
            onClick={() => Modal.confirm({
              title: 'Deactivate product?',
              onOk: () => handleDelete(r.id),
            })} />
        </Space>
      ),
    },
  ]

  return (
    <>
      <Card
        title={<Title level={4} style={{ margin: 0 }}>Inventory</Title>}
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal()}>
            Add Product
          </Button>
        }
      >
        <Search
          placeholder="Search products..."
          allowClear
          style={{ marginBottom: 16, maxWidth: 300 }}
          onSearch={q => { setSearch(q); fetchProducts(0, q) }}
        />
        <Table
          dataSource={products}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{ ...pagination, onChange: page => fetchProducts(page - 1) }}
        />
      </Card>

      <Modal
        title={editing ? 'Edit Product' : 'Add Product'}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        confirmLoading={saving}
        destroyOnClose
        width={520}
      >
        <Form form={form} layout="vertical" onFinish={handleSave}>
          <Form.Item name="sku" label="SKU" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="barcode" label="Barcode">
            <Input />
          </Form.Item>
          <Form.Item name="name" label="Name" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item name="serviceType" label="Type" initialValue="PRODUCT">
            <Select>
              <Select.Option value="PRODUCT">Physical Product</Select.Option>
              <Select.Option value="SERVICE">Spa Service</Select.Option>
            </Select>
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(prev, cur) => prev.serviceType !== cur.serviceType}>
            {({ getFieldValue }) =>
              getFieldValue('serviceType') === 'SERVICE' ? (
                <Form.Item name="durationMinutes" label="Duration (minutes)">
                  <InputNumber min={5} max={480} step={5} style={{ width: '100%' }} />
                </Form.Item>
              ) : null
            }
          </Form.Item>
          <Form.Item name="isAddOn" label="Add-on Service" valuePropName="checked" initialValue={false}>
            <Switch />
          </Form.Item>
          <Form.Item name="unitPrice" label="Selling Price" rules={[{ required: true }]}>
            <InputNumber min={0} prefix="$" style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="costPrice" label="Cost Price">
            <InputNumber min={0} prefix="$" style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="isActive" label="Active">
            <Select options={[{ value: true, label: 'Yes' }, { value: false, label: 'No' }]} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}

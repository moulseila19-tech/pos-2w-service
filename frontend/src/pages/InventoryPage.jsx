import React, { useState, useEffect } from 'react'
import {
  Table, Card, Button, Space, Input, Typography, Tag,
  Modal, Form, InputNumber, Select, message, Upload, Image, Avatar
} from 'antd'
import {
  PlusOutlined, EditOutlined, DeleteOutlined,
  UploadOutlined, PictureOutlined
} from '@ant-design/icons'
import { productService } from '../services/productService.js'

const { Title, Text } = Typography
const { Search } = Input

const PLACEHOLDER = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjQiIGhlaWdodD0iNjQiIHZpZXdCb3g9IjAgMCA2NCA2NCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48cmVjdCB3aWR0aD0iNjQiIGhlaWdodD0iNjQiIGZpbGw9IiNmMGYwZjAiLz48dGV4dCB4PSI1MCUiIHk9IjUwJSIgZG9taW5hbnQtYmFzZWxpbmU9Im1pZGRsZSIgdGV4dC1hbmNob3I9Im1pZGRsZSIgZmlsbD0iI2JmYmZiZiIgZm9udC1zaXplPSIxMCI+Tm8gSW1hZ2U8L3RleHQ+PC9zdmc+'

export default function InventoryPage() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(false)
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10, total: 0 })
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form] = Form.useForm()
  const [saving, setSaving] = useState(false)
  const [pendingFile, setPendingFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)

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
    setPendingFile(null)
    setPreviewUrl(product?.imageUrl || null)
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
      let saved
      if (editing) {
        // Preserve existing imageUrl so it isn't cleared by the update call.
        // The uploadImage call below will overwrite it if a new file was chosen.
        const payload = { ...values, imageUrl: editing.imageUrl || null }
        saved = await productService.update(editing.id, payload)
        message.success('Product updated')
      } else {
        saved = await productService.create(values)
        message.success('Product created')
      }

      // Upload image if a file was selected
      if (pendingFile) {
        try {
          await productService.uploadImage(saved.id, pendingFile)
        } catch {
          message.warning('Product saved but image upload failed')
        }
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

  const beforeUpload = (file) => {
    const allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
    if (!allowed.includes(file.type)) {
      message.error('Only JPEG, PNG, GIF, WebP images are allowed')
      return Upload.LIST_IGNORE
    }
    if (file.size > 5 * 1024 * 1024) {
      message.error('Image must be smaller than 5MB')
      return Upload.LIST_IGNORE
    }
    setPendingFile(file)
    setPreviewUrl(URL.createObjectURL(file))
    return false // prevent auto-upload
  }

  const columns = [
    {
      title: 'Image',
      dataIndex: 'imageUrl',
      key: 'image',
      width: 72,
      render: (url) =>
        url ? (
          <Image
            src={url}
            alt="product"
            width={48}
            height={48}
            style={{ objectFit: 'cover', borderRadius: 6 }}
            fallback={PLACEHOLDER}
            preview={{ mask: false }}
          />
        ) : (
          <Avatar shape="square" size={48} icon={<PictureOutlined />}
            style={{ background: '#f5f5f5', color: '#bfbfbf' }} />
        ),
    },
    { title: 'SKU', dataIndex: 'sku', key: 'sku', width: 110 },
    { title: 'Name', dataIndex: 'name', key: 'name' },
    { title: 'Category', dataIndex: 'categoryName', key: 'category', render: v => v || '-', width: 140 },
    {
      title: 'Price',
      dataIndex: 'unitPrice',
      key: 'price',
      width: 100,
      render: v => `฿${Number(v).toLocaleString('th-TH', { minimumFractionDigits: 2 })}`,
    },
    {
      title: 'Cost',
      dataIndex: 'costPrice',
      key: 'cost',
      width: 100,
      render: v => `฿${Number(v).toLocaleString('th-TH', { minimumFractionDigits: 2 })}`,
    },
    {
      title: 'Status',
      dataIndex: 'isActive',
      key: 'status',
      width: 90,
      render: v => <Tag color={v ? 'green' : 'red'}>{v ? 'Active' : 'Inactive'}</Tag>,
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 100,
      render: (_, r) => (
        <Space>
          <Button size="small" icon={<EditOutlined />} onClick={() => openModal(r)} />
          <Button size="small" danger icon={<DeleteOutlined />}
            onClick={() => Modal.confirm({
              title: 'Deactivate this product?',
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
          placeholder="Search by name or SKU..."
          allowClear
          style={{ marginBottom: 16, maxWidth: 320 }}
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
        onCancel={() => { setModalOpen(false); setPendingFile(null); setPreviewUrl(null) }}
        onOk={() => form.submit()}
        confirmLoading={saving}
        width={560}
      >
        <Form form={form} layout="vertical" onFinish={handleSave}>
          {/* Image upload section */}
          <Form.Item label="Product Image">
            <Space align="start">
              {previewUrl ? (
                <Image
                  src={previewUrl}
                  alt="preview"
                  width={80}
                  height={80}
                  style={{ objectFit: 'cover', borderRadius: 8, border: '1px solid #d9d9d9' }}
                  fallback={PLACEHOLDER}
                />
              ) : (
                <Avatar shape="square" size={80} icon={<PictureOutlined />}
                  style={{ background: '#f5f5f5', color: '#bfbfbf', fontSize: 28 }} />
              )}
              <Space direction="vertical" size={4}>
                <Upload
                  accept="image/jpeg,image/png,image/gif,image/webp"
                  showUploadList={false}
                  beforeUpload={beforeUpload}
                >
                  <Button icon={<UploadOutlined />}>
                    {previewUrl ? 'Change Image' : 'Upload Image'}
                  </Button>
                </Upload>
                {pendingFile && (
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    {pendingFile.name} ({(pendingFile.size / 1024).toFixed(0)} KB)
                  </Text>
                )}
                <Text type="secondary" style={{ fontSize: 12 }}>
                  JPEG, PNG, GIF, WebP · max 5MB
                </Text>
              </Space>
            </Space>
          </Form.Item>

          <Form.Item name="sku" label="SKU" rules={[{ required: true, message: 'SKU is required' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="barcode" label="Barcode">
            <Input />
          </Form.Item>
          <Form.Item name="name" label="Name" rules={[{ required: true, message: 'Name is required' }]}>
            <Input />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item name="unitPrice" label="Selling Price" rules={[{ required: true }]}>
            <InputNumber min={0} prefix="฿" style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="costPrice" label="Cost Price" rules={[{ required: true, message: 'Cost price is required' }]}>
            <InputNumber min={0} prefix="฿" style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="isActive" label="Active">
            <Select options={[{ value: true, label: 'Yes' }, { value: false, label: 'No' }]} />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}

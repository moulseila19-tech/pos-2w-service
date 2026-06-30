import { useState, useEffect } from 'react';
import { Table, Button, Modal, Form, Input, InputNumber, Typography, Tag, message } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import axios from 'axios';

const { Title } = Typography;

export default function PackagesPage() {
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    const token = localStorage.getItem('accessToken');
    try {
      const res = await axios.get('/api/v1/packages?size=100', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setPackages(res.data.content || []);
    } catch {
      message.error('Failed to load packages');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async (values) => {
    setSaving(true);
    const token = localStorage.getItem('accessToken');
    try {
      await axios.post('/api/v1/packages', values, {
        headers: { Authorization: `Bearer ${token}` },
      });
      message.success('Package created');
      form.resetFields();
      setModalOpen(false);
      load();
    } catch {
      message.error('Failed to create package');
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    { title: 'Name', dataIndex: 'name' },
    {
      title: 'Sessions',
      dataIndex: 'sessionsIncluded',
      render: (v, r) => `${v}${r.bonusSessions > 0 ? ` + ${r.bonusSessions} bonus` : ''}`,
    },
    { title: 'Price', dataIndex: 'price', render: v => `$${v}` },
    { title: 'Validity', dataIndex: 'validityDays', render: v => v ? `${v} days` : 'No expiry' },
    {
      title: 'Status',
      dataIndex: 'isActive',
      render: v => <Tag color={v ? 'green' : 'default'}>{v ? 'Active' : 'Inactive'}</Tag>,
    },
  ];

  return (
    <div style={{ padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>Service Packages</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
          New Package
        </Button>
      </div>
      <Table rowKey="id" dataSource={packages} columns={columns} loading={loading} />
      <Modal title="New Package" open={modalOpen} onCancel={() => setModalOpen(false)}
        footer={null} destroyOnClose>
        <Form form={form} layout="vertical" onFinish={handleCreate}>
          <Form.Item name="name" label="Package Name" rules={[{ required: true }]}>
            <Input />
          </Form.Item>
          <Form.Item name="sessionsIncluded" label="Sessions Included" rules={[{ required: true }]}>
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="bonusSessions" label="Bonus Sessions" initialValue={0}>
            <InputNumber min={0} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="price" label="Price (USD)" rules={[{ required: true }]}>
            <InputNumber min={0} precision={2} prefix="$" style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="validityDays" label="Validity (days, leave blank = no expiry)">
            <InputNumber min={1} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="description" label="Description">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" loading={saving} block>Create</Button>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}

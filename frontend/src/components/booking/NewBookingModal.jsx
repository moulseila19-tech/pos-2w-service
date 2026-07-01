import { useState, useEffect } from 'react';
import { Modal, Form, Select, DatePicker, TimePicker, Input, Button, message } from 'antd';
import axios from 'axios';
import dayjs from 'dayjs';

export default function NewBookingModal({ open, locationId, onClose, onCreated }) {
  const [form] = Form.useForm();
  const [services, setServices] = useState([]);
  const [therapists, setTherapists] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    const token = localStorage.getItem('accessToken');
    const headers = { Authorization: `Bearer ${token}` };

    Promise.all([
      axios.get('/api/v1/products?size=200', { headers }),
      axios.get('/api/v1/users?role=THERAPIST&size=100', { headers }).catch(() => ({ data: { content: [] } })),
      axios.get('/api/v1/customers?size=200', { headers }),
    ]).then(([prodRes, therapistRes, custRes]) => {
      setServices((prodRes.data.content || []).filter(p => p.serviceType === 'SERVICE'));
      setTherapists(therapistRes.data.content || []);
      setCustomers(custRes.data.content || []);
    });
  }, [open]);

  const handleSubmit = async (values) => {
    setLoading(true);
    try {
      const token = localStorage.getItem('accessToken');
      const startTime = values.date.format('YYYY-MM-DD') + 'T' + values.time.format('HH:mm:ss');
      await axios.post('/api/v1/bookings', {
        locationId,
        productId: values.productId,
        therapistId: values.therapistId || null,
        customerId: values.customerId || null,
        startTime,
        notes: values.notes,
      }, { headers: { Authorization: `Bearer ${token}` } });
      message.success('Booking created');
      form.resetFields();
      onCreated();
      onClose();
    } catch (err) {
      message.error(err.response?.data?.message || 'Failed to create booking');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal title="New Booking" open={open} onCancel={onClose} footer={null} destroyOnHidden width={480}>
      <Form form={form} layout="vertical" onFinish={handleSubmit}>
        <Form.Item name="productId" label="Service" rules={[{ required: true }]}>
          <Select placeholder="Select service" showSearch
            filterOption={(input, opt) => opt.label.toLowerCase().includes(input.toLowerCase())}
            options={services.map(s => ({ value: s.id, label: `${s.name} (${s.durationMinutes} min)` }))} />
        </Form.Item>
        <Form.Item name="therapistId" label="Therapist (optional)">
          <Select placeholder="Assign later" allowClear
            options={therapists.map(t => ({ value: t.id, label: t.fullName }))} />
        </Form.Item>
        <Form.Item name="customerId" label="Customer (optional)">
          <Select placeholder="Walk-in" allowClear showSearch
            filterOption={(input, opt) => opt.label.toLowerCase().includes(input.toLowerCase())}
            options={customers.map(c => ({ value: c.id, label: `${c.fullName} ${c.phone || ''}` }))} />
        </Form.Item>
        <Form.Item name="date" label="Date" rules={[{ required: true }]}
          initialValue={dayjs()}>
          <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" />
        </Form.Item>
        <Form.Item name="time" label="Start Time" rules={[{ required: true }]}>
          <TimePicker style={{ width: '100%' }} format="HH:mm" minuteStep={15} />
        </Form.Item>
        <Form.Item name="notes" label="Notes">
          <Input.TextArea rows={2} />
        </Form.Item>
        <Form.Item>
          <Button type="primary" htmlType="submit" loading={loading} block>Create Booking</Button>
        </Form.Item>
      </Form>
    </Modal>
  );
}

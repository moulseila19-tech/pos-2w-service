import { useState, useEffect, useCallback } from 'react';
import { Table, Button, Tag, DatePicker, Space, Typography, Dropdown, message } from 'antd';
import { PlusOutlined, MoreOutlined } from '@ant-design/icons';
import axios from 'axios';
import dayjs from 'dayjs';
import NewBookingModal from '../components/booking/NewBookingModal.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const { Title } = Typography;

const STATUS_COLORS = {
  SCHEDULED: 'blue',
  IN_PROGRESS: 'orange',
  COMPLETED: 'green',
  CANCELLED: 'red',
  NO_SHOW: 'default',
};

export default function BookingsPage() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(false);
  const [date, setDate] = useState(dayjs());
  const [modalOpen, setModalOpen] = useState(false);
  const { user } = useAuth();
  const locationId = user?.locationId || 1;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await axios.get('/api/v1/bookings', {
        params: { locationId, date: date.format('YYYY-MM-DD'), size: 100 },
        headers: { Authorization: `Bearer ${token}` },
      });
      setBookings(res.data.content || []);
    } catch {
      message.error('Failed to load bookings');
    } finally {
      setLoading(false);
    }
  }, [date, locationId]);

  useEffect(() => { load(); }, [load]);

  const updateStatus = async (id, status) => {
    try {
      const token = localStorage.getItem('accessToken');
      await axios.patch(`/api/v1/bookings/${id}/status`,
        { status }, { headers: { Authorization: `Bearer ${token}` } });
      load();
    } catch {
      message.error('Failed to update status');
    }
  };

  const columns = [
    { title: 'Booking #', dataIndex: 'bookingNumber', width: 160 },
    { title: 'Customer', dataIndex: 'customerName', render: v => v || 'Walk-in' },
    { title: 'Service', dataIndex: 'productName' },
    { title: 'Therapist', dataIndex: 'therapistName', render: v => v || '—' },
    {
      title: 'Time',
      render: (_, r) =>
        `${dayjs(r.startTime).format('HH:mm')} – ${dayjs(r.endTime).format('HH:mm')}`,
    },
    {
      title: 'Status',
      dataIndex: 'status',
      render: s => <Tag color={STATUS_COLORS[s] || 'default'}>{s}</Tag>,
    },
    {
      title: 'Actions',
      render: (_, r) => (
        <Dropdown menu={{
          items: ['IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW']
            .filter(s => s !== r.status)
            .map(s => ({ key: s, label: s, onClick: () => updateStatus(r.id, s) })),
        }}>
          <Button icon={<MoreOutlined />} size="small" />
        </Dropdown>
      ),
    },
  ];

  return (
    <div style={{ padding: 24 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <Title level={4} style={{ margin: 0 }}>Bookings</Title>
        <Space>
          <DatePicker value={date} onChange={setDate} allowClear={false} />
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
            New Booking
          </Button>
        </Space>
      </div>
      <Table
        rowKey="id"
        dataSource={bookings}
        columns={columns}
        loading={loading}
        pagination={false}
      />
      <NewBookingModal
        open={modalOpen}
        locationId={locationId}
        onClose={() => setModalOpen(false)}
        onCreated={load}
      />
    </div>
  );
}

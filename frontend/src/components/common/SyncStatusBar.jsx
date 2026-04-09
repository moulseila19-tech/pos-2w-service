import React from 'react'
import { Badge, Space, Tag, Tooltip } from 'antd'
import { SyncOutlined, WifiOutlined, DisconnectOutlined } from '@ant-design/icons'
import { useSync } from '../../context/SyncContext.jsx'

export default function SyncStatusBar() {
  const { isOnline, pendingCount, isSyncing, syncPendingItems } = useSync()

  return (
    <Space size="small">
      {isOnline ? (
        <Tag icon={<WifiOutlined />} color="success">Online</Tag>
      ) : (
        <Tag icon={<DisconnectOutlined />} color="error">Offline</Tag>
      )}
      {pendingCount > 0 && (
        <Tooltip title={`${pendingCount} operations pending sync`}>
          <Badge count={pendingCount} size="small">
            <Tag
              icon={<SyncOutlined spin={isSyncing} />}
              color="warning"
              style={{ cursor: isOnline ? 'pointer' : 'default' }}
              onClick={isOnline ? syncPendingItems : undefined}
            >
              Pending
            </Tag>
          </Badge>
        </Tooltip>
      )}
    </Space>
  )
}

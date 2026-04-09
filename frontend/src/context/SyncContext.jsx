import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { syncService } from '../services/syncService.js'
import { db } from '../offline/db.js'

const SyncContext = createContext(null)

export function SyncProvider({ children }) {
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const [pendingCount, setPendingCount] = useState(0)
  const [isSyncing, setIsSyncing] = useState(false)

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      syncPendingItems()
    }
    const handleOffline = () => setIsOnline(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  useEffect(() => {
    const interval = setInterval(updatePendingCount, 10000)
    updatePendingCount()
    return () => clearInterval(interval)
  }, [])

  const updatePendingCount = async () => {
    const count = await db.syncQueue.count()
    setPendingCount(count)
  }

  const syncPendingItems = useCallback(async () => {
    if (isSyncing) return
    setIsSyncing(true)
    try {
      const items = await db.syncQueue.toArray()
      if (items.length === 0) return
      await syncService.processBatch({ items })
      await db.syncQueue.clear()
      setPendingCount(0)
    } catch (err) {
      console.error('Sync failed:', err)
    } finally {
      setIsSyncing(false)
    }
  }, [isSyncing])

  const queueOperation = useCallback(async (entityType, operation, payload) => {
    await db.syncQueue.add({
      entityType,
      operation,
      payload,
      createdAt: new Date().toISOString(),
      status: 'PENDING',
    })
    setPendingCount(c => c + 1)
  }, [])

  return (
    <SyncContext.Provider value={{ isOnline, pendingCount, isSyncing, queueOperation, syncPendingItems }}>
      {children}
    </SyncContext.Provider>
  )
}

export function useSync() {
  const ctx = useContext(SyncContext)
  if (!ctx) throw new Error('useSync must be used within SyncProvider')
  return ctx
}

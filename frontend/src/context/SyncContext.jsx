import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { syncService } from '../services/syncService.js'
import { db } from '../offline/db.js'

const SyncContext = createContext(null)

export function SyncProvider({ children }) {
  const [isOnline, setIsOnline] = useState(navigator.onLine)
  const [pendingCount, setPendingCount] = useState(0)
  const [isSyncing, setIsSyncing] = useState(false)
  const isSyncingRef = useRef(false)

  const updatePendingCount = async () => {
    try {
      const count = await db.syncQueue.count()
      setPendingCount(count)
    } catch {
      // ignore db errors
    }
  }

  const syncPendingItems = useCallback(async () => {
    if (isSyncingRef.current) return
    isSyncingRef.current = true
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
      isSyncingRef.current = false
      setIsSyncing(false)
    }
  }, [])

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
  }, [syncPendingItems])

  useEffect(() => {
    updatePendingCount()
    const interval = setInterval(updatePendingCount, 30000)
    return () => clearInterval(interval)
  }, [])

  const queueOperation = useCallback(async (entityType, operation, payload) => {
    try {
      await db.syncQueue.add({
        entityType,
        operation,
        payload,
        createdAt: new Date().toISOString(),
        status: 'PENDING',
      })
      setPendingCount(c => c + 1)
    } catch (err) {
      console.error('Failed to queue operation:', err)
    }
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

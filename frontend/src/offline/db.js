import Dexie from 'dexie'

export const db = new Dexie('pos2w')

db.version(1).stores({
  syncQueue: '++id, entityType, operation, status, createdAt',
  products: '++id, sku, barcode, name, categoryId, isActive',
  customers: '++id, customerCode, fullName, email, phone',
  orders: '++id, orderNumber, status, locationId, orderDate',
  sales: '++id, saleNumber, locationId, saleDate',
})

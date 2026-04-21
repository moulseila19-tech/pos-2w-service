import React, { createContext, useContext, useReducer, useEffect } from 'react'

const STORAGE_KEY = 'pos2w_cart'

const CartContext = createContext(null)

function cartReducer(state, action) {
  switch (action.type) {
    case 'ADD_ITEM': {
      const existing = state.find(i => i.productId === action.item.productId)
      if (existing) {
        return state.map(i =>
          i.productId === action.item.productId
            ? { ...i, quantity: i.quantity + 1 }
            : i
        )
      }
      return [...state, { ...action.item, quantity: 1 }]
    }
    case 'REMOVE_ITEM':
      return state.filter(i => i.productId !== action.productId)
    case 'UPDATE_QTY':
      return state
        .map(i => i.productId === action.productId ? { ...i, quantity: action.quantity } : i)
        .filter(i => i.quantity > 0)
    case 'CLEAR_CART':
      return []
    default:
      return state
  }
}

function loadCart() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : []
  } catch {
    return []
  }
}

export function CartProvider({ children }) {
  const [items, dispatch] = useReducer(cartReducer, [], loadCart)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  }, [items])

  const addItem = (item) => dispatch({ type: 'ADD_ITEM', item })
  const removeItem = (productId) => dispatch({ type: 'REMOVE_ITEM', productId })
  const updateQty = (productId, quantity) => dispatch({ type: 'UPDATE_QTY', productId, quantity })
  const clearCart = () => dispatch({ type: 'CLEAR_CART' })

  const total = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0)
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0)

  return (
    <CartContext.Provider value={{ items, addItem, removeItem, updateQty, clearCart, total, itemCount }}>
      {children}
    </CartContext.Provider>
  )
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within CartProvider')
  return ctx
}

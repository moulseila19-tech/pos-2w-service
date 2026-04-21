import React, { useEffect, useState, useMemo } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Spin, message } from 'antd'
import { productService } from '../../services/productService.js'
import CategoryTabs from '../../components/store/CategoryTabs.jsx'
import ProductCard from '../../components/store/ProductCard.jsx'
import CartDrawer from '../../components/store/CartDrawer.jsx'

export default function StorePage() {
  const { search } = useOutletContext()
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedCategory, setSelectedCategory] = useState(null)

  useEffect(() => {
    productService.getAll({ size: 100 })
      .then(data => setProducts(data.content ?? []))
      .catch(() => message.error('Failed to load products'))
      .finally(() => setLoading(false))
  }, [])

  const categories = useMemo(() => {
    const seen = new Map()
    products.forEach(p => {
      if (p.categoryId && p.categoryName && !seen.has(p.categoryId)) {
        seen.set(p.categoryId, { id: p.categoryId, name: p.categoryName })
      }
    })
    return Array.from(seen.values())
  }, [products])

  const filtered = useMemo(() => products.filter(p => {
    const matchCat = selectedCategory === null || p.categoryId === selectedCategory
    const matchSearch = !search || p.name.toLowerCase().includes(search.toLowerCase())
    return matchCat && matchSearch
  }), [products, selectedCategory, search])

  if (loading) {
    return <div style={{ textAlign: 'center', padding: 80 }}><Spin size="large" /></div>
  }

  return (
    <div>
      <CategoryTabs
        categories={categories}
        selected={selectedCategory}
        onSelect={setSelectedCategory}
      />
      <div style={{ display: 'flex' }}>
        <div style={{
          flex: 1,
          padding: 16,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
          gap: 12,
          alignContent: 'start',
        }}>
          {filtered.map(product => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
        <CartDrawer />
      </div>
    </div>
  )
}

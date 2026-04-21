import React from 'react'

export default function CategoryTabs({ categories, selected, onSelect }) {
  const all = [{ id: null, name: 'All' }, ...categories]
  return (
    <div style={{
      background: '#fff',
      borderBottom: '1px solid #f0f0f0',
      padding: '8px 16px',
      display: 'flex',
      gap: 6,
      overflowX: 'auto',
    }}>
      {all.map(cat => (
        <button
          key={cat.id ?? 'all'}
          onClick={() => onSelect(cat.id)}
          style={{
            background: selected === cat.id ? '#1677ff' : '#f5f5f5',
            color: selected === cat.id ? '#fff' : '#595959',
            border: 'none',
            borderRadius: 16,
            padding: '4px 14px',
            fontSize: 13,
            whiteSpace: 'nowrap',
            cursor: 'pointer',
            fontWeight: selected === cat.id ? 500 : 400,
          }}
        >
          {cat.name}
        </button>
      ))}
    </div>
  )
}

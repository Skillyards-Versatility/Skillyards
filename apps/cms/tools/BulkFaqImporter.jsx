import React, {useEffect, useState} from 'react'
import {useClient} from 'sanity'

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80)
}

function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const next = text[i + 1]

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        field += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field.trim())
      field = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++
      row.push(field.trim())
      if (row.some((cell) => cell.length > 0)) rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }
  row.push(field.trim())
  if (row.some((cell) => cell.length > 0)) rows.push(row)

  if (rows.length < 2) return []
  const headers = rows[0].map((h) => h.toLowerCase().trim())

  return rows.slice(1).map((cols) => {
    const obj = {}
    headers.forEach((h, idx) => {
      obj[h] = cols[idx] ?? ''
    })
    return obj
  })
}

function parseInput(rawText) {
  const trimmed = rawText.trim()
  if (!trimmed) return []

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed)
    return Array.isArray(parsed) ? parsed : [parsed]
  }
  return parseCsv(trimmed)
}

export function BulkFaqImporter() {
  const client = useClient({apiVersion: '2024-01-01'})
  const [categories, setCategories] = useState([])
  const [selectedCatId, setSelectedCatId] = useState('')
  const [rawInput, setRawInput] = useState('')
  const [status, setStatus] = useState(null)
  const [importing, setImporting] = useState(false)
  const [categoryFaqs, setCategoryFaqs] = useState([])
  const [selectedIds, setSelectedIds] = useState([])
  const [deleting, setDeleting] = useState(false)

  const loadCategoryFaqs = (catId) => {
    if (!catId) {
      setCategoryFaqs([])
      setSelectedIds([])
      return
    }
    client
      .fetch(
        `*[_type == "faq" && category._ref == $catId] | order(order asc){ _id, question, order, isActive }`,
        {catId},
      )
      .then((docs) => {
        setCategoryFaqs(docs || [])
        setSelectedIds([])
      })
      .catch((err) => setStatus({type: 'error', text: err.message}))
  }

  useEffect(() => {
    client
      .fetch(
        `*[_type == "faqCategory"] | order(order asc){ _id, title, "slug": slug.current }`,
      )
      .then((res) => {
        setCategories(res || [])
        if (res?.length) setSelectedCatId(res[0]._id)
      })
      .catch((err) => setStatus({type: 'error', text: err.message}))
  }, [client])

  useEffect(() => {
    loadCategoryFaqs(selectedCatId)
  }, [selectedCatId])

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    setRawInput(text)
    setStatus(null)
  }

  const handleImport = async () => {
    if (!selectedCatId) {
      setStatus({type: 'error', text: 'Select a FAQ category first.'})
      return
    }

    let items
    try {
      items = parseInput(rawInput)
    } catch (err) {
      setStatus({type: 'error', text: `Parse error: ${err.message}`})
      return
    }

    if (!items.length) {
      setStatus({type: 'error', text: 'No FAQ items found in input.'})
      return
    }

    const cat = categories.find((c) => c._id === selectedCatId)
    const catSlug = cat?.slug || slugify(cat?.title || selectedCatId)

    const validDocs = []
    const errors = []

    items.forEach((item, idx) => {
      const question = String(item.question || '').trim()
      const answer = String(item.answer || '').trim()
      if (question.length < 10 || question.length > 200) {
        errors.push(`Row ${idx + 1}: question must be 10–200 chars`)
        return
      }
      if (answer.length < 20) {
        errors.push(`Row ${idx + 1}: answer must be >= 20 chars`)
        return
      }

      const qSlug = slugify(question)
      const targetPages = Array.isArray(item.targetpages || item.targetPages)
        ? item.targetpages || item.targetPages
        : typeof (item.targetpages || item.targetPages) === 'string' &&
            (item.targetpages || item.targetPages).trim()
          ? String(item.targetpages || item.targetPages)
              .split('|')
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined

      const focusKeyphrase = String(
        item.focusKeyphrase || item.focuskeyphrase || '',
      ).trim()

      validDocs.push({
        _id: `faq-${catSlug}-${qSlug}`,
        _type: 'faq',
        question,
        answer,
        category: {_type: 'reference', _ref: selectedCatId},
        slug: {_type: 'slug', current: qSlug},
        order: Number(item.order) || idx + 1,
        isActive: item.isActive !== false && item.isactive !== 'false',
        ...(focusKeyphrase ? {focusKeyphrase} : {}),
        ...(targetPages ? {targetPages} : {}),
      })
    })

    if (errors.length) {
      setStatus({type: 'error', text: errors.slice(0, 5).join(' | ')})
      return
    }

    setImporting(true)
    setStatus(null)
    try {
      const tx = client.transaction()
      for (const doc of validDocs) {
        tx.createOrReplace(doc)
      }
      await tx.commit()
      setStatus({
        type: 'success',
        text: `Imported ${validDocs.length} FAQs into "${cat?.title}".`,
      })
      loadCategoryFaqs(selectedCatId)
    } catch (err) {
      setStatus({type: 'error', text: `Import failed: ${err.message}`})
    } finally {
      setImporting(false)
    }
  }

  const toggleSelectAll = () => {
    if (selectedIds.length === categoryFaqs.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(categoryFaqs.map((f) => f._id))
    }
  }

  const toggleOne = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return
    if (!window.confirm(`Permanently delete ${selectedIds.length} selected FAQ(s)?`)) {
      return
    }
    setDeleting(true)
    setStatus(null)
    try {
      const tx = client.transaction()
      for (const id of selectedIds) {
        tx.delete(id)
      }
      await tx.commit()
      setStatus({
        type: 'success',
        text: `Deleted ${selectedIds.length} FAQ(s).`,
      })
      loadCategoryFaqs(selectedCatId)
    } catch (err) {
      setStatus({type: 'error', text: `Delete failed: ${err.message}`})
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div style={{maxWidth: 820, margin: '32px auto', padding: '0 20px', fontFamily: 'sans-serif'}}>
      <h1 style={{fontSize: 24, fontWeight: 700, marginBottom: 8}}>Bulk FAQ Importer</h1>
      <p style={{fontSize: 13, opacity: 0.75, marginBottom: 20}}>
        Select a category, paste a JSON array or upload a CSV (headers:{' '}
        <code>question,answer,order,focusKeyphrase,targetPages</code> — separate multiple targetPages with <code>|</code>).
      </p>

      <div style={{marginBottom: 16}}>
        <label style={{display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6}}>
          FAQ Category
        </label>
        <select
          value={selectedCatId}
          onChange={(e) => setSelectedCatId(e.target.value)}
          style={{
            width: '100%',
            padding: '8px 12px',
            borderRadius: 6,
            border: '1px solid #444',
            background: 'transparent',
            color: 'inherit',
          }}
        >
          {categories.map((cat) => (
            <option key={cat._id} value={cat._id} style={{color: '#000'}}>
              {cat.title} ({cat.slug})
            </option>
          ))}
        </select>
      </div>

      <div style={{marginBottom: 16}}>
        <label style={{display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6}}>
          Upload CSV / JSON File (optional)
        </label>
        <input type="file" accept=".csv,.json,.txt" onChange={handleFileUpload} />
      </div>

      <div style={{marginBottom: 16}}>
        <label style={{display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6}}>
          Paste JSON or CSV Content
        </label>
        <textarea
          rows={12}
          value={rawInput}
          onChange={(e) => setRawInput(e.target.value)}
          placeholder={`[\n  {\n    "question": "What happens if I don't get placed?",\n    "answer": "Placement support doesn't stop when your program ends...",\n    "order": 1,\n    "focusKeyphrase": "skillyards placement support",\n    "targetPages": ["/", "/programs"]\n  }\n]`}
          style={{
            width: '100%',
            padding: 12,
            borderRadius: 6,
            border: '1px solid #444',
            fontFamily: 'monospace',
            fontSize: 12,
            background: 'transparent',
            color: 'inherit',
          }}
        />
      </div>

      {status && (
        <div
          style={{
            padding: '10px 14px',
            borderRadius: 6,
            marginBottom: 16,
            background: status.type === 'error' ? '#7f1d1d' : '#14532d',
            color: '#fff',
            fontSize: 13,
          }}
        >
          {status.text}
        </div>
      )}

      <button
        type="button"
        disabled={importing || !rawInput.trim()}
        onClick={handleImport}
        style={{
          padding: '10px 20px',
          borderRadius: 6,
          border: 'none',
          background: '#2563eb',
          color: '#fff',
          fontWeight: 600,
          cursor: importing ? 'not-allowed' : 'pointer',
          opacity: importing || !rawInput.trim() ? 0.6 : 1,
        }}
      >
        {importing ? 'Importing...' : 'Import FAQs'}
      </button>

      <hr style={{margin: '36px 0', borderColor: '#333'}} />

      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12}}>
        <h2 style={{fontSize: 18, fontWeight: 700, margin: 0}}>
          Existing FAQs in Category ({categoryFaqs.length})
        </h2>
        <div style={{display: 'flex', gap: 10}}>
          {categoryFaqs.length > 0 && (
            <button
              type="button"
              onClick={toggleSelectAll}
              style={{
                padding: '7px 12px',
                borderRadius: 6,
                border: '1px solid #555',
                background: 'transparent',
                color: 'inherit',
                fontSize: 12,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {selectedIds.length === categoryFaqs.length ? 'Deselect All' : 'Select All'}
            </button>
          )}
          <button
            type="button"
            disabled={deleting || selectedIds.length === 0}
            onClick={handleBulkDelete}
            style={{
              padding: '7px 14px',
              borderRadius: 6,
              border: 'none',
              background: '#dc2626',
              color: '#fff',
              fontSize: 12,
              fontWeight: 600,
              cursor: deleting || selectedIds.length === 0 ? 'not-allowed' : 'pointer',
              opacity: deleting || selectedIds.length === 0 ? 0.5 : 1,
            }}
          >
            {deleting ? 'Deleting...' : `Delete Selected (${selectedIds.length})`}
          </button>
        </div>
      </div>

      {categoryFaqs.length === 0 ? (
        <p style={{fontSize: 13, opacity: 0.65}}>No FAQs in this category.</p>
      ) : (
        <div style={{border: '1px solid #333', borderRadius: 8, overflow: 'hidden'}}>
          {categoryFaqs.map((faq) => (
            <label
              key={faq._id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 12px',
                borderBottom: '1px solid #2a2a2a',
                cursor: 'pointer',
                fontSize: 13,
              }}
            >
              <input
                type="checkbox"
                checked={selectedIds.includes(faq._id)}
                onChange={() => toggleOne(faq._id)}
              />
              <span style={{opacity: 0.6, minWidth: 28}}>#{faq.order ?? 0}</span>
              <span style={{flex: 1}}>{faq.question}</span>
              <span style={{fontSize: 11, opacity: 0.6}}>
                {faq.isActive === false ? 'Inactive' : 'Active'}
              </span>
            </label>
          ))}
        </div>
      )}
    </div>
  )
}

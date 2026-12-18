(async () => {
  const chars = ['先', '生', '人', '二', '学', '大', '一', '日', '会', '社', '員']
  const res = await fetch('/data/kanji-db.json')
  const db = await res.json()
  const byChar = Object.fromEntries(db.kanji.map((k) => [k.character, k.id]))
  const ids = chars.map((c) => byChar[c]).filter(Boolean)
  const idb = await new Promise((resolve, reject) => {
    const req = indexedDB.open('kanji-master', 1)
    req.onupgradeneeded = () => {
      const d = req.result
      if (!d.objectStoreNames.contains('progress')) {
        const s = d.createObjectStore('progress', { keyPath: 'kanjiId' })
        s.createIndex('by-status', 'status')
      }
      if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'key' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  await new Promise((resolve, reject) => {
    const tx = idb.transaction('progress', 'readwrite')
    const store = tx.objectStore('progress')
    for (const id of ids) {
      store.put({
        kanjiId: id,
        status: 'learned',
        attempts: 1,
        lastScore: 100,
        averageScore: 100,
        bestScore: 100,
        lastStudied: new Date().toISOString(),
        mistakes: [],
        modesCompleted: { guided: true, tracing: true, free: true },
      })
    }
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  return { seeded: ids.length }
})()

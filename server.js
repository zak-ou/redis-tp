import express from 'express'
import { MongoClient } from 'mongodb'

import { createClient } from 'redis'

const redis = createClient({ url: process.env.REDIS_URL || 'redis://127.0.0.1:6379' })
redis.on('error', error => console.error(error.message))
await redis.connect()
const prefix = process.env.CACHE_PREFIX || 'redis-tp'
const versionKey = prefix + ':products:version'

const mongo = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/redis_tp')
const products = mongo.db().collection('products')
await products.createIndex({ id: 1 }, { unique: true })

const app = express()
app.post('/seed/products', async (req, res) => {
  const response = await fetch('https://dummyjson.com/products?limit=0', {
    signal: AbortSignal.timeout(15000)
  })
  if (!response.ok) return res.status(502).json({ error: 'DummyJSON indisponible' })
  const { products: items, total } = await response.json()
  if (!items?.length || items.length !== total || items.some(p => !Number.isInteger(p.id))) {
    return res.status(502).json({ error: 'Catalogue incomplet' })
  }
  const result = await products.bulkWrite(items.map(product => ({
    updateOne: {
      filter: { id: product.id },
      update: { $setOnInsert: product },
      upsert: true
    }
  })))
  if (result.upsertedCount) await redis.incr(versionKey)
  res.json({ total, inserted: result.upsertedCount })
})

function integer(value) {
  return typeof value === 'string' && /^\d+$/.test(value) && Number(value) <= 2147483647
}

app.get('/products', async (req, res) => {
  const started = performance.now()
  const { limit = '10', skip = '0' } = req.query
  if (!integer(limit) || !integer(skip) || Number(limit) === 0) {
    return res.status(400).json({ error: 'Entiers attendus avec limit > 0 et skip >= 0' })
  }

  const reply = (page, cache) => res.json({
    ...page, cache, duration: Number((performance.now() - started).toFixed(3))
  })
  const version = await redis.get(versionKey) || '0'
  const key = prefix + ':' + version + ':' + req.originalUrl
  const cached = await redis.get(key)
  if (cached !== null) return reply(JSON.parse(cached), 'HIT')

  const items = await products.find({}, { projection: { _id: 0 } })
    .sort({ id: 1 }).skip(Number(skip)).limit(Number(limit)).toArray()
  const page = { products: items, limit: Number(limit), skip: Number(skip) }
  await redis.set(key, JSON.stringify(page), { EX: 60 })
  reply(page, 'MISS')
})

app.use((error, req, res, next) => {
  console.error(error)
  res.status(500).json({ error: 'Erreur interne' })
})

const port = Number(process.env.PORT || 3000)
app.listen(port, () => console.log('API sur le port', port))


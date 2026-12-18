import express from 'express'
import { MongoClient } from 'mongodb'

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
  res.json({ total, inserted: result.upsertedCount })
})

app.use((error, req, res, next) => {
  console.error(error)
  res.status(500).json({ error: 'Erreur interne' })
})

const port = Number(process.env.PORT || 3000)
app.listen(port, () => console.log('API sur le port', port))

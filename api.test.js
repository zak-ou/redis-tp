import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { MongoClient } from 'mongodb'

test('Import, invalidation, pagination et cache par URL', { timeout: 60000 }, async t => {
  const name = 'test_' + Date.now()
  const uri = 'mongodb://127.0.0.1:27017/' + name
  const server = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: '31987', MONGODB_URI: uri, CACHE_PREFIX: name },
    stdio: ['ignore', 'pipe', 'inherit']
  })
  t.after(async () => {
    server.kill()
    const mongo = new MongoClient(uri)
    try { await mongo.db().dropDatabase() } finally { await mongo.close() }
  })
  await once(server.stdout, 'data')
  const request = async (path, method = 'GET', status = 200) => {
    const response = await fetch('http://127.0.0.1:31987' + path, { method })
    assert.equal(response.status, status)
    return response.json()
  }
  const url = '/products?limit=2&skip=0'
  assert.deepEqual((await request(url)).products, [])
  const first = await request('/seed/products', 'POST')
  assert.ok(first.total > 2)
  assert.equal(first.inserted, first.total)
  assert.equal((await request('/seed/products', 'POST')).inserted, 0)
  const page = await request(url)
  assert.equal(page.cache, 'MISS')
  assert.equal(page.products.length, 2)
  const hit = await request(url)
  assert.equal(hit.cache, 'HIT')
  assert.deepEqual(hit.products, page.products)
  assert.ok(hit.duration >= 0 && page.duration >= 0)
  const next = await request('/products?limit=1&skip=1')
  assert.equal(next.cache, 'MISS')
  assert.deepEqual(next.products, page.products.slice(1))
  await request('/products?skip=-1', 'GET', 400)
})

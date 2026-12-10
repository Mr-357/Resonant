import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { runInNewContext } from 'node:vm'

globalThis.__API_URL__ = 'https://example.invalid'
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: () => null },
})

const { apiClient, serverAPI, channelAPI, messageAPI } = await import('../src/axios/client.js')
const serverId = '12345678-1234-1234-1234-123456789abc'
const channelId = 'abcdefab-1234-1234-1234-123456789abc'

test('resource requests keep valid UUIDs in their expected API routes', async () => {
  const originalAdapter = apiClient.defaults.adapter
  apiClient.defaults.adapter = async config => ({ data: config.url, status: 200, config })
  try {
    assert.equal((await serverAPI.getMembers(serverId)).data, `/api/servers/${serverId}/members`)
    assert.equal((await serverAPI.getBannedMembers(serverId)).data, `/api/servers/${serverId}/bans`)
    assert.equal((await channelAPI.get(serverId, channelId)).data, `/api/servers/${serverId}/channels/${channelId}`)
    assert.equal((await messageAPI.list(channelId)).data, `/api/channels/${channelId}/messages`)
  } finally {
    apiClient.defaults.adapter = originalAdapter
  }
})

test('invalid resource IDs reject before any API request is dispatched', async () => {
  const originalAdapter = apiClient.defaults.adapter
  let requests = 0
  apiClient.defaults.adapter = async () => { requests++ }
  try {
    await assert.rejects(serverAPI.getMembers('not-a-uuid'), TypeError)
    await assert.rejects(serverAPI.getBannedMembers(null), TypeError)
    await assert.rejects(channelAPI.get(serverId, 'invalid'), TypeError)
    await assert.rejects(messageAPI.delete(channelId, ''), TypeError)
    assert.equal(requests, 0)
  } finally {
    apiClient.defaults.adapter = originalAdapter
  }
})

const workerSource = await readFile(new URL('../public/service-worker.js', import.meta.url), 'utf8')

function createWorker(cachePut) {
  const listeners = new Map()
  const warnings = []
  const response = { clone: () => ({ cloned: true }) }
  runInNewContext(workerSource, {
    self: { addEventListener: (name, handler) => listeners.set(name, handler) },
    caches: { open: async () => ({ put: cachePut }), match: async () => undefined },
    fetch: async () => response,
    console: { warn: (...args) => warnings.push(args) },
  })
  const fetchRequest = (mode) => {
    const request = { url: 'https://example.invalid/index.html', method: 'GET', mode }
    let result
    listeners.get('fetch')({ request, respondWith: promise => { result = promise } })
    return result
  }
  return { response, warnings, fetchRequest }
}

test('navigation waits for its cache write before returning the response', async () => {
  let finishWrite
  let writeStarted
  const started = new Promise(resolve => { writeStarted = resolve })
  const worker = createWorker(() => new Promise(resolve => {
    finishWrite = resolve
    writeStarted()
  }))
  let resolved = false
  const result = worker.fetchRequest('navigate').then(response => {
    resolved = true
    return response
  })
  await started
  assert.equal(resolved, false)
  finishWrite()
  assert.equal(await result, worker.response)
})

test('cache write failures do not discard successful network responses', async () => {
  const worker = createWorker(async () => { throw new Error('Cache unavailable') })
  assert.equal(await worker.fetchRequest('navigate'), worker.response)
  assert.equal(await worker.fetchRequest('cors'), worker.response)
  assert.equal(worker.warnings.length, 2)
})

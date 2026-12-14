// Limits apply per Zeus process and QRL network.
const WINDOW_MS = 60000
const MAX_CALLS_PER_WINDOW = 6
const MAX_OTS_PAGES = 64
const MAX_FULL_ADDRESS_HEIGHT = 22
const state = new Map()

function addressHeight(address) {
  if (typeof address !== 'string' || !/^Q[0-9a-f]{78}$/i.test(address)) return null
  return (parseInt(address.slice(3, 5), 16) & 15) * 2
}

function admit(network, method, options, now = Date.now()) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    return { status: 400, message: 'A JSON request object is required' }
  }
  const height = addressHeight(options.address)
  if (height === null) return { status: 400, message: 'A QRL-formatted address is required' }
  if (method === 'GetAddressState' && options.exclude_ots_bitfield !== true && height > MAX_FULL_ADDRESS_HEIGHT) {
    return { status: 413, message: 'Full address state exceeds the Zeus limit. Set exclude_ots_bitfield or use paged GetOTS.' }
  }
  if (method === 'GetOTS' && (!Number.isSafeInteger(options.page_count) || options.page_count < 1 || options.page_count > MAX_OTS_PAGES)) {
    return { status: 413, message: `page_count must be between 1 and ${MAX_OTS_PAGES}` }
  }
  const key = `${network}/${method}`
  const bucket = state.get(key) || { times: [], active: 0 }
  bucket.times = bucket.times.filter(time => now - time < WINDOW_MS)
  if (bucket.active || bucket.times.length >= MAX_CALLS_PER_WINDOW) {
    return { status: 429, message: 'Expensive QRL request capacity reached. Retry later.' }
  }
  bucket.active++
  bucket.times.push(now)
  state.set(key, bucket)
  let released = false
  return { release() {
    if (!released) {
      bucket.active--
      released = true
    }
  } }
}

module.exports = { admit }

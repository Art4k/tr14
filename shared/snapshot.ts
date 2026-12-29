// Compact snapshot serializer and structural delta codec for authoritative
// simulation state over WebSockets. Keeps full JSON backward-compatibility
// for legacy clients while enabling bandwidth-efficient delta sync.

export const DELETE_KEY = '$del'
export type SnapshotDelta = Record<string, unknown>

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const isDeleteSentinel = (v: unknown): boolean =>
  isPlainObject(v) && Object.keys(v).length === 1 && v[DELETE_KEY] === 1

export function quantizeNumber(n: number): number | null {
  if (!Number.isFinite(n)) return null
  const r = Math.round(n * 1e4) / 1e4
  return Object.is(r, -0) ? 0 : r
}

export function quantizeValue<T>(v: T): T {
  if (typeof v === 'number') return quantizeNumber(v) as unknown as T
  if (Array.isArray(v)) {
    const out = new Array(v.length)
    for (let i = 0; i < v.length; i++) {
      const item = v[i]
      out[i] = item === undefined ? null : quantizeValue(item)
    }
    return out as unknown as T
  }
  if (isPlainObject(v)) {
    const out: Record<string, unknown> = {}
    for (const key in v) {
      if (!Object.hasOwn(v, key)) continue
      const val = v[key]
      if (val === undefined || typeof val === 'function' || typeof val === 'symbol') continue
      out[key] = quantizeValue(val)
    }
    return out as unknown as T
  }
  return v
}

function encodeValue(v: unknown, out: string[]): void {
  if (v === null) {
    out.push('null')
    return
  }
  const t = typeof v
  if (t === 'number') {
    const n = v as number
    if (!Number.isFinite(n)) {
      out.push('null')
      return
    }
    const r = Math.round(n * 1e4) / 1e4
    out.push(r === 0 ? '0' : String(r))
    return
  }
  if (t === 'boolean') {
    out.push(v ? 'true' : 'false')
    return
  }
  if (t === 'string') {
    out.push(JSON.stringify(v))
    return
  }
  if (Array.isArray(v)) {
    out.push('[')
    for (let i = 0; i < v.length; i++) {
      if (i > 0) out.push(',')
      const item = v[i]
      if (item === undefined || typeof item === 'function' || typeof item === 'symbol') out.push('null')
      else encodeValue(item, out)
    }
    out.push(']')
    return
  }
  if (t === 'object') {
    const obj = v as Record<string, unknown>
    out.push('{')
    let first = true
    for (const key in obj) {
      if (!Object.hasOwn(obj, key)) continue
      const val = obj[key]
      if (val === undefined || typeof val === 'function' || typeof val === 'symbol') continue
      if (!first) out.push(',')
      first = false
      out.push(JSON.stringify(key), ':')
      encodeValue(val, out)
    }
    out.push('}')
    return
  }
  out.push('null')
}

// Direct 4-decimal JSON serializer matching JSON.stringify(data, replacer)
// without per-property replacer callback overhead.
export function packFast(data: unknown): string {
  const out: string[] = []
  encodeValue(data, out)
  return out.join('')
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== typeof b || a === null || b === null) return false
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false
    }
    return true
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const ak = Object.keys(a)
    const bk = Object.keys(b)
    if (ak.length !== bk.length) return false
    for (let i = 0; i < ak.length; i++) {
      const k = ak[i]
      if (!Object.hasOwn(b, k) || !deepEqual(a[k], b[k])) return false
    }
    return true
  }
  return false
}

// Computes a minimal recursive patch between two already-quantized plain objects.
// Returns null when the two snapshots are identical.
export function diffSnapshot(
  prev: Record<string, unknown>,
  next: Record<string, unknown>,
): SnapshotDelta | null {
  let delta: SnapshotDelta | null = null
  const ensure = () => (delta ??= {})

  for (const key in next) {
    if (!Object.hasOwn(next, key)) continue
    const nv = next[key]
    if (!Object.hasOwn(prev, key)) {
      ensure()[key] = nv
      continue
    }
    const pv = prev[key]
    if (Object.is(pv, nv)) continue
    if (Array.isArray(nv)) {
      if (!Array.isArray(pv) || !deepEqual(pv, nv)) ensure()[key] = nv
      continue
    }
    if (isPlainObject(nv) && isPlainObject(pv)) {
      const sub = diffSnapshot(pv, nv)
      if (sub !== null) ensure()[key] = sub
      continue
    }
    ensure()[key] = nv
  }

  for (const key in prev) {
    if (!Object.hasOwn(prev, key)) continue
    if (!Object.hasOwn(next, key)) ensure()[key] = { [DELETE_KEY]: 1 }
  }

  return delta
}

function cloneValue<T>(v: T): T {
  if (Array.isArray(v)) return v.map((item) => cloneValue(item)) as unknown as T
  if (isPlainObject(v)) {
    const out: Record<string, unknown> = {}
    for (const key in v) {
      if (Object.hasOwn(v, key)) out[key] = cloneValue(v[key])
    }
    return out as unknown as T
  }
  return v
}

// Immutably applies a SnapshotDelta onto base without mutating base so
// interpolation buffers retain intact prior snapshots.
export function applySnapshotDelta<T extends Record<string, unknown>>(
  base: T,
  delta: SnapshotDelta,
): T {
  const out: Record<string, unknown> = {}
  for (const key in base) {
    if (Object.hasOwn(base, key)) out[key] = base[key]
  }
  for (const key in delta) {
    if (!Object.hasOwn(delta, key)) continue
    const dv = delta[key]
    if (isDeleteSentinel(dv)) {
      delete out[key]
      continue
    }
    const bv = out[key]
    if (isPlainObject(dv) && isPlainObject(bv)) {
      out[key] = applySnapshotDelta(bv, dv)
    } else {
      out[key] = cloneValue(dv)
    }
  }
  return out as T
}

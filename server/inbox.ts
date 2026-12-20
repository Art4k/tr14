import type { Input } from '../shared/vehicle.ts'
// Walking commands from one player. Each is simulated exactly once, so the browser can replay the
// ones we have not acknowledged and land on the same position. Credit bounds the long-run speed.
export class Inbox {
  ack = 0
  private queue: { seq: number; input: Input }[] = []
  private credit = 4
  push(seq: unknown, input: Input) {
    if (
      typeof seq !== 'number' ||
      !Number.isSafeInteger(seq) ||
      seq < 1 ||
      seq <= (this.queue.at(-1)?.seq ?? this.ack)
    )
      return false
    const n = seq
    this.queue.push({ seq: n, input })
    if (this.queue.length > 12) this.queue.shift()
    return true
  }
  // One command per tick, two while draining a burst that the network held back.
  take() {
    this.credit = Math.min(30, this.credit + 1.05)
    const out: Input[] = []
    const n = this.queue.length > 2 ? 2 : 1
    while (out.length < n && this.queue.length && this.credit >= 1) {
      const { seq, input } = this.queue.shift()!
      this.credit--
      if (seq) this.ack = seq
      out.push(input)
    }
    return out
  }
  clear() {
    this.ack = this.queue.at(-1)?.seq ?? this.ack
    this.queue = []
  }
}
// Tenth-of-a-millimetre precision is ample on the wire and halves the size of a snapshot.
export const pack = (data: unknown) =>
  JSON.stringify(data, (_, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v))

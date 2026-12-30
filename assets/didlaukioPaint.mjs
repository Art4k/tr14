import sharp from 'sharp'

// Original spray lettering. Keep the low wall a single continuous canvas
// across both atlas slots, with the overlap reserved for mip bleed.
export async function gablePaint() {
  const piece = [
    'M485 328 L537 301 L541 362 L584 288 L625 291 L565 401 L509 419 Z',
    'M600 335 L654 309 L620 402 L573 416 Z M614 306 L624 280 L672 267 L660 298 Z',
    'M671 292 L730 270 L682 365 L730 347 L707 394 L618 411 Z',
    'M752 289 L803 280 L798 321 Q847 247 874 280 Q895 291 871 343 L905 336 L863 390 L807 399 L831 326 Q797 341 785 391 L724 405 Z',
  ]
  const fill = piece.map((d) => `<path d="${d}"/>`).join('')
  const art = `<svg xmlns="http://www.w3.org/2000/svg" width="1008" height="512" stroke-linecap="round" stroke-linejoin="round">
    <defs>
      <linearGradient id="can" x2="0.13" y2="1"><stop stop-color="#f9f0cf"/><stop offset="0.54" stop-color="#b9c9c7"/><stop offset="0.57" stop-color="#739ca6"/><stop offset="1" stop-color="#396881"/></linearGradient>
    </defs>
    <g fill="none" stroke="#242222" stroke-width="4">
      <path d="M56 312 Q91 285 69 356 L57 392 L112 296 L88 408 L124 322 L139 382 L173 297 L144 406 L207 336 M47 399 L174 386 M112 397 L110 428 M67 317 Q58 291 74 283"/>
      <path d="M277 397 Q307 309 345 322 Q370 332 288 385 Q352 390 381 311 L354 389 Q372 325 398 355 L408 379 L441 316 M283 413 L456 368 M365 314 L360 299 M379 308 L389 293"/>
    </g>
    <path d="M32 333 L105 335 L67 386 L118 364 L149 325 L120 398 L167 332 L191 389 L182 328 L216 365 L250 313 M127 410 L221 380 M174 395 L175 412" stroke="#e0c895" opacity=".8" fill="none" stroke-width="6"/>
    <g transform="translate(2 7)" fill="#1e2630" stroke="#efb741" stroke-width="25">${fill}</g>
    <g transform="translate(4 10)" fill="#1b2233" stroke="#1b2233" stroke-width="17">${fill}</g>
    <g fill="url(#can)" stroke="#151b29" stroke-width="10">${fill}</g>
    <g fill="none" stroke="#f8f6dd" stroke-width="4">
      <path d="M500 337 L514 396 M589 302 L603 299 M626 298 L633 287 M689 299 L701 293 M840 297 Q867 275 865 301 M761 301 L778 296"/>
      <path d="M453 357 L471 350 M455 375 L475 366 M894 281 L923 247 M904 301 L936 297 M897 390 L920 407"/>
    </g>
    <path d="M529 414 L529 449 M558 420 L558 434 M639 416 L640 447 M819 395 L818 431 M862 393 L862 411" stroke="#171c26" stroke-width="3"/>
    <path d="M917 353 Q995 302 937 370 L910 405 L974 382 M935 349 L932 425" fill="none" stroke="#d7d4be" stroke-width="4"/>
  </svg>`
  return sharp(Buffer.from(art)).blur(0.7).raw().toBuffer()
}

// One uninterrupted 7.5 m track across the three pavement swatches.
// Left and right feet alternate, while an older track angles away.
export async function bootTreads() {
  const prints = Array.from({ length: 20 }, (_, i) => {
    const older = i >= 14
    const x = older ? 810 + (i - 14) * 101 : 60 + i * 106 + 12 * Math.sin(i * 1.6)
    const y = older
      ? 143 + 36 * (i - 14) + (i % 2 ? 18 : -18)
      : 244 + (i % 2 ? 19 : -19) + 25 * Math.sin(i * 0.9)
    const angle = (older ? 292 : 90) + (i % 2 ? -8 : 8) + 4 * Math.cos(i)
    const bars = Array.from({ length: 9 }, (_, j) => {
      const w = j === 0 || j === 8 ? 18 : 24
      const v = -61 + j * 14 + (j > 5 ? 7 : 0)
      return `<path d="M-${w} ${v} l${w - 4} 6 M${w} ${v} l-${w - 4} 6" stroke="white" stroke-width="8"/>`
    }).join('')
    return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(0.42)" opacity="${older ? 0.57 : 1}">
      <path fill="white" opacity=".48" d="M-23 -52 Q-18 -81 14 -68 Q32 -55 22 0 L14 17 L-22 15 Z M-20 27 L20 27 Q32 80 0 71 Q-31 76 -20 27Z"/>
      ${bars}
    </g>`
  })
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1504" height="512">${prints.join('')}</svg>`,
  )
  return Promise.all([0.57, 2.4].map((s) => sharp(svg).blur(s).extractChannel(3).raw().toBuffer()))
}

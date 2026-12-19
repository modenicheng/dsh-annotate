/**
 * The bounded JSON body reader every route shares.
 *
 * Three routes grew byte-identical copies of this reader, and each copy
 * destroyed the request the moment the body exceeded its budget — and then
 * tried to answer 400 on the socket it had just killed. The client saw a
 * reset, never a status. This version rejects with `code: 'too-large'` and
 * leaves the socket alone: the route answers (413), and Node drains whatever
 * is still incoming once the response has gone out.
 */

/**
 * Read one JSON request body of at most `maxBytes` bytes.
 *
 * An empty body reads as `{}`, so the route's validator can name what is
 * missing instead of the parser. Anything over the budget rejects once with
 * `code: 'too-large'`; the rest of that body is ignored rather than buffered.
 * Invalid JSON rejects with a plain message, never with the parser's own
 * wording about the payload.
 *
 * @param {any} request an IncomingMessage-like object: `on('data' | 'end' | 'error')`.
 * @param {number} maxBytes
 * @returns {Promise<any>}
 */
export function readJsonBody(request, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    let done = false
    const fail = (error) => {
      if (done) return
      done = true
      reject(error)
    }
    request.on('data', (chunk) => {
      if (done) return
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk))
      total += buffer.length
      if (total > maxBytes) return fail(Object.assign(new Error('request body too large'), { code: 'too-large' }))
      chunks.push(buffer)
    })
    request.on('end', () => {
      if (done) return
      done = true
      try {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve(text === '' ? {} : JSON.parse(text))
      } catch {
        reject(new Error('invalid json'))
      }
    })
    request.on('error', fail)
  })
}

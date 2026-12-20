// Byte and vector helpers for the speaker embeddings stored with notes.
const MIN_EMBEDDING_NORM = 1e-8;

function bufferToFloat32(buf) {
  if (!buf) return null;
  if (buf instanceof Float32Array) {
    return buf.length > 0 ? buf : null;
  }
  if (!ArrayBuffer.isView(buf) || buf.BYTES_PER_ELEMENT !== 1) return null;
  if (buf.byteLength === 0 || buf.byteLength % 4 !== 0) return null;
  if (buf.byteOffset % 4 === 0) {
    return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  }
  const aligned = new Uint8Array(buf.byteLength);
  aligned.set(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
  return new Float32Array(aligned.buffer);
}

function normalizeEmbedding(vec) {
  if (!vec || typeof vec.length !== "number" || vec.length === 0) return null;
  let sumSq = 0;
  for (let i = 0; i < vec.length; i += 1) {
    const value = vec[i];
    if (typeof value !== "number" || !Number.isFinite(value)) return null;
    sumSq += value * value;
  }
  const norm = Math.sqrt(sumSq);
  if (!Number.isFinite(norm) || norm <= MIN_EMBEDDING_NORM) return null;
  const unit = new Float32Array(vec.length);
  for (let i = 0; i < vec.length; i += 1) {
    unit[i] = vec[i] / norm;
  }
  return unit;
}

module.exports = { bufferToFloat32, normalizeEmbedding };

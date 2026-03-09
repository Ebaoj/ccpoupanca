/**
 * Convert a value to a JSON-safe form.
 * Maps become plain objects, Sets become arrays.
 * @param {*} value
 * @returns {*}
 */
function toSerializable(value) {
  if (value instanceof Map) {
    const obj = {};
    for (const [k, v] of value) {
      obj[k] = toSerializable(v);
    }
    return obj;
  }
  if (value instanceof Set) {
    return [...value].map(toSerializable);
  }
  if (Array.isArray(value)) {
    return value.map(toSerializable);
  }
  if (value !== null && typeof value === 'object') {
    const obj = {};
    for (const [k, v] of Object.entries(value)) {
      obj[k] = toSerializable(v);
    }
    return obj;
  }
  return value;
}

/**
 * Render report data as a JSON string.
 * Converts Maps and Sets to plain objects/arrays.
 * @param {object} reportData
 * @returns {string}
 */
export function renderJson(reportData) {
  return JSON.stringify(toSerializable(reportData), null, 2);
}

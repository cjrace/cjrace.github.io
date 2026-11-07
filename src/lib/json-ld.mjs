// Escape HTML delimiters so content cannot close the JSON-LD script element.
export function serializeStructuredData(value) {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

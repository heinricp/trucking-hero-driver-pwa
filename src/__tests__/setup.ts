import 'fake-indexeddb/auto'

if (typeof window !== 'undefined') {
  if (!window.URL.createObjectURL) {
    window.URL.createObjectURL = (_blob: Blob) => `blob:http://localhost/${Math.random().toString(36).slice(2)}`
  }
  if (!window.URL.revokeObjectURL) {
    window.URL.revokeObjectURL = () => {}
  }
}

import type { Config } from 'tailwindcss'

export default <Partial<Config>>{
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        primary: '#007bff',
        secondary: '#6c757d',
        background: '#f8f9fa',
        text: '#212529'
      },
      borderRadius: {
        xl: '8px'
      }
    }
  }
}

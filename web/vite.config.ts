import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import pkg from './package.json' with { type: 'json' }
export default defineConfig({ plugins: [react()], base: './', define: { __VERSION__: JSON.stringify(pkg.version) } })

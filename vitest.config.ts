import { defineConfig } from 'vitest/config'
import path from 'path'

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  test: {
    environment: 'node',
    globals: true,
    env: {
      SUPABASE_URL: 'https://test.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key',
    },
    coverage: {
      provider: 'v8',
      include: ['src/lib/db.ts', 'src/lib/claude-agent.ts', 'src/lib/prompt-builder.ts', 'src/lib/exit-cooldown.ts', 'src/lib/execution-gates.ts', 'src/lib/signal-rotation.ts', 'src/lib/macro-bars-staleness.ts', 'src/lib/protective-orders.ts', 'src/lib/order-execution.ts', 'src/lib/claude-call.ts', 'src/lib/stop-loss-enforcement.ts', 'src/lib/exit-rules.ts', 'src/lib/ghost-close.ts', 'src/lib/exit-cooldown-persistence.ts', 'src/lib/cooldown-dates.ts', 'src/lib/cooldown-restore.ts'],
    },
  },
})

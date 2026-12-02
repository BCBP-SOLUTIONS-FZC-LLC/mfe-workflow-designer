import { pluginReact } from '@rsbuild/plugin-react'
import { defineConfig } from '@rstest/core'

export default defineConfig({
  plugins: [pluginReact()],
  testEnvironment: {
    name: 'happy-dom',
    options: { url: 'http://localhost:5005/' },
  },
  setupFiles: ['./test/setup.ts'],
  include: ['test/**/*.test.ts', 'test/**/*.test.tsx'],
  coverage: {
    provider: 'istanbul',
    reporters: ['text', 'json-summary'],
    reportsDirectory: 'coverage',
    include: ['src/**/*.{ts,tsx}'],
    exclude: [
      'src/**/*.d.ts',
      'src/**/*.css',
      // Types only.
      'src/domain/entities/definition.ts',
      'src/domain/entities/problem.ts',
      // bpmn-js needs a layout engine: the modeler and the viewer are covered by the browser suite (build step 9).
      'src/presentation/features/editor/DiagramCanvas.tsx',
      'src/presentation/features/viewer/BpmnViewer.tsx',
    ],
  },
})

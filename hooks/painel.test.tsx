import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'robos-ao-vivo',
  component: 'Pane',
  requestId: 'robos-ao-vivo',
  props: {
    title: 'Central dos Robôs',
    isFocused: false,
    bodyColumns: 80,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

test('o painel desenha com código no telão', async ($, on) => {
  on('command.register', () => ({ value: { command: 'robos' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: {} }))
  on('clock.now', () => ({ value: 1797121540000 }))
  on('clock.every', () => ({ value: undefined }))
  on('session.usage', () => ({ value: { startedAt: 0, context: {} as never, rateLimits: [{ kind: 'five_hour', percentUsed: 40, resetsAt: '2026-12-13T03:00:00Z' }] } }))
  on('fs.read', () => ({ value: JSON.stringify({ cpu: 20, cpu_temp: 50, cpu_mhz: 4100, gpu: 5, gpu_temp: 40, gpu_mhz: 2600, gpu_mem: 10, ram: 45, em: 1797121539 }) }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Edit', file_path: 'C:/x/teste.py', old_string: 'a = 1\nb = 2', new_string: 'a = 10\nb = 20\nc = 30' })
  await $.tool.call({ tool: 'Write', file_path: 'C:/x/novo.ts', content: 'const x = 1\nexport default x\n' })

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const t = await ui.find({ type: 'Text', text: /Escritor|Construtor|REGISTRO|\[/ })
    expect(t).toBeDefined()
    await ui.unmount()
  }
})

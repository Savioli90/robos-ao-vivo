import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'robos-ao-vivo',
  component: 'Pane',
  requestId: 'robos-ao-vivo',
  surface: 'desktop',
  props: {
    title: 'Central dos Robôs',
    isFocused: false,
    bodyColumns: 80,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const CASOS: [string, 'PowerShell' | 'Bash', string, RegExp, boolean][] = [
  ['texto italiano com "del" não é apagar', 'PowerShell', "$s.Range('A1').Value2='pane fresco (menu del giorno)'\n$w.Save()", /Faxineiro/, false],
  ['Remove-Item é apagar', 'PowerShell', '$p=1; Remove-Item "C:/tmp/velho.txt"', /Faxineiro/, true],
  ['rm depois de && é apagar', 'Bash', 'cd /tmp && rm -f velho.txt', /Faxineiro/, true],
  ['cp é copiar', 'Bash', 'cp a.txt b.txt', /Transportador/, true],
  ['curl dentro de $( ) é baixar', 'Bash', 'X=$(curl -s https://example.com/a.zip)', /Carteiro/, true],
]

for (const [nome, tool, command, robo, aparece] of CASOS) {
  test(nome, async ($, on) => {
    on('tool.call', () => ({ result: { stdout: '', stderr: '', interrupted: false } }))
    on('clock.now', () => ({ value: 1797121540000 }))
    await $.tool.call({ tool, command, description: 'Teste' })
    const ui = await $.ui.mount(PANE)
    const achado = await ui.find({ type: 'Text', text: robo })
    if (aparece) expect(achado).toBeDefined()
    else expect(achado).toBeUndefined()
    // terminou: o arquivo não pode continuar voando
    expect(JSON.stringify(await ui.find({ type: 'Svg', text: /./ }) ?? '')).not.toContain('animateMotion')
    await ui.unmount()
  })
}

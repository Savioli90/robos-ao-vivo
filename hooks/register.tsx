import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Acao, EstadoAcao, Hw, Limite, Tela, Uso } from '../types'

const PAINEL = 'robos-ao-vivo'
const TITULO = 'Central dos Robôs'

// Troque a etiqueta quando os campos de Acao mudarem: ela recusa o que uma versão antiga guardou.
const acoes = atom({ plugin: 'robos-ao-vivo', key: 'acoes' } as const, [], {
  shape: 'acoes-1',
})

const uso = atom({ plugin: 'robos-ao-vivo', key: 'uso' } as const, { limites: [], em: 0 } as Uso, {
  shape: 'uso-1',
})

const TELA_VAZIA: Tela = { id: '', tipo: 'nada', categoria: 'outro', arquivo: '', removidas: [], adicionadas: [], resto: 0, de: '', para: '' }

const tela = atom({ plugin: 'robos-ao-vivo', key: 'tela' } as const, TELA_VAZIA, {
  shape: 'tela-1',
})

let ARQ_SENSORES = ''

const HW_VAZIO: Hw = { em: 0, cpu: null, cpuTemp: null, cpuGhz: null, gpu: null, gpuTemp: null, gpuGhz: null, gpuMem: null, ram: null, histCpu: [], histGpu: [] }

const hw = atom({ plugin: 'robos-ao-vivo', key: 'hw' } as const, HW_VAZIO, {
  shape: 'hw-1',
})

type Categoria = {
  robo: string
  verbo: string
  icone: string
  cor: string
}

const CATEGORIAS: Record<string, Categoria> = {
  apagar: { robo: 'Faxineiro-9', verbo: 'Apagando', icone: '🗑️', cor: '#ff4d6d' },
  baixar: { robo: 'Carteiro-X', verbo: 'Baixando', icone: '📡', cor: '#38bdf8' },
  copiar: { robo: 'Transportador-3', verbo: 'Copiando', icone: '📦', cor: '#2dd4bf' },
  editar: { robo: 'Escritor-7', verbo: 'Editando', icone: '✏️', cor: '#a78bfa' },
  criar: { robo: 'Construtor-5', verbo: 'Criando', icone: '🛠️', cor: '#34d399' },
  ler: { robo: 'Leitor-2', verbo: 'Lendo', icone: '📖', cor: '#94a3b8' },
  procurar: { robo: 'Detetive-4', verbo: 'Procurando', icone: '🔍', cor: '#fbbf24' },
  comando: { robo: 'Operador-1', verbo: 'Executando', icone: '⚡', cor: '#22d3ee' },
  web: { robo: 'Navegador-8', verbo: 'Navegando', icone: '🌐', cor: '#60a5fa' },
  ajudante: { robo: 'Mensageiro-6', verbo: 'Enviando ajudante', icone: '🤖', cor: '#f472b6' },
  desenhar: { robo: 'Artista-0', verbo: 'Desenhando', icone: '🎨', cor: '#fb923c' },
  outro: { robo: 'Assistente-Ω', verbo: 'Trabalhando', icone: '⚙️', cor: '#cbd5e1' },
}

function categoriaDe(nome: string | undefined): Categoria {
  return CATEGORIAS[nome ?? 'outro'] ?? (CATEGORIAS.outro as Categoria)
}

// Ferramentas de bastidor do app: não aparecem no painel.
const IGNORAR = /^(mcp__ccd_turn__|mcp__ccd_session__mark_chapter|ToolSearch$|mcp__visualize__read_me)/

function texto(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

function nomeArquivo(caminho: string): string {
  const partes = caminho.split(/[\\/]/)
  return partes[partes.length - 1] || caminho
}

function corta(s: string, n = 60): string {
  const limpo = s.replace(/\s+/g, ' ').trim()
  return limpo.length > n ? limpo.slice(0, n - 1) + '…' : limpo
}

const APAGAR = 'Remove-Item|rm|del|rmdir|rd'
const BAIXAR = 'curl|wget|Invoke-WebRequest|Invoke-RestMethod|Start-BitsTransfer|git clone'
const COPIAR = 'Copy-Item|cp|robocopy|xcopy|Move-Item|mv'

// Acha um comando só onde ele é mesmo um comando: no começo de uma instrução e fora de aspas.
// Sem isso, um texto como 'menu del giorno' parecia um "del".
function achaComando(cmd: string, nomes: string): { nome: string; fim: number } | undefined {
  const semTexto = cmd.replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, t => '_'.repeat(t.length))
  const m = semTexto.match(new RegExp(`(?:^|[;|&\\n{(=]|\\b(?:do|then|else|sudo|xargs)\\b)[ \\t]*(${nomes})(?=\\s|$)`, 'i'))
  if (!m || m.index === undefined) return undefined
  return { nome: m[1] ?? '', fim: m.index + m[0].length }
}

function classifica(ferramenta: string, e: Record<string, unknown>): { categoria: string; detalhe: string } {
  const cmd = texto(e.command)
  const desc = texto(e.description)
  if (ferramenta === 'Bash' || ferramenta === 'PowerShell') {
    let categoria = 'comando'
    const h = heredoc(cmd)
    if (h) return { categoria: 'editar', detalhe: desc || h.arquivo }
    if (achaComando(cmd, APAGAR)) categoria = 'apagar'
    else if (achaComando(cmd, BAIXAR)) categoria = 'baixar'
    else if (achaComando(cmd, COPIAR)) categoria = 'copiar'
    return { categoria, detalhe: desc || cmd }
  }
  const arquivo = nomeArquivo(texto(e.file_path) || texto(e.notebook_path) || texto(e.path))
  if (ferramenta === 'Read') return { categoria: 'ler', detalhe: arquivo }
  if (ferramenta === 'Edit' || ferramenta === 'NotebookEdit') return { categoria: 'editar', detalhe: arquivo }
  if (ferramenta === 'Write') return { categoria: 'criar', detalhe: arquivo }
  if (ferramenta === 'Grep' || ferramenta === 'Glob') return { categoria: 'procurar', detalhe: texto(e.pattern) }
  if (ferramenta === 'WebFetch' || ferramenta === 'WebSearch') return { categoria: 'web', detalhe: texto(e.url) || texto(e.query) }
  if (ferramenta === 'Agent') return { categoria: 'ajudante', detalhe: texto(e.description) }
  if (ferramenta.startsWith('mcp__visualize__')) return { categoria: 'desenhar', detalhe: texto(e.title) }
  if (/browser|chrome|navigate/i.test(ferramenta)) return { categoria: 'web', detalhe: texto(e.url) || texto(e.action) || 'navegador' }
  if (/delete|remove/i.test(ferramenta)) return { categoria: 'apagar', detalhe: ferramenta.replace(/^mcp__[^_]+__/, '') }
  return { categoria: 'outro', detalhe: desc || ferramenta.replace(/^mcp__[^_]+__/, '') }
}

function duracao(a: Acao): string {
  if (a.fim === undefined) return ''
  const s = (a.fim - a.inicio) / 1000
  return s < 1 ? `${Math.round(s * 1000)} ms` : s < 60 ? `${s.toFixed(1)} s` : `${Math.floor(s / 60)} min ${Math.round(s % 60)} s`
}


type Humor = 'trabalhando' | 'feliz' | 'erro' | 'dormindo'

type Medida = { rateLimits: { kind: string; percentUsed: number; resetsAt?: string }[] }

function paraLimites(m: Medida): Limite[] {
  return m.rateLimits.map(r => ({ tipo: r.kind, porcento: r.percentUsed, renovaEm: r.resetsAt }))
}

function corUso(p: number): string {
  return p < 50 ? '#34d399' : p < 80 ? '#fbbf24' : '#ff4d6d'
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function faltaPara(iso: string | undefined, agora: number): string {
  if (!iso) return ''
  const alvo = Date.parse(iso)
  if (Number.isNaN(alvo)) return ''
  const min = Math.max(0, Math.round((alvo - agora) / 60000))
  if (min < 60) return `renova em ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `renova em ${h}h ${min % 60}m`
  return `renova em ${Math.floor(h / 24)}d ${h % 24}h`
}

type Cabine = {
  humor: Humor
  cor: string
  rotulo: string
  manchete: string
  limites: Limite[]
  agora: number
  total: number
  ok: number
  erros: number
  rodando: number
  quente: boolean
  hardware: string
}

// Tudo num só quadro: medidor de 5 horas à esquerda, robô no meio, semana à direita,
// cabos de energia ligando os medidores ao robô, manchete e placar embaixo.
function cabineSvg(c: Cabine): string {
  const l5 = c.limites.find(x => x.tipo === 'five_hour')
  const l7 = c.limites.find(x => x.tipo === 'seven_day')
  const p5 = l5 ? Math.min(100, l5.porcento) : 0
  const p7 = l7 ? Math.min(100, l7.porcento) : 0
  const cansado = p5 >= 80
  const critico = p5 >= 95
  const C = 2 * Math.PI * 44

  const medidor = (cx: number, l: Limite | undefined, nome: string) => {
    const p = l ? Math.min(100, l.porcento) : 0
    const cor = l ? corUso(p) : '#475569'
    const pulso = p >= 80 ? `<animate attributeName="stroke-opacity" values="1;0.4;1" dur="1.1s" repeatCount="indefinite"/>` : ''
    return `<g transform="translate(${cx} 98)">
<circle r="54" fill="none" stroke="${cor}" stroke-opacity="0.3" stroke-dasharray="2 5"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="30s" repeatCount="indefinite"/></circle>
<circle r="44" fill="#111b2e" stroke="#1e293b" stroke-width="9"/>
<circle r="44" fill="none" stroke="${cor}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${((p / 100) * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90)">${pulso}</circle>
<text y="7" text-anchor="middle" font-family="monospace" font-size="22" font-weight="bold" fill="${cor}">${l ? Math.round(p) + '%' : '--'}</text>
<text y="-64" text-anchor="middle" font-family="monospace" font-size="11" font-weight="bold" fill="#cbd5e1" letter-spacing="2">${nome}</text>
<text y="74" text-anchor="middle" font-family="monospace" font-size="10" fill="#94a3b8">${esc(l ? faltaPara(l.renovaEm, c.agora) : 'sem leitura')}</text>
</g>`
  }

  // cabos: a energia corre dos medidores para o robô
  const cabo = (d: string, cor: string, rapido: boolean) =>
    `<path d="${d}" fill="none" stroke="${cor}" stroke-width="2.5" stroke-opacity="0.85" stroke-dasharray="4 7"><animate attributeName="stroke-dashoffset" from="22" to="0" dur="${rapido ? '0.5s' : '1.6s'}" repeatCount="indefinite"/></path>`
  const trab = c.humor === 'trabalhando'
  const cabos =
    cabo('M143 98 C178 98 186 84 208 84', l5 ? corUso(p5) : '#475569', trab) +
    cabo('M417 98 C382 98 374 84 352 84', l7 ? corUso(p7) : '#475569', trab)

  // o robô olha para o medidor mais cheio
  const olhar = !l5 && !l7 ? 0 : p5 >= p7 ? -4 : 4
  const cor = critico ? '#ff4d6d' : c.cor
  let olhos = ''
  if (c.humor === 'erro') {
    olhos = `<g stroke="${cor}" stroke-width="4" stroke-linecap="round"><path d="M250 72l16 16M266 72l-16 16"/><path d="M294 72l16 16M310 72l-16 16"/></g>`
  } else if (c.humor === 'dormindo') {
    olhos = `<g stroke="${cor}" stroke-width="4" stroke-linecap="round"><path d="M248 82h20"/><path d="M292 82h20"/></g>`
  } else {
    const piscar = `<animate attributeName="ry" values="11;11;1;11;11" keyTimes="0;0.45;0.5;0.55;1" dur="3.4s" repeatCount="indefinite"/>`
    const pupila = (x: number) =>
      trab
        ? `<circle cx="${x}" cy="80" r="4.5" fill="#0b1220"><animate attributeName="cx" values="${x - 5};${x + 5};${x - 5}" dur="1.2s" repeatCount="indefinite"/></circle>`
        : `<circle cx="${x + olhar}" cy="81" r="4.5" fill="#0b1220"/>`
    olhos = `<g fill="${cor}"><ellipse cx="258" cy="80" rx="11" ry="11">${piscar}</ellipse><ellipse cx="302" cy="80" rx="11" ry="11">${piscar}</ellipse></g>${pupila(258)}${pupila(302)}`
    if (cansado) olhos += `<g fill="#0b1220"><rect x="245" y="66" width="26" height="10"/><rect x="289" y="66" width="26" height="10"/></g>`
  }
  let boca: string
  if (trab) {
    boca = [0, 1, 2, 3, 4, 5]
      .map(i => {
        const d = (0.55 + (i % 3) * 0.18).toFixed(2)
        return `<rect x="${256 + i * 9}" y="110" width="5" height="10" rx="1.5" fill="${cor}"><animate attributeName="height" values="4;15;6;12;4" dur="${d}s" repeatCount="indefinite"/><animate attributeName="y" values="113;107;112;109;113" dur="${d}s" repeatCount="indefinite"/></rect>`
      })
      .join('')
  } else if (c.humor === 'feliz' && !cansado) {
    boca = `<path d="M262 108q18 14 36 0" fill="none" stroke="${cor}" stroke-width="4" stroke-linecap="round"/>`
  } else if (c.humor === 'erro' || critico) {
    boca = `<path d="M262 118q18 -12 36 0" fill="none" stroke="${cor}" stroke-width="4" stroke-linecap="round"/>`
  } else {
    boca = `<path d="M268 113h24" stroke="${cor}" stroke-width="4" stroke-linecap="round"/>`
  }
  const vapor = c.quente
    ? [0, 1, 2]
        .map(
          i =>
            `<path d="M${262 + i * 18} 30 q-6 -8 0 -16 q6 -8 0 -16" fill="none" stroke="#fb923c" stroke-width="2.5" stroke-linecap="round" opacity="0"><animate attributeName="opacity" values="0;0.9;0" dur="1.5s" begin="${i * 0.4}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 6;0 -6" dur="1.5s" begin="${i * 0.4}s" repeatCount="indefinite"/></path>`,
        )
        .join('')
    : ''
  const suor = cansado
    ? `<path d="M336 50 q5 9 0 13 q-5 -4 0 -13z" fill="#60a5fa"><animate attributeName="opacity" values="0;1;0" dur="1.8s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 0;0 18" dur="1.8s" repeatCount="indefinite"/></path>`
    : ''
  const zz =
    c.humor === 'dormindo'
      ? `<g fill="${cor}" font-family="monospace" font-weight="bold"><text x="334" y="44" font-size="13" opacity="0">z<animate attributeName="opacity" values="0;1;0" dur="2.4s" repeatCount="indefinite"/></text><text x="346" y="32" font-size="17" opacity="0">Z<animate attributeName="opacity" values="0;1;0" dur="2.4s" begin="0.8s" repeatCount="indefinite"/></text></g>`
      : ''
  // bateria no peito = quanto ainda sobra da janela de 5 horas
  const sobra = l5 ? 100 - p5 : 100
  const bateria = `<rect x="252" y="140" width="52" height="14" rx="3" fill="#0b1220" stroke="${cor}" stroke-width="1.5"/><rect x="304" y="144" width="4" height="6" rx="1" fill="${cor}"/>
<rect x="255" y="143" width="${((46 * sobra) / 100).toFixed(1)}" height="8" rx="1.5" fill="${l5 ? corUso(p5) : '#475569'}">${cansado ? '<animate attributeName="opacity" values="1;0.3;1" dur="0.9s" repeatCount="indefinite"/>' : ''}</rect>`
  const alertaCabeca = critico ? `<animate attributeName="stroke-opacity" values="1;0.3;1" dur="0.8s" repeatCount="indefinite"/>` : ''
  const scanner = trab
    ? `<rect x="8" y="0" width="544" height="2" fill="${cor}" opacity="0.3"><animate attributeName="y" values="8;176;8" dur="2.8s" repeatCount="indefinite"/></rect>`
    : ''
  const grade =
    Array.from({ length: 26 }, (_, i) => `<path d="M${i * 22 + 6} 0V352" stroke="${cor}" stroke-opacity="0.06"/>`).join('') +
    Array.from({ length: 16 }, (_, i) => `<path d="M0 ${i * 22 + 6}H560" stroke="${cor}" stroke-opacity="0.06"/>`).join('')
  const fluxoHw = (d: string, atraso: string) =>
    `<path d="${d}" fill="none" stroke="${cor}" stroke-width="2" stroke-opacity="0.7" stroke-dasharray="3 6"><animate attributeName="stroke-dashoffset" from="0" to="18" dur="${c.quente ? '0.4s' : '1.2s'}" begin="${atraso}" repeatCount="indefinite"/></path>`
  const cabosHw = fluxoHw('M250 180 C250 186 170 184 141 190', '0s') + fluxoHw('M310 180 C310 186 390 184 419 190', '0.3s')
  const manchete = c.manchete.length > 66 ? c.manchete.slice(0, 65) + '…' : c.manchete

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 352" width="560" height="352">
<rect x="0" y="0" width="560" height="352" rx="16" fill="#0b1220"/>
${grade}
<rect x="1" y="1" width="558" height="350" rx="16" fill="none" stroke="${cor}" stroke-opacity="0.55"/>
${medidor(95, l5, '5 HORAS')}
${medidor(465, l7, 'SEMANA')}
${cabos}
<line x1="280" y1="34" x2="280" y2="20" stroke="${cor}" stroke-width="3"/>
<circle cx="280" cy="15" r="6" fill="${cor}"><animate attributeName="opacity" values="1;0.25;1" dur="${trab ? '0.6s' : '2.5s'}" repeatCount="indefinite"/></circle>
<rect x="220" y="34" width="120" height="96" rx="24" fill="#111b2e" stroke="${cor}" stroke-width="3">${alertaCabeca}</rect>
<rect x="208" y="70" width="12" height="28" rx="4" fill="${cor}" opacity="0.75"/>
<rect x="340" y="70" width="12" height="28" rx="4" fill="${cor}" opacity="0.75"/>
<rect x="236" y="60" width="88" height="40" rx="12" fill="#0b1220"/>
${olhos}
${boca}
${suor}
${vapor}
${zz}
${bateria}
<text x="280" y="174" text-anchor="middle" font-family="monospace" font-size="12" font-weight="bold" fill="${cor}" letter-spacing="2">${esc(critico ? 'ENERGIA CRÍTICA' : c.quente ? c.rotulo + ' · PC QUENTE' : cansado ? c.rotulo + ' · CANSADO' : c.rotulo)}</text>
${c.hardware}
${cabosHw}
${scanner}
<path d="M16 304H544" stroke="${cor}" stroke-opacity="0.35"/>
<text x="20" y="326" font-family="sans-serif" font-size="14" font-weight="bold" fill="${cor}">${esc(manchete)}</text>
<text x="20" y="344" font-family="monospace" font-size="11" fill="#94a3b8"><tspan fill="#22d3ee">◉ ações ${c.total}</tspan>   <tspan fill="#34d399">✓ ok ${c.ok}</tspan>   <tspan fill="#ff4d6d">✗ erros ${c.erros}</tspan>   <tspan fill="#fbbf24">⚙ agora ${c.rodando}</tspan></text>
</svg>`
}

// ---------- O telão: o que está sendo escrito ou movido ----------

function linhasDe(txt: string, max: number): { linhas: string[]; resto: number } {
  const todas = txt.replace(/\t/g, '  ').replace(/\r/g, '').split('\n')
  while (todas.length > 0 && todas[todas.length - 1]!.trim() === '') todas.pop()
  const linhas = todas.slice(0, max).map(l => (l.length > 220 ? l.slice(0, 219) + '…' : l))
  return { linhas, resto: Math.max(0, todas.length - max) }
}

function heredoc(cmd: string): { arquivo: string; corpo: string } | undefined {
  const ps = cmd.match(/@'\r?\n([\s\S]*?)\r?\n'@/)
  if (ps) return { arquivo: 'texto do comando', corpo: ps[1] ?? '' }
  const m = cmd.match(/<<-?\s*['"]?(\w+)['"]?[^\n]*\n([\s\S]*?)\n\1\s*(?:\n|$)/)
  if (!m) return undefined
  const alvo = cmd.match(/(?:cat|tee)\s*>{0,2}\s*(?:-a\s+)?["']?([^"'\s<>]+)["']?\s*<</)
  const py = /\bpython\b/.test(cmd.slice(0, m.index ?? 0))
  return { arquivo: alvo ? nomeArquivo(alvo[1] ?? '') : py ? 'script.py' : 'script.sh', corpo: m[2] ?? '' }
}

function nomeCurto(caminho: string): string {
  const limpo = caminho.replace(/^["']|["']$/g, '').replace(/[\\/]+$/, '')
  if (/^[A-Za-z]:$/.test(limpo)) return limpo + '\\'
  const n = nomeArquivo(limpo)
  return n.length > 28 ? n.slice(0, 27) + '…' : n || limpo
}

function argumentos(cmd: string, alvo: string): string[] {
  const m = achaComando(cmd, alvo)
  if (!m) return []
  const resto = cmd.slice(m.fim).split(/[;|\n]|&&/)[0] ?? ''
  const tokens = resto.match(/"[^"]*"|'[^']*'|\S+/g) ?? []
  const saida: string[] = []
  let pular = false
  for (const t of tokens) {
    if (pular) { pular = false; continue }
    if (/^-(Destination|Path|LiteralPath)$/i.test(t)) continue
    if (t.startsWith('-')) {
      if (/^-(Filter|Include|Exclude|ErrorAction|Encoding|Value|o|OutFile|A|w)$/.test(t)) pular = true
      continue
    }
    if (t === '$false' || t === '$true' || t.startsWith('$(')) continue
    saida.push(t)
  }
  return saida
}

function montaTela(id: string, ferramenta: string, categoria: string, e: Record<string, unknown>): Tela | undefined {
  const base = { ...TELA_VAZIA, id, categoria }
  if (ferramenta === 'Edit') {
    const r = linhasDe(texto(e.old_string), 25)
    const a = linhasDe(texto(e.new_string), 50)
    return { ...base, tipo: 'codigo', arquivo: nomeArquivo(texto(e.file_path)), removidas: r.linhas, adicionadas: a.linhas, resto: a.resto + r.resto }
  }
  if (ferramenta === 'Write') {
    const a = linhasDe(texto(e.content), 60)
    return { ...base, tipo: 'codigo', arquivo: nomeArquivo(texto(e.file_path)), adicionadas: a.linhas, resto: a.resto }
  }
  if (ferramenta !== 'Bash' && ferramenta !== 'PowerShell') return undefined
  const cmd = texto(e.command)
  const h = heredoc(cmd)
  if (h) {
    const a = linhasDe(h.corpo, 60)
    return { ...base, tipo: 'codigo', arquivo: h.arquivo, adicionadas: a.linhas, resto: a.resto }
  }
  if (categoria === 'apagar') {
    const alvos = argumentos(cmd, APAGAR).map(nomeCurto)
    return { ...base, tipo: 'apagar', de: alvos.slice(0, 2).join(', ') + (alvos.length > 2 ? ` +${alvos.length - 2}` : '') || 'arquivo', para: 'lixeira' }
  }
  if (categoria === 'copiar') {
    const args = argumentos(cmd, COPIAR)
    return { ...base, tipo: 'transporte', de: nomeCurto(args[0] ?? 'origem'), para: nomeCurto(args[1] ?? 'destino'), arquivo: /^(move-item|mv)$/i.test(achaComando(cmd, COPIAR)?.nome ?? '') ? 'movendo' : 'copiando' }
  }
  if (categoria === 'baixar') {
    const url = cmd.match(/https?:\/\/[^\s"']+/)?.[0] ?? ''
    const host = url.replace(/^https?:\/\//, '').split('/')[0] ?? 'internet'
    const saida = cmd.match(/(?:-o|-OutFile)\s+["']?([^"'\s]+)/)?.[1]
    const nome = saida ? nomeCurto(saida) : nomeCurto(url.split('?')[0] ?? 'arquivo')
    return { ...base, tipo: 'baixar', de: host || 'internet', para: nome || 'arquivo' }
  }
  return undefined
}

function iconePasta(x: number, y: number, cor: string): string {
  return `<path d="M${x - 34} ${y - 22}h22l7 8h39v44h-68z" fill="#111b2e" stroke="${cor}" stroke-width="2" stroke-linejoin="round"/><path d="M${x - 34} ${y - 10}h68" stroke="${cor}" stroke-opacity="0.5"/>`
}

function iconeNuvem(x: number, y: number, cor: string): string {
  return `<path d="M${x - 30} ${y + 16}h56a15 15 0 0 0 -2 -30a21 21 0 0 0 -40 -5a14 14 0 0 0 -14 35z" fill="#111b2e" stroke="${cor}" stroke-width="2" stroke-linejoin="round"/>`
}

function iconeLixeira(x: number, y: number, cor: string, ativo: boolean): string {
  const tampa = ativo ? `<animateTransform attributeName="transform" type="rotate" values="0 ${x + 24} ${y - 18};-18 ${x + 24} ${y - 18};0 ${x + 24} ${y - 18}" dur="1.6s" repeatCount="indefinite"/>` : ''
  return `<g>${tampa}<path d="M${x - 26} ${y - 18}h52" stroke="${cor}" stroke-width="3" stroke-linecap="round"/><path d="M${x - 7} ${y - 18}v-5h14v5" fill="none" stroke="${cor}" stroke-width="2"/></g>
<path d="M${x - 21} ${y - 12}l4 42h34l4 -42z" fill="#111b2e" stroke="${cor}" stroke-width="2" stroke-linejoin="round"/>
<path d="M${x - 8} ${y - 4}v28M${x} ${y - 4}v28M${x + 8} ${y - 4}v28" stroke="${cor}" stroke-opacity="0.5"/>`
}

function arquivoVoando(caminho: string, cor: string, some: boolean): string {
  const fade = some ? `<animate attributeName="opacity" values="1;1;0" keyTimes="0;0.75;1" dur="1.6s" repeatCount="indefinite"/>` : ''
  const pacote = (atraso: number) =>
    `<g opacity="${some ? 1 : 0.95}"><animateMotion path="${caminho}" dur="1.6s" begin="${atraso}s" repeatCount="indefinite" rotate="0"/>${fade}<path d="M-9 -12h12l6 6v18h-18z" fill="#0b1220" stroke="${cor}" stroke-width="1.8" stroke-linejoin="round"/><path d="M3 -12v6h6" fill="none" stroke="${cor}" stroke-width="1.5"/><path d="M-5 -1h10M-5 4h10" stroke="${cor}" stroke-opacity="0.6"/></g>`
  return pacote(0) + (some ? '' : pacote(0.8))
}

function curto(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1) + '…' : s
}

function transporteSvg(t: Tela, cat: Categoria, ativo: boolean): string {
  const cor = cat.cor
  const esq = t.tipo === 'baixar' ? iconeNuvem(110, 70, cor) : iconePasta(110, 70, cor)
  const dir = t.tipo === 'apagar' ? iconeLixeira(450, 72, cor, ativo) : iconePasta(450, 70, cor)
  const caminho = t.tipo === 'apagar' ? 'M110 60 Q280 -10 450 62' : 'M135 62 Q280 0 425 62'
  const titulo =
    t.tipo === 'apagar' ? `apagando ${t.de}` : t.tipo === 'baixar' ? `baixando ${t.para}` : `${t.arquivo} ${t.de} → ${t.para}`
  const rotEsq = t.tipo === 'apagar' ? t.de : t.tipo === 'baixar' ? t.de : t.de
  const rotDir = t.tipo === 'apagar' ? 'lixeira' : t.para
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 132" width="560" height="132">
<rect x="0" y="0" width="560" height="132" rx="12" fill="#070d18"/>
<rect x="0.5" y="0.5" width="559" height="131" rx="12" fill="none" stroke="${cor}" stroke-opacity="0.5"/>
<path d="${caminho}" fill="none" stroke="${cor}" stroke-opacity="0.25" stroke-dasharray="3 6"/>
${esq}
${dir}
${ativo ? arquivoVoando(caminho, cor, t.tipo === 'apagar') : ''}
<text x="110" y="118" text-anchor="middle" font-family="monospace" font-size="11" fill="#cbd5e1">${esc(curto(rotEsq, 24))}</text>
<text x="450" y="118" text-anchor="middle" font-family="monospace" font-size="11" fill="#cbd5e1">${esc(curto(rotDir, 24))}</text>
<text x="280" y="20" text-anchor="middle" font-family="monospace" font-size="11" font-weight="bold" fill="${cor}">${esc(curto(titulo, 60))}</text>
</svg>`
}

// ---------- Hardware: CPU e GPU lidos pela telinha de 3.5" ----------

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function corCarga(p: number | null): string {
  if (p === null) return '#475569'
  return p < 50 ? '#22d3ee' : p < 85 ? '#fbbf24' : '#ff4d6d'
}

function corTemp(t: number | null, quente: number): string {
  if (t === null) return '#475569'
  return t < quente - 15 ? '#34d399' : t < quente ? '#fbbf24' : '#ff4d6d'
}

function hardwareSvg(h: Hw, agora: number): string {
  const offline = h.em === 0 || agora / 1000 - h.em > 15
  const bloco = (x: number, nome: string, modelo: string, carga: number | null, temp: number | null, quente: number, ghz: number | null, hist: number[], extra: string) => {
    const cor = offline ? '#475569' : corCarga(carga)
    const segs = Array.from({ length: 20 }, (_, i) => {
      const ligado = carga !== null && !offline && (i + 1) * 5 <= Math.max(5, carga)
      const c = i < 10 ? '#22d3ee' : i < 17 ? '#fbbf24' : '#ff4d6d'
      return `<rect x="${x + 12 + i * 12.1}" y="52" width="9" height="10" rx="2" fill="${ligado ? c : '#1e293b'}"/>`
    }).join('')
    const pts = hist.slice(-30)
    const linha = pts.length > 1
      ? `<polyline points="${pts.map((v, i) => `${(x + 12 + (i * 240) / 29).toFixed(1)},${(84 - (Math.min(100, v) / 100) * 16).toFixed(1)}`).join(' ')}" fill="none" stroke="${cor}" stroke-width="1.6" stroke-linejoin="round"/>`
      : ''
    const tc = offline ? '#475569' : corTemp(temp, quente)
    return `<rect x="${x}" y="2" width="266" height="88" rx="10" fill="#0b1220" fill-opacity="0.92" stroke="${cor}" stroke-opacity="0.55"/>
<text x="${x + 12}" y="19" font-family="monospace" font-size="12" font-weight="bold" fill="#e2e8f0" letter-spacing="1">${nome}<tspan font-size="10" font-weight="normal" fill="#64748b"> ${esc(modelo)}</tspan></text>
<text x="${x + 254}" y="19" text-anchor="end" font-family="monospace" font-size="10" fill="#94a3b8">${esc(extra)}</text>
<text x="${x + 12}" y="45" font-family="monospace" font-size="21" font-weight="bold" fill="${cor}">${offline || carga === null ? '--' : Math.round(carga) + '%'}</text>
<rect x="${x + 100}" y="29" width="62" height="20" rx="10" fill="${tc}" fill-opacity="0.15" stroke="${tc}" stroke-opacity="0.6"/>
<text x="${x + 131}" y="43" text-anchor="middle" font-family="monospace" font-size="12" font-weight="bold" fill="${tc}">${offline || temp === null ? '--' : Math.round(temp) + '°C'}</text>
<text x="${x + 254}" y="43" text-anchor="end" font-family="monospace" font-size="11" fill="#94a3b8">${offline || ghz === null ? '' : ghz.toFixed(2) + ' GHz'}</text>
${segs}
<path d="M${x + 12} 84H${x + 254}" stroke="#1e293b"/>
${linha}`
  }
  const ram = offline || h.ram === null ? null : h.ram
  const ramCor = corCarga(ram)
  return `<svg x="0" y="188" width="560" height="110" viewBox="0 0 560 110">
${bloco(8, 'CPU', '', h.cpu, h.cpuTemp, 85, h.cpuGhz, h.histCpu, '')}
${bloco(286, 'GPU', '', h.gpu, h.gpuTemp, 80, h.gpuGhz, h.histGpu, h.gpuMem === null || offline ? '' : `VRAM ${Math.round(h.gpuMem)}%`)}
<text x="16" y="106" font-family="monospace" font-size="11" font-weight="bold" fill="#e2e8f0">RAM</text>
<rect x="50" y="97" width="440" height="9" rx="4.5" fill="#1e293b"/>
<rect x="50" y="97" width="${ram === null ? 0 : ((440 * ram) / 100).toFixed(1)}" height="9" rx="4.5" fill="${ramCor}"/>
<text x="544" y="106" text-anchor="end" font-family="monospace" font-size="11" fill="${ramCor}">${ram === null ? (offline ? 'sem sensores' : '--') : Math.round(ram) + '%'}</text>
</svg>`
}

function corEstado(estado: EstadoAcao): string {
  return estado === 'ok' ? '#34d399' : estado === 'rodando' ? '#fbbf24' : '#ff4d6d'
}

function marcaEstado(a: Acao): string {
  if (a.estado === 'rodando') return '⚙ em ação'
  if (a.estado === 'ok') return `✓ ${duracao(a)}`
  if (a.estado === 'negado') return '⛔ recusado'
  return `✗ erro ${duracao(a)}`
}

export const register: Register = (on, options) => {
  ARQ_SENSORES = typeof options?.sensores === 'string' ? options.sensores.trim() : ''
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'robos',
      description: 'Abre o painel da Central dos Robôs',
    })
    void $.ui.open({ id: PAINEL, title: TITULO })
    const medir = async () => {
      const u = await $.session.usage()
      const em = await $.clock.now()
      await update($, uso, () => ({ limites: paraLimites(u), em }))
    }
    void medir()
    $.clock.every(60000, () => void medir())
    const lerHw = async () => {
      if (!ARQ_SENSORES) return
      let d: Record<string, unknown>
      try {
        d = JSON.parse(await $.fs.read(ARQ_SENSORES)) as Record<string, unknown>
      } catch {
        return
      }
      const em = num(d.em) ?? 0
      await update($, hw, antes => {
        if (em === antes.em) return antes
        const r = (v: number | null) => (v === null ? null : Math.round(v))
        const igual =
          r(num(d.cpu)) === r(antes.cpu) && r(num(d.gpu)) === r(antes.gpu) && r(num(d.cpu_temp)) === r(antes.cpuTemp) &&
          r(num(d.gpu_temp)) === r(antes.gpuTemp) && r(num(d.ram)) === r(antes.ram) && em - antes.em < 10
        if (igual) return antes
        const cpu = num(d.cpu)
        const gpu = num(d.gpu)
        const mhzC = num(d.cpu_mhz)
        const mhzG = num(d.gpu_mhz)
        return {
          em,
          cpu,
          cpuTemp: num(d.cpu_temp),
          cpuGhz: mhzC === null ? null : mhzC / 1000,
          gpu,
          gpuTemp: num(d.gpu_temp),
          gpuGhz: mhzG === null ? null : mhzG / 1000,
          gpuMem: num(d.gpu_mem),
          ram: num(d.ram),
          histCpu: [...antes.histCpu, cpu ?? 0].slice(-30),
          histGpu: [...antes.histGpu, gpu ?? 0].slice(-30),
        }
      })
    }
    void lerHw()
    $.clock.every(3000, () => void lerHw())
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    const em = await $.clock.now()
    await update($, uso, () => ({ limites: paraLimites(e), em }))
    return next(e)
  })

  on('command.run', { command: 'robos' }, async $ => {
    await $.ui.open({ id: PAINEL, title: TITULO })
    return { text: 'Central dos Robôs aberta.' }
  })

  on('tool.call', async ($, e, next) => {
    if (IGNORAR.test(e.tool)) return next(e)
    const campos = e as unknown as Record<string, unknown>
    const { categoria, detalhe } = classifica(e.tool, campos)
    const inicio = await $.clock.now()
    const acao: Acao = {
      id: e.tool_use_id,
      ferramenta: e.tool,
      categoria,
      texto: corta(detalhe || e.tool),
      estado: 'rodando',
      inicio,
    }
    await update($, acoes, lista => [...lista, acao].slice(-150))
    let novaTela: Tela | undefined
    try {
      novaTela = montaTela(acao.id, e.tool, categoria, campos)
    } catch {
      novaTela = undefined
    }
    if (novaTela) {
      const t = novaTela
      await update($, tela, () => t)
    }
    const termina = async (estado: EstadoAcao) => {
      const fim = await $.clock.now()
      await update($, acoes, lista => lista.map(a => (a.id === acao.id ? { ...a, estado, fim } : a)))
    }
    try {
      const resultado = await next(e)
      await termina(resultado.deny !== undefined ? 'negado' : resultado.isError === true ? 'erro' : 'ok')
      return resultado
    } catch (erro) {
      await termina('erro')
      throw erro
    }
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', requestId: PAINEL }, async ($, e) => {
    const lista = await read($, acoes)
    const medida = await read($, uso)
    const telao = await read($, tela)
    const sensores = await read($, hw)
    const agoraMs = await $.clock.now()
    const hwVivo = sensores.em > 0 && agoraMs / 1000 - sensores.em < 15
    const quente = hwVivo && ((sensores.cpuTemp ?? 0) >= 80 || (sensores.gpuTemp ?? 0) >= 75)
    const acaoTela = lista.find(a => a.id === telao.id)
    const rodando = lista.filter(a => a.estado === 'rodando')
    const ultima = lista[lista.length - 1]
    const atual = rodando[rodando.length - 1]
    const cat = categoriaDe((atual ?? ultima)?.categoria)
    const humor: Humor = atual ? 'trabalhando' : !ultima ? 'dormindo' : ultima.estado === 'ok' ? 'feliz' : 'erro'
    const cor = atual ? cat.cor : humor === 'feliz' ? '#34d399' : humor === 'erro' ? '#ff4d6d' : '#22d3ee'
    const rotulo = atual ? cat.robo.toUpperCase() : humor === 'dormindo' ? 'EM ESPERA' : humor === 'feliz' ? 'MISSÃO CUMPRIDA' : 'ALERTA'
    const manchete = atual
      ? `${cat.verbo}: ${atual.texto}`
      : !ultima
        ? 'Aguardando ordens...'
        : ultima.estado === 'ok'
          ? `Pronto: ${ultima.texto}`
          : `Falhou: ${ultima.texto}`
    const ok = lista.filter(a => a.estado === 'ok').length
    const erros = lista.filter(a => a.estado === 'erro' || a.estado === 'negado').length
    const linhas = Math.max(4, (e.viewport?.rows ?? 40) - 14)
    const historico = lista.slice(-linhas).reverse()

    if (e.surface === 'terminal') {
      const { Box, Text } = $.ui.resolve(e)
      return (
        <Box flexDirection="column">
          <Text color={cor} bold>
            [{rotulo}] {manchete}
          </Text>
          <Text color="#22d3ee">
            {medida.limites
              .map(l => `${l.tipo === 'five_hour' ? '5h' : l.tipo === 'seven_day' ? 'semana' : l.tipo}: ${Math.round(l.porcento)}%`)
              .join('  ·  ') || 'uso: sem leitura'}
          </Text>
          {historico.map(a => (
            <Text key={a.id} color={corEstado(a.estado)}>
              {categoriaDe(a.categoria).icone} {a.texto} {marcaEstado(a)}
            </Text>
          ))}
        </Box>
      )
    }

    const { Box, Text, Svg, Code } = $.ui.resolve(e)
    const svg = cabineSvg({
      humor,
      cor,
      rotulo,
      manchete,
      limites: medida.limites,
      agora: medida.em,
      total: lista.length,
      ok,
      erros,
      rodando: rodando.length,
      quente,
      hardware: hardwareSvg(sensores, agoraMs),
    })
    const alt =
      `${rotulo}: ${manchete}. CPU ${sensores.cpu ?? '--'}% ${sensores.cpuTemp ?? '--'}°C, GPU ${sensores.gpu ?? '--'}% ${sensores.gpuTemp ?? '--'}°C, RAM ${sensores.ram ?? '--'}%. ` + (medida.limites.map(l => `${l.tipo} ${Math.round(l.porcento)}%`).join(', ') || 'uso sem leitura')
    return (
      <Box flexDirection="column" gap={1} padding={1}>
        <Box alignItems="center" flexDirection="column">
          <Svg source={svg} alt={alt} width={560} height={352} isInteractive={true} />
        </Box>
        {telao.tipo !== 'nada' && acaoTela && (telao.tipo === 'codigo' || acaoTela.estado === 'rodando' || ultima?.id === telao.id) && (
          <Box flexDirection="column" gap={1}>
            <Box flexDirection="row" gap={1} alignItems="center">
              <Text mono size="caption" color={categoriaDe(telao.categoria).cor}>
                {categoriaDe(telao.categoria).icone} {categoriaDe(telao.categoria).robo}{' '}
                {telao.tipo === 'codigo' ? (acaoTela.estado === 'rodando' ? 'digitando…' : 'escreveu') : acaoTela.estado === 'rodando' ? 'em movimento…' : 'entregou'}
              </Text>
              <Text mono size="caption" color={corEstado(acaoTela.estado)}>
                {marcaEstado(acaoTela)}
              </Text>
            </Box>
            <Box alignItems="center" flexDirection="column">
              {telao.tipo === 'codigo' ? (
                <Box
                  flexDirection="column"
                  borderStyle="round"
                  borderColor={categoriaDe(telao.categoria).cor}
                  backgroundColor="#070d18"
                  paddingX={1}
                  paddingY={1}
                  gap={1}
                >
                  <Box flexDirection="row" justifyContent="space-between" alignItems="center">
                    <Text mono size="footnote" color="#e2e8f0" weight="semibold">
                      {`●●●  ${telao.arquivo || 'código'}`}
                    </Text>
                    <Text mono size="caption" color={categoriaDe(telao.categoria).cor}>
                      {telao.removidas.length > 0 ? `−${telao.removidas.length} +${telao.adicionadas.length} linhas` : `${telao.adicionadas.length + telao.resto} linhas`}
                    </Text>
                  </Box>
                  {telao.removidas.length > 0 ? (
                    <Code
                      source={`@@ -1,${telao.removidas.length} +1,${telao.adicionadas.length} @@\n` +
                        [...telao.removidas.map(l => '-' + l), ...telao.adicionadas.map(l => '+' + l)].join('\n')}
                      format="diff"
                      path={telao.arquivo}
                    />
                  ) : (
                    <Code source={telao.adicionadas.join('\n')} path={telao.arquivo} startLine={1} />
                  )}
                  {telao.resto > 0 && (
                    <Text mono size="caption" dimColor>
                      … mais {telao.resto} linha{telao.resto > 1 ? 's' : ''} não mostrada{telao.resto > 1 ? 's' : ''}
                    </Text>
                  )}
                </Box>
              ) : (
                <Svg
                  source={transporteSvg(telao, categoriaDe(telao.categoria), acaoTela.estado === 'rodando')}
                  alt={`${telao.tipo}: ${telao.de} para ${telao.para}`}
                  width={560}
                  height={132}
                  isInteractive={true}
                />
              )}
            </Box>
          </Box>
        )}
        <Text mono size="caption" dimColor>
          ── REGISTRO DA MISSÃO ──
        </Text>
        <Box flexDirection="column">
          {historico.length === 0 && (
            <Text dimColor size="footnote">
              Nenhuma ação ainda. Os robôs estão de prontidão.
            </Text>
          )}
          {historico.map((a, i) => {
            const c = categoriaDe(a.categoria)
            return (
              <Box
                key={a.id}
                flexDirection="column"
                paddingX={1}
                backgroundColor={i % 2 === 0 ? '#0b1220' : undefined}
              >
                <Box flexDirection="row" justifyContent="space-between" alignItems="center" gap={2}>
                  <Text mono size="caption" color={c.cor} wrap="truncate-end" maxLines={1}>
                    {c.icone} {c.robo}
                  </Text>
                  <Text mono size="caption" color={corEstado(a.estado)} wrap="clip" maxLines={1}>
                    {marcaEstado(a)}
                  </Text>
                </Box>
                <Text size="footnote" wrap="truncate-end" maxLines={1}>
                  {a.texto}
                </Text>
              </Box>
            )
          })}
        </Box>
      </Box>
    )
  })
}

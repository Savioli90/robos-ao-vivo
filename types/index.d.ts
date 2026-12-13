export type EstadoAcao = 'rodando' | 'ok' | 'erro' | 'negado'

export type Acao = {
  id: string
  ferramenta: string
  categoria: string
  texto: string
  estado: EstadoAcao
  inicio: number
  fim?: number
}

export type Limite = { tipo: string; porcento: number; renovaEm?: string }

export type Uso = { limites: Limite[]; em: number }

export type TipoTela = 'nada' | 'codigo' | 'transporte' | 'apagar' | 'baixar'

export type Tela = {
  id: string
  tipo: TipoTela
  categoria: string
  arquivo: string
  removidas: string[]
  adicionadas: string[]
  resto: number
  de: string
  para: string
}

export type Hw = {
  em: number
  cpu: number | null
  cpuTemp: number | null
  cpuGhz: number | null
  gpu: number | null
  gpuTemp: number | null
  gpuGhz: number | null
  gpuMem: number | null
  ram: number | null
  histCpu: number[]
  histGpu: number[]
}

declare module 'claude-code' {
  interface PluginState {
    'robos-ao-vivo': { acoes: Shaped<Acao[]>; uso: Shaped<Uso>; tela: Shaped<Tela>; hw: Shaped<Hw> }
  }
}

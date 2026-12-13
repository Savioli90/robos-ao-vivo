# Central dos Robôs (robos-ao-vivo)

Painel lateral futurista para o Claude Code: uma equipe de robôs mostra ao vivo o que o Claude está fazendo.

- **Cockpit do robô** com os medidores de uso de 5 horas e semanal. O robô olha para o medidor mais cheio, fica cansado e entra em "energia crítica".
- **Telão de código** que mostra o código real que o Claude está escrevendo ou editando, com cores de sintaxe e comparação de linhas.
- **Animações** de arquivos copiados, movidos, baixados e apagados.
- **Registro da missão** com cada ação, o robô responsável e o status (✓ ok / ✗ erro).
- **Hardware ao vivo (opcional):** CPU, GPU e RAM dentro do quadro do robô. Quando o PC esquenta, o robô solta vapor.

## Instalar

No terminal do Claude Code:

```
/plugin install robos-ao-vivo --marketplace Savioli90/robos-ao-vivo
```

Responda `y` para adicionar o marketplace e escolha o escopo com Enter.

Pelo shell:

```
claude plugin install robos-ao-vivo --marketplace Savioli90/robos-ao-vivo
```

No app desktop: clique no **+** ao lado da caixa de texto, depois em **Plugins**, **Add marketplace** com `Savioli90/robos-ao-vivo`, e por fim em **Add plugin**.

Para abrir o painel, digite `/robos`.

## Hardware (opcional)

Na opção **Arquivo de sensores**, informe o caminho de um JSON que algum programa seu atualize a cada poucos segundos:

```json
{ "cpu": 12, "cpu_temp": 45, "cpu_mhz": 4100, "gpu": 3, "gpu_temp": 38, "gpu_mhz": 2600, "gpu_mem": 14, "ram": 40, "em": 1797121540 }
```

O campo `em` é o horário da leitura em segundos Unix. Se ficar mais de 15 s sem atualizar, o painel mostra "sem sensores". Com a opção vazia, o painel funciona normalmente, só que sem o hardware.

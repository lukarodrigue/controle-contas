---
name: "Controle de Contas — Sistema Visual"
description: "Sistema visual claro e plano para o app mobile de controle de gastos pessoais, seguindo exatamente a especificação do documento."
---

## Overview

Interface mobile (`390 x 844 pt`) em português do Brasil, limpa e plana: fundo claro (`#F6F7F5`), cartões brancos (`#FFFFFF`) com borda de `1pt` (`#E2E5DF`), uma única cor de ação (`#2D4B9A`) e três cores de status (`success`, `warning`, `danger`) usadas exclusivamente com significado e acompanhadas de texto. Apenas tema claro.

## Colors

Sem sombras fortes nem gradientes. Verde, amarelo e vermelho aparecem apenas para status e vêm sempre acompanhados de texto.

```yaml
colors:
  background: "#F6F7F5"
  surface: "#FFFFFF"
  surface-muted: "#EEF0EC"
  border: "#E2E5DF"
  text-primary: "#15171A"
  text-secondary: "#5B6168"
  text-muted: "#6B7178"
  primary: "#2D4B9A"
  on-primary: "#FFFFFF"
  primary-soft: "#E8EDF8"
  success: "#276B43"
  success-soft: "#E6F3EB"
  warning: "#8A560C"
  warning-soft: "#FBF1DE"
  danger: "#B03A27"
  danger-soft: "#FBE9E6"
```

## Typography

Fonte **Inter** com números tabulares (`tabular-nums`) para alinhamento de valores monetários em reais (`R$ 1.234,56`). Ícones de contorno estilo Lucide em `24pt` com cor `text-secondary` (ou `primary` quando ativo na barra de abas).

Icons: Lucide

```yaml
typography:
  display:
    fontFamily: "Inter"
    fontSize: 40px
    fontWeight: 600
    lineHeight: 48px
    letterSpacing: -0.5px
  display-mobile:
    fontFamily: "Inter"
    fontSize: 32px
    fontWeight: 600
    lineHeight: 40px
    letterSpacing: -0.4px
  title:
    fontFamily: "Inter"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.2px
  heading:
    fontFamily: "Inter"
    fontSize: 17px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.1px
  body:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-strong:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  caption:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  small:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
```

## Layout & Spacing

Tela de referência mobile `390 x 844 pt` respeitando áreas seguras do iOS e Android. Escala de espaçamento: `4, 8, 12, 16, 24, 32 pt`. Margem lateral das telas: `16pt`. Espaço entre cartões: `12pt`. Áreas de toque de no mínimo `44 x 44 pt`.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  2xl: 32px
  page-margin: 16px
  card-gap: 12px
```

## Elevation & Depth

Visual limpo e plano, sem sombras fortes nem gradientes. Cartões usam `surface` (`#FFFFFF`) com borda sólida de `1pt` na cor `border` (`#E2E5DF`). Folha inferior usa fundo escurecido atrás (`preto 40%`).

## Shapes

Cantos: cartão `16pt`, botão e campo `12pt`, chip e badge totalmente arredondados (`9999px`), barra de progresso `8pt` de altura com cantos arredondados.

```yaml
rounded:
  card: 16px
  control: 12px
  sheet: 20px
  full: 9999px
```

## Motion & Micro-interaction

Folha inferior sobe em cerca de `250ms`; toast aparece e some com fade após `3s`. Sem animações decorativas, respeitando a opção de reduzir movimento do sistema.

```yaml
motion:
  sheet-enter:
    duration: 250ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  toast-fade:
    duration: 200ms
    delay: 0ms
    timingFunction: ease-out
```

## Voice & Content Strategy

Linguagem simples, sem jargão financeiro ("Livre" em vez de "saldo disponível líquido", "Ciclo" no lugar de "mês"). Textos exatamente como especificados no documento. Valores em reais com espaço após `R$` (`R$ 800,00`), ponto no milhar e vírgula nos centavos; negativo com sinal de menos antes do símbolo (`−R$ 85,00`) na cor `danger`.

## Components

- `components/button.html` — Botão principal (`52pt`), secundário (`52pt`) e botão de texto.
- `components/typography.html` — Escala tipográfica (`display`, `title`, `heading`, `body`, `body-strong`, `caption`, `small`).
- `components/input-field.html` — Campo de texto (`52pt`) e campo de valor.
- `components/tabs.html` — Seletor segmentado e barra de abas.
- `components/card.html` — Cartão padrão (`surface`, borda `border`, cantos `16pt`, padding `16pt`).

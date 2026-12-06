# Controle de Contas

App mobile (iOS e Android) de controle de gastos por **ciclo do salário**: mostra quanto ainda está livre até o próximo pagamento, o que está crítico e onde dá para cortar.

Feito com Expo SDK 58, Expo Router e TypeScript. Projeto de estudo e portfólio.

## Estado atual

Etapa 1 do roadmap (fundação) concluída, mais as telas e as regras de negócio:

- 8 telas e 5 subtelas de ajustes, convertidas do export do Google Stitch para React Native.
- Regras de negócio puras em `src/domain` (ciclo, dia útil, fatura, parcelas, saldo, 50/30/20, status crítico, cortes), com 26 testes.
- Dados em memória (`src/data/mock.ts`), iguais aos "Dados de exemplo" da Especificação das Telas.

Ainda **não** tem backend: login, lançamentos e ajustes funcionam, mas somem ao fechar o app. O Supabase entra na etapa 2.

## Como rodar

Pré-requisitos: Node 20 ou mais novo e o app **Expo Go** no celular (mesma rede Wi-Fi do computador).

```bash
npm install
npx expo start
```

Escaneie o QR code com a câmera (iPhone) ou com o Expo Go (Android).

Para entrar: qualquer e-mail válido com senha de 8 caracteres ou mais. "Criar conta" leva ao primeiro acesso (4 passos) no próximo login.

### Comandos úteis

| Comando | O que faz |
| --- | --- |
| `npm test` | Roda os testes das regras de negócio |
| `npm run typecheck` | Checagem de tipos do TypeScript |
| `npx expo start --clear` | Inicia limpando o cache do Metro |

## Data fixa

O app usa **20/12/2026** como "hoje" (`TODAY` em `src/data/mock.ts`), para os números baterem com a especificação: livre de R$ 800,00, R$ 44 por dia, Lanches estourado, Delivery em risco. Quando o backend entrar, `TODAY` vira a data do aparelho.

## Estrutura

```
src/
  app/                   rotas (Expo Router)
    _layout.tsx          fontes, providers e stack raiz
    (tabs)/              Início, Lançamentos, Faturas, Ajustes + barra com o botão +
    novo.tsx             lançamento rápido (folha sobre a tela atual)
    salario.tsx          fechamento do ciclo ("Salário caiu")
    login.tsx            entrar, criar conta, esqueci a senha
    boas-vindas.tsx      primeiro acesso em 4 passos
    config/              subtelas de Ajustes
  components/            componentes base (botão, cartão, chip, folha, toast...)
  domain/                regras de negócio puras + __tests__
  data/                  tipos, dados de exemplo, estado em memória e seletores
  lib/format.ts          dinheiro e datas em pt-BR, sem depender de Intl
  theme/                 tokens de cor, tipografia e espaçamento
```

Dinheiro é sempre inteiro em centavos (R$ 15,00 = 1500), para evitar erro de arredondamento.

## Referência do Stitch

O export do Stitch tinha 11 arquivos. 9 seguiam a especificação e foram usados como base visual. Dois foram descartados por fugirem dela:

- `entrar_ou_criar_conta_centavo`: login com Google e Apple, campo de nome e textos com "fim do mês" no lugar de ciclo.
- `dashboard_resumo_de_gastos_e_saldo`: "saldo atual", aba Metas, sequência de dias e dados que não batem com a especificação.

O Stitch não gerou as subtelas de categorias, formas de pagamento, gastos fixos e regra do pagamento. Elas foram feitas direto da especificação.

## Diferenças conhecidas em relação à especificação

- **Atalho no ícone do app** ("Novo gasto" / "Ver saldo"): ainda não está feito. Depende do `expo-quick-actions`, que tem código nativo e não roda no Expo Go. Entra junto com o development build.
- **"Ver todas" as categorias** no lançamento rápido expande a lista na própria folha, em vez de abrir outra folha por cima. Assim evita uma folha dentro da outra.

## Próximos passos (roadmap)

1. ~~Fundação~~ (feito)
2. Banco: migração SQL no Supabase com tabelas, RLS, trigger de cadastro e as funções `create_transaction` e `close_cycle`
3. Regras de negócio: já estão em `src/domain`; falta ligar ao banco
4. Login real com Supabase Auth
5. Lançamento rápido gravando no banco + atalho do ícone (development build)
6. Dashboard, faturas, lançamentos, fechamento e ajustes lendo do banco

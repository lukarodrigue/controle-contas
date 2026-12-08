# Controle de Contas

App mobile (iOS e Android) de controle de gastos por **ciclo do salário**: mostra quanto ainda está livre até o próximo pagamento, o que está crítico e onde dá para cortar.

Feito com Expo SDK 58, Expo Router e TypeScript. Projeto de estudo e portfólio.

## Estado atual

- Etapas 1, 2 e 4 do roadmap: telas, banco no Supabase e login de verdade.
- As telas leem e gravam no Supabase (`src/data/api.ts`). Cada usuário só vê os próprios dados, garantido pelas regras de RLS do banco.
- Entradas extras (renda além do salário): somam no livre e na base do 50/30/20, com a opção de guardar direto na Reserva.
- Regras de negócio puras em `src/domain`, com 29 testes. As migrações do banco têm testes próprios (`npm run test:db`).

## Como rodar

Pré-requisitos: Node 20 ou mais novo, o app **Expo Go** no celular (mesma rede Wi-Fi do computador) e uma conta no Expo (`npx expo login` no terminal e login no Expo Go, com a mesma conta).

1. Crie um projeto no [Supabase](https://supabase.com) e rode no SQL Editor, em ordem, os arquivos de `supabase/migrations/` (`0001_init.sql`, depois `0002_extra_income.sql`).
2. Crie o arquivo `.env` na raiz:
   ```
   EXPO_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```
   Use só a chave **publishable**. A secret nunca vai para o app.
3. Instale e rode:
   ```bash
   npm install
   npx expo start
   ```

### Comandos úteis

| Comando | O que faz |
| --- | --- |
| `npm test` | Testes das regras de negócio |
| `npm run test:db` | Testa as migrações num Postgres embutido, com dois usuários |
| `npm run typecheck` | Checagem de tipos do TypeScript |
| `npx expo start --clear` | Inicia limpando o cache (use depois de mudar o `.env`) |

## Limites conhecidos

- O app carrega os 1.000 lançamentos mais recentes. Paginação fica para depois.
- Sem internet, lançar mostra erro e mantém o formulário preenchido. A fila offline está na v2.
- O atalho no ícone do app ainda não existe: precisa de development build (etapa 5).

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
  data/                  api.ts (Supabase), store, seletores, tipos e dados de exemplo dos testes
  lib/supabase.ts        cliente do Supabase (sessão salva no aparelho)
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

1. ~~Fundação~~
2. ~~Banco: migração com tabelas, RLS, trigger de cadastro e funções~~
3. ~~Regras de negócio em `src/domain`~~
4. ~~Login com Supabase Auth e telas lendo e gravando no banco~~
5. Atalho do ícone (development build com EAS)
6. Refinos de interface e v2 (widget, fila offline, edição de lançamento)

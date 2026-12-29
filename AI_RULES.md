# AI Rules

## Tech stack
- React 18 with TypeScript for all application code.
- Vite is used for development, builds, and the app runtime tooling.
- React Router is used for client-side routing, with routes defined in `src/App.tsx`.
- Tailwind CSS is the primary styling system for layout, spacing, typography, and visual design.
- shadcn/ui is the default component library for UI building blocks.
- Radix UI powers accessible low-level primitives underneath many UI components.
- TanStack Query is available for server-state fetching, caching, and async data synchronization.
- React Hook Form and Zod are available for form state management and schema validation.
- Lucide React is the standard icon library for interface icons.
- Sonner and the existing toast components are available for notifications and transient feedback.

## Library usage rules
- Use **TypeScript** for every new source file and keep app code inside the `src/` folder.
- Use **React function components** and hooks; do not add class components.
- Use **React Router** for navigation and page routing. Keep route declarations in `src/App.tsx`, and place page components in `src/pages/`.
- Use **shadcn/ui** first for buttons, dialogs, inputs, cards, tables, dropdowns, sheets, tabs, and other common UI patterns. Do not rewrite these primitives from scratch unless no suitable component exists.
- Use **Radix UI** primitives only when building a custom component that is not already covered by an existing shadcn/ui component.
- Use **Tailwind CSS** for styling. Prefer utility classes in components over custom CSS files. Only add custom CSS when Tailwind alone is not practical.
- Use **TanStack Query** for API/server data that needs fetching, caching, refetching, loading states, or mutation handling. Do not use it for simple local UI state.
- Use **React state/hooks** for local component state, temporary UI interactions, and view-only state.
- Use **React Hook Form** for non-trivial forms, especially forms with validation, multiple fields, or submission handling.
- Use **Zod** to define validation schemas for user input and pair it with React Hook Form via `@hookform/resolvers` when schema-based validation is needed.
- Use **Lucide React** for icons throughout the app. Avoid mixing in other icon libraries.
- Use **Sonner** or the existing toast utilities for success, error, and status notifications instead of building custom toast systems.
- Use **Recharts** for charts and data visualizations; do not hand-roll chart components with raw SVG unless there is a specific need.
- Use **date-fns** for date formatting, parsing, and date math instead of custom date utilities.
- Use the existing **`cn` utility** patterns with `clsx`, `tailwind-merge`, and class-variance-authority when composing class names or component variants.
- **Inputs numéricos (Mobile UX)**: Nunca use `type="number"` em inputs numéricos. Use sempre `type="text"` com `inputMode="numeric"` (e `pattern="[0-9]*"` para inteiros) ou `inputMode="decimal"` (para moeda/decimais), permitindo apagar o campo e deixá-lo vazio sem forçar `"0"`.

## Structure rules
- Put reusable UI or feature components in `src/components/`.
- Put route-level screens in `src/pages/`.
- Keep components small and focused; extract reusable pieces instead of creating very large page files.
- Prefer existing project patterns and imports (such as `@/` aliases) when adding new code.
- Reuse existing providers already configured in the app, including query, tooltip, and toast providers.

## Regras de Idioma e Planejamento (.planning)

1. **Idioma Obrigatório**: Todos os documentos de planejamento na pasta `.planning/` (incluindo `ROADMAP.md`, `STATE.md`, `implementation_plan.md`, `task.md`, `walkthrough.md`, planos de fase, históricos e arquivos de contexto) devem ser escritos exclusivamente em **Português Brasileiro (pt-BR)**.
2. **Criação e Atualizações**: Qualquer novo arquivo de planejamento ou alteração em arquivos existentes criada por assistentes de IA deve seguir essa diretriz de idioma estritamente.
3. **Comentários de Código**: Prefira escrever novos comentários de código explicativos e mensagens de commit em Português Brasileiro (pt-BR), mantendo coerência com a documentação do projeto.
4. **Commits (Conventional Commits)**: Toda vez que finalizar uma phase (no frontend ou backend), deve ser feito um commit seguindo estritamente as regras de *Conventional Commits*:
   - `feat`: Nova funcionalidade
   - `fix`: Correção de bug
   - `refactor`: Refatoração sem alterar comportamento
   - `style`: Formatação, lint, espaços
   - `docs`: Documentação
   - `test`: Testes
   - `chore`: Tarefa técnica/manutenção
   - `perf`: Melhoria de performance
   - `build`: Build/dependências
   - `ci`: Pipeline/CI/CD
   - `revert`: Reverter commit

## Padrão de telas (kit `src/components/page`)

O kit é **idêntico** neste admin e no da Pode Mais (`ecommerce-admin-front`). Ao mudar uma peça, copie a pasta `src/components/page/` inteira para o outro admin. Para ver todas as peças, rode `npm run dev` e abra `/dev/pecas` (a vitrine só existe em desenvolvimento).

1. **Toda tela nova** usa `PageShell` com `PageHeader`. Um único `<h1>` por tela, sempre o do `PageHeader`.
2. **Uma ação principal** no `primaryAction`; as outras vão em `moreActions` (menu "Mais opções"). Excluir usa `destructive: true`.
3. **Telas de lista** usam `ListPage`: esqueleto ao carregar, erro com "Tentar de novo" e `EmptyState` quando vazia.
4. **Formulários** usam `FormSection` (título, explicação, Salvar no fim).
5. **Confirmação** sempre por `useConfirm()` / `ConfirmDialog`. Não use `window.confirm()`. Botão vermelho só para excluir ou desfazer.
6. **Status de pedido e pagamento** sempre por `OrderStatusBadge` / `PaymentStatusBadge` (nomes e cores em `components/page/status.ts`). Outros status usam `StatusBadge` com `tone`.
7. **Avisos** sempre por Sonner (`import { toast } from "sonner"`). Não use `use-toast` em código novo.
8. **Dados da API** sempre por um hook em `src/hooks/` com `useQuery` / `useMutation`. Nada de `useEffect` com `setLoading` à mão.
9. **Tela acima de ~400 linhas** é dividida em `src/components/<assunto>/`.

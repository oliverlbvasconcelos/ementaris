# Design System — Plataforma Ementaris

**Referência de direção visual:** Editorial acadêmico minimalista inspirado em portais universitários de notícias ([UFC Informa](https://ufcinforma.ufc.br/pt)).

## 1. Paleta de Cores (Claro e Escuro)

Definida em `packages/ui/src/tokens.css`:

| Token | Tema Claro | Tema Escuro | Uso |
| :--- | :--- | :--- | :--- |
| `--em-bg-canvas` | `#FAF9F6` | `#121210` | Fundo principal (off-white quente / carvão quente) |
| `--em-bg-surface` | `#FFFFFF` | `#1A1A17` | Superfícies de cards, cabeçalho e painéis |
| `--em-bg-subtle` | `#F3F1EC` | `#23231F` | Fundos secundários e faixas de destaque |
| `--em-text-primary` | `#18181B` | `#F4F3EE` | Títulos e texto principal de alto contraste |
| `--em-text-secondary` | `#4A4A46` | `#C9C7BE` | Corpo de texto longo e descrições |
| `--em-text-muted` | `#6E6D68` | `#98968C` | Metadados e legendas |
| `--em-border-hairline` | `#E2DFD7` | `#2D2D28` | Bordas finas estruturais (*hairline*) |
| `--em-accent-primary` | `#7C2D12` | `#D97757` | Acento institucional (terracota/oxblood acadêmico — sem azul genérico) |

## 2. Tipografia

- **Manchetes e leitura editorial (`--em-font-serif`):** `Newsreader`, `Georgia`, `serif`
- **Controles e UI (`--em-font-sans`):** `Inter`, system sans-serif
- **Códigos, MRAC, tags e hashes (`--em-font-mono`):** `JetBrains Mono`, monospace

## 3. Regras Obrigatórias

- Zero gradientes decorativos, zero sombras pesadas, zero ilustrações genéricas de IA.
- Diagramas técnicos em **SVG vetorial editorial** com tokens CSS do próprio sistema (adaptam-se automaticamente ao tema claro e escuro).
- Biblioteca única de ícones: `lucide-react` (sem emojis como ícones de interface).
- Todos os estados tratados explicitamente: carregamento, erro, vazio e sucesso.

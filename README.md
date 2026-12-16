# Aplicações

Repositório central para organizar, desenvolver e versionar as minhas aplicações. Cada projeto vive isolado na sua própria pasta dentro de `apps/`, permitindo usar a tecnologia mais adequada para cada ideia (Web, API, CLI, automações, IA, etc.).

## Estrutura do Repositório

```text
.
├── apps/             # Cada aplicação em sua própria pasta (ex: apps/meu-app/)
├── docs/             # Ideias, anotações, arquitetura e decisões técnicas
├── AGENTS.md         # Convenções do repositório para assistentes de código
├── .editorconfig     # Padronização de formatação entre editores
├── .gitattributes    # Padronização de quebras de linha (LF) e binários
└── .gitignore        # Regras globais de arquivos ignorados (multi-stack)
```

## Catálogo de Aplicações

| Aplicação | Descrição | Stack | Status |
| :--- | :--- | :--- | :--- |
| [outpick](apps/outpick/) | Assistente tático em tempo real (Dashboard + Overlay) para Marvel Rivals e Overwatch | Overwolf Electron, TypeScript, React 19, Tailwind, Zustand, Zod, SQLite | Concluída (v0.1.0) |

## Convenções

- **Isolamento por projeto:** cada aplicação fica em `apps/<nome-em-kebab-case>/` com suas próprias dependências, configurações e scripts.
- **Documentação local:** toda aplicação deve ter um `README.md` explicando o que faz, como instalar e como rodar localmente.
- **Variáveis de ambiente:** nunca versione arquivos `.env` reais; mantenha um `.env.example` documentando as chaves necessárias.
- **Commits organizados:** prefira mensagens curtas e descritivas no estilo Conventional Commits (ex.: `feat(meu-app): adiciona tela inicial`, `fix(meu-app): corrige validação`).
- **Ideias em aberto:** anote rascunhos e próximos projetos em [docs/ideias.md](docs/ideias.md).

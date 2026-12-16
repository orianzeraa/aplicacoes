# Outpick

Assistente tático em tempo real para **Marvel Rivals** e **Overwatch**, construído com **Overwolf Electron (`ow-electron`)**, **TypeScript (`strict`)**, **React 19**, **Vite**, **Tailwind CSS v4**, **Zustand**, **Zod** e **SQLite (`better-sqlite3`)**.

Funciona simultaneamente como **Dashboard principal** (segundo monitor / Alt+Tab) e **Overlay In-Game configurável** (transparente e *click-through* por padrão), respeitando integralmente as regras de anti-cheat e Termos de Serviço da Overwolf, NetEase e Blizzard.

## Conformidade Anti-Cheat e Privacidade

- **Fonte exclusiva de eventos ao vivo:** Overwolf Game Events Provider (GEP) via `ow-electron` (Marvel Rivals `24890` e Overwatch `10844`) ou `MockGepProvider` em desenvolvimento.
- **Zero leitura de memória, DLLs customizadas, OCR ou automação de cliques/teclas.**
- **Zero rastreamento de ultimate inimiga:** `ult_charge` é descartado pelo schema Zod e nenhum estimador de ultimate existe na aplicação.
- **Privacidade:** nomes ocultos (`*****` no Diamante 3+ do Marvel Rivals) e perfis privados em APIs externas exibem um estado neutro (`Nome Oculto` / `Perfil Privado`) sem requisições externas indevidas.

## Funcionalidades Principais

- **Motor de Recomendação (`< 10ms`):** fórmula ponderada configurável (`40% Counter + 25% Sinergia/Team-Ups + 15% Mapa/Geometria + 10% Meta + 10% Hero Pool`) com tags curtas de justificativa.
- **Regras específicas por jogo:**
  - *Marvel Rivals:* 21 heróis, 7 mapas, 9 Team-Ups (âncora + beneficiados) e recomendador de Bans (Competitivo).
  - *Overwatch:* 22 heróis, 7 mapas (todos os 6 modos), suporte a 5v5/6v6, detector de arquétipos (*Dive / Brawl / Poke*) e afinidade geométrica de mapa.
- **Alertas Táticos & Swap Detector:** detecta ameaça aérea sem hitscan, falta de anti-dive/peel, baixa pressão em escudos, falta de burst heal/cleanse e trocas de heróis inimigos em tempo real.
- **Dashboard Principal (5 telas):** Partida Ao Vivo, Simulador GEP & Counter Picker Manual, Meta & Tier List, Hero Pool & Histórico SQLite (incluindo Piores Matchups) e Configurações.
- **Overlay In-Game:** janela transparente, *Always-on-Top*, *click-through* (`Alt+X` mostrar/ocultar, `Alt+I` alternar modo interativo), com 3 widgets `React.memo` arrastáveis e recolhíveis.
- **APIs Externas com Cache SQLite TTL:** OverFast API (pública) e MarvelRivalsAPI (`x-api-key` opcional) com cooldown automático em 429/503, fallback *stale-while-error* e operação 100% offline sobre `data/meta/`.

## Documentação Arquitetural

Consulte [ARCHITECTURE.md](./ARCHITECTURE.md) para a árvore de arquivos, eventos GEP mapeados, schemas Zod e esquema DDL SQLite.

## Pré-requisitos

- **Node.js 22+** e **npm 10+**
- Toolchain C++ nativa (para `better-sqlite3`)
- Para GEP ao vivo e overlay injetado em produção: **Windows 10/11** com `@overwolf/ow-electron`

## Instalação e Comandos

```bash
npm install

# Verificação de tipos (Main + Preload + Core + Renderer)
npm run typecheck

# Lint (ESLint)
npm run lint

# Testes automatizados (Vitest — 31 testes em 9 suítes)
npm test

# Build completo (Renderer /dashboard + /overlay e Main/Preload)
npm run build

# Desenvolvimento local com Simulador GEP (Electron padrão)
npm run dev:renderer
npm run dev:electron
```

### Rodando com Overwolf Electron no Windows (Produção / Dev Mode)

```bash
# Instala o runtime e empacotador oficiais da Overwolf
npm run ow:install-windows

# Executa com GEP ao vivo (OUTPICK_GEP_MODE=gep OUTPICK_RUNTIME=ow-electron)
npm run start:ow

# Empacota instalador Windows (configure OW_CLI_EMAIL, OW_CLI_API_KEY e OW_BUILD_KEY)
npm run build:ow
```

## Variáveis de Ambiente

Copie `.env.example` para `.env` caso queira customizar `OUTPICK_RUNTIME`, `OUTPICK_GEP_MODE` ou chaves opcionais. Nunca versione o arquivo `.env`.

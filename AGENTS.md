# Guia do Repositório para Agentes

Este repositório reúne múltiplas aplicações independentes do usuário.

## Regras ao criar ou editar aplicações

1. **Localização:** crie cada nova aplicação em `apps/<nome-em-kebab-case>/`, mantendo-a autocontida (suas próprias dependências, scripts e testes).
2. **Documentação:** toda nova aplicação deve incluir um `README.md` com descrição, pré-requisitos e comandos para rodar e testar.
3. **Catálogo:** sempre que adicionar, renomear ou concluir uma aplicação, atualize a tabela **Catálogo de Aplicações** no `README.md` da raiz.
4. **Segredos e ambiente:** nunca commite arquivos `.env`, chaves ou credenciais. Se a aplicação usar variáveis de ambiente, crie um `.env.example`.
5. **Qualidade:** respeite `.editorconfig`, mantenha o código limpo e rode build/testes/lint da aplicação alterada antes de finalizar.
6. **Idioma:** documentação e textos voltados ao usuário devem ser escritos em português (pt-BR), salvo se solicitado o contrário.

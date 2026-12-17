# Instruções para agentes de IA — ProgWeb 2 (IFSC Garopaba)

Repositório público da UC Programação para a Internet 2 (CST em Sistemas para Internet):
dashboard da UC (GitHub Pages: `index.html` + `js/`), backend Google Apps Script
(`apps-script/Code.gs`), roteiros práticos em LaTeX (`roteiro-*/`) e materiais de apoio.

**Antes de qualquer tarefa, leia:**
1. [`.agents/AGENTS.md`](.agents/AGENTS.md) — regras do repositório (deploy, commits, LaTeX,
   tipografia do dashboard, código completo nos roteiros).
2. [`base-de-conhecimento/README.md`](base-de-conhecimento/README.md) — índice: qual documento
   consultar para cada tipo de tarefa.

**Regras que não podem ser quebradas:**
- Nunca versionar dados de estudantes: `atividades-entrega/` está no `.gitignore` e deve
  continuar fora do Git (notas, e-mails, links, relatórios de similaridade).
- Não testar o backend com IDs de demanda inventados (o Apps Script cria a linha na planilha).
- Commits em português, iniciando com verbo de ação; só commitar/fazer push quando o docente pedir.
- Ao mudar `js/app.js` ou módulos, atualizar o `?v=` de cache em `index.html`/imports.
- Validar antes de commitar: `node --check js/app.js` e
  `node --experimental-vm-modules tests/avaliacao.test.cjs`.
- Responder e documentar em português do Brasil.

Este arquivo existe em três cópias com o mesmo conteúdo (`AGENTS.md` para Codex e outros,
`CLAUDE.md` para Claude Code, `GEMINI.md` para Gemini). As regras completas ficam em
`.agents/AGENTS.md`; altere lá e mantenha estas cópias curtas.

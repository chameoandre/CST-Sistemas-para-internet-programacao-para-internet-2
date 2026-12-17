# Directives & Quality Assurance Rules for ProgWeb 2 Workspace (IFSC Garopaba)

The rules in this file are automatically loaded by the AI assistant whenever working within this workspace.

## 1. GitHub Pages & Deployment Verification
- **Jekyll Bypass (.nojekyll):** Maintain a `.nojekyll` file at the repository root to prevent GitHub Pages build failures on raw code snippets, LaTeX files, or macOS metadata.
- **Post-Push Live Verification:** After pushing commits with `git push origin main`, verify live deployment readiness and ensure GitHub Pages URLs respond cleanly without build errors.

## 2. Pedagogical Progression & Code Examples
- **Library Separation:** Keep pure static component layouts (e.g., Bootstrap 5 static cards/tables) distinct from interactive versions (Bootstrap + jQuery / JS).
- **Step-by-Step Library Introductions:** When introducing a new library or tool for the first time (e.g., jQuery in Exemplo 6), explicitly teach the 3 mandatory steps:
  1. Script inclusion via CDN (`<script src="..."></script>`).
  2. Safe DOM initialization wrapper (`$(document).ready(function() { ... })`).
  3. Command syntax and selector anatomy (`$(seletor).método()`).
- **Spacious Code Previews:** Presentation slide code blocks (e.g., Slide 7 & Slide 8) must use generous scroll viewports (`max-height: 420px` or 100% card width) to facilitate live coding and classroom projection.
- **Explicit Dependency CDN Declarations:** Always declare required secondary CDN stylesheets (such as `bootstrap-icons.min.css` for `<i class="bi bi-*"></i>`) in code examples and slide documentation.

## 3. LaTeX Compilation & PDF Output
- **Compiler Requirement:** Use `tectonic` for all `.tex` file compilations (`prog-internet-2.tex`, `plano_de_ensino.tex`, etc.).
- **PDF Artifact Sync:** Always compile and verify output PDFs after editing TeX sources.

## 4. Repository Hygiene & Commits
- **Git Commit Messages:** Write clear, professional commit messages in Portuguese starting with action verbs (e.g., `Estrutura o Exemplo 6...`, `Adiciona o arquivo .nojekyll...`).
- **Ignored Metadata:** Maintain `.gitignore` entries for `.DS_Store`, `Icon\r`, and auxiliary LaTeX build logs.

## 5. Workspace Trust & Command Execution Directives
- **Trusted Workspace Execution:** This workspace (`uc-programacao-para-a-internet-2`) is fully trusted for file creation, modification, LaTeX compilation via `tectonic`, and Git operations.
- **Streamlined Command Execution:** Always combine shell commands into single non-interactive executions (e.g. using `&&` operators) to streamline builds, testing, and git deployments without unnecessary interactive prompt pauses.

## 6. Base de Conhecimento & Regra do Código Completo (Zero-Ellipsis Rule)
- **Base de Conhecimento:** Consultar as diretrizes em `base-de-conhecimento/` como fonte única de verdade para elaboração de materiais didáticos.
- **Código Completo em Tutoriais:** Todo trecho de código nos roteiros destinados aos estudantes deve ser 100% completo, sem resumos, sem reticências (`...`) ou omissões de elementos (como `#toastMensagem`, opções de `<select>`, ou contêineres). Qualquer elemento manipulado no JavaScript deve estar expressamente criado no HTML dos passos anteriores.

## 7. Tipografia e Bootstrap no Dashboard (`index.html`)
- **Bootstrap obrigatório:** O `index.html` carrega o Bootstrap 5.3.3 (`bootstrap.min.css`). Não remova esse link: o markup depende das classes utilitárias (`text-muted`, `small`, `fw-bold`, `row`/`col-*`, `form-control` etc.).
- **Sem tamanhos inline:** Não use `font-size` em atributos `style`. Use os tokens da "CAMADA DE LEGIBILIDADE": `--fs-label` (12px), `--fs-caption` (13px), `--fs-small` (14px), `--fs-body-sm` (15px) e `--fs-body` (16px).
- **Piso de leitura:** Texto corrido nunca fica abaixo de 15px; somente selos e rótulos curtos podem usar 12–13px.
- **Contraste:** Texto secundário usa `var(--text-muted)`, nunca um cinza fixo; contraste mínimo de 4,5:1 nos temas claro e escuro.
- **Fontes:** Inter (corpo), Outfit (títulos) e Fira Code (código). Novas regras de estilo entram na camada de legibilidade, no fim do `<style>`.

## 8. Padrão Visual dos Roteiros em PDF (LaTeX)
- **Preâmbulo único:** Todo roteiro carrega `base-de-conhecimento/preambulo-roteiro-moderno.tex` via `\input` no `main.tex` (definindo antes `\numeroRoteiro` e `\tituloCurto`). Não duplique pacotes, cores ou caixas no `main.tex`.
- **Guia do padrão:** Siga `base-de-conhecimento/padrao-visual-roteiros-pdf.md` (capa `\capaRoteiro`, `\cartoesUC`, objetivos, `mapaAula`, `\trilhaRoteiros`, `\passo`, janelas de código com nome do arquivo, `boxTeste`, `checklist`). Referência: `roteiro-5/content.tex`.
- **Código copiável:** Nenhuma linha dentro de janelas de código pode passar de 103 caracteres. Blocos curtos levam `\manterJunto{n}` antes do `\passo`; não use `\newpage` nem `\vspace` manuais para paginar.
- **Ícones:** Apenas nomes do Font Awesome 5 (pacote `fontawesome5`).

## 9. Avaliação, Entregas e Privacidade (fechamento 2026/2)
- **Documento de referência:** `base-de-conhecimento/sistema-avaliativo-e-entregas.md` (composição da nota, demanda `DEM-ENTREGA-GITHUB` com vários links separados por `;`, demandas arquivadas, SNCT validada por equipe, implantação do Apps Script e armadilhas já resolvidas).
- **Privacidade:** o repositório é público. `atividades-entrega/` fica no `.gitignore`; nunca versione dados de estudantes. A leitura pública do Apps Script não devolve links de entregas; links só via ação autenticada `demandas_docente`.
- **Não reintroduza bugs resolvidos:** visibilidade de abas é local (só o padrão no código vale para estudantes); hora de prazo passa por `normalizarHoraPrazo()`; entregas são mescladas chave a chave no backend; entrega GitHub não é espelhada na frente SNCT.
- **Backend:** após alterar `apps-script/Code.gs`, publique **nova versão** da mesma implantação. Se o backend passar a devolver menos dados, faça o push do frontend antes.
- **Testes do backend:** nunca chame ações com IDs de demanda inventados (`concluirDemanda` cria a demanda se ela não existir).

## 10. Arquivos de instruções na raiz
- `AGENTS.md` (Codex e outros), `CLAUDE.md` (Claude Code) e `GEMINI.md` (Gemini) são cópias curtas que apontam para este arquivo e para `base-de-conhecimento/README.md`. Mantenha as três com o mesmo conteúdo.

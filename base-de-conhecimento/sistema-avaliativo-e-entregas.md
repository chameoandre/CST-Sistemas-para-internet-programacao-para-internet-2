# Sistema avaliativo, entregas e privacidade — ProgWeb 2

> Registrado em 17/12/2026, no fechamento do semestre 2026/2.
> Este documento descreve **como** o dashboard recebe e avalia as entregas. Ele não contém
> nenhum dado de estudante: o repositório é público.

## 1. Composição da nota

- A nota é 100% composta pelas atividades em `js/config/avaliacaoData.js`
  (`ROTEIROS_ENTREGA_PADRAO`, espelhado em `apps-script/Code.gs`):
  R01, R02, R03 (Atividade 1 no SIGAA), R04, R05, **SNCT**, R06-P1 e R06-P2 — todas com peso 1
  (cada uma vale 1/8 = 12,5%). Não há prova teórica.
- `publicado` em cada atividade controla **apenas** se a nota aparece para o estudante; não
  bloqueia entregas.
- Fechamento: a média usa somente notas lançadas enquanto houver pendências e fica marcada
  como **Parcial**; esses estudantes não entram nos totais de aprovados/recuperação.
  Nota ausente não vira zero automaticamente; zero lançado explicitamente entra no cálculo.
  Antes de transferir ao SIGAA, confira que as oito atividades possuem nota e que os pesos
  continuam iguais a 1. A exportação identifica médias parciais na coluna Situação.
- A1–A4 são identificadores históricos/de rubrica, sem percentuais próprios na média atual;
  A1 não deve ser selecionada para novas demandas. O fechamento antigo usa o mesmo motor
  das oito atividades e não gera notas estimadas. Os percentuais exibem uma casa decimal
  quando necessário (12,5% no padrão), inclusive na resposta autenticada do backend.

- **SNCT é avaliada à parte** da entrega dos repositórios: o docente valida por equipe/frente
  (todos os integrantes de uma frente com repositório público e correto recebem "Entregue" na
  coluna SNCT da aba 6). Nunca misture o repositório da SNCT com o repositório dos roteiros.

## 2. Canal de entrega: demanda `DEM-ENTREGA-GITHUB`

- É **a** forma de o estudante entregar: card fixado no mural/aba Demandas, botão
  "Registrar entrega". Link direto: `…/#entrega-github` (abre a aba Demandas e destaca o card).
- **Vários repositórios**: o estudante cola os links separados por ponto e vírgula (`;`).
  Validação no navegador (`normalizarLinksGithub` em `js/app.js`) **e** no backend
  (`normalizarLinksGithub_` em `Code.gs`): só `https://github.com/usuario/repo` ou
  `https://usuario.github.io/...`; remove `.git`, barra final e duplicados; máximo 10 links.
- Prazo e hora ficam no objeto `DEMANDA_ENTREGA_GITHUB` (`js/app.js`). Depois do prazo o painel
  bloqueia a primeira entrega e o aviso do topo (`#avisoEntregaFinal`, `index.html`) some.
- A entrega da demanda **não** é copiada para a frente da SNCT do estudante (havia esse bug).
- A aba "6. Avaliação/Entregas" fica **oculta para estudantes** (padrão `'tab-avaliacao': false`)
  para haver um único canal de entrega. Para liberar (ex.: publicar notas), troque o padrão no
  código e publique — ver armadilha 5.1.

## 3. Mural enxuto: demandas arquivadas

- `DEMANDAS_ARQUIVADAS` (`js/app.js`) e `DEMANDAS_ARQUIVADAS_` (`Code.gs`) listam IDs antigos
  que continuam na planilha (histórico) mas não são exibidos nem servidos. Para trazer uma de
  volta, remova o ID **das duas listas**.
- `CFG-CRONOGRAMA-UC` é registro de configuração do cronograma: nunca arquive nem apague.

## 4. Privacidade (repositório público)

- `atividades-entrega/` (pastas por estudante, clones, relatórios) está no `.gitignore`.
  **Nunca** versione dados de estudantes, notas, e-mails ou relatórios de similaridade.
- A leitura pública do Apps Script (`doGet`) **não** devolve links de entregas: cada entrega sai
  só com `entregue`, `dataEntrega`, `registradoPor` e `temLink`. Também saem vazios `evidencia`,
  `autorEmail` e `autorMatricula`.
- Os links completos chegam só ao docente autenticado com Google, pela ação
  `demandas_docente` (`carregarLinksEntregasDocente` em `js/app.js`, no máximo 1×/min).
- Na interface, o estudante vê apenas os **próprios** links; o docente vê todos.
- Notas, observações e entregas da aba 6 só trafegam por ações autenticadas (`idToken` Google +
  `exigirDocente_`).

## 5. Armadilhas já encontradas (não reintroduza)

1. **Visibilidade de abas é local**: o painel "visibilidade dos módulos" grava em `localStorage`
   do navegador de quem clica. Liberar uma aba ali **não** a libera para os estudantes; só o
   padrão no código vale para eles.
2. **Planilha converte "23:59" em data** (`Sat Dec 30 1899 …`). Toda hora de prazo passa por
   `normalizarHoraPrazo()`, que só aceita `HH:MM` e cai em `23:59` no resto. Sem isso o prazo
   nunca expira.
3. **Sobrescrita de entregas**: cada navegador envia a sua cópia de `entregas` via `criarDemanda`.
   O backend (`criarOuSalvarDemanda_`) **mescla** chave a chave e preserva o link gravado quando
   a entrega recebida não tem link (exceto quando `entregue === false`, que é desmarcação).
   Não volte a gravar `entregas_json` inteiro por cima.
4. **Sincronização sem links**: como a leitura pública não traz `link`, o frontend preserva o link
   local quando o remoto não tem (merge em `sincronizarComBackendAppsScript`) e usa `temLink` para
   não reenviar entregas em loop.
5. **Docente marcando entrega sem querer**: clicar num nome (visão em etiquetas) pede `confirm()`.
   O docente tem também a **visão em lista** (tabela, filtros, "Copiar lista") e o painel de
   entregas é **retrátil** (estado por demanda em `localStorage`).
6. **`concluirDemanda` cria a demanda se o ID não existir.** Nunca teste o backend com IDs
   inventados: isso cria linhas fantasmas na planilha visíveis para a turma.
7. **Sessão do painel ≠ token do backend**: o painel lembra o login (localStorage), mas o
   `idToken` do Google expira em ~1 h. Erro "Sessão Google necessária" ⇒ sair e entrar de novo
   pelo botão do Google.

## 6. Implantação

- **Frontend** (GitHub Pages): commit + push. Ao alterar `js/app.js` ou módulos, atualize o
  `?v=AAAAMMDD_xxx` correspondente em `index.html`/imports (cache de módulos ES6).
- **Backend** (`apps-script/Code.gs`): colar no editor do Apps Script → salvar → **Implantar →
  Gerenciar implantações → lápis → Nova versão** (mesma implantação, para a URL `/exec` não
  mudar). Executar como "Eu", acesso "Qualquer pessoa".
- Se uma ação autenticada disser "Você não tem permissão para chamar UrlFetchApp.fetch", execute
  `autorizarAcessoExterno` no editor, aceite a permissão de serviço externo e publique nova versão.
- **Ordem**: se frontend e backend mudam juntos e o backend passa a devolver menos dados, faça o
  **push primeiro**, depois o Apps Script.
- Rodar antes de commitar: `node --check js/app.js` e
  `node --experimental-vm-modules tests/avaliacao.test.cjs`.

## 7. Pendências de segurança conhecidas

- As ações de demanda (`criarDemanda`, `concluirDemanda`, `removerDemanda`…) não exigem
  `idToken`: qualquer pessoa que conheça a URL da API pode chamá-las.
- O login manual (digitar e-mail) aceita o e-mail do professor e ativa o modo docente na
  interface (os dados privados continuam protegidos pelo `idToken`).
- A leitura pública ainda expõe e-mail/matrícula em `votos` da SNCT.

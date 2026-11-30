# Cronograma e ponto atual compartilhados

## Percurso e edição

O cronograma oferece três visões: histórico/datas do SIGAA, planejamento anterior
com seus 20 tópicos preservados e acompanhamento atual dos roteiros. A transcrição
e os critérios estão em `reconciliacao-cronograma-sigaa-2026.md`. A marcação verde
não determina sozinha o conteúdo ministrado; datas sem associação permanecem pendentes.

O acompanhamento usa etapas de trabalho, sem converter automaticamente
roteiros em número de aulas ou datas. A ordem reflete o percurso informado pelo
docente: Roteiros 01–05, preparação e execução dos cursos da SNCT, Roteiro 06 e
fechamento. O Roteiro 06 é o ponto atual e a última etapa técnica prevista.
A continuidade dentro da UC e as orientações finais são ajustadas pelo docente.

Na aba Cronograma, ative o acesso docente existente e abra **Atualizar o ponto da
turma**. Escolha a etapa atual, informe onde a turma parou, escreva uma orientação
pública e marque as concluídas. **Publicar para a turma** grava o estado; editar
campos apenas mantém um rascunho local. A etapa atual não é simultaneamente
marcada como concluída. As etapas anteriores podem ser marcadas com um botão.

O ponto publicado aparece na aba Cronograma e acima dos cards de roteiros.
Os estudantes recebem o estado pela sincronização existente do dashboard
(atualmente a cada 25 segundos, ao retornar à página ou ao usar Sincronizar).
O plano de ensino em PDF é um documento separado do cronograma operacional.

## Persistência: reutilizar a infraestrutura existente

- Backend: URL de `progweb2-config.js`, Google Apps Script e sua planilha.
- Operação existente: `criarDemanda`, que atualiza a mesma linha por ID.
- Aba existente: `Demandas`.
- Registro reservado: `CFG-CRONOGRAMA-UC`, projeto `CONFIGURACAO_UC`, tipo
  `configuracao_cronograma`, instrumento `CONFIG`, sem pontuação de atividade.
- `descricao`: JSON com `esquema`, `etapaAtual`, `concluidas`, `pontoAtual`,
  `orientacao`, `datasEtapas`, `versaoId`, `atualizadoEm` e `autor`. Limite de 4.000 caracteres
  compatível com o escritor atual do backend; campos possuem limites menores.
- Gravação sempre com `notificarEmail: false` e destinatários vazios.
- Não requer nova ação nem nova implantação do Apps Script.
- O registro é retirado da coleção de demandas antes da renderização, das
  avaliações e da reconciliação. Também é filtrado ao carregar o cache legado.

A gravação só é anunciada depois de outro GET retornar a mesma `versaoId`.
Uma resposta POST opaca (`no-cors`) não basta como confirmação. A versão remota
é consultada antes do envio para detectar edição baseada em dados desatualizados;
o backend continua usando o upsert existente, sem transação de comparação de versão.
Falhas preservam o rascunho e a última versão publicada, sem promover um rascunho
local a estado compartilhado.

`datasEtapas` é opcional para manter compatibilidade com registros anteriores.
Cada chave é um ID de etapa conhecido e contém `{inicio: "AAAA-MM-DD", fim: ""}`;
o fim é opcional. Datas precisam existir no calendário e formar intervalo válido.
O docente informa datas confirmadas no formulário, mantendo a transcrição do SIGAA
separada dessas informações. Não preencher datas do MariaDB a partir dos commits.

## Cache e responsabilidades

- `progweb2_cronograma_publicado_v1`: última versão compartilhada recebida.
- `progweb2_cronograma_rascunho_v1`: formulário ainda não publicado.
- `js/config/cronogramaData.js`: percurso e valores padrão.
- `js/config/cronogramaHistoricoData.js`: capturas SIGAA e os 20 tópicos recuperados.
- `js/views/cronogramaHistoricoView.js`: histórico, calendário e planejamento anterior.
- `js/services/cronogramaService.js`: validação, cache, serialização e confirmação.
- `js/views/cronogramaView.js`: formulário, etapa atual, lista e resumo dos roteiros.
- `js/app.js`: integra o módulo à sincronização e ao modo docente já existentes.

Os valores padrão apresentam o contexto informado pelo professor; uma versão
válida da planilha passa a ser a fonte compartilhada. O acesso de edição reutiliza
o mesmo mecanismo docente já presente no dashboard.

## Verificação

Execute `node --experimental-vm-modules tests/cronograma.test.cjs`.
O teste verifica o esquema, separação entre rascunho e publicado, confirmação da
gravação, conflito de versão, resposta opaca e contrato com o escritor/leitor
reais de `apps-script/Code.gs`, sem e-mails e sem duplicar a linha.

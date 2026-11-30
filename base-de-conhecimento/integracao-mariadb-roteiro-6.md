# Integração com MariaDB — Roteiro 06

## Progressão didática

O Roteiro 05 já contém Flask e persistência SQLite. O Roteiro 06 apresenta
um servidor MariaDB do XAMPP em duas etapas, aproveitando a infraestrutura do
laboratório e conectando a teoria de banco às operações observáveis pela interface.

- **Parte 1:** categorias com `id` e `nome`, uma tabela e uma tela com CRUD completo.
- **Parte 2:** adaptação da Vitrine Comunitária para MariaDB, preservando as rotas
  `/api/servicos` e os campos JSON. A apresentação é simplificada para destacar
  a persistência, mantendo formulário, modal, filtro e arquitetura modular.
- **Complemento:** relacionamento entre categorias e serviços, com chave estrangeira
  e JOIN, fica como desafio; não é requisito para executar as duas partes.

## Decisões técnicas

- Flask continua sendo a API. Apache atende o phpMyAdmin; XAMPP inicia MariaDB.
- PyMySQL é o conector em Python, sem compilação de extensão nativa no laboratório.
- Configuração em `.env` somente no backend; distribuir apenas `.env.example`
  com senha de exemplo claramente identificada como didática e local.
- Administrador cria esquema/contas; aplicação tem somente permissões de CRUD.
- SQL parametrizado com `%s`, `DictCursor`, transações e `commit()` explícito.
- Modo SQL estrito evita truncamento silencioso na importação.
- Preço no MariaDB usa `DECIMAL(10,2)`; a API devolve número JSON para preservar
  o contrato de apresentação existente.
- Sem contingência automática com LocalStorage nesta versão. Falha de conexão,
  validação e ID inexistente devem aparecer como erro, nunca como gravação local
  apresentada como confirmação do banco. Sincronização offline é outro problema.
- SQLite e materiais do Roteiro 05 permanecem preservados para comparação.

## Migração e evidências

`parte-2/backend/migrar_sqlite.py` lê uma cópia SQLite somente para leitura,
recusa destino ocupado, preserva IDs e confirma o lote inteiro ou o reverte.
Os registros da origem devem caber no esquema de destino; não truncar nem
arredondar silenciosamente. Não importa dados do LocalStorage. Executar com APIs
paradas, comparar quantidade de registros e amostras de campos.

Cada parte exige evidências de C/R/U/D, SELECT no phpMyAdmin, persistência após
reiniciar Flask e uma falha controlada de banco. Alternar operação e explicação
entre integrantes da dupla.

## Materiais e manutenção

- `roteiro-6/main.tex` e `content.tex`: Parte 1.
- `roteiro-6/tarefa-guiada.tex` e `tarefa-guiada-content.tex`: Parte 2.
- PDFs incluem diretamente os arquivos executáveis com `tcbinputlisting`.
- Recompilar ambos com Tectonic após mudanças nos fontes incluídos.
- `python3 roteiro-6/gerar-pacotes.py` recria os dois ZIPs, sem `.env`, banco ou venv.
- Dashboard integra card, seletor de destaque, menu, visão geral e central de links.
- GitHub Pages distribui materiais; a execução de Flask/MariaDB ocorre localmente.

Referências oficiais: [XAMPP](https://www.apachefriends.org/faq_windows),
[PyMySQL](https://pymysql.readthedocs.io/en/latest/user/examples.html).

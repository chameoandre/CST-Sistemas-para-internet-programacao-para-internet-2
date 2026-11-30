# Roteiro 06 — CRUD com MariaDB e adaptação da Vitrine

Dois roteiros completos com os mesmos arquivos de código exibidos nos PDFs.

- **Parte 1:** [PDF](main.pdf), [fonte](content.tex), [aplicação](parte-1/).
  Cadastro de categorias com `id` e `nome`; CRUD completo sem LocalStorage.
- **Parte 2:** [PDF](tarefa-guiada.pdf), [fonte](tarefa-guiada-content.tex),
  [aplicação](parte-2/). Vitrine com Flask/MariaDB e migração opcional de SQLite.

## Preparação do laboratório

Python >= 3.9, MariaDB >= 10.3 (XAMPP) e acesso administrativo ao phpMyAdmin.
Cada estudante/dupla usa seu banco local. O exemplo assume porta 3306.
A conta de aplicação tem somente SELECT/INSERT/UPDATE/DELETE.

1. Inicie MySQL/MariaDB no XAMPP e Apache para abrir `http://localhost/phpmyadmin/`.
2. Como administrador, execute `sql/00-preparar-banco.sql` e `sql/01-categorias.sql`.
   Para a Parte 2, execute também `sql/02-servicos.sql`.
3. A senha nos exemplos é **didática, de uso local**. Combine a senha com o professor,
   ajuste o SQL antes de criar as contas e o `.env` de cada parte. Não use root na API.
   `CREATE USER IF NOT EXISTS` não muda senha de conta existente.
4. Siga a sequência numerada do PDF: prepare primeiro somente as pastas.
   A árvore apresenta a estrutura final, com o passo de obtenção de cada arquivo.
   Em cada passo, use o link GitHub, baixe o arquivo e salve no destino indicado.
   O `.env` é criado por cópia do `.env.example` e preenchido localmente.

Os comandos abaixo são um resumo de execução. Antes da instalação, salve
`backend/requirements.txt` pelo link do PDF; antes da cópia da configuração,
salve `backend/.env.example`. Para iniciar a API, conclua também os passos de
obtenção de `backend/db.py` e `backend/app.py`. Use o Python instalado no computador.

### Windows (PowerShell, a partir da raiz da UC)

```powershell
cd roteiro-6/parte-1/backend
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Edite `.env` com a configuração do banco e inicie:

```powershell
python app.py
```

Se `python` não existir no Windows, substitua-o por `py -3` em todos os comandos Python.
Em outro terminal, na raiz da UC:

```powershell
cd roteiro-6/parte-1/frontend
python -m http.server 5500 --bind 127.0.0.1
```

### Linux/macOS (alternativa)

```sh
cd roteiro-6/parte-1/backend
python3 -m pip install -r requirements.txt
cp .env.example .env
```

Edite `.env`; inicie `python3 app.py`. Em outro terminal, na raiz da UC:

```sh
cd roteiro-6/parte-1/frontend
python3 -m http.server 5500 --bind 127.0.0.1
```

Abra `http://127.0.0.1:5500`. O CORS autoriza frontend local na porta 5500.
Para a Parte 2, pare os servidores da Parte 1 e repita com a pasta `parte-2`.
Ao trocar de parte na mesma URL, use Ctrl+Shift+R para recarregar sem cache.
O status `http://127.0.0.1:5000/api/status` executa SELECT real no banco.

## Comprovar o aprendizado

Cadastre, consulte, edite, exclua e confira o SQL no phpMyAdmin. Reinicie a API
para confirmar persistência. Pare o MariaDB para comprovar erro sem falso sucesso.
Na Parte 2, confirme o contrato `/api/servicos` e o preço no banco.
Os PDFs detalham os checkpoints, a entrega e a migração opcional.

## Migração opcional

Com APIs paradas, faça uma cópia do SQLite do Roteiro 05 como `vitrine-origem.db`
no backend da Parte 2. Prepare uma tabela `servicos` vazia no MariaDB.
No Windows, execute `python migrar_sqlite.py vitrine-origem.db`.
No Linux/macOS, execute `python3 migrar_sqlite.py vitrine-origem.db`.
O script lê a origem sem modificá-la, preserva IDs, confirma o lote inteiro ou o
reverte e recusa destino ocupado. Não importa dados do LocalStorage.

## Publicação e manutenção

GitHub Pages distribui os PDFs e arquivos; não executa Flask ou MariaDB.
Abra os arquivos da [Parte 1](parte-1/) ou da [Parte 2](parte-2/) no GitHub.
Em cada arquivo, use **Download raw file**, ou **Raw → Salvar como**, mantendo
nome, extensão e árvore de pastas indicada no PDF. Os scripts estão em [sql](sql/).
Os PDFs incluem links para as pastas e para cada arquivo antes dos blocos de código.
O [guia de acesso](index.html) reúne os links e as instruções de laboratório.
O Roteiro 05 foi preservado para comparação. A nova Vitrine mantém o contrato REST,
com apresentação simplificada e erros explícitos em lugar de fallback automático.
Categorias e serviços ainda não têm relacionamento: isso é desafio complementar.

O arquivo `.env` é ignorado pelo Git. `.env.example`
contém somente configuração didática. Nunca publique credenciais reais.

Compile, dentro de `roteiro-6/`, com `tectonic main.tex` e
`tectonic tarefa-guiada.tex`. Os PDFs usam `\tcbinputlisting` para incluir os
arquivos executáveis diretamente. Ao mudar código distribuído, recompile ambos.

Referências: [XAMPP](https://www.apachefriends.org/faq_windows),
[PyMySQL](https://pymysql.readthedocs.io/en/latest/user/examples.html).

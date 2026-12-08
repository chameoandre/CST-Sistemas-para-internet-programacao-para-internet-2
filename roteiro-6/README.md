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

1. Inicie MySQL/MariaDB e Apache no XAMPP e abra `http://localhost/phpmyadmin/`:
   - **Linux (laboratório):** `sudo /opt/lampp/lampp start`
   - **macOS:** abra o app **XAMPP** → aba **Manage Servers** → **Start** em MySQL e Apache
   - **Windows (alternativa em casa):** **XAMPP Control Panel** → **Start** em MySQL e Apache
2. Como administrador no phpMyAdmin, execute `sql/00-preparar-banco.sql` (no nível do servidor)
   e `sql/01-categorias.sql` (no banco `progweb2_mariadb`).
   Para a Parte 2, execute também `sql/02-servicos.sql`.
3. A senha nos exemplos é **didática, de uso local**. Combine a senha com o professor,
   ajuste o SQL antes de criar as contas e o `.env` de cada parte. Não use root na API.
   `CREATE USER IF NOT EXISTS` não muda senha de conta existente.
4. Siga a sequência numerada do PDF: prepare primeiro as pastas do projeto e baixe os arquivos
   em cada passo pelo GitHub, mantendo a estrutura indicada. O `.env` é criado por cópia do
   `.env.example` e preenchido localmente. Os comandos prontos para copiar da Parte 1 estão em
   [comandos-parte-1.md](comandos-parte-1.md).

Os comandos abaixo resumem a execução da **Parte 1**. Antes de conferir/instalar as bibliotecas,
salve `backend/requirements.txt`, `backend/.env.example`, `backend/db.py` e `backend/app.py`
conforme os passos do PDF. Use o Python já instalado no computador.

### Linux (laboratório) e macOS (a partir da raiz da UC)

Entre no backend e **teste primeiro se as bibliotecas já estão instaladas**:

```sh
cd roteiro-6/parte-1/backend
python3 -c "import flask, flask_cors, pymysql, dotenv; print('Bibliotecas OK')"
```

Execute a instalação **somente se o teste acima falhar** (`ModuleNotFoundError`):

```sh
python3 -m pip install -r requirements.txt
```

Crie o `.env` a partir do modelo e ajuste as credenciais, se necessário:

```sh
cp .env.example .env
```

A partir daqui, mantenha **dois terminais abertos ao mesmo tempo** (um para a API e outro para o frontend):

**Terminal 1 — API (na pasta `roteiro-6/parte-1/backend`, não feche):**

```sh
python3 app.py
```

**Terminal 2 — Frontend (abra um segundo terminal na raiz da UC):**

```sh
cd roteiro-6/parte-1/frontend
ls
python3 -m http.server 5500 --bind 127.0.0.1
```

O `ls` deve listar `index.html` (confirmação de que o servidor está na pasta certa).

### Windows (alternativa — PowerShell, a partir da raiz da UC)

No Windows, inicie MySQL e Apache pelo **XAMPP Control Panel** e use `python` no lugar de `python3`
(se `python` não existir, substitua por `py -3` em todos os comandos Python):

```powershell
cd roteiro-6/parte-1/backend
python -c "import flask, flask_cors, pymysql, dotenv; print('Bibliotecas OK')"
```

Somente se o teste acima falhar:

```powershell
python -m pip install -r requirements.txt
```

Crie o `.env`, ajuste as credenciais se necessário e inicie a API no **Terminal 1** (não feche):

```powershell
Copy-Item .env.example .env
python app.py
```

Em um **segundo terminal (Terminal 2)**, a partir da raiz da UC, sirva o frontend:

```powershell
cd roteiro-6/parte-1/frontend
python -m http.server 5500 --bind 127.0.0.1
```

Abra `http://127.0.0.1:5500`. O CORS autoriza frontend local na porta 5500.
Para a Parte 2, pare os servidores da Parte 1 e repita com a pasta `parte-2`.
Ao trocar de parte na mesma URL, use Ctrl+Shift+R (Cmd+Shift+R no macOS) para recarregar sem cache.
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

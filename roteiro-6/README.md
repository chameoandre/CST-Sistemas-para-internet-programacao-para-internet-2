# Roteiro 06 — CRUD com MariaDB e adaptação da Vitrine

Dois roteiros completos com os mesmos arquivos de código exibidos nos PDFs.

- **Parte 1:** [PDF](main.pdf), [fonte](content.tex), [comandos](comandos-parte-1.md), [aplicação](parte-1/).
  Cadastro de categorias com `id` e `nome`; CRUD completo sem LocalStorage.
- **Parte 2:** [PDF](tarefa-guiada.pdf), [fonte](tarefa-guiada-content.tex), [comandos](comandos-parte-2.md),
  [aplicação](parte-2/). Vitrine com Flask/MariaDB e migração opcional de SQLite.

## Preparação do laboratório

Requisitos: Python >= 3.9, MariaDB >= 10.3 (XAMPP) e acesso administrativo ao phpMyAdmin
(porta 3306). A conta da aplicação (`progweb2`) tem somente SELECT/INSERT/UPDATE/DELETE;
não use `root` na API. Os comandos prontos para copiar estão em
[comandos-parte-1.md](comandos-parte-1.md) e [comandos-parte-2.md](comandos-parte-2.md).

1. **XAMPP e phpMyAdmin:** inicie MySQL/MariaDB e Apache e abra `http://localhost/phpmyadmin/`:
   - **Linux (laboratório):** `sudo /opt/lampp/lampp start`
   - **macOS:** app **XAMPP** → aba **Manage Servers** → **Start** em MySQL e Apache
   - **Windows (estudo em casa):** **XAMPP Control Panel** → **Start** em MySQL e Apache
2. **Banco de dados:** no phpMyAdmin, execute `sql/00-preparar-banco.sql` no nível do servidor
   e `sql/01-categorias.sql` dentro de `progweb2_mariadb`. Na Parte 2, execute também
   `sql/02-servicos.sql`. A senha dos exemplos é didática e de uso local; combine ajustes com o professor.
3. **Bibliotecas e `.env` (Linux e macOS):** na pasta `backend` da parte em andamento, teste
   primeiro se as bibliotecas já estão instaladas e só rode o `pip install` se o teste falhar.
   Crie o `.env` **copiando** o modelo (não renomeie `.env.example`):

```sh
cd roteiro-6/parte-1/backend
python3 -c "import flask, flask_cors, pymysql, dotenv; print('Bibliotecas OK')"
# Somente se o teste acima falhar:
python3 -m pip install -r requirements.txt
cp .env.example .env
```

4. **Dois terminais abertos ao mesmo tempo:** um executa a API em `backend` (porta 5000) e o
   outro serve o frontend em `frontend` (porta 5500):

```sh
# Terminal 1 — API (em roteiro-6/parte-1/backend, não feche)
python3 app.py

# Terminal 2 — Frontend (abra um segundo terminal na raiz da UC)
cd roteiro-6/parte-1/frontend
ls
python3 -m http.server 5500 --bind 127.0.0.1
```

Abra `http://127.0.0.1:5500` (o CORS autoriza a porta 5500; `http://127.0.0.1:5000/api/status`
testa a conexão com um `SELECT 1` real).

5. **Ao passar para a Parte 2:** encerre antes os dois servidores da Parte 1 (Ctrl+C) e repita
   o fluxo usando `roteiro-6/parte-2`. Como as duas partes usam o mesmo endereço
   (`http://127.0.0.1:5500`) e arquivos com os mesmos nomes (`js/main.js`), abra as ferramentas
   de desenvolvedor do navegador → aba **Rede** e marque **Desativar cache** antes de abrir a tela.

**Alternativa no Windows (PowerShell, estudo em casa):** troque `python3` por `python`
(ou `py -3`, se `python` não existir) e `cp .env.example .env` por `Copy-Item .env.example .env`.
Os demais equivalentes estão no final de cada arquivo `comandos-parte-*.md`.

## Comprovar o aprendizado

- **Parte 1:** cadastre, consulte, edite e exclua categorias, conferindo no phpMyAdmin com
  `SELECT id, nome FROM categorias ORDER BY id;`. Teste duplicidade (HTTP 409), reinicie a API
  para confirmar persistência e pare o MariaDB para comprovar erro sem falso sucesso.
- **Parte 2:** teste o CRUD da Vitrine conferindo com
  `SELECT id, nome, precoBase FROM servicos ORDER BY id DESC;`, valide o contrato `/api/servicos`,
  o filtro de categoria, a persistência após reiniciar a API e a falha controlada com o MariaDB
  parado (o erro aparece dentro do modal, sem gravar no LocalStorage).

## Migração opcional

Para trazer os dados do Roteiro 05 para a tabela `servicos` da Parte 2:

1. O `vitrine.db` do Roteiro 05 não vai para o GitHub — ele é gerado na primeira vez que a API
   do Roteiro 05 roda (`roteiro-5/exercicio-roteiro5/backend/`). Rode aquela API uma vez se o
   arquivo ainda não existir e pare-a.
2. Copie o arquivo como `vitrine-origem.db` em `roteiro-6/parte-2/backend/`.
3. Esvazie a tabela de destino no phpMyAdmin com `DELETE FROM servicos;` (o script recusa
   destino ocupado e apaga apenas os registros de teste).
4. Com a API da Parte 2 parada, execute em `roteiro-6/parte-2/backend`:

```sh
python3 migrar_sqlite.py vitrine-origem.db
```

No Windows, use `python migrar_sqlite.py vitrine-origem.db`. O script preserva IDs em transação
única (tudo ou nada), não altera o arquivo de origem e não importa dados do LocalStorage.

## Publicação e manutenção

GitHub Pages distribui os PDFs e arquivos; não executa Flask ou MariaDB.
Abra os arquivos da [Parte 1](parte-1/) ou da [Parte 2](parte-2/) no GitHub e use
**Download raw file** (ou **Raw → Salvar como**), mantendo nome, extensão e árvore de pastas
indicada no PDF. Os scripts ficam em [sql](sql/) e os comandos de terminal em
[comandos-parte-1.md](comandos-parte-1.md) e [comandos-parte-2.md](comandos-parte-2.md).
O [guia de acesso](index.html) reúne os links e as instruções de laboratório.
O Roteiro 05 foi preservado para comparação. A nova Vitrine mantém o contrato REST,
com apresentação simplificada e erros explícitos em lugar de fallback automático.
Categorias e serviços ainda não têm relacionamento: isso é desafio complementar.

O arquivo `.env` é ignorado pelo Git. `.env.example`
contém somente configuração didática. Nunca publique credenciais reais.

Compile, dentro de `roteiro-6/`, com `tectonic main.tex` e
`tectonic tarefa-guiada.tex`. Os PDFs usam `\tcbinputlisting` para incluir os
arquivos executáveis diretamente. Ao mudar código distribuído, recompile ambos.

## Referências

- [XAMPP (Linux FAQ)](https://www.apachefriends.org/faq_linux.html)
- [PyMySQL](https://pymysql.readthedocs.io/en/latest/user/examples.html)

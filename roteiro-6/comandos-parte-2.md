# Roteiro 06 · Parte 2 — comandos para copiar

Use o botão **Copiar** (canto direito de cada bloco) e cole no terminal do VS Code.
Cada bloco tem **um** comando: copie, cole, pressione Enter e confira o resultado antes do próximo.

Comandos para Linux (laboratório) e macOS. No Windows, veja o final da página.

---

## Passo 3 — Encerrar a Parte 1 e criar as pastas

Pare a API e o servidor do frontend da Parte 1 com **Ctrl+C** nos dois terminais.
Depois, na pasta de trabalho da UC:

```sh
mkdir -p roteiro-6/parte-2/backend
```

```sh
mkdir -p roteiro-6/parte-2/frontend/js/{services,views,utils}
```

## Passo 5 — Conferir as bibliotecas e criar o `.env`

```sh
cd roteiro-6/parte-2/backend
```

Teste das bibliotecas (deve mostrar `Bibliotecas OK`):

```sh
python3 -c "import flask, flask_cors, pymysql, dotenv; print('Bibliotecas OK')"
```

Somente se o teste falhar:

```sh
python3 -m pip install -r requirements.txt
```

Criar o `.env` a partir do modelo (copiar, não renomear):

```sh
cp .env.example .env
```

## Passo 6 — Iniciar a API (terminal 1)

Na pasta `parte-2/backend`:

```sh
python3 app.py
```

### Deu erro? Diagnóstico

Pare a API com Ctrl+C e, no mesmo terminal (pasta `backend`), rode um teste de cada vez.

**Teste 1 — o banco** (deve mostrar `Conexão OK`):

```sh
python3 -c "from db import obter_conexao; obter_conexao(); print('Conexão OK')"
```

**Teste 2 — a porta 5000** (com a API parada, não deve mostrar nada):

```sh
lsof -nP -iTCP:5000 -sTCP:LISTEN
```

Se mostrar um `python` antigo (por exemplo, a API da Parte 1), encerre pelo número da coluna PID
(troque `12345` pelo número mostrado):

```sh
kill 12345
```

Se mostrar `ControlCe` (macOS), desative o Receptor AirPlay em
Ajustes do Sistema → Geral → AirDrop e Handoff.

## Passo 8 — Servir o frontend (terminal 2)

Abra um **segundo terminal** (botão **+** no painel do terminal). Na pasta de trabalho da UC:

```sh
cd roteiro-6/parte-2/frontend
```

Confira se `index.html` e `styles.css` aparecem:

```sh
ls
```

```sh
python3 -m http.server 5500 --bind 127.0.0.1
```

**Antes de abrir <http://127.0.0.1:5500>:** abra as ferramentas de desenvolvedor do navegador,
aba **Rede**, e marque **Desativar cache**. Sem isso, o navegador pode usar os arquivos da Parte 1.
A mensagem certa ao abrir é **"Conectado à API e ao MariaDB."**

## Passo 9 — Conferir no phpMyAdmin

```sql
SELECT id, nome, precoBase FROM servicos ORDER BY id DESC;
```

## Apêndice C — Migração opcional

Esvaziar a tabela de destino (apaga os serviços de teste), no phpMyAdmin:

```sql
DELETE FROM servicos;
```

Na pasta `parte-2/backend`, com a API parada:

```sh
python3 migrar_sqlite.py vitrine-origem.db
```

---

## Windows (estudo em casa, PowerShell)

Troque `python3` por `python` (se não existir, `py -3`) em todos os comandos acima. Os demais:

Pastas (passo 3), um comando por vez:

```powershell
mkdir roteiro-6/parte-2/backend
```

```powershell
mkdir roteiro-6/parte-2/frontend/js/services
```

```powershell
mkdir roteiro-6/parte-2/frontend/js/views
```

```powershell
mkdir roteiro-6/parte-2/frontend/js/utils
```

Criar o `.env` (passo 5):

```powershell
Copy-Item .env.example .env
```

Quem usa a porta 5000 (diagnóstico):

```powershell
netstat -ano | findstr :5000
```

Encerrar um processo pelo PID (troque `12345`):

```powershell
Stop-Process -Id 12345
```

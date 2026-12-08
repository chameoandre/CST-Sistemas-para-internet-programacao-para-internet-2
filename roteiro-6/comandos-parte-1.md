# Roteiro 06 · Parte 1 — comandos para copiar

Use o botão **Copiar** (canto direito de cada bloco) e cole no terminal do VS Code.
Cada bloco tem **um** comando: copie, cole, pressione Enter e confira o resultado antes do próximo.

Comandos para Linux (laboratório) e macOS. No Windows, veja o final da página.

---

## Passo 4 — Criar as pastas do projeto

Na pasta de trabalho da UC:

```sh
mkdir -p roteiro-6/parte-1/backend
```

```sh
mkdir -p roteiro-6/parte-1/frontend/js/{services,views,utils}
```

## Passo 6 — Conferir as bibliotecas e criar o `.env`

```sh
cd roteiro-6/parte-1/backend
```

Teste das bibliotecas (deve mostrar `Bibliotecas OK`):

```sh
python3 -c "import flask, flask_cors, pymysql, dotenv; print('Bibliotecas OK')"
```

Somente se o teste falhar:

```sh
python3 -m pip install -r requirements.txt
```

Criar o `.env` a partir do modelo:

```sh
cp .env.example .env
```

## Passo 7 — Iniciar a API (terminal 1)

Na pasta `backend`:

```sh
python3 app.py
```

### Deu erro? Diagnóstico

Pare a API com Ctrl+C e, no mesmo terminal (pasta `backend`), rode um teste de cada vez.

**Teste 1 — o banco** (deve mostrar `Conexão OK`; se não, a mensagem mostra a causa):

```sh
python3 -c "from db import obter_conexao; obter_conexao(); print('Conexão OK')"
```

**Teste 2 — a porta 5000** (com a API parada, não deve mostrar nada):

```sh
lsof -nP -iTCP:5000 -sTCP:LISTEN
```

Se o teste 2 mostrar um `python` antigo, encerre pelo número da coluna PID
(troque `12345` pelo número mostrado):

```sh
kill 12345
```

Se mostrar `ControlCe` (macOS), desative o Receptor AirPlay em
Ajustes do Sistema → Geral → AirDrop e Handoff.

## Passo 9 — Servir o frontend (terminal 2)

Abra um **segundo terminal** (botão **+** no painel do terminal). Na pasta de trabalho da UC:

```sh
cd roteiro-6/parte-1/frontend
```

Confira se `index.html` aparece:

```sh
ls
```

```sh
python3 -m http.server 5500 --bind 127.0.0.1
```

Depois abra <http://127.0.0.1:5500>.

---

## Windows (estudo em casa, PowerShell)

Troque `python3` por `python` (se não existir, `py -3`) em todos os comandos acima. Os demais:

Pastas (passo 4), um comando por vez:

```powershell
mkdir roteiro-6/parte-1/backend
```

```powershell
mkdir roteiro-6/parte-1/frontend/js/services
```

```powershell
mkdir roteiro-6/parte-1/frontend/js/views
```

```powershell
mkdir roteiro-6/parte-1/frontend/js/utils
```

Criar o `.env` (passo 6):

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

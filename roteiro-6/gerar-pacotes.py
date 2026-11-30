"""Gera ZIPs didáticos somente com fontes; nunca inclui .env, bancos ou ambientes."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

raiz = Path(__file__).resolve().parent
for parte, esquema in [('parte-1', '01-categorias.sql'), ('parte-2', '02-servicos.sql')]:
    arquivos = [raiz / 'README.md', raiz / 'sql/00-preparar-banco.sql', raiz / 'sql' / esquema]
    arquivos += sorted(
        arquivo for arquivo in (raiz / parte).rglob('*')
        if arquivo.is_file() and (
            arquivo.suffix in {'.py', '.js', '.html', '.css', '.txt'}
            or arquivo.name == '.env.example'
        ) and not any(p in {'.venv', 'venv', '__pycache__'} for p in arquivo.parts)
    )
    with ZipFile(raiz / f'{parte}.zip', 'w', compression=ZIP_DEFLATED) as pacote:
        for arquivo in arquivos:
            caminho = 'roteiro-6/' + arquivo.relative_to(raiz).as_posix()
            info = ZipInfo(caminho, date_time=(2026, 11, 30, 0, 0, 0))
            info.compress_type = ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            pacote.writestr(info, arquivo.read_bytes())
    print(f'{parte}.zip: {len(arquivos)} arquivos de aula')

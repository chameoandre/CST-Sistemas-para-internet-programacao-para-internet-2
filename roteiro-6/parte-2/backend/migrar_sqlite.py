"""Importa uma cópia do SQLite do Roteiro 5 para uma tabela MariaDB vazia."""
import argparse
import sqlite3
from decimal import Decimal, InvalidOperation
from pathlib import Path

from db import obter_conexao


def migrar(origem):
    caminho = Path(origem).resolve()
    if not caminho.is_file():
        raise ValueError('Arquivo SQLite não encontrado. Nenhum banco foi criado.')
    # A origem é aberta somente para leitura; nenhum registro antigo é alterado.
    with sqlite3.connect(caminho.as_uri() + '?mode=ro', uri=True) as sqlite:
        sqlite.row_factory = sqlite3.Row
        registros = sqlite.execute('SELECT * FROM servicos ORDER BY id').fetchall()
    campos = ['id', 'nome', 'categoria', 'bairro', 'precoBase',
              'telefone', 'descricao', 'dataCadastro']
    with obter_conexao() as conn:
        try:
            with conn.cursor() as cursor:
                cursor.execute('SELECT COUNT(*) AS total FROM servicos')
                if cursor.fetchone()['total']:
                    raise ValueError('Destino deve estar vazio. Nenhum dado foi sobrescrito.')
                for registro in registros:
                    valores = [registro[campo] for campo in campos]
                    try:
                        preco = Decimal(str(valores[4]))
                        if not preco.is_finite() or preco < 0 or preco > Decimal('99999999.99'):
                            raise ValueError('Preço incompatível com o destino.')
                        if preco != preco.quantize(Decimal('0.01')):
                            raise ValueError('Revise as casas decimais na cópia da origem.')
                    except InvalidOperation:
                        raise ValueError('Preço inválido na origem.') from None
                    valores[4] = preco
                    valores[6] = valores[6] or ''
                    valores[7] = valores[7] or ''
                    cursor.execute(
                        'INSERT INTO servicos '
                        '(id, nome, categoria, bairro, precoBase, telefone, descricao, dataCadastro) '
                        'VALUES (%s, %s, %s, %s, %s, %s, %s, %s)', valores
                    )
            conn.commit()
        except Exception:
            conn.rollback()
            raise
    return len(registros)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('origem', help='Caminho de uma cópia do vitrine.db')
    args = parser.parse_args()
    print(f'{migrar(args.origem)} serviços importados. Origem preservada.')

"""API didática local: Flask + MariaDB, sem gravação silenciosa no navegador."""
from datetime import datetime
from decimal import Decimal, InvalidOperation

from flask import Flask, jsonify, request
from flask_cors import CORS
import pymysql

from db import obter_conexao

app = Flask(__name__)
CORS(app, resources={r'/api/*': {'origins': [
    'http://127.0.0.1:5500', 'http://localhost:5500',
]}})


@app.errorhandler(pymysql.IntegrityError)
def tratar_integridade(erro):
    return jsonify(erro='Registro duplicado ou vínculo inválido.'), 409


@app.errorhandler(pymysql.MySQLError)
def tratar_banco(erro):
    app.logger.error('Falha no MariaDB: %s', erro)
    return jsonify(erro='Banco indisponível. Confira o XAMPP e o arquivo .env.'), 503


@app.errorhandler(400)
def tratar_json(erro):
    return jsonify(erro='Envie um objeto JSON válido.'), 400


@app.errorhandler(415)
def tratar_tipo(erro):
    return jsonify(erro='Use Content-Type: application/json.'), 415


@app.route('/api/status')
def verificar_status():
    with obter_conexao() as conn:
        with conn.cursor() as cursor:
            cursor.execute('SELECT 1 AS conectado')
            cursor.fetchone()
    return jsonify(status='online', banco='MariaDB')




def ler_servico():
    dados = request.get_json()
    if not isinstance(dados, dict):
        raise ValueError('Envie um objeto JSON com os campos do serviço.')
    limites = {'nome': 120, 'categoria': 80, 'bairro': 100, 'telefone': 30}
    servico = {}
    for campo, limite in limites.items():
        valor = dados.get(campo)
        if not isinstance(valor, str) or not 1 <= len(valor.strip()) <= limite:
            raise ValueError(f'{campo}: informe de 1 a {limite} caracteres.')
        servico[campo] = valor.strip()
    descricao = dados.get('descricao', '')
    if not isinstance(descricao, str) or len(descricao) > 2000:
        raise ValueError('Descrição: informe até 2000 caracteres.')
    servico['descricao'] = descricao.strip()
    try:
        preco = Decimal(str(dados.get('precoBase', '')))
        if not preco.is_finite() or preco < 0 or preco > Decimal('99999999.99'):
            raise ValueError('Preço fora do intervalo permitido.')
        if preco != preco.quantize(Decimal('0.01')):
            raise ValueError('Preço: use no máximo duas casas decimais.')
    except InvalidOperation:
        raise ValueError('Preço inválido.') from None
    servico['precoBase'] = preco
    return servico


@app.errorhandler(ValueError)
def tratar_validacao(erro):
    return jsonify(erro=str(erro)), 422


def serializar_servico(servico):
    # DECIMAL chega como Decimal; o frontend existente espera número em JSON.
    servico['precoBase'] = float(servico['precoBase'])
    return servico


@app.route('/api/servicos', methods=['GET'])
def listar_servicos():
    with obter_conexao() as conn:
        with conn.cursor() as cursor:
            cursor.execute('SELECT * FROM servicos ORDER BY id DESC')
            servicos = cursor.fetchall()
    return jsonify([serializar_servico(item) for item in servicos])


@app.route('/api/servicos', methods=['POST'])
def cadastrar_servico():
    dados = ler_servico()
    dados['dataCadastro'] = datetime.now().isoformat()
    with obter_conexao() as conn:
        with conn.cursor() as cursor:
            cursor.execute(
                'INSERT INTO servicos '
                '(nome, categoria, bairro, precoBase, telefone, descricao, dataCadastro) '
                'VALUES (%s, %s, %s, %s, %s, %s, %s)',
                tuple(dados[campo] for campo in [
                    'nome', 'categoria', 'bairro', 'precoBase',
                    'telefone', 'descricao', 'dataCadastro'
                ])
            )
            dados['id'] = cursor.lastrowid
        conn.commit()
    return jsonify(serializar_servico(dados)), 201


@app.route('/api/servicos/<int:id>', methods=['PUT'])
def atualizar_servico(id):
    dados = ler_servico()
    with obter_conexao() as conn:
        with conn.cursor() as cursor:
            cursor.execute('SELECT * FROM servicos WHERE id = %s FOR UPDATE', (id,))
            existente = cursor.fetchone()
            if existente is None:
                return jsonify(erro='Serviço não encontrado.'), 404
            cursor.execute(
                'UPDATE servicos SET nome=%s, categoria=%s, bairro=%s, '
                'precoBase=%s, telefone=%s, descricao=%s WHERE id=%s',
                (dados['nome'], dados['categoria'], dados['bairro'],
                 dados['precoBase'], dados['telefone'], dados['descricao'], id)
            )
        conn.commit()
    dados.update(id=id, dataCadastro=existente['dataCadastro'])
    return jsonify(serializar_servico(dados))


@app.route('/api/servicos/<int:id>', methods=['DELETE'])
def excluir_servico(id):
    with obter_conexao() as conn:
        with conn.cursor() as cursor:
            cursor.execute('DELETE FROM servicos WHERE id = %s', (id,))
            if cursor.rowcount == 0:
                return jsonify(erro='Serviço não encontrado.'), 404
        conn.commit()
    return '', 204


if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=True)

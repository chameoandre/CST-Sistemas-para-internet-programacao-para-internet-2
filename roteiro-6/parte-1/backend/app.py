"""API didática local: Flask + MariaDB, sem gravação silenciosa no navegador."""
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



def ler_nome():
    dados = request.get_json()
    if not isinstance(dados, dict):
        return None
    nome = dados.get('nome')
    if not isinstance(nome, str) or not 1 <= len(nome.strip()) <= 80:
        return None
    return nome.strip()


@app.route('/api/categorias', methods=['GET'])
def listar_categorias():
    with obter_conexao() as conn:
        with conn.cursor() as cursor:
            cursor.execute('SELECT id, nome FROM categorias ORDER BY id DESC')
            categorias = cursor.fetchall()
    return jsonify(categorias)


@app.route('/api/categorias', methods=['POST'])
def cadastrar_categoria():
    nome = ler_nome()
    if nome is None:
        return jsonify(erro='Informe um nome com 1 a 80 caracteres.'), 422
    with obter_conexao() as conn:
        with conn.cursor() as cursor:
            cursor.execute('INSERT INTO categorias (nome) VALUES (%s)', (nome,))
            novo_id = cursor.lastrowid
        conn.commit()
    return jsonify(id=novo_id, nome=nome), 201


@app.route('/api/categorias/<int:id>', methods=['PUT'])
def atualizar_categoria(id):
    nome = ler_nome()
    if nome is None:
        return jsonify(erro='Informe um nome com 1 a 80 caracteres.'), 422
    with obter_conexao() as conn:
        with conn.cursor() as cursor:
            cursor.execute('SELECT id FROM categorias WHERE id = %s FOR UPDATE', (id,))
            if cursor.fetchone() is None:
                return jsonify(erro='Categoria não encontrada.'), 404
            cursor.execute('UPDATE categorias SET nome = %s WHERE id = %s', (nome, id))
        conn.commit()
    return jsonify(id=id, nome=nome)


@app.route('/api/categorias/<int:id>', methods=['DELETE'])
def excluir_categoria(id):
    with obter_conexao() as conn:
        with conn.cursor() as cursor:
            cursor.execute('DELETE FROM categorias WHERE id = %s', (id,))
            if cursor.rowcount == 0:
                return jsonify(erro='Categoria não encontrada.'), 404
        conn.commit()
    return '', 204


if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=True)

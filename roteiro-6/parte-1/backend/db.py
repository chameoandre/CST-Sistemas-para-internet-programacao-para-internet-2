"""Conexão TCP com o MariaDB. Credenciais ficam somente no backend."""
import os
from pathlib import Path

import pymysql
from dotenv import load_dotenv

load_dotenv(Path(__file__).with_name('.env'))


def obter_conexao():
    return pymysql.connect(
        host=os.getenv('DB_HOST', '127.0.0.1'),
        port=int(os.getenv('DB_PORT', '3306')),
        user=os.getenv('DB_USER', 'progweb2'),
        password=os.environ['DB_PASSWORD'],
        database=os.getenv('DB_NAME', 'progweb2_mariadb'),
        charset='utf8mb4',
        cursorclass=pymysql.cursors.DictCursor,
        connect_timeout=5,
        read_timeout=5,
        write_timeout=5,
        # Impede truncamento silencioso de valores incompatíveis com a tabela.
        init_command="SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION'",
        autocommit=False,
    )

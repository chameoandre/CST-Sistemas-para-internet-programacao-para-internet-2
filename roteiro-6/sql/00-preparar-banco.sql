-- Execute como administrador no phpMyAdmin, antes de abrir a aplicação.
-- Senha didática para banco LOCAL. Ajuste aqui e no .env antes de usar.
CREATE DATABASE IF NOT EXISTS progweb2_mariadb
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'progweb2'@'127.0.0.1'
  IDENTIFIED BY 'ProgWeb2_local_2026!';
CREATE USER IF NOT EXISTS 'progweb2'@'localhost'
  IDENTIFIED BY 'ProgWeb2_local_2026!';
GRANT SELECT, INSERT, UPDATE, DELETE ON progweb2_mariadb.*
  TO 'progweb2'@'127.0.0.1';
GRANT SELECT, INSERT, UPDATE, DELETE ON progweb2_mariadb.*
  TO 'progweb2'@'localhost';
-- IF NOT EXISTS não troca a senha de um usuário já criado.
-- Se esse nome já existir, peça ao professor para ajustar a conta.

import { existsSync } from 'node:fs';
import mysql from 'mysql2/promise';

// Carrega as variáveis do arquivo .env (recurso nativo do Node 24)
if (existsSync('.env')) process.loadEnvFile();

// Abre a conexão com o MySQL usando as variáveis de ambiente
export const db = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

# FIPE Sync

Sincronizador incremental da Tabela FIPE (Carros e Caminhões) para MySQL escrito em TypeScript com suporte nativo do Node.js 24.

## Funcionalidades

- Consulta o mês de referência atual na API oficial da FIPE.
- Importa incrementalmente novas marcas, modelos, códigos FIPE e anos-modelo para as categorias **Carros (`1`)** e **Caminhões (`3`)**.
- Reaproveita anos-modelo do mês anterior diretamente no MySQL e verifica apenas anos recentes para capturar novos lançamentos.
- Respeita intervalo configurável entre requisições (`FIPE_DELAY_MS`) e controla importações concluídas por referência e categoria.

## Requisitos

- **Node.js 24+** (usa execução nativa de TypeScript e `process.loadEnvFile()`).
- **MySQL** com as tabelas `fipe_reference`, `fipe_import`, `fipe_automaker`, `fipe_model` e `fipe_model_year`.

## Configuração

1. Instale as dependências:

```bash
npm install
```

2. Crie o arquivo `.env` a partir do exemplo e preencha suas credenciais:

```bash
cp .env.example .env
```

Variáveis suportadas:

| Variável | Descrição | Padrão |
| --- | --- | --- |
| `DB_HOST` | Host do servidor MySQL | — |
| `DB_PORT` | Porta do MySQL | — |
| `DB_USER` | Usuário do banco de dados | — |
| `DB_PASSWORD` | Senha do banco de dados | — |
| `DB_NAME` | Nome do banco de dados | — |
| `FIPE_DELAY_MS` | Atraso em milissegundos entre chamadas à API FIPE | `3000` |

## Execução

Execução completa:

```bash
node src/index.ts
```

Modo demonstração (processa apenas a primeira marca de cada categoria e não marca a importação como concluída):

```bash
node src/index.ts --demo
```

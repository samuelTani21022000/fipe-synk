import type { RowDataPacket } from 'mysql2';
import { db } from './db.ts';
import {
  buscarAnosModelo,
  buscarCodigoFipe,
  buscarMarcas,
  buscarModelos,
  buscarModelosDoAno,
  buscarReferenciaAtual,
} from './fipe.ts';

const CATEGORIAS = [1, 3]; // 1 = Carros, 3 = Caminhões
const MODO_DEMO = process.argv.includes('--demo');
const ANO_ATUAL = new Date().getFullYear();

// Compara o mês atual da FIPE com o banco e importa apenas as novidades
async function sincronizar() {
  // Etapa 1: busca o mês atual na FIPE e garante o registro na tabela de referências
  const ref = await buscarReferenciaAtual();
  await db.query('INSERT IGNORE INTO fipe_reference (id, reference_month) VALUES (?, ?)', [ref.id, ref.data]);
  console.log(`FIPE atual: ${ref.mesTexto} (ID ${ref.id})${MODO_DEMO ? ' [DEMO]' : ''}`);

  for (const catId of CATEGORIAS) {
    // Pula a categoria se esse mês já foi importado e concluído
    const [jaFeito] = await db.query<RowDataPacket[]>(
      'SELECT 1 FROM fipe_import WHERE reference_id = ? AND category_id = ? AND completed_at IS NOT NULL',
      [ref.id, catId]
    );
    if (jaFeito.length > 0) {
      console.log(`Categoria ${catId}: mês ${ref.id} já está concluído. Pulando.`);
      continue;
    }

    // Busca a última referência concluída e abre o controle da importação atual
    const [ultima] = await db.query<RowDataPacket[]>(
      'SELECT MAX(reference_id) AS refAnterior FROM fipe_import WHERE category_id = ? AND completed_at IS NOT NULL',
      [catId]
    );
    const refAnterior: number | null = ultima[0]?.refAnterior ?? null;
    await db.query('INSERT IGNORE INTO fipe_import (reference_id, category_id) VALUES (?, ?)', [ref.id, catId]);

    // Carrega os IDs de marcas e modelos já salvos para comparar em memória
    const [marcasDb] = await db.query<RowDataPacket[]>('SELECT id FROM fipe_automaker WHERE category_id = ?', [catId]);
    const [modelosDb] = await db.query<RowDataPacket[]>('SELECT id FROM fipe_model WHERE category_id = ?', [catId]);
    const marcasConhecidas = new Set(marcasDb.map((r) => Number(r.id)));
    const modelosConhecidos = new Set(modelosDb.map((r) => Number(r.id)));

    let novasMarcas = 0;
    let novosModelos = 0;
    let novosAnos = 0;

    // Etapa 2: busca as marcas da FIPE e grava apenas as novas
    const todasMarcas = await buscarMarcas(ref.id, catId);
    const marcas = MODO_DEMO ? todasMarcas.slice(0, 1) : todasMarcas;

    for (const m of marcas) {
      const marcaId = Number(m.Value);
      console.log(`[Cat ${catId}] Verificando marca: ${m.Label}...`);

      if (!marcasConhecidas.has(marcaId)) {
        await db.query('INSERT INTO fipe_automaker (category_id, id, description) VALUES (?, ?, ?)', [
          catId, marcaId, m.Label.trim().toUpperCase(),
        ]);
        marcasConhecidas.add(marcaId);
        novasMarcas++;
      }

      // Etapa 3: busca os modelos da marca e trata modelos novos vs. já existentes
      const { Modelos, Anos } = await buscarModelos(ref.id, catId, marcaId);

      for (const mod of Modelos) {
        const modeloId = Number(mod.Value);

        if (!modelosConhecidos.has(modeloId)) {
          // Modelo novo: consulta anos e Código FIPE e grava nas tabelas
          const anos = await buscarAnosModelo(ref.id, catId, marcaId, modeloId);
          const [anoBase, combBase] = String(anos[0].Value).split('-').map(Number);
          const codigoFipe = await buscarCodigoFipe(ref.id, catId, marcaId, modeloId, anoBase, combBase);

          await db.query(
            'INSERT INTO fipe_model (category_id, id, automaker_id, fipe_code, description) VALUES (?, ?, ?, ?, ?)',
            [catId, modeloId, marcaId, codigoFipe, mod.Label.trim().toUpperCase()]
          );
          modelosConhecidos.add(modeloId);
          novosModelos++;

          for (const a of anos) {
            const [ano, comb] = String(a.Value).split('-').map(Number);
            if (ano === 32000) continue; // Ignora Zero KM
            await db.query('INSERT IGNORE INTO fipe_model_year VALUES (?, ?, ?, ?, ?)', [ref.id, catId, modeloId, ano, comb]);
            novosAnos++;
          }
          console.log(`  [+] Modelo novo: ${m.Label} - ${mod.Label} (${codigoFipe})`);
        } else if (refAnterior) {
          // Modelo existente: reaproveita no MySQL os anos do mês anterior
          await db.query(
            `INSERT IGNORE INTO fipe_model_year (reference_id, category_id, model_id, year, fuel_code)
             SELECT ?, category_id, model_id, year, fuel_code FROM fipe_model_year
             WHERE reference_id = ? AND category_id = ? AND model_id = ?`,
            [ref.id, refAnterior, catId, modeloId]
          );
        }
      }

      // Etapa 4: consulta apenas os anos recentes da marca para capturar lançamentos
      const anosRecentes = Anos.filter((a) => {
        const ano = Number(String(a.Value).split('-')[0]);
        return ano >= ANO_ATUAL && ano !== 32000;
      });

      for (const a of anosRecentes) {
        const [ano, comb] = String(a.Value).split('-').map(Number);
        const modelosDoAno = await buscarModelosDoAno(ref.id, catId, marcaId, String(a.Value));
        for (const mod of modelosDoAno) {
          const [res]: any = await db.query(
            'INSERT IGNORE INTO fipe_model_year VALUES (?, ?, ?, ?, ?)',
            [ref.id, catId, Number(mod.Value), ano, comb]
          );
          if (res.affectedRows > 0) novosAnos++;
        }
      }
    }

    // Etapa 5: marca a importação como concluída e exibe o resumo
    if (!MODO_DEMO) {
      await db.query('UPDATE fipe_import SET completed_at = NOW() WHERE reference_id = ? AND category_id = ?', [ref.id, catId]);
    }
    console.log(`Categoria ${catId} resumida -> +${novasMarcas} marcas | +${novosModelos} modelos | +${novosAnos} anos-modelo`);
  }

  await db.end();
}

// Executa o fluxo principal e encerra com erro caso algo falhe
sincronizar().catch(async (erro) => {
  console.error('Erro:', erro);
  await db.end();
  process.exit(1);
});

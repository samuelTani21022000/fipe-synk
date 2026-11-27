const BASE_URL = 'https://veiculos.fipe.org.br/api/veiculos';
const DELAY_MS = Number(process.env.FIPE_DELAY_MS ?? 3000);

// Aguarda um tempo em milissegundos antes da próxima chamada
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Envia uma requisição POST para a API da FIPE respeitando o intervalo de espera
async function post<T>(rota: string, body: Record<string, unknown> = {}): Promise<T> {
  await esperar(DELAY_MS);
  const res = await fetch(`${BASE_URL}${rota}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Referer: 'https://veiculos.fipe.org.br' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Erro HTTP ${res.status} em ${rota}`);
  return (await res.json()) as T;
}

export interface ItemFipe { Label: string; Value: string | number }

const MESES: Record<string, string> = {
  janeiro: '01', fevereiro: '02', março: '03', marco: '03', abril: '04', maio: '05',
  junho: '06', julho: '07', agosto: '08', setembro: '09', outubro: '10', novembro: '11', dezembro: '12',
};

// Busca o mês de referência mais recente publicado pela FIPE
export async function buscarReferenciaAtual() {
  const [atual] = await post<{ Codigo: number; Mes: string }[]>('/ConsultarTabelaDeReferencia');
  const [mesNome, ano] = atual.Mes.trim().toLowerCase().split('/');
  return { id: atual.Codigo, mesTexto: atual.Mes.trim(), data: `${ano}-${MESES[mesNome]}-01` };
}

// Nível 1: lista todas as marcas da categoria
export const buscarMarcas = (refId: number, catId: number) =>
  post<ItemFipe[]>('/ConsultarMarcas', { codigoTabelaReferencia: refId, codigoTipoVeiculo: catId });

// Nível 2: lista todos os modelos e anos disponíveis de uma marca
export const buscarModelos = (refId: number, catId: number, marcaId: number) =>
  post<{ Modelos: ItemFipe[]; Anos: ItemFipe[] }>('/ConsultarModelos', {
    codigoTabelaReferencia: refId, codigoTipoVeiculo: catId, codigoMarca: marcaId,
  });

// Nível 3a: lista os anos e combustíveis de um modelo específico
export const buscarAnosModelo = (refId: number, catId: number, marcaId: number, modeloId: number) =>
  post<ItemFipe[]>('/ConsultarAnoModelo', {
    codigoTabelaReferencia: refId, codigoTipoVeiculo: catId, codigoMarca: marcaId, codigoModelo: modeloId,
  });

// Nível 3b: consulta o detalhe de um veículo para obter o Código FIPE
export async function buscarCodigoFipe(refId: number, catId: number, marcaId: number, modeloId: number, ano: number, comb: number) {
  const detalhe = await post<{ CodigoFipe: string }>('/ConsultarValorComTodosParametros', {
    codigoTabelaReferencia: refId, codigoTipoVeiculo: catId, codigoMarca: marcaId,
    codigoModelo: modeloId, anoModelo: ano, codigoTipoCombustivel: comb, tipoConsulta: 'tradicional',
  });
  return detalhe.CodigoFipe.trim();
}

// Lista apenas os modelos de uma marca que existem em um ano/combustível específico
export const buscarModelosDoAno = (refId: number, catId: number, marcaId: number, anoStr: string) => {
  const [ano, comb] = anoStr.split('-').map(Number);
  return post<ItemFipe[]>('/ConsultarModelosAtravesDoAno', {
    codigoTabelaReferencia: refId, codigoTipoVeiculo: catId, codigoMarca: marcaId,
    ano: anoStr, anoModelo: ano, codigoTipoCombustivel: comb,
  });
};

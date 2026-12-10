# Azure AI Pricing Studio

Uma calculadora de preços de varejo para serviços de IA do Azure. Os medidores
são consultados na [Azure Retail Prices API](https://learn.microsoft.com/en-us/rest/api/cost-management/retail-prices/azure-retail-prices)
em tempo real, sem necessidade de autenticação.

## Executar

Requer Node.js 20 ou superior. Na pasta do projeto:

```powershell
node server.mjs
```

Abra `http://localhost:3000`. Para executar os testes: `node --test`.

## GitHub Pages

Os caminhos dos arquivos são relativos e funcionam em um subdiretório, como
`https://ernestoguimaraes.github.io/azure-ai-pricing/`. Porém, o GitHub Pages
hospeda apenas arquivos estáticos e não executa `server.mjs`. Para consultar
preços ao vivo nesse endereço é necessária uma API intermediária hospedada
separadamente e configurada para permitir acesso do site; somente publicar os
arquivos no Pages não disponibiliza a calculadora completa.

Escolha uma região, pesquise um medidor e adicione-o à estimativa. A quantidade
mensal é expressa na unidade de cobrança mostrada pela API: por exemplo, para
2 milhões de tokens em um medidor de `1K`, informe 2.000 unidades.

Os preços são valores públicos de varejo em USD, sem descontos ou impostos. A
estimativa é uma multiplicação simples e não representa uma cotação. Medidores
com preços escalonados são omitidos, pois exigem cálculo específico por faixa.
Limites de uso gratuito não são considerados. Os preços e as regiões dos itens
adicionados permanecem como estavam na consulta, mesmo que a região selecionada
seja alterada. O catálogo abrange a família `AI + Machine Learning` da API; a
disponibilidade e os preços podem mudar. Confira os detalhes antes de contratar.

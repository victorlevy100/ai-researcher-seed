import { expect, test } from '@playwright/test';

const PERGUNTA = 'Qual foi a receita líquida da Vale no 3T25?';
const ZIP_CVM = 'https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC/ITR/DADOS/itr_cia_aberta_2025.zip';

test('caminho feliz: pergunta sobre a Vale é respondida pelo corpus, com citação e sem busca web', async ({
  page,
  context,
}) => {
  // O link da citação abre o ZIP da CVM numa nova aba. Responder a essa URL no próprio
  // navegador evita baixar o arquivo de verdade: o teste não depende de rede (regra do projeto).
  await context.route(ZIP_CVM, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<p>zip da CVM</p>' }),
  );

  await page.goto('/');

  // Disclaimer: a faixa fixa e o aviso do composer estão visíveis desde antes de qualquer pergunta.
  const faixa = page.locator('.disclaimer-bar');
  const aviso = page.locator('.disclaimer');
  await expect(faixa).toBeVisible();
  await expect(faixa).toHaveText(
    'Este assistente apresenta informações públicas, não recomendação de investimento.',
  );
  await expect(aviso).toBeVisible();

  // Pergunta.
  await page.getByLabel('Pergunta').fill(PERGUNTA);
  await page.getByRole('button', { name: 'Enviar mensagem' }).click();
  await expect(page.locator('.message--user')).toHaveText(PERGUNTA);

  // Resposta em streaming: `aria-busy` só vira "false" quando o texto terminou de ser revelado.
  const resposta = page.locator('.message--assistant');
  await expect(resposta.locator('.answer')).toContainText('R$ 56,7 bilhões');
  await expect(resposta).toHaveAttribute('aria-busy', 'false');
  await expect(resposta).not.toHaveClass(/message--error/);

  // O disclaimer continua visível com a resposta na tela.
  await expect(faixa).toBeVisible();
  await expect(aviso).toBeVisible();

  // Citação: só aparece quando a resposta termina. A API escreve a data-base no rótulo em
  // DD/MM/AAAA (30/09/2025 é o período de 2025-09-30).
  const fonte = resposta.locator('.source');
  await expect(fonte).toHaveCount(1);
  await expect(fonte.locator('.source__period')).toHaveText('3T25 (data-base 30/09/2025)');
  await expect(fonte.locator('.source__meta')).toContainText('Base local (CVM)');

  const link = fonte.getByRole('link', { name: /VALE, 3T25/ });
  await expect(link).toHaveAttribute('href', ZIP_CVM);

  // Clicar na citação abre o ZIP da CVM numa nova aba.
  const [aba] = await Promise.all([page.waitForEvent('popup'), link.click()]);
  await expect(aba).toHaveURL(ZIP_CVM);
  await aba.close();

  // Painel do grafo: retrieve → grade → answer, as 3 concluídas, e nenhuma passou por Search.
  const etapas = page.locator('app-graph-panel .step');
  await expect(etapas).toHaveCount(3);
  await expect(etapas.locator('.step__name')).toHaveText(['Retrieve', 'Grade', 'Answer']);
  await expect(page.locator('app-graph-panel .step.done')).toHaveCount(3);
  await expect(page.locator('app-graph-panel .step.running')).toHaveCount(0);
  await expect(page.locator('app-graph-panel .banner')).toHaveCount(0);
});

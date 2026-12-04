---
name: frontend-design
description: Use ao criar ou estilizar qualquer tela, componente ou CSS do frontend Angular (apps/web). Traduz o protótipo visual do AI Researcher — tokens de cor, tipografia e forma, mais os padrões de bolha de mensagem, citação, painel do pipeline, disclaimer e botão de envio — em regras para SCSS e templates. Complementa angular-component (estrutura e estado) e a skill oficial angular-developer (idioma do framework).
---

# Design do AI Researcher no Angular

Fonte da verdade visual: `sample_ui/AI Researcher — Chat consultor de investimentos.html` (protótipo em HTML empacotado; o CSS e o markup estão no `__bundler/template`). Este arquivo traduz esse protótipo em regras. Se o protótipo mudar, atualize **aqui os valores**, não duplique em componentes.

Divisão de responsabilidades entre as skills:

- `angular-developer` (oficial) — como escrever o Angular: signals, `@if`/`@for`, acessibilidade, testes. **Vence em conflito de idioma do framework.**
- `angular-component` — onde o código vive, stores, SSE, comportamento do painel e do disclaimer.
- **esta** — como tudo **parece**: cor, fonte, forma e anatomia visual de cada peça.

---

## Princípios

1. **Tema escuro único.** Não existe tema claro. Não implemente `prefers-color-scheme`.
2. **Um acento só: ciano.** Ciano marca "o agente / o que é interativo / o que está ativo". Lima marca **apenas** a ação de enviar. Nenhuma outra cor de destaque.
3. **Mono para o que é máquina, sans para o que é leitura.** Rótulos técnicos, etapas, datas e números de fonte são `JetBrains Mono`; texto corrido é `Inter`.
4. **Borda em vez de sombra.** Profundidade vem de `1px solid` e de camadas de fundo cada vez mais claras. Sombra só no drawer (ele flutua sobre a tela).
5. **Informativo, nunca promocional.** Sem verde/vermelho de alta/queda, sem setas de variação, sem ícone de "oportunidade". O sistema informa; cor semântica de mercado sugeriria recomendação (ver `CLAUDE.md`, restrição regulatória).

---

## Tokens

Declare **todos** como CSS custom properties em `:root` no `apps/web/src/styles.scss`. Componentes consomem `var(--…)`; **nunca** escrevem hex.

### Cor

```scss
:root {
  // Superfícies — da mais funda para a mais elevada
  --bg-page:       #05080a; // fundo da aplicação
  --bg-side:       #070c0f; // painel lateral do pipeline
  --bg-raised:     #0a1217; // composer, drawer
  --bg-bubble:     #0f1a20; // bolha do usuário
  --bg-info:       #08242b; // banner informativo, hover de link
  --bg-avatar:     #071a1f; // avatar do agente

  // Bordas
  --line-subtle:   #121c22; // divisores estruturais (topbar, lateral)
  --line-divider:  #16222a; // separadores internos (campos, trilho do pipeline)
  --line-default:  #1a2830; // tag, badge pendente, linha tracejada das fontes
  --line-strong:   #1b2c35; // bolha, composer, botão fechar
  --line-step:     #243742; // anel do passo pendente
  --line-info:     #155e6b; // borda do banner e do badge concluído

  // Texto
  --text-primary:  #e6f1f5;
  --text-body:     #dbe8ee; // resposta do agente
  --text-soft:     #bfeaf2; // texto do banner
  --text-muted:    #9fb3bc; // ícone do botão fechar
  --text-dim:      #7b909a; // rótulos, "quem fala", legendas
  --text-faint:    #5b7079; // placeholder, passo pendente, disclaimer

  // Acentos
  --accent:        #22d3ee; // ciano — agente, citação, passo ativo
  --accent-soft:   #7fd7e6; // meta do passo em execução
  --accent-ink:    #031014; // texto SOBRE fundo ciano
  --accent-halo:   rgba(34, 211, 238, 0.12); // anel de foco do passo ativo
  --action:        #b6f542; // lima — somente o botão de envio
  --action-ink:    #0a1203; // texto/ícone sobre o lima

  --scrim:         rgba(2, 5, 7, 0.55);
}
```

Regras de uso:

- Texto de leitura longa: `--text-body`. Título e dado em destaque: `--text-primary`. Metadado: `--text-dim`. Desabilitado/pendente/legal: `--text-faint`.
- Texto sobre fundo ciano é **sempre** `--accent-ink`; sobre lima, `--action-ink`. Nunca branco.
- Não crie cor nova sem antes tentar um token existente. Se precisar mesmo, adicione o token aqui **e** em `styles.scss` no mesmo commit.
- Erro (falha de rede, evento `error` do stream): o protótipo não define cor de erro. Reaproveite o padrão do banner (fundo `--bg-info`, borda `--line-info`) com texto explicando o problema. Se for indispensável uma cor de erro, **pergunte** antes de introduzi-la.

### Tipografia

```scss
:root {
  --font-sans: 'Inter', system-ui, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, monospace;
}
```

| Papel | Família | Tamanho / peso | Observação |
|---|---|---|---|
| Texto da bolha do usuário | sans | 15px / 400, `line-height: 1.55` | |
| Texto da resposta | sans | 15px / 400, `line-height: 1.7`, `--text-body` | `white-space: pre-wrap` — preserva os parágrafos do stream |
| Marca (topbar) | sans | 15px / 600, `letter-spacing: .2px` | |
| "Quem fala" (`AI Researcher`) | **mono** | 12px / 400, `--text-dim` | |
| Título de seção lateral | sans | 13px / 600, `letter-spacing: .3px` | |
| Subtítulo / legenda lateral | sans | 12px, `--text-dim`, `line-height: 1.5` | |
| Rótulo de seção (`FONTES`, campos do drawer) | sans | 11px, `letter-spacing: .8px`, `text-transform: uppercase`, `--text-dim` | |
| Nome da etapa | sans | 14px / 500 | |
| Meta da etapa | **mono** | 12px, `line-height: 1.45` | |
| Badge de status | **mono** | 10px / 500, `letter-spacing: .5px`, uppercase | |
| Chip de citação | sans 13px / 500; número em **mono** 11px | |
| Título do drawer | sans | 18px / 600, `line-height: 1.35` | |
| Valor de data (`Data-base`, `Coletado em`) | **mono** | 13px | Datas e identificadores são sempre mono |
| Kicker do drawer (`FONTE [1]`) | **mono** | 11px / 500, `letter-spacing: .8px`, uppercase, `--accent` | |
| Disclaimer, nota do drawer | sans | 11.5px, `--text-faint`, `line-height: 1.5` | |

Regras:

- Só **três pesos**: 400, 500, 600. Não use 700.
- Fontes: `Inter` (400/500/600) e `JetBrains Mono` (400/500). **Self-hosted, não CDN** — o app não pode depender de rede externa para renderizar. Instalar `@fontsource/inter` e `@fontsource/jetbrains-mono` é dependência nova: **pergunte antes** (regra do `CLAUDE.md`). Até lá, o fallback do `font-family` mantém o layout funcional.
- Números de indicador financeiro dentro da resposta ficam em sans, como o resto do texto — a resposta é prosa, não tabela.

### Forma

```scss
:root {
  --radius-pill:   999px; // tag, badge
  --radius-bubble: 18px 18px 4px 18px; // bolha do usuário (canto inferior direito quase reto)
  --radius-card:   16px;  // composer
  --radius-md:     12px;  // banner, botão de envio
  --radius-sm:     10px;  // chip, link
  --radius-xs:     8px;   // botão fechar, logo
  --radius-tiny:   5px;   // número dentro do chip
}
```

- Círculo perfeito (`50%`) apenas para avatar, ponto de etapa e pontinhos de "pensando".
- Larguras: coluna de conversa `max-width: 760px` centrada, padding horizontal 24px; lateral do pipeline `320px`; drawer `400px` (100% abaixo de 900px).
- Espaçamento: use múltiplos de 2 já presentes no protótipo (4, 6, 8, 10, 12, 14, 18, 22, 24, 28, 32). Entre mensagens, `gap: 28px`.
- Transições curtas: 120–250ms. `.18s` em cor/fundo de chip, `.12s` no transform do botão, `.25s ease` no drawer, `.2s` no scrim. Nada de animação decorativa além das listadas abaixo.

---

## Padrões de componente

Cada bloco diz **o que é**, **anatomia** e **regras**. Estilos dentro do `styles` / `styleUrl` do próprio componente, com `ChangeDetectionStrategy.OnPush`; só tokens globais ficam em `styles.scss`. Convenções de estado e SSE estão em `angular-component`.

### Layout geral

```
┌ topbar 56px ───────────────────────────────────────────────┐
├ chat (flex:1) ──────────────────────────┬ lateral 320px ────┤
│  scroll da conversa (coluna 760px)      │ pipeline          │
│  composer + disclaimer                  │                   │
└─────────────────────────────────────────┴───────────────────┘
                 drawer 400px sobreposto (+ scrim)
```

- Raiz: coluna flex, `min-height: 100vh`, `background: var(--bg-page)`, `color: var(--text-primary)`, `overflow: hidden`. Só `.scroll` rola.
- Topbar: 56px, `border-bottom: 1px solid var(--line-subtle)`. À esquerda a marca (logo 26×26 quadrado arredondado, borda `1.5px` ciano, texto `AR` em mono 12px); à direita a **tag** (pílula, borda `--line-default`, mono 11px `--text-dim`). A tag do protótipo diz "protótipo · dados ilustrativos" — **remova ou troque** quando houver dados reais; nunca deixe "ilustrativos" num ambiente que mostra dados da CVM.
- Abaixo de 900px a lateral some (`display: none`) e o drawer ocupa 100%. A lateral escondida **não** pode esconder o disclaimer, que mora no composer.

### Bolha de mensagem

**Usuário** — alinhada à direita.
- `max-width: 78%`, fundo `--bg-bubble`, borda `1px solid var(--line-strong)`, raio `--radius-bubble`, padding `12px 16px`, 15px / `1.55`.
- Sem avatar, sem rótulo.

**Agente** — alinhado à esquerda, **sem bolha**: o texto da resposta fica direto sobre o fundo da página.
- Linha flex com `gap: 14px`: avatar (34×34, círculo, fundo `--bg-avatar`, borda 1px `--accent`, texto `AR` mono 12px/500 ciano) + corpo (`flex: 1; min-width: 0`).
- Corpo, de cima para baixo: rótulo "quem fala" (mono) → banner de fallback (se houver) → indicador de "pensando" **ou** texto da resposta → bloco de fontes (só ao concluir).
- Resposta: `--text-body`, 15px / `1.7`, `white-space: pre-wrap`.
- **Streaming:** enquanto `streaming`, um cursor de bloco ao final do texto: `8px × 1.05em`, `margin-left: 2px`, `vertical-align: text-bottom`, fundo ciano, `animation: blink 1s steps(1) infinite` (`50% { opacity: 0 }`). Some quando o stream termina.
- **Aguardando primeiro token:** três pontos de 6px, ciano, `opacity: .4`, `gap: 5px`, pulsando até `opacity: 1` (`1.2s`, atraso de `.2s` entre eles). Aparece no lugar do texto, nunca junto dele.
- **Banner de fallback** (busca web acionada), acima da resposta: `display: flex; gap: 12px`, fundo `--bg-info`, borda `1px solid var(--line-info)`, raio `--radius-md`, padding `12px 14px`, `margin-bottom: 14px`, texto 13px `--text-soft`, `line-height: 1.55`. Ícone de lupa 16px ciano (`margin-top: 2px`). A primeira frase em negrito (`<b>`, `--text-primary`, 600) diz o que aconteceu; a seguinte explica por quê. Ele **explica o comportamento do agente** — não é alerta de erro.
- Mensagens da conversa são uma lista com `role="log"` e `aria-live="polite"` no container; o texto em streaming não deve ser relido a cada token (use `aria-busy` enquanto stream ativo).

### Citação

Duas peças: **chip** (na mensagem) e **drawer** (detalhe da fonte).

**Bloco de fontes** (aparece só quando a resposta termina):
- `margin-top: 18px; padding-top: 14px; border-top: 1px dashed var(--line-default)`.
- Rótulo `FONTES` (11px uppercase, `--text-dim`, `margin-bottom: 10px`) e chips em `flex-wrap` com `gap: 8px`.

**Chip** — um `<button type="button">`, nunca `<a>`:
- Repouso (*outline*): fundo transparente, texto e borda `1px solid var(--accent)`, raio `--radius-sm`, padding `8px 12px`, 13px / 500, `gap: 8px`.
- O número da fonte vem dentro do chip, antes do rótulo: `<b>` mono 11px, fundo ciano, texto `--accent-ink`, raio `--radius-tiny`, padding `1px 6px`.
- Aberto (`.open`, quando o drawer mostra esta fonte): **inverte** — fundo ciano, texto `--accent-ink`; o número fica fundo `--accent-ink` com texto ciano. Transição `.18s` nos dois.
- Rótulo = documento + empresa/período, curto: `ITR 3T25 · PETR4`, `Release de resultados`. O **período** aparece no rótulo sempre que a fonte for numérica.
- No texto da resposta, a referência é `[1]`, `[2]` — o número bate com o do chip. Ao implementar, é aceitável transformar `[n]` em botão que abre o mesmo drawer; manter o mesmo visual do número (mono, ciano).

**Drawer de fonte** — painel que desliza da direita:
- `position: absolute; top/right/bottom: 0; width: 400px`, fundo `--bg-raised`, borda esquerda `1px solid var(--line-strong)`, padding `26px`, coluna com `gap: 18px`, `box-shadow: -24px 0 60px rgba(0,0,0,.45)`.
- Fechado: `transform: translateX(105%)`; aberto: `translateX(0)`; `transition: transform .25s ease`. Scrim `--scrim` cobrindo a tela, `opacity` 0→1 em `.2s`, `pointer-events` só quando aberto; clicar no scrim fecha.
- Cabeçalho: kicker `FONTE [n]` (mono, ciano) à esquerda; botão fechar 32×32 à direita (borda `--line-strong`, raio `--radius-xs`, ícone `×` em `--text-muted`; hover → borda e ícone ciano).
- Corpo: título (18px/600) e **campos** — cada um com `border-top: 1px solid var(--line-divider)`, `padding-top: 14px`, rótulo uppercase 11px e valor 14px `--text-body`. Campos fixos, nesta ordem: **Data-base**, **Origem**, **Coletado em**, **Documento original**. Data-base e Coletado em em mono 13px. Eles correspondem aos metadados obrigatórios do corpus (`period_end`, `source_url`, `fetched_at`) — não omita nenhum.
- Link do documento: `inline-flex`, ciano, borda `1px solid var(--line-info)`, raio `--radius-sm`, padding `10px 14px`, 13px/500, `word-break: break-all`, hover com fundo `--bg-info` e borda ciano. Sempre `target="_blank" rel="noopener"` e sufixo ` ↗`.
- Nota de rodapé do drawer (`margin-top: auto`, 11.5px `--text-faint`) explica a procedência do número.
- Acessibilidade: o drawer é `role="dialog"` com `aria-labelledby` no título; foco vai para o botão fechar ao abrir e volta ao chip ao fechar; `Escape` fecha.

### Painel do pipeline

Coluna lateral que mostra `retrieve → grade → webSearch → answer` em tempo real. Conteúdo pedagógico, não enfeite (ver `angular-component`).

- Contêiner: `width: 320px; flex: none`, fundo `--bg-side`, `border-left: 1px solid var(--line-subtle)`, padding `24px 22px`, coluna.
- Cabeçalho: título "Pipeline de raciocínio" (13px/600) + subtítulo (12px `--text-dim`, `margin-bottom: 22px`).
- **Passo** = linha flex `gap: 14px`, `padding-bottom: 22px` (o último sem). Do segundo em diante, um trilho vertical de `1px` `--line-divider` liga os pontos: pseudo-elemento `::before` em `left: 13px; top: 30px; bottom: 2px`.
- **Ponto:** 27×27, círculo, borda `1.5px`, mono 11px/500, fundo `--bg-side`, `z-index: 1` (fica por cima do trilho). Mostra o número do passo (1–4) ou `✓` quando concluído.
- Texto do passo: nome (14px/500) + **badge** (pílula mono 10px uppercase) na mesma linha; abaixo, a **meta** (mono 12px).

Os três estados — modele como um tipo `'pending' | 'running' | 'done'` e aplique como classe (`[class]` ou `[class.running]`), nunca estilize pelo índice:

| | pending | running | done |
|---|---|---|---|
| Ponto | borda `--line-step`, número `--text-faint` | borda ciano, número ciano, halo `0 0 0 4px var(--accent-halo)` + **anel girando** | fundo e borda ciano, `✓` em `--accent-ink` |
| Nome | `--text-faint` | `--text-primary` | `--text-primary` |
| Meta | `--text-faint` — "Aguardando etapa anterior" | `--accent-soft` — o que está fazendo, em gerúndio ("Buscando no pgvector…") | `--text-dim` — **resultado concreto** ("5 trechos · PETR4 · 2T25 e 3T25") |
| Badge | texto `--text-faint`, borda `--line-default`, "pendente" | fundo ciano, texto `--accent-ink`, "executando" | texto ciano, borda `--line-info`, "concluído" |

- **Anel girando** (só em `running`): `::after` com `inset: -5px`, `border-radius: 50%`, `border: 1.5px solid transparent; border-top-color: var(--accent)`, `animation: spin .9s linear infinite`.
- Rodapé `legend` (`margin-top: auto`, 11px `--text-faint`, `border-top: 1px solid var(--line-subtle)`, `padding-top: 14px`) resume o que cada nó faz.
- **Nomes dos passos:** o protótipo escreve `Retrieve / Grade / Search / Answer` capitalizados para leitura. Os nós reais se chamam `retrieve`, `grade`, `webSearch`, `answer` (`CLAUDE.md`). A UI exibe o rótulo humano; a **chave** do passo vem do contrato (`packages/contracts`), nunca de string solta no template.
- **Loop:** se o grafo voltar a `retrieve`, mostre a nova iteração como **novo passo** na lista (com o mesmo visual). Não reinicie nem sobrescreva os passos anteriores — o protótipo só desenha o caminho linear, mas o `angular-component` exige que o loop apareça.
- Duração por etapa (exigida ao fim) entra na **meta** do passo concluído, em mono, no fim da linha: `… · 1,2 s`.
- O painel é `<aside aria-label="Pipeline de raciocínio">`; cada passo expõe seu estado em texto (o badge cobre isso — não esconda com `aria-hidden`).

### Disclaimer

- Posição: **imediatamente abaixo do composer**, dentro da coluna de 760px, `text-align: center`, `padding: 10px 0 14px`, 11.5px `--text-faint`, `line-height: 1.5`.
- Estrutura fixa: frase em destaque (`<b>`, `--text-dim`, peso 500) **"Informativo, não é recomendação."** seguida da explicação: o sistema não sugere compra, venda ou manutenção de ativos e toda resposta cita fonte e data-base.
- Regras duras (regulatórias, ver `CLAUDE.md`):
  - Sempre renderizado: não é modal, não tem botão de fechar, não é `@if` condicionado a estado, não some durante o streaming nem com a lateral escondida.
  - Contraste `--text-faint` sobre `--bg-page` é baixo de propósito (é rodapé), mas **não reduza** tamanho nem opacidade além do definido.
  - Mora no layout principal (ex.: `ChatShell`), não dentro de componente de mensagem — assim não se repete nem some com a lista.
  - Teste de componente que garante sua presença é obrigatório; não remova.

### Botão de envio

- 40×40, `border-radius: var(--radius-md)`, sem borda, fundo `--action` (lima), ícone `--action-ink`: seta para cima, SVG 18px, `stroke-width: 2.4`, `stroke-linecap/linejoin: round`, `currentColor`.
- Hover: `filter: brightness(1.08); transform: translateY(-1px)`, transição `.12s` no transform e `.15s` no filter.
- É o **único** elemento lima da interface. Não reutilize `--action` para outro botão.
- `aria-label="Enviar mensagem"` (botão só com ícone precisa de nome acessível). `type="button"` ou `type="submit"` conforme o composer seja `<form>`.
- Desabilitado (campo vazio ou resposta em andamento): `opacity: .4; cursor: not-allowed`, sem hover. O protótipo não mostra esse estado — é a decisão padrão deste projeto; confirme com o usuário se houver outra preferência.

**Composer** (o contêiner do botão):
- `max-width: 760px`, centrado; `display: flex; align-items: flex-end; gap: 10px`; fundo `--bg-raised`, borda `1px solid var(--line-strong)`, raio `--radius-card`, padding `10px 10px 10px 18px`.
- `:focus-within` → `border-color: var(--accent)` (o foco aparece na borda do composer, não no `<textarea>`; mantenha um indicador de foco visível para teclado).
- `<textarea>`: `flex: 1`, `resize: none`, sem borda/outline, fundo transparente, 15px/1.5, `padding: 6px 0`, `max-height: 120px`, auto-ajuste de altura a partir de uma linha (24px). Placeholder em `--text-faint`: "Pergunte sobre indicadores das empresas da B3…".
- `Enter` envia; `Shift+Enter` quebra linha.

---

## Como aplicar no código Angular

- **Tokens em `styles.scss`, uso nos componentes.** Estilos de componente leem `var(--…)`. Hex solto num `.scss` de componente é erro de revisão.
- **Um componente por peça visual**, nomes em `kebab-case`: `message-bubble`, `source-chip`, `source-drawer`, `pipeline-panel`, `disclaimer`, `composer`. Só vale extrair quando a peça existe de verdade na tela — não crie componente especulativo (regra de abstração do `CLAUDE.md`).
- **Estado visual por classe/atributo, derivado de signals.** `pending | running | done` e `open` vêm de `computed()` no store; o template só aplica a classe. Sem `ngStyle` com cores.
- **`@keyframes` (`blink`, `pulse`, `spin`) ficam em `styles.scss`** (uso em mais de um componente); respeite `@media (prefers-reduced-motion: reduce)` desligando `spin`, `pulse` e `blink` (mantenha o cursor fixo visível).
- **SVG inline** para os ícones do protótipo (lupa, seta, ×), com `currentColor` e `aria-hidden="true"` quando decorativos. Não adicione biblioteca de ícones sem perguntar.
- **Sem framework CSS.** O protótipo não usa utilitários; o tema é pequeno o bastante para SCSS por componente. Tailwind e afins são dependência nova — pergunte.
- **Responsivo:** só o breakpoint de `900px` do protótipo (lateral some, drawer 100%). Em tela estreita o composer continua `padding: 12px 24px 0`.
- **Contraste:** `--text-faint` e `--text-dim` são os valores mais frágeis. Use-os apenas em metadado e legenda, nunca em conteúdo que o usuário precisa ler para entender a resposta.

## Checklist antes de concluir uma tela

1. Nenhum hex, `px` de raio ou família de fonte solto — tudo via token.
2. Ciano marca só agente/interativo/ativo; lima só no envio; nenhuma cor de mercado (verde/vermelho).
3. Datas, identificadores e estados técnicos em mono.
4. O disclaimer está visível no estado vazio, durante o stream e em tela estreita.
5. Toda resposta concluída mostra chips com período; cada chip abre o drawer com os 4 campos.
6. O pipeline reflete `pending → running → done` e mostra o loop se houver.
7. Foco visível por teclado em chip, botão de envio, fechar e composer; `Escape` fecha o drawer.
8. Confira a tela contra o protótipo aberto lado a lado (`pnpm dev` + o HTML de `sample_ui/`).

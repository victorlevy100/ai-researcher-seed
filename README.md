# AI Researcher

> **Aviso regulatório.** A consultoria de valores mobiliários é atividade regulada pela CVM.
> Este sistema **informa, nunca recomenda**: não sugere compra, venda ou manutenção de posição.
> Toda resposta cita a fonte e o período do dado. O conteúdo tem fins educacionais e não constitui
> recomendação de investimento.

Chatbot consultor de investimentos, projeto demonstrativo do módulo Capstone da Pós-Graduação em
Engenharia AI-Native da UNIPDS. Ele consulta uma base vetorial de indicadores financeiros de 20
empresas da B3, avalia se o contexto recuperado é suficiente, busca na web quando não é, persiste o
enriquecimento e responde com citação e data-base.

O código é material didático: clareza vence concisão. Cada fase é uma tag Git, e o `git diff` entre
tags é conteúdo de aula.

## Visão geral

| Camada | Tecnologia |
|---|---|
| Monorepo | pnpm workspaces + Turborepo |
| API | Fastify + TypeScript |
| Orquestração | LangGraph.js (Corrective RAG) |
| Frontend | Angular 22 (standalone, signals) |
| Banco | Postgres + pgvector (Cloud SQL) |
| LLM e embeddings | Vertex AI via LangChain.js |
| Busca web | Custom Search / Serper, atrás de interface |
| Tools | MCP (stdio + Streamable HTTP) |
| Observabilidade | Langfuse, Prometheus, Grafana Cloud |
| Deploy | Cloud Run + Firebase Hosting, via GitHub Actions |

```
apps/api            Fastify, rotas, bootstrap
apps/web            Angular
packages/agent      grafo, nós, prompts, providers
packages/mcp-server registro das tools MCP
packages/contracts  schemas zod compartilhados
packages/corpus     coleta CVM, normalização, geração de parágrafos
infra/              Dockerfiles e documentação da fundação GCP
evals/              dataset de perguntas
scripts/            capstone:check, seed
```

O corpus vem exclusivamente da CVM Dados Abertos (ITR e DFP): seis indicadores por empresa e
trimestre, cada um virando um parágrafo autocontido gerado por template determinístico.

## Arquitetura de infraestrutura

```mermaid
flowchart TB
    subgraph cliente["Cliente"]
        browser["Navegador<br/>Angular 22"]
        mcpclient["Cliente MCP<br/>Claude Desktop"]
    end

    subgraph gcp["Google Cloud · us-central1"]
        fh["Firebase Hosting<br/>estáticos + rewrite /api/**"]

        subgraph run["Cloud Run · ai-researcher-api"]
            api["Fastify<br/>rate limit por IP · orçamento diário de tokens<br/>/api/chat SSE · /api/health<br/>/api/metrics · /api/mcp"]
            agentRuntime["LangGraph.js<br/>retrieve, grade, webSearch<br/>+ answer (fora do grafo)"]
            api --> agentRuntime
        end

        sql[("Cloud SQL<br/>Postgres 16 + pgvector")]
        vertex["Vertex AI<br/>grade · answer · embeddings"]
        sm["Secret Manager<br/>database-url"]
        ar["Artifact Registry"]
        mon["Cloud Monitoring"]
    end

    subgraph externos["Serviços externos"]
        search["Busca web<br/>Custom Search ou Serper"]
        langfuse["Langfuse Cloud<br/>traces por nó"]
        grafana["Grafana Cloud<br/>dashboards"]
        gha["GitHub Actions"]
    end

    browser -->|HTTPS| fh
    fh -->|"/api/** (SSE)"| api
    mcpclient -->|"Streamable HTTP"| api

    agentRuntime -->|"pg · busca vetorial"| sql
    agentRuntime -->|"LLM + embeddings"| vertex
    agentRuntime -->|"fallback"| search
    agentRuntime -.->|traces| langfuse
    api -.->|"/metrics"| grafana
    mon -.->|datasource| grafana
    sm -.->|"DATABASE_URL"| api
    run -.-> mon

    gha ==>|"Workload Identity Federation<br/>sem chave"| ar
    gha ==>|deploy| run
    gha ==>|deploy| fh
    ar -.->|imagem| run
```

**Proteção da API.** O `/api/chat` tem rate limit por IP (`RATE_LIMIT_MAX` por janela) e um orçamento
diário de tokens; os dois respondem 429 antes de o primeiro byte do SSE sair, porque depois disso o
status 200 já foi enviado. O `trustProxy` faz o IP do usuário, e não o do proxy do Google, ser a
chave do rate limit.

O mesmo desenho de rota vale em todo lugar: o Angular nunca chama a API por outro domínio. No
desenvolvimento o proxy do `pnpm dev` faz `/api` → `:3000`, no `docker-compose` é o nginx e em
produção é o rewrite do Firebase Hosting. Por isso não há CORS.

## Grafo do agente (RAG corretivo)

O nó principal do diagrama se chama `agentGraph`, não `graph`: `graph` é palavra reservada da
gramática do Mermaid e quebra o parser com um erro genérico, mesmo dentro de `flowchart TB`.

```mermaid
flowchart TB
    pergunta(["Pergunta do usuário"]) --> agentGraph

    subgraph agentGraph["agentGraph · LangGraph.js"]
        direction TB
        retrieve["retrieve<br/>embedding da pergunta + top-K no pgvector"]
        grade["grade<br/>gemini-3.5-flash-lite<br/>saída estruturada, iterations + 1"]
        decisao{"suficiente?"}
        limite{"iterations ≥ 2?"}
        webSearch["webSearch<br/>busca na web + persistência no pgvector"]

        retrieve --> grade
        grade --> decisao
        decisao -->|sim| fim(["END"])
        decisao -->|não| limite
        limite -->|"não"| webSearch
        limite -->|"sim: resposta parcial"| fim
        webSearch -->|"novo contexto"| retrieve
    end

    agentGraph -->|"documentos recuperados"| answer
    answer --> resposta(["Resposta com citação, período e disclaimer"])

    answer["answer · fora do grafo<br/>gemini-3.6-flash<br/>cita fonte e data-base, nunca recomenda"]

    retrieve -.->|"consulta"| pg[("pgvector")]
    webSearch -.->|"consulta"| web["Busca web"]
    webSearch -.->|"grava chunks"| pg
```

O nó `answer` roda **depois** do grafo, fora dele: o grafo só reúne e avalia o contexto, e o `answer`
recebe os documentos já recuperados e escreve a resposta. Estourar o limite de iterações não é erro: o grafo termina com o contexto que tem e responde de
forma parcial. A decisão de rota vive na aresta (`rotaAposGrade`, em
[graph.ts](packages/agent/src/graph.ts)), consumindo o que `grade` já produziu.

## Pipeline de deploy canary

> **Estado atual:** o [deploy.yml](.github/workflows/deploy.yml) hoje faz deploy direto, com 100% do
> tráfego na nova revision. O canary e o rollback são o **alvo da tarefa G.6** (Bloco G, tag `v5`).
> O diagrama abaixo descreve esse alvo.

```mermaid
flowchart TB
    push["Push em main"] --> ci

    subgraph ci["Job test"]
        direction LR
        build["pnpm build"] --> test["pnpm test"] --> lint["pnpm lint"]
    end

    ci -->|passou| auth["Autentica via Workload Identity Federation"]
    auth --> img["Build e push da imagem<br/>tag = SHA do commit"]
    img --> rev["Cria revision nova<br/>sem tráfego (--no-traffic)"]
    rev --> c10["Canary: 10% do tráfego"]
    c10 --> obs{"Taxa de erro e latência<br/>dentro do limite?"}
    obs -->|sim| c100["Promove para 100%"]
    obs -->|não| rollback["Rollback em um comando<br/>100% na revision anterior"]
    c100 --> fhdeploy["Deploy do Angular<br/>no Firebase Hosting"]
    rollback --> falha(["Pipeline falha e alerta"])
    fhdeploy --> fim(["Deploy concluído"])
```

## Como rodar

```bash
pnpm install
pnpm dev              # api + web em watch
pnpm test             # unitários
pnpm lint             # ESLint + Prettier
pnpm capstone:check --url <url>   # verificações de produção
```

Variáveis de ambiente estão em [.env.example](.env.example). Nenhum segredo é versionado: em
produção tudo vem do Secret Manager. A fundação GCP está descrita em [infra/README.md](infra/README.md).

## Documentação

- [Plano de execução](docs/hero-project-plano.md): ementa, arquitetura e cronograma por tag.
- [Tarefas por bloco](docs/hero-project-tarefas.md): ordem de dependência entre as tarefas.

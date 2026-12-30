# BraFurries Front-End

Interface da [BraFurries](https://brafurries.com.br), plataforma de gestão de comunidades, eventos, equipes e artistas. Este repositório gera três sites a partir do mesmo código: o da BraFurries, o do [Coddy](https://coddy.brafurries.com.br), o bot da plataforma no Discord, e o do Creators, o estúdio de encomendas para artistas.

> **English:** Angular 19 front-end for BraFurries, a multi-tenant platform for managing online communities, events, teams and artists. It builds two sites from one codebase.

**Angular 19 · TypeScript · RxJS · Tailwind CSS · Angular Material · Firebase Hosting**

![Painel do membro](docs/images/painel-do-membro.webp)

## O que ele oferece

| Creator Studio | Processos seletivos |
|---|---|
| ![Quadro de pedidos do Creator Studio](docs/images/creator-studio.webp) | ![Etapas de um processo seletivo](docs/images/processos-seletivos.webp) |
| Pedidos, etapas e calendário de produção para artistas | Etapas configuráveis, provas online, avaliação e decisão |

| Eventos | Times |
|---|---|
| ![Eventos da comunidade](docs/images/eventos.webp) | ![Organograma dos times](docs/images/times.webp) |
| Cadastro, aprovação, equipe e agenda | Organograma, cargos e permissões |

Também fazem parte:

- **Site público** com regras, privacidade e documentação do Coddy.
- **Painel do Coddy** com cerca de 20 áreas de configuração para servidores do Discord.
- **Área administrativa** com usuários, parceiros, métricas e incidentes.
- **Gestão comercial** com catálogo e financeiro.

*As telas usam dados fictícios.*

## Decisões do projeto

- **Três sites e um só código.** As telas do Coddy e do Creator Studio são reaproveitadas entre os endereços, sem duplicação.
- **Permissão é da API.** A interface mostra o que cada pessoa pode fazer, mas nunca é a única proteção.
- **Carregamento sob demanda.** As áreas principais só são baixadas quando a pessoa entra nelas.
- **TypeScript estrito** no código e nos templates.

Mais detalhes em [ARCHITECTURE.md](ARCHITECTURE.md).

## Como executar

Requisitos: a versão do Node indicada em [`.nvmrc`](.nvmrc) e a [BraFurries-API](https://github.com/BraFurries/BraFurries-API) rodando em `http://localhost:8080`.

```bash
npm ci
npm run start:local-api
```

O site abre em `http://localhost:4200`.

> [!WARNING]
> `npm start`, `npm run start:coddy` e `npm run start:creators` usam a API de **produção**. Para desenvolver, use `start:local-api`.

| Comando | O que faz |
|---|---|
| `npm run build` | Gera o site da BraFurries |
| `npm run build:coddy` | Gera o site do Coddy |
| `npm run build:creators` | Gera o site do Creators |
| `npm test` | Executa os testes no Karma |

São mais de 1.500 testes automatizados.

## Estrutura

```text
src/
├── app/
│   ├── core/       serviços, guards, interceptors e layouts
│   ├── shared/     componentes e modelos reutilizáveis
│   └── modules/    site público, autenticação, painel e sala de prova
├── coddy/          site do Coddy
├── creators/       site do Creators
└── environments/   configuração por ambiente
```

## Ecossistema

| Repositório | Papel |
|---|---|
| [BraFurries-API](https://github.com/BraFurries/BraFurries-API) | Regras de negócio, autorização e contratos (Java e Spring Boot) |
| [BraFurries-Front-End](https://github.com/BraFurries/BraFurries-Front-End) | Site, painel da plataforma e painel do Coddy (Angular) |
| [BraFurries-Discord](https://github.com/BraFurries/BraFurries-Discord) | Coddy, bot que observa e executa ações no Discord (Python) |
| [BraFurries-Database](https://github.com/BraFurries/BraFurries-Database) | Autoridade do schema e das migrations (MariaDB e Flyway) |

## Autor

Criado e mantido por [Fernando Ribeiro](https://github.com/ferlicio), fundador da BraFurries.

## Licença

[CC BY-NC-ND 4.0](LICENSE.md): uso não comercial, com atribuição e sem obras derivadas.

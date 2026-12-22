# Kanban — Gestão de Tarefas em Equipe com PocketBase

Quadro Kanban para equipes organizarem tarefas em projetos, com autenticação, atualização em tempo real e backend em um só binário.

## O que faz

- **Projetos**: crie projetos e organize as tarefas de cada um.
- **Quadro Kanban**: três colunas — A fazer, Em andamento e Concluído — com arrastar e soltar ou botões de mover.
- **Tarefas**: título, descrição, prioridade (baixa, média, alta) e prazo.
- **Tempo real**: o quadro atualiza sozinho quando alguém cria, move ou exclui uma tarefa.
- **Contas e privacidade**: cada usuário só vê e edita os projetos e tarefas que são dele.
- **Painel de administração**: gerencie coleções e usuários em `/_/`.

## Tecnologias

- **PocketBase 0.40.6** — backend em um só binário: SQLite, API REST, autenticação e realtime
- **HTML, CSS e JavaScript puro** — frontend sem build, servido pelo próprio PocketBase em `pb_public/`
- **Node.js 20+** — apenas para os scripts de seed e de testes (sem dependências externas)

## Como rodar localmente

```bash
# 1. Baixar o binário do PocketBase 0.40.6 em https://pocketbase.io/
#    e colocar o executável na raiz deste repositório com o nome "pocketbase"
#    (no Linux: pocketbase_0.40.6_linux_amd64.zip)

# 2. Subir o servidor (as coleções são criadas pelas migrations em pb_migrations/)
./pocketbase serve

# 3. Abrir o aplicativo
#    http://127.0.0.1:8090/
#    Painel de administração: http://127.0.0.1:8090/_/
```

Na primeira vez, crie o superusuário para o painel de administração:

```bash
./pocketbase superuser upsert admin@kanban.local
```

### Com Docker

```bash
docker compose up --build
# ou: docker build -t kanban-pocketbase . && docker run -p 8090:8090 kanban-pocketbase
```

### Dados de exemplo

```bash
node scripts/seed.mjs
```

Cria o usuário de demonstração `demo@kanban.local` (senha `Demo12345`), um projeto e seis tarefas de exemplo. O script pode rodar mais de uma vez sem duplicar os dados de exemplo.

## Coleções

| Coleção | Campos principais | Regras |
| ------- | ----------------- | ------ |
| `users` | nome, e-mail, senha (coleção de autenticação do PocketBase) | registro aberto; cada usuário vê só a própria conta |
| `projects` | nome, descrição, dono (relação com `users`) | só o dono lista, vê, edita e exclui |
| `tasks` | título, descrição, status (`a_fazer`, `em_andamento`, `concluido`), prioridade (`baixa`, `media`, `alta`), prazo, projeto, responsável | só o dono do projeto lista, vê, edita e exclui |

## Endpoints principais

Base: `http://127.0.0.1:8090/api`

| Método | Rota | Descrição |
| ------ | ---- | --------- |
| GET | `/api/health` | Status do servidor |
| POST | `/api/collections/users/records` | Criar conta |
| POST | `/api/collections/users/auth-with-password` | Login (retorna token) |
| GET | `/api/collections/projects/records` | Listar meus projetos |
| POST | `/api/collections/projects/records` | Criar projeto |
| GET | `/api/collections/tasks/records` | Listar tarefas (com `filter=project="..."`) |
| POST | `/api/collections/tasks/records` | Criar tarefa |
| PATCH | `/api/collections/tasks/records/{id}` | Atualizar tarefa (ex.: mudar o status) |
| DELETE | `/api/collections/tasks/records/{id}` | Excluir tarefa |
| GET | `/api/realtime` | Conexão de tempo real (Server-Sent Events) |

Todas as rotas de `projects` e `tasks` exigem o token no cabeçalho `Authorization`.

## Testes

```bash
# Com o servidor rodando em http://127.0.0.1:8090
node scripts/test_api.mjs
```

O script valida o fluxo principal pela API: health, acesso sem login rejeitado, registro e login, criar projeto, criar tarefa, mover o status, listar, isolamento entre usuários e recebimento de um evento de tempo real. Usa um e-mail único por execução, então pode rodar várias vezes.

## Estrutura

```
.
├── pocketbase                  # binário (não vai para o repositório; baixe em pocketbase.io)
├── pb_migrations/              # coleções "projects" e "tasks" e configuração inicial
├── pb_public/                  # frontend: index.html, styles.css, app.js
├── scripts/
│   ├── seed.mjs                # dados de exemplo
│   └── test_api.mjs            # testes de API (Node, sem dependências)
├── .github/workflows/ci.yml    # CI: sobe o PocketBase e roda os testes de API
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── package.json
```

## Licença

MIT — veja o arquivo [LICENSE](LICENSE).

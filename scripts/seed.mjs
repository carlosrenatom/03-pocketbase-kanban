// Cria dados de exemplo: usuário de demonstração, um projeto e tarefas.
// Uso: node scripts/seed.mjs
// Variáveis de ambiente: PB_URL (padrão http://127.0.0.1:8090)

const PB_URL = process.env.PB_URL || "http://127.0.0.1:8090"

const DEMO = {
  name: "Usuária Demo",
  email: "demo@kanban.local",
  password: "Demo12345",
}

async function api(path, { token, ...options } = {}) {
  const res = await fetch(`${PB_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: token } : {}),
      ...(options.headers || {}),
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`${res.status} ${path}: ${JSON.stringify(data)}`)
  return data
}

async function main() {
  const health = await api("/api/health")
  console.log("Servidor OK:", JSON.stringify(health))

  // Usuário de demonstração: cria se não existir, senão entra com ele.
  let token, user
  try {
    const created = await api("/api/collections/users/records", {
      method: "POST",
      body: JSON.stringify({ ...DEMO, passwordConfirm: DEMO.password }),
    })
    console.log("Usuário criado:", DEMO.email)
  } catch (err) {
    console.log("Usuário já existia, entrando com ele.")
  }
  const auth = await api("/api/collections/users/auth-with-password", {
    method: "POST",
    body: JSON.stringify({ identity: DEMO.email, password: DEMO.password }),
  })
  token = auth.token
  user = auth.record
  console.log("Login OK:", user.email)

  // Projeto de exemplo (cria só se ainda não houver nenhum).
  const existing = await api("/api/collections/projects/records?perPage=1", { token })
  let project
  let projectAlreadyExisted = false
  if (existing.items.length > 0) {
    project = existing.items[0]
    projectAlreadyExisted = true
    console.log("Projeto já existe:", project.name)
  } else {
    project = await api("/api/collections/projects/records", {
      token,
      method: "POST",
      body: JSON.stringify({
        name: "Lançamento do site",
        description: "Tarefas para colocar o novo site no ar.",
        owner: user.id,
      }),
    })
    console.log("Projeto criado:", project.name)
  }

  if (projectAlreadyExisted) {
    console.log("Tarefas de exemplo já existem, nada a criar.")
    console.log("\nPronto! Entre com:")
    console.log("  E-mail:", DEMO.email)
    console.log("  Senha: ", DEMO.password)
    console.log("  Em:    ", PB_URL)
    return
  }
  const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString()
  const examples = [
    { title: "Escrever o texto da página inicial", status: "a_fazer", priority: "alta", due_date: inDays(3) },
    { title: "Revisar as cores e o layout", status: "a_fazer", priority: "media", due_date: inDays(5) },
    { title: "Implementar o formulário de contato", status: "em_andamento", priority: "alta", due_date: inDays(2) },
    { title: "Testar o site no celular", status: "em_andamento", priority: "baixa", due_date: inDays(4) },
    { title: "Configurar o domínio", status: "concluido", priority: "media", due_date: inDays(-1) },
    { title: "Publicar a primeira versão", status: "concluido", priority: "alta", due_date: inDays(-2) },
  ]
  for (const task of examples) {
    const created = await api("/api/collections/tasks/records", {
      token,
      method: "POST",
      body: JSON.stringify({ ...task, description: "", project: project.id, assignee: user.id }),
    })
    console.log("Tarefa criada:", created.title, `(${created.status})`)
  }

  console.log("\nPronto! Entre com:")
  console.log("  E-mail:", DEMO.email)
  console.log("  Senha: ", DEMO.password)
  console.log("  Em:    ", PB_URL)
}

main().catch((err) => { console.error("Falha no seed:", err.message); process.exit(1) })

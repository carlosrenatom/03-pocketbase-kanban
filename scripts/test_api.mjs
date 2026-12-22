// Testes de API do Kanban (Node, sem dependências externas).
// Uso: node scripts/test_api.mjs
// Variáveis de ambiente: PB_URL (padrão http://127.0.0.1:8090)
// O script usa um e-mail único por execução, então pode rodar várias vezes.

const PB_URL = process.env.PB_URL || "http://127.0.0.1:8090"
const suffix = Date.now().toString(36)

let passed = 0
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log(`  OK  ${name}`) }
  else { console.log(`  FALHOU  ${name} ${detail}`); throw new Error(`Falha: ${name} ${detail}`) }
}

async function req(path, { token, ...options } = {}) {
  const res = await fetch(`${PB_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: token } : {}),
      ...(options.headers || {}),
    },
  })
  const data = await res.json().catch(() => ({}))
  return { status: res.status, data }
}

async function registerAndLogin(email) {
  const created = await req("/api/collections/users/records", {
    method: "POST",
    body: JSON.stringify({ name: "Teste", email, password: "Teste12345", passwordConfirm: "Teste12345" }),
  })
  check(`criar usuário ${email}`, created.status === 200, JSON.stringify(created.data))
  const auth = await req("/api/collections/users/auth-with-password", {
    method: "POST",
    body: JSON.stringify({ identity: email, password: "Teste12345" }),
  })
  check(`login ${email}`, auth.status === 200 && !!auth.data.token, JSON.stringify(auth.data))
  return { token: auth.data.token, user: auth.data.record }
}

async function main() {
  console.log(`Testando ${PB_URL}\n`)

  const health = await req("/api/health")
  check("health do servidor", health.status === 200, JSON.stringify(health.data))

  const anon = await req("/api/collections/tasks/records")
  check(
    "listar tarefas sem login não expõe nada (lista vazia)",
    anon.status === 200 && Array.isArray(anon.data.items) && anon.data.items.length === 0,
    `status ${anon.status} ${JSON.stringify(anon.data)}`
  )

  const a = await registerAndLogin(`teste-a-${suffix}@kanban.local`)
  const project = await req("/api/collections/projects/records", {
    token: a.token,
    method: "POST",
    body: JSON.stringify({ name: "Projeto de teste", description: "Criado pelo teste de API.", owner: a.user.id }),
  })
  check("criar projeto", project.status === 200 && !!project.data.id, JSON.stringify(project.data))

  const task = await req("/api/collections/tasks/records", {
    token: a.token,
    method: "POST",
    body: JSON.stringify({
      title: "Tarefa de teste",
      description: "Criada pelo teste de API.",
      status: "a_fazer",
      priority: "alta",
      project: project.data.id,
      assignee: a.user.id,
    }),
  })
  check("criar tarefa", task.status === 200 && task.data.status === "a_fazer", JSON.stringify(task.data))

  const moved = await req(`/api/collections/tasks/records/${task.data.id}`, {
    token: a.token,
    method: "PATCH",
    body: JSON.stringify({ status: "em_andamento" }),
  })
  check("mover tarefa para em_andamento", moved.status === 200 && moved.data.status === "em_andamento", JSON.stringify(moved.data))

  const listed = await req(`/api/collections/tasks/records?filter=${encodeURIComponent(`project = "${project.data.id}"`)}`, { token: a.token })
  check(
    "listar tarefas do projeto",
    listed.status === 200 && listed.data.items?.some((t) => t.id === task.data.id),
    JSON.stringify(listed.data)
  )

  const b = await registerAndLogin(`teste-b-${suffix}@kanban.local`)
  const listedB = await req("/api/collections/tasks/records", { token: b.token })
  check(
    "outro usuário não vê as tarefas alheias",
    listedB.status === 200 && !listedB.data.items?.some((t) => t.id === task.data.id),
    JSON.stringify(listedB.data)
  )

  // Realtime: usa o token do usuário A e espera o evento da criação acima.
  // A criação já aconteceu, então cria mais uma tarefa durante a escuta.
  const realtimeOk = await (async () => {
    const controller = new AbortController()
    const res = await fetch(`${PB_URL}/api/realtime`, { signal: controller.signal })
    if (!res.ok) return false
    const reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ""
    let clientId = null
    let sawCreate = false
    const deadline = Date.now() + 15000
    const pump = (async () => {
      while (Date.now() < deadline && !sawCreate) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        let idx
        while ((idx = buffer.indexOf("\n\n")) >= 0) {
          const chunk = buffer.slice(0, idx)
          buffer = buffer.slice(idx + 2)
          const eventLine = chunk.split("\n").find((l) => l.startsWith("event:"))
          const dataLine = chunk.split("\n").find((l) => l.startsWith("data:"))
          if (!eventLine || !dataLine) continue
          const event = eventLine.slice(6).trim()
          const data = JSON.parse(dataLine.slice(5).trim())
          if (event === "PB_CONNECT") clientId = data.clientId
          if (event === "tasks" && data.action === "create") sawCreate = true
        }
      }
    })()
    for (let i = 0; i < 50 && !clientId; i++) await new Promise((r) => setTimeout(r, 100))
    if (!clientId) { controller.abort(); return false }
    const sub = await req("/api/realtime", {
      token: a.token,
      method: "POST",
      body: JSON.stringify({ clientId, subscriptions: ["tasks"] }),
    })
    if (sub.status !== 204) { controller.abort(); return false }
    await req("/api/collections/tasks/records", {
      token: a.token,
      method: "POST",
      body: JSON.stringify({
        title: "Tarefa do teste de realtime",
        status: "a_fazer",
        priority: "baixa",
        project: project.data.id,
        assignee: a.user.id,
      }),
    })
    await pump
    controller.abort()
    return sawCreate
  })()
  check("realtime: receber evento create de tasks", realtimeOk)

  console.log(`\n${passed} verificações passaram.`)
}

main().catch((err) => { console.error("\n" + err.message); process.exit(1) })

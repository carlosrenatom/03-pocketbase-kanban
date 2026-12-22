// Kanban — frontend em JS puro, sem build.
// Fala com a API REST do PocketBase no mesmo endereço e usa o
// realtime (Server-Sent Events) para atualizar o quadro ao vivo.

const STATUSES = ["a_fazer", "em_andamento", "concluido"]
const STATUS_LABEL = { a_fazer: "A fazer", em_andamento: "Em andamento", concluido: "Concluído" }

let token = localStorage.getItem("kanban_token") || ""
let user = JSON.parse(localStorage.getItem("kanban_user") || "null")
let projects = []
let tasks = []
let selectedProjectId = ""
let priorityFilter = ""
let eventSource = null
let reloadTimer = null

const $ = (id) => document.getElementById(id)

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: token } : {}),
      ...(options.headers || {}),
    },
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const message = data?.message || data?.data?.[Object.keys(data?.data || {})[0]]?.message || `Erro ${res.status}`
    throw new Error(message)
  }
  return data
}

function showError(id, err) {
  const el = $(id)
  el.textContent = err.message || String(err)
  el.classList.remove("hidden")
}

function setLoggedIn() {
  $("auth-section").classList.add("hidden")
  $("app-section").classList.remove("hidden")
  $("user-area").classList.remove("hidden")
  $("user-name").textContent = user?.name || user?.email || ""
  connectRealtime()
}

function setLoggedOut() {
  token = ""
  user = null
  localStorage.removeItem("kanban_token")
  localStorage.removeItem("kanban_user")
  if (eventSource) { eventSource.close(); eventSource = null }
  $("auth-section").classList.remove("hidden")
  $("app-section").classList.add("hidden")
  $("user-area").classList.add("hidden")
}

async function loadProjects() {
  const data = await api("/api/collections/projects/records?perPage=100&sort=name")
  projects = data.items || []
  const select = $("project-select")
  select.innerHTML = ""
  for (const p of projects) {
    const opt = document.createElement("option")
    opt.value = p.id
    opt.textContent = p.name
    select.appendChild(opt)
  }
  if (!selectedProjectId || !projects.some((p) => p.id === selectedProjectId)) {
    selectedProjectId = projects[0]?.id || ""
  }
  select.value = selectedProjectId
}

async function loadTasks() {
  if (!selectedProjectId) { tasks = []; renderBoard(); return }
  let filter = `project = "${selectedProjectId}"`
  if (priorityFilter) filter += ` && priority = "${priorityFilter}"`
  const data = await api(
    `/api/collections/tasks/records?perPage=200&sort=created&filter=${encodeURIComponent(filter)}&expand=assignee`
  )
  tasks = data.items || []
  renderBoard()
}

function scheduleReload() {
  clearTimeout(reloadTimer)
  reloadTimer = setTimeout(() => { loadProjects().then(loadTasks).catch(() => {}) }, 300)
}

function connectRealtime() {
  if (eventSource) eventSource.close()
  const statusEl = $("realtime-status")
  eventSource = new EventSource("/api/realtime")
  eventSource.addEventListener("PB_CONNECT", async (e) => {
    try {
      const { clientId } = JSON.parse(e.data)
      const res = await fetch("/api/realtime", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: token },
        body: JSON.stringify({ clientId, subscriptions: ["tasks", "projects"] }),
      })
      if (!res.ok) throw new Error("Falha ao assinar o realtime")
      statusEl.classList.remove("off")
      statusEl.textContent = "● tempo real"
    } catch {
      statusEl.classList.add("off")
      statusEl.textContent = "● tempo real indisponível"
    }
  })
  for (const topic of ["tasks", "projects"]) {
    eventSource.addEventListener(topic, () => scheduleReload())
  }
  eventSource.onerror = () => {
    statusEl.classList.add("off")
    statusEl.textContent = "● tempo real indisponível"
  }
}

function renderBoard() {
  for (const status of STATUSES) {
    const list = tasks.filter((t) => t.status === status)
    $(`count-${status}`).textContent = list.length
    const container = $(`cards-${status}`)
    container.innerHTML = ""
    for (const task of list) {
      const card = document.createElement("article")
      card.className = "card"
      card.draggable = true
      card.dataset.id = task.id
      card.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/plain", task.id)
      })
      const due = task.due_date ? new Date(task.due_date).toLocaleDateString("pt-BR") : "Sem prazo"
      const assignee = task.expand?.assignee?.name || task.expand?.assignee?.email || "Sem responsável"
      card.innerHTML = `
        <h3></h3>
        <p class="desc"></p>
        <div class="meta">
          <span class="badge ${task.priority}">${task.priority}</span>
          <span>${due}</span>
          <span></span>
        </div>
        <div class="actions"></div>`
      card.querySelector("h3").textContent = task.title
      card.querySelector(".desc").textContent = task.description || ""
      card.querySelector(".meta span:last-child").textContent = assignee
      const actions = card.querySelector(".actions")
      const idx = STATUSES.indexOf(status)
      if (idx > 0) {
        const prev = document.createElement("button")
        prev.type = "button"; prev.textContent = "← Voltar"
        prev.addEventListener("click", () => moveTask(task.id, STATUSES[idx - 1]))
        actions.appendChild(prev)
      }
      if (idx < STATUSES.length - 1) {
        const next = document.createElement("button")
        next.type = "button"; next.textContent = "Avançar →"
        next.addEventListener("click", () => moveTask(task.id, STATUSES[idx + 1]))
        actions.appendChild(next)
      }
      const del = document.createElement("button")
      del.type = "button"; del.textContent = "Excluir"; del.className = "danger"
      del.addEventListener("click", () => deleteTask(task.id))
      actions.appendChild(del)
      container.appendChild(card)
    }
  }
}

async function moveTask(id, status) {
  await api(`/api/collections/tasks/records/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  })
  await loadTasks()
}

async function deleteTask(id) {
  if (!confirm("Excluir esta tarefa?")) return
  await api(`/api/collections/tasks/records/${id}`, { method: "DELETE" })
  await loadTasks()
}

// Drag and drop entre colunas
for (const status of STATUSES) {
  const column = document.querySelector(`.column[data-status="${status}"]`)
  column.addEventListener("dragover", (e) => { e.preventDefault(); column.classList.add("drag-over") })
  column.addEventListener("dragleave", () => column.classList.remove("drag-over"))
  column.addEventListener("drop", async (e) => {
    e.preventDefault()
    column.classList.remove("drag-over")
    const id = e.dataTransfer.getData("text/plain")
    if (id) await moveTask(id, status)
  })
}

$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault()
  $("login-error").classList.add("hidden")
  const form = new FormData(e.target)
  try {
    const data = await api("/api/collections/users/auth-with-password", {
      method: "POST",
      body: JSON.stringify({ identity: form.get("identity"), password: form.get("password") }),
    })
    token = data.token
    user = data.record
    localStorage.setItem("kanban_token", token)
    localStorage.setItem("kanban_user", JSON.stringify(user))
    setLoggedIn()
    await loadProjects()
    await loadTasks()
  } catch (err) { showError("login-error", err) }
})

$("register-form").addEventListener("submit", async (e) => {
  e.preventDefault()
  $("register-error").classList.add("hidden")
  const form = new FormData(e.target)
  try {
    await api("/api/collections/users/records", {
      method: "POST",
      body: JSON.stringify({
        name: form.get("name"),
        email: form.get("email"),
        password: form.get("password"),
        passwordConfirm: form.get("passwordConfirm"),
      }),
    })
    // Conta criada: entra direto com as mesmas credenciais.
    const data = await api("/api/collections/users/auth-with-password", {
      method: "POST",
      body: JSON.stringify({ identity: form.get("email"), password: form.get("password") }),
    })
    token = data.token
    user = data.record
    localStorage.setItem("kanban_token", token)
    localStorage.setItem("kanban_user", JSON.stringify(user))
    setLoggedIn()
    await loadProjects()
    await loadTasks()
  } catch (err) { showError("register-error", err) }
})

$("logout-btn").addEventListener("click", () => setLoggedOut())

$("project-select").addEventListener("change", async (e) => {
  selectedProjectId = e.target.value
  await loadTasks()
})

$("priority-filter").addEventListener("change", async (e) => {
  priorityFilter = e.target.value
  await loadTasks()
})

$("project-form").addEventListener("submit", async (e) => {
  e.preventDefault()
  const form = new FormData(e.target)
  await api("/api/collections/projects/records", {
    method: "POST",
    body: JSON.stringify({
      name: form.get("name"),
      description: form.get("description") || "",
      owner: user.id,
    }),
  })
  e.target.reset()
  await loadProjects()
  await loadTasks()
})

$("task-form").addEventListener("submit", async (e) => {
  e.preventDefault()
  $("task-error").classList.add("hidden")
  if (!selectedProjectId) { showError("task-error", new Error("Crie um projeto primeiro.")); return }
  const form = new FormData(e.target)
  try {
    await api("/api/collections/tasks/records", {
      method: "POST",
      body: JSON.stringify({
        title: form.get("title"),
        description: form.get("description") || "",
        status: "a_fazer",
        priority: form.get("priority"),
        due_date: form.get("due_date") ? new Date(form.get("due_date")).toISOString() : "",
        project: selectedProjectId,
        assignee: form.get("assign_to_me") ? user.id : "",
      }),
    })
    e.target.reset()
    await loadTasks()
  } catch (err) { showError("task-error", err) }
})

// Sessão restaurada: entra direto se já houver token salvo.
if (token && user) {
  setLoggedIn()
  loadProjects().then(loadTasks).catch(() => setLoggedOut())
}

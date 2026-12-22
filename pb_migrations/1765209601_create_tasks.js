// Cria a coleção "tasks": tarefas de um projeto, com status de quadro Kanban.
// Só o dono do projeto pode listar, ver, editar e excluir suas tarefas.
migrate((app) => {
    const users = app.findCollectionByNameOrId("users")
    const projects = app.findCollectionByNameOrId("projects")

    const collection = new Collection({
        type: "base",
        name: "tasks",
        listRule: "project.owner = @request.auth.id",
        viewRule: "project.owner = @request.auth.id",
        createRule: "@request.auth.id != ''",
        updateRule: "project.owner = @request.auth.id",
        deleteRule: "project.owner = @request.auth.id",
        fields: [
            {
                name: "title",
                type: "text",
                required: true,
                max: 200,
            },
            {
                name: "description",
                type: "text",
                required: false,
                max: 2000,
            },
            {
                name: "status",
                type: "select",
                required: true,
                maxSelect: 1,
                values: ["a_fazer", "em_andamento", "concluido"],
            },
            {
                name: "priority",
                type: "select",
                required: true,
                maxSelect: 1,
                values: ["baixa", "media", "alta"],
            },
            {
                name: "due_date",
                type: "date",
                required: false,
            },
            {
                name: "project",
                type: "relation",
                required: true,
                maxSelect: 1,
                collectionId: projects.id,
                cascadeDelete: true,
            },
            {
                name: "assignee",
                type: "relation",
                required: false,
                maxSelect: 1,
                collectionId: users.id,
                cascadeDelete: false,
            },
        ],
        indexes: [
            "CREATE INDEX idx_tasks_project ON tasks (project)",
            "CREATE INDEX idx_tasks_status ON tasks (status)",
        ],
    })

    app.save(collection)
}, (app) => {
    const collection = app.findCollectionByNameOrId("tasks")
    app.delete(collection)
})

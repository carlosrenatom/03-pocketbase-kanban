// Cria a coleção "projects": um projeto agrupa tarefas e tem um dono.
// Só o dono pode listar, ver, editar e excluir seus projetos.
migrate((app) => {
    const users = app.findCollectionByNameOrId("users")

    const collection = new Collection({
        type: "base",
        name: "projects",
        listRule: "owner = @request.auth.id",
        viewRule: "owner = @request.auth.id",
        createRule: "@request.auth.id != ''",
        updateRule: "owner = @request.auth.id",
        deleteRule: "owner = @request.auth.id",
        fields: [
            {
                name: "name",
                type: "text",
                required: true,
                max: 100,
            },
            {
                name: "description",
                type: "text",
                required: false,
                max: 1000,
            },
            {
                name: "owner",
                type: "relation",
                required: true,
                maxSelect: 1,
                collectionId: users.id,
                cascadeDelete: false,
            },
        ],
        indexes: [
            "CREATE INDEX idx_projects_owner ON projects (owner)",
        ],
    })

    app.save(collection)
}, (app) => {
    const collection = app.findCollectionByNameOrId("projects")
    app.delete(collection)
})

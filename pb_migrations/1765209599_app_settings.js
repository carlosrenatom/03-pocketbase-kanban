// Configuração inicial da aplicação.
migrate((app) => {
    let settings = app.settings()
    settings.meta.appName = "Kanban"
    settings.meta.appURL = "http://127.0.0.1:8090"
    app.save(settings)
}, (app) => {
    let settings = app.settings()
    settings.meta.appName = "PocketBase"
    settings.meta.appURL = ""
    app.save(settings)
})

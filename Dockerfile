FROM alpine:3.20

RUN apk add --no-cache curl unzip ca-certificates

WORKDIR /app

# Baixa o binário oficial do PocketBase 0.40.6
RUN curl -sL -o /tmp/pocketbase.zip \
      https://github.com/pocketbase/pocketbase/releases/download/v0.40.6/pocketbase_0.40.6_linux_amd64.zip \
    && unzip -q /tmp/pocketbase.zip -d /app \
    && rm /tmp/pocketbase.zip \
    && chmod +x /app/pocketbase

COPY pb_migrations ./pb_migrations
COPY pb_public ./pb_public

EXPOSE 8090

VOLUME ["/app/pb_data"]

CMD ["./pocketbase", "serve", "--http=0.0.0.0:8090"]

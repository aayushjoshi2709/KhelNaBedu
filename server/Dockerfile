FROM golang:1.26 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o /gameroom ./cmd/server

FROM gcr.io/distroless/static
COPY --from=build /gameroom /gameroom
EXPOSE 8080
ENTRYPOINT ["/gameroom"]

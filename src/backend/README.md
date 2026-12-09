# SysLab – Backend API

.NET 10 Minimal API following Clean Architecture. It handles accounts and persistence of diagrams and versions.
The simulation itself runs in the browser – see [ARCHITECTURE.md](../../docs/ARCHITECTURE.md).

## Projects

```
SystemDesign.Api             Minimal API endpoints, JWT auth, Program.cs
SystemDesign.Application     MediatR commands/queries, DTOs, mappings, DiagramContentValidator, Result pattern
SystemDesign.Domain          Entities (Diagram, Scenario, ApplicationUser), ComponentKind, DiagramContent (schema v2)
SystemDesign.Infrastructure  EF Core DbContext (PostgreSQL, jsonb), Identity, repository, migrations
SystemDesign.Tests           xUnit: catalog ↔ ComponentKind enum sync
```

Package versions are managed centrally in `Directory.Packages.props`; shared build settings live in `Directory.Build.props`.

## Run locally

Prerequisites: .NET 10 SDK and PostgreSQL.

1. Copy `SystemDesign.Api/appsettings.Development.example.json` to `appsettings.Development.json` (gitignored),
   point `ConnectionStrings:DefaultConnection` at an empty database and set a local `JwtSettings:SecretKey`.
2. Run the API:

   ```bash
   cd src/backend/SystemDesign.Api
   dotnet run --launch-profile https
   ```

On startup the API applies EF Core migrations. No users are seeded.

| URL | |
|---|---|
| `https://localhost:7074` / `http://localhost:5209` | API |
| `https://localhost:7074/scalar/v1` | Scalar API reference (Development only) |
| `https://localhost:7074/openapi/v1.json` | OpenAPI document (Development only) |
| `/health` | Anonymous liveness probe |

Ready-made requests for each endpoint group live in [`http/`](http/) (`auth.http`, `diagrams.http`, `resource-auth.http`) – open them with the VS Code REST Client or Visual Studio.

## Configuration

| Key | Notes |
|---|---|
| `ConnectionStrings:DefaultConnection` | PostgreSQL connection string |
| `JwtSettings:SecretKey` | ≥ 32 chars; the API refuses to start outside Development with a placeholder |
| `JwtSettings:Issuer`, `Audience`, `ExpirationMinutes` | Token settings (`SysLab` / `SysLabClient`). Changing Issuer/Audience or the key signs out every user |
| `Cors:AllowedOrigins` | Comma-separated origins allowed to call the API (localhost dev servers, `https://syslab.tedu.com.vn`). Env var: `Cors__AllowedOrigins` |

In production every secret is supplied through environment variables (`JwtSettings__SecretKey`, …) – see the
Deployment section of the [root README](../../README.md).

## Tests

```bash
cd src/backend
dotnet test
```

## Migrations

See [Persistence/MIGRATIONS.md](SystemDesign.Infrastructure/Persistence/MIGRATIONS.md).

## Further reading

- [API_DOCUMENTATION.md](../../docs/API_DOCUMENTATION.md) – endpoints and payloads
- [DATA_STRUCTURE.md](../../docs/DATA_STRUCTURE.md) – tables and the schema v2 diagram format
- [AUTHENTICATION.md](../../docs/AUTHENTICATION.md) – JWT, roles, ownership

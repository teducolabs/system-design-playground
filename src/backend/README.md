# System Design Playground - Backend API

## 🏗️ Architecture

The project follows **Clean Architecture** with these layers:

```
SystemDesign.Api           # Presentation Layer (Minimal API)
  ├── Endpoints/           # Route definitions
  └── Program.cs

SystemDesign.Application   # Application Layer
  ├── Features/            # CQRS Commands & Queries (MediatR)
  │   ├── Diagrams/        # Diagram Commands & Queries
  │   ├── Scenarios/       # Scenario Commands & Queries
  │   └── AI/              # AI architecture analysis
  ├── Mappings/            # Entity to DTO mappings (Extensions)
  ├── DTOs/                # Data Transfer Objects
  ├── Services/            # PromptBuilder
  └── Common/              # Result Pattern, DiagramContentValidator

SystemDesign.Domain        # Domain Layer
  ├── Entities/            # Domain entities
  ├── Enums/               # Domain enums
  └── Models/              # DiagramContent (schema v2)

SystemDesign.Infrastructure # Infrastructure Layer
  ├── Persistence/         # DbContext
  └── Repositories/        # Data access
```

## 🚀 Tech Stack

- **.NET 10** (C# 14) with Primary Constructors
- **Minimal API** (no Controllers)
- **MediatR** - CQRS pattern
- **Entity Framework Core** - ORM
- **PostgreSQL** - Database (diagram content stored as jsonb)
- **Scalar** - OpenAPI documentation UI
- **Result Pattern** - Error handling

## 📦 Main Entities

### 1. Diagrams
The working diagram. The content (`JsonData`, jsonb) is a schema v2 diagram – see [DATA_STRUCTURE.md](../../docs/DATA_STRUCTURE.md).

### 2. Scenarios
Snapshot versions of the diagram (`VersionTag`, `ChangeLog`, `ContentJson` jsonb) for restoring and comparing.

Simulation, metrics, and comparison run in the frontend (Web Worker), so the backend no longer has a `Run` entity
or simulation/metrics/comparison endpoints.

## 🛠️ Setup & Running the Project

### 1. Install dependencies
```bash
cd src/backend
dotnet restore
```

### 2. Configure the Database
Edit the connection string in `appsettings.Development.json`:
```json
{
  "ConnectionStrings": {
    "DefaultConnection": "Host=localhost;Port=5432;Database=system_design_playground;Username=postgres;Password=CHANGE_ME"
  }
}
```

### 3. Create database migrations
The repo ships without migrations (it switched to PostgreSQL and dropped the `Runs` table), so create the initial migration:
```bash
cd src/backend/SystemDesign.Infrastructure

# Create migration
dotnet ef migrations add InitialPostgres --startup-project ../SystemDesign.Api --output-dir Persistence/Migrations

# Apply migration
dotnet ef database update
```

📖 **Migration details**: See [SystemDesign.Infrastructure/MIGRATIONS.md](SystemDesign.Infrastructure/MIGRATIONS.md)

### 4. Run the API
```bash
cd src/backend/SystemDesign.Api
dotnet run
```

The API runs at: `https://localhost:7000` or `http://localhost:5000`

### 5. View the API Documentation
- **Scalar UI**: http://localhost:5000/scalar/v1
- **OpenAPI JSON**: http://localhost:5000/openapi/v1.json

## 📖 API Endpoints

### Diagrams
- `GET /api/diagrams` - Get all diagrams
- `GET /api/diagrams?userId={id}` - Filter by user
- `GET /api/diagrams?search={keyword}` - Search by name
- `POST /api/diagrams` - Create a new diagram
- `GET /api/diagrams/{id}` - Get a diagram by ID
- `PUT /api/diagrams/{id}` - Update a diagram
- `DELETE /api/diagrams/{id}` - Delete a diagram (soft delete)

### Scenarios
- `POST /api/diagrams/{diagramId}/scenarios` - Create a new scenario
- `GET /api/diagrams/{diagramId}/scenarios` - Get a diagram's scenarios
- `GET /api/scenarios/{id}` - Get a scenario by ID
- `PUT /api/scenarios/{id}` - Update a scenario

### AI
- `POST /api/ai/analyze-architecture`, `suggest-performance`, `detect-security-issues`, `compare-patterns` – body is a schema v2 diagram
- `POST /api/ai/generate-documentation`, `estimate-cost` – body `{ diagramData, ... }`

Details: [API_DOCUMENTATION.md](../../docs/API_DOCUMENTATION.md)

## 🎯 Usage Example

```bash
TOKEN=...   # obtained from POST /api/auth/login

curl -X POST http://localhost:5000/api/diagrams \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "name": "Checkout",
    "jsonData": "{\"schemaVersion\":2,\"nodes\":[{\"id\":\"users\",\"kind\":\"trafficSource\",\"componentId\":\"users\",\"label\":\"Users\",\"params\":{\"users\":100,\"requestsPerSecond\":100,\"timeoutMs\":30000}}],\"edges\":[]}"
  }'
```

## 🏛️ Design Patterns

### 1. CQRS with MediatR
```csharp
// Command
public record SaveScenarioCommand(...) : IRequest<Result<ScenarioDto>>;

// Handler with Primary Constructor
public sealed class SaveScenarioHandler(IRepository<Scenario> repo) 
    : IRequestHandler<SaveScenarioCommand, Result<ScenarioDto>>
{
    public async Task<Result<ScenarioDto>> Handle(...) 
    {
        var scenario = new Scenario { ... };
        var created = await repo.AddAsync(scenario);
        return Result<ScenarioDto>.Success(created.ToDto());
    }
}
```

### 2. Centralized Mapping with Extensions
```csharp
// Mappings/ScenarioMappings.cs
public static class ScenarioMappings
{
    public static ScenarioDto ToDto(this Scenario scenario) => new() { ... };
    public static IEnumerable<ScenarioDto> ToDto(this IEnumerable<Scenario> scenarios) 
        => scenarios.Select(s => s.ToDto());
}

// Usage
return Result<ScenarioDto>.Success(scenario.ToDto());
return Result<IEnumerable<ScenarioDto>>.Success(scenarios.ToDto());
```

### 3. Result Pattern (instead of Exceptions)
```csharp
public async Task<Result<DiagramDto>> GetByIdAsync(Guid id)
{
    var diagram = await repository.GetByIdAsync(id);
    if (diagram == null)
        return Result<DiagramDto>.Failure("Diagram not found");
    
    return Result<DiagramDto>.Success(MapToDto(diagram));
}
```

### 4. Repository Pattern
```csharp
public interface IRepository<T> where T : BaseEntity
{
    Task<T?> GetByIdAsync(Guid id);
    Task<IEnumerable<T>> FindAsync(Expression<Func<T, bool>> predicate);
    // ...
}
```

## 🧪 Testing (TODO)
```bash
cd src/backend/SystemDesign.Tests
dotnet test
```

## 📝 Standards

- ✅ Primary Constructors for DI
- ✅ Minimal API (no Controllers)
- ✅ Result Pattern (no thrown exceptions)
- ✅ CQRS with MediatR
- ✅ Clean Architecture
- ✅ Async/await everywhere
- ✅ CancellationToken support

## 🤝 Contributing

See [copilot-instructions.md](../../.github/copilot-instructions.md) for coding standards.

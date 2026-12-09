# System Design Playground - Backend API

## 🏗️ Kiến trúc

Dự án tuân thủ **Clean Architecture** với các layers:

```
SystemDesign.Api           # Presentation Layer (Minimal API)
  ├── Endpoints/           # Route definitions
  └── Program.cs

SystemDesign.Application   # Application Layer
  ├── Features/            # CQRS Commands & Queries (MediatR)
  │   ├── Diagrams/        # Diagram Commands & Queries
  │   ├── Scenarios/       # Scenario Commands & Queries
  │   └── AI/              # Phân tích kiến trúc bằng AI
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

## 🚀 Công nghệ sử dụng

- **.NET 10** (C# 14) với Primary Constructors
- **Minimal API** (không dùng Controllers)
- **MediatR** - CQRS pattern
- **Entity Framework Core** - ORM
- **PostgreSQL** - Database (nội dung sơ đồ lưu dạng jsonb)
- **Scalar** - OpenAPI documentation UI
- **Result Pattern** - Error handling

## 📦 Thực thể chính

### 1. Diagrams
Sơ đồ đang làm việc. Nội dung (`JsonData`, jsonb) là sơ đồ schema v2 – xem [DATA_STRUCTURE.md](../../docs/DATA_STRUCTURE.md).

### 2. Scenarios
Phiên bản chụp nhanh của sơ đồ (`VersionTag`, `ChangeLog`, `ContentJson` jsonb) để khôi phục và so sánh.

Mô phỏng, số liệu và so sánh chạy ở frontend (Web Worker) nên backend không còn thực thể `Run`
hay các endpoint simulation/metrics/comparison.

## 🛠️ Setup & Chạy project

### 1. Cài đặt dependencies
```bash
cd src/backend
dotnet restore
```

### 2. Cấu hình Database
Sửa connection string trong `appsettings.Development.json`:
```json
{
  "ConnectionStrings": {
    "DefaultConnection": "Host=localhost;Port=5432;Database=system_design_playground;Username=postgres;Password=CHANGE_ME"
  }
}
```

### 3. Tạo database migrations
Repo không kèm migration (đã đổi sang PostgreSQL và bỏ bảng `Runs`), cần tạo migration đầu tiên:
```bash
cd src/backend/SystemDesign.Infrastructure

# Tạo migration
dotnet ef migrations add InitialPostgres --startup-project ../SystemDesign.Api --output-dir Persistence/Migrations

# Apply migration
dotnet ef database update
```

📖 **Chi tiết về migrations**: Xem [SystemDesign.Infrastructure/MIGRATIONS.md](SystemDesign.Infrastructure/MIGRATIONS.md)

### 4. Chạy API
```bash
cd src/backend/SystemDesign.Api
dotnet run
```

API sẽ chạy tại: `https://localhost:7000` hoặc `http://localhost:5000`

### 5. Xem API Documentation
- **Scalar UI**: http://localhost:5000/scalar/v1
- **OpenAPI JSON**: http://localhost:5000/openapi/v1.json

## 📖 API Endpoints

### Diagrams
- `GET /api/diagrams` - Lấy tất cả diagrams
- `GET /api/diagrams?userId={id}` - Filter theo user
- `GET /api/diagrams?search={keyword}` - Search theo tên
- `POST /api/diagrams` - Tạo diagram mới
- `GET /api/diagrams/{id}` - Lấy diagram theo ID
- `PUT /api/diagrams/{id}` - Cập nhật diagram
- `DELETE /api/diagrams/{id}` - Xóa diagram (soft delete)

### Scenarios
- `POST /api/diagrams/{diagramId}/scenarios` - Tạo scenario mới
- `GET /api/diagrams/{diagramId}/scenarios` - Lấy scenarios của diagram
- `GET /api/scenarios/{id}` - Lấy scenario theo ID
- `PUT /api/scenarios/{id}` - Cập nhật scenario

### AI
- `POST /api/ai/analyze-architecture`, `suggest-performance`, `detect-security-issues`, `compare-patterns` – body là sơ đồ schema v2
- `POST /api/ai/generate-documentation`, `estimate-cost` – body `{ diagramData, ... }`

Chi tiết xem: [API_DOCUMENTATION.md](../../docs/API_DOCUMENTATION.md)

## 🎯 Ví dụ sử dụng

```bash
TOKEN=...   # lấy từ POST /api/auth/login

curl -X POST http://localhost:5000/api/diagrams \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "name": "Checkout",
    "jsonData": "{\"schemaVersion\":2,\"nodes\":[{\"id\":\"users\",\"kind\":\"trafficSource\",\"componentId\":\"users\",\"label\":\"Users\",\"params\":{\"users\":100,\"requestsPerSecond\":100,\"timeoutMs\":30000}}],\"edges\":[]}"
  }'
```

## 🏛️ Design Patterns

### 1. CQRS với MediatR
```csharp
// Command
public record SaveScenarioCommand(...) : IRequest<Result<ScenarioDto>>;

// Handler với Primary Constructor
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

### 2. Centralized Mapping với Extensions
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

### 3. Result Pattern (thay vì Exceptions)
```csharp
public async Task<Result<DiagramDto>> GetByIdAsync(Guid id)
{
    var diagram = await repository.GetByIdAsync(id);
    if (diagram == null)
        return Result<DiagramDto>.Failure("Không tìm thấy diagram");
    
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

- ✅ Primary Constructors cho DI
- ✅ Minimal API (không Controllers)
- ✅ Result Pattern (không throw exceptions)
- ✅ CQRS với MediatR
- ✅ Clean Architecture
- ✅ Async/await everywhere
- ✅ CancellationToken support

## 🤝 Contributing

Xem [copilot-instructions.md](../../.github/copilot-instructions.md) để biết coding standards.

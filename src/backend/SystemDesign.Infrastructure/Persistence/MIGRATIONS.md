# Database Migrations Guide

## PostgreSQL (từ 12/2026)

Dự án đã chuyển từ SQL Server sang PostgreSQL (provider `Npgsql.EntityFrameworkCore.PostgreSQL`).
Các migration SQL Server cũ đã bị xoá vì không chạy được trên PostgreSQL. Cần tạo migration khởi tạo mới một lần:

```powershell
cd src/backend
dotnet ef migrations add InitialPostgres `
  --project SystemDesign.Infrastructure `
  --startup-project SystemDesign.Api `
  --output-dir Persistence/Migrations
dotnet ef database update `
  --project SystemDesign.Infrastructure `
  --startup-project SystemDesign.Api
```

Quy ước lưu trữ:
- `Diagrams.JsonData`, `Scenarios.ContentJson`, `Runs.EnvironmentParams`, `Runs.ResultJson` là cột `jsonb`.
  Giá trị ghi vào phải là JSON hợp lệ; chuỗi rỗng hoặc text thường sẽ bị PostgreSQL từ chối.
- PostgreSQL chuẩn hoá jsonb khi lưu (bỏ khoảng trắng, có thể đổi thứ tự key). Đừng so sánh chuỗi JSON đọc ra với chuỗi đã ghi.
- `CreatedAt` mặc định `now()` (timestamptz). Mọi `DateTime` ghi xuống phải là UTC (`DateTime.UtcNow`), Npgsql từ chối `DateTimeKind.Local`.


## Quick Commands

Tất cả commands được chạy từ folder solution (`src/backend/SystemDesignPlayground/`).

### Tạo Migration
```powershell
dotnet ef migrations add <MigrationName> `
  --project SystemDesign.Infrastructure `
  --startup-project SystemDesign.Api `
  --output-dir Persistence/Migrations
```

### Áp dụng Migration
```powershell
dotnet ef database update `
  --project SystemDesign.Infrastructure `
  --startup-project SystemDesign.Api
```

### Rollback Migration
```powershell
# Rollback về migration trước đó
dotnet ef database update <PreviousMigrationName> `
  --project SystemDesign.Infrastructure `
  --startup-project SystemDesign.Api
```

### Xóa Migration chưa apply
```powershell
dotnet ef migrations remove `
  --project SystemDesign.Infrastructure `
  --startup-project SystemDesign.Api
```

### List Migrations
```powershell
dotnet ef migrations list `
  --project SystemDesign.Infrastructure `
  --startup-project SystemDesign.Api
```

### Generate SQL Script
```powershell
# Tạo script cho tất cả migrations
dotnet ef migrations script `
  --project SystemDesign.Infrastructure `
  --startup-project SystemDesign.Api `
  --output migrations.sql `
  --idempotent

# Tạo script từ migration cụ thể
dotnet ef migrations script <FromMigration> <ToMigration> `
  --project SystemDesign.Infrastructure `
  --startup-project SystemDesign.Api `
  --output update.sql
```

## Tips

1. Luôn review code migration trước khi apply
2. Backup database trước khi apply migration lên production
3. Sử dụng `--idempotent` flag khi tạo SQL scripts cho production
4. Test migrations trên local/dev environment trước
5. Đặt tên migration có ý nghĩa: `AddUserTable`, `UpdateProductIndex`, etc.

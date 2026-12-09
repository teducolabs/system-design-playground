# Database Migrations Guide

## Current state

The database is PostgreSQL (provider `Npgsql.EntityFrameworkCore.PostgreSQL`). The schema is defined by a single
initial migration, `InitialPostgres`, in `Persistence/Migrations/`. The API applies pending migrations automatically
on startup (`Database.MigrateAsync()` in `Program.cs`) and seeds the admin user and roles (`AdminSeeder`), so for local
development you only need an empty database and a valid connection string.

Storage conventions:
- `Diagrams.JsonData` and `Scenarios.ContentJson` are `jsonb` columns.
  Values written must be valid JSON; PostgreSQL rejects empty strings or plain text.
- PostgreSQL normalizes jsonb on save (strips whitespace, may reorder keys). Do not compare the JSON string read back with the string written.
- `CreatedAt` defaults to `now()` (timestamptz). Every `DateTime` written must be UTC (`DateTime.UtcNow`); Npgsql rejects `DateTimeKind.Local`.

## Quick Commands

Run all commands from `src/backend/`. The helper functions in `src/backend/scripts/MigrationHelpers.ps1`
wrap the same commands.

### Create a Migration
```powershell
dotnet ef migrations add <MigrationName> `
  --project SystemDesign.Infrastructure `
  --startup-project SystemDesign.Api `
  --output-dir Persistence/Migrations
```

### Apply a Migration
```powershell
dotnet ef database update `
  --project SystemDesign.Infrastructure `
  --startup-project SystemDesign.Api
```

### Rollback Migration
```powershell
# Roll back to the previous migration
dotnet ef database update <PreviousMigrationName> `
  --project SystemDesign.Infrastructure `
  --startup-project SystemDesign.Api
```

### Remove an unapplied Migration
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
# Generate a script for all migrations
dotnet ef migrations script `
  --project SystemDesign.Infrastructure `
  --startup-project SystemDesign.Api `
  --output migrations.sql `
  --idempotent

# Generate a script from a specific migration
dotnet ef migrations script <FromMigration> <ToMigration> `
  --project SystemDesign.Infrastructure `
  --startup-project SystemDesign.Api `
  --output update.sql
```

## Tips

1. Always review migration code before applying
2. Back up the database before applying migrations to production
3. Use the `--idempotent` flag when generating SQL scripts for production
4. Test migrations in a local/dev environment first
5. Give migrations meaningful names: `AddUserTable`, `UpdateProductIndex`, etc.

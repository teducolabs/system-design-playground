# System Design Playground Project Standards
## Technologies & Languages
- Backend: .NET 10 (C# 14+), Minimal API.
- Frontend: React 19 (Functional Components, Hooks), TypeScript, Vite, React Flow, Zustand, Tailwind CSS (CDN).
- Database: PostgreSQL (Entity Framework Core + Npgsql, diagram content as jsonb).
## Backend Rules (.NET 10)
- Always use **Primary Constructors** for Dependency Injection.
- Use **Minimal API** mapped in extension methods; do not use Controllers.
- Apply **Clean Architecture**: Domain -> Application -> Infrastructure -> Api.
- Use the **Result Pattern** in services instead of throwing exceptions.
- Prefer `System.Text.Json` with the new .NET 10 features.
## Frontend Rules (React)
- Use Vite as the build tool.
- Always declare explicit Types/Interfaces for Props (with TS) or JSDoc.
- Complex UI components must be kept separate from React Flow logic.

# Authentication & Authorization

The API uses **ASP.NET Core Identity** (users and roles stored in PostgreSQL) and issues **JWT bearer tokens**.
There is no self-registration: accounts are created on the server. On startup `AdminSeeder` creates the
`Admin` and `User` roles and an admin account (see `SystemDesign.Infrastructure/Persistence/AdminSeeder.cs`).

## Configuration

`appsettings.json` → `JwtSettings`:

| Key | Meaning |
|---|---|
| `SecretKey` | HMAC signing key (at least 32 characters). **Override it per environment** – never ship the placeholder. |
| `Issuer` / `Audience` | Validated on every request. |
| `ExpirationMinutes` | Token lifetime (default 60). `ClockSkew` is zero, so tokens expire exactly on time. |

The API refuses to start if `SecretKey`, `Issuer` or `Audience` is missing.

## Endpoints

| Method | Route | Auth | Description |
|---|---|---|---|
| POST | `/api/auth/login` | – | `{ "email", "password" }` → `{ token, email, fullName, expiresAt }`. 5 failed attempts lock the account (Identity lockout). |
| GET | `/api/auth/me` | Bearer | Current user profile and roles. |
| POST | `/api/auth/validate` | – | `{ "token" }` → `{ isValid, userId, email }`. |

Token claims: `sub` (user id), `email`, `jti`, `iat`, plus one `role` claim per role.

Send the token on every protected call:

```http
GET /api/diagrams
Authorization: Bearer <token>
```

## Error responses

Unauthenticated requests get a JSON body instead of an empty 401:

```json
{ "statusCode": 401, "message": "Unauthorized access. Token is missing or invalid.", "timestamp": "..." }
```

An expired token additionally sets the response header `Token-Expired: true`.

## Ownership

`Diagram` implements `IOwnable` (`OwnerId` = the `sub` of its creator). Diagram endpoints read the user id from the
token and return `403 Forbidden` when it does not match `OwnerId`; the list endpoint only returns the caller's diagrams.

Policies registered in `Program.cs`:

| Policy | Rule |
|---|---|
| `OwnerOnly` | `OwnerAuthorizationHandler` – succeeds when the resource's `OwnerId` equals the caller's id. Use with `IAuthorizationService.AuthorizeAsync(user, resource, "OwnerOnly")`. |
| `AdminOnly` | Caller has the `Admin` role. |
| `AuthenticatedUser` | Any signed-in user. |

`/api/resources/*` (`ResourceAuthEndpoints.cs`, `resource-auth-tests.http`) is a small demo of these policies.

## Current coverage

| Area | Protected |
|---|---|
| `/api/diagrams/*` | Yes – authenticated + owner check |
| `/api/auth/me` | Yes |
| `/api/scenarios/*`, `/api/diagrams/{id}/scenarios` | **No** – no auth or owner check yet |
| `/api/ai/*` | **No** – anyone who can reach the API can spend OpenAI credits |

## Production checklist

- Set `JwtSettings:SecretKey` and `OpenAI:ApiKey` via environment variables or a secret store.
- Change the seeded admin password after the first deployment.
- Keep HTTPS on and restrict CORS origins (`Program.cs`) to the deployed frontend.

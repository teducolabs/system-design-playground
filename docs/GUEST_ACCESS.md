# Guest access, rate limits and privacy

SysLab has no accounts, sign-in or user table. Visitors are anonymous guests.

## Guest identity and storage consent

- The browser asks for consent before keeping anything (banner on every page until answered, `ConsentBanner.tsx`).
  SysLab sets no cookies; the question is about `localStorage`. Before an answer only the answer itself
  (`syslab.consent`) is ever written. **Accept** saves the guest id, draft and last-opened project; **This session
  only** keeps them in memory until the tab closes. Settings shows the choice and can change or withdraw it
  (withdrawing deletes every `syslab.*` key).

- When the playground is opened, the browser checks `localStorage` for `syslab.guestId`. If it is missing, it creates
  `guest-<random v4 UUID>` (`services/localStore.ts`). The home page only reads it and never creates one.
- Every API request sends it as `X-Guest-Id`. The API accepts only `guest-` followed by a non-empty UUID; anything
  else gets 400 (`SystemDesign.Api/Guests/GuestId.cs`).
- The guest id is stored as `Diagrams.OwnerId`. Every diagram and scenario query is filtered by it
  (`Application/Common/OwnedDiagrams.cs`). Another guest's diagram, or one of its versions, answers **404**, exactly
  like a missing one, so ids cannot be probed.
- The id is a bearer secret: whoever has it can open that guest's projects. 122 random bits make guessing
  impractical. It is never put in URLs, logged or returned by the API; logs and rate-limit keys use a SHA-256
  fingerprint.
- The editor reopens the project the guest had open last (`syslab.<guestId>.lastOpened`), or the local draft
  (`syslab.<guestId>.draft`, which stays in the browser).

## Anti-spam

| Layer | Limit | Where |
|---|---|---|
| Request body | 1 MB | Kestrel `MaxRequestBodySize` |
| Diagram JSON | 512 KB, 500 nodes, schema v2 | `DiagramContentValidator` |
| Text fields | Name 200, description 1000, version tag 50, change log 1000 | `TextLimits` |
| Projects per guest | 100 (not deleted) | `GuestQuotas` |
| Versions per project | 200 | `GuestQuotas` |
| Rate limits | Per hashed client IP **and** per hashed guest id, fixed windows | `RateLimiting/` |
| New guest ids per IP | 300 per day (stops rotating ids to get around the per-guest limits) | `RateLimiting:MaxGuestsPerIpPerDay` |

Default rate-limit policies (`RateLimiting:Policies` in `appsettings.json`, overridable with environment variables
such as `RateLimiting__Policies__create__PerGuest__PermitLimit`):

| Policy | Endpoints | Per IP | Per guest |
|---|---|---|---|
| `read` | GET | 1200 / min | 240 / min |
| `write` | PUT, DELETE | 600 / min | 60 / min |
| `create` | POST diagram, POST version | 300 / hour | 30 / hour |

IP limits are generous because a classroom or office often shares one public IP. Rejected requests get **429** with
a `Retry-After` header and a readable `error` message, which the frontend shows as a toast.

Counters live in **Redis in Production** (`RedisRateLimitStore`; `ConnectionStrings:Redis` is required there and the
API refuses to start without it) and **in memory locally** (`MemoryRateLimitStore`, used when no Redis connection
string is set outside Production; counters reset on restart).

If Redis is unreachable at runtime the limiter **fails open**: requests are served and a warning is logged, so a Redis
outage never takes the API down. The quotas and size limits above still apply.

The client IP comes from `X-Forwarded-For`, trusted only from loopback (nginx on the same host) and only the last hop
(`ForwardLimit = 1`). nginx must therefore pass the real visitor IP: with Cloudflare in front, nginx needs the
`real_ip` module set to Cloudflare's ranges with `real_ip_header CF-Connecting-IP` (the `trust_cloudflare_proxy`
vhost option), and `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`. Otherwise every visitor shares a
Cloudflare IP and the per-IP limits hit everyone at once.

## Data retention

`DataRetentionService` (hosted in the API) runs `DataRetentionCleaner` daily, starting 5 minutes after startup.
Each guest's last activity is kept in `GuestActivities` (written at most once per hour per guest), together with
`IsPersistent` from the `X-Guest-Persistent` header (`1` = accepted storage, `0` = this session only; missing counts
as `1`, so data is never removed early).

| Deleted (hard delete, versions go with their diagram) | After | Setting |
|---|---|---|
| Diagrams of "this session only" guests | 7 days without activity | `DataRetention:SessionGuestDays` |
| Diagrams of guests who accepted storage | 365 days without activity | `DataRetention:InactiveGuestDays` |
| Diagrams without any activity record (older data) | 365 days since last change | `DataRetention:InactiveGuestDays` |
| Soft-deleted diagrams | 30 days after deletion | `DataRetention:PurgeDeletedAfterDays` |

`DataRetention:Enabled`, `IntervalHours` and `InitialDelaySeconds` control the job. The home page FAQ tells visitors
about these periods; keep it in step when they change.

## Errors

Handlers do not catch exceptions. An unexpected error (database down, bug) is logged in full by the exception
handler middleware, and the client gets `500 {"error": "Something went wrong on our side…", "traceId": "…"}`. The
trace id matches the log entry. Malformed or oversized requests keep their 4xx status with a generic message. Client
responses never contain exception text, SQL or stack traces.

## What is stored

| Stored | Not stored |
|---|---|
| Diagrams and versions (names, descriptions, content) with `OwnerId` = guest id | Names, emails, passwords, accounts |
| Created / updated timestamps | Raw IP addresses (Redis keys hold a hash and expire within 48 hours) |
| | Cookies, analytics, tracking |

nginx logs for both SysLab vhosts are anonymized (`anonymize_logs: true` in `server-infrastructure-iac`): access
logs keep only the /24 (IPv4) or /48 (IPv6) network, the path without query string and no referrer. They live in
`/var/log/nginx/sites/<site>/` and are kept 14 days (`log_retention_days`). Error logs cannot be reformatted by nginx
and contain the client IP, so they get the same 14-day retention.

## CORS and headers

CORS allows only `Cors:AllowedOrigins`, the methods `GET POST PUT DELETE` and the headers `Content-Type` and
`X-Guest-Id`, without credentials, and exposes `Retry-After`. Every response sets `X-Content-Type-Options: nosniff`
and `Referrer-Policy: no-referrer`.

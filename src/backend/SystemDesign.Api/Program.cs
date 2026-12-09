using System.Text.Json.Serialization;
using Microsoft.AspNetCore.HttpOverrides;
using SystemDesign.Api.Endpoints;
using SystemDesign.Api.Guests;
using SystemDesign.Api.RateLimiting;
using SystemDesign.Application;
using SystemDesign.Infrastructure.Persistence;
using Scalar.AspNetCore;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.
builder.Services.AddApplication();
builder.Services.AddPersistence(builder.Configuration);

// Requests carry at most one diagram (JSON content is capped at 512 KB by the validator)
builder.WebHost.ConfigureKestrel(options => options.Limits.MaxRequestBodySize = 1024 * 1024);

// nginx on the same host proxies to Kestrel: take the client IP from X-Forwarded-For (trusted from loopback only,
// the default KnownProxies), so rate limits apply per real client and not to nginx itself
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.ForwardLimit = 1;
});

// Rate limiting per IP and per guest id: Redis in Production (ConnectionStrings:Redis, required there),
// in-memory counters locally when no Redis connection string is set
builder.Services.AddGuestRateLimiting(builder.Configuration, builder.Environment);

// Configure JSON serialization for enums
builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter());
});

// Configure OpenAPI (Swagger) for .NET 10
builder.Services.AddOpenApi();

// Configure CORS. Origins come from Cors:AllowedOrigins (comma-separated), overridable per environment
// with the Cors__AllowedOrigins environment variable.
var corsOrigins = (builder.Configuration["Cors:AllowedOrigins"] ?? string.Empty)
    .Split([',', ';'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
if (corsOrigins.Length == 0)
    throw new InvalidOperationException("Cors:AllowedOrigins is not configured");

builder.Services.AddCors(options =>
{
    options.AddDefaultPolicy(policy =>
    {
        policy.WithOrigins(corsOrigins)
              .WithMethods("GET", "POST", "PUT", "DELETE")
              .WithHeaders("Content-Type", GuestId.HeaderName)
              .WithExposedHeaders("Retry-After");
    });
});

var app = builder.Build();

// Apply pending EF Core migrations on startup
using (var scope = app.Services.CreateScope())
{
    var services = scope.ServiceProvider;
    
    try
    {
        var dbContext = services.GetRequiredService<ApplicationDbContext>();
        await dbContext.Database.MigrateAsync();
    }
    catch (Exception ex)
    {
        var logger = services.GetRequiredService<ILogger<Program>>();
        logger.LogError(ex, "An error occurred while initializing the database");
    }
}

// Configure the HTTP request pipeline.
app.UseForwardedHeaders();

app.Use(async (context, next) =>
{
    context.Response.Headers.XContentTypeOptions = "nosniff";
    context.Response.Headers["Referrer-Policy"] = "no-referrer";
    await next();
});

app.UseCors(); // Enable CORS for all environments

if (app.Environment.IsDevelopment())
{
    // Use the OpenAPI UI (Swagger UI in .NET 10)
    app.MapOpenApi();
    
    // Add Scalar UI (a more modern replacement for SwaggerUI)
    app.MapScalarApiReference();
}

app.UseHttpsRedirection();

// Liveness probe for deploys and monitoring
app.MapGet("/health", () => Results.Ok(new { Status = "Healthy" }))
    .ExcludeFromDescription();

// Map all endpoints. There are no accounts: each request identifies an anonymous guest with X-Guest-Id,
// and every endpoint is rate limited per IP and per guest (Redis).
app.MapDiagramEndpoints();
app.MapScenarioEndpoints();

app.Run();

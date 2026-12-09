using System.Text;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.IdentityModel.Tokens;
using SystemDesign.Api.Endpoints;
using SystemDesign.Api.Middleware;
using SystemDesign.Application;
using SystemDesign.Infrastructure;
using SystemDesign.Infrastructure.Persistence;
using Scalar.AspNetCore;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.
builder.Services.AddApplication();
builder.Services.AddInfrastructure();
builder.Services.AddPersistence(builder.Configuration);

// Configure JWT authentication
var jwtSettings = builder.Configuration.GetSection("JwtSettings");
var secretKey = jwtSettings["SecretKey"] 
    ?? throw new InvalidOperationException("JWT SecretKey is not configured");
if (!builder.Environment.IsDevelopment() && (secretKey.StartsWith('[') || secretKey.Length < 32))
    throw new InvalidOperationException("JwtSettings:SecretKey must be set to a real key (>= 32 chars) outside Development");
var issuer = jwtSettings["Issuer"]
    ?? throw new InvalidOperationException("JWT Issuer is not configured");
var audience = jwtSettings["Audience"] 
    ?? throw new InvalidOperationException("JWT Audience is not configured");

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
    options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
})
.AddJwtBearer(options =>
{
    options.TokenValidationParameters = new TokenValidationParameters
    {
        ValidateIssuer = true,
        ValidateAudience = true,
        ValidateLifetime = true,
        ValidateIssuerSigningKey = true,
        ValidIssuer = issuer,
        ValidAudience = audience,
        IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secretKey)),
        ClockSkew = TimeSpan.Zero // No clock skew tolerance for expired tokens
    };

    // Custom response for JWT validation errors
    options.Events = new JwtBearerEvents
    {
        OnAuthenticationFailed = context =>
        {
            if (context.Exception is SecurityTokenExpiredException)
            {
                context.Response.Headers.Append("Token-Expired", "true");
            }
            return Task.CompletedTask;
        },
        OnChallenge = context =>
        {
            // Skip default behavior so the middleware handles it
            context.HandleResponse();
            context.Response.StatusCode = StatusCodes.Status401Unauthorized;
            context.Response.ContentType = "application/json";
            
            var result = System.Text.Json.JsonSerializer.Serialize(new
            {
                StatusCode = 401,
                Message = context.ErrorDescription ?? "Unauthorized access. Token is missing or invalid.",
                Timestamp = DateTime.UtcNow
            });
            
            return context.Response.WriteAsync(result);
        }
    };
});

// Configure authorization policies
builder.Services.AddAuthorization(options =>
{
    // Policy that checks whether the user is the Owner of the resource
    options.AddPolicy("OwnerOnly", policy => 
        policy.Requirements.Add(new SystemDesign.Api.Auth.Requirements.OwnerRequirement()));
    
    // Policy for Admin role
    options.AddPolicy("AdminOnly", policy => 
        policy.RequireRole("Admin"));
    
    // Policy for authenticated users
    options.AddPolicy("AuthenticatedUser", policy => 
        policy.RequireAuthenticatedUser());
});

// Register Authorization Handlers
builder.Services.AddSingleton<Microsoft.AspNetCore.Authorization.IAuthorizationHandler, 
    SystemDesign.Api.Auth.Handlers.OwnerAuthorizationHandler>();

// Register JWT Token Service
builder.Services.AddSingleton<SystemDesign.Api.Auth.JwtTokenService>();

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
              .AllowAnyMethod()
              .AllowAnyHeader()
              .AllowCredentials();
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
app.UseCors(); // Enable CORS for all environments

if (app.Environment.IsDevelopment())
{
    // Use the OpenAPI UI (Swagger UI in .NET 10)
    app.MapOpenApi();
    
    // Add Scalar UI (a more modern replacement for SwaggerUI)
    app.MapScalarApiReference();
}

app.UseHttpsRedirection();

// Middleware that handles 401 Unauthorized responses
app.UseUnauthorizedResponse();

// Authentication & Authorization - order matters!
app.UseAuthentication();
app.UseAuthorization();

// Liveness probe for deploys and monitoring
app.MapGet("/health", () => Results.Ok(new { Status = "Healthy" }))
    .AllowAnonymous()
    .ExcludeFromDescription();

// Map all endpoints
app.MapAuthEndpoints();
app.MapResourceAuthEndpoints();
app.MapDiagramEndpoints();
app.MapScenarioEndpoints();

app.Run();
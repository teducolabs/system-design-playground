using SystemDesign.Application.Features.AI;
using SystemDesign.Domain;
using SystemDesign.Domain.Models;

namespace SystemDesign.Api.Endpoints;

/// <summary>
/// Extension methods to map AI endpoints
/// </summary>
public static class AIEndpoints
{
    public static IEndpointRouteBuilder MapAIEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/ai")
            .WithTags("AI");

        // GET /api/ai/test - Test the AI service with a question about .NET backend
        group.MapGet("/test", async (
            string? question,
            IAIService aiService,
            CancellationToken ct) =>
        {
            var userQuestion = question ?? "What are the benefits of using .NET 10 for backend development?";
            
            var systemPrompt = "You are an expert .NET backend developer. Provide clear, concise answers about .NET development.";
            
            var response = await aiService.GenerateResponseAsync(
                systemPrompt,
                userQuestion,
                ct);

            return Results.Ok(new
            {
                Question = userQuestion,
                Answer = response,
                Timestamp = DateTime.UtcNow
            });
        })
        .WithName("TestAI")
        .WithSummary("Test the AI service with a question about .NET backend")
        .WithDescription("Send a question (via the 'question' query param) and get an AI answer about .NET backend");

        // POST /api/ai/chat - Chat with custom system and user prompts
        group.MapPost("/chat", async (
            ChatRequest request,
            IAIService aiService,
            CancellationToken ct) =>
        {
            var response = await aiService.GenerateResponseAsync(
                request.SystemPrompt ?? "You are a helpful assistant.",
                request.UserPrompt,
                ct);

            return Results.Ok(new ChatResponse(
                request.UserPrompt,
                response,
                DateTime.UtcNow
            ));
        })
        .WithName("ChatAI")
        .WithSummary("Chat with the AI using custom prompts");

        // POST /api/ai/analyze-architecture - Analyze the system architecture
        group.MapPost("/analyze-architecture", async (
            DiagramContent diagramData,
            ArchitectureAnalysisService analysisService,
            CancellationToken ct) =>
        {
            var analysis = await analysisService.AnalyzeArchitectureAsync(diagramData, ct);
            
            return Results.Ok(new
            {
                Analysis = analysis,
                Timestamp = DateTime.UtcNow
            });
        })
        .WithName("AnalyzeArchitecture")
        .WithSummary("Analyze the system architecture with AI")
        .WithDescription("Send DiagramContent (nodes + edges) to get an AI review and recommendations");

        // POST /api/ai/suggest-performance - Suggest performance improvements
        group.MapPost("/suggest-performance", async (
            DiagramContent diagramData,
            ArchitectureAnalysisService analysisService,
            CancellationToken ct) =>
        {
            var suggestions = await analysisService.SuggestPerformanceImprovementsAsync(diagramData, ct);
            
            return Results.Ok(new
            {
                Suggestions = suggestions,
                Timestamp = DateTime.UtcNow
            });
        })
        .WithName("SuggestPerformance")
        .WithSummary("Suggest performance improvements for the system");

        // POST /api/ai/detect-security-issues - Detect security issues
        group.MapPost("/detect-security-issues", async (
            DiagramContent diagramData,
            ArchitectureAnalysisService analysisService,
            CancellationToken ct) =>
        {
            var securityReport = await analysisService.DetectSecurityIssuesAsync(diagramData, ct);
            
            return Results.Ok(new
            {
                SecurityReport = securityReport,
                Timestamp = DateTime.UtcNow
            });
        })
        .WithName("DetectSecurityIssues")
        .WithSummary("Detect potential security issues");

        // POST /api/ai/generate-documentation - Generate architecture documentation
        group.MapPost("/generate-documentation", async (
            ArchitectureDocumentationRequest request,
            ArchitectureAnalysisService analysisService,
            CancellationToken ct) =>
        {
            var documentation = await analysisService.GenerateArchitectureDocumentationAsync(
                request.DiagramData,
                request.ProjectName,
                ct);
            
            return Results.Ok(new
            {
                Documentation = documentation,
                ProjectName = request.ProjectName,
                Timestamp = DateTime.UtcNow
            });
        })
        .WithName("GenerateDocumentation")
        .WithSummary("Generate detailed architecture documentation");

        // POST /api/ai/compare-patterns - Compare with design patterns
        group.MapPost("/compare-patterns", async (
            DiagramContent diagramData,
            ArchitectureAnalysisService analysisService,
            CancellationToken ct) =>
        {
            var comparison = await analysisService.CompareWithDesignPatternsAsync(diagramData, ct);
            
            return Results.Ok(new
            {
                Comparison = comparison,
                Timestamp = DateTime.UtcNow
            });
        })
        .WithName("ComparePatterns")
        .WithSummary("Compare the architecture with common design patterns");

        // POST /api/ai/estimate-cost - Estimate operating cost
        group.MapPost("/estimate-cost", async (
            CostEstimationRequest request,
            ArchitectureAnalysisService analysisService,
            CancellationToken ct) =>
        {
            var estimate = await analysisService.EstimateOperationalCostAsync(
                request.DiagramData,
                request.ExpectedTrafficPerDay,
                ct);
            
            return Results.Ok(new
            {
                CostEstimate = estimate,
                ExpectedTrafficPerDay = request.ExpectedTrafficPerDay,
                Timestamp = DateTime.UtcNow
            });
        })
        .WithName("EstimateCost")
        .WithSummary("Estimate the system's operating cost");

        return app;
    }
}

/// <summary>
/// Request model for chat endpoint
/// </summary>
public record ChatRequest(
    string UserPrompt,
    string? SystemPrompt = null
);

/// <summary>
/// Response model for chat endpoint
/// </summary>
public record ChatResponse(
    string Question,
    string Answer,
    DateTime Timestamp
);

/// <summary>
/// Request model for architecture documentation
/// </summary>
public record ArchitectureDocumentationRequest(
    DiagramContent DiagramData,
    string ProjectName
);

/// <summary>
/// Request model for cost estimation
/// </summary>
public record CostEstimationRequest(
    DiagramContent DiagramData,
    int ExpectedTrafficPerDay
);

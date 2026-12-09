using SystemDesign.Application.Services;
using SystemDesign.Domain;
using SystemDesign.Domain.Models;

namespace SystemDesign.Application.Features.AI;

/// <summary>
/// Service that produces AI analyses of a system architecture
/// </summary>
public class ArchitectureAnalysisService(IAIService aiService, PromptBuilder promptBuilder)
{
    /// <summary>
    /// Analyze the system architecture and give recommendations
    /// </summary>
    public async Task<string> AnalyzeArchitectureAsync(
        DiagramContent diagramData,
        CancellationToken cancellationToken = default)
    {
        // 1. Build the prompt from the diagram
        var systemDescription = promptBuilder.BuildFromDiagram(diagramData);

        // 2. Create the system prompt for the AI
        var systemPrompt = @"You are a professional system architect with many years of experience.
                                Your task is to analyze the described system architecture and provide:
                                1. An overall assessment of the architecture
                                2. Strengths of the current design
                                3. Potential issues or bottlenecks
                                4. Concrete improvement recommendations
                                5. Best practices to apply

                                Answer in English, clearly and in a structured way.";

        // 3. Call the AI service
        var analysis = await aiService.GenerateResponseAsync(
            systemPrompt,
            systemDescription,
            cancellationToken
        );

        return analysis;
    }

    /// <summary>
    /// Suggest performance improvements for the system
    /// </summary>
    public async Task<string> SuggestPerformanceImprovementsAsync(
        DiagramContent diagramData,
        CancellationToken cancellationToken = default)
    {
        var systemDescription = promptBuilder.BuildFromDiagram(diagramData);

        var systemPrompt = @"You are an expert in performance optimization for distributed systems.
                                Analyze the architecture and give concrete recommendations to:
                                1. Reduce latency
                                2. Increase throughput
                                3. Improve scalability
                                4. Optimize resource usage
                                5. Increase reliability

                                Each recommendation should include:
                                - The current problem
                                - The proposed solution
                                - Expected benefits
                                - Trade-offs (if any)

                                Answer in English.";

        var suggestions = await aiService.GenerateResponseAsync(
            systemPrompt,
            systemDescription,
            cancellationToken
        );

        return suggestions;
    }

    /// <summary>
    /// Detect potential security issues
    /// </summary>
    public async Task<string> DetectSecurityIssuesAsync(
        DiagramContent diagramData,
        CancellationToken cancellationToken = default)
    {
        var systemDescription = promptBuilder.BuildFromDiagram(diagramData);

        var systemPrompt = @"You are a system security expert.
                            Analyze the architecture and identify:
                            1. Potential security vulnerabilities
                            2. Weaknesses in authentication/authorization
                            3. Data security risks
                            4. Network security issues
                            5. Compliance concerns

                            For each issue, provide:
                            - Severity (Critical/High/Medium/Low)
                            - Impact if exploited
                            - Remediation
                            - Best practices to apply

                            Answer in English.";

        var securityReport = await aiService.GenerateResponseAsync(
            systemPrompt,
            systemDescription,
            cancellationToken
        );

        return securityReport;
    }

    /// <summary>
    /// Generate detailed architecture documentation
    /// </summary>
    public async Task<string> GenerateArchitectureDocumentationAsync(
        DiagramContent diagramData,
        string projectName,
        CancellationToken cancellationToken = default)
    {
        var systemDescription = promptBuilder.BuildFromDiagram(diagramData);

        var systemPrompt = $@"You are a professional technical writer.
                            Create detailed architecture documentation for the project ""{projectName}"" covering:

                            1. Executive Summary
                            2. System Overview
                            3. Architecture Design
                               - Components Description
                               - Data Flow
                               - Communication Protocols
                            4. Technical Specifications
                            5. Scalability Strategy
                            6. Security Considerations
                            7. Deployment Architecture
                            8. Monitoring & Observability
                            9. Future Enhancements

                            Use Markdown format. Answer in English.";

        var documentation = await aiService.GenerateResponseAsync(
            systemPrompt,
            systemDescription,
            cancellationToken
        );

        return documentation;
    }

    /// <summary>
    /// Compare with common patterns
    /// </summary>
    public async Task<string> CompareWithDesignPatternsAsync(
        DiagramContent diagramData,
        CancellationToken cancellationToken = default)
    {
        var systemDescription = promptBuilder.BuildFromDiagram(diagramData);

        var systemPrompt = @"You are an expert in software architecture patterns.
                            Analyze the current architecture and:

                            1. Identify which patterns are in use (if any)
                               - Microservices
                               - Event-Driven
                               - Layered Architecture
                               - CQRS
                               - Saga Pattern
                               - etc.

                            2. Compare against that pattern's best practices

                            3. Suggest better-suited patterns (if needed)

                            4. Give concrete examples of how to apply them

                            Answer in English, with code examples if needed.";

        var comparison = await aiService.GenerateResponseAsync(
            systemPrompt,
            systemDescription,
            cancellationToken
        );

        return comparison;
    }

    /// <summary>
    /// Estimate operating cost
    /// </summary>
    public async Task<string> EstimateOperationalCostAsync(
        DiagramContent diagramData,
        int expectedTrafficPerDay,
        CancellationToken cancellationToken = default)
    {
        var systemDescription = promptBuilder.BuildFromDiagram(diagramData);

        var systemPrompt = $@"You are an expert in cloud cost optimization.
                            Based on the architecture and an estimated traffic of {expectedTrafficPerDay:N0} requests/day:

                            1. Estimate the monthly operating cost:
                               - Compute costs
                               - Storage costs
                               - Network costs
                               - Database costs
                               - Managed services costs

                            2. Recommend cost optimizations:
                               - Reserved instances
                               - Auto-scaling strategies
                               - Resource right-sizing
                               - Caching strategies

                            3. Cost breakdown by component

                            4. ROI and cost-benefit analysis

                            Provide concrete estimated figures. Answer in English.";

        var costEstimate = await aiService.GenerateResponseAsync(
            systemPrompt,
            systemDescription,
            cancellationToken
        );

        return costEstimate;
    }
}

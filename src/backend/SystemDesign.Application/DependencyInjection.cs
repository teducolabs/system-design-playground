using Microsoft.Extensions.DependencyInjection;
using SystemDesign.Application.Features.AI;
using SystemDesign.Application.Services;

namespace SystemDesign.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        // Register MediatR
        services.AddMediatR(cfg => cfg.RegisterServicesFromAssembly(typeof(DependencyInjection).Assembly));
        
        // Simulation, metrics and version comparison run in the browser (Web Worker);
        // the backend only stores diagrams and builds AI prompts.
        // Register AI services
        services.AddScoped<PromptBuilder>();
        services.AddScoped<ArchitectureAnalysisService>();

        return services;
    }
}

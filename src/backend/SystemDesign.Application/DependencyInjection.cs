using Microsoft.Extensions.DependencyInjection;
using SystemDesign.Application.Features.AI;
using SystemDesign.Application.Services;

namespace SystemDesign.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        // Đăng ký MediatR
        services.AddMediatR(cfg => cfg.RegisterServicesFromAssembly(typeof(DependencyInjection).Assembly));
        
        // Mô phỏng, tính số liệu và so sánh phiên bản chạy ở trình duyệt (Web Worker);
        // backend chỉ lưu sơ đồ và dựng prompt cho AI.
        // Đăng ký AI Services
        services.AddScoped<PromptBuilder>();
        services.AddScoped<ArchitectureAnalysisService>();

        return services;
    }
}

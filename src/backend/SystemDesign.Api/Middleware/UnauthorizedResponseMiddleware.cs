namespace SystemDesign.Api.Middleware;

/// <summary>
/// Middleware that handles 401 Unauthorized and returns a standard JSON response
/// </summary>
public class UnauthorizedResponseMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context)
    {
        await next(context);

        // Check whether the response is 401 Unauthorized
        if (context.Response.StatusCode == StatusCodes.Status401Unauthorized 
            && !context.Response.HasStarted)
        {
            context.Response.ContentType = "application/json";

            var response = new
            {
                StatusCode = 401,
                Message = "Unauthorized access. Please provide a valid authentication token.",
                Timestamp = DateTime.UtcNow,
                Path = context.Request.Path.ToString()
            };

            await context.Response.WriteAsJsonAsync(response);
        }
    }
}

/// <summary>
/// Extension method to register the middleware
/// </summary>
public static class UnauthorizedResponseMiddlewareExtensions
{
    public static IApplicationBuilder UseUnauthorizedResponse(this IApplicationBuilder builder)
    {
        return builder.UseMiddleware<UnauthorizedResponseMiddleware>();
    }
}

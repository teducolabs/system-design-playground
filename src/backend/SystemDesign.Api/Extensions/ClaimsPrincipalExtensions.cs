using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;

namespace SystemDesign.Api.Extensions;

/// <summary>
/// Extension methods for ClaimsPrincipal
/// </summary>
public static class ClaimsPrincipalExtensions
{
    /// <summary>
    /// Get the user ID from JWT claims
    /// Tries the "sub" claim (JwtRegisteredClaimNames.Sub) or NameIdentifier
    /// </summary>
    public static string? GetUserId(this ClaimsPrincipal user)
    {
        // Try the "sub" claim (standard JWT claim)
        var userId = user.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
        
        // Fallback: try NameIdentifier if there is no "sub"
        if (string.IsNullOrEmpty(userId))
        {
            userId = user.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        }
        
        return userId;
    }

    /// <summary>
    /// Get the email from JWT claims
    /// </summary>
    public static string? GetUserEmail(this ClaimsPrincipal user)
    {
        return user.FindFirst(JwtRegisteredClaimNames.Email)?.Value 
            ?? user.FindFirst(ClaimTypes.Email)?.Value;
    }

    /// <summary>
    /// Get the list of roles from JWT claims
    /// </summary>
    public static IEnumerable<string> GetUserRoles(this ClaimsPrincipal user)
    {
        return user.FindAll(ClaimTypes.Role).Select(c => c.Value);
    }

    /// <summary>
    /// Check whether the user has a specific role
    /// </summary>
    public static bool HasRole(this ClaimsPrincipal user, string role)
    {
        return user.IsInRole(role);
    }
}

using Microsoft.AspNetCore.Authorization;
using System.Security.Claims;
using SystemDesign.Domain.Entities;

namespace SystemDesign.Api.Auth.Handlers;

/// <summary>
/// Handler that checks whether the user is the Owner of the resource
/// The resource must implement the IOwnable interface
/// </summary>
public class OwnerAuthorizationHandler : AuthorizationHandler<Requirements.OwnerRequirement, IOwnable>
{
    protected override Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        Requirements.OwnerRequirement requirement,
        IOwnable resource)
    {
        // Get userId from claims
        var userId = context.User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                  ?? context.User.FindFirst("sub")?.Value;

        if (string.IsNullOrEmpty(userId))
        {
            return Task.CompletedTask; // Fail - no userId
        }

        // Check whether the user is the owner
        if (resource.OwnerId == userId)
        {
            context.Succeed(requirement);
        }

        return Task.CompletedTask;
    }
}
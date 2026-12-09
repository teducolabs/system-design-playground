using Microsoft.AspNetCore.Authorization;

namespace SystemDesign.Api.Auth.Requirements;

/// <summary>
/// Requirement that checks whether the user is the Owner of the resource
/// </summary>
public class OwnerRequirement : IAuthorizationRequirement
{
    public OwnerRequirement()
    {
    }
}

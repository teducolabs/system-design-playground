namespace SystemDesign.Application.Common;

/// <summary>
/// Length checks for text fields, matching the database column sizes, so oversized input gets a clear
/// 400 instead of a database error.
/// </summary>
public static class TextLimits
{
    public const int Name = 200;
    public const int Description = 1000;
    public const int VersionTag = 50;
    public const int ChangeLog = 1000;

    /// <summary>Returns null if every field fits, otherwise an error message</summary>
    public static string? Check(params (string Field, string? Value, int Max, bool Required)[] fields)
    {
        foreach (var (field, value, max, required) in fields)
        {
            if (required && string.IsNullOrWhiteSpace(value))
                return $"{field} is required";
            if (value is not null && value.Length > max)
                return $"{field} can be at most {max} characters";
        }
        return null;
    }
}

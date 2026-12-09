namespace SystemDesign.Api.Retention;

/// <summary>"DataRetention" configuration section: how long abandoned guest data is kept</summary>
public sealed class DataRetentionOptions
{
    public const string SectionName = "DataRetention";

    public bool Enabled { get; set; } = true;

    /// <summary>Delete the data of "this session only" guests not seen for this many days</summary>
    public int SessionGuestDays { get; set; } = 7;

    /// <summary>Delete the data of guests who accepted storage but have not been seen for this many days</summary>
    public int InactiveGuestDays { get; set; } = 365;

    /// <summary>Permanently remove projects this many days after they were deleted</summary>
    public int PurgeDeletedAfterDays { get; set; } = 30;

    /// <summary>Hours between cleanup runs</summary>
    public int IntervalHours { get; set; } = 24;

    /// <summary>Seconds after startup before the first run (lets the app warm up and migrations finish)</summary>
    public int InitialDelaySeconds { get; set; } = 300;
}

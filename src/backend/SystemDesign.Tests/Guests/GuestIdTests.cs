using FluentAssertions;
using SystemDesign.Api.Guests;

namespace SystemDesign.Tests.Guests;

public class GuestIdTests
{
    [Theory]
    [InlineData("guest-3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b")]
    [InlineData("guest-3F2B8C1E-9A4D-4E6F-8B2A-1C3D5E7F9A0B")]
    public void Accepts_guest_prefix_with_uuid_and_normalizes_it(string value) =>
        GuestId.Parse(value).Should().Be("guest-3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b");

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b")]
    [InlineData("guest-")]
    [InlineData("guest-00000000-0000-0000-0000-000000000000")]
    [InlineData("guest-not-a-uuid")]
    [InlineData("guest-3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b' OR 1=1 --")]
    public void Rejects_anything_else(string? value) =>
        GuestId.Parse(value).Should().BeNull();

    [Fact]
    public void Fingerprint_is_stable_and_does_not_contain_the_id()
    {
        const string id = "guest-3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b";
        GuestId.Fingerprint(id).Should().Be(GuestId.Fingerprint(id)).And.HaveLength(16).And.NotContain("3f2b8c1e");
    }
}

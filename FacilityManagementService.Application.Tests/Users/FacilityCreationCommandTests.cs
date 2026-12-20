using FacilityManagementService.Application.Messaging;
using FacilityManagementService.Application.Users;
using FacilityManagementService.Domain.Users;

namespace FacilityManagementService.Application.Tests.Users;

public sealed class FacilityCreationCommandTests
{
    private readonly FakeUserRepository _users = new();

    [Fact]
    public async Task GrantFacilityCreation_allows_the_user_to_create_facilities()
    {
        var user = User.Register("Alice", "mock", "alice");
        _users.Add(user);

        await new GrantFacilityCreationHandler(_users).HandleAsync(
            new GrantFacilityCreation(user.Id),
            TestContext.Current.CancellationToken);

        Assert.True(user.CanCreateFacilities);
    }

    [Fact]
    public async Task RevokeFacilityCreation_stops_the_user_from_creating_facilities()
    {
        var user = User.Register("Alice", "mock", "alice");
        user.GrantFacilityCreation();
        _users.Add(user);

        await new RevokeFacilityCreationHandler(_users).HandleAsync(
            new RevokeFacilityCreation(user.Id),
            TestContext.Current.CancellationToken);

        Assert.False(user.CanCreateFacilities);
    }

    [Fact]
    public async Task Both_throw_not_found_for_an_unknown_user()
    {
        var unknown = UserId.New();

        await Assert.ThrowsAsync<NotFoundException>(() => new GrantFacilityCreationHandler(_users).HandleAsync(
            new GrantFacilityCreation(unknown),
            TestContext.Current.CancellationToken));
        await Assert.ThrowsAsync<NotFoundException>(() => new RevokeFacilityCreationHandler(_users).HandleAsync(
            new RevokeFacilityCreation(unknown),
            TestContext.Current.CancellationToken));
    }
}

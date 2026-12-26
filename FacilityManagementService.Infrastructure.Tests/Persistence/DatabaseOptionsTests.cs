using FacilityManagementService.Infrastructure.Persistence;
using Microsoft.Data.SqlClient;

namespace FacilityManagementService.Infrastructure.Tests.Persistence;

public sealed class DatabaseOptionsTests
{
    [Fact]
    public void Password_authentication_adds_the_user_and_password_to_the_connection_string()
    {
        var options = new DatabaseOptions
        {
            ConnectionString = "Server=localhost,1433;Database=FacilityManagement;Encrypt=True",
            Authentication = DatabaseAuthentication.Password,
            User = "sa",
            Password = "p;ss=word",
        };

        var builder = new SqlConnectionStringBuilder(options.BuildConnectionString());

        Assert.Equal("localhost,1433", builder.DataSource);
        Assert.Equal("FacilityManagement", builder.InitialCatalog);
        Assert.Equal(SqlConnectionEncryptOption.Mandatory, builder.Encrypt);
        Assert.Equal("sa", builder.UserID);
        Assert.Equal("p;ss=word", builder.Password);
    }

    [Fact]
    public void Managed_identity_authentication_adds_the_client_id_and_no_password_to_the_connection_string()
    {
        var clientId = Guid.NewGuid();
        var options = new DatabaseOptions
        {
            ConnectionString = "Server=tcp:sql.example.com,1433;Database=FacilityManagement;Encrypt=True",
            Authentication = DatabaseAuthentication.ManagedIdentity,
            ClientId = clientId,
        };

        var builder = new SqlConnectionStringBuilder(options.BuildConnectionString());

        Assert.Equal("tcp:sql.example.com,1433", builder.DataSource);
        Assert.Equal("FacilityManagement", builder.InitialCatalog);
        Assert.Equal(SqlAuthenticationMethod.ActiveDirectoryManagedIdentity, builder.Authentication);
        Assert.Equal(clientId.ToString(), builder.UserID);
        Assert.False(builder.ShouldSerialize("Password"));
    }

    [Fact]
    public void An_unsupported_authentication_is_rejected()
    {
        var options = new DatabaseOptions { ConnectionString = "Server=localhost" };

        Assert.Throws<InvalidOperationException>(() => options.BuildConnectionString());
    }
}

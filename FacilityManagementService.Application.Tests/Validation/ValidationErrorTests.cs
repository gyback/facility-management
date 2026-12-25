using FacilityManagementService.Application.Validation;

namespace FacilityManagementService.Application.Tests.Validation;

public sealed class ValidationErrorTests
{
    [Fact]
    public void Required_has_no_parameters()
    {
        var error = ValidationError.Required("Name");

        Assert.Equal(new ValidationError("Name", "required", "Is required."), error);
    }

    [Fact]
    public void Too_long_carries_the_maximum_length()
    {
        var error = ValidationError.TooLong("Body", 4000);

        Assert.Equal("Body", error.PropertyName);
        Assert.Equal("too-long", error.Code);
        Assert.Equal("Must be at most 4000 characters.", error.Message);
        Assert.Equal(new Dictionary<string, object> { ["maxLength"] = 4000 }, error.Parameters);
    }

    [Fact]
    public void Out_of_range_carries_the_minimum_and_maximum()
    {
        var error = ValidationError.OutOfRange("Capacity", 1, 100);

        Assert.Equal("out-of-range", error.Code);
        Assert.Equal("Must be between 1 and 100.", error.Message);
        Assert.Equal(new Dictionary<string, object> { ["minimum"] = 1, ["maximum"] = 100 }, error.Parameters);
    }

    [Fact]
    public void Date_out_of_range_carries_the_first_and_last_date()
    {
        var first = new DateOnly(2027, 7, 11);
        var last = new DateOnly(2028, 7, 10);

        var error = ValidationError.DateOutOfRange("Departure", first, last);

        Assert.Equal("date-out-of-range", error.Code);
        Assert.Equal("Must be between 2027-07-11 and 2028-07-10.", error.Message);
        Assert.Equal(new Dictionary<string, object> { ["minimum"] = first, ["maximum"] = last }, error.Parameters);
    }

    [Fact]
    public void Unknown_value_has_no_parameters()
    {
        var error = ValidationError.UnknownValue("Role");

        Assert.Equal(new ValidationError("Role", "unknown-value", "Is not one of the allowed values."), error);
    }

    [Fact]
    public void Must_be_after_carries_the_other_propertys_wire_name()
    {
        var error = ValidationError.MustBeAfter("To", "From");

        Assert.Equal("must-be-after", error.Code);
        Assert.Equal("Must be after from.", error.Message);
        Assert.Equal(new Dictionary<string, object> { ["otherProperty"] = "from" }, error.Parameters);
    }

    [Fact]
    public void All_holds_every_shared_code() =>
        Assert.Equal(
            ["date-out-of-range", "must-be-after", "out-of-range", "required", "too-long", "unknown-value"],
            ValidationCodes.All.Order());
}

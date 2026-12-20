using FacilityManagementService.Domain.Entities;

namespace FacilityManagementService.Domain.Comments;

/// <summary>
/// The identifier of a <see cref="Comment"/> (ADR-0018).
/// </summary>
public readonly record struct CommentId(Guid Value) : IEntityId<CommentId>
{
    public static CommentId New() => new(Guid.CreateVersion7());
    public static CommentId From(Guid value) => new(value);
    public override string ToString() => Value.ToString();
}

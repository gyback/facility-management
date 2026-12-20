using FacilityManagementService.Domain.Entities;

namespace FacilityManagementService.Domain.Comments;

/// <summary>
/// The identifier of a <see cref="CommentThread"/> (ADR-0018).
/// </summary>
public readonly record struct CommentThreadId(Guid Value) : IEntityId<CommentThreadId>
{
    public static CommentThreadId New() => new(Guid.CreateVersion7());
    public static CommentThreadId From(Guid value) => new(value);
    public override string ToString() => Value.ToString();
}

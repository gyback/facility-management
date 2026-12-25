using FacilityManagementService.Domain.Rules;

namespace FacilityManagementService.Domain.Comments;

/// <summary>
/// Thrown when a comment is posted, edited or deleted in a thread that was deleted together
/// with its owner (ADR-0016).
/// </summary>
public sealed class CommentThreadDeletedException()
    : DomainRuleException(
        RuleCodes.CommentThreadDeleted,
        "The comment thread is deleted and accepts no changes.");

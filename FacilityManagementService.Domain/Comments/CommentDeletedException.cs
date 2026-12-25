using FacilityManagementService.Domain.Rules;

namespace FacilityManagementService.Domain.Comments;

/// <summary>
/// Thrown when a deleted comment is edited, or a member asks for its version history
/// (ADR-0016).
/// </summary>
public sealed class CommentDeletedException()
    : DomainRuleException(
        RuleCodes.CommentDeleted,
        "The comment is deleted.");

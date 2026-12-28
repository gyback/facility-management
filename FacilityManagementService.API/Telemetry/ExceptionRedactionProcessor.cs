using System.Text;
using Microsoft.Data.SqlClient;
using OpenTelemetry;
using OpenTelemetry.Logs;

namespace FacilityManagementService.API.Telemetry;

/// <summary>
/// Replaces the exceptions in a log record with their types, SQL error numbers and stack traces.
/// An exception's message can quote what a user wrote: SQL Server's "would be truncated" error,
/// for example, contains the start of the text. Must be added before the exporter.
/// </summary>
internal sealed class ExceptionRedactionProcessor : BaseProcessor<LogRecord>
{
    public const string TypeAttribute = "exception.type";
    public const string StackTraceAttribute = "exception.stacktrace";

    public override void OnEnd(LogRecord record)
    {
        var exception = record.Exception;
        var attributes = record.Attributes;

        // EF Core also passes the exception as a value of the message.
        var hasExceptionValue = attributes?.Any(attribute => attribute.Value is Exception) ?? false;

        if (exception is null && !hasExceptionValue)
        {
            return;
        }

        var redacted = (attributes ?? [])
            .Select(attribute => attribute.Value is Exception value
                ? new KeyValuePair<string, object?>(attribute.Key, DescribeTypes(value))
                : attribute)
            .ToList();

        if (exception is not null)
        {
            redacted.Add(new(TypeAttribute, exception.GetType().FullName));
            redacted.Add(new(StackTraceAttribute, DescribeWithStackTrace(exception)));
        }

        record.Attributes = redacted;
        record.Exception = null;
    }

    /// <summary>The types from the outermost exception to the cause, e.g. <c>A ---> B</c>.</summary>
    private static string DescribeTypes(Exception exception) =>
        string.Join(" ---> ", Chain(exception).Select(DescribeType));

    /// <summary>The types, then the stack traces with the cause's first, in case the end is cut off.</summary>
    private static string DescribeWithStackTrace(Exception exception)
    {
        var description = new StringBuilder(DescribeTypes(exception));

        foreach (var link in Chain(exception).Reverse())
        {
            description.Append('\n').Append(DescribeType(link)).Append('\n').Append(link.StackTrace);
        }

        return description.ToString();
    }

    private static string DescribeType(Exception exception) =>
        exception is SqlException sql
            ? $"{sql.GetType().FullName} (SQL error {sql.Number})"
            : exception.GetType().FullName!;

    private static IEnumerable<Exception> Chain(Exception exception)
    {
        for (var link = exception; link is not null; link = link.InnerException)
        {
            yield return link;
        }
    }
}

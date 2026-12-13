namespace CedolinoChiaro.Core;

public sealed record ArchiveSummary(Guid Id, int Documents, int DiaryEntries);

public enum ArchiveImportStatus
{
    Imported,
    AlreadyPresent
}

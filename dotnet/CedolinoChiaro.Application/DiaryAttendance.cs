namespace CedolinoChiaro.Application;

public sealed record DiaryAttendance(string Kind, TimeOnly? Start, TimeOnly? End,
    int? BreakMinutes, decimal? LeaveHours)
{
    public TimeSpan WorkedTime
    {
        get
        {
            if (Start is not { } start || End is not { } end)
                return TimeSpan.Zero;

            var duration = end - start;

            return TimeSpan.FromTicks(Math.Max(0, (duration - TimeSpan.FromMinutes(BreakMinutes ?? 0)).Ticks));
        }
    }

    public string? GetValidationError()
    {
        if (Kind is not ("" or "F" or "P" or "M" or "I" or "FS" or "R"))
            return "Scegli un tipo di giornata valido.";
        if ((Start is null) != (End is null))
            return "Inserisci sia l’entrata sia l’uscita.";
        if (Start is not null && Start == End)
            return "Entrata e uscita devono essere diverse.";
        if (BreakMinutes is < 0 or > 1439 ||
            BreakMinutes > (this with { BreakMinutes = null }).WorkedTime.TotalMinutes)
            return "La pausa non può superare la durata del turno.";
        if (LeaveHours is < 0 or > 24 || LeaveHours is not null && Kind != "P")
            return "Le ore di permesso si indicano solo per una giornata di permesso, da 0 a 24.";
        return null;
    }
}

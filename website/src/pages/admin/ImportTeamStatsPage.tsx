import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { colors } from "@app/constants/theme";
import { useAuthStore } from "@app/store/authStore";
import { useSports } from "@app/hooks/useSports";
import { useImportedTeamStatsRows, useSaveImportedTeamStats } from "@app/hooks/useImportedTeamStats";
import { readWorkbookRows } from "@app/lib/importedCricketStats";
import { lookupTeamForImport, parseTeamStatsRows, TEAM_STAT_FIELDS, TEAM_STAT_GROUPS, type ImportTargetTeam, type ImportedTeamStats } from "@app/lib/importedTeamStats";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { Alert } from "@/lib/alert";
import { Ionicon, MCIcon } from "@/components/icons/Icon";
import FieldInput from "@/components/ui/FieldInput";
import Spinner from "@/components/ui/Spinner";
import { BrandButton } from "@/components/ui/Button";
import GeneratedEntityVisual from "@/components/GeneratedEntityVisual";
import { SuperAdminHeader } from "@/components/admin/AdminMenus";

const SPORT_OPTIONS = [
  { key: "hard ball", label: "Hard Ball" },
  { key: "tape ball", label: "Tape Ball" },
] as const;
type SportKey = (typeof SPORT_OPTIONS)[number]["key"];

const ACCEPT = ".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv";

function Card({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <section className="mb-4 rounded-[18px] border border-border bg-surface p-4 shadow-card">
      {label && <p className="mb-1.5 text-xs font-semibold text-muted">{label}</p>}
      {children}
    </section>
  );
}

function formatValue(value: number, percent?: boolean): string {
  const v = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return percent ? `${v}%` : v;
}

// One group of the sheet (Team Results / Team Score / Toss / Result
// Insights) exactly as read — "Statistic | Value" rows.
function PreviewGroup({ title, stats }: { title: string; stats: ImportedTeamStats }) {
  const fields = TEAM_STAT_FIELDS.filter((f) => f.group === title);
  return (
    <div className="mt-5">
      <p className="mb-2 text-sm font-bold text-ink">{title}</p>
      <div className="flex rounded-lg bg-surface-overlay px-3 py-2 text-xs font-bold text-muted">
        <span className="flex-1">Statistic</span>
        <span>Value</span>
      </div>
      {fields.map((f) => (
        <div key={f.key} className="flex items-center border-b border-border px-3 py-2 text-xs text-ink">
          <span className="flex-1">{f.label}</span>
          <span className="font-bold">{formatValue(stats[f.key], f.percent)}</span>
        </div>
      ))}
    </div>
  );
}

// Port of ImportTeamStatsScreen (Super Admin → Import Team): enter a team's
// Team ID, pick Hard Ball or Tape Ball, upload the team's Excel stats sheet.
// The numbers read from the sheet are saved as that team's career stats for
// that sport — shown on the team's Statistics → TEAM → Overview tab.
export default function ImportTeamStatsPage() {
  const viewerId = useAuthStore((s) => s.session?.user.id);
  const { data: sports } = useSports();
  const fileRef = useRef<HTMLInputElement>(null);

  const [teamIdInput, setTeamIdInput] = useState("");
  const [team, setTeam] = useState<ImportTargetTeam | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);

  const [sportKey, setSportKey] = useState<SportKey | null>(null);
  const [sportOpen, setSportOpen] = useState(false);

  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ImportedTeamStats | null>(null);
  const [sheetTeamName, setSheetTeamName] = useState<string | undefined>(undefined);
  const [parsing, setParsing] = useState(false);

  const { data: existingRows } = useImportedTeamStatsRows(team?.id);
  const save = useSaveImportedTeamStats();

  const sport = useMemo(() => (sportKey ? (sports ?? []).find((s) => s.name.trim().toLowerCase() === sportKey) : undefined), [sports, sportKey]);
  const sportLabel = SPORT_OPTIONS.find((o) => o.key === sportKey)?.label;

  // A found Hard Ball / Tape Ball team starts on its own sport.
  useEffect(() => {
    const teamSport = team?.sports?.name?.trim().toLowerCase();
    const match = SPORT_OPTIONS.find((o) => o.key === teamSport);
    if (match) setSportKey(match.key);
  }, [team?.id, team?.sports?.name]);

  const handleFindTeam = async () => {
    const term = teamIdInput.trim();
    if (!term) {
      setLookupError("Enter the team's Team ID.");
      return;
    }
    setLookingUp(true);
    setLookupError(null);
    setTeam(null);
    try {
      const found = await lookupTeamForImport(term);
      if (!found) setLookupError("No team found with this Team ID.");
      else setTeam(found);
    } catch (err) {
      setLookupError(getFriendlyErrorMessage(err, "Could not look up this team."));
    } finally {
      setLookingUp(false);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      Alert.alert("Unsupported file", "Please choose an Excel file (.xlsx, .xls or .csv).");
      return;
    }
    setParsing(true);
    setParsed(null);
    setSheetTeamName(undefined);
    setFileName(file.name);
    try {
      const rows = await readWorkbookRows(new Uint8Array(await file.arrayBuffer()));
      const { stats, found, teamName } = parseTeamStatsRows(rows);
      if (!found.includes("matches") && !found.includes("won")) {
        setFileName(null);
        Alert.alert(
          "Couldn't read this sheet",
          "No team statistics were found. The sheet needs Statistic / Value rows like Matches, Won, Win %, Lost, Tie, Draw, NR, Scored - High, Scored - Low, Conceded - High, Conceded - Low, Toss Won, Bat First, Bowl First, Bat First - Matches, Bat First - Won, Bat First - Win %, Bowl First - Matches, Bowl First - Won and Bowl First - Win %."
        );
        return;
      }
      setParsed(stats);
      setSheetTeamName(teamName);
    } catch (err) {
      setFileName(null);
      Alert.alert("Couldn't read this file", getFriendlyErrorMessage(err, "Please check the file and try again."));
    } finally {
      setParsing(false);
    }
  };

  const doSave = () => {
    if (!team || !sport || !parsed) return;
    save.mutate(
      { squadId: team.id, sportId: sport.id, stats: parsed, sourceFileName: fileName, importedBy: viewerId ?? null },
      {
        onSuccess: () => {
          Alert.alert("Team stats imported", `${sportLabel} stats saved to ${team.name}.`);
          setFileName(null);
          setParsed(null);
          setSheetTeamName(undefined);
        },
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not import these stats.")),
      }
    );
  };

  const handleImport = () => {
    if (!team) return Alert.alert("Missing team", "Find the team by Team ID first.");
    if (!sportKey) return Alert.alert("Missing sports type", "Select Hard Ball or Tape Ball.");
    if (!sport) return Alert.alert("Sport not found", `"${sportLabel}" isn't set up as a sport in the app.`);
    if (!parsed) return Alert.alert("Missing file", "Upload the team's Excel sheet.");
    if ((existingRows ?? []).some((r) => r.sport_id === sport.id)) {
      Alert.alert("Replace imported stats?", `${team.name} already has imported ${sportLabel} stats. They'll be replaced with this sheet.`, [
        { text: "Cancel", style: "cancel" },
        { text: "Replace", style: "destructive", onPress: doSave },
      ]);
      return;
    }
    doSave();
  };

  // Whitespace-insensitive: "Lahore  Lions" (double space) is the same name.
  const normalizeName = (n: string) => n.replace(/\s+/g, " ").trim().toLowerCase();
  const nameMismatch = !!team?.name && !!sheetTeamName && normalizeName(team.name) !== normalizeName(sheetTeamName);
  const teamSportIsOther = !!team && !!sport && !!team.sport_id && team.sport_id !== sport.id;

  return (
    <div className="pb-16">
      <SuperAdminHeader active="importTeam" title="Import Team" />

      <div className="mx-auto w-full max-w-7xl px-3.5 pt-5 sm:px-4 lg:px-8">
        {/* Team */}
        <Card label="Team ID">
          <form className="flex items-center gap-2" onSubmit={(e) => (e.preventDefault(), void handleFindTeam())}>
            <FieldInput
              value={teamIdInput}
              onChange={(e) => {
                setTeamIdInput(e.target.value);
                setTeam(null);
                setLookupError(null);
              }}
              placeholder="e.g. 446BK7"
              autoCapitalize="characters"
              autoCorrect="off"
              aria-label="Team ID"
              containerClassName="h-[46px] min-w-0 flex-1 !rounded-[13px]"
            />
            <BrandButton type="submit" label="Find" small loading={lookingUp} className="!h-[46px] !w-auto shrink-0 px-5" />
          </form>
          {lookupError && <p className="mt-2 text-xs text-danger">{lookupError}</p>}
          {team && (
            <div className="mt-3 flex items-center gap-2.5 rounded-xl bg-primary-light p-3">
              <GeneratedEntityVisual id={team.id} name={team.name} sport={team.sports?.name} kind="team" imageUrl={team.icon_url} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{team.name}</p>
                <p className="mt-0.5 truncate text-xs text-primary-dark">
                  {team.squad_code}
                  {team.sports?.name ? ` · ${team.sports.name}` : ""}
                </p>
              </div>
              <Ionicon name="checkmark-circle" size={20} color={colors.primary} />
            </div>
          )}
        </Card>

        {/* Sports type */}
        <Card label="Sports Type">
          <button
            type="button"
            onClick={() => setSportOpen((o) => !o)}
            aria-expanded={sportOpen}
            className={`flex min-h-[46px] w-full items-center rounded-[13px] bg-surface px-3.5 text-left ${sportOpen ? "border-2 border-primary" : "border border-border hover:border-primary/50"}`}
          >
            {sportKey && <MCIcon name="cricket" size={18} color={colors.primary} style={{ marginRight: 8 }} />}
            <span className={`flex-1 text-sm ${sportKey ? "text-ink" : "text-muted"}`}>{sportLabel ?? "Select sports type"}</span>
            <Ionicon name={sportOpen ? "chevron-up" : "chevron-down"} size={18} color={colors.muted} />
          </button>
          {sportOpen && (
            <div className="mt-2 overflow-hidden rounded-xl border border-border" role="listbox" aria-label="Sports type">
              {SPORT_OPTIONS.map((o, i) => {
                const selected = o.key === sportKey;
                return (
                  <button
                    key={o.key}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      setSportKey(o.key);
                      setSportOpen(false);
                    }}
                    className={`flex w-full items-center px-3.5 py-3 text-left ${selected ? "bg-primary-light" : "bg-surface hover:bg-surface-raised"} ${i > 0 ? "border-t border-border" : ""}`}
                  >
                    <MCIcon name="cricket" size={18} color={selected ? colors.primary : colors.muted} />
                    <span className={`ml-2.5 flex-1 text-sm font-semibold ${selected ? "text-primary" : "text-ink"}`}>{o.label}</span>
                    {selected && <Ionicon name="checkmark" size={18} color={colors.primary} />}
                  </button>
                );
              })}
            </div>
          )}
          {teamSportIsOther && (
            <p className="mt-2 flex items-center gap-1.5 rounded-xl bg-warning-light px-3 py-2 text-xs text-ink">
              <Ionicon name="warning-outline" size={14} color={colors.warning} />
              {team?.name} is a {team?.sports?.name ?? "different sport"} team — its Statistics tab shows {team?.sports?.name ?? "that sport"} stats only.
            </p>
          )}
        </Card>

        {/* Excel file */}
        <Card label="Excel Sheet">
          <input ref={fileRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => void handleFile(e.target.files?.[0])} />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={parsing}
            className={`flex w-full flex-col items-center justify-center rounded-xl border-[1.5px] border-dashed px-4 py-6 transition ${parsed ? "border-primary bg-primary-light" : "border-border bg-surface hover:border-primary/50"}`}
          >
            {parsing ? (
              <Spinner color={colors.primary} />
            ) : (
              <>
                <MCIcon name={parsed ? "file-excel" : "file-upload-outline"} size={30} color={parsed ? colors.primary : colors.muted} />
                <span className={`mt-2 max-w-full truncate text-center text-sm font-semibold ${parsed ? "text-ink" : "text-muted"}`}>{parsed && fileName ? fileName : "Click to upload Excel file"}</span>
                <span className="mt-1 text-xs text-muted">{parsed ? "Click to choose a different file" : ".xlsx, .xls or .csv"}</span>
              </>
            )}
          </button>
        </Card>

        {/* Preview */}
        {parsed && (
          <Card>
            <p className="mb-3 flex items-center gap-1.5 font-semibold text-ink">
              <Ionicon name="stats-chart" size={15} color={colors.primary} />
              Data Found In Sheet
            </p>
            {sheetTeamName && (
              <p className="mb-1 text-xs text-muted">
                Team in sheet: <span className="font-semibold text-ink">{sheetTeamName}</span>
              </p>
            )}
            {nameMismatch && (
              <p className="mb-2 mt-1 flex items-center gap-1.5 rounded-xl bg-warning-light px-3 py-2 text-xs text-ink">
                <Ionicon name="warning-outline" size={14} color={colors.warning} />
                Team name in sheet doesn't match {team?.name}. Double-check the Team ID.
              </p>
            )}
            <div className="mt-2 flex gap-2">
              {[
                { label: "Matches", value: formatValue(parsed.matches) },
                { label: "Won", value: formatValue(parsed.won) },
                { label: "Win %", value: formatValue(parsed.winPercent, true) },
              ].map((t) => (
                <div key={t.label} className="flex flex-1 flex-col items-center rounded-xl bg-surface-overlay py-3">
                  <span className="text-[18px] font-extrabold text-ink">{t.value}</span>
                  <span className="mt-0.5 text-xs text-muted">{t.label}</span>
                </div>
              ))}
            </div>
            {TEAM_STAT_GROUPS.map((g) => (
              <PreviewGroup key={g} title={g} stats={parsed} />
            ))}
          </Card>
        )}

        <BrandButton label="Import Stats" icon="cloud-upload-outline" loading={save.isPending} onClick={handleImport} className={team && sportKey && parsed ? "" : "opacity-60"} />
      </div>
    </div>
  );
}

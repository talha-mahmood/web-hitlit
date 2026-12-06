import { useMemo, useRef, useState, type ReactNode } from "react";
import { colors } from "@app/constants/theme";
import { useAuthStore } from "@app/store/authStore";
import { useSports } from "@app/hooks/useSports";
import { useImportedCricketStatsRows, useSaveImportedCricketStats } from "@app/hooks/useImportedCricketStats";
import {
  lookupPlayerForImport,
  parseCricketStatsRows,
  readWorkbookRows,
  importedTotals,
  IMPORT_FORMATS,
  type ImportTargetPlayer,
  type ImportedCricketStats,
} from "@app/lib/importedCricketStats";
import { FORMAT_LABEL } from "@app/lib/playerCricketStats";
import { getFriendlyErrorMessage } from "@app/lib/friendlyError";
import { Alert } from "@/lib/alert";
import { Ionicon, MCIcon } from "@/components/icons/Icon";
import FieldInput from "@/components/ui/FieldInput";
import Spinner from "@/components/ui/Spinner";
import { Avatar } from "@/components/ui/Avatar";
import { BrandButton } from "@/components/ui/Button";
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

// One of the sheet's tables (Batting / Bowling / Fielding) exactly as read —
// every column, scrolls sideways when it's wider than the card.
function PreviewTable({ title, headers, rows }: { title: string; headers: string[]; rows: { label: string; values: (string | number)[] }[] }) {
  return (
    <div className="mt-5">
      <p className="mb-2 text-sm font-bold text-ink">{title}</p>
      <div className="no-scrollbar overflow-x-auto">
        <table className="min-w-full border-collapse text-center text-xs text-ink">
          <thead>
            <tr className="bg-surface-overlay">
              <th className="w-[52px] rounded-l-lg py-2" />
              {headers.map((h, i) => (
                <th key={h} className={`w-[50px] min-w-[50px] py-2 font-bold text-muted ${i === headers.length - 1 ? "rounded-r-lg" : ""}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label} className="border-b border-border">
                <th scope="row" className="py-2 font-bold">
                  {row.label}
                </th>
                {row.values.map((v, i) => (
                  <td key={i} className="py-2">
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Port of ImportPlayerProfileScreen (Super Admin → Import Profile): enter a
// player's user ID, pick Hard Ball or Tape Ball, upload the player's Excel
// stats sheet. The Batting / Bowling / Fielding tables are read from the
// sheet and saved as that player's career stats for that sport — shown on
// their Player Profile, Overview and Statistics tabs.
export default function ImportPlayerProfilePage() {
  const viewerId = useAuthStore((s) => s.session?.user.id);
  const { data: sports } = useSports();
  const fileRef = useRef<HTMLInputElement>(null);

  const [userIdInput, setUserIdInput] = useState("");
  const [player, setPlayer] = useState<ImportTargetPlayer | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);

  const [sportKey, setSportKey] = useState<SportKey | null>(null);
  const [sportOpen, setSportOpen] = useState(false);

  const [fileName, setFileName] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ImportedCricketStats | null>(null);
  const [parsing, setParsing] = useState(false);

  const { data: existingRows } = useImportedCricketStatsRows(player?.id);
  const save = useSaveImportedCricketStats();

  const sport = useMemo(() => (sportKey ? (sports ?? []).find((s) => s.name.trim().toLowerCase() === sportKey) : undefined), [sports, sportKey]);
  const sportLabel = SPORT_OPTIONS.find((o) => o.key === sportKey)?.label;

  const handleFindPlayer = async () => {
    const term = userIdInput.trim();
    if (!term) {
      setLookupError("Enter the player's user ID.");
      return;
    }
    setLookingUp(true);
    setLookupError(null);
    setPlayer(null);
    try {
      const found = await lookupPlayerForImport(term);
      if (!found) setLookupError("No player found with this user ID.");
      else setPlayer(found);
    } catch (err) {
      setLookupError(getFriendlyErrorMessage(err, "Could not look up this player."));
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
    setFileName(file.name);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const rows = await readWorkbookRows(bytes);
      const { stats, tablesFound } = parseCricketStatsRows(rows);
      if (!tablesFound.includes("batting") && !tablesFound.includes("bowling")) {
        setFileName(null);
        Alert.alert(
          "Couldn't read this sheet",
          "No Batting or Bowling table was found. The sheet needs tables with headers like Mat, Inn, Run, Ball, HS, Avg, SR (batting), Wkt, Eco, BB (bowling) and Cat, Stu, Ro (fielding), with T10 / T20 / Club / OD rows."
        );
        return;
      }
      setParsed(stats);
    } catch (err) {
      setFileName(null);
      Alert.alert("Couldn't read this file", getFriendlyErrorMessage(err, "Please check the file and try again."));
    } finally {
      setParsing(false);
    }
  };

  const doSave = () => {
    if (!player || !sport || !parsed) return;
    save.mutate(
      { userId: player.id, sportId: sport.id, stats: parsed, sourceFileName: fileName, importedBy: viewerId ?? null },
      {
        onSuccess: () => {
          Alert.alert("Profile imported", `${sportLabel} stats saved to ${player.full_name ?? "this player"}'s profile.`);
          setFileName(null);
          setParsed(null);
        },
        onError: (err) => Alert.alert("Error", getFriendlyErrorMessage(err, "Could not import these stats.")),
      }
    );
  };

  const handleImport = () => {
    if (!player) return Alert.alert("Missing player", "Find the player by user ID first.");
    if (!sportKey) return Alert.alert("Missing sports type", "Select Hard Ball or Tape Ball.");
    if (!sport) return Alert.alert("Sport not found", `"${sportLabel}" isn't set up as a sport in the app.`);
    if (!parsed) return Alert.alert("Missing file", "Upload the player's Excel sheet.");
    const alreadyImported = (existingRows ?? []).some((r) => r.sport_id === sport.id);
    if (alreadyImported) {
      Alert.alert("Replace imported stats?", `${player.full_name ?? "This player"} already has imported ${sportLabel} stats. They'll be replaced with this sheet.`, [
        { text: "Cancel", style: "cancel" },
        { text: "Replace", style: "destructive", onPress: doSave },
      ]);
      return;
    }
    doSave();
  };

  const totals = importedTotals(parsed);
  const sheetName = parsed?.profile.name;
  // Whitespace-insensitive: "Waqas  Khan" (double space) is the same name.
  const normalizeName = (n: string) => n.replace(/\s+/g, " ").trim().toLowerCase();
  const nameMismatch = !!player?.full_name && !!sheetName && normalizeName(player.full_name) !== normalizeName(sheetName);

  return (
    <div className="pb-16">
      <SuperAdminHeader active="import" title="Import Profile" />

      <div className="mx-auto w-full max-w-5xl px-3.5 pt-5 sm:px-4 lg:px-8">
        {/* Player */}
        <Card label="Player User ID">
          <form className="flex items-center gap-2" onSubmit={(e) => (e.preventDefault(), void handleFindPlayer())}>
            <FieldInput
              value={userIdInput}
              onChange={(e) => {
                setUserIdInput(e.target.value);
                setPlayer(null);
                setLookupError(null);
              }}
              placeholder="e.g. AB3K9Z"
              autoCapitalize="characters"
              autoCorrect="off"
              aria-label="Player user ID"
              containerClassName="h-[46px] min-w-0 flex-1 !rounded-[13px]"
            />
            <BrandButton type="submit" label="Find" small loading={lookingUp} className="!h-[46px] !w-auto shrink-0 px-5" />
          </form>
          {lookupError && <p className="mt-2 text-xs text-danger">{lookupError}</p>}
          {player && (
            <div className="mt-3 flex items-center gap-2.5 rounded-xl bg-primary-light p-3">
              <Avatar url={player.avatar} name={player.full_name ?? "?"} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{player.full_name ?? "Unnamed"}</p>
                <p className="mt-0.5 text-xs text-primary-dark">{player.user_code}</p>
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
            {sheetName && (
              <p className="mb-1 text-xs text-muted">
                Player in sheet: <span className="font-semibold text-ink">{sheetName}</span>
                {parsed.profile.role ? ` · ${parsed.profile.role}` : ""}
              </p>
            )}
            {nameMismatch && (
              <p className="mb-2 mt-1 flex items-center gap-1.5 rounded-xl bg-warning-light px-3 py-2 text-xs text-ink">
                <Ionicon name="warning-outline" size={14} color={colors.warning} />
                Name in sheet doesn't match {player?.full_name}. Double-check the user ID.
              </p>
            )}
            <div className="mt-2 flex gap-2">
              {[
                { label: "Matches", value: totals.matches },
                { label: "Runs", value: totals.runs },
                { label: "Wickets", value: totals.wickets },
              ].map((t) => (
                <div key={t.label} className="flex flex-1 flex-col items-center rounded-xl bg-surface-overlay py-3">
                  <span className="text-[18px] font-extrabold text-ink">{t.value}</span>
                  <span className="mt-0.5 text-xs text-muted">{t.label}</span>
                </div>
              ))}
            </div>
            <PreviewTable
              title="Batting Summary"
              headers={["Mat", "Inn", "Run", "Ball", "HS", "Avg", "SR", "100s", "50s", "30s", "6s", "4s"]}
              rows={IMPORT_FORMATS.map((fmt) => {
                const b = parsed.formats[fmt]?.batting;
                return {
                  label: FORMAT_LABEL[fmt],
                  values: b
                    ? [b.matches, b.innings, b.runs, b.balls, b.highScore, b.average.toFixed(1), b.strikeRate.toFixed(1), b.hundreds, b.fifties, b.thirties, b.sixes, b.fours]
                    : [0, 0, 0, 0, 0, "0.0", "0.0", 0, 0, 0, 0, 0],
                };
              })}
            />
            <PreviewTable
              title="Bowling Summary"
              headers={["Mat", "Inn", "Ball", "Run", "Mai", "Wkt", "Avg", "Eco", "BB", "3w", "5w"]}
              rows={IMPORT_FORMATS.map((fmt) => {
                const w = parsed.formats[fmt]?.bowling;
                return {
                  label: FORMAT_LABEL[fmt],
                  values: w
                    ? [w.matches, w.innings, w.balls, w.runs, w.maidens, w.wickets, w.average.toFixed(1), w.economy.toFixed(1), w.hasBest ? `${w.bestWickets}-${w.bestRuns}` : "0", w.threeWickets, w.fiveWickets]
                    : [0, 0, 0, 0, 0, 0, "0.0", "0.0", "0", 0, 0],
                };
              })}
            />
            <PreviewTable
              title="Fielding Summary"
              headers={["Cat", "Stu", "Ro"]}
              rows={IMPORT_FORMATS.map((fmt) => {
                const f = parsed.formats[fmt]?.fielding;
                return { label: FORMAT_LABEL[fmt], values: [f?.catches ?? 0, f?.stumpings ?? 0, f?.runouts ?? 0] };
              })}
            />
          </Card>
        )}

        <BrandButton
          label="Import Stats"
          icon="cloud-upload-outline"
          loading={save.isPending}
          onClick={handleImport}
          className={player && sportKey && parsed ? "" : "opacity-60"}
        />
      </div>
    </div>
  );
}

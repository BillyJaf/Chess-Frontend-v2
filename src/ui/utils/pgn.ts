import type { BotModel } from "../../api/types";
import type {
  HistoryEntry,
  LocalTermination,
  PlayerColour,
} from "../types/types";
import { startingPosition } from "./constants";
import { buildMoveRows } from "./moveNotation";

export type PgnResult = "1-0" | "0-1" | "1/2-1/2" | "*";

export interface GeneratePgnOptions {
  timeline: readonly HistoryEntry[];
  initialFen: string;
  playerColour: PlayerColour;
  botModel: BotModel;
  termination: LocalTermination | null;
  date?: Date | string;
  event?: string;
  site?: string;
  round?: string;
  playerName?: string;
}

const BOT_MODEL_DISPLAY_NAMES: Record<BotModel, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

const MAX_MOVETEXT_LINE_LENGTH = 80;

export function formatPgnResult(
  termination: LocalTermination | null,
): PgnResult {
  if (termination === null) {
    return "*";
  }

  if (termination.kind === "resignation") {
    return termination.winner === "White" ? "1-0" : "0-1";
  }

  switch (termination.result) {
    case "White":
      return "1-0";
    case "Black":
      return "0-1";
    case "Stalemate":
    case "InsufficientMaterial":
    case "FiftyMoveRule":
      return "1/2-1/2";
  }
}

export function formatPgnDate(date: Date | string = new Date()): string {
  if (typeof date === "string") {
    return date;
  }
  if (Number.isNaN(date.getTime())) {
    return "????.??.??";
  }

  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}.${month}.${day}`;
}

function escapePgnTagValue(value: string): string {
  return value
    .replace(/[\r\n]+/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"');
}

function formatPgnTag(name: string, value: string): string {
  return `[${name} "${escapePgnTagValue(value)}"]`;
}

function wrapMovetextTokens(
  tokens: readonly string[],
  maxLineLength: number = MAX_MOVETEXT_LINE_LENGTH,
): string {
  if (tokens.length === 0) {
    return "";
  }

  const lines: string[] = [];
  let currentLine = tokens[0];

  for (let i = 1; i < tokens.length; i++) {
    const token = tokens[i];
    if (currentLine.length + 1 + token.length <= maxLineLength) {
      currentLine += ` ${token}`;
    } else {
      lines.push(currentLine);
      currentLine = token;
    }
  }

  lines.push(currentLine);
  return lines.join("\n");
}

/**
 * Generates a standard-compliant PGN string (Seven Tag Roster, optional
 * SetUp/FEN tags for custom starting positions, numbered SAN movetext,
 * and result tag) suitable for importing into external chess viewers.
 */
export function generatePgn({
  timeline,
  initialFen,
  playerColour,
  botModel,
  termination,
  date = new Date(),
  event = "Casual Game",
  site = "Chess",
  round = "-",
  playerName = "Player",
}: GeneratePgnOptions): string {
  const result = formatPgnResult(termination);
  const botName = `Bot (${BOT_MODEL_DISPLAY_NAMES[botModel]})`;
  const whitePlayer = playerColour === "White" ? playerName : botName;
  const blackPlayer = playerColour === "Black" ? playerName : botName;

  const trimmedInitialFen = initialFen.trim();
  const isCustomStart =
    trimmedInitialFen.length > 0 && trimmedInitialFen !== startingPosition;

  const headers: string[] = [
    formatPgnTag("Event", event),
    formatPgnTag("Site", site),
    formatPgnTag("Date", formatPgnDate(date)),
    formatPgnTag("Round", round),
    formatPgnTag("White", whitePlayer),
    formatPgnTag("Black", blackPlayer),
    formatPgnTag("Result", result),
  ];

  if (isCustomStart) {
    headers.push(formatPgnTag("SetUp", "1"));
    headers.push(formatPgnTag("FEN", trimmedInitialFen));
  }

  const moveRows = buildMoveRows(timeline, initialFen);
  const tokens: string[] = [];

  for (const row of moveRows) {
    if (row.white !== null) {
      tokens.push(`${row.moveNumber}.`, row.white.san);
      if (row.black !== null) {
        tokens.push(row.black.san);
      }
    } else if (row.black !== null) {
      tokens.push(`${row.moveNumber}...`, row.black.san);
    }
  }

  tokens.push(result);

  const movetext = wrapMovetextTokens(tokens);
  return `${headers.join("\n")}\n\n${movetext}`;
}

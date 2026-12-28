import React, { useEffect, useRef } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { MoveRow } from "../../../utils/moveNotation";
import styles from "./GameSidebar.module.css";

const MOVE_LIST_PANEL_ID = "sidebar-move-list";

export interface MoveListProps {
  rows: MoveRow[];
  activePly: number;
  isViewingHistory: boolean;
  totalPlies: number;
  onSelectPly: (ply: number) => void;
  isCompactViewport?: boolean;
  isExpanded?: boolean;
  onToggleExpand?: () => void;
}

function prefersReducedMotion(): boolean {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return true;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const MoveList: React.FC<MoveListProps> = ({
  rows,
  activePly,
  isViewingHistory,
  totalPlies,
  onSelectPly,
  isCompactViewport = false,
  isExpanded = false,
  onToggleExpand,
}) => {
  const showCompactRibbon = isCompactViewport && !isExpanded;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const ribbonScrollRef = useRef<HTMLDivElement | null>(null);
  const activeButtonRef = useRef<HTMLButtonElement | null>(null);
  const prevActivePlyRef = useRef<number>(activePly);
  const prevCompactRibbonRef = useRef<boolean>(showCompactRibbon);

  useEffect(() => {
    const prevActivePly = prevActivePlyRef.current;
    const wasCompactRibbon = prevCompactRibbonRef.current;
    prevActivePlyRef.current = activePly;
    prevCompactRibbonRef.current = showCompactRibbon;

    if (showCompactRibbon) {
      const ribbon = ribbonScrollRef.current;
      if (!ribbon) {
        return;
      }

      const modeJustChanged = !wasCompactRibbon;
      const shouldSmoothScroll = !modeJustChanged && !prefersReducedMotion();

      if (activePly === 0) {
        if (prevActivePly !== 0 || modeJustChanged) {
          if (typeof ribbon.scrollTo === "function") {
            ribbon.scrollTo({
              left: 0,
              behavior: shouldSmoothScroll ? "smooth" : "auto",
            });
          } else {
            ribbon.scrollLeft = 0;
          }
        }
        return;
      }

      const activeButton = activeButtonRef.current;
      if (!activeButton) {
        return;
      }

      const ribbonRect = ribbon.getBoundingClientRect();
      const buttonRect = activeButton.getBoundingClientRect();
      const buttonCenterInScroll =
        ribbon.scrollLeft +
        (buttonRect.left - ribbonRect.left) +
        buttonRect.width / 2;
      const maxScrollLeft = Math.max(
        0,
        ribbon.scrollWidth - ribbon.clientWidth,
      );
      const targetLeft = Math.min(
        maxScrollLeft,
        Math.max(0, buttonCenterInScroll - ribbon.clientWidth / 2),
      );

      if (typeof ribbon.scrollTo === "function") {
        ribbon.scrollTo({
          left: targetLeft,
          behavior: shouldSmoothScroll ? "smooth" : "auto",
        });
      } else {
        ribbon.scrollLeft = targetLeft;
      }
      return;
    }

    const container = containerRef.current;
    if (!container) {
      return;
    }

    if (activePly === 0) {
      if (prevActivePly !== 0 || wasCompactRibbon) {
        container.scrollTop = 0;
      }
      return;
    }

    if (!isViewingHistory) {
      container.scrollTop = container.scrollHeight;
      return;
    }

    if (prevActivePly !== activePly || wasCompactRibbon) {
      const activeButton = activeButtonRef.current;
      if (activeButton) {
        const containerRect = container.getBoundingClientRect();
        const buttonRect = activeButton.getBoundingClientRect();
        if (buttonRect.top < containerRect.top) {
          container.scrollTop -= containerRect.top - buttonRect.top + 4;
        } else if (buttonRect.bottom > containerRect.bottom) {
          container.scrollTop += buttonRect.bottom - containerRect.bottom + 4;
        }
      }
    }
  }, [activePly, totalPlies, isViewingHistory, showCompactRibbon]);

  if (showCompactRibbon) {
    return (
      <div className={styles.moveRibbon} data-move-list-mode="ribbon">
        <div
          id={MOVE_LIST_PANEL_ID}
          className={styles.moveRibbonScroll}
          ref={ribbonScrollRef}
          role="region"
          aria-label="Move list"
        >
          {rows.length === 0 ? (
            <span className={styles.moveRibbonEmpty}>No moves yet</span>
          ) : (
            <div className={styles.moveRibbonTrack} role="list">
              {rows.map((row) => {
                const isWhiteActive =
                  row.white !== null && activePly === row.white.ply;
                const isBlackActive =
                  row.black !== null && activePly === row.black.ply;

                return (
                  <div
                    className={styles.ribbonMoveGroup}
                    key={`ribbon-row-${row.moveNumber}`}
                    role="listitem"
                  >
                    <span className={styles.ribbonMoveNumber}>
                      {row.white !== null
                        ? `${row.moveNumber}.`
                        : `${row.moveNumber}...`}
                    </span>

                    {row.white !== null && (
                      <button
                        type="button"
                        ref={isWhiteActive ? activeButtonRef : undefined}
                        className={`${styles.ribbonMoveButton} ${
                          isWhiteActive ? styles.moveButtonActive : ""
                        }`}
                        onClick={() => onSelectPly(row.white!.ply)}
                        aria-current={isWhiteActive ? "step" : undefined}
                        aria-label={`Move ${row.moveNumber}, White: ${row.white.san}`}
                        data-ply={row.white.ply}
                        data-active-ply={isWhiteActive ? "true" : undefined}
                      >
                        {row.white.san}
                      </button>
                    )}

                    {row.black !== null && (
                      <button
                        type="button"
                        ref={isBlackActive ? activeButtonRef : undefined}
                        className={`${styles.ribbonMoveButton} ${
                          isBlackActive ? styles.moveButtonActive : ""
                        }`}
                        onClick={() => onSelectPly(row.black!.ply)}
                        aria-current={isBlackActive ? "step" : undefined}
                        aria-label={`Move ${row.moveNumber}, Black: ${row.black.san}`}
                        data-ply={row.black.ply}
                        data-active-ply={isBlackActive ? "true" : undefined}
                      >
                        {row.black.san}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {onToggleExpand && (
          <button
            type="button"
            className={styles.moveRibbonToggle}
            onClick={onToggleExpand}
            aria-expanded={false}
            aria-controls={MOVE_LIST_PANEL_ID}
            aria-label="Expand move list"
            title="Expand full move list"
            data-action="toggle-move-list"
          >
            <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      {isCompactViewport && onToggleExpand && (
        <div className={styles.moveListExpandedHeader}>
          <span className={styles.moveListExpandedTitle}>
            Moves
            {totalPlies > 0 && (
              <span className={styles.moveListExpandedCount}>
                {totalPlies} {totalPlies === 1 ? "ply" : "plies"}
              </span>
            )}
          </span>
          <button
            type="button"
            className={styles.moveListCollapseButton}
            onClick={onToggleExpand}
            aria-expanded={true}
            aria-controls={MOVE_LIST_PANEL_ID}
            aria-label="Collapse move list"
            title="Collapse to compact ribbon"
            data-action="toggle-move-list"
          >
            <span>Compact</span>
            <ChevronUp size={15} strokeWidth={2} aria-hidden="true" />
          </button>
        </div>
      )}
      <div
        id={MOVE_LIST_PANEL_ID}
        className={styles.historyPanel}
        ref={containerRef}
        role="region"
        aria-label="Move list"
        data-move-list-mode="table"
      >
        {rows.length === 0 ? (
          <div className={styles.emptyState}>No moves yet</div>
        ) : (
          <div className={styles.moveList} role="list">
            {rows.map((row) => {
              const isWhiteActive =
                row.white !== null && activePly === row.white.ply;
              const isBlackActive =
                row.black !== null && activePly === row.black.ply;

              return (
                <div
                  className={styles.moveRow}
                  key={`move-row-${row.moveNumber}`}
                  role="listitem"
                >
                  <span className={styles.moveNumber}>{row.moveNumber}.</span>

                  {row.white !== null ? (
                    <button
                      type="button"
                      ref={isWhiteActive ? activeButtonRef : undefined}
                      className={`${styles.moveButton} ${
                        isWhiteActive ? styles.moveButtonActive : ""
                      }`}
                      onClick={() => onSelectPly(row.white!.ply)}
                      aria-current={isWhiteActive ? "step" : undefined}
                      aria-label={`Move ${row.moveNumber}, White: ${row.white.san}`}
                      data-ply={row.white.ply}
                      data-active-ply={isWhiteActive ? "true" : undefined}
                    >
                      {row.white.san}
                    </button>
                  ) : (
                    <span
                      className={styles.ellipsisCell}
                      aria-hidden="true"
                      data-ellipsis="true"
                    >
                      ...
                    </span>
                  )}

                  {row.black !== null ? (
                    <button
                      type="button"
                      ref={isBlackActive ? activeButtonRef : undefined}
                      className={`${styles.moveButton} ${
                        isBlackActive ? styles.moveButtonActive : ""
                      }`}
                      onClick={() => onSelectPly(row.black!.ply)}
                      aria-current={isBlackActive ? "step" : undefined}
                      aria-label={`Move ${row.moveNumber}, Black: ${row.black.san}`}
                      data-ply={row.black.ply}
                      data-active-ply={isBlackActive ? "true" : undefined}
                    >
                      {row.black.san}
                    </button>
                  ) : (
                    <span className={styles.emptyCell} aria-hidden="true" />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
};

export default MoveList;

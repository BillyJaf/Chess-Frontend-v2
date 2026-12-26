import React, { useEffect, useRef } from "react";
import type { MoveRow } from "../../../utils/moveNotation";
import styles from "./GameSidebar.module.css";

export interface MoveListProps {
  rows: MoveRow[];
  activePly: number;
  isViewingHistory: boolean;
  totalPlies: number;
  onSelectPly: (ply: number) => void;
}

const MoveList: React.FC<MoveListProps> = ({
  rows,
  activePly,
  isViewingHistory,
  totalPlies,
  onSelectPly,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const activeButtonRef = useRef<HTMLButtonElement | null>(null);
  const prevActivePlyRef = useRef<number>(activePly);

  useEffect(() => {
    const container = containerRef.current;
    const prevActivePly = prevActivePlyRef.current;
    prevActivePlyRef.current = activePly;

    if (!container) {
      return;
    }

    if (activePly === 0) {
      if (prevActivePly !== 0) {
        container.scrollTop = 0;
      }
      return;
    }

    if (!isViewingHistory) {
      container.scrollTop = container.scrollHeight;
      return;
    }

    if (prevActivePly !== activePly) {
      const activeButton = activeButtonRef.current;
      if (activeButton && typeof activeButton.scrollIntoView === "function") {
        activeButton.scrollIntoView({ block: "nearest" });
      }
    }
  }, [activePly, totalPlies, isViewingHistory]);

  return (
    <div
      className={styles.historyPanel}
      ref={containerRef}
      aria-label="Move list"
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
  );
};

export default MoveList;

import { Tooltip } from "@mui/material";
import { useCallback, useEffect, useRef, useState } from "react";
import { healthCheck } from "../../../../api/client";
import { formatApiError } from "../../../utils/makeBotMove";
import styles from "./NavigationBar.module.css";

type BackendHealthState =
  | { status: "checking" }
  | { status: "healthy" }
  | { status: "offline"; error: string };

const BackendStatusPill: React.FC = () => {
  const [health, setHealth] = useState<BackendHealthState>({
    status: "checking",
  });
  const controllerRef = useRef<AbortController | null>(null);

  const runHealthCheck = useCallback((markChecking: boolean) => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    if (markChecking) {
      setHealth({ status: "checking" });
    }

    void healthCheck(controller.signal)
      .then((response) => {
        if (controller.signal.aborted) {
          return;
        }
        if (response?.status === "ok") {
          setHealth({ status: "healthy" });
        } else {
          setHealth({
            status: "offline",
            error: "Chess engine returned an unexpected health status.",
          });
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) {
          return;
        }
        setHealth({
          status: "offline",
          error: formatApiError(err),
        });
      })
      .finally(() => {
        if (controllerRef.current === controller) {
          controllerRef.current = null;
        }
      });
  }, []);

  useEffect(() => {
    runHealthCheck(false);
    return () => {
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, [runHealthCheck]);

  const isChecking = health.status === "checking";

  const handleClick = () => {
    if (isChecking) {
      return;
    }
    runHealthCheck(true);
  };

  let label: string;
  let tooltip: string;
  let pillStateClass: string;
  let dotStateClass: string;

  switch (health.status) {
    case "checking":
      label = "Connecting…";
      tooltip = "Checking chess engine availability…";
      pillStateClass = styles.statusChecking;
      dotStateClass = styles.dotChecking;
      break;
    case "healthy":
      label = "Engine Ready";
      tooltip = "Chess engine is online. Click to re-check.";
      pillStateClass = styles.statusHealthy;
      dotStateClass = styles.dotHealthy;
      break;
    case "offline": {
      label = "Engine Offline — Retry";
      const normalizedError = health.error.replace(/\.+$/, "");
      tooltip = `${normalizedError}. Click to retry.`;
      pillStateClass = styles.statusOffline;
      dotStateClass = styles.dotOffline;
      break;
    }
  }

  return (
    <Tooltip title={tooltip} arrow enterDelay={200}>
      <button
        type="button"
        className={`${styles.statusPill} ${pillStateClass}`}
        onClick={handleClick}
        aria-busy={isChecking}
        data-backend-status={health.status}
      >
        <span
          className={`${styles.statusDot} ${dotStateClass}`}
          aria-hidden="true"
        />
        <span className={styles.statusText} aria-live="polite">
          {label}
        </span>
      </button>
    </Tooltip>
  );
};

export default BackendStatusPill;

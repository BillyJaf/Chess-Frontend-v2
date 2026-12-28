import { Tooltip } from "@mui/material";
import { useCallback, useEffect, useRef } from "react";
import { healthCheck } from "../../../../api/client";
import { useGameSettings } from "../../../context/GameSettingsContext";
import { formatApiError } from "../../../utils/makeBotMove";
import styles from "./NavigationBar.module.css";

const BackendStatusPill: React.FC = () => {
  const {
    backendHealth,
    setBackendChecking,
    reportBackendHealthy,
    reportBackendOffline,
    triggerRetryLastRequest,
  } = useGameSettings();
  const controllerRef = useRef<AbortController | null>(null);

  const runHealthCheck = useCallback(
    (markChecking: boolean, retryFailedOnSuccess: boolean) => {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;

      if (markChecking) {
        setBackendChecking();
      }

      void healthCheck(controller.signal)
        .then((response) => {
          if (controller.signal.aborted) {
            return;
          }
          if (response?.status === "ok") {
            reportBackendHealthy();
            if (retryFailedOnSuccess) {
              triggerRetryLastRequest();
            }
          } else {
            reportBackendOffline(
              "Chess engine returned an unexpected health status.",
            );
          }
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) {
            return;
          }
          reportBackendOffline(formatApiError(err));
        })
        .finally(() => {
          if (controllerRef.current === controller) {
            controllerRef.current = null;
          }
        });
    },
    [
      setBackendChecking,
      reportBackendHealthy,
      reportBackendOffline,
      triggerRetryLastRequest,
    ],
  );

  useEffect(() => {
    runHealthCheck(false, false);
    return () => {
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, [runHealthCheck]);

  const isChecking = backendHealth.status === "checking";

  const handleClick = () => {
    if (isChecking) {
      return;
    }
    const shouldRetryFailed = backendHealth.status === "offline";
    runHealthCheck(true, shouldRetryFailed);
  };

  let fullLabel: string;
  let compactLabel: string;
  let tooltip: string;
  let pillStateClass: string;
  let dotStateClass: string;

  switch (backendHealth.status) {
    case "checking":
      fullLabel = "Connecting…";
      compactLabel = "Wait…";
      tooltip = "Checking chess engine availability…";
      pillStateClass = styles.statusChecking;
      dotStateClass = styles.dotChecking;
      break;
    case "healthy":
      fullLabel = "Engine Ready";
      compactLabel = "Ready";
      tooltip = "Chess engine is online. Click to re-check.";
      pillStateClass = styles.statusHealthy;
      dotStateClass = styles.dotHealthy;
      break;
    case "offline": {
      fullLabel = "Engine Offline — Retry";
      compactLabel = "Retry";
      const normalizedError = backendHealth.error.replace(/\.+$/, "");
      tooltip = `${normalizedError}. Click to retry.`;
      pillStateClass = styles.statusOffline;
      dotStateClass = styles.dotOffline;
      break;
    }
  }

  return (
    <>
      <Tooltip title={tooltip} arrow enterDelay={200}>
        <button
          type="button"
          className={`${styles.statusPill} ${pillStateClass}`}
          onClick={handleClick}
          aria-label={fullLabel}
          aria-busy={isChecking}
          data-backend-status={backendHealth.status}
        >
          <span
            className={`${styles.statusDot} ${dotStateClass}`}
            aria-hidden="true"
          />
          <span
            className={`${styles.statusText} ${styles.statusTextFull}`}
            aria-hidden="true"
          >
            {fullLabel}
          </span>
          <span
            className={`${styles.statusText} ${styles.statusTextCompact}`}
            aria-hidden="true"
          >
            {compactLabel}
          </span>
        </button>
      </Tooltip>
      <span className={styles.srOnly} role="status" aria-live="polite">
        {fullLabel}
      </span>
    </>
  );
};

export default BackendStatusPill;

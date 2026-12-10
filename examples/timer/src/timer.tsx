import { Platform, haptics, notification, tray } from "chouquette";
import { useEffect, useState } from "react";

const LENGTHS = [5, 15, 25];

const clock = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

/** Tells the user the time is up: a notification, and a buzz on a phone. */
async function finish(minutes: number) {
  let permission = await notification.permission();
  if (permission !== "granted") permission = await notification.requestPermission();
  if (permission === "granted") await notification.send("Time's up", { body: `${minutes} minutes of focus done.` });
  if (Platform.isPhone) await haptics.notification("success");
}

/**
 * A focus timer: pick a length, start, pause, reset. On a desktop the tray
 * shows the time left; at the end, a notification (and a buzz on phones).
 */
export function Timer() {
  const [minutes, setMinutes] = useState(25);
  const [left, setLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setLeft(l => Math.max(0, l - 1)), 1000);
    return () => clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (!running || left > 0) return;
    setRunning(false);
    setDone(true);
    void finish(minutes);
  }, [running, left, minutes]);

  useEffect(() => {
    if (!Platform.isPhone) void tray.set({ tooltip: running ? `Focus: ${clock(left)} left` : "Focus" });
  }, [running, left]);

  function choose(m: number) {
    setMinutes(m);
    setLeft(m * 60);
    setRunning(false);
    setDone(false);
  }

  const button = "px-4 py-2 rounded-md";
  return (
    <div className="size-full flex-col items-center justify-center gap-6 p-6 bg-background text-foreground">
      <div className="flex-row gap-2">
        {LENGTHS.map(m => (
          <button
            key={m}
            className={`${button} border border-border ${m === minutes ? "bg-muted" : ""}`}
            onClick={() => choose(m)}
          >
            {`${m} min`}
          </button>
        ))}
      </div>
      <text className="text-[56px] font-bold">{clock(left)}</text>
      <text className="text-muted-foreground">{done ? "Done" : running ? "Focus" : "Ready"}</text>
      <div className="flex-row gap-2">
        <button
          className={`${button} bg-primary text-primary-foreground`}
          onClick={() => {
            if (left === 0) setLeft(minutes * 60);
            setDone(false);
            setRunning(r => !r);
          }}
        >
          {running ? "Pause" : "Start"}
        </button>
        <button className={`${button} border border-border`} onClick={() => choose(minutes)}>
          Reset
        </button>
      </div>
    </div>
  );
}

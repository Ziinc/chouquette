import { useState } from "react";

export function Counter() {
  const [count, setCount] = useState(0);
  return (
    <div className="size-full flex-col items-center justify-center gap-4 bg-background text-foreground">
      <p className="text-2xl font-bold">Count: {count}</p>
      <button className="px-4 py-2 rounded-md bg-primary text-primary-foreground" onClick={() => setCount(c => c + 1)}>
        Increment
      </button>
    </div>
  );
}

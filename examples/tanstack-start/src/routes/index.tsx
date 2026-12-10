import { Link, createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useState } from "react";

/** Runs on the server half, in the same process, with Node's APIs. */
const greet = createServerFn({ method: "POST" }).handler(async () => `Hello from Node ${process.versions.node.split(".")[0]}`);

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const [greeting, setGreeting] = useState("");
  return (
    <main className="size-full flex-col items-center justify-center gap-4">
      <h1 className="text-2xl font-bold">Home</h1>
      <button className="px-4 py-2 rounded-md bg-[#0f172a] text-white" onClick={async () => setGreeting(await greet())}>
        Greet
      </button>
      {greeting && <p>{greeting}</p>}
      <Link to="/about">About</Link>
    </main>
  );
}

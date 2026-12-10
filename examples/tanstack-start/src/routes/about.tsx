import { Link, createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/about")({ component: About });

function About() {
  return (
    <main className="size-full flex-col items-center justify-center gap-4">
      <h1 className="text-2xl font-bold">About us</h1>
      <Link to="/">Home</Link>
    </main>
  );
}

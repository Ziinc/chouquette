import Link from "next/link";

export default function About() {
  return (
    <main className="flex-col gap-2">
      <h1 className="text-2xl font-bold">About us</h1>
      <Link href="/">Back home</Link>
    </main>
  );
}

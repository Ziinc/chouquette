import Link from "next/link";

export default function Home() {
  return (
    <main className="flex-col gap-2">
      <h1 className="text-2xl font-bold">Home</h1>
      <Link href="/about">About</Link>
    </main>
  );
}

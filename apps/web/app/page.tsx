import { ApiStatus } from "./api-status";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <h1 className="text-5xl font-bold tracking-tight">
        <span className="bg-gradient-to-l from-electric to-violet bg-clip-text text-transparent">وصل</span>{" "}
        <span lang="en" dir="ltr">Wasl AI</span>
      </h1>
      <p className="text-lg">وكلاء أذكياء. أعمال أذكى.</p>
      <p className="text-lg" lang="en" dir="ltr">
        Intelligent Agents. Smarter Business.
      </p>
      <ApiStatus />
    </main>
  );
}

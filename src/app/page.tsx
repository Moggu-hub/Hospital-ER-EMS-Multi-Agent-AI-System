export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-12">
      <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">
          Sprint 0 Foundation
        </p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">
          Hospital ER/EMS Multi-Agent AI System
        </h1>
        <p className="mt-3 text-sm text-slate-600">
          Core foundation, database schema, security verification harness, and
          stateless document worker are initialized. Authentication and LINE OA
          workflows will be enabled in Sprint 1.
        </p>
      </div>
    </main>
  );
}

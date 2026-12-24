// The series writer is closed (D-07). Its chapters are ordinary bot batches now: story-bot carries the story on
// with the series' own summary and style (see _shared/series.ts), and every batch waits for the owner's approval.
// This answer stays so that an old schedule or link gets a clear reply. It reads and writes nothing.
Deno.serve(() =>
  new Response(JSON.stringify({ error: "The series writer is closed. Series chapters are written as bot batches and wait for approval.", code: "CLOSED" }), {
    status: 410,
    headers: { "Content-Type": "application/json" },
  })
);

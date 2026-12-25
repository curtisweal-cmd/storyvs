// Deno tests for the chapter-length config. Run: deno test supabase/functions/_shared/config/
// Two changes from the handed-over tests:
//  - "form_gap not lining up": the original used 40000/50000, which DOES line up with
//    novella.total.max and novel.total.min, so it could never fail. It now uses 39999/50001.
//  - "bot_production": the original only re-read a value it had just set. It now checks the
//    shipped bot numbers against the locked spec (2,200–5,000, up to three repairs, never trim or fail).
import { assertEquals, assertThrows } from "jsr:@std/assert@1";
import {
  loadChapterLengthConfig,
  semanticCheck,
  ConfigError,
  type ChapterLengthConfig,
} from "./chapterLengthConfig.ts";
import config from "./chapter-length.config.json" with { type: "json" };

// deno-lint-ignore no-explicit-any
function withMut(mut: (c: any) => void): ChapterLengthConfig {
  // deno-lint-ignore no-explicit-any
  const c: any = structuredClone(config);
  mut(c);
  return c;
}

Deno.test("shipped config loads and validates", () => {
  const cfg = loadChapterLengthConfig(structuredClone(config));
  assertEquals(cfg.meta.store_unit, "words");
  assertEquals(cfg.meta.manuscript_page_words, 250);
  assertEquals(cfg.chapter.class, "soft_signal");
});

Deno.test("shipped config passes every semantic check", () => {
  assertEquals(semanticCheck(structuredClone(config) as ChapterLengthConfig), []);
});

Deno.test("target outside chapter range is rejected", () => {
  const c = withMut((c) => { c.forms.novel.target = 9000; });
  assertEquals(semanticCheck(c).some((e) => e.includes("target outside chapter range")), true);
});

Deno.test("chapters.allowed=false with non-zero chapter range is rejected", () => {
  const c = withMut((c) => { c.forms.flash_fiction.chapter.max = 500; });
  assertEquals(semanticCheck(c).some((e) => e.includes("chapters.allowed=false")), true);
});

Deno.test("chapters.allowed=true with zero chapter range is rejected", () => {
  const c = withMut((c) => { c.forms.novel.chapter = { min: 0, max: 0 }; });
  assertEquals(semanticCheck(c).some((e) => e.includes("chapters.allowed=true")), true);
});

Deno.test("form_gap not lining up with any form is rejected", () => {
  const c = withMut((c) => { c.form_gap = { x: { low: 39999, high: 50001, behaviour: "warn_not_block" } }; });
  const errs = semanticCheck(c);
  assertEquals(errs.some((e) => e.includes("form_gap.x: low 39999")), true);
  assertEquals(errs.some((e) => e.includes("form_gap.x: high 50001")), true);
});

Deno.test("unknown hard gate id is rejected when registry supplied", () => {
  const c = withMut((c) => { c.hard_gates = ["nonexistent_gate"]; });
  const errs = semanticCheck(c, { knownHardGateIds: new Set(["total_below_form_min"]) });
  assertEquals(errs.some((e) => e.includes("unknown rule id")), true);
});

Deno.test("registry check is skipped when no list is supplied", () => {
  const c = withMut((c) => { c.hard_gates = ["anything"]; });
  assertEquals(semanticCheck(c, {}).length, 0);
});

Deno.test("schema failure throws ConfigError", () => {
  assertThrows(() => loadChapterLengthConfig({ meta: {} }), ConfigError);
});

Deno.test("chapter length cannot be made a hard gate", () => {
  const c = withMut((c) => { c.chapter.class = "hard_gate"; });
  assertThrows(() => loadChapterLengthConfig(c), ConfigError);
});

Deno.test("shipped bot numbers follow the locked spec", () => {
  const b = config.bot_production;
  assertEquals(b.accept_min >= 2200 && b.accept_max <= 5000, true);
  assertEquals(b.target_words >= b.accept_min && b.target_words <= b.accept_max, true);
  assertEquals(b.max_rewrite_attempts, 3);
  assertEquals(b.on_long, "warn"); // never trim
  assertEquals(b.on_short === "fail", false); // never fail a batch on length
});

Deno.test("bot target outside the accept band is rejected", () => {
  const c = withMut((c) => { c.bot_production.target_words = 6000; });
  assertEquals(semanticCheck(c).some((e) => e.includes("target_words outside")), true);
});

Deno.test("workbook seeds sit inside their bands", () => {
  const c = withMut((c) => { c.genres.romance.seed_words = 9000; });
  assertEquals(semanticCheck(c).some((e) => e.includes("genres.romance: seed_words outside")), true);
});

Deno.test("every chaptered form carries its workbook target inside its band", () => {
  for (const [name, f] of Object.entries(config.forms)) {
    // deno-lint-ignore no-explicit-any
    const form = f as any;
    if (name === "flash_fiction") continue;
    assertEquals(typeof form.target === "number" && form.target >= form.chapter.min && form.target <= form.chapter.max, true);
  }
});

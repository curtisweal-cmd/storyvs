// Turns the design preview into a working TEST copy with login and AI on and payments off.
// node test-copy/build.mjs <preview folder> <output folder> <supabase url> <publishable key> <supabase-js umd file>
// Run it again whenever the design changes. It stops if the preview no longer looks as expected.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [src, out, url, key, sdk] = process.argv.slice(2);
if (!sdk) throw new Error("Usage: build.mjs <preview> <out> <supabase url> <publishable key> <supabase-js file>");
if (!/^sb_publishable_/.test(key)) throw new Error("Use the publishable key only, never a secret key.");

let html = readFileSync(join(src, "index.html"), "utf8");
function swap(find, put, what) {
  const hits = html.split(find).length - 1;
  if (hits !== 1) throw new Error(`${what}: expected 1 match, found ${hits}. The preview has changed, so update build.mjs.`);
  html = html.replace(find, () => put);
}
function cut(re, put, what) {
  const hits = [...html.matchAll(new RegExp(re.source, re.flags + "g"))];
  if (hits.length !== 1) throw new Error(`${what}: expected 1 match, found ${hits.length}. The preview has changed, so update build.mjs.`);
  html = html.replace(re, () => put);
}

cut(/<title>[^<]*<\/title>/, '<title>StoryVerse test copy</title>\n<meta name="robots" content="noindex">\n<link rel="manifest" href="./manifest.webmanifest">', "title");
html = html.replace(/<meta name="claude:search"[^>]*>\n?/, "");
cut(/<script>try\{if\(!localStorage\.sv_stories\)[^\n]*<\/script>/, '<script src="./assets/supabase.js"></script>', "sample stories");
cut(/const SUPABASE_URL='[^']*';/, `const SUPABASE_URL=${JSON.stringify(url)};`, "database address");
swap("const SUPABASE_KEY='PASTE';", `const SUPABASE_KEY=${JSON.stringify(key)};`, "database key");
cut(/<script>\n\/\/ Preview only:[\s\S]*?<\/script>/, `<script>
// Test copy: payments stay off until launch day.
window._packs=[];
loadPacks=async()=>{$('packList').replaceChildren();$('payNote').textContent='Buying credits opens on launch day.'};
buyPack=()=>showToast('Buying credits opens on launch day.');
billingAction=async()=>showToast('Plus opens on launch day. No payment was taken.');
activateBetaPlus=async()=>showToast('Plus opens on launch day.');
loadMembership=async()=>{
 membershipActive=false;const buy=$('membershipBuy');buy.disabled=true;buy.textContent='Opens on launch day';buy.style.display='block';
 $('membershipManage').style.display='none';$('membershipBeta').style.display='none';
};
loadMembership();loadPacks();
// Invited accounts need no confirmation email here, so log straight in after signing up.
if(sb){
 const signUp=sb.auth.signUp.bind(sb.auth);
 sb.auth.signUp=async a=>{const r=await signUp(a);return r.error||r.data?.session?r:sb.auth.signInWithPassword({email:a.email,password:a.password})};
}
</script>`, "preview stand-ins");
cut(/<script src="\.\/assets\/labels\.js[^"]*"><\/script>\n?/, "", "labels");
for (const left of ["Preview only", "labels.js", "'PASTE'"]) if (html.includes(left)) throw new Error("Still in the page: " + left);

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(src, "assets"), join(out, "assets"), { recursive: true });
rmSync(join(out, "assets/labels.js"), { force: true });
for (const f of ["app-icon.svg", "favicon.svg"]) if (existsSync(join(src, f))) cpSync(join(src, f), join(out, f));
cpSync(sdk, join(out, "assets/supabase.js"));
writeFileSync(join(out, "index.html"), html);
writeFileSync(join(out, "manifest.webmanifest"), JSON.stringify({
  name: "StoryVerse test copy", short_name: "SV test", id: "./", start_url: "./", scope: "./", display: "standalone",
  background_color: "#080713", theme_color: "#080713",
  icons: [{ src: "./app-icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }],
}, null, 1));
writeFileSync(join(out, "_headers"), "/*\n  X-Robots-Tag: noindex\n  Cache-Control: no-cache\n");
console.log("Built", out);

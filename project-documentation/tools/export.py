"""Regenerate Traos documentation appendices, Mermaid/SVG, HTML and PDF exports.

Uses only local source files and local Chromium; does not start the application.
"""

from __future__ import annotations

import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import html
from html.parser import HTMLParser
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import unquote, urlsplit

import markdown
from playwright.sync_api import sync_playwright
from pypdf import PdfReader

DOCS = Path(__file__).resolve().parents[1]
ROOT = DOCS.parent
FILES = sorted(DOCS.glob("0[1-9]-*.md"))

CSS = """
:root { color-scheme: light; --ink:#19362e; --accent:#a32932; }
* { box-sizing:border-box; }
body { margin:0; color:#25382f; background:#f1f4f0; font:15px/1.65 'Segoe UI',Arial,sans-serif; }
main { max-width:1120px; margin:28px auto; padding:45px 56px; background:white; border-top:6px solid var(--accent); }
.brand { color:var(--accent); font-size:11px; font-weight:700; letter-spacing:2px; text-transform:uppercase; }
h1,h2,h3 { color:var(--ink); line-height:1.25; }
h1 { font-size:35px; margin:14px 0 23px; }
h2 { font-size:23px; border-bottom:1px solid #d9e2da; padding-bottom:8px; margin:35px 0 16px; }
h3 { font-size:17px; margin:24px 0 10px; }
a { color:#8c2630; text-decoration:none; overflow-wrap:anywhere; }
a:hover { text-decoration:underline; }
p,li { overflow-wrap:anywhere; }
code { font:0.86em/1.5 Consolas,'Courier New',monospace; background:#f0f4f0; padding:1px 4px; overflow-wrap:anywhere; }
pre { background:#f0f4f0; padding:15px; border-left:3px solid #729183; white-space:pre-wrap; overflow-wrap:anywhere; }
pre code { padding:0; background:transparent; }
table { width:100%; border-collapse:collapse; font-size:12px; margin:18px 0; table-layout:fixed; }
th { text-align:left; background:#e5eee6; color:var(--ink); }
td,th { border:1px solid #d3ddd5; padding:8px 9px; vertical-align:top; overflow-wrap:anywhere; }
tr:nth-child(even) td { background:#f8faf7; }
.diagram { margin:22px 0; padding:16px; border:1px solid #d6e0d7; background:#fcfdfb; text-align:center; break-inside:avoid; }
.diagram img { display:block; width:100%; height:auto; max-height:650px; object-fit:contain; }
figcaption { font-size:11px; color:#5a6d61; margin-top:8px; }
.toc { border-left:3px solid #a32932; background:#f8faf7; padding:14px 20px; font-size:13px; margin:22px 0; }
.toc ul { margin:3px 0; }
.toc>ul>li>ul { display:none; }
.library { display:flex; gap:18px; flex-wrap:wrap; font-size:12px; border-bottom:1px solid #dde4db; padding-bottom:15px; }
@page { size:A4; margin:17mm 14mm 19mm; }
@media print {
  body { background:white; font-size:9pt; line-height:1.48; }
  main { max-width:none; margin:0; padding:0; border-top:3px solid var(--accent); }
  .brand { margin-top:8px; font-size:8pt; }
  h1 { font-size:25pt; margin:12px 0 18px; }
  h2 { font-size:15pt; margin:22px 0 10px; break-after:avoid; }
  h3 { font-size:11pt; break-after:avoid; }
  p { orphans:3; widows:3; }
  li { margin-bottom:3px; }
  pre { font-size:7.8pt; padding:9px; }
  table { font-size:7.4pt; line-height:1.4; margin:12px 0; }
  td,th { padding:5px 6px; }
  thead { display:table-header-group; }
  tr { break-inside:avoid; }
  .diagram { padding:9px; margin:15px 0; }
  .diagram img { max-height:190mm; }
  .toc { font-size:8pt; padding:8px 14px; }
  .library { display:none; }
  a { color:#4a6055; }
}
"""


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def write(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8", newline="\n")


def table(columns, rows):
    def cell(item):
        return str(item).replace("|", "\\|").replace("\n", " ")
    return "\n".join([
        "| " + " | ".join(columns) + " |",
        "| " + " | ".join("---" for _ in columns) + " |",
        *["| " + " | ".join(cell(v) for v in row) + " |" for row in rows],
    ]) + "\n"


def append_after(file: Path, marker: str, content: str):
    source = read(file)
    if marker not in source:
        raise ValueError(f"Missing marker {marker} in {file}")
    write(file, source.split(marker)[0] + marker + "\n\n" + content)


def generate_appendices():
    app = read(ROOT / "apps/api/src/app.ts")
    mounts = dict((router, prefix) for prefix, router in re.findall(
        r'app\.use\(\s*"([^"]+)"\s*,\s*(\w+Router)\s*\)', app))
    all_routes = []
    sections = []
    for path in sorted((ROOT / "apps/api/src/routes").glob("*.routes.ts")):
        source = read(path)
        routes = re.findall(r'(\w+Router)\.(get|post|put|patch|delete|options|head)\(\s*"([^"]+)"', source)
        rows = []
        for router, method, route in routes:
            if router not in mounts:
                raise ValueError(f"Unknown mounted router {router}")
            prefix = mounts[router]
            endpoint = prefix.rstrip("/") + ("" if route == "/" else route)
            row = [method.upper(), f"`{endpoint}`"]
            rows.append(row)
            all_routes.append((method.upper(), endpoint, path.name))
        sections.append(f"### {path.stem.replace('.routes', '')}\n\nSource: [routes](../apps/api/src/routes/{path.name}). Router-wide middleware and service policies also apply.\n\n" + table(["Method", "Mounted path"], rows))
    webhook = [m for m in re.findall(r'app\.(get|post|put|patch|delete)\(\s*"([^"]+)"', app)]
    for method, route in webhook:
        all_routes.append((method.upper(), route, "app.ts"))
    sections.append("### Direct app registrations\n\n" + table(["Method", "Path"], [[m.upper(), f"`{r}`"] for m, r in webhook]))
    schema = read(ROOT / "prisma/schema.prisma")
    blocks = re.findall(r'^(model|enum) (\w+) \{(.*?)^\}', schema, re.M | re.S)
    model_names = {name for kind, name, body in blocks if kind == "model"}
    model_rows = []
    enum_rows = []
    for kind, name, body in blocks:
        if kind == "enum":
            vals = [line.strip() for line in body.splitlines() if line.strip() and not line.strip().startswith("//")]
            enum_rows.append([f"`{name}`", ", ".join(f"`{v}`" for v in vals)])
            continue
        scalar = []
        relations = []
        keys = []
        for line in body.splitlines():
            match = re.match(r'\s*(\w+)\s+([\w\[\]?]+)(.*)', line)
            if not match:
                continue
            field, typ, attrs = match.groups()
            if typ.rstrip("?[]") in model_names:
                relations.append(field)
            else:
                scalar.append(field)
                if "@id" in attrs or "@unique" in attrs:
                    keys.append(field)
        tenant = [x for x in ["agencyId", "branchId", "branchIds", "userId", "tripId", "bookingId"] if x in scalar]
        model_rows.append([f"`{name}`", ", ".join(tenant) or "Indirect / platform / public", ", ".join(keys) or "Composite/schema-defined", ", ".join(relations) or "None declared"])
    sha = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    append_after(FILES[0], "<!-- GENERATED-APPENDICES -->",
        f"## Appendix A. Static API registration inventory\n\nGenerated from the working tree at export time; baseline commit `{sha}`. Includes {len(all_routes)} explicit Express method/path registrations across {len(sections)-1} route files plus direct app routes. Static parsing does not expand aliases or prove authorization, request schemas, runtime reachability or response contracts. Public static assets and the Next.js location handler are separate.\n\n" +
        "\n".join(sections) + "\n## Appendix B. Prisma model dictionary\n\n" +
        f"{len(model_rows)} declared models. This dictionary records tenant/parent identifiers, scalar identity keys and relation field names; it is not a complete field/SQL specification. See [the schema](../prisma/schema.prisma) for types, nullability, indexes, constraints, defaults and historical fields. A model without an agency column can still contain tenant-private data through parent ownership.\n\n" +
        table(["Model", "Tenant / parent identifiers", "Scalar ID / unique fields", "Relation fields"], model_rows) +
        "\n## Appendix C. Schema enums\n\n" + table(["Enum", "Values"], enum_rows))
    page_rows = []
    for path in sorted((ROOT / "apps/web/app").rglob("page.tsx")):
        rel = path.relative_to(ROOT / "apps/web/app")
        parts = [p for p in rel.parts[:-1] if not (p.startswith("(") and p.endswith(")"))]
        route = "/" + "/".join(parts)
        page_rows.append([f"`{route}`", f"[page source](../{path.relative_to(ROOT).as_posix()})"])
    append_after(FILES[2], "<!-- GENERATED-PAGES -->",
        f"## Appendix A. Next.js page-file inventory\n\n{len(page_rows)} page files, excluding layouts and route handlers. Route groups in parentheses are omitted from URLs. Aliases, guards and redirects can change the effective destination; [next.config.ts](../apps/web/next.config.ts), [proxy.ts](../apps/web/proxy.ts) and the page implementation take precedence. This inventory is not a claim of completed browser QA. The current dedicated platform tree is `/super-admin/dashboard`; legacy `/platform` roots redirect through the proxy.\n\n" + table(["File-derived route", "Implementation"], page_rows))
    shared = read(ROOT / "packages/shared/src/team-access.ts")
    operation_block = re.search(r'const operations = \[(.*?)\];', shared, re.S).group(1)
    operations = re.findall(r'"([\w:]+)"', operation_block)
    permission_section = shared.split("export const standardRolePermissions")[1].split("export function")[0]
    role_grants = {}
    for name, body in re.findall(r'(AGENT|BRANCH_ADMIN|AGENCY_ADMIN): (operations|\[.*?\])', permission_section, re.S):
        role_grants[name] = sorted(set((operations if body == "operations" or "...operations" in body else []) + re.findall(r'"([\w:]+)"', body)))
    if len(role_grants) != 3:
        raise ValueError("Shared role format changed; update parser")
    codes = sorted(set(sum(role_grants.values(), [])))
    rows = [[f"`{code}`"] + ["Yes" if code in role_grants[role] else "-" for role in ["AGENCY_ADMIN", "BRANCH_ADMIN", "AGENT"]] for code in codes]
    append_after(FILES[3], "<!-- GENERATED-PERMISSIONS -->",
        "## Appendix A. Exact standard permission map\n\nGenerated from [packages/shared/src/team-access.ts](../packages/shared/src/team-access.ts). This is the authoritative standard runtime contract, not a dump of the database's RolePermission rows. Authentication uses this shared map for standard roles even when stored grants differ. Super Admin is omitted because authentication bypasses permission membership while enforcing its explicit mutation boundary. Custom-role grants and deployed role identity/scope must be reviewed separately.\n\n" + table(["Permission", "Agency owner", "Branch admin", "Employee"], rows))
    return {"baseline_commit": sha, "express_registrations": len(all_routes), "prisma_models": len(model_rows), "schema_enums": len(enum_rows), "next_page_files": len(page_rows), "standard_permission_codes": len(codes)}


def check_links():
    errors = []
    checked = 0
    for file in DOCS.glob("*.md"):
        source = re.sub(r'```.*?```', '', read(file), flags=re.S)
        for target in re.findall(r'\]\(((?:[^()\n]|\([^()\n]*\))+)\)', source):
            target = target.strip().strip("<>")
            if re.match(r'^[a-z]+:', target, re.I) or target.startswith("#"):
                continue
            path = unquote(target.split("#")[0])
            if not (file.parent / path).exists():
                errors.append(f"{file.name}: {target}")
            checked += 1
    if errors:
        raise ValueError("Broken local links: " + json.dumps(errors))
    return checked


def render_diagram(task):
    mmd, svg, cli, browser = task
    if svg.exists() and svg.stat().st_mtime >= mmd.stat().st_mtime:
        return svg
    config = DOCS / "tools/puppeteer.local.json"
    command = ["node", str(cli), "-i", str(mmd), "-o", str(svg), "-b", "transparent", "-t", "neutral", "--size", "1600", "-p", str(config), "-c", str(DOCS / "tools/mermaid-config.json"), "-q"]
    result = subprocess.run(command, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if result.returncode or not svg.exists():
        raise RuntimeError(f"Mermaid failed {mmd.name}: {result.stderr} {result.stdout}")
    return svg


def check_html_links():
    class Links(HTMLParser):
        def __init__(self):
            super().__init__()
            self.refs = []
            self.ids = set()

        def handle_starttag(self, tag, attrs):
            attrs = dict(attrs)
            if "id" in attrs:
                self.ids.add(attrs["id"])
            if tag == "a" and "href" in attrs:
                self.refs.append(attrs["href"])

    errors = []
    checked = 0
    parsed = {}
    for file in (DOCS / "html").glob("*.html"):
        parser = Links()
        parser.feed(read(file))
        parsed[file.resolve()] = parser
    for file, parser in parsed.items():
        for target in parser.refs:
            if re.match(r"^[a-z]+:", target, re.I):
                continue
            parts = urlsplit(target)
            dest = (file.parent / unquote(parts.path)).resolve() if parts.path else file
            checked += 1
            if not dest.exists():
                errors.append(f"{file.name}: {target}")
            elif parts.fragment and dest in parsed and unquote(parts.fragment) not in parsed[dest].ids:
                errors.append(f"{file.name}: missing anchor {target}")
    if errors:
        raise ValueError("Broken HTML links: " + json.dumps(errors))
    return checked


def markdown_html(file, diagrams):
    source = read(file)
    count = 0
    def replacement(match):
        nonlocal count
        count += 1
        svg = diagrams[(file.stem, count)]
        data = base64.b64encode(svg.read_bytes()).decode()
        return f'\n<figure class="diagram"><img alt="{file.stem} figure {count}" src="data:image/svg+xml;base64,{data}"><figcaption>Figure {file.stem[:2]}-{count:02d}</figcaption></figure>\n'
    source = re.sub(r'```mermaid\s*\n(.*?)```', replacement, source, flags=re.S)
    md = markdown.Markdown(extensions=["tables", "fenced_code", "toc", "sane_lists"], extension_configs={"toc": {"toc_depth": "2-2"}})
    body = md.convert(source)
    title = re.search(r'^# (.+)', source, re.M).group(1)
    # Numbered-document references are local HTML siblings. Source links resolve
    # back to the repository. PDF links resolve to the PDF output directory.
    def fix_href(match):
        target = html.unescape(match.group(1))
        if re.match(r'^[a-z]+:', target, re.I) or target.startswith("#"):
            return match.group(0)
        parts = urlsplit(target)
        if re.match(r'^0[1-9]-.*\.md$', parts.path):
            dest = str(Path(parts.path).with_suffix(".html"))
        else:
            dest = "../" + parts.path
        if parts.fragment:
            dest += "#" + parts.fragment
        return f'href="{html.escape(dest, quote=True)}"'
    body = re.sub(r'href="([^"]+)"', fix_href, body)
    nav = '<nav class="library"><a href="index.html">Documentation library</a>' + ''.join(f'<a href="{f.stem}.html">{f.stem[:2]}</a>' for f in FILES) + '</nav>'
    heading_end = body.index("</h1>") + 5
    body = body[:heading_end] + '<nav class="toc" aria-label="Contents"><strong>Contents</strong>' + md.toc + '</nav>' + body[heading_end:]
    return f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{html.escape(title)}</title><style>{CSS}</style></head><body><main>{nav}<div class="brand">Traos / DigolTech / Project documentation</div>{body}</main></body></html>'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mermaid-cli", type=Path, required=True, help="Path to @mermaid-js/mermaid-cli/src/cli.js")
    parser.add_argument("--browser", type=Path, required=True, help="Local Chromium executable")
    parser.add_argument("--skip-appendices", action="store_true")
    args = parser.parse_args()
    if not args.mermaid_cli.exists() or not args.browser.exists():
        parser.error("Mermaid CLI and Chromium paths must exist")
    facts = generate_appendices() if not args.skip_appendices else {
        key: value for key, value in json.loads(read(DOCS / "tools/validation-report.json")).items()
        if key in {"baseline_commit", "express_registrations", "prisma_models", "schema_enums", "next_page_files", "standard_permission_codes"}
    }
    write(DOCS / "tools/puppeteer.local.json", json.dumps({"executablePath": str(args.browser), "args": ["--no-sandbox"]}))
    diagram_paths = {}
    tasks = []
    for file in FILES:
        for i, source in enumerate(re.findall(r'```mermaid\s*\n(.*?)```', read(file), re.S), 1):
            source = source.rstrip() + "\n"
            mmd = DOCS / f"diagrams/{file.stem[:2]}-{i:02d}.mmd"
            svg = mmd.with_suffix(".svg")
            if not mmd.exists() or read(mmd) != source:
                write(mmd, source)
            diagram_paths[(file.stem, i)] = svg
            tasks.append((mmd, svg, args.mermaid_cli, args.browser))
    with ThreadPoolExecutor(max_workers=3) as pool:
        for svg in pool.map(render_diagram, tasks):
            print(f"Rendered {svg.name}", flush=True)
    for file in FILES:
        write(DOCS / f"html/{file.stem}.html", markdown_html(file, diagram_paths))
    cards = "".join(f'<li><a href="{f.stem}.html">{html.escape(read(f).splitlines()[0][2:])}</a> - <a href="../pdf/{f.stem}.pdf">PDF</a> - <a href="../{f.name}">Markdown</a></li>' for f in FILES)
    write(DOCS / "html/index.html", f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Traos documentation library</title><style>{CSS}</style></head><body><main><div class="brand">Traos / DigolTech</div><h1>Project documentation</h1><p>Architecture, operational flows, modules, access and ownership. Repository snapshot: 21 December 2026. The module-flow guide covers 40 modules with conditional, back/cancel/backdrop and recovery paths.</p><ul>{cards}</ul><p><a href="../README.md">Reading guide</a> | <a href="../DOCUMENTATION-PLAN.md">Plan and delivery record</a> | <a href="../REVIEW-REPORT.md">Code review corrections</a></p><p>All diagrams are embedded; these pages work offline. Source links point back to the local repository. Implementation documentation is separate from production acceptance.</p></main></body></html>')
    results = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=str(args.browser), headless=True)
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        for file in FILES:
            page.goto((DOCS / f"html/{file.stem}.html").as_uri(), wait_until="load")
            page.evaluate("document.fonts.ready")
            bad_images = page.locator("img").evaluate_all("xs => xs.filter(x => !x.complete || !x.naturalWidth).length")
            overflow = page.evaluate("Math.max(0, document.documentElement.scrollWidth - innerWidth)")
            if bad_images or overflow > 1:
                raise ValueError(f"HTML rendering problem: {file.name}, images={bad_images}, overflow={overflow}")
            page.emulate_media(media="print")
            output = DOCS / f"pdf/{file.stem}.pdf"
            output.parent.mkdir(exist_ok=True)
            page.pdf(path=str(output), format="A4", print_background=True, display_header_footer=True,
                     header_template='<div></div>', footer_template='<div style="width:100%;font-size:8px;color:#617567;margin:0 14mm;display:flex;justify-content:space-between"><span>TRAOS / Project documentation</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
                     margin={"top": "17mm", "right": "14mm", "bottom": "19mm", "left": "14mm"}, prefer_css_page_size=True)
            page.emulate_media(media="screen")
            reader = PdfReader(output)
            texts = [p.extract_text() or "" for p in reader.pages]
            if not texts or "Traos" not in texts[0] or any(len(t.strip()) < 50 for t in texts):
                raise ValueError(f"PDF text validation failed: {file.name}")
            results.append({"document": file.stem, "pdf_pages": len(texts), "pdf_bytes": output.stat().st_size, "embedded_diagrams": sum(1 for key in diagram_paths if key[0] == file.stem), "broken_images": bad_images, "html_horizontal_overflow_px": overflow})
            print(f"Exported {file.stem}: {len(texts)} PDF pages", flush=True)
        browser.close()
    report_path = DOCS / "tools/validation-report.json"
    if not report_path.exists():
        write(report_path, "{}\n")
    checked = check_links()
    html_checked = check_html_links()
    pdf_hashes = {path.name: hashlib.sha256(path.read_bytes()).hexdigest() for path in (DOCS / "pdf").glob("*.pdf")}
    write(DOCS / "tools/validation-report.json", json.dumps({"generated_at_utc": datetime.now(timezone.utc).isoformat(), **facts, "mermaid_diagrams_rendered": len(tasks), "local_markdown_links_checked": checked, "broken_local_links": [], "local_html_links_checked": html_checked, "broken_local_html_links": [], "documents": results, "pdf_total_pages": sum(doc["pdf_pages"] for doc in results), "pdf_sha256": pdf_hashes, "application_tests_rerun": False, "production_verified": False, "visual_review": {"completed": False, "instruction": "Review the latest PDFs; record coverage and preserve PDF hashes."}}, indent=2) + "\n")
    print(f"Validated {checked} local links; {len(tasks)} Mermaid diagrams; {len(FILES)} PDFs.", flush=True)


if __name__ == "__main__":
    main()

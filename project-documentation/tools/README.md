# Documentation exporter

The Markdown documents are the editable source. `export.py` generates API/model/page/permission appendices from local source, extracts Mermaid blocks, renders SVGs, embeds them into standalone HTML, and prints all five numbered PDFs with a local headless Chromium browser. It checks local Markdown/HTML links, diagram loading, browser horizontal overflow and PDF text/page presence.

The exporter never starts the application or accesses a database/provider. It writes only within `project-documentation`. Dependencies can be installed outside the application workspace so its lockfile is unaffected.

## Setup on Windows

```powershell
python -m pip install -r project-documentation/tools/requirements.txt
$env:PUPPETEER_SKIP_DOWNLOAD='true'
npm install --prefix "$env:LOCALAPPDATA/Temp/traos-doc-tools" @mermaid-js/mermaid-cli@12.2.0 puppeteer
python -m playwright install chromium
```

Use the actual installed Chromium executable path; Playwright cache versions vary. `python -m playwright install --dry-run chromium` identifies the expected installation location. The initial export used a preinstalled local Chromium browser. Mermaid and Python dependencies are tooling, not application runtime dependencies.

## Build

```powershell
python project-documentation/tools/export.py --mermaid-cli "$env:LOCALAPPDATA/Temp/traos-doc-tools/node_modules/@mermaid-js/mermaid-cli/src/cli.js" --browser "C:/path/to/chrome.exe"
bunx prettier --write 'project-documentation/*.md' 'project-documentation/tools/*.md' 'project-documentation/tools/*.json'
python project-documentation/tools/export.py --skip-appendices --mermaid-cli "$env:LOCALAPPDATA/Temp/traos-doc-tools/node_modules/@mermaid-js/mermaid-cli/src/cli.js" --browser "C:/path/to/chrome.exe"
```

The second export preserves formatted appendices. Without `--skip-appendices`, generated content after the marker comments is replaced. Do not manually maintain that generated content. If source formatting changes beyond the parser's supported patterns, update the parser and compare counts with the source before publishing. `validation-report.json` records inventory counts on full builds; a final formatting-only build retains those inventory counts.

The local Puppeteer configuration contains only a browser path and is ignored by Git. Mermaid sources are cached by their source file timestamps; after changing Mermaid configuration, remove the corresponding generated SVGs and rebuild to force rerendering.

## Review

Open `../html/index.html` and inspect all five documents. Render representative PDF pages with Poppler or PyMuPDF and check diagrams, tables, text size, page numbering, margins and section breaks. The generated validation report is artifact verification, not application test results. Keep temporary page renders in ignored `tools/review/`.

Source links in HTML point into the local repository; Markdown source files may be offered as downloads by a browser. Links to sibling documents resolve to HTML. PDF rendering preserves selectable text and embeds diagrams. Preserve the Markdown and HTML alongside PDFs for users who need editable source or easier table navigation.

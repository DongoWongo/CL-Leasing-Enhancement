# NodeJS Considerations

**Project Ascent – Leasing Enhancement (Tenant Summary frontend)** · 4 November 2026, corrected 30 November 2026 · Prepared by Yong Xiang Wong

## Summary

- **Node.js is a build tool only.** It turns the source code into one static HTML file. That file is the
  only thing deployed to CRM. Node.js does not run in CRM, on any server or on users' PCs.
- **CSA AL-2026-148 does not apply.** It covers Next.js, which we don't use.
- **CSA AL-2026-154 (CVE-2026-111497)** is a flaw in the Brotli compression library. The build uses a
  patched Node.js version. No project package calls Node's Brotli decoder; npm itself contains one
  (section 2).
- **Recommendation:** build in an Azure DevOps pipeline on Microsoft-hosted agents, so no laptop needs
  Node.js.
- **Backup plan:** reduce the dependencies from 264 to 121 packages, clearing all current audit
  findings, and make the project refuse unpatched Node.js versions. This was tried and measured on
  4 November 2026, then reverted.

## 1. How the page is built and where Node.js runs

```
Source code (TypeScript, React, Microsoft Fluent UI)
      │  build: npm ci → TypeScript check → Vite   ← Node.js runs only here
      ▼
dist/index.html  (one static file, ~710 KB, no Node.js inside)
      │  uploaded as a CRM web resource
      ▼
Runs in the user's browser inside Sales Hub, as the signed-in user, with their own security roles
```

| Location | Node.js present? |
|---|---|
| Build machine (developer PC or pipeline agent) | Yes, only while installing and building |
| Dynamics 365 / Dataverse | No. CRM serves a static HTML file. |
| Servers | No. There is no server component. |
| Users' PCs | No. The page runs in Microsoft Edge. |

## 2. Clarifications

| Point | Clarification |
|---|---|
| The Node.js advisory AL-2026-148 applies | AL-2026-148 covers **Next.js**, a web server framework that runs on Node.js. We use neither Next.js nor any server. |
| Node.js runs in production | No. Production only receives the static HTML file (section 1). |
| CVE-2026-111497 is a Node.js-only flaw | It is a flaw in **Brotli**, a compression library that Node.js includes. Microsoft's guidance also names .NET, PowerShell 7, Visual Studio, Git for Windows, Chromium and Electron. Avoiding Node.js alone doesn't remove the exposure; patching does. |
| Any Node.js installation is exploitable | Exploitation needs an application that **decompresses attacker-supplied Brotli data**. A scan of the project's installed packages found no call to Node's Brotli decoder. npm, which ships with Node.js, does contain one: it requests gzip or deflate by default, but would decode a Brotli reply from the registry or a proxy. Using a patched Node.js version is therefore the actual safeguard. |
| Our Node.js still reports Brotli 1.2.0, so it's vulnerable | Node.js applied the upstream fix to its own copy of Brotli ("cherry-picked") without changing the version label. The build machine runs Node.js 26.13.0, which is later than the fixed 26.12.1. A constant added by the fix is present, which confirms it is installed. |
| `npm audit` findings mean the deployed page is vulnerable | `npm audit` flags every installed package, used or not. See section 3. |

## 3. Current risk position

| Area | Status |
|---|---|
| Node.js version | 26.13.0, patched for CVE-2026-111497. |
| Known vulnerabilities | On 9 December 2026 `npm audit` reported **6 moderate and 1 critical** findings. The critical one is in `cross-spawn` (command injection on Windows when launching programs), reached through the same chain (`write-excel-file` → `archiver` → `glob` → `cross-spawn`); a non-breaking `npm audit fix` updates one package. The moderate ones come from advisories in `glob` and `minimatch`, plus the 4 packages that depend on them (`archiver`, `archiver-utils`, `zip-stream`, `write-excel-file`). All of them trace back to the Excel library `write-excel-file`, whose flagged code is for writing files from Node.js. A text search of the deployed file found none of the flagged helper packages. |
| Supply chain | 11 direct dependencies, 264 packages in total. Exact versions are pinned in `package-lock.json` with SHA-512 integrity hashes, which `npm ci` verifies on every install. |
| Deployed file | Static HTML and JavaScript only. It reads Tenant Summary through the standard CRM Web API with the user's own permissions. It contains no credentials and no confidential lease columns. |
| Remaining risk | The machine that builds (patching, malware), and audit findings that are harmless here but still need explaining. Sections 4 and 5 address these. |

## 4. Recommendation: Azure DevOps pipeline

On each change, a pipeline on a **Microsoft-hosted agent** would:
1. install a pinned, patched Node.js LTS version,
2. run `npm ci` (exact versions, integrity-checked),
3. run `npm audit` and fail the build on high or critical findings,
4. run `npm run build`, including the TypeScript error check,
5. publish `dist/index.html` as the build artefact.

Deployment stays as today: the artefact is uploaded to the web resource and published. This can be
automated later with Power Platform Build Tools.

**Benefits**
- No Node.js on any laptop.
- Repeatable, logged builds.
- Source code kept in a company-controlled repository, replacing zip backups.

**Trade-off:** no instant local preview. Changes are checked in DEV after each pipeline run.

**Request:** an Azure DevOps project and repository, and permission to run pipelines on
Microsoft-hosted agents.

## 5. Backup plan: reduce dependencies and pin Node.js

Use this plan if the pipeline is delayed or not approved, or alongside it as extra hardening. It was
applied to the project, built and measured, then reverted pending a decision. The Excel writer would
need to be written again, and the result checked in DEV.

| | Current | With the backup plan |
|---|---|---|
| Direct dependencies | 11 | 9 |
| Total installed packages | 264 | 121 |
| `npm audit` findings | 6 moderate, 1 critical (9 December 2026) | 0 (measured 4 November) |
| Deployed file size | ~710 KB | ~580 KB |

**Changes**
1. **Replace `write-excel-file` with our own Excel writer.** It is about 200 lines with no libraries. An
   `.xlsx` file is a ZIP of XML files, and modern browsers can build ZIP files natively. This removes
   the package chain that contains all of the audit findings. Checked by script (not opened in Excel), it produced a well-formed workbook with
   6,000+ rows, special characters, Chinese text, a frozen header row and wrapped cells.
2. **Remove `@vitejs/plugin-react` and its Babel compiler chain.** Vite's built-in compiler handles
   the code instead. The page was rebuilt but not retested in a browser. The expected loss is in local preview: saving a file
   reloads the page instead of keeping its state.
3. **Pin the Node.js version.** Add `engines` (`^22.23.4 || ^24.22.1 || >=26.12.1`) to `package.json`
   and `engine-strict=true` to `.npmrc`. `npm` then refuses to install on any Node.js version without
   the CVE-2026-111497 fix.

**Remaining dependencies after the plan:**
- React and React DOM (Meta),
- Fluent UI and TypeScript (Microsoft),
- Vite and `vite-plugin-singlefile` (widely used open-source build tools),
- type definitions for React.

## 6. Fallbacks if Node.js cannot be used anywhere

| Option | Effort | Result |
|---|---|---|
| Rewrite in plain HTML, CSS and JavaScript (no build step, no libraries) | About 3–4 days plus 1 day of DEV testing (estimate) | Same features and similar look. More hand-written UI code to maintain. |
| Standard CRM view of the Tenant Summary table | Under an hour, no code | Search, filters and native Export to Excel. No landing page, group-company search or summary lists. |

## Sources

- CSA, AL-2026-148 (Next.js): <https://www.csa.gov.sg/alerts-and-advisories/alerts/al-2026-148/>
- CSA, AL-2026-154 (CVE-2026-111497): <https://www.csa.gov.sg/alerts-and-advisories/alerts/al-2026-154/>
- Microsoft MSRC, "Patch now: PHP2Shell, Brotli, eMudhra": <https://www.microsoft.com/en-us/msrc/blog/2026/10/patch-now-php2shell-brotli-emudhra-guidance-for-customers>
- Node.js, October 2026 security releases: <https://nodejs.org/en/blog/vulnerability/october-2026-security-releases>
- Node.js 26.12.1 release notes (Brotli fix): <https://nodejs.org/en/blog/release/v26.12.1>

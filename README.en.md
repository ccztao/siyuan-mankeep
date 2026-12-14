[中文](README.md) | English

# Mankeep Contacts

Manage contacts, relationships, organization history, birthdays, interactions and ledgers inside SiYuan.

**One person, one document. Structured data lives in a native SiYuan database.**

Local-first · native database · four themes · exportable and recoverable · no telemetry

## Why Mankeep

- **Not a contact silo**: every person has both a SiYuan document and a database row. You can use search, backlinks, references and sync as usual.
- **Relationships you can see**: related people, schools, companies, groups and dated experience become a relationship graph with focus, search, privacy mode and PNG export.
- **Data that survives**: interactions, anniversaries, ledgers, organization records and logos are mirrored into a normal SiYuan document named `人脉数据备份` (Contacts Backup). If you keep the person documents, contacts database and backup document, the business data can be restored after reinstalling.

## Recent fixes

### 1.1.0

- Added JSON store schema version guards and migration foundations.
- Added copyable startup diagnostics for troubleshooting.
- Continued splitting Workbench: startup detection, backup snapshots, exports, topbar search, interaction notes and view titles.
- Removed pinyin-pro in favor of Intl.Collator plus polyphonic-surname homophone mapping; index.js about 910 KB → 623 KB, gzip about 348 KB → 206 KB.
- Fixed startup-timeout semantics and preserved user preferences on reinitialization; stale-write conflicts now auto-refresh.
- Hardened packaging: reject dotfiles and verify required files and version consistency.
- Added a local E2E smoke script and CI workflow.

<details>
<summary>View previous versions</summary>

### 1.0.5

- Added cross-window revision checks: stale writes now ask for a refresh instead of silently overwriting.
- Expanded storage transaction locking and conflict regression tests.

### 1.0.4

- Added Vitest unit tests and GitHub Actions CI.
- Added JSON storage queues and Web Locks; refresh requests are queued instead of dropped.
- Added keyboard navigation to the custom select (arrows, Home / End, Enter, Escape).
- Extracted workspace startup detection into its own module.
- Updated the four-theme showcase image and shipped CHANGELOG with the package.

### 1.0.3

- Fixed bottom navigation covering content on mobile with the default theme.
- Fixed the Neo theme not being full screen and missing the close button on mobile.

### 1.0.2

- Fixed coordinates being cleared automatically while editing an address.
- Coordinates are kept after address changes and are removed only by Clear coordinates.
- Stale coordinates are kept but not used for the old address; pick or paste a new point to update.
- Fixed the top toolbar jumping in height when switching to Calendar.

### 1.0.1

- Fixed the startup status text not being rendered.
- Startup now shows host-document lookup, workspace initialization, database and field preparation.
- If the old host document or old data is not found within 10 seconds, a new workspace is created.
- Initialization then proceeds at the computer's own speed without a fixed 10-second cutoff.
- Normal opens check the old workspace silently; status is shown only when the check is slow or fails.

### 1.0.0

- First open-source release under the MIT License.
- Source, README, screenshots and releases now live in `ccztao/siyuan-mankeep`.
- Organization sorting, map scope, search and dropdown behavior remain stable.
- Fixed a startup hang after uninstalling and deleting the notebook, then reinstalling; startup now shows host-document lookup and initialization progress.

### 0.59.7

- Organizations can sort by name or recently added, with ascending / descending direction.
- Removed province / city / district filtering from Organizations.
- Removed the duplicate search field from the Graph page.
- Removed the workspace migration entry.

### 0.59.6

- Replaced map province filters with All / Default area scope modes.
- Added a Default area setting (city or district) for map focus.
- Organization names on the map now open organization details.
- Home and office addresses accept pasted longitude/latitude.
- Removed the redundant missing-coordinate hint.

### 0.59.5

- Home, Contacts, Organizations, Graph and Map share one fixed top-bar search field.
- The Graph "By organization" dropdown can search full or short organization names.
- The Map stays visible and fits the current filter; missing coordinates are counted and can be filled manually.
- Map scope is now All / Default area, with the default city or district chosen in Settings.

### 0.59.4

- Fixed multiple dropdowns opening at once, menus clipped by the window, and wrapped options.
- Fixed the truncated "Province" label.
- Home columns are equal height with aligned bottoms.
- Sidebar subtitle changed from MANKEEP to 人脉管理.

### 0.59.3

- Removed province/city/district filters from Contacts; use group and recent-interaction filters instead.
- Recent interaction filter supports 7 / 30 / 90 days and never interacted.
- Upcoming birthdays and anniversaries now sit side by side on Home.
- Home columns are equal height with aligned bottoms.

### 0.59.2

- **Fixed the blank screen after uninstalling and reinstalling**: Mankeep now verifies that the notebook, host document and database referenced by its settings still exist. If they were deleted or moved, it rediscovers or rebuilds them from the original notebook name, so clearing the plugin data directory is no longer required.
- If automatic recovery fails, the initialization wizard is shown instead of a blank page.
- Recovery never deletes person documents, the contacts database or the Contacts Backup document.

</details>

## Features

### Home and contacts

| Capability | Description |
| --- | --- |
| Home dashboard | Contact count, upcoming birthdays, overdue contacts and recent interactions |
| Quick search | Home, Contacts, Organizations, Graph and Map share one top-bar search field at a fixed position |
| Graph organization search | Search organization names directly in the By organization dropdown |
| Province / city / district | Cascading selectors for native place and current city; organizations sort by name/recently added and direction, with All / Default area map scope |
| Recent interaction filter | Filter contacts by interactions in the last 7 / 30 / 90 days, or never interacted |
| Cards / table | Two list views with groups, tags, sorting and pagination |
| Custom dropdowns | All filters and form dropdowns use the same floating menu instead of native select |
| Group-colored avatars | Avatar colors match the relationship graph groups |
| Two-page detail | Page 1: profile, organization history and anniversaries. Page 2: interactions and ledger |
| One-click actions | Call a phone number, send email, or open a home address in the selected map app |
| Contact photo | Upload, change or remove a contact photo; compressed images stay in local plugin data |
| Card fields | Choose which fields appear on contact cards: organization, phone, WeChat, email, birthday, tags and group |
| Backlinks and tasks | Backlink count beside each contact; open the source list and add a source to an interaction with that contact |
| Interface language | Switch Chinese / English in Settings; user data is not translated and changes apply immediately |

### Task Manager integration

- In the Task Manager plugin, `@contact` inserts a real SiYuan block reference instead of a custom protocol link.
- Mankeep shows a backlink badge on contact cards and table rows, for example `↗ 3`.
- Click a badge to list every source document and referenced block; multiple references from the same document are kept as separate rows.
- Each backlink has an **Add interaction** action that opens the interaction form with the contact, date and note prefilled. The note automatically removes `@` and the mentioned contact name.
- Counts use one batched SQL query and a 30-second cache, so scrolling and typing never trigger repeated index scans.

### Organizations and experience

- Separate records for schools, companies, government bodies and groups, with logo, short name, address and notes.
- Schools support faculties/departments; companies support departments. Departments can be selected directly when adding experience.
- Each experience supports department, role/degree, start/end dates and status.
- Company records support founded date, registered capital, paid-in capital, legal representative and website.
- **Organization details show the office address only**, with a link to the selected map app.

### Calendar, interactions and ledger

- Monthly calendar with Gregorian/lunar birthdays, anniversaries and interactions.
- Click a date to create an interaction and select multiple contacts. A shared event is written to every participant.
- Interaction types: meeting, phone call, voice call, video call, message, gift and other. Meetings support a location.
- Interactions are synced into a "往来记录" section in each person document.
- Anniversaries repeat yearly and appear on the home page.
- Ledger supports money/items/favors, direction, due date, settlement and overdue state.

### Map

![Global map (illustration)](https://gcore.jsdelivr.net/gh/ccztao/siyuan-mankeep@main/screenshots/global-map.jpg)

- Aggregates home addresses and current company addresses, grouping contacts by address.
- Home and company addresses support precise point selection and store six-decimal GCJ-02 coordinates.
- Reuse an existing home address and share its coordinates; a family only needs to locate once.
- The global map shows all saved coordinates: red for home, blue for company. Click a marker to see the address and contacts.
- Choose **Amap (default), Baidu Maps or Google Maps** in Settings for opening addresses.
- External map links never include contact or organization names; only coordinates/address are passed.
- An Amap Web Service Key enables door-level search by community, road or POI.
- Map scope can be All or the Default area configured in Settings (city or district level).
- Organization names in map cards and marker popups open the organization detail.
- Home and office addresses accept pasted "longitude, latitude" from Amap without using the map picker.

### Relationship graph

![Relationship graph (illustration)](https://gcore.jsdelivr.net/gh/ccztao/siyuan-mankeep@main/screenshots/graph.jpg)

- Bidirectional relationships and organization history arranged as a compact force-directed graph.
- Node size by connection count and color by group; focus on me, focus on an organization, and search highlighting.
- Zoom, drag, fit to view and re-layout.
- **Privacy mode keeps surnames and hides given names**; organization names stay visible.
- **PNG export**: keeps the current theme, edges, nodes and organization logos; no dot grid; 6× resolution.

### Data and recovery

- vCard 3.0 import/export, with common 2.1/4.0 forms, folded lines, GBK and quoted-printable support.
- JSON export containing interactions, anniversaries, ledgers, organization records and experience.
- Interactions, anniversaries, ledgers, organization records and logos are mirrored into `人脉数据备份`.
- If the plugin and its private data are removed, keeping the person documents, contacts database and backup document is enough to restore business data.
- Restore from backup, or sync existing interactions into person documents with one click.

### Themes

![Four themes](https://gcore.jsdelivr.net/gh/ccztao/siyuan-mankeep@main/screenshots/theme-showcase.jpg)

LinkedIn Blue, Warm Orange and Pine Green. Switch in Settings → Theme Colors. Light and dark modes are both supported.

## UI

Liquid Glass surfaces, blurred panels, inner highlights, soft shadows and pill controls. Open Mankeep from the top bar on desktop; mobile has a full-screen entry.

## Installation

Install and enable **Mankeep Contacts** from the SiYuan marketplace.

The first launch takes a little time to create the Mankeep notebook, contacts database and document. Wait for initialization to finish before entering data. Existing notebooks/documents with the same name are reused without being overwritten.

## Development

```bash
pnpm install
pnpm dev       # watch build to dev/
pnpm build     # production build to dist/
pnpm check     # TypeScript type check
pnpm test      # Vitest unit tests
pnpm e2e       # local Playwright smoke (needs running SiYuan; set SIYUAN_URL / SIYUAN_TOKEN / CHROME_PATH)
pnpm verify    # check + test + build + package
pnpm package   # create package.zip
```

## Data and recovery

| Data | Location |
| --- | --- |
| Person documents, contacts database | Native SiYuan documents / database |
| Interactions, anniversaries, ledger, organization records, home coordinates | Plugin JSON, mirrored to `人脉数据备份` |
| Settings, theme, workspace anchors, Amap key | Plugin JSON |
| Backup document | Normal SiYuan document `人脉数据备份` |

To restore:

1. Reinstall the plugin.
2. Use the original notebook name during initialization; the existing contacts database is reused.
3. Go to Settings → Data Export → Restore from backup document.

Theme preferences are not included in the backup. If the backup document is also deleted, private plugin data cannot be recovered.

After uninstalling and reinstalling, if the original notebook, host document or database was moved or removed, Mankeep rediscovers or rebuilds the host document and database from the original notebook name instead of showing a blank page; if recovery fails, the initialization wizard is shown.

## Known limitations

- No AI recognition, meeting-note capture, or CardDAV/CalDAV sync.
- A contact can have multiple organization experiences. The database organization column shows the current primary organization; full history lives in plugin data.
- The graph only shows related people and organization history; it does not infer relationships.
- Map search depends on OpenStreetMap/Photon or an Amap Web Service Key. Without a key, coverage of Chinese communities and POIs is limited.

## Support the developer

If Mankeep is useful to you, you are welcome to scan the code and buy the developer a coffee. Thank you for your support.

![Appreciation code](https://gcore.jsdelivr.net/gh/ccztao/siyuan-mankeep@main/screenshots/appreciation.jpg)

## License

This project is open source under the [MIT License](LICENSE).

See [CHANGELOG.md](CHANGELOG.md) for release history.

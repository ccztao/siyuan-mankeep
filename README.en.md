[中文](README.md) | English

# Mankeep Contacts

Manage contacts, relationships, organization history, birthdays, interactions and ledgers inside SiYuan.

**One person, one document. Structured data lives in a native SiYuan database.**

Local-first · native database · exportable and recoverable · no telemetry

## Why Mankeep

- **Not a contact silo**: every person has both a SiYuan document and a database row. You can use search, backlinks, references and sync as usual.
- **Relationships you can see**: related people, schools, companies, groups and dated experience become a relationship graph with focus, search, privacy mode and PNG export.
- **Data that survives**: interactions, anniversaries, ledgers, organization records and logos are mirrored into a normal SiYuan document named `人脉数据备份` (Contacts Backup). If you keep the person documents, contacts database and backup document, the business data can be restored after reinstalling.

## Recent updates

### 1.1.1

- Improved NAS web and large-data experience: search indexing and debounce, parallel loading, graph layout caching, and only writing changed contact fields.
- Safer restore: validate the backup, show a summary, and roll back using a safety snapshot on failure.
- Added schema version guards across all JSON stores; diagnostics now persist across reloads.
- Keyboard accessibility: modal focus trap, keyboard-openable contact rows, and dropdown ARIA fixes.

See [CHANGELOG.md](CHANGELOG.md) for the full history and release notes.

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

## Privacy and network

This plugin contains no analytics, tracking or error-reporting service and never uploads contact data automatically.

Address search and map features request third-party services such as OpenStreetMap, Nominatim, Photon or Amap when you use them. Those requests may include the searched address, coordinates or Amap key, but never your contact list or settings.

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

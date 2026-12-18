# Import Blinko notes into Papra

Papra notes can take a Blinko 1.8 export. Recycled notes are skipped. Active notes are copied with their content, type, tags, pinned state, archived state, created and updated times, and attachments when the file bytes are in the export.

Blinko type `0` becomes a quick note (`blinko`). Type `1` becomes a note. A note in the recycle bin (`isRecycle`) is not imported. Archived notes that are still active are imported and stay archived.

Do not commit a real export. The commands below use a file you keep outside the repository.

## Export from Blinko

In Blinko 1.8.9, open Settings and export notes as JSON, or download the `.bko` backup. A `.bko` file is a zip archive: rename a copy to `.zip` if you want to inspect it. The JSON inside has a `notes` array. Each note looks like the Blinko note record (`id`, `type`, `content`, `isArchived`, `isRecycle`, `isTop`, `createdAt`, `updatedAt`, `tags`, `attachments`).

Attachment bytes are stored when any of these are true:

- the attachment has `dataBase64`, `contentBase64`, or `base64`
- the `.bko` / `.zip` archive also contains the file named by the attachment `path` or `name`
- you pass `--attachments-dir` pointing at a folder of those files for a JSON export

An attachment record without bytes is counted as missing and does not block the note.

## Command

From the repository root, with the Papra server environment that points at the database you want to fill:

```bash
pnpm --filter @papra/app-server notes:import-blinko -- \
  --file /path/to/blinko-export.json \
  --organization-id org_yourOrganizationId
```

Optional flags:

- `--attachments-dir /path/to/files` when the JSON export does not embed attachment bytes
- `--user-id usr_yourUserId` to record who imported the notes
- `--dry-run` to print counts without writing

A `.bko` or `.zip` file can be passed as `--file` instead of JSON. The script prints counts only (`imported`, `updated`, `skippedRecycle`, `attachmentsStored`, `attachmentsMissing`). It does not print note text. Running it again updates the same notes instead of duplicating them.

The same file can be imported from the web Notes page with **Import from Blinko**. The Android app shows the notes after the next refresh because they are stored on the Papra server for the organization.

## What a small export contains

This example is fake and is safe to keep in a ticket. It has two active type `1` notes and six recycled type `0` notes. Only the two active notes are imported. The attachment belongs to an active note, so it is stored.

```json
{
  "notes": [
    {
      "id": 1,
      "type": 1,
      "content": "Example payroll note #payroll",
      "isArchived": false,
      "isRecycle": false,
      "isTop": true,
      "createdAt": "2024-03-01T08:00:00.000Z",
      "updatedAt": "2024-03-04T08:00:00.000Z",
      "tags": [{ "tag": { "name": "payroll" } }],
      "attachments": [
        {
          "name": "timesheet.txt",
          "type": "text/plain",
          "dataBase64": "aG91cnM9NDA="
        }
      ]
    }
  ]
}
```

Add six objects with `"type": 0` and `"isRecycle": true` if you want the dry run to report `skippedRecycle: 6`.

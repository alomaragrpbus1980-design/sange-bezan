# Sange bezan

Year-end calculation for a fabric shop. A web page with login. It works without internet and shares the numbers between devices.

This repository is public, so it holds only the app. **Never put a backup file, a photo, or a secret or service_role key here.** Shop numbers live only in the account, behind the login.

## Put it online

1. **Supabase:** run the files in `supabase/migrations` once, in the order of their names, in the SQL editor of a new project.
2. **Supabase, Authentication:**
   - Anybody with the address can make an account ("Create account"). For that, turn off "Confirm email" under Sign In / Providers, Email. The built-in email of Supabase reaches only the members of the Supabase organization, so other people would never get the link.
   - Set the minimum password length to 12.
   - With an own mail sender (Emails, SMTP Settings), "Confirm email" can be on again, and a forgotten password also works for everybody.
   - Under URL Configuration, set the Site URL to the address of the page, and add the same address with `?reset=1` to the redirect URLs.
3. **`docs/config.js`:** write the project URL and the publishable key. Both are public by design.
4. **GitHub, Settings, Pages:** deploy from the branch `main`, folder `/docs`.
5. Sign in, then Shop profile, "Open a backup" brings in the numbers from the HTML file.

After changing any file in `docs`, also change the version in the first lines of `docs/sw.js` and the date in the first line of `docs/boot.js`, or devices keep the old one.

## How the data is kept safe

- Each row and each file belongs to one account. The database checks this itself (row level security), so changing the page does not help anybody.
- Without a login nothing can be read. With a login only the own rows can be read, added or changed.
- Two devices changing different lines: both stay. The same field: the newer one stays, and the first page shows both to choose from.
- Devices that are open call each other through Supabase Realtime when something is new. The call holds no shop data. Without it they ask every 6 seconds.
- `tests/security.sql` checks the rules. Everything it does is rolled back.
- The PIN locks the result, the Shop profile and the opened app on a device. It is a screen lock: only a slow hash is kept, five wrong tries ask for the password, and a new device always needs the password.
- One account can hold about 30 MB of pages and 150 MB of files, so one person cannot fill the free space.
- On the free plan Supabase pauses a project after about a week without use. The app then says so and keeps new changes on the device.

- Every changed or removed page is kept as it was in `docs_old`: all versions for 2 days, then the first and the last one of each day for 400 days, at most 40 MB for one account. Only the database can write or remove them. The page "Get back lost data" reads them.
- Unsent changes are written twice on the device (localStorage and IndexedDB), so a crash does not lose them. One browser has one active window.
- Deleting a user in Supabase deletes all of that account, with its earlier versions. Never do that to make space.

## Backup file

`SANGEBEZAN1\n`, 16 bytes salt, 12 bytes iv, then AES-256-GCM. The key is PBKDF2-SHA256 of the account password, 600,000 rounds. Older backups are open JSON and can still be read. Inside:

Plain JSON: one entry for each page or box, `"<id>": { ... }`, and the photos under `"_files": { "<id>": { "ty": type, "d": base64 } }`. Rows point to photos with `files: [{ "i": "<file id>", "n": name }]`.

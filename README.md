# Sange bezan

Year-end calculation for a fabric shop. A web page with login. It works without internet and shares the numbers between devices.

This repository is public, so it holds only the app. **Never put a backup file, a photo, or a secret or service_role key here.** Shop numbers live only in the account, behind the login.

## Put it online

1. **Supabase:** run `supabase/migrations/20261227090000_sange_bezan.sql` once in the SQL editor of a new project.
2. **Supabase, Authentication:**
   - Turn off "Allow new users to sign up". Accounts are made by hand under Users, Add user.
   - Set the minimum password length to 12.
   - Under URL Configuration, set the Site URL to the address of the page, and add the same address with `?reset=1` to the redirect URLs.
3. **`docs/config.js`:** write the project URL and the publishable key. Both are public by design.
4. **GitHub, Settings, Pages:** deploy from the branch `main`, folder `/docs`.
5. Sign in, then Shop profile, "Open a backup" brings in the numbers from the HTML file.

After changing any file in `docs`, also change the version in the first lines of `docs/sw.js`, or devices keep the old one.

## How the data is kept safe

- Each row and each file belongs to one account. The database checks this itself (row level security), so changing the page does not help anybody.
- Without a login nothing can be read. With a login only the own rows can be read, added or changed.
- Two devices changing different lines: both stay. The same field: the newer one stays, and the first page shows both to choose from.
- `tests/security.sql` checks the rules. Everything it does is rolled back.
- On the free plan Supabase pauses a project after about a week without use. The app then says so and keeps new changes on the device.

## Backup file

Plain JSON: one entry for each page or box, `"<id>": { ... }`, and the photos under `"_files": { "<id>": { "ty": type, "d": base64 } }`. Rows point to photos with `files: [{ "i": "<file id>", "n": name }]`.

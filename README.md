# تطبيق الدروس مس فاطمة (Student Fees)

An offline Arabic (RTL) web app (PWA) that tracks students' monthly fees per group. You install it on an Android phone from Chrome.

- No server and no account. All data is saved on the phone (`localStorage`).
- Backup and restore: الإعدادات ← حفظ نسخة احتياطية (shares a `.json` file to WhatsApp or Drive)
- Export to Excel: a CSV file with Arabic text that opens correctly in Excel

## Files
| File | What it is |
|---|---|
| `index.html` | Page shell |
| `styles.css` | Styles (light and dark) |
| `app.js` | All app logic and data |
| `sw.js` | Service worker that makes the app work offline |
| `manifest.webmanifest`, `icons/` | Lets the app be installed on the phone |

## Deploy (HTTPS is required to install the app)
**GitHub Pages:**
1. Create a new repo on github.com, e.g. `student-fees`.
2. From this folder:
   ```
   git init && git add . && git commit -m "init"
   git branch -M main
   git remote add origin https://github.com/<user>/student-fees.git
   git push -u origin main
   ```
3. Go to Repo → Settings → Pages → Source: `main` / root → Save.
4. The URL will be `https://<user>.github.io/student-fees/`

**Netlify Drop (fastest):** drag this folder onto https://app.netlify.com/drop

## Install on Android
Open the URL in Chrome, then ⋮ → **Add to Home screen / Install app**.

## ⚠️ Important
- The data belongs to the URL. If you change the URL, the data will not appear there. Save a backup on the old URL first, then restore it on the new one.
- After you change any file, increase `CACHE` in `sw.js` (`daftar-v1` → `daftar-v2`). The phone then picks up the new version on its next launch, or the one after.
- Uninstalling the app or clearing Chrome's data for the site deletes the data. Keep backups.

## Data model (`localStorage["daftar.v1"]`)
```
students: [{id, name, phone, parentPhone, notes}]
groups:   [{id, name, fee, schedule, notes, members: [{sid, since: "YYYY-MM"}]}]
payments: [{id, studentId, groupId, month: "YYYY-MM", amount, due, paidAt (ISO), notes}]
```
A student's status for a month is the sum of `amount` compared with `due`: full, partial or not paid. `due` is saved with the first payment of the month, so changing a group's fee later does not change past months.

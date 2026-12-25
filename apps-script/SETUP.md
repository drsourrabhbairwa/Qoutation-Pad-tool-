# Connect the company Google Sheet (one time, about 5 minutes)

1. Open Google Sheets with the company Google account and make a new blank sheet. Name it, for example, **Amitek Quotations Record**.
2. In that sheet, open **Extensions → Apps Script**.
3. Delete the code that is there. Copy all of `apps-script/Code.gs` from this repo and paste it. Press **Save**.
4. At the top, choose the function **setup** and press **Run**. Google asks for permission: choose your account → **Advanced** → **Go to project** → **Allow**. The three tabs (Quotations, Items, Activity) are now made.
5. Press **Deploy → New deployment**. Click the gear icon and choose **Web app**.
   - Execute as: **Me**
   - Who has access: **Anyone**
   Press **Deploy** and copy the **Web app URL** (it ends with `/exec`).
6. Paste that URL into `js/config.js` in this repo, in `url: '...'`, and commit. (Or send the URL to Claude to do it.)

If you change `Code.gs` later, use **Deploy → Manage deployments → Edit → Version: New version**, so the same URL keeps working.

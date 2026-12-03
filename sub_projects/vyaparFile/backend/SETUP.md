# Phone verification and customer sheet: setup (about 20 minutes)

This connects VyaparFile to a Google Sheet owned by **vyaparaitraders@gmail.com**. When someone verifies their phone, one row is saved: name, phone, how they verified, dates, consent. **No Form 16, PAN or tax figures are ever sent or saved.**

```
Customer's browser  --(name, phone, OTP)-->  Google Apps Script  --> sends OTP via WhatsApp / SMS
                                                     |
                                                     +--> Google Sheet "VyaparFile Users" (owner: vyaparaitraders@gmail.com)
```

## 1. Create the script (as vyaparaitraders@gmail.com)

1. Sign in to Google as **vyaparaitraders@gmail.com**, open https://script.google.com and click **New project**. Name it `VyaparFile Verify`.
2. Replace the editor contents with everything in `backend/Code.gs`.
3. Click the gear (**Project Settings**), tick **Show "appsscript.json" manifest file**, go back to the editor, open `appsscript.json` and replace it with `backend/appsscript.json`.
4. Choose the function **setup** in the toolbar and click **Run**. Approve the permissions (Google shows an "unverified app" screen for your own script: **Advanced > Go to VyaparFile Verify**). The log prints a link to the new Google Sheet **VyaparFile Users**. It is also in that account's Google Drive.

## 2. Add your message provider keys (never in the code)

In **Project Settings > Script properties**, add the properties for the channel(s) you want. Customers can pick WhatsApp or SMS, so set up at least one.

**WhatsApp (Meta Cloud API)**
| Property | Value |
|---|---|
| `WA_TOKEN` | Permanent access token (create a System User in Meta Business settings) |
| `WA_PHONE_ID` | Phone number ID from the WhatsApp Cloud API dashboard |
| `WA_TEMPLATE` | Name of your approved template, e.g. `vyaparfile_otp` |
| `WA_LANG` | Template language code, e.g. `en` |

Create the template in WhatsApp Manager: category **Authentication**, with a **copy code** button. Approval usually takes minutes.

**SMS (MSG91)**
| Property | Value |
|---|---|
| `MSG91_AUTHKEY` | Your MSG91 auth key |
| `MSG91_TEMPLATE_ID` | OTP template id. In India the sender ID and template must be registered under DLT first |

`HMAC_SECRET` is created automatically on first use. Do not share it.

## 3. Publish it as a web app

1. **Deploy > New deployment > Web app**.
2. **Execute as: Me (vyaparaitraders@gmail.com)**. **Who has access: Anyone**.
3. Click **Deploy** and copy the **Web app URL** (it ends in `/exec`).

## 4. Connect the app

Open `app/config.js` and paste the URL:

```js
window.VF_CONFIG = { API_URL: "https://script.google.com/macros/s/AKfy.../exec" };
```

Then redeploy the website (see the main README). The Content-Security-Policy already allows `script.google.com` and nothing else.

## 5. Test it

Open the site, calculate a return, go to the last step and verify with **your own** number. Check that a row appears in the sheet and the OTP arrives. Try a wrong code and ask for several codes in a row to see the limits.

## Safety rules built in

| Control | Setting |
|---|---|
| OTP validity | 5 minutes, single use, stored only as a keyed hash |
| Wrong guesses | 5, then the code is burned |
| Requests | 3 codes per phone per 10 minutes, 500 per day in total (`CFG` in `Code.gs`) |
| Bot trap | A hidden form field; bots that fill it get no message |
| Names | Letters only, so nobody can plant spreadsheet formulas |
| Session | A signed token valid 30 days on the customer's own device |
| Erasure | The app's "Delete my details" button removes the customer's row |

## Running it responsibly

- Keep the Sheet private to the owner account. It contains personal data (name and phone). Share only with people who need it, and prefer "view" access.
- The consent checkbox text lives in `app/app.js` (`VerifyCard`). Publish a privacy notice that matches it: what you collect (name, phone), why (verification and filing support), how long you keep it, and how to ask for deletion (the in-app button, or email vyaparaitraders@gmail.com).
- Use the contact details only for what customers agreed to. Marketing messages on WhatsApp need separate opt-in.
- WhatsApp and SMS cost money per message. The daily cap is your safety limit; lower it while testing.
- After changing `Code.gs`, use **Deploy > Manage deployments > Edit > New version**, otherwise the live URL keeps the old code.
- Limits: a static site cannot truly enforce the lock, since someone technical could skip the screen in their own browser. The purpose here is to capture verified customers, not to protect paid content. When paid plans arrive, the server must enforce access (see `docs/SAAS_PLAN.md`).

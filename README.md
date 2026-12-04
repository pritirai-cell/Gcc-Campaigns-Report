# GCC Projects · Performance dashboard

A static site for GitHub Pages, built on the same design as the Bird Song by Ratnaakar dashboard. It has no server and nothing to build.

Projects covered: Tiger Downtown (Ajman), Binghatti Properties Projects (Dubai), Al Majid Marsa Al Arab (Sharjah), Azizi Florence (Sharjah), Lilac By Damac (Dubai), Azizi Venice (Dubai).

## Put it live (one time, about 5 minutes)

1. Create a new **public** repository on GitHub, for example `gcc-report`.
2. Upload everything in this folder to the repository root, keeping the folders as they are: `index.html`, `assets/`, `data/`, `.nojekyll`, `README.md`.
3. Open **Settings → Pages**. Set *Source* to **Deploy from a branch**, pick `main` / `/ (root)`, and click Save.
4. After a minute the site is at `https://<your-username>.github.io/gcc-report/`.

## Logins

| Who | Username | Password | Sees |
|---|---|---|---|
| PropertyPistol team | `TeamPistol` | `Pistol@123` | Every report tab, plus Data & publish, Visits & EOI, Settings |
| View only | `TeamGCC` | `GCC@123` | Overall, Daily, Weekly, Monthly, Campaigns |

Usernames are not case-sensitive. Passwords are.

## Project switcher

The **Project** dropdown at the top shows one project, or **All GCC projects** combined. The combined Overall tab has a *By project* table; click a row to open that project.

## Campaigns tab

- **Campaign performance**: spend, share of spend, leads, QL, CPL and CPQL for each campaign.
- **Date-wise spend by campaign**: one row per campaign and one spend column per date, with a total for each campaign and a *Total per day* row. Use the ₹ + AED / ₹ / AED buttons to pick the currency, and **Download CSV** to export it. Ranges longer than 62 days show the last 62 days.

## INR and AED

Spend is read in INR from the ad reports. Every money figure shows AED underneath, using the rate set under *Settings → Currency* (default ₹25.90 = 1 AED). Change it there and publish.

## Daily routine (PropertyPistol)

1. Download the three files: the Google Ads daily campaign report (CSV), the Meta Ads daily campaign report (.xlsx or .csv) and the CRM lead export.
2. Sign in as `TeamPistol` → **Data & publish** → drop each file in its box. Each box confirms the dates, the spend, and how many campaigns matched a GCC project.
3. **Visits & EOI**: add site visits, EOI and bookings by date, project and channel.
4. Check the Overall tab, then click **Publish**.

Re-uploading replaces only the dates the new file covers.

## How campaigns and leads are sorted into projects

- Each project has keywords (*Settings → Project matching*). A campaign whose name contains a keyword belongs to that project; the longest match wins.
- Campaigns that match no project (for example Indian mandates in the same ad account) are left out of every number. You can assign any campaign by hand under *Campaign to project*; that choice sticks through later uploads.
- CRM leads are matched by *Project Name* / *Enquiry*, then by *campaign_name*. Leads from other projects are skipped.

## How the numbers are counted

Same rules as the Ratnaakar dashboard: only performance-marketing sources count (Website, Incoming_Call_whatsapp and WhatsApp count as Google Search; Google-Discovery as Demand Gen; Facebook as Meta). Test leads are dropped. QL = Lead Qualifying Status "Q".

## Publishing

**With a token:** create a fine-grained token at GitHub → Settings → Developer settings → Fine-grained tokens, with access to this repository only and **Contents: Read and write**. Paste it in *Publish to GitHub*.

**Without a token:** click **Download data.json**, then upload it into the repo's `data` folder on GitHub.

This dashboard saves its browser data under its own keys, so it does not mix with the Ratnaakar dashboard, even on the same github.io account.

## Privacy

`data/data.json` holds only daily counts. Anyone who finds the file in a public repository can read it; the login hides the page, it does not lock the file.

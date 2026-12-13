# Goshen Bible Life International Gospel Ministry: website

**Live at https://goshenbiblelifeinternational.com**

This is the complete website for Goshen Bible Life International Gospel Ministry, Osogbo, Osun State, Nigeria.
Everything needed to change it, publish it and look after it is in this folder.

- **Church:** Goshen Bible Life International Gospel Ministry (Founder and Senior Pastor: Pastor Adams Alabi-Araoye)
- **Built by:** Watling Web & Tech (David Adesina), December 2026, free of charge
- **Running cost:** about £0 a month for the hosting. The only regular bill is the yearly domain renewal at GoDaddy.

> **Pastor, or anyone taking over: start here.**
> 1. Read **"Who owns what"** below, so you know which accounts matter.
> 2. Read **[MAINTENANCE.md](MAINTENANCE.md)**. It explains, in plain English, the few things that keep the website
>    running, what the emails from AWS and GoDaddy mean, what to do if something goes wrong, and how to hand over to someone new.
> 3. The rest of this page is for whoever makes changes to the website. You don't need to understand it to keep the site running.

---

## Contents

1. [Who owns what](#1-who-owns-what)
2. [How the website works (in plain English)](#2-how-the-website-works-in-plain-english)
3. [What's in this folder](#3-whats-in-this-folder)
4. [Setting up a computer to work on the site (once)](#4-setting-up-a-computer-to-work-on-the-site-once)
5. [Changing the website's content](#5-changing-the-websites-content)
6. [Publishing changes](#6-publishing-changes)
7. [Changing the hosting (Terraform)](#7-changing-the-hosting-terraform)
8. [The golden rules](#8-the-golden-rules)
9. [Undoing a mistake](#9-undoing-a-mistake)
10. [Quick troubleshooting](#10-quick-troubleshooting)
11. [How the site is built: design, speed and security](#11-how-the-site-is-built-design-speed-and-security)
12. [The announcements editor (the Pastor's phone)](#12-the-announcements-editor-the-pastors-phone)

---

## 1. Who owns what

The church owns everything that matters. Nothing is in David's name except his own login and this copy of the code.

| What | Where it lives | Owned by | Who can get in |
|---|---|---|---|
| **The domain name** goshenbiblelifeinternational.com | GoDaddy | The Pastor's own GoDaddy account | The Pastor. David has "Delegate Access" (a helper login he can be removed from at any time). |
| **The hosting** (where the website files live and are served from) | Amazon Web Services (AWS), account name **"Goshen Bible Life"**, account ID **481764314957** | The church. Opened by the Pastor, with his card. | The Pastor (the "root user", the master login). David has his own user called **David** inside the account. |
| **The church Gmail** | Google | The church | The Pastor |
| **The website's code and content** (this folder) | GitHub: `github.com/DavidAdesina/goshen-website` (public) | Written for the church. A copy can be moved to any GitHub account (see MAINTENANCE.md, Part 6). | David, and anyone he adds |

**What "public" means for this code:** anyone can see these files. That's fine: everything in them is already on the
live website (service times, phone numbers, giving details, pictures). Passwords, keys and personal emails are **never**
put in this folder. See [the golden rules](#8-the-golden-rules).

---

## 2. How the website works (in plain English)

Think of it as a printed newsletter rather than a machine that has to keep running.

1. **The words and pictures** live in simple text files in the `content/` folder (service times, events, prayer points, settings).
2. **A "build"** (`npm run build`) turns those files into finished web pages in a folder called `dist/`. It also shrinks
   the pictures so the site loads quickly on phones in Nigeria.
3. **Publishing** copies those finished pages up to Amazon. It happens **by itself**: whenever a change is saved to
   GitHub, GitHub builds, checks and publishes the site (a "GitHub Actions" workflow, `.github/workflows/publish.yml`).
   It also runs every night just after midnight in Lagos, so finished events and announcements move to "past".
   - **S3** is the storage box that holds the pages. It is private: nobody can open it directly.
   - **CloudFront** is Amazon's delivery network. It keeps copies of the pages in hundreds of places around the world
     (including Lagos), so visitors get them from somewhere near them. It also provides the padlock (HTTPS).
4. **The domain** (goshenbiblelifeinternational.com) is registered at GoDaddy, but GoDaddy has been told to let
   Amazon's **Route 53** answer the question "where is this website?". Route 53 points visitors to CloudFront.

Because the finished site is just files, there is no server to crash, no database to hack and nothing to update every
month. If nobody touches it, it keeps working.

5. **Announcements** are the one thing the Pastor changes himself, from his phone, at
   goshenbiblelifeinternational.com/editor. The phone talks to a small program at Amazon (a "Lambda function") that
   checks his announcement and saves it to GitHub, which then publishes the site as above. Visitors never touch that
   program: they only ever get the finished pages. See [section 12](#12-the-announcements-editor-the-pastors-phone).

**The hosting itself** (the storage box, CloudFront, Route 53, the padlock certificate, a firewall and a budget alert)
was set up by a tool called **Terraform**, from the files in the `infra/` folder. Terraform is a written recipe: it
builds the hosting exactly the same way every time, and its files show exactly how the hosting is set up.

### What it costs

| Item | Cost | Notes |
|---|---|---|
| Hosting (S3, CloudFront, Route 53, certificate, firewall) | **$0 a month** | On CloudFront's **Free flat-rate plan**: up to 1 million visits (requests) and 100 GB a month. There are **no overage charges**: if the site ever got far busier than that, it might be served a little slower, never billed more. |
| Terraform's record (the state file in S3) | A tiny fraction of a cent | Shows as $0.00 |
| The announcements editor (Lambda, DynamoDB, emails through SNS) | **$0 a month** | A church's use (a few hundred requests a month) is far inside AWS's always-free allowances. |
| Automatic publishing (GitHub Actions) | Free | Free for public repositories. |
| Domain name | Yearly, at GoDaddy | The renewal price is shown in GoDaddy. Keep auto-renew on. |
| Gmail, GitHub | Free | |

A **budget alert** emails if AWS ever starts costing money (see MAINTENANCE.md, Part 4).

---

## 3. What's in this folder

```
content/          ← EVERYTHING THE CHURCH SAYS. Edit these to change the site.
  settings.yml        name, address, phone, WhatsApp, email, bank details, year theme
  programmes.yml      weekly and monthly services
  ministries.yml      the ministries page
  community.yml       "Faith in Action", the youth and community initiative (end of the ministries page)
  about.yml           the about page
  gallery.yml         gallery pictures and captions
  events/             one file per event (see events/README.md)
  announcements/      one file per announcement, usually written by the Pastor in the editor (see announcements/README.md)
  prayers/            one file per prayer set (see prayers/README.md)
  sermons/            one file per sermon
  images/             all pictures (flyers, gallery, logo, the Pastor's photo)
src/              ← how pages look (templates, colours, drawings). Rarely needs changing.
  editor/             the announcements editor the Pastor uses on his phone
  lib/announcements-core.js   the rules for announcements, shared by the site, the editor and its server
api/              ← the announcements editor's server (runs on AWS Lambda)
build.js          ← turns content + src into the finished site in dist/
tests/            ← automatic checks of the announcements code (run by npm test)
tools/            ← preview server, automatic checks, the editor demo (demo.js), editor-admin.mjs
deploy/           ← the publish script (deploy.mjs) and the security headers
infra/            ← Terraform: the recipe for the hosting on AWS (see infra/README.md)
.github/workflows/ ← publish.yml: GitHub publishes the site by itself (section 6)
README.md         ← this page
MAINTENANCE.md    ← looking after the site, and handing it over
```

Folders that are **made automatically** and are never saved to GitHub: `node_modules/` (downloaded tools),
`dist/` (the built site), `infra/.terraform/` (Terraform's downloaded plug-ins), `infra/.build/` (the editor's
server, packed for AWS) and `.demo/` (the editor demo's working files).

---

## 4. Setting up a computer to work on the site (once)

You only do this once per computer. These steps are for Windows; Mac is the same apart from the installers.

### 4.1 Install the tools

| Tool | What it's for | Where to get it | Check it worked |
|---|---|---|---|
| **Git** | Saves versions of the site and talks to GitHub | git-scm.com | `git --version` |
| **Node.js** (version 20 or newer, "LTS") | Builds the site | nodejs.org | `node --version` |
| **AWS CLI** (version 2.32 or newer) | Uploads the site to AWS | aws.amazon.com/cli | `aws --version` |
| **Terraform** (1.16 or newer) | Only needed to change the hosting | developer.hashicorp.com/terraform/install | `terraform -version` |
| **VS Code** (optional, recommended) | A friendly editor for the content files | code.visualstudio.com | |

Open **PowerShell** (Start menu → type "PowerShell") to type the commands in this guide.
Type or paste **one line at a time** and press Enter after each.

### 4.2 Get your own AWS login

Never share a login. Whoever works on the site needs **their own user** in the Goshen AWS account, created by the Pastor
(as the root user) or by an existing helper. How to do that is in MAINTENANCE.md, Part 6.

### 4.3 Download the code

```
cd $HOME
git clone https://github.com/DavidAdesina/goshen-website.git
cd goshen-website
npm install
```

`npm install` downloads the build tools into `node_modules/`. It takes a minute or two.
(If the repository has moved to another GitHub account, use that address instead.)

### 4.4 Connect the AWS CLI to the Goshen account

```
aws login --profile goshen
```

- If it asks for a **region**, type `eu-west-2` (London) and press Enter.
- A browser window opens. Sign in to the **Goshen Bible Life** account (account ID 481764314957) with **your own** user.
- Check it worked:

```
aws sts get-caller-identity --profile goshen
```

It must show `"Account": "481764314957"`. If it shows any other number, you are signed in to the wrong AWS account: stop.

The profile **must** be called `goshen`: the publish script and Terraform both look for that name, and both refuse to
run against any other AWS account.

The login lasts a while, then expires. When a command says your session has expired, just run `aws login --profile goshen` again.

### 4.5 Connect Terraform to its records (needed even just to publish)

```
cd infra
terraform init
cd ..
```

This downloads Terraform's AWS plug-in and connects to Terraform's record of the hosting (the "state"), which is kept
safely in a private storage box in the Goshen AWS account. There is nothing to copy across from anyone else's computer.

The publish script reads the names of the storage box and CloudFront from Terraform, so do this step even if you will only ever change content.

### 4.6 Create your private settings file for Terraform (`infra/terraform.tfvars`)

**You only need this if you will change the hosting with Terraform.** Publishing website content does not need it.

Terraform needs to know **who to email if AWS ever starts costing money** (the budget alert). Those email addresses
are kept in a small private file, `infra/terraform.tfvars`, which is **never** saved to GitHub (the `.gitignore` file
blocks it). This keeps people's personal email addresses out of the public code.

Create it like this (put in your own email, and keep the church Gmail so the church is always told too):

```
Set-Content infra\terraform.tfvars 'billing_alert_emails = ["your.email@example.com", "goshenbiblelifeinternational@gmail.com"]'
```

Things to know:

- **Without this file, Terraform stops and asks** `var.billing_alert_emails  Enter a value:`. Press **Ctrl + C**,
  create the file, and run the command again.
- **The list in this file replaces the list in AWS.** Whoever runs `terraform apply` last decides who gets the alerts.
  So when someone new takes over, they put **their** email (plus the church Gmail) in **their** file, and the old
  helper stops getting alerts. That's how it should be.
- You can list one address or several. Each must be in "quotes", separated by commas, inside the [square brackets].

**Check everything is right:**

```
cd infra
terraform plan
cd ..
```

It should end with **"No changes. Your infrastructure matches the configuration."** That means your computer, the code
and the live hosting all agree. If it lists changes, **don't** apply them. See [section 7](#7-changing-the-hosting-terraform).

---

## 5. Changing the website's content

Almost every change is a small edit to one file in `content/`.

### 5.1 Common changes

| To… | Edit this |
|---|---|
| Change service times or add a service | `content/programmes.yml` |
| Change phone numbers, WhatsApp, email, address or map pin | `content/settings.yml` (the `contact:` and `address:` sections) |
| Change bank details for giving | `content/settings.yml` (the `giving:` section). Double-check every digit. |
| Change the theme of the year (do this every January) | `content/settings.yml` (the `yearTheme:` section, plus a new picture in `content/images/resources/`) |
| Add an event | Copy any file in `content/events/`, rename it (start with the date, e.g. `2027-03-20-easter-convention.md`), change the details, and put its flyer in `content/images/events/` |
| Add prayer points | Copy a file in `content/prayers/` and change the title, date, scriptures, declaration and numbered points |
| Add a sermon | Copy the file in `content/sermons/` |
| Add a gallery picture | Put the picture in `content/images/gallery/` and add two lines to `content/gallery.yml` |
| Change "Faith in Action" (the youth and community initiative on the Ministries page) | `content/community.yml`. Its photos are in `content/images/community/`, and each one needs an `alt:` line saying what it shows. Set `show: false` to hide the whole section. |
| Add or change a ministry leader (the "Led by" card, e.g. Mrs Alabi-Araoye in Deborah Women's Ministry) | `content/ministries.yml`, the `leader:` part of that ministry. The notes at the top of the file explain each line. Their photo goes in `content/images/people/`. Keep the always-shown `intro` to two or three sentences; anything longer goes in `story`, which visitors open with a "Read more" button. `meets:` takes the service's name from `content/programmes.yml`, so the time shown always matches the timetable. |
| Add or change an announcement | Usually the Pastor does this himself in the editor ([section 12](#12-the-announcements-editor-the-pastors-phone)). By hand: `content/announcements/`, see its README. **Run `git pull` first**: the Pastor's announcements arrive on GitHub, not on your computer. |
| Remove something | Delete its file (and its picture, if no longer used) |

**Events look after themselves:** they move from "Coming up" to "Past programmes" on their own once their end date has
passed (in Nigerian time).

### 5.2 Rules for editing the `.yml` and `.md` files

These files are plain text, but they're fussy about layout. The build checks them and will tell you if something's wrong.

- **Indent with spaces, never the Tab key.** Lines that belong together line up exactly (usually 2 spaces per level).
- **Copy an existing entry and change it** rather than typing a new one from scratch.
- Put **"quotes"** around: times like `"09:30"`, dates like `"2027-03-20"`, phone numbers, and any text that contains a colon (`:`).
- Dates are always written **year-month-day**: `"2027-03-20"`.
- Pictures are named from inside `content/images/`, e.g. `flyer: events/2027-03-20-easter-convention.jpg`.
- Use simple file names for pictures: lowercase, no spaces (use `-`), ending in `.jpg` or `.png`.
- **Before adding a picture, check it for anything private:** bank details on a screen, home addresses, children's
  faces without permission, other churches' logos. Never add the original CAC certificate: the site uses a special
  copy with the tax number removed.

### 5.3 Check and preview your change

```
npm test
```

This runs the automatic checks of the announcements code (about a minute: every dot is one check passing), then
builds the site and checks every page (links, pictures, headings, the security policy). It must end with
**"All N pages passed"**. If it stops, it names the file and the problem: fix that and run it again.

To see the site on your own computer before publishing:

```
npm run serve
```

Then open **http://localhost:8080** in your browser. Press **Ctrl + C** in PowerShell to stop the preview.

---

## 6. Publishing changes

**Saving a version to GitHub publishes it.** GitHub then builds the site, runs every check, and publishes it if
they pass (usually within 3 to 5 minutes). Whatever is live always matches what is on GitHub.

### 6.1 Get the latest version first (always)

The Pastor's announcements are saved straight to GitHub, not to your computer. Before you change anything:

```
git pull
```

### 6.2 Save a version to GitHub (this publishes it)

```
git status
```

This lists the files you changed. Check it's only what you meant to change. Then:

```
git add .
git commit -m "Add Easter convention 2027"
git push
```

Write a short message in the quotes saying what you changed. It's how you'll find this change again later.

If `git push` is refused with **"Updates were rejected because the remote contains work that you do not have"**,
the Pastor has posted something since your `git pull`. Run `git pull` (it combines his change and yours), then
`git push` again. Nobody's work is lost: Git never overwrites the other person's change.

To watch it publish: GitHub → the repository → **Actions**. A green tick means it is live; a red cross means it
stopped (nothing broken goes live, and an email is sent saying why).

### 6.3 What publishing does

GitHub runs the publish script (`deploy/deploy.mjs --ci`), signed in to AWS with a short-lived pass that only allows
uploading the site (no AWS keys are stored on GitHub). The script:

1. Checks it is signed in to the **Goshen** AWS account (and stops if not).
2. Builds the site and runs every check (and stops if anything fails, so nothing broken goes live).
3. Checks the pages point at goshenbiblelifeinternational.com.
4. Uploads the files, each with the right "keep for" time:
   - pictures and fonts: 1 year (a changed picture always gets a new file name, so old copies are never shown)
   - other files: 1 hour (the stylesheet and scripts carry a version tag, `site.css?v=…`, that changes whenever they
     change, so visitors never see a new page with old styling)
   - pages: 5 minutes
5. Deletes files from the live site that are no longer in the build.
6. Tells CloudFront to fetch fresh copies everywhere, and waits until it has.
7. Last, uploads `announcements/live.json` (the list of what is live). The Pastor's editor watches it to tell him
   "it is on the website".

**Publishing from your own computer** (`npm run deploy`) still works, for example if GitHub is having problems. It does
the same steps signed in as you, but first it checks that your copy is **exactly** what is on GitHub (nothing
uncommitted, nothing missing). Otherwise it stops: publishing an old copy would take the Pastor's newest
announcements off the website.

When it says **"Done. Live at https://goshenbiblelifeinternational.com/ within a few minutes."**, wait 2 or 3 minutes,
then reload the site with **Ctrl + F5** (this forces your browser to fetch the new version).

### 6.4 If the publish script says STOPPED

| Message | What it means | What to do |
|---|---|---|
| `There are changes on this computer that are not committed` | You ran `npm run deploy` with unsaved changes | Commit and push them (pushing publishes them anyway) |
| `This computer's copy is not the same as GitHub's main branch` | The Pastor (or someone) has saved something since your last `git pull`, or you haven't pushed | `git pull`, then `git push`. Usually you then don't need `npm run deploy` at all. |
| `The AWS sign-in is account …, not Goshen's 481764314957` | You're signed in to a different AWS account | `aws login --profile goshen` and pick the Goshen account |
| `Could not run "aws"` or `"terraform"` | That tool isn't installed, or PowerShell can't find it | Install it (section 4.1), then close and reopen PowerShell |
| Something about an expired session or token | Your AWS login has run out | `aws login --profile goshen`, then `npm run deploy` again |
| `Terraform outputs site_bucket / cloudfront_distribution_id are missing` | Terraform hasn't been connected on this computer | Do section 4.5 (`terraform init` in `infra`) |
| `"node build.js" failed` or `"node tools/check.js" failed` | A content file has a mistake | Read the lines above it: they name the file and problem |
| `dist/index.html doesn't point at https://goshenbiblelifeinternational.com/` | `siteUrl` in `content/settings.yml` has been changed | Set it back to `https://goshenbiblelifeinternational.com` |

---

## 7. Changing the hosting (Terraform)

**Most people never need this section.** Content changes don't involve Terraform at all.

The hosting is described by the `.tf` files in `infra/`. **infra/README.md** explains each file.
To change the hosting:

1. `aws login --profile goshen` (if your session has expired).
2. Edit the `.tf` file(s).
3. Preview the change:
   ```
   cd infra
   terraform plan
   ```
   **Read the plan.** It lists everything that will be created (+), changed (~) or destroyed (-).
   If anything says **destroy** or **must be replaced** and you didn't expect it, **stop and ask someone**.
4. Make the change:
   ```
   terraform apply
   ```
   It shows the plan again. Type `yes` only if it's what you expect.
5. Save the change to GitHub: `cd ..`, then `git add`, `git commit`, `git push`.

The announcements editor's parts (its Lambda function, table, emails, and GitHub's publishing role) are in
`infra/editor.tf` and `infra/github-actions.tf`. A change to the files in `api/` reaches AWS on the next
`terraform apply` (Terraform packs them up itself).

**Where Terraform keeps its record ("state"):** in a private, versioned storage box in the Goshen AWS account
(`goshen-website-tfstate-481764314957`). Terraform downloads it and uploads it automatically every time. It also
"locks" it while it's working, so two people can't change the hosting at the same time. You never upload or download
it yourself.

**If `terraform plan` shows changes you didn't make,** someone has changed the hosting by hand in the AWS website.
Running `apply` would put it back to how the code describes it, which is usually right. But first find out who changed what, and why.

---

## 8. The golden rules

1. **Never put passwords, access keys or personal email addresses in this folder.** It's public on GitHub.
   Personal emails go in `infra/terraform.tfvars`, which is kept off GitHub.
2. **Never commit** `terraform.tfstate`, `terraform.tfvars`, `.terraform/`, `node_modules/` or `dist/`.
   The `.gitignore` file blocks them; don't remove those lines. Run `git status` before every commit and look.
3. **Only ever work in the Goshen AWS account (481764314957).** The publish script and Terraform both refuse to run
   anywhere else, but always check `aws sts get-caller-identity --profile goshen` if unsure.
4. **Don't change the hosting by hand** in the AWS website (Route 53 records, CloudFront, the S3 storage box, the firewall,
   the budget). Change the `.tf` files and run Terraform, so the code stays the true description of the hosting.
5. **Never delete:**
   - the two `_xxxx…` **CNAME records** in Route 53: they keep the padlock certificate renewing automatically
   - the **web ACL** (firewall): the Free plan requires it
   - the **Route 53 hosted zone**: deleting it takes the site offline until GoDaddy is updated
   - the **state storage box** `goshen-website-tfstate-481764314957`
6. **`git pull` before you start**, because the Pastor's announcements arrive on GitHub, not on your computer.
   Pushing publishes, so only push what should go live.
7. **Read every `terraform plan` before typing `yes`.**

---

## 9. Undoing a mistake

### A wrong change went live

Every saved version is kept on GitHub, so you can always go back.

```
git log --oneline
```

This lists your saved versions, newest first, each with a short code (e.g. `4d72e37`). To undo one version:

```
git revert --no-edit 4d72e37
```

(use the code of the version you want to undo). Git makes a new version that reverses it. Then publish it:

```
git push
```

**A wrong announcement** is quicker to fix in the editor: open it, then **Take it off the website**, or **Earlier versions** to
go back to how it was. Each of those is saved and published like any other change.

### You changed a file but haven't committed yet, and want it back as it was

```
git restore content/settings.yml
```

(use the name of the file you want to put back).

### Terraform's record (state) got damaged

This is rare, and something to do with care, ideally with someone who knows Terraform. The state storage box keeps
**every previous version** of the record. In the AWS website: **S3** → `goshen-website-tfstate-481764314957` →
`goshen-website/` → turn on **Show versions** → the older `terraform.tfstate` versions are listed with their dates.
An older version can be downloaded and put back with `terraform state push` (Terraform may ask for `-force`, because the old copy has a lower version number). Run `terraform plan` afterwards and
check that it shows no unexpected changes.

---

## 10. Quick troubleshooting

| Problem | Likely cause | Fix |
|---|---|---|
| My change isn't showing on the site | Your browser kept the old copy | Wait 3 minutes, then **Ctrl + F5**. Try your phone on mobile data. |
| `npm` or `node` "is not recognised" | Node.js isn't installed, or PowerShell was open before you installed it | Install Node.js, close PowerShell, open it again |
| `npm run deploy` fails after `git clone` on a new computer | `npm install` wasn't run | Run `npm install` in the site folder |
| `git push` is rejected ("remote contains work that you do not have") | The Pastor posted an announcement since your last pull | `git pull`, then `git push` |
| An email says **"Goshen website: publishing failed"** | A check failed, so the site wasn't changed | Open the link in the email; the red step says which file and what's wrong. Fix it and push. |
| The Pastor says the editor is "not working" | See [section 12](#12-the-announcements-editor-the-pastors-phone), "When something goes wrong" | |
| `terraform plan` asks `var.billing_alert_emails Enter a value:` | No `infra/terraform.tfvars` on this computer | Ctrl + C, then create it (section 4.6) |
| `Error acquiring the state lock` | Terraform is already running somewhere, or a previous run was interrupted | If you're **certain** nobody else is running Terraform: `terraform force-unlock` followed by the Lock ID shown in the error |
| The whole site is down, or shows a warning | See MAINTENANCE.md, Part 5 | |

---

## 11. How the site is built: design, speed and security

**Design.** Royal blue and violet with gold "glory" light, inspired by Yoruba royal regalia: indigo **adire** patterns,
**aso-oke** woven strips, coral and gold beads and the Solomon's knot (ìbó). Each page opens with its own illustrated
scene. Fonts are Fraunces (titles) and Figtree (reading), stored on the site itself.
Three home-page banner styles can be switched in `content/settings.yml` (`homeStyle: photo`, `classic` or `bright`).

**Speed.** Built for phones on mobile data in Nigeria. The home page is about 170 KB before scrolling (most church
sites are several MB). Pictures are converted to the small WebP format in three sizes and only load when scrolled
near. Animations pause off-screen and are switched off for visitors who ask for less motion or use data-saver.
CloudFront serves the site from all its locations, including Lagos.

**Security.**
- No third-party scripts, trackers, adverts or embeds. A strict security policy blocks anything else.
- No forms: prayer requests go from the visitor's phone straight to WhatsApp, so the site stores no personal data.
- HTTPS only, with security headers (sent by a CloudFront Function in `infra/cloudfront.tf`, matching `deploy/security-headers.json`).
- An AWS firewall (WAF) with three AWS managed rule sets blocks known bad traffic, and limits how often one internet
  address can use the announcements editor.
- The announcements editor: only phones set up with a one-time link can post. Every announcement is checked on the
  server with the same rules as the website, photos are cleaned of hidden details (location, camera, owner) both on
  the phone and on the server, and David is emailed about every change. See section 12.
- The domain publishes "this domain sends no email" records (null MX, SPF and DMARC), so scammers can't easily send
  emails pretending to be from @goshenbiblelifeinternational.com.
- The registration certificate is shown as a watermarked website copy with the tax number removed.
---

## 12. The announcements editor (the Pastor's phone)

### What the Pastor sees

He opens **goshenbiblelifeinternational.com/editor** on his phone (it can be added to the home screen like an app).
Writing an announcement takes five short steps: a heading, the message, photos (optional), how long to show it,
then a check screen showing exactly how it will look on a phone and on a computer. He taps **Publish**, and within
about five minutes it is on the website. The editor tells him when it is live and offers a WhatsApp button to share it.

He can also change an announcement, take it down, put it back, show it for longer, and go back to any earlier version.
His unfinished work is kept on the phone, so a weak signal, a closed page or a flat battery never loses anything.
**Practise** lets him try everything without anything going on the website.

On the website, announcements appear on the **Announcements** page (in the menu), the newest three on the home page,
and each has its own page with a share button. "Keep it at the top" ones come first. When the "show until" date passes,
they move to **Earlier announcements** by themselves. Layout, photo sizes and phone formatting are automatic.

### How it works (for the helper)

```
Pastor's phone ──> goshenbiblelifeinternational.com/api/... (CloudFront and the firewall)
                      └─> the editor's server (AWS Lambda, the code in api/)
                             checks it with the website's own rules (src/lib/announcements-core.js),
                             cleans the photos, emails David,
                             └─> saves it as one commit on GitHub (main), as the "Goshen announcements" GitHub App
                                    └─> GitHub Actions builds, checks and publishes the site (section 6)
                                           └─> announcements/live.json changes, and the phone says "it is on the website"
```

- **Who can post:** only phones set up with a **setup link**, which works once and for 7 days. The phone makes its own
  secret key; AWS keeps only a fingerprint of it (DynamoDB table `goshen-website-editor`). Phones set up as
  "can add people" (David's) can add and remove people in the editor itself (**People**). A removed phone stops at once.
- **Emails:** every new announcement, change, take-down and new phone is emailed to the addresses in
  `editor_alert_emails` (or, if not set, `billing_alert_emails`) in `infra/terraform.tfvars`. If a message contains a
  bank account number that isn't the church's, the email says so in capitals, and the Pastor is asked to double-check
  before publishing.
- **Photos:** any photo a phone can produce is accepted: huge, tiny, sideways, panoramas, screenshots, PNG, WebP, GIF.
  The phone turns it upright, shrinks it to about 1 MB and removes hidden details (location, camera, owner); the server
  checks it and removes them again. iPhone "HEIC" photos that the browser can't open, videos and documents get a
  plain explanation. On the website, each photo is made into small fast versions, and the layout is chosen from the
  photos' shapes.
- **David and the Pastor at the same time:** every save is a new commit on top of the very latest version, never a
  replacement. Changes to different files are both kept automatically. If both change **the same** announcement, the
  second person is shown the other's version and chooses which to keep. On your computer, always `git pull` first
  (section 6.1).
- **Announcement files** are ordinary content files (`content/announcements/`, see its README), so they can also be
  written or fixed by hand. If a hand-edited file has a mistake, the editor shows it as "Needs David to fix it" and leaves it
  alone, and publishing stops with an email saying which file.

> **Photos are public forever.** This repository is public, so photos and words the Pastor posts stay in its history
> even after they are taken down from the website. Taking down an announcement removes it from the website, not from
> GitHub. If that is a concern, make the repository private (GitHub → Settings → Danger zone → Change visibility).
> Everything keeps working: private repositories get 2,000 free GitHub Actions minutes a month, and publishing uses
> about 3 minutes each time.

### Setting it up (once)

1. **Make the GitHub App** (it lets the editor save to this one repository, and nothing else). On GitHub: your
   picture → **Settings** → **Developer settings** → **GitHub Apps** → **New GitHub App**.
   - Name: `Goshen announcements`. Homepage URL: `https://goshenbiblelifeinternational.com`.
   - Untick **Webhook → Active**.
   - **Repository permissions → Contents: Read and write.** Nothing else.
   - **Only on this account.** Create it, and note its **App ID**.
   - **Generate a private key** (a `.pem` file downloads). Keep it out of the website folder (`*.pem` is git-ignored as a safety net).
   - **Install App** → **Only select repositories** → `goshen-website`. The number at the end of the page's address
     (`.../installations/12345678`) is the **installation ID**.
   - If `main` ever gets branch protection rules, the app must be allowed to push to it.
2. **Create the AWS parts:** `aws login --profile goshen`, then in `infra/`: `terraform plan` (read it: it should only
   add the editor's parts and change CloudFront and the firewall), then `terraform apply`.
3. **Confirm the emails:** each address gets an "AWS Notification - Subscription Confirmation" email. Click the link.
4. **Tell GitHub where to publish:** GitHub → the repository → **Settings** → **Secrets and variables** → **Actions** →
   **Variables** → add these four, copying each value from `terraform output` in `infra/`:
   `AWS_DEPLOY_ROLE_ARN` (deploy_role_arn), `SITE_BUCKET` (site_bucket), `DISTRIBUTION_ID` (cloudfront_distribution_id),
   `ALERT_TOPIC_ARN` (alert_topic_arn). Then **Actions** → **Publish the website** → **Run workflow**, and check it goes green.
5. **Give the editor the GitHub App's key:**
   `node tools/editor-admin.mjs github-key <App ID> <installation ID> <path to the .pem file>`. Then delete the `.pem` file.
6. **The Help screen's WhatsApp number:** `node tools/editor-admin.mjs help-number <number with country code, no +> David`.
7. **Set up David's phone:** `node tools/editor-admin.mjs invite "David" --admin` and open the link on your phone.
8. **Set up the Pastor's phone:** in the editor on your phone, **People** → **Add someone** (or
   `node tools/editor-admin.mjs invite "Pastor"`), and send him the link on WhatsApp. Open it with him the first time.
9. **Check:** `node tools/editor-admin.mjs check`.

If the editor answers "The website refused that request" for everything after step 2, AWS may not allow CloudFront to
sign requests to the editor on this plan. Add `editor_origin_check = "header"` to `infra/terraform.tfvars` and run
`terraform apply` again (it switches to a secret header instead).

### Trying it on your computer (the demo)

```
npm run demo
```

This runs the whole editor on your computer with a pretend GitHub, so nothing reaches the real website or AWS. It
prints a **control panel** address (http://localhost:8090/demo) with setup links for a "Pastor" phone and a "David"
phone. A real phone on the same Wi-Fi can use the second address it prints. The control panel's buttons make things
go wrong on purpose: no signal, GitHub down, an answer lost on the way back, a slow connection, a failed publish,
David changing the same announcement at the same moment, the date moving on.

The automatic browser tests drive the demo like a person would, on a Samsung-sized phone and a computer (they need
Python and Playwright; see the top of each file):

```
node tools/make-test-photos.js      (once: awkward test photos, in .demo/test-photos/)
python tools/editor-test.py         (with the demo running; screenshots go to .demo/screens/)
```

### When something goes wrong

| What the Pastor sees | What it means | What to do |
|---|---|---|
| "This phone is no longer set up" | The phone was removed, or its browser data was cleared | Send a new setup link |
| "This setup link has already been used" / "has expired" | Links work once, for 7 days | Send a new one |
| "The website's storage could not be reached just now" | GitHub is having problems (githubstatus.com) | Nothing: his work is safe on the phone; he tries again later |
| "The website refused that request just now" | The firewall stopped it (for example, very many tries in a few minutes) | Wait a few minutes. If it keeps happening, look at the firewall's sampled requests in AWS (WAF) |
| "This is taking longer than usual" after Publish | Saved, but publishing is slow or failed | GitHub → **Actions**: is the latest run red? The "publishing failed" email says why |
| An announcement shows "Needs David to fix it" | Its file was edited by hand and has a mistake | Fix the file (the publishing email names the problem) and push |
| The editor doesn't open or nothing works | | `node tools/editor-admin.mjs check`, then the log in AWS: CloudWatch → Log groups → `/aws/lambda/goshen-website-editor` |
| His phone was lost or stolen | | Remove it (People in the editor, or `editor-admin.mjs remove`) and send a new link for the new phone |

**If the GitHub App's key might have leaked:** GitHub → the app's settings → **Private keys** → delete it, generate a
new one, and run `editor-admin.mjs github-key` again.

**The nightly publish** (which moves finished events and announcements to "past") is switched off by GitHub if the
repository has had no activity for 60 days. Any push or announcement counts as activity. If it has been switched off,
GitHub → **Actions** → **Publish the website** shows a button to turn it back on.

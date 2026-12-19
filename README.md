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
3. **Publishing** (`npm run deploy`) copies those finished pages up to Amazon:
   - **S3** is the storage box that holds the pages. It is private: nobody can open it directly.
   - **CloudFront** is Amazon's delivery network. It keeps copies of the pages in hundreds of places around the world
     (including Lagos), so visitors get them from somewhere near them. It also provides the padlock (HTTPS).
4. **The domain** (goshenbiblelifeinternational.com) is registered at GoDaddy, but GoDaddy has been told to let
   Amazon's **Route 53** answer the question "where is this website?". Route 53 points visitors to CloudFront.

Because the finished site is just files, there is no server to crash, no database to hack and nothing to update every
month. If nobody touches it, it keeps working.

**The hosting itself** (the storage box, CloudFront, Route 53, the padlock certificate, a firewall and a budget alert)
was set up by a tool called **Terraform**, from the files in the `infra/` folder. Terraform is a written recipe: it
builds the hosting exactly the same way every time, and its files show exactly how the hosting is set up.

### What it costs

| Item | Cost | Notes |
|---|---|---|
| Hosting (S3, CloudFront, Route 53, certificate, firewall) | **$0 a month** | On CloudFront's **Free flat-rate plan**: up to 1 million visits (requests) and 100 GB a month. There are **no overage charges**: if the site ever got far busier than that, it might be served a little slower, never billed more. |
| Terraform's record (the state file in S3) | A tiny fraction of a cent | Shows as $0.00 |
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
  prayers/            one file per prayer set (see prayers/README.md)
  sermons/            one file per sermon
  images/             all pictures (flyers, gallery, logo, the Pastor's photo)
src/              ← how pages look (templates, colours, drawings). Rarely needs changing.
build.js          ← turns content + src into the finished site in dist/
tools/            ← preview server and automatic checks
deploy/           ← the publish script (deploy.mjs) and the security headers
infra/            ← Terraform: the recipe for the hosting on AWS (see infra/README.md)
README.md         ← this page
MAINTENANCE.md    ← looking after the site, and handing it over
```

Folders that are **made automatically** and are never saved to GitHub: `node_modules/` (downloaded tools),
`dist/` (the built site) and `infra/.terraform/` (Terraform's downloaded plug-ins).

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

This builds the site and checks every page (links, pictures, headings, the security policy). It must end with
**"All N pages passed"**. If it stops, it names the file and the problem: fix that and run it again.

To see the site on your own computer before publishing:

```
npm run serve
```

Then open **http://localhost:8080** in your browser. Press **Ctrl + C** in PowerShell to stop the preview.

---

## 6. Publishing changes

Always in this order: **save a version (commit) → publish (deploy)**. That way, whatever is live always matches a saved version on GitHub.

### 6.1 Save a version to GitHub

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

### 6.2 Publish to the live site

```
npm run deploy
```

The publish script (`deploy/deploy.mjs`) does all of this by itself:

1. Checks you're signed in to the **Goshen** AWS account (and stops if not).
2. Builds the site and runs every check (and stops if anything fails, so nothing broken goes live).
3. Checks the pages point at goshenbiblelifeinternational.com.
4. Uploads the files, each with the right "keep for" time:
   - pictures and fonts: 1 year (a changed picture always gets a new file name, so old copies are never shown)
   - other files: 1 hour (the stylesheet and scripts carry a version tag, `site.css?v=…`, that changes whenever they
     change, so visitors never see a new page with old styling)
   - pages: 5 minutes
5. Deletes files from the live site that are no longer in the build.
6. Tells CloudFront to fetch fresh copies everywhere.

When it says **"Done. Live at https://goshenbiblelifeinternational.com/ within a few minutes."**, wait 2 or 3 minutes,
then reload the site with **Ctrl + F5** (this forces your browser to fetch the new version).

### 6.3 If the publish script says STOPPED

| Message | What it means | What to do |
|---|---|---|
| `AWS profile "goshen" is account …, not Goshen's 481764314957` | You're signed in to a different AWS account | `aws login --profile goshen` and pick the Goshen account |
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
6. **Commit before you deploy**, so the live site always matches a saved version.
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

(use the code of the version you want to undo). Git makes a new version that reverses it. Then publish:

```
git push
npm run deploy
```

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
| `terraform plan` asks `var.billing_alert_emails Enter a value:` | No `infra/terraform.tfvars` on this computer | Ctrl + C, then create it (section 4.6) |
| `Error acquiring the state lock` | Terraform is already running somewhere, or a previous run was interrupted | If you're **certain** nobody else is running Terraform: `terraform force-unlock` followed by the Lock ID shown in the error |
| The whole site is down, or shows a warning | See MAINTENANCE.md, Part 5 | |

---

## 11. How the site is built: design, speed and security

**Design.** "Royal light", chosen by the Pastor in December 2026: white and warm cream backgrounds, royal blue
(#173B80) for headings, navigation and night bands, and royal gold (#D4A32C) for buttons and gold "glory" light, with
a pale sky blue as a second background. Small gold text on white uses a deeper gold (#8A6410) so it stays readable.
All colours live in `src/assets/css/tokens.css`. The Yoruba touches stay: **adire** patterns, **aso-oke** woven strips,
blue and gold beads and the Solomon's knot (ìbó). Each page opens with its own illustrated scene.
Fonts are Playfair Display (titles) and Poppins (reading), stored on the site itself.
Three home-page banner styles can be switched in `content/settings.yml` (`homeStyle: photo`, `classic` or `bright`).
Only `photo` (the current one) has been redrawn in the new colours; the other two still use the older ones.

**Speed.** Built for phones on mobile data in Nigeria. The home page is about 170 KB before scrolling (most church
sites are several MB). Pictures are converted to the small WebP format in three sizes and only load when scrolled
near. Animations pause off-screen and are switched off for visitors who ask for less motion or use data-saver.
CloudFront serves the site from all its locations, including Lagos.

**Security.**
- No third-party scripts, trackers, adverts or embeds. A strict security policy blocks anything else.
- No forms: prayer requests go from the visitor's phone straight to WhatsApp, so the site stores no personal data.
- HTTPS only, with security headers (sent by a CloudFront Function in `infra/cloudfront.tf`, matching `deploy/security-headers.json`).
- An AWS firewall (WAF) with three AWS managed rule sets blocks known bad traffic.
- The domain publishes "this domain sends no email" records (null MX, SPF and DMARC), so scammers can't easily send
  emails pretending to be from @goshenbiblelifeinternational.com.
- The registration certificate is shown as a watermarked website copy with the tax number removed.

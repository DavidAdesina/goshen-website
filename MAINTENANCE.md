# Looking after the Goshen website, and handing it over

**For:** Pastor Adams Alabi-Araoye, and anyone who helps with the website now or in the future.
**Website:** https://goshenbiblelifeinternational.com
**Written:** December 2026, when the website went live.

You don't need to be technical to follow most of this guide. Parts 1 to 5, and Part 11, are for the Pastor.
Parts 6 to 10 are for handing over to someone new, and for whoever helps with the technical side.

---

## Contents

1. [The website on one page](#part-1-the-website-on-one-page)
2. [The five things that keep the website running](#part-2-the-five-things-that-keep-the-website-running)
3. [Emails you may get, and what to do](#part-3-emails-you-may-get-and-what-to-do)
4. [The budget alert, and the private settings file](#part-4-the-budget-alert-and-the-private-settings-file)
5. [When something goes wrong](#part-5-when-something-goes-wrong)
6. [Handing over to someone new](#part-6-handing-over-to-someone-new)
7. [Keeping the accounts safe](#part-7-keeping-the-accounts-safe)
8. [The yearly calendar](#part-8-the-yearly-calendar)
9. [Key facts](#part-9-key-facts)
10. [Words explained](#part-10-words-explained)
11. [Posting announcements from your phone](#part-11-posting-announcements-from-your-phone)

---

## Part 1: The website on one page

**The website is like a printed noticeboard, not a machine.** Once it's published, it stays up by itself. It doesn't
need updating every month to keep working, and there's no database or server that can break down.

**The one small machine is the announcements editor** (Part 11): the page where the Pastor posts announcements from
his phone. If it ever stopped working, the website would carry on exactly as it is. Only posting would wait until
it is fixed.

**Four accounts make it work.** The church owns the first three. The fourth (GitHub) is in David's name for now, and
can be moved to the church at any time (Part 6).

| Account | What it does | If it stopped… |
|---|---|---|
| **GoDaddy** (the Pastor's account) | Holds the **name** goshenbiblelifeinternational.com | The name stops working. Nobody can find the site, even though it still exists. |
| **Amazon Web Services, "AWS"** (account "Goshen Bible Life") | Stores the website and delivers it to visitors around the world, with the padlock (HTTPS) | The site goes offline. |
| **The church Gmail** | Where AWS and GoDaddy send important emails, and how passwords are reset | You might miss a warning, or be unable to get back into an account. |
| **GitHub** (David's account) | Keeps every version of the website safely, and publishes each change, including the Pastor's announcements | The website stays up as it is, but nothing new could be published. |

**What it costs:**

- **The hosting at AWS: $0 a month.** It uses Amazon's **free plan** for websites, which allows up to 1 million
  visits and 100 GB of data a month. The church's site uses a tiny part of that. Even if the site suddenly became
  very busy, the free plan **never charges extra**: at worst, the site could be delivered a little more slowly.
- **The domain name: a yearly renewal at GoDaddy.** This is the only regular bill. GoDaddy shows the price before it renews.
- **The announcements editor: $0 a month.** A church's use is far inside Amazon's free allowances.
- **Gmail and GitHub: free.**

A **budget alert** emails the church Gmail (and the person helping with the website) if AWS ever starts costing money.
See Part 4.

---

## Part 2: The five things that keep the website running

These are the Pastor's jobs. They take a few minutes a year, and they matter more than anything else in this guide.

### 1. Keep the domain name renewed

If the domain isn't renewed, the website disappears, and someone else could buy the name.

- In **GoDaddy** → **My Products** (or **Domain Portfolio**) → click **goshenbiblelifeinternational.com**:
  - check **Auto-renew is ON**
  - note the **expiry date**
- Keep the **payment card in GoDaddy** up to date (GoDaddy → your name at the top right → **Payment Methods**).
- GoDaddy sends reminder emails before renewal. **Don't ignore them.**
- GoDaddy often offers extra products at renewal (email, website builders, "protection" packages). **The church doesn't
  need them for this website.** If unsure, ask your helper before buying anything.

### 2. Keep a working card on the AWS account

The AWS bill should be $0.00, but AWS still needs a valid card on file. An account with no working card can be
suspended, which takes the website offline.

- When your bank card changes or expires: sign in to AWS as the **root user** (Part 7) → search for
  **Billing and Cost Management** at the top → **Payment preferences** (sometimes shown as **Payment methods**) → add the new card.

### 3. Keep the church Gmail working, and read emails from AWS and GoDaddy

- Keep the Gmail password safe and the recovery phone number up to date.
- Look out for emails from **Amazon Web Services** and **GoDaddy**. Part 3 explains what each one means.
- **Beware of fake emails.** Real AWS emails come from addresses ending **@amazon.com** or **@aws.amazon.com**,
  and real GoDaddy emails from **@godaddy.com**. Never click a link in an email asking for a password or card details.
  If in doubt, type the website address yourself (aws.amazon.com or godaddy.com) and check there.

### 4. Keep the phone that holds the AWS "passkey", and never share the root password

The AWS **root user** is the master key to the whole account. It's protected by a password **and** a **passkey**
on the Pastor's phone (a second check called "MFA", see Part 7).

- **Never** give anyone the root password or let anyone else set up the passkey on their phone.
  Helpers get **their own** login instead (Part 6).
- **Before changing or giving away your phone**, set up the passkey on the new phone first (Part 7).

### 5. Once a year (January), have the website refreshed

The website runs itself, but a few things are about a particular year:

- the **theme of the year** on the home page (for example "2026: The Year of Divine Enlargement…")
- the **©** year at the bottom of every page, which updates whenever the site is republished

Each January, send your helper the new year's theme, scripture and flyer, and they will update and republish the
site (about 15 minutes of work). It's also a good time to send any new service times, events and photos.

---

## Part 3: Emails you may get, and what to do

| Email from AWS or GoDaddy | What it means | What to do |
|---|---|---|
| **"AWS Budgets: … goshen-website-monthly-budget …"** | AWS has started costing money (more than 10 US cents this month), or is likely to go over $1 this month. This should never happen. | Forward it to your helper the same day. See Part 4. |
| **About your CloudFront flat-rate plan usage, 50% / 80% / 100%** | The website has used that much of its free monthly allowance. This is very unlikely for a church website. | Nothing is charged. Let your helper know. If it happens month after month, they can look into why. |
| **Your AWS bill / invoice is available** | Monthly statement | Open it and check the total is **$0.00** (or a few cents at most). If it's more, forward it to your helper. |
| **AWS payment failed / update your payment method** | The card on the AWS account has been declined or has expired | Update the card (Part 2, point 2) **as soon as possible**. |
| **AWS Health / "action required" notices** | Amazon is changing something on its side | Forward to your helper. Most need no action. |
| **AWS Certificate Manager: renewal problem** | The padlock certificate couldn't renew by itself (it normally does) | Forward to your helper. They should check the Route 53 records (Part 5). |
| **GoDaddy: your domain will renew soon / has renewed** | Normal yearly renewal | Check the card is valid. Nothing else to do. |
| **GoDaddy: your domain has expired / renewal failed** | The website will stop working soon, or already has | Renew it in GoDaddy **straight away**. |
| **GoDaddy: someone was invited to / removed from Delegate Access** | A helper's access to your GoDaddy account changed | Check it was expected. If not, remove the person (Part 6) and contact GoDaddy. |
| **Any email asking you to "verify", "confirm your password" or "pay now" with a link** | Very likely a scam | Don't click. Go to the real website yourself, or ask your helper. |

**Emails for the helper (about the announcements editor).** These go to the people listed for the editor, usually
the helper and the church Gmail.

| Email | What it means | What to do |
|---|---|---|
| **"AWS Notification - Subscription Confirmation"** | Amazon asks before sending editor emails to a new address | Click **Confirm subscription** once. |
| **"Goshen website: Pastor - new announcement …"** (or change, take down, put back) | Someone posted or changed an announcement. The email shows what. | Nothing, unless it looks wrong. If it says **PLEASE CHECK** (a bank account number that isn't the church's), check with the Pastor straight away. |
| **"Goshen editor: … has set up a phone"** | A setup link was used | Check it was expected. If not, remove that phone (README section 12). |
| **"Goshen website: publishing failed"** | A change could not be published, so the website is still showing the previous version. Nothing is lost. | Open the link in the email (README section 10). |
| **"ALARM: goshen-website-editor-…"** | The editor had several problems in an hour | The helper checks README section 12, "When something goes wrong". |

---

## Part 4: The budget alert, and the private settings file

### What the budget alert is

The hosting is set up to cost **$0**. As a safety net, AWS watches the bill and sends an email if that ever changes.
It's like a smoke alarm: you hope it never goes off.

- **Name in AWS:** `goshen-website-monthly-budget` (Billing and Cost Management → **Budgets**)
- **It emails when:**
  - more than **$0.10** has been spent this month, or
  - AWS predicts the month will end above **$1.00**, or
  - more than **$1.00** has actually been spent
- **It ignores AWS credits on purpose.** The account came with a $100 credit. Without this setting, AWS would quietly
  pay any surprise costs from that credit, and nobody would hear about it until the credit ran out and the Pastor's
  card was charged. This way, any surprise is reported straight away.

### Who gets the alert, and the "private settings file" (`terraform.tfvars`)

The list of people who get the alert is set by whoever looks after the hosting (Part 6, step 4), using a small
private file on their computer called **`infra/terraform.tfvars`**. It holds their email address and the church Gmail.

**Why it's a separate private file:** the website's code is public on GitHub, so anyone can read it. Personal email
addresses shouldn't be published there. This small file stays on the helper's own computer and is deliberately
never uploaded (the code's `.gitignore` file blocks it).

**What the file looks like** (one line):

```
billing_alert_emails = ["helper.email@example.com", "goshenbiblelifeinternational@gmail.com"]
```

**Things everyone should know about it:**

1. **It's only needed to change the hosting** (with Terraform). Publishing new content (events, times, photos) works without it.
2. **Whoever changes the hosting last decides who gets the alerts.** Terraform makes the alert list in AWS match
   their file exactly. So:
   - a **new helper** puts **their** email plus the church Gmail in **their** file; the old helper then stops getting alerts
   - **always keep the church Gmail in the list**, so the church is always told
3. **If the file is missing,** Terraform stops and asks `var.billing_alert_emails  Enter a value:`. Nothing is
   changed or broken: press **Ctrl + C**, create the file (README section 4.6) and try again.
4. **Losing the file is harmless.** It only holds email addresses. Just create it again.

**To check who currently gets the alert without any tools:** AWS → Billing and Cost Management → **Budgets** →
`goshen-website-monthly-budget` → the alerts section lists the email addresses.

### If the alert email arrives

1. Don't panic: it goes off at a few pence, long before it could be a real cost.
2. The helper signs in to AWS → Billing and Cost Management → **Bills** (or **Cost Explorer**) → looks at **which
   service** has a charge.
3. Typical causes, and fixes:
   - **Something was added by hand in the AWS website** (a test server, for example): delete it.
   - **The free plan was switched off** for the website: the helper runs `terraform plan` in `infra/`; it will show
     the plan subscription needs creating again; `terraform apply` puts it back.
   - **Something unknown:** contact AWS Support from the AWS website (Support → Create case → Account and billing). Billing questions are free.

---

## Part 5: When something goes wrong

### "The website isn't loading"

Work down this list and stop when you find the problem.

1. **Is it just you?** Try it on a phone using **mobile data** (Wi-Fi off), or ask someone in Osogbo to try.
   If it works for them, the problem is your device or network: wait, or restart the router.
2. **Has the domain expired?** GoDaddy → **Domain Portfolio** → goshenbiblelifeinternational.com. If it says expired,
   **renew it**. The site comes back within a few hours.
3. **Is the AWS account suspended?** Look for emails from AWS about payment. Sign in to AWS as root: if there's a
   red banner about the account or payment, update the card (Part 2) and contact AWS Support.
4. **Have the nameservers changed?** GoDaddy → the domain → **DNS** → **Nameservers**. They must be these four
   (in any order):
   ```
   ns-1161.awsdns-17.org
   ns-1904.awsdns-46.co.uk
   ns-275.awsdns-34.com
   ns-513.awsdns-00.net
   ```
   If they've changed (for example back to GoDaddy's own), change them back: **Change Nameservers** →
   **I'll use my own nameservers** → enter the four above → **Save**. GoDaddy may ask for a code it sends to the Pastor.
5. **Still broken?** Pass to your helper with what you've checked. They can work through the next section.

### For the helper: technical checks

| What you see | Likely cause | Fix |
|---|---|---|
| A page saying **AccessDenied** or the site's own "Page not found" on every page | The website files are missing from S3 | GitHub → **Actions** → **Publish the website** → **Run workflow** (or `npm run deploy`) |
| New announcements or changes aren't appearing | Publishing failed or is switched off | GitHub → **Actions**: look at the latest run. See README sections 10 and 12. |
| A browser warning about the **certificate / "Not secure"** | The certificate failed to renew, or DNS changed | In AWS: **Certificate Manager** (region **N. Virginia, us-east-1**) → check the certificate status. Then `terraform plan` in `infra/`: it will show any missing Route 53 validation records; `terraform apply` puts them back. |
| Site works on goshenbiblelifeinternational.com but not on www. (or the other way round) | A Route 53 record was deleted | `terraform plan`, then `terraform apply` |
| `terraform plan` lists changes nobody made through Terraform | Someone changed the hosting by hand in the AWS website | Find out what and why, then `terraform apply` to restore it |
| The site is slow everywhere | Possibly over the free plan's allowance (you'll have had usage emails at 80% / 100%) | Check the CloudFront usage. The plan can be upgraded if the site has truly outgrown it, but for a church site this would usually mean something unusual (for example a bot) is hitting it. |

### "I published a mistake"

For an announcement: open it in the editor and tap **Take it off the website**, or **Earlier versions** to go back
to how it was (Part 11). For anything else, see README section 9: every version is saved on GitHub, and one command
puts the previous version back.

---

## Part 6: Handing over to someone new

There are four situations. Find the one that fits.

### A. Handing over to a new helper (someone comfortable with computers)

Do these in order. Don't remove the old helper until the new one has published a change successfully.

| Step | Who | What |
|---|---|---|
| 1 | Pastor (or the current helper) | **Give the new helper their own AWS login** (see "Giving someone an AWS login" below). Never share the root login. |
| 2 | Current helper | **Give them the code:** either add them on GitHub (the repository → **Settings** → **Collaborators** → **Add people**), or move the repository to their account or a church GitHub account (**Settings** → **General** → **Danger Zone** → **Transfer ownership**). |
| 3 | New helper | **Set up their computer** by following **README section 4**, all of it. |
| 4 | New helper | **Take over the budget alerts:** create `infra/terraform.tfvars` with **their** email and the church Gmail (README 4.6), then in `infra/` run `terraform plan`. It should show **only** the budget email list changing (1 to change). If so, run `terraform apply`. |
| 5 | New helper | **Prove it works:** make a small content change, then `git commit` and `git push` (pushing publishes it). Check the live site. |
| 5a | New helper | **Take over the announcements editor:** put **their** email in `editor_alert_emails` in `infra/terraform.tfvars` and run `terraform apply`; set up their phone with `node tools/editor-admin.mjs invite "Name" --admin`; and change the Help number (`editor-admin.mjs help-number`). If the code moved to another GitHub account, make a new GitHub App there and store its key (README section 12, "Setting it up"). |
| 6 | Pastor | **GoDaddy:** invite the new helper to **Delegate Access** if they need it (only needed to change nameservers, which is rare). GoDaddy → your name → **Account Settings** → **Delegate Access** → **Invite to Access** → choose **Products & Domains**. |
| 7 | Pastor or new helper | **Remove the old helper:** see situation D below. |
| 8 | New helper | **Optional:** the footer says "Website by Watling Web & Tech". Leave it, or change it in `src/layout.js` and republish. |

### B. No helper for a while ("autopilot")

The website will **keep running on its own**, at $0 a month, for as long as:

- the domain is renewed (Part 2, point 1)
- the AWS account has a working card (Part 2, point 2)
- nobody deletes anything in AWS

Content won't change, so events will gradually move to "Past programmes" (they do this by themselves), and the
theme of the year will go out of date. That's all. Nothing breaks.

The Pastor can still post announcements from his phone. (If nothing at all is posted for 60 days, GitHub pauses the
nightly run that moves finished events to "past". They move again the next time anything is posted.)

**The Pastor should still:** do the five things in Part 2, and read emails from AWS and GoDaddy (Part 3).
When a helper is found, follow situation A.

### C. The Pastor taking over the technical side himself

It's possible, and README sections 4 to 6 are written step by step for this. The hardest part is the one-time
computer setup (README section 4). After that, a typical change is: edit one file, check it, save a version, publish.
It's best to do the setup on a video call with someone who has done it before. The Pastor should then create his
**own** AWS user for daily work (situation A, step 1) rather than using the root login.

### D. Removing someone's access (for example, when David hands over)

| Where | How |
|---|---|
| **AWS** | Sign in (as root, or as another admin user) → search **IAM** → **Users** → tick the person's user (e.g. **David**) → **Delete** → type the name to confirm. Their access ends immediately. |
| **GoDaddy** | Pastor: GoDaddy → your name → **Account Settings** → **Delegate Access** → find the person under people who can access your account → **Remove**. |
| **GitHub** | If they were a collaborator: the repository → **Settings** → **Collaborators** → **Remove**. If the repository is in their account, ask them to transfer it first (situation A, step 2). |
| **Budget alerts** | Done automatically when the new helper does situation A, step 4. To check: AWS → Billing and Cost Management → **Budgets** → `goshen-website-monthly-budget`. |
| **The announcements editor** | Remove their phone: in the editor, **People** → **Remove**, or `node tools/editor-admin.mjs remove <id>`. Their email stops when the new helper does situation A, step 5a. |
| **The departing person** | Should run `aws logout --profile goshen` on their computer and delete their `infra/terraform.tfvars`. |

### E. Moving the website to another company entirely

The church can move whenever it likes, because it owns the two things that matter:

- **The name** (in the Pastor's GoDaddy account)
- **The website files** (this code; running `npm run build` produces the finished site in the `dist/` folder, which any web host can use)

Order of work for the new provider:

1. Set the site up at the new host.
2. Change the nameservers (or DNS records) at GoDaddy to point to them.
3. Wait a few days.
4. Only then remove the AWS hosting. A technical helper can use `terraform destroy` in `infra/`. The Route 53
   hosted zone is protected against deletion on purpose, so its protection must be removed in `infra/route53.tf` first.
   The state storage box (`goshen-website-tfstate-481764314957`) is deleted last, by hand.

### Giving someone an AWS login

Sign in as the **root user** (or as an existing admin user), then:

1. In the search box at the top, type **IAM** and open it.
2. **Users** → **Create user**.
3. **User name:** their first name (e.g. `Grace`).
4. Tick **Provide user access to the AWS Management Console** → choose **I want to create an IAM user** →
   **Custom password**: make a temporary one → leave **Users must create a new password at next sign-in** ticked → **Next**.
5. **Attach policies directly** → search **AdministratorAccess** → tick it → **Next** → **Create user**.
6. Give them **their sign-in page** (`https://481764314957.signin.aws.amazon.com/console`), their user name and the
   temporary password, **by phone or in person, not in the same message**.
7. Ask them to add **MFA** to their own user straight away (they sign in → their name at the top right → **Security credentials** → **Assign MFA device**).

The Pastor's earlier step-by-step guide ("Goshen website setup guide", with pictures) shows the same screens.

---

## Part 7: Keeping the accounts safe

### The AWS root user (the master login)

- The root user is the email address and password the AWS account was opened with. **Only the Pastor uses it**, and
  only for: card changes, giving or removing logins, and emergencies.
- **MFA (a passkey on the Pastor's phone) must be switched on.** AWS requires it. To set it up, or to move it to a
  new phone: sign in as root at **console.aws.amazon.com** → click the account name at the top right →
  **Security credentials** → **Multi-factor authentication (MFA)** → **Assign MFA device** → **Passkey or security key** →
  follow the phone's prompts. Do this with your helper on a video call. When moving to a new phone, add the new phone
  **before** removing the old one.
- Never write the root password in an email, WhatsApp message or document.

### Everyone else

- Each helper has **their own** user (Part 6), with MFA.
- Remove people when they stop helping (Part 6, situation D). An unused login is a risk.

### GoDaddy

- Turn on **2-step verification** in GoDaddy (your name → **Account Settings** → **Login & PIN** / **Security**).
- Helpers use **Delegate Access**, never the Pastor's password.

### What's deliberately public, and what must never be

- **Public (fine):** the website code on GitHub, and everything on the website itself (times, phone numbers, the
  giving account for donations, photos).
- **Public, and worth remembering:** announcements and their photos are kept in the code's history on GitHub, even
  after they are taken off the website. So only post what is fine to be public for good.
- **Never public:** passwords, MFA codes, access keys, the `terraform.tfvars` file, the original CAC certificate with
  the tax number, anyone's home address, private photos, setup links for the editor, the editor's GitHub App key.

---

## Part 8: The yearly calendar

| When | What | Who |
|---|---|---|
| **January** | New theme of the year, scripture and flyer → update `content/settings.yml` and republish (this also updates the © year). Send in the year's events. | Pastor sends; helper updates |
| **Each month (2 minutes)** | Open the AWS invoice email: total should be $0.00. Open the website on a phone. | Pastor |
| **Before each major event** | Send the flyer and details 1–2 weeks ahead, so it's on the website in time | Pastor or church office |
| **When the domain renewal email comes** | Check auto-renew is on and the GoDaddy card is valid | Pastor |
| **When a bank card changes** | Update it in **both** GoDaddy and AWS | Pastor |
| **When changing phone** | Move the AWS passkey to the new phone first (Part 7). Ask the helper for a new setup link for the announcements editor, and have the old phone removed. | Pastor, with helper |
| **Every 6–12 months** | In the site folder: `git pull`, `npm install`, `npm test`, `npm audit` (should report 0 vulnerabilities). In `infra/`: `terraform plan`, which should say "No changes". Check the budget alert still lists the right people. Run `node tools/editor-admin.mjs people` and remove phones nobody uses. | Helper |
| **When a helper changes** | Part 6 | Pastor and helpers |

### Sending new words or pictures for the website

Most visitors read the website on a phone. Long pages on a small screen mean a lot of scrolling, and people stop
reading. So:

- **Announcements you can post yourself** (Part 11). Everything below is for the other pages, which the helper updates.
- **Short first, more behind a button.** A profile or story shows two or three sentences. The rest is folded away
  behind a "Read more" button for anyone who wants it. Send the full text; the helper will shorten it and send it
  back for you to check.
- **The person must check their own words.** If someone else wrote a profile (or a computer helped write it), the
  person it describes should read and approve it before it goes live.
- **Only true facts.** The helper won't add names, dates or claims that weren't sent.
- **Pictures:** clear photos taken in church work best, with the person facing the camera. Avoid photos taken at
  home, and anything showing bank details, other people's phone numbers or children whose parents haven't agreed.

---

## Part 9: Key facts

Keep this for reference. None of it is secret.

| Item | Value |
|---|---|
| Website | https://goshenbiblelifeinternational.com (www. redirects here) |
| Domain registrar | GoDaddy (the Pastor's account) |
| AWS account name | Goshen Bible Life |
| AWS account ID | 481764314957 |
| Sign-in page for helpers | https://481764314957.signin.aws.amazon.com/console |
| Main AWS region | Europe (London), `eu-west-2` |
| Region for the certificate, firewall and free plan | US East (N. Virginia), `us-east-1` |
| Storage box with the website files | S3 bucket `goshen-website-481764314957` |
| Storage box with Terraform's record | S3 bucket `goshen-website-tfstate-481764314957` (file `goshen-website/terraform.tfstate`) |
| Delivery network | CloudFront distribution `E24JWPQTID89S4` (address `d1imaws92fvs1x.cloudfront.net`) |
| Pricing plan | CloudFront flat-rate **Free** plan (covers the distribution, the firewall and the Route 53 zone) |
| Firewall | WAF web ACL `goshen-website-web-acl` |
| DNS | Route 53 hosted zone for goshenbiblelifeinternational.com, with these nameservers: ns-1161.awsdns-17.org, ns-1904.awsdns-46.co.uk, ns-275.awsdns-34.com, ns-513.awsdns-00.net |
| Budget alert | `goshen-website-monthly-budget` (Billing and Cost Management → Budgets) |
| AWS CLI profile name used by the tools | `goshen` |
| Code | github.com/DavidAdesina/goshen-website |
| Email shown on the website | goshenbiblelifeinternational@gmail.com |
| Announcements editor | https://goshenbiblelifeinternational.com/editor |
| The editor's server | Lambda function `goshen-website-editor` (London), its log in CloudWatch: `/aws/lambda/goshen-website-editor` |
| The editor's list of phones | DynamoDB table `goshen-website-editor` (London) |
| The editor's emails | SNS topic `goshen-website-editor` (London) |
| The editor's GitHub key | SSM Parameter Store: `/goshen-website/editor/github-app` (London), set with `tools/editor-admin.mjs github-key` |
| The editor's GitHub App | "Goshen announcements", installed on the code's repository only |
| Automatic publishing | GitHub Actions workflow "Publish the website" (`.github/workflows/publish.yml`): on every change, and every night at 00:05 Lagos time |
| GitHub's AWS role | IAM role `goshen-website-github-deploy` (can only upload the site and clear CloudFront's cache) |
| Built | December 2026 by Watling Web & Tech (David Adesina) |

---

## Part 10: Words explained

| Word | Plain meaning |
|---|---|
| **Domain (name)** | The website's address: goshenbiblelifeinternational.com. Rented yearly from GoDaddy. |
| **Registrar** | The company you rent the domain from (GoDaddy). |
| **DNS / nameservers** | The internet's address book. The nameservers say *who* answers "where is this website?". For this site it's Amazon (Route 53), not GoDaddy. |
| **AWS** | Amazon Web Services: Amazon's company that hosts websites and apps. |
| **Root user** | The master login for the AWS account. Only the Pastor uses it. |
| **IAM user** | A personal login inside the AWS account for a helper, which can be removed at any time. |
| **MFA / passkey** | A second check after the password, using the phone. Stops someone who has stolen a password. |
| **S3** | Amazon's storage. Holds the website's files (and Terraform's record), privately. |
| **CloudFront** | Amazon's delivery network. Keeps copies of the site around the world so it loads quickly, including in Nigeria. |
| **Free (flat-rate) plan** | Amazon's $0-a-month package for CloudFront websites, with no overage charges. |
| **Route 53** | Amazon's DNS service: tells browsers where the website is. |
| **Certificate / HTTPS / padlock** | Proves the site is genuine and encrypts the connection. Renews itself automatically. |
| **WAF (firewall)** | Blocks known bad traffic before it reaches the website. Required by the free plan. |
| **Budget alert** | An email from AWS if the account starts costing money. |
| **Terraform** | A tool that sets up the hosting from written instructions (the `infra/` folder), so it's the same every time. |
| **State** | Terraform's record of what it has set up. Kept in a private S3 storage box. |
| **`terraform.tfvars`** | A small private file on the helper's computer with the email addresses for the budget alert. Never uploaded. |
| **GitHub** | A website that keeps every version of the code safe. |
| **Commit / push** | Save a version of the code / send it to GitHub. |
| **Build / deploy (publish)** | Turn the content files into web pages / upload them to the live website. |
| **Delegate Access** | GoDaddy's way of letting a helper manage the domain without the Pastor's password. |
| **Announcements editor** | The page (goshenbiblelifeinternational.com/editor) where the Pastor writes announcements on his phone. |
| **Setup link** | A one-time link that lets one phone use the announcements editor. It works once, for 7 days. |
| **Lambda (function)** | A small program Amazon runs only when it is needed. The editor's server is one. |
| **DynamoDB** | Amazon's simple database. The editor keeps its list of phones in it. |
| **SNS** | Amazon's email-sending service. Sends the editor's emails. |
| **SSM Parameter Store** | Amazon's safe place for a secret setting, here the GitHub App's key. |
| **GitHub Actions / workflow** | GitHub's automatic helper. Here it builds, checks and publishes the website after every change. |
| **GitHub App** | A limited login for a program. The editor uses one that can only change this website's files. |
| **Pull** | Fetch the latest version from GitHub (including the Pastor's announcements) before working. |

---

## Part 11: Posting announcements from your phone

You can put announcements on the website yourself, from your phone. Nobody else needs to be involved. They appear on
the **Announcements** page, and the newest ones show on the front page too.

### Setting up your phone (once)

1. David sends you a **setup link** on WhatsApp.
2. Tap it on your phone. It opens in your web browser and says the phone is set up.
3. Follow the **Home screen** steps on the same screen (they are also on the editor's **Help** screen). After that,
   the editor has its own icon, like an app.

A setup link works once, on one phone, for 7 days. If you change phones, ask David for a new link.
Never forward a setup link to anyone else.

### Posting an announcement

1. Open the editor. Tap **Write a new announcement**.
2. Write a short heading, then your message. The **B** and **I** buttons above the message make words bold or slanted.
3. Add photos if you like, or none. Any photo from your phone or WhatsApp is fine, whatever its size.
   The editor shrinks it and removes hidden details, such as where the photo was taken.
4. Choose how long it should show: 1, 2 or 4 weeks, a date you choose, or until you take it down.
   Tick **Keep it at the top** for important news.
5. Check how it looks (you can see it as on a phone or a computer), then tap **Put it on the website**.
   It appears within about 2 to 4 minutes.

### Changing your mind

- **Change it:** tap the announcement on the start screen, then **Change it**, then **Save the changes**.
- **Take it down:** tap it, then **Take it off the website**. You can put it back later.
- **Undo:** tap it, then **Undo the last change**, or **Earlier versions** to choose an older one.
- **Share it:** tap it, then **Share it on WhatsApp**.

### Good to know

- **You can't break the website.** The editor checks everything before it goes up. If something is wrong, it tells
  you in plain words and nothing changes on the website.
- **Your writing is saved on the phone as you go**, even if you lose signal or the page closes. When you have signal
  again, open the editor and tap **Carry on**.
- **Want to try it first?** On the Help screen, tap **Practise**. It works just like the real thing, but nothing goes
  on the website.
- **If David changes the same announcement at the same time,** the editor tells you and asks which version the website
  should show. Nothing is lost.
- **Keep it public-friendly.** Everything posted is public, and stays in the website's history even after it is taken
  down. Don't post bank details other than the church's giving account, private phone numbers, home addresses, or
  photos of children without their parents' agreement.
- **Need help?** On the Help screen, tap the WhatsApp button to message David.

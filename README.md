# PetroDash - Pterodactyl Client Dashboard

[![License: Apache 2.0](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![Docker](https://img.shields.io/badge/Docker-Ready-blue?logo=docker)](https://www.docker.com/)
[![Languages](https://img.shields.io/badge/Languages-6-orange)](https://github.com/NightFury-Supreme/PetroDash)

A free, open-source dashboard and client panel for **Pterodactyl** hosting. Let your users deploy and control game servers, pay with **PayPal** or **Razorpay** in their preferred currency, buy plans or recurring subscriptions, earn coins, open support tickets, and manage everything in one clean dashboard — available in 6 languages.

![PteroDash Logo](images/logo.svg)

---

## Install

Run this single command on your server as `root` (or with `sudo`):

```bash
bash <(curl -s https://raw.githubusercontent.com/NightFury-Supreme/PetroDash/main/pterodash.sh)
```

The guided installer sets up everything automatically — database, security settings, domain, SSL certificate, admin account, and automatic updates.

### Manage Anytime

After installation, just type `pterodash` in your terminal to open the management menu:

```bash
pterodash
```

Every time you run it, it fetches the latest management tools from GitHub so you never get stuck on an outdated copy. From the menu you can:

- **Install** a fresh copy of PteroDash
- **Update** to the latest release (automatically adds any new optional settings without wiping your data or secrets)
- **Repair** your **currently installed version** without upgrading unexpectedly
- **Create or reset** an admin account
- **Change your domain or SSL** certificate
- **Start, stop, restart, or view logs**
- **Uninstall** cleanly

> For step-by-step setup and troubleshooting, see the [Installation Guide](INSTALL.md).

---

## Dashboard Preview

![Dashboard Screenshot](images/dashboard.png)

---

## What You Get

### Game Server Management
- **Easy Server Creation**: Users pick a game/software type and location to deploy a server in seconds.
- **Full Control Panel**: Live console, start/stop/restart/kill buttons, real-time CPU, RAM, disk, and network charts.
- **Built-In File Manager**: Browse, search, edit text files, upload files with live progress, download, rename, move, copy, compress/extract, change permissions, and pull files from a URL.
- **Backups, Databases & Schedules**: Create and manage backups, databases, automated tasks, startup options, network ports, and SFTP access.
- **Shared Access**: Invite other users to help manage a server with specific permissions.
- **Clear Status Screens**: Helpful pages when a server is queued, creating, reinstalling, suspended, waiting for renewal, or ran into an error.
- **Panel Login Credentials**: Users can view and reset their Pterodactyl Panel login right from the dashboard.
- **Health & Uptime Monitoring**: Live status checks so you know if your panel or servers are reachable.
- **Automatic Background Handling**: Queued server creation, automatic suspensions/unsuspensions, renewal checks, hourly billing, daily currency updates, and cleanup all run automatically.

### Billing, Payments & Store
- **Two Billing Modes**: Switch anytime between:
  - **Resource Plans** — fixed monthly or long-term packages with optional server renewal and free renewal for premium users.
  - **Pay-As-You-Go** — users top up coins and pay only for the resources they run, with custom hourly rates per resource, location, and game type.
- **Flexible Plans & Cycles**: Offer monthly, quarterly, semi-annual, annual, and lifetime plans with per-period discounts, stock limits, purchase limits, and categories.
- **PayPal & Razorpay**: Accept one-time payments, coin top-ups, and **auto-renewing subscriptions** through both PayPal and Razorpay — set up right inside Admin Settings with no manual config file editing.
- **Multi-Currency Pricing**: Customers see prices and pay in their preferred currency (with country suggestion), backed by automatic daily exchange rates, manual admin overrides, optional markup, smart rounding, and choosing which gateways show per currency.
- **Coupons & Promo Codes**: Offer percentage or fixed discounts with expiration and usage limits.
- **PDF Invoices & Clear Checkout Pages**: Automatic downloadable invoices showing order details, currency conversion, discounts, tax, and payment reference — plus clean success and failed checkout screens.

### Coins, Rewards & Referrals
- **Join Discord for Coins**: Connect one or multiple Discord servers and reward members for joining (protected against leave-and-rejoin repeat claims).
- **Linkvertise Tasks**: Reward users with coins for completing configured links, with timers, cooldowns, and daily limits.
- **Gift Codes**: Users and admins can create and redeem shareable gift codes for coins or extra server resources.
- **Referrals**: Give every user an invite link to earn rewards for bringing friends, with custom referral codes unlocked after reaching an invite goal.

### Accounts & Security
- **Flexible Login**: Email and password (with optional email verification and password reset), plus **Discord** and **Google** sign-in and optional auto-join to your Discord server.
- **Linked Accounts**: Users can link Google and Discord accounts to sign in to the same profile and safely manage them from their profile (protected so users cannot lock themselves out).
- **Two-Factor Authentication**: Extra account protection using authenticator apps and backup codes.
- **Sessions & Activity**: Users can see where their account is signed in (location and device), sign out remote devices, and review their account history.
- **Protected by Default**: Passwords, payment keys, bot tokens, and 2FA secrets are stored securely and encrypted — and payments are always verified server-side before delivering anything.

### Ads, Emails & Support
- **Google AdSense**: Display ads in chosen dashboard spots, with an optional adblocker reminder popup.
- **Automatic Emails**: Send branded emails for account verification, password changes, login alerts, bans, email changes, 2FA updates, invoices, and support replies.
- **Built-In Support Tickets**: Organize requests by department and priority with live chat replies, `@mentions`, staff badges, formatted text, file attachments, and clear open/pending/resolved/closed tracking.

### Admin Dashboard
- **Overview & Revenue Reports**: Track users, servers, tickets, and revenue in your base currency with clean charts.
- **Billing & Store Manager**: Manage billing mode, plans, hourly rates, limits, coin top-ups, renewal rules, subscriptions, currencies and exchange rates, payment gateways, store items, coupons, and refunds.
- **User Manager**: Search users, adjust coins or resources, change roles, issue temporary or permanent bans, manage plans and servers, renew servers for free, and unlink OAuth accounts if needed.
- **Server Manager**: Manage every server across all users with full console/files/logs access, status pages, ownership transfer, resource edits, suspend/unsuspend (automatically extending expired renewals), free renewal extensions, and delete.
- **Eggs & Locations**: Organize games/software and server locations with custom categories, pricing, startup options, icons, and country flags.
- **Earn & Gift Managers**: Set up Linkvertise and multiple Discord reward servers (with step-by-step setup guides and safe key rotation) and manage gift codes.
- **Settings & Automatic Updates**: Customize your brand name, logo, favicon, login options, payment gateways, email sender, default resources, AdSense, referral rewards, and turn on one-click or automatic updates.
- **Activity & Audit Logs**: Users see only their own clean history, while admins see complete records of every action and change.

### Themes & Languages
- **Light, Dark & System Modes**: Automatically matches the user's device preference and can be switched anytime.
- **6 Languages**: English, Arabic (with right-to-left layout), German, Spanish, French, and Hindi.

---

## Community & Links

- **Installation Guide**: [INSTALL.md](INSTALL.md)
- **What's New**: [CHANGELOG.md](CHANGELOG.md)
- **Discord**: [Join our Discord](https://discord.gg/vQzbuQD7Xp)
- **Issues & Feedback**: [GitHub Issues](https://github.com/NightFury-Supreme/PetroDash/issues)
- **License**: [Apache 2.0](LICENSE)

---

<p align="center">Made with ❤️ for the game server hosting community.</p>

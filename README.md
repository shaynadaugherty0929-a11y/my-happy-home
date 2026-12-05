# My Happy Home 🏡

A free, colorful, installable family cleaning tracker designed for phones.

## Features
- Room-by-room daily, weekly, and monthly cleaning lists
- Custom tasks and progress summaries
- Separate age-appropriate Cleanup Captain challenges for Layla and NJ
- Email/password accounts and a shared family household
- Household invite code so a partner can join the same home
- Shared task checkmarks and children's stars across signed-in devices
- Offline app shell after the first successful visit

## First-time family setup
1. Open the published app and use **Create account** with an email address and password (at least 6 characters).
2. If Supabase asks you to confirm your email, open its confirmation email, then return to the app and sign in.
3. Tap **Create our family home** on the first device. Existing tasks and checkmarks on that device are copied into the shared household.
4. Share the displayed invite code with your partner.
5. On the partner's device, open the app, create their own account, sign in, enter the invite code, and tap **Join a family home**.

Both adults should use their own sign-in. Do not share passwords. The Supabase publishable key in `supabase-config.js` is intended for browser use; never place a Supabase secret/service-role key or database password in app files.

## Supabase
The database foundation is in `supabase/setup.sql`. It uses Supabase Auth and row-level security. The setup SQL must be run once in the Supabase SQL Editor before family sharing is used.

## Publish with GitHub Pages
In the repository, open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, select **main** and **/(root)**, then save. New commits are published by GitHub Pages automatically after its build finishes.

## Notes
The app keeps a local copy for quick loading and offline display. When signed in to a household, changes are uploaded to Supabase and refreshed on other devices. A newly joined household loads the shared household's current tasks and progress.

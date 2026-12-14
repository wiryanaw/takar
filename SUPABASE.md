# Connect Takar to Supabase and Google sign in

Until these steps are done, Takar runs as the demo: Continue with Google signs in to
Rina's sample data and nothing leaves the browser. Once `.env.local` has your keys,
the same button does a real Google sign in and every change syncs to Supabase.

## 1. Create the Supabase project

1. Go to [supabase.com](https://supabase.com), sign in, and create a new project named **Takar**.
   Choose the region closest to you (Singapore for Indonesia).
2. When it is ready, open **SQL Editor → New query**, paste all of `supabase/schema.sql`, and press **Run**.
   This makes three tables (profiles, entries, measurements) where each person can only see their own rows.

## 2. Create the Google sign in client

1. In [Google Cloud Console](https://console.cloud.google.com), create a project named **Takar**.
2. **APIs & Services → OAuth consent screen**
   * User type: **External**. App name: Takar. Add a support email.
   * Scopes: `openid`, `email`, `profile`.
   * While testing, add your Gmail under **Test users**.
3. **Credentials → Create credentials → OAuth client ID → Web application**
   * **Authorized JavaScript origins:** `https://YOUR-PROJECT-REF.supabase.co`
   * **Authorized redirect URIs:** `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback`
     (copy the exact one from Supabase: **Authentication → Sign In / Providers → Google → Callback URL**)
4. Copy the **Client ID** and **Client secret**.

## 3. Turn on Google in Supabase

1. **Authentication → Sign In / Providers → Google**: switch it on and paste the Client ID and Client secret. Save.
2. **Authentication → URL Configuration**
   * **Site URL:** `http://localhost:5175` for now (your live address later).
   * **Redirect URLs**, add each address you open Takar from:
     * `http://localhost:5175`
     * `http://localhost:5176`
     * `https://localhost:5443`
     * `https://192.168.1.5:5443` (the iPhone preview; use your Mac's address if it changes)

Google only talks to Supabase, so the iPhone preview on your Wi‑Fi address works too.

## 4. Add the keys to Takar

1. In Supabase, **Project Settings → API Keys**, copy the **Project URL** and the **publishable** key
   (called **anon public** on older projects). Never use the secret or service_role key in the app.
2. In the Takar folder, copy `.env.example` to `.env.local` and fill both in.
3. Restart the dev server (`npm run dev` or `npm run dev:phone`).

## What changes with real accounts

* **Today** is the real date instead of the demo's Mon 14 Dec 2026.
* A first sign in goes through onboarding with your Google name, email and photo.
* Every weigh in, measurement, goal and setting is saved to Supabase a moment after you change it.
  Changes made offline are kept on the device and sent the next time Takar opens or comes back online.
* **Sign out** clears the data from that device only; your other devices stay signed in.
* **Delete all data** removes your entries, measurements and goal from Supabase.

## Before going public

* In Google Cloud, set the consent screen to **In production**. Google asks for a public
  privacy policy link and the app's home page.
* Add your live address to Google's origins (not needed for Supabase redirects) and to Supabase's
  Site URL and Redirect URLs.
* Takar has no way yet to delete the Google sign in account itself, only its data. That needs a small
  Supabase Edge Function, because deleting a user needs the secret key, which must never ship in the app.

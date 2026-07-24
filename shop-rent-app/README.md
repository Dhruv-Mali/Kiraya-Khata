# Kiraya Khata — Shop Rent Register (Supabase se)

Ek Next.js app jisme aap apne dukaan kirayedaron (tenants) ki details rakh sakte hain, aur data ab
**Supabase** (cloud database) me save hota hai — matlab aap kisi bhi device/browser se login karke
same data dekh aur update kar sakte hain.

- Naam, mobile number, dukaan number, mahine ka kiraya, aur har mahine ki tareek (due day)
- Status auto-dikhta hai: **Bhar Diya**, **Baaki Hai**, **Der Ho Gayi**
- "Rasid Print" se turant ek professional rent receipt print/PDF ho jata hai
- Har payment `payments` table me record hoti hai (audit trail ke liye)

## Step 1 — Supabase project banayein

1. [supabase.com](https://supabase.com) par jaakar free account banayein aur **New Project** banayein.
2. Project ban jaane ke baad, left sidebar me **SQL Editor** kholein.
3. Is repo ki `supabase/schema.sql` file poori copy karke SQL Editor me paste karein aur **Run** dabayein.
   Isse `tenants` aur `payments` tables ban jayengi.
4. Left sidebar me **Project Settings → API** kholein. Yahan se do cheezein copy karein:
   - **Project URL** (e.g. `https://xxxxx.supabase.co`)
   - **anon public** key

## Step 1.5 — Apna login user banayein

App ab **login se protected** hai — bina sign in kiye koi data nahi dekh sakta. Signup form nahi hai
(taaki koi bhi random user account na bana sake); aapko apna login khud Supabase dashboard se banana hai:

1. Supabase dashboard me left sidebar → **Authentication → Users** kholein.
2. **Add user → Create new user** dabayein.
3. Apna email aur ek strong password bharein.
4. **Auto Confirm User** ka checkbox zaroor ON rakhein (nahi to email confirm karne ka jhanjhat aayega).

Bas — yahi email/password app ke login page me daalkar sign in kar sakte hain. Baad me aur log-in
banane ho (jaise ghar ke kisi aur member ke liye) to yahi steps repeat kar sakte hain.

## Step 2 — Env variables set karein (local par)

```bash
cp .env.local.example .env.local
```

Fir `.env.local` file kholkar apni Project URL aur anon key bharein:

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key
```

## Step 3 — Local par chalayein

```bash
npm install
npm run dev
```

`http://localhost:3000` par app khul jayega.

## Step 4 — Vercel par deploy karein

1. Is folder ko GitHub repo me push karein.
2. [vercel.com](https://vercel.com) → **Add New Project** → apna repo select karein.
3. Deploy karne se pehle **Environment Variables** section me yeh dono add karein:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. **Deploy** dabayein. 1-2 minute me live URL mil jayega.

## Zaroori baat — security

Ab app login-protected hai: database policies sirf **authenticated (logged in) users** ko hi
read/write karne dete hain. Bina sign in kiye — chahe kisi ke paas URL/anon key bhi ho — koi data
nahi dekh sakta. Apna password kisi ke saath share na karein, aur agar lagta hai ki kisi aur ko pata
chal gaya hai, to Supabase → Authentication → Users me jaakar us user ka password reset kar dein.

## Files

- `app/page.js` — poora app (list, add/edit/delete, receipt printing) — ab Supabase se connected
- `lib/supabaseClient.js` — Supabase client setup
- `supabase/schema.sql` — database schema (SQL Editor me run karein)
- `.env.local.example` — required environment variables ka template

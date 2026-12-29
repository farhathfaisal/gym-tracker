# Gym

A mobile-first workout log for Farhath. It replaces the Notion table: each gym day is a short list of exercises with a weight, a sets × reps value, and a done tick. Repeat a past day, train, tick things off. It also tracks calories and body weight.

The app is an installable PWA. Add it to the iPhone Home Screen and it opens full screen, like a native app.

## Stack

- Next.js (App Router) and TypeScript
- shadcn/ui on the UI SDK base (`@ui-sdk/react` + `@ui-sdk/core`), with Tailwind CSS v4
- A four-digit passcode checked on the server. There is no email code and no Supabase Auth login.
- Postgres via the Supabase service role, only from server routes. Row Level Security stays on, so the anon key cannot read the gym tables.
- Framer Motion for reorder and check animation

Edits apply on screen immediately and are queued on the phone. They retry until the server accepts them, including after the gym wifi drops. Concurrent edits made while a save is in flight are kept and rebased onto the server snapshot, so the UI does not snap back to an older value. The last loaded workout opens from that cache with no network round trip.

## Passcode

The keypad is shown the first time you open the app in the browser or from the Home Screen. After the right code, the browser keeps you signed in for ten years. Each visit renews that. Clearing Safari website data is what shows the keypad again.

Set `APP_PIN` in Vercel. It must be exactly four digits. Do not put it in the repo.

`SESSION_SECRET` signs that cookie. It is a long random string, also server-only.

`SUPABASE_SERVICE_ROLE_KEY` is the secret key from Supabase → Project Settings → API keys. The server uses it for every read and write. It must never be a `NEXT_PUBLIC_` variable.

## Local development

```bash
npm install
cp .env.example .env.local
```

Fill in `.env.local` with a four-digit `APP_PIN`, a long `SESSION_SECRET`, and the service role key. Then:

```bash
npm run dev
```

Open http://localhost:3000 and enter the passcode.

To click through sample workouts and food without Supabase, set `GYM_DATA=mock` plus your own `APP_PIN` and `SESSION_SECRET` in `.env.local`. Add `FOOD_AI=mock` to try the estimate screens with made-up answers and no OpenAI key.

Do not set `GYM_DATA` or `FOOD_AI` on Vercel.

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

## Environment variables

| Name | Where | Purpose |
| --- | --- | --- |
| `SUPABASE_URL` | Server | Project URL. `NEXT_PUBLIC_SUPABASE_URL` is accepted as a fallback. |
| `SUPABASE_SERVICE_ROLE_KEY` | Server | Secret key. Bypasses RLS only on the server. |
| `APP_PIN` | Server | Four-digit passcode. Farhath sets this in Vercel. |
| `SESSION_SECRET` | Server | HMAC secret for the session cookie. At least 32 characters. |
| `OPENAI_API_KEY` | Server, optional | Turns on AI calorie estimates. Without it, food is entered by hand. |
| `OPENAI_FOOD_MODEL` | Server, optional | Model for estimates. Defaults to `gpt-6.1-terra`. It must accept images and structured outputs. |
| `GYM_DATA` | Server, local only | `mock` uses sample data. |
| `FOOD_AI` | Server, local only | `mock` returns made-up estimates. Works only with `GYM_DATA=mock`. |

## Deploy on Vercel

The project is already connected: [gym-tracker](https://vercel.com/farhath-faisals-projects/gym-tracker). Production is https://gym-tracker-gray-three.vercel.app.

In that project’s Settings → Environment Variables, for Production:

1. `APP_PIN` — four digits.
2. `SUPABASE_SERVICE_ROLE_KEY` — Supabase dashboard → Project Settings → API keys → secret key (`sb_secret_...` or the legacy `service_role` key).
3. `SESSION_SECRET` — any long random string.
4. `SUPABASE_URL` — `https://nwjotwbzinmjevxvyzva.supabase.co` if it is not already set.

Redeploy after saving them. Do not set `GYM_DATA`.

Calories and weight also need the migration in [Schema](#schema). AI estimates also need [an OpenAI key](#ai-estimates).

## Add to the iPhone Home Screen

1. Open https://gym-tracker-gray-three.vercel.app in Safari.
2. Tap Share, then **Add to Home Screen**.
3. Open the Gym icon and enter the passcode once.

After that, the icon opens straight into the log, including when the gym wifi is down.

## How a session works

- Home lists days, newest first, with a count such as 4/6. Today is the large card when that date exists in Australia/Melbourne.
- **Repeat** copies that day’s exercises, weights, sets × reps, and order onto today, clears every tick, and opens the new day.
- Tick a row, change the weight with the keypad or ±2.5 kg, and set sets × reps from the usual values or a custom one.
- Drag the grip to reorder. Swipe a row left to delete it.
- **Add exercise** searches existing names or creates one.
- The line under the sets × reps is the previous weight for that exercise.
- Tap the exercise name for a simple weight chart.
- **Edit** changes the date and focus, or deletes a day you repeated by mistake.

## Calories and weight

Tap **Calories** on Home, or swipe across to it.

- **Day** lists what you ate and the total. Tap **+** to add food by text, photo, or your own numbers. Tap an item to edit or delete it.
- **Week** runs Monday to Sunday. The average counts only days with something logged.
- **Weight** keeps one weight per date in kg, with a chart.
- The daily target is optional. The app does not suggest one.

Days follow Australia/Melbourne, like the workouts.

### AI estimates

Estimates use the OpenAI API. A ChatGPT subscription does not pay for it: [API usage is billed separately](https://help.openai.com/en/articles/9039756-managing-billing-for-chatgpt-and-the-api-platform).

1. Create a project and an API key at https://platform.openai.com, and add billing.
2. Set a low monthly spending limit on that project.
3. Add the key to Vercel as `OPENAI_API_KEY`, for Production, and redeploy.

The key stays on the server. Only a browser that has entered the passcode can ask for an estimate. The passcode is four digits, so the spending limit is what caps the cost if someone guesses it.

Photos are shrunk on the phone, sent to OpenAI for the estimate, and not saved by the app. Nothing is saved until you check the estimate.

To use another AI provider, implement `FoodAnalyzer` in `src/lib/server/food-ai/types.ts` and return it from `foodAnalyzer()`.

## Schema

`supabase/migrations/20261229030000_calorie_tracking.sql` adds `gym_food_entries`, `gym_body_weights`, and `gym_nutrition_settings`. Run it once in the Supabase SQL editor, or with `supabase db push`. It does not change existing tables. Until it is applied, workouts keep working and Calories says its tables are missing.

Row Level Security stays enabled on every `gym_` table.

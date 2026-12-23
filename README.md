# MultiGuard Diary

A daily diary that notices slow change in an elderly cat: weight, energy intake, photos and blood tests.
Runs entirely on Cloudflare (Workers, D1, Cron, optionally R2). `/demo` is public and uses invented data; `/app` is private.

**This is not a diagnostic tool and has not been validated on clinical outcomes.**

## The idea

People who see a cat every day miss gradual decline. So do most trackers: comparing today with the last 14 days means the reference sinks along with the cat. MultiGuard freezes the usual range from the first 14 readings and accumulates small shortfalls with a one-sided CUSUM.

![Detection rate by rate of weight loss](public/detection.png)

Simulated 4.4 kg cat, daily noise SD 0.05 kg, day-to-day correlation 0.3, 8,000 runs. Every rule is tuned to the same 10% false-alarm rate per 90 days:

| Loss per week | Rolling 14-day | Rolling 30-day | Fixed + CUSUM |
|---|---|---|---|
| 0.25% | 22% | 39% | 100% |
| 0.5% | 39% | 77% | 100% |
| 1% | 78% | 99% | 100% |

The app uses a threshold of 12. In the same simulation that gives a 15% false-alarm rate per 90 days and a median delay of 24 days at 0.5% per week. False alarms depend heavily on noise: with a day-to-day correlation of 0.6 the rate is 37%. Real readings from one cat are needed to know which case applies.

## Design decisions

- **Statistics decide, the model transcribes.** Gemini reads lab reports and describes photos against a JSON schema. It never judges health, and photo descriptions do not feed the detector.
- **A person confirms every lab value.** Results stay in draft until checked. Unknown units, probable decimal slips and high/low flags that contradict the printed range are marked for review. The model's original reading is kept, so its error rate can be measured later.
- **Units are normalised.** Reports in mg/dL and in SI units become comparable, and each report keeps its own printed reference range.
- **Intake is tracked in kcal, not grams.** Swapping dry food for wet triples the grams without changing intake. Calorie values are frozen on the day they are logged.
- **Explaining a change does not delete it.** Tags such as "cold day" are shown on the chart but do not remove the reading, otherwise a run of plausible excuses would hide a real decline.
- **Missing is not zero.** A blank intake is skipped; an explicit 0 counts.

## Layout

| Path | What |
|---|---|
| `analysis/detector.py` | Reference detector |
| `analysis/simulate.py` | Comparison of rules, writes the figure and `results.json` |
| `src/detector.ts` | Port used by the Worker, checked against Python via `test/golden.json` |
| `src/labs.ts` | Unit conversion and misread checks |
| `src/files.ts` | File storage in D1 or R2 |
| `src/index.ts` | API and daily job |
| `public/` | Interface, no build step or framework |

## Deploy

Needs Node 22+ and a free Cloudflare account. Photos and reports are stored in D1 by default. For more than about 350 MB, switch on R2 in the dashboard (it may ask for a payment card), run `npx wrangler r2 bucket create multiguard-files` and uncomment `r2_buckets` in `wrangler.jsonc`; existing files stay readable.

```sh
npm install
npx wrangler login
npx wrangler d1 create multiguard          # copy database_id into wrangler.jsonc
npm run db:migrate
npm run deploy
npx wrangler secret put APP_PASSCODE       # 12 characters or more
openssl rand -hex 32 | npx wrangler secret put SESSION_SECRET
npx wrangler secret put GEMINI_API_KEY     # optional; without it, type lab values in by hand
```

Gemini keys come from https://aistudio.google.com/apikey. On the free tier Google may use submitted content to improve its products, so cover names and addresses on reports or use a paid key.

To run locally, copy `.dev.vars.example` to `.dev.vars`, fill it in, then `npm run dev`.

## Test

```sh
npm test && npm run typecheck    # detector parity, unit conversion, missing data
python test/e2e.py               # whole app in the Workers runtime, with Gemini stubbed
```

## The same design on AWS

Workers → Lambda with API Gateway; static assets → S3 with CloudFront; D1 → RDS, or DynamoDB keyed by date; files → S3 with a private bucket; Cron Trigger → EventBridge Scheduler; Worker secrets → Secrets Manager. Cloudflare was chosen because a one-user app fits its free tier and has no idle cost.

## Known limits

- One cat, one owner, one passcode.
- Detector results come from simulation, not real outcomes.
- The reading accuracy of the vision model on real reports has not been measured yet.

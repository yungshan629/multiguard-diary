# MultiGuard Diary

A diary that notices slow change in an elderly cat from what an owner will really record: a photo, a spoken note, two taps, and a weight once a week.
Runs entirely on Cloudflare (Workers, D1, Cron, optionally R2). `/demo` is public and uses invented data; `/app` is private.

**This is not a diagnostic tool and has not been validated on clinical outcomes.**

## The idea

People who see a cat every day miss gradual decline. So do trackers that compare with a rolling average, because the average sinks along with the cat. MultiGuard keeps its reference fixed: the first three weights, and the first clear photo from each angle.

An earlier version asked for daily weights and weighed meals. It was dropped after its first user pointed out that nobody does that, and that food put down is not food eaten. The detector was redesigned for sparse data instead.

![Detection rate by rate of weight loss](public/detection.png)

Simulated 4.4 kg cat weighed once a week for 6 months, 0.05 kg reading noise, 20,000 runs. Both rules tuned to the same 10% false-alarm rate:

| Loss per week | Rolling average | Fixed baseline + CUSUM |
|---|---|---|
| 0.25% | 31% noticed | 100% |
| 0.5% | 72% | 100% |
| 0.75% | 98% | 100% |

The app uses a more sensitive threshold. It notices a 0.5% weekly loss after a median of 6 weeks (8 when weighed fortnightly), with a false alarm in 22% of 6-month periods. "Ate less than usual" is tracked with a Bernoulli CUSUM that ignores days without a record: if a cat starts eating less on 70% of days, the median delay is 9 days; false alarms occur in 17% of 90-day periods.

## Design decisions

- **Photos are compared blind.** The model sees the reference and the new photo in random order and is not told which is newer, so it cannot lean towards "got worse". It may answer "cannot tell". A sign is reported only when it shows in 3 of the last 5 comparable photos, with both pictures side by side.
- **Nothing waits for a save button.** An earlier version filled the form from speech and asked the owner to check and save. In real use the phone reloaded the page while the AI was busy, and the words were gone. Now a recording is stored first, turned into text afterwards, written into the diary by itself, and then deleted. If the page closes at any step, the next visit continues from there. Taps and typing save themselves too.
- **No calories.** Estimating them from a photo is unreliable, and weight already shows the outcome. Photos of the bowl were tried and dropped: "ate less than usual" is one tap, and the picture added nothing.
- **People check only the lab values in doubt.** Each report is read twice, by two models and in different orders. It is saved without review only when both readings match and no result has an unknown unit, an implausible size, a contradictory high/low flag, a value outside the printed range, or a two-fold change since the last test. Two readings can still share a mistake, so the original file, the first reading and an automatic-save mark are kept for measuring the error rate. mg/dL and SI reports become comparable.
- **Face photos: the model scores, the owner can correct.** The app uses the [Feline Grimace Scale](https://doi.org/10.1038/s41598-019-55693-8) (five parts of the face, 0-2 each, pain relief advised above 0.39). A [2025 test](https://doi.org/10.1038/s41598-025-27404-z) found that general chatbots, Gemini included, score it too low, while [cat owners agree well with vets](https://pmc.ncbi.nlm.nih.gov/articles/PMC7933168/). A first version therefore asked the owner to score every doubtful photo, but five questions a day is more than people will keep up. Now the model's score is shown straight away and used as it is, and a correction starts from the model's answers. The app speaks up at the published cut-off, or when a score is 0.2 above the cat's own usual (that step is my choice, not validated). The cost: a photo the model wrongly scores as calm raises nothing. The model is one setting, so a better one can replace it. The scale is for acute pain only, and is © Université de Montréal; the app links to the official guide and copies none of its pictures.
- **Photos are also an album.** Face photos and everyday photos appear on a photo wall, next to old pictures the owner adds only to keep. Those are filed by the date in their EXIF data, and they never reach the model. Stored copies are at most 2048 px and carry no EXIF, so location is not kept.
- **Reasons to come back.** Recent photos run along the top of the page, and each week becomes one collage to save, drawn in the browser and not stored. A cartoon of the cat walks along the bottom bar and mentions the one thing still missing today. The model only reads the coat (pattern and six colours, checked before use); the drawing is code, so there is no image generator to pay for. Nothing counts streaks or punishes a missed day, since that would invite made-up entries, and the cartoon does not celebrate on a day the real cat is unwell. It can be switched off.
- **Not tied to one AI.** Set `OTHER_AI_KEY` (secret) and `OTHER_AI_MODEL` to read photos with another model through OpenRouter, or any OpenAI-style API with `OTHER_AI_BASE`. Gemini stays as the fallback, and keeps voice notes and blood tests. Scores from different models are not directly comparable.
- **Quota.** Free Gemini quotas for the full models are small. When they run out, photos and voice fall back to a lighter model; blood tests wait instead, because a wrong number there matters more. Anything unread can be read again later.
- **The vet's comments lead.** Blood results reach an owner through a vet, so the printed interpretation is read from the report and shown first, and the owner can type or say what the vet explained. The model only marks which results the comments cover. Code then raises just two things: an out-of-range result the vet did not mention, and a statement that contradicts the number on file. An earlier version told the owner to "ask the vet soon" about results a pathologist had already explained.
- **Blood-test notes are written rules, not generated text.** `public/comment.js` groups related values (for example high red cells with high protein), gives common explanations including harmless ones, and drafts questions for the vet in English. The same numbers always give the same note, and each rule can be reviewed.
- **Missing is not normal.** Days without a record are skipped, never counted as fine.
- **"Than usual" can drift.** Owners get used to a new normal, which is why weight and photos use a fixed reference and are shown separately.

## Layout

| Path | What |
|---|---|
| `analysis/detector.py` | Reference detector |
| `analysis/simulate.py` | Comparison of rules, writes the figure and `results.json` |
| `src/detector.ts` | Port used by the Worker, checked against Python via `test/golden.json` |
| `src/labs.ts` | Unit conversion and misread checks |
| `public/comment.js` | Rules behind the blood-test notes |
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
npm test && npm run typecheck    # detector parity, photo rule, unit conversion, missing data
python test/e2e.py               # whole app in the Workers runtime, with Gemini stubbed
```

## The same design on AWS

Workers → Lambda with API Gateway; static assets → S3 with CloudFront; D1 → RDS, or DynamoDB keyed by date; files → S3 with a private bucket; Cron Trigger → EventBridge Scheduler; Worker secrets → Secrets Manager. Cloudflare was chosen because a one-user app fits its free tier and has no idle cost.

## Known limits

- One cat, one owner, one passcode.
- Detector results come from simulation, not real outcomes.
- The error rate of the photo comparison is unknown. The next step is to run it on pairs of photos from the same week, where every reported change is a false one.
- The reading accuracy on real lab reports has not been measured yet.

# Santa vs. the HDB

**▶ Play now: https://santa-vs-hdb.onrender.com** (open it on the projector, press *Show join QR*, and phones scan to join)

> **Santa vs. the HDB** · Santa’s sleigh gets stuck outside a block with no chimney, so the audience votes to send the parcel by lift or laundry pole and watches the delivery go gloriously wrong. *Database + Realtime*

No chimney. One parcel. Two terrible ideas. Vote live for the lift or the laundry pole and watch the leading route go wrong together.

## Run it
1. In a **new Supabase project**, run `setup.sql` and then `migrations/002_rounds.sql` in **SQL Editor**. Already ran `setup.sql` before? Run only the migration. Together they create the votes and rounds tables, the RLS policies, the `start_round`/`close_round` functions and the Realtime publication.
2. Copy `.env.example` to `.env.local`. In the Supabase Dashboard's **Connect** dialog, copy the Project URL and the **publishable** key. Do not use the secret/service-role key.
3. With Node.js 22.12+ installed: `npm ci`, then `npm run dev`. Run `npm test` and `npm run build` to check the project.
4. Deploy on Render: **New → Blueprint**, pick this repo, and Render reads `render.yaml` (static site, `npm ci && npm run build`, publishes `dist`). Enter both `VITE_` values when prompted; they are baked in at build time, so redeploy after changing them. No server or Edge Function required.

## How a round works
1. Anyone presses **Start a 12-second round**. `start_round()` stores the deadline in Postgres, and pressing it on two screens still gives one round.
2. Phones vote. The split stays hidden: the windows of Block 1225 light up with turnout and the parcel gets more nervous.
3. At the deadline the first screen to notice calls `close_round()`, which counts the votes and writes the outcome **once**. RLS rejects late votes, so a refresh or a slow phone can't rewrite the joke.
4. Every screen gets the same reveal over Realtime and acts out the disaster: the auntie takes the parcel on the wrong floor, the parcel goes through someone's shorts, or (tie) the lift is upgrading and Santa takes the stairs. Then **Replay**.

## Two-device demo
Put the laptop on the projector and press **Show join QR**. Scan it with a phone, wait for both to show **LIVE**, then press Start on either one. Vote on the phone and watch the projector's windows light up. When the timer hits zero, both screens should play the same ending. Reload the phone to check it shows the same locked result. Use a fresh link like `?room=demo-2` for each run. Submit the project via your city's Builder Day page before its live timer ends.

> “Santa’s GPS said ‘arrived’. Block 1225 said ‘no chimney’. You decide how Christmas goes wrong.”

## How the two Supabase features are used
**Database** stores a ballot per room and random browser ID. **Realtime** streams INSERT events for the current room so other screens refresh immediately. If the socket disconnects, polling backs it up and the badge reads SYNCING.

This is a public game: no personal details or credentials are stored. Voting is one ballot per browser ID, not verified identity. RLS allows public read and insert only; clients cannot modify existing ballots.

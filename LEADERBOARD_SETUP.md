# Account leaderboard

Players create a username and password with Supabase Auth before submitting scores. Game progress stays saved in the browser on that device.

## Set up Supabase

1. Run the entire `supabase-setup.sql` file in the project's SQL Editor. It enables public reads, account-owned score submissions, and protected admin RPC functions.
2. Keep the project's URL and browser-safe publishable key in `supabase-config.js`. Never put a `service_role` key in this static website.
3. In Supabase Dashboard → Authentication → Providers → Email, turn off **Confirm email** if you want new players to log in immediately after sign-up. The app uses an internal username-based email alias; players only enter a username and password.
4. Deploy the whole project folder.

Usernames are 3–16 characters using letters, numbers, underscores, or hyphens. The `swagadmin` promo code is checked by the `redeem_brainwash_promo` database function; successful accounts can set any player's prestige or remove them from the board. Keep the SQL project restricted to trusted collaborators because the promo-code hash and admin functions live in the database schema.

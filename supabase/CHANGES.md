# What has been run on the live database

Every change is run through Supabase's migration tool, which records it (Supabase → Database → Migrations). This list says which file each one came from.

| When (UTC) | Recorded as | File |
|---|---|---|
| before 29 Dec 2026 | (run by hand, not recorded) | `schema.sql`, `social.sql`, `follows.sql`, `recipes-messages.sql`, `food-photos*.sql` |
| 29 Dec 2026, 13:58 | `ai_usage_and_privacy_messaging` | `ai-usage.sql`, `privacy-messaging.sql` |
| 29 Dec 2026, 21:24 | `comment_replies_and_likes` | `comment-replies.sql` |
| 31 Dec 2026, 23:32 | `phone_alerts` | `phone-alerts.sql` |
| 31 Dec 2026, 23:33 | `social_v1` | `social-v1.sql` |
| 1 Jan 2027, 10:27 | `wellness_articles` | `wellness.sql` |
| 1 Jan 2027, 11:12 | `profile_photo_limits` | size limit on the `avatars` folder |
| 1 Jan 2027, 20:39 | `block_check_answers_only_the_person_asking` | `block-check.sql` |

Rules for the next change: write it as a file here, run it on a private copy, run the tests in `tests/`, then run it live through the migration tool and add a line above.
The daily copy (`api/_lib/backup.ts`) lists every table; its test fails when a new table is forgotten.

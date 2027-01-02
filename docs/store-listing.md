# App Store and Google Play: everything to paste in

Written for the app as it is now. Check each line again if a feature changes.

## The two accounts

| | Apple | Google |
|---|---|---|
| Where | developer.apple.com/programs/enroll | play.google.com/console/signup |
| Price | US$99 a year | US$25 once |
| As a person | Your own legal name shows as the seller | New personal accounts must first run a closed test: 12 people, signed up for 14 days in a row |
| As a company | Needs a free D-U-N-S number for the company | No 12-person test, but company papers are checked |

## Listing

- **Name:** Nutivili AI
- **Subtitle (Apple, 30 letters):** Food, recipes and workouts
- **Short description (Google, 80 letters):** Track food, calories and nutrients. Plan meals, shop, cook and train.
- **Category:** Health & Fitness. Second (Apple): Food & Drink
- **Keywords (Apple, 100 letters):** calorie,nutrition,macro,protein,food diary,meal plan,recipe,barcode,workout,vitamins,fibre,grocery
- **Support address:** https://www.nutivili.com
- **Privacy policy:** https://www.nutivili.com/privacy
- **Delete account (Google asks for a link):** https://www.nutivili.com/privacy explains it; in the app it is Settings, Account, Delete account

**Description**

> Know what's in your food, wherever you eat.
>
> Search 3 million+ foods and packaged products, from home cooking around the world to what's in your cupboard. Scan a barcode, take a photo, or just say what you ate.
>
> • See calories, carbs, protein and fat for the whole meal and for each food in it
> • Follow vitamins, minerals, fibre and more, and choose the ones that matter to you
> • Plan your week, turn it into a grocery list and cook from thousands of recipes
> • Ask Coach for ideas that fit your goals and the foods you avoid
> • Log workouts with clear steps, rest timers and a plate calculator
> • Read a wellness library on skin, hair, sleep and self-care
>
> Photo scans and portions are estimates, and you can change any amount. Nutivili gives general information, not medical advice.

Do not add: prices, "no. 1", "100% accurate", other apps' names, or promises about weight.

## Privacy answers (both stores)

Nothing is sold, there are no ads, and nobody is tracked across other apps.

| Collected | Why | Linked to the person |
|---|---|---|
| Email, name | Account | Yes |
| Health and fitness: weight, food, workouts, sleep, period dates if switched on, steps if allowed | The app's own features | Yes |
| Photos, video, sound | Scans, posts and messages they choose to send | Yes |
| Messages and posts | The feed and chats | Yes |
| What they buy | Plus, once it opens | Yes |
| Crash reports and use counts | Fixing problems | No |

- **Shared with another company:** scans, Coach, plans and post checks go to Anthropic, only after the person presses Allow. Hosting is Vercel and Supabase.
- **Encrypted on the way:** yes. **Can be deleted:** yes, inside the app.
- **Google's Health apps form:** nutrition and weight management; activity and fitness; sleep. Health Connect is read only (steps, distance, active calories, workouts, sleep) to fill in the person's diary.

## Age rating

Answer yes to: people can post and message each other, and health or wellness information. No to gambling, violence, drugs, alcohol and sexual content. Reporting, blocking and a person who checks reports are all in the app.

## Notes for the reviewer

> Sign-in uses a code sent by email. The test account's mailbox login is below, so you can read the code.
> AI: the first scan or Coach question shows what is sent, and to whom (Anthropic), and asks for permission. It can be turned off in Settings, Privacy.
> People can report and block from every post, profile and chat. Accounts are deleted in Settings, Account.
> Nothing is sold in this version.

The app needs an account, so the reviewer must be able to sign in. Make a new free mailbox only for this, make a Nutivili account with it, and type the mailbox login into the stores yourself. Never save it here.

## Before pressing Submit

1. Apple sign-in must be switched on in Supabase, because Google sign-in is offered (needs the Apple account).
2. Replace the test certificate in `public/.well-known/assetlinks.json` with the one from Play Console.
3. Try one reminder, one barcode and one photo scan on a real iPhone and a real Android phone.
4. Plus in the phone apps must be sold through Apple and Google, not the website's card page. The apps already hide prices and the card page.

Sources: [Apple fees](https://developer.apple.com/support/enrollment/), [Google's fee](https://support.google.com/googleplay/android-developer/answer/6112435), [Google's 12-person test](https://support.google.com/googleplay/android-developer/answer/14151465), [Apple's picture sizes](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/), [Google's health form](https://support.google.com/googleplay/android-developer/answer/14738291).

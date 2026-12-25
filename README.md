# Say Hello

A one-screen phone app with my photo, my name and a line about me, and a button that says hello in another language each time it is pressed.

**Built for:** Workora App Development, Task 1 (Your First App Screen)

**Screen recording:** https://drive.google.com/file/d/1YPbb3rzGCsZM_SunzP6sMp8ZE0TzqucC/view?usp=drivesdk

![Say Hello on a phone](screenshot.png)

## What it does

- A photo, a name and a line about me, laid out for a phone
- A button that says hello in English and eight languages of India, one after another
- A count of how many times the button was pressed
- Labels for screen readers: the photo, the name as a heading, and the message read out when it changes
- Its own name and icon (app.json)

## Running it

You need Node.js 22.13 or newer on the computer, and the Expo Go app on an Android phone or an iPhone.

1. In this folder, run `npm install` (only the first time).
2. Run `npx expo start`, then open the app in Expo Go: on Android, scan the QR code from Expo Go; on an iPhone, sign in to Expo Go with the same Expo account as `npx expo login`, then scan the code with the Camera app.
3. Run the checks: `node check.mjs`.

## How I checked it

- `node check.mjs` runs the checks that came with the task.
- Tested on my Android phone using Expo Go. The photo, name, and bio display clearly, and tapping the button cycles through all the greetings and updates the count.

## What this project taught me

I learned how to set up a React Native project with Expo and use state to update text when a button is pressed. Fixing terminal errors and missing `node_modules` taught me how to troubleshoot setup issues. Next, I want to add more screens and custom styling.

